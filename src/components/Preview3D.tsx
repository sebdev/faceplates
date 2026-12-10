import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { Box, FlipVertical2, Grid, Loader2, RefreshCw } from 'lucide-react';
import { useI18n } from '../i18n';
import { FaceplateProject } from '../types/project';
import { buildPlate3D, BuiltPlate3D } from '../utils/manifoldEngine';

interface Preview3DProps {
  project: FaceplateProject;
  onBuilt?: (built: BuiltPlate3D) => void;
}

/**
 * Construit une BufferGeometry non-indexée avec normales à angle de pli (crease angle).
 * Les surfaces planes (face avant/arrière) gardent une normale strictement uniforme (0 artefact d'ombrage),
 * les arêtes vives (chanfrein 45°, bords de trous et textes 90°) restent rasoir,
 * et les parois cylindriques / coins arrondis (< creaseAngleDeg) restent lisses.
 */
function buildCreasedGeometry(
  positions: Float32Array,
  indices: Uint32Array,
  creaseAngleDeg = 28
): THREE.BufferGeometry {
  const numTris = Math.floor(indices.length / 3);
  const numVerts = Math.floor(positions.length / 3);
  const cosThreshold = Math.cos((creaseAngleDeg * Math.PI) / 180);

  // 1. Normales de facettes + table d'adjacence sommet -> triangles
  const faceNormals = new Float32Array(numTris * 3);
  const vertToTris: number[][] = Array.from({ length: numVerts }, () => []);

  for (let t = 0; t < numTris; t++) {
    const i0 = indices[t * 3];
    const i1 = indices[t * 3 + 1];
    const i2 = indices[t * 3 + 2];

    const ax = positions[i0 * 3], ay = positions[i0 * 3 + 1], az = positions[i0 * 3 + 2];
    const bx = positions[i1 * 3], by = positions[i1 * 3 + 1], bz = positions[i1 * 3 + 2];
    const cx = positions[i2 * 3], cy = positions[i2 * 3 + 1], cz = positions[i2 * 3 + 2];

    const ux = bx - ax, uy = by - ay, uz = bz - az;
    const vx = cx - ax, vy = cy - ay, vz = cz - az;
    let nx = uy * vz - uz * vy;
    let ny = uz * vx - ux * vz;
    let nz = ux * vy - uy * vx;
    const len = Math.hypot(nx, ny, nz);
    if (len > 1e-12) {
      nx /= len;
      ny /= len;
      nz /= len;
    }

    faceNormals[t * 3] = nx;
    faceNormals[t * 3 + 1] = ny;
    faceNormals[t * 3 + 2] = nz;

    vertToTris[i0].push(t);
    vertToTris[i1].push(t);
    vertToTris[i2].push(t);
  }

  // 2. Dépliage non-indexé avec lissage sélectif sous le seuil d'angle
  const outPos = new Float32Array(numTris * 9);
  const outNorm = new Float32Array(numTris * 9);

  for (let t = 0; t < numTris; t++) {
    const fnx = faceNormals[t * 3];
    const fny = faceNormals[t * 3 + 1];
    const fnz = faceNormals[t * 3 + 2];

    for (let k = 0; k < 3; k++) {
      const vIdx = indices[t * 3 + k];
      const outOff = (t * 3 + k) * 3;
      outPos[outOff] = positions[vIdx * 3];
      outPos[outOff + 1] = positions[vIdx * 3 + 1];
      outPos[outOff + 2] = positions[vIdx * 3 + 2];

      let sx = 0, sy = 0, sz = 0;
      const adj = vertToTris[vIdx];
      for (let a = 0; a < adj.length; a++) {
        const nt = adj[a];
        const nnx = faceNormals[nt * 3];
        const nny = faceNormals[nt * 3 + 1];
        const nnz = faceNormals[nt * 3 + 2];
        if (fnx * nnx + fny * nny + fnz * nnz >= cosThreshold) {
          sx += nnx;
          sy += nny;
          sz += nnz;
        }
      }
      const slen = Math.hypot(sx, sy, sz);
      if (slen > 1e-12) {
        outNorm[outOff] = sx / slen;
        outNorm[outOff + 1] = sy / slen;
        outNorm[outOff + 2] = sz / slen;
      } else {
        outNorm[outOff] = fnx;
        outNorm[outOff + 1] = fny;
        outNorm[outOff + 2] = fnz;
      }
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.BufferAttribute(outPos, 3));
  geom.setAttribute('normal', new THREE.BufferAttribute(outNorm, 3));
  return geom;
}

export const Preview3D: React.FC<Preview3DProps> = ({ project, onBuilt }) => {
  const { locale, tr } = useI18n();
  const containerRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const plateGroupRef = useRef<THREE.Group | null>(null);
  const bedRef = useRef<THREE.Group | null>(null);

  const [wireframe, setWireframe] = useState(false);
  const [showBed, setShowBed] = useState(true);
  const [building, setBuilding] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [stats, setStats] = useState<{
    triangles: number;
    grams: number;
    parts: number;
    ms: number;
  } | null>(null);

  // Initialisation de la scène Three.js
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#dde3ec');
    sceneRef.current = scene;

    const width = container.clientWidth || 800;
    const height = container.clientHeight || 600;
    const camera = new THREE.PerspectiveCamera(40, width / height, 0.5, 2000);
    camera.position.set(0, -140, 155);
    camera.up.set(0, 0, 1); // Z-up comme en impression 3D !
    cameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    container.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.target.set(0, 0, 1);
    controlsRef.current = controls;

    // Éclairage studio 3 points (dessus + dessous pour bien inspecter les poches d'aimants !)
    const ambient = new THREE.AmbientLight('#ffffff', 0.65);
    scene.add(ambient);

    const keyLight = new THREE.DirectionalLight('#ffffff', 1.4);
    keyLight.position.set(120, -140, 220);
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight('#bae6fd', 0.65);
    fillLight.position.set(-140, 110, 120);
    scene.add(fillLight);

    const bottomLight = new THREE.DirectionalLight('#fde68a', 0.85);
    bottomLight.position.set(40, 80, -180);
    scene.add(bottomLight);

    // Plateau d'impression virtuel 256×256 mm (style Bambu / Prusa) adapté au fond gris clair
    const bedGroup = new THREE.Group();
    const gridHelper = new THREE.GridHelper(256, 25, '#8fa0b5', '#bec8d6');
    gridHelper.rotation.x = Math.PI / 2; // Aligner sur le plan XY (Z = 0)
    gridHelper.position.z = -0.05;
    bedGroup.add(gridHelper);

    const bedPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(256, 256),
      new THREE.MeshBasicMaterial({
        color: '#cdd6e2',
        transparent: true,
        opacity: 0.45,
        side: THREE.DoubleSide,
      })
    );
    bedPlane.position.z = -0.12;
    bedGroup.add(bedPlane);
    scene.add(bedGroup);
    bedRef.current = bedGroup;

    const plateGroup = new THREE.Group();
    scene.add(plateGroup);
    plateGroupRef.current = plateGroup;

    let animId = 0;
    const animate = () => {
      animId = requestAnimationFrame(animate);
      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    const resizeObserver = new ResizeObserver(() => {
      if (!container) return;
      const w = container.clientWidth;
      const h = container.clientHeight;
      if (w > 0 && h > 0) {
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
      }
    });
    resizeObserver.observe(container);

    return () => {
      cancelAnimationFrame(animId);
      resizeObserver.disconnect();
      controls.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  useEffect(() => {
    if (bedRef.current) {
      bedRef.current.visible = showBed;
    }
  }, [showBed]);

  // Construction du modèle 3D CSG dès que le projet change
  useEffect(() => {
    let cancelled = false;
    setBuilding(true);
    setError(null);

    const timer = setTimeout(async () => {
      try {
        const built = await buildPlate3D(project, { applyFlipForExport: false });
        if (cancelled) return;

        const group = plateGroupRef.current;
        if (group) {
          // Nettoyer les anciens maillages
          while (group.children.length > 0) {
            const child = group.children[0] as THREE.Mesh;
            child.geometry.dispose();
            if (Array.isArray(child.material)) {
              child.material.forEach((m) => m.dispose());
            } else {
              child.material.dispose();
            }
            group.remove(child);
          }

          for (const part of built.parts) {
            const geom = buildCreasedGeometry(part.positions, part.indices, 28);

            const mat = new THREE.MeshStandardMaterial({
              color: new THREE.Color(part.color),
              roughness: part.isBase ? 0.56 : 0.42,
              metalness: part.isBase ? 0.06 : 0.04,
              wireframe,
              polygonOffset: !part.isBase,
              polygonOffsetFactor: -1,
              polygonOffsetUnits: -1,
            });

            const mesh = new THREE.Mesh(geom, mat);
            // Léger décalage d'affichage en mode inlay pour éliminer tout Z-fighting WebGL
            if (!part.isBase && project.plate.markingMode === 'inlay') {
              mesh.position.z = 0.015;
            }
            mesh.name = part.name;
            group.add(mesh);
          }
        }

        setStats({
          triangles: built.totalTriangles,
          grams: built.estimatedGramsPLA,
          parts: built.parts.length,
          ms: built.buildTimeMs,
        });
        onBuilt?.(built);
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Erreur de génération 3D');
        }
      } finally {
        if (!cancelled) setBuilding(false);
      }
    }, 120);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [project, wireframe, onBuilt]);

  const setCameraPreset = (preset: 'iso' | 'front' | 'back' | 'side') => {
    const cam = cameraRef.current;
    const ctrl = controlsRef.current;
    if (!cam || !ctrl) return;
    const dist = Math.max(project.plate.width, project.plate.height) * 1.25;
    ctrl.target.set(0, 0, project.plate.thickness / 2);
    if (preset === 'front') {
      cam.position.set(0, -0.01, dist);
      cam.up.set(0, 1, 0);
    } else if (preset === 'back') {
      // Vue dessous pour inspecter les poches d'aimants Ø 3×1 mm !
      cam.position.set(0, -dist * 0.45, -dist * 0.95);
      cam.up.set(0, 0, 1);
    } else if (preset === 'side') {
      cam.position.set(0, -dist * 0.9, project.plate.thickness + 18);
      cam.up.set(0, 0, 1);
    } else {
      cam.position.set(dist * 0.35, -dist * 0.72, dist * 0.78);
      cam.up.set(0, 0, 1);
    }
    ctrl.update();
  };

  return (
    <div className="viewport">
      <div className="canvas-banner">
        {building ? (
          <>
            <Loader2 size={14} className="spin" />
            <span>{tr('Calcul CSG manifold-3d en cours...', 'Computing manifold-3d CSG...')}</span>
          </>
        ) : error ? (
          <span style={{ color: '#fca5a5' }}>
            {tr('Erreur 3D :', '3D Error:')} {error}
          </span>
        ) : stats ? (
          <span>
            {tr('Maillage 100 % étanche', '100% watertight mesh')} • <strong>{stats.parts}</strong>{' '}
            {tr('corps', stats.parts > 1 ? 'bodies' : 'body')} •{' '}
            <strong>{stats.triangles.toLocaleString(locale === 'fr' ? 'fr-FR' : 'en-US')}</strong>{' '}
            triangles • ~<strong>{stats.grams} g</strong> PLA ({stats.ms} ms)
          </span>
        ) : (
          <span>{tr('Vue 3D interactive', 'Interactive 3D view')}</span>
        )}
      </div>

      <div ref={containerRef} style={{ width: '100%', height: '100%' }} />

      <div className="canvas-hud">
        <button className="btn btn-sm" onClick={() => setCameraPreset('iso')}>
          <Box size={13} /> Iso
        </button>
        <button className="btn btn-sm" onClick={() => setCameraPreset('front')}>
          {tr('Face Avant', 'Front')}
        </button>
        <button className="btn btn-sm btn-amber" onClick={() => setCameraPreset('back')}>
          <FlipVertical2 size={13} /> {tr('Dos (Aimants)', 'Back (Magnets)')}
        </button>
        <button className="btn btn-sm" onClick={() => setCameraPreset('side')}>
          {tr('Tranche', 'Side')}
        </button>

        <div className="hud-divider" />

        <button
          className={`btn btn-sm ${showBed ? 'btn-primary' : ''}`}
          onClick={() => setShowBed((v) => !v)}
          title={tr(
            "Afficher le plateau d'impression 256×256 mm",
            'Show 256×256 mm build plate'
          )}
        >
          <Grid size={13} /> {tr('Plateau', 'Bed')}
        </button>
        <button
          className={`btn btn-sm ${wireframe ? 'btn-primary' : ''}`}
          onClick={() => setWireframe((v) => !v)}
        >
          <RefreshCw size={13} /> {tr('Filaire', 'Wireframe')}
        </button>
      </div>
    </div>
  );
};
