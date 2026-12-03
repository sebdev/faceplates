import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { Box, FlipVertical2, Grid, Loader2, RefreshCw } from 'lucide-react';
import { FaceplateProject } from '../types/project';
import { buildPlate3D, BuiltPlate3D } from '../utils/manifoldEngine';

interface Preview3DProps {
  project: FaceplateProject;
  onBuilt?: (built: BuiltPlate3D) => void;
}

export const Preview3D: React.FC<Preview3DProps> = ({ project, onBuilt }) => {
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
    scene.background = new THREE.Color('#0c1017');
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

    // Plateau d'impression virtuel 256×256 mm (style Bambu / Prusa)
    const bedGroup = new THREE.Group();
    const gridHelper = new THREE.GridHelper(256, 25, '#334155', '#1e293b');
    gridHelper.rotation.x = Math.PI / 2; // Aligner sur le plan XY (Z = 0)
    gridHelper.position.z = -0.05;
    bedGroup.add(gridHelper);

    const bedPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(256, 256),
      new THREE.MeshBasicMaterial({
        color: '#0f172a',
        transparent: true,
        opacity: 0.42,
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
            const geom = new THREE.BufferGeometry();
            geom.setAttribute('position', new THREE.BufferAttribute(part.positions, 3));
            geom.setIndex(new THREE.BufferAttribute(part.indices, 1));
            geom.computeVertexNormals();

            const mat = new THREE.MeshStandardMaterial({
              color: new THREE.Color(part.color),
              roughness: part.isBase ? 0.58 : 0.42,
              metalness: part.isBase ? 0.08 : 0.05,
              wireframe,
              polygonOffset: !part.isBase,
              polygonOffsetFactor: -1,
              polygonOffsetUnits: -1,
            });

            const mesh = new THREE.Mesh(geom, mat);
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
            <span>Calcul CSG manifold-3d en cours...</span>
          </>
        ) : error ? (
          <span style={{ color: '#fca5a5' }}>Erreur 3D : {error}</span>
        ) : stats ? (
          <span>
            Maillage 100 % étanche • <strong>{stats.parts}</strong> corps •{' '}
            <strong>{stats.triangles.toLocaleString('fr-FR')}</strong> triangles • ~
            <strong>{stats.grams} g</strong> PLA ({stats.ms} ms)
          </span>
        ) : (
          <span>Vue 3D interactive</span>
        )}
      </div>

      <div ref={containerRef} style={{ width: '100%', height: '100%' }} />

      <div className="canvas-hud">
        <button className="btn btn-sm" onClick={() => setCameraPreset('iso')}>
          <Box size={13} /> Iso
        </button>
        <button className="btn btn-sm" onClick={() => setCameraPreset('front')}>
          Face Avant
        </button>
        <button className="btn btn-sm btn-amber" onClick={() => setCameraPreset('back')}>
          <FlipVertical2 size={13} /> Dos (Aimants)
        </button>
        <button className="btn btn-sm" onClick={() => setCameraPreset('side')}>
          Tranche
        </button>

        <div className="hud-divider" />

        <button
          className={`btn btn-sm ${showBed ? 'btn-primary' : ''}`}
          onClick={() => setShowBed((v) => !v)}
          title="Afficher le plateau d'impression 256×256 mm"
        >
          <Grid size={13} /> Plateau
        </button>
        <button
          className={`btn btn-sm ${wireframe ? 'btn-primary' : ''}`}
          onClick={() => setWireframe((v) => !v)}
        >
          <RefreshCw size={13} /> Filaire
        </button>
      </div>
    </div>
  );
};
