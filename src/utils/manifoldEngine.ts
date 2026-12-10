import Module, {
  CrossSection,
  Manifold,
  ManifoldToplevel,
  SimplePolygon,
} from 'manifold-3d';
import manifoldWasmUrl from 'manifold-3d/manifold.wasm?url';
import { FaceplateProject } from '../types/project';
import { preloadAllFonts, Pt2 } from './fontEngine';
import {
  getMagnetCounterborePolygon,
  getMagnetCupOuterPolygon,
  getMagnetPocketPolygon,
  getMagnetSteppedDepths,
  getModuleCutoutPolygons,
  getPerimeterCounterborePolygon,
  getPerimeterCounterbores,
  graphicToPolyGroups2D,
  roundedRectPolygon,
} from './geometry2d';

let wasmPromise: Promise<ManifoldToplevel> | null = null;

export async function initManifold(): Promise<ManifoldToplevel> {
  if (!wasmPromise) {
    wasmPromise = Module({
      locateFile: () => manifoldWasmUrl,
    }).then((wasm) => {
      wasm.setup();
      return wasm;
    });
  }
  return wasmPromise;
}

export interface BuiltMeshPart {
  id: string;
  name: string;
  filamentId: string;
  color: string;
  isBase: boolean;
  positions: Float32Array; // x, y, z (mm, Z-up pour impression 3D)
  indices: Uint32Array;
  numTriangles: number;
  volumeMm3: number;
}

export interface BuiltPlate3D {
  parts: BuiltMeshPart[];
  mergedPositions: Float32Array;
  mergedIndices: Uint32Array;
  totalTriangles: number;
  totalVolumeMm3: number;
  estimatedGramsPLA: number;
  buildTimeMs: number;
}

/**
 * Convertit des polygones 2D (origine haut-gauche, Y vers le bas)
 * en coordonnées centrées 3D (X droite, Y haut) pour Manifold CrossSection.
 * Si forceCCW = true, chaque polygone est garanti orienté anti-horaire (aire > 0)
 * afin que Clipper2 'Positive' réalise une vraie union propre sans trous aux chevauchements.
 */
function toCenteredPolygons(
  polys: Pt2[][],
  width: number,
  height: number,
  forceCCW = false
): SimplePolygon[] {
  const hw = width / 2;
  const hh = height / 2;
  const result: SimplePolygon[] = [];

  for (const poly of polys) {
    if (poly.length < 3) continue;
    const pts: [number, number][] = [];
    for (const [x, y] of poly) {
      const cx = x - hw;
      const cy = hh - y;
      if (
        pts.length === 0 ||
        Math.hypot(cx - pts[pts.length - 1][0], cy - pts[pts.length - 1][1]) > 1e-4
      ) {
        pts.push([cx, cy]);
      }
    }
    if (pts.length >= 3) {
      // Vérifie aire non nulle
      let area2 = 0;
      for (let i = 0; i < pts.length; i++) {
        const [x1, y1] = pts[i];
        const [x2, y2] = pts[(i + 1) % pts.length];
        area2 += x1 * y2 - x2 * y1;
      }
      if (Math.abs(area2) > 1e-5) {
        if (forceCCW && area2 < 0) {
          pts.reverse();
        }
        result.push(pts);
      }
    }
  }
  return result;
}

function extractPart(
  manifold: Manifold,
  id: string,
  name: string,
  filamentId: string,
  color: string,
  isBase: boolean
): BuiltMeshPart {
  const mesh = manifold.getMesh();
  const numVerts = mesh.numVert;
  const numProp = mesh.numProp;
  const positions = new Float32Array(numVerts * 3);
  for (let i = 0; i < numVerts; i++) {
    positions[i * 3] = mesh.vertProperties[i * numProp];
    positions[i * 3 + 1] = mesh.vertProperties[i * numProp + 1];
    positions[i * 3 + 2] = mesh.vertProperties[i * numProp + 2];
  }
  const indices = new Uint32Array(mesh.triVerts);
  const volumeMm3 = Math.max(0, manifold.volume());
  return {
    id,
    name,
    filamentId,
    color,
    isBase,
    positions,
    indices,
    numTriangles: indices.length / 3,
    volumeMm3,
  };
}

/**
 * Construit les solides 3D parfaitement étanches (manifold) de la faceplate :
 * - Plaque principale avec coins arrondis et chanfrein périphérique optionnel
 * - Découpes traversantes des modules (+ tolérance impression 3D)
 * - Poches d'aimants borgnes sur la face arrière (z = 0 -> +Z)
 * - Graphismes (textes, cadres, lignes, flèches, graduations, icônes) en deboss, emboss ou inlay multi-couleurs
 */
export async function buildPlate3D(
  project: FaceplateProject,
  options?: { applyFlipForExport?: boolean }
): Promise<BuiltPlate3D> {
  const t0 = performance.now();
  await preloadAllFonts();
  const wasm = await initManifold();
  const { CrossSection: CS, Manifold: MF } = wasm;

  const { plate, modules, graphics, magnets, filaments } = project;
  const W = plate.width;
  const H = plate.height;
  const T = Math.max(0.8, plate.thickness);
  const bevel = Math.max(0, Math.min(plate.bevelSize, T * 0.45, 2.0));
  const markDepth = Math.max(0.1, Math.min(plate.markingDepth, T - 0.25));

  const disposables: Array<{ delete: () => void }> = [];
  const track = <T extends { delete: () => void }>(obj: T): T => {
    disposables.push(obj);
    return obj;
  };

  try {
    // 1. Contour extérieur 2D de la plaque (CCW garanti)
    const outerPoly = toCenteredPolygons(
      [roundedRectPolygon(0, 0, W, H, plate.cornerRadius, 16)],
      W,
      H,
      true
    );
    const outerCS = track(new CS(outerPoly, 'Positive'));

    // 2. Corps solide de base (chanfrein à 45° en un seul bloc convexe sans couture)
    let plateSolid: Manifold;
    if (bevel > 0.05) {
      const lowerH = Math.max(0.2, T - bevel);
      const lowerPart = track(outerCS.extrude(lowerH));
      const insetPoly = toCenteredPolygons(
        [
          roundedRectPolygon(
            bevel,
            bevel,
            Math.max(4, W - bevel * 2),
            Math.max(4, H - bevel * 2),
            Math.max(0, plate.cornerRadius - bevel),
            16
          ),
        ],
        W,
        H,
        true
      );
      const insetCS = track(new CS(insetPoly, 'Positive'));
      const topCap = track(insetCS.extrude(0.01).translate(0, 0, T - 0.01));
      plateSolid = track(MF.hull([lowerPart, topCap]));
    } else {
      plateSolid = track(outerCS.extrude(T));
    }

    // 3. Découpes des modules (traversantes) + éventuels trous traversants de collerettes (mode sans aimants)
    const cutoutCrossSections: CrossSection[] = [];
    for (const mod of modules) {
      const polys = toCenteredPolygons(
        getModuleCutoutPolygons(mod, plate.printTolerance),
        W,
        H,
        true
      );
      if (polys.length > 0) {
        cutoutCrossSections.push(track(new CS(polys, 'Positive')));
      }
    }

    const perimeterCounterbores = getPerimeterCounterbores(project);
    for (const mag of magnets) {
      if (!mag.throughHoles) continue;
      const holeRaw = getMagnetCounterborePolygon(mag) ?? getMagnetPocketPolygon(mag);
      const holePoly = toCenteredPolygons([holeRaw], W, H, true);
      if (holePoly.length > 0) {
        cutoutCrossSections.push(track(new CS(holePoly, 'Positive')));
      }
    }
    for (const pcb of perimeterCounterbores) {
      if (!pcb.throughHole) continue;
      const pcbPoly = toCenteredPolygons([getPerimeterCounterborePolygon(pcb)], W, H, true);
      if (pcbPoly.length > 0) {
        cutoutCrossSections.push(track(new CS(pcbPoly, 'Positive')));
      }
    }

    let plateNetCS2D: CrossSection = outerCS;
    if (cutoutCrossSections.length > 0) {
      const allCutoutsCS = track(CS.union(cutoutCrossSections));
      plateNetCS2D = track(outerCS.subtract(allCutoutsCS));
      const cutoutsSolid = track(allCutoutsCS.extrude(T + 4).translate(0, 0, -2));
      plateSolid = track(plateSolid.subtract(cutoutsSolid));
    }

    // Zone utile de face supérieure (en retrait du chanfrein) pour clipper proprement les marquages
    let topClipCS = plateNetCS2D;
    if (bevel > 0.05) {
      const topInsetPoly = toCenteredPolygons(
        [
          roundedRectPolygon(
            bevel + 0.1,
            bevel + 0.1,
            Math.max(4, W - (bevel + 0.1) * 2),
            Math.max(4, H - (bevel + 0.1) * 2),
            Math.max(0, plate.cornerRadius - bevel),
            16
          ),
        ],
        W,
        H,
        true
      );
      const topInsetCS = track(new CS(topInsetPoly, 'Positive'));
      topClipCS = track(plateNetCS2D.intersect(topInsetCS));
    }

    // 4. Poches d'aimants borgnes au dos (face z = 0) — ignorées si trou traversant déjà percé en étape 3
    const blindMagnets = magnets.filter((m) => !m.throughHoles);
    const blindPerimeters = perimeterCounterbores.filter((pcb) => !pcb.throughHole);
    if (blindMagnets.length > 0 || blindPerimeters.length > 0) {
      const magnetSolids: Manifold[] = [];
      for (const mag of blindMagnets) {
        const depths = getMagnetSteppedDepths(mag);

        if (depths.counterboreEnabled) {
          const cbPolyRaw = getMagnetCounterborePolygon(mag);
          const cupPolyRaw = getMagnetCupOuterPolygon(mag);
          const innerPolyRaw = getMagnetPocketPolygon(mag);

          if (cbPolyRaw && cupPolyRaw) {
            const cbPoly = toCenteredPolygons([cbPolyRaw], W, H, true);
            const cupPoly = toCenteredPolygons([cupPolyRaw], W, H, true);
            const innerPoly = toCenteredPolygons([innerPolyRaw], W, H, true);

            if (cbPoly.length > 0 && cupPoly.length > 0) {
              const cbCS = track(new CS(cbPoly, 'Positive'));
              const cupCS = track(new CS(cupPoly, 'Positive'));
              const ringCS = track(cbCS.subtract(cupCS));

              // 4a. Rainure annulaire du lamage autour de la coupelle (z = 0 -> counterboreDepth)
              if (!ringCS.isEmpty()) {
                const cbDepth = Math.min(T + 0.2, depths.counterboreDepth);
                magnetSolids.push(track(ringCS.extrude(cbDepth + 0.25).translate(0, 0, -0.25)));
              }

              // 4b. Dégagement sous le rebord de la coupelle (z = 0 -> cupBottomZ)
              if (depths.cupBottomZ > 0.01) {
                const underDepth = Math.min(T + 0.2, depths.cupBottomZ);
                magnetSolids.push(track(cbCS.extrude(underDepth + 0.25).translate(0, 0, -0.25)));
              }

              // 4c. Logement central de l'aimant jusqu'à sa face d'appui (z = 0 -> seatDepth)
              if (innerPoly.length > 0) {
                const innerCS = track(new CS(innerPoly, 'Positive'));
                const seatDepth = Math.min(T + 0.2, depths.seatDepth);
                magnetSolids.push(track(innerCS.extrude(seatDepth + 0.25).translate(0, 0, -0.25)));
              }
            }
          } else if (cbPolyRaw) {
            // Repli si le lamage est trop étroit pour loger une coupelle
            const cbPoly = toCenteredPolygons([cbPolyRaw], W, H, true);
            if (cbPoly.length > 0) {
              const cbCS = track(new CS(cbPoly, 'Positive'));
              const cbDepth = Math.min(T + 0.2, depths.totalDepth);
              magnetSolids.push(track(cbCS.extrude(cbDepth + 0.25).translate(0, 0, -0.25)));
            }
          }
        } else {
          // Mode poche simple classique
          const poly = toCenteredPolygons([getMagnetPocketPolygon(mag)], W, H, true);
          if (poly.length === 0) continue;
          const magCS = track(new CS(poly, 'Positive'));
          const pocketDepth = Math.min(T + 0.2, depths.totalDepth);
          // Déborde de -0.25 en Z négatif pour éviter toute face coplanaire
          const pocketSolid = track(magCS.extrude(pocketDepth + 0.25).translate(0, 0, -0.25));
          magnetSolids.push(pocketSolid);
        }
      }

      // 4d. Dégagements périphériques pleins (demi-collerettes sur les bords, quarts aux 4 coins — sans coupelle aimant)
      for (const pcb of blindPerimeters) {
        const pcbPoly = toCenteredPolygons([getPerimeterCounterborePolygon(pcb)], W, H, true);
        if (pcbPoly.length === 0) continue;
        const pcbCS = track(new CS(pcbPoly, 'Positive'));
        const pcbDepth = Math.min(T + 0.2, pcb.depth);
        magnetSolids.push(track(pcbCS.extrude(pcbDepth + 0.25).translate(0, 0, -0.25)));
      }

      if (magnetSolids.length > 0) {
        const allMagnets = track(MF.union(magnetSolids));
        plateSolid = track(plateSolid.subtract(allMagnets));
      }
    }

    // 5. Regroupement des graphismes par filament (Positive pour unions, NonZero pour icônes, EvenOdd pour glyphes)
    const graphicsByFil = new Map<string, CrossSection[]>();
    for (const el of graphics) {
      const groups = graphicToPolyGroups2D(el);
      for (const grp of groups) {
        const isUnion = grp.mode === 'union';
        const centered = toCenteredPolygons(grp.polys, W, H, isUnion);
        if (centered.length === 0) continue;
        const fillRule =
          grp.mode === 'union'
            ? 'Positive'
            : grp.mode === 'nonzero'
              ? 'NonZero'
              : 'EvenOdd';
        const cs = track(new CS(centered, fillRule));
        if (!cs.isEmpty()) {
          const list = graphicsByFil.get(el.filamentId) ?? [];
          list.push(cs);
          graphicsByFil.set(el.filamentId, list);
        }
      }
    }

    // Union 2D par filament + découpe dans les limites de la face avant + non-chevauchement entre filaments
    const clippedByFil: Array<{ filamentId: string; cs: CrossSection }> = [];
    let occupiedGraphicsCS: CrossSection | null = null;

    for (const [filamentId, list] of graphicsByFil.entries()) {
      const merged = list.length === 1 ? list[0] : track(CS.union(list));
      let clipped = track(merged.intersect(topClipCS));
      if (occupiedGraphicsCS) {
        clipped = track(clipped.subtract(occupiedGraphicsCS));
      }
      if (!clipped.isEmpty()) {
        clippedByFil.push({ filamentId, cs: clipped });
        occupiedGraphicsCS = occupiedGraphicsCS
          ? track(occupiedGraphicsCS.add(clipped))
          : clipped;
      }
    }

    // 6. Application du mode de marquage 3D (deboss / emboss / inlay)
    const finalManifolds: Array<{
      id: string;
      name: string;
      filamentId: string;
      color: string;
      isBase: boolean;
      manifold: Manifold;
    }> = [];

    const baseFilament =
      filaments.find((f) => f.id === plate.baseFilamentId) ?? filaments[0];

    if (plate.markingMode === 'deboss') {
      if (occupiedGraphicsCS) {
        const engraveCut = track(
          occupiedGraphicsCS.extrude(markDepth + 0.5).translate(0, 0, T - markDepth)
        );
        plateSolid = track(plateSolid.subtract(engraveCut));
      }
      finalManifolds.push({
        id: 'part-base',
        name: baseFilament?.name ?? 'Plaque Base',
        filamentId: plate.baseFilamentId,
        color: baseFilament?.color ?? '#1b1e24',
        isBase: true,
        manifold: plateSolid,
      });
    } else if (plate.markingMode === 'inlay') {
      if (occupiedGraphicsCS) {
        const inlayCut = track(
          occupiedGraphicsCS.extrude(markDepth + 0.5).translate(0, 0, T - markDepth)
        );
        plateSolid = track(plateSolid.subtract(inlayCut));
      }
      finalManifolds.push({
        id: 'part-base',
        name: baseFilament?.name ?? 'Plaque Base',
        filamentId: plate.baseFilamentId,
        color: baseFilament?.color ?? '#1b1e24',
        isBase: true,
        manifold: plateSolid,
      });

      for (const item of clippedByFil) {
        const fil = filaments.find((f) => f.id === item.filamentId);
        const solid = track(item.cs.extrude(markDepth).translate(0, 0, T - markDepth));
        finalManifolds.push({
          id: `part-${item.filamentId}`,
          name: fil?.name ?? 'Marquage',
          filamentId: item.filamentId,
          color: fil?.color ?? '#ffffff',
          isBase: false,
          manifold: solid,
        });
      }
    } else {
      // Mode emboss (relief au-dessus de la plaque)
      finalManifolds.push({
        id: 'part-base',
        name: baseFilament?.name ?? 'Plaque Base',
        filamentId: plate.baseFilamentId,
        color: baseFilament?.color ?? '#1b1e24',
        isBase: true,
        manifold: plateSolid,
      });

      for (const item of clippedByFil) {
        const fil = filaments.find((f) => f.id === item.filamentId);
        const solid = track(item.cs.extrude(markDepth).translate(0, 0, T));
        finalManifolds.push({
          id: `part-${item.filamentId}`,
          name: fil?.name ?? 'Relief',
          filamentId: item.filamentId,
          color: fil?.color ?? '#ffffff',
          isBase: false,
          manifold: solid,
        });
      }
    }

    // 7. Retournement face vers le bas si demandé à l'export (AMS sur plateau texturé)
    const totalHeightZ = plate.markingMode === 'emboss' && clippedByFil.length > 0 ? T + markDepth : T;
    const shouldFlip = Boolean(options?.applyFlipForExport && plate.flipFaceDownExport);

    const orientedManifolds = finalManifolds.map((entry) => {
      if (!shouldFlip) return entry;
      const flipped = track(entry.manifold.rotate([180, 0, 0]).translate(0, 0, totalHeightZ));
      return { ...entry, manifold: flipped };
    });

    // 8. Extraction des maillages individuels (pour 3MF multi-couleurs & Three.js)
    const parts: BuiltMeshPart[] = orientedManifolds.map((entry) =>
      extractPart(entry.manifold, entry.id, entry.name, entry.filamentId, entry.color, entry.isBase)
    );

    // 9. Maillage fusionné étanche (pour export STL mono-corps)
    let mergedManifold: Manifold;
    if (orientedManifolds.length === 1) {
      mergedManifold = orientedManifolds[0].manifold;
    } else if (plate.markingMode === 'emboss') {
      // Légère overlapping de -0.05 en Z pour union booléenne 100% soudée
      const toUnion: Manifold[] = [orientedManifolds[0].manifold];
      for (const item of clippedByFil) {
        let s = track(item.cs.extrude(markDepth + 0.08).translate(0, 0, T - 0.08));
        if (shouldFlip) {
          s = track(s.rotate([180, 0, 0]).translate(0, 0, totalHeightZ));
        }
        toUnion.push(s);
      }
      mergedManifold = track(MF.union(toUnion));
    } else {
      // En mode inlay, un STL mono-corps sans séparation de couleurs est plus utile en gravure ou union
      mergedManifold = track(MF.union(orientedManifolds.map((e) => e.manifold)));
    }

    const mergedExtracted = extractPart(
      mergedManifold,
      'merged',
      project.name,
      plate.baseFilamentId,
      baseFilament?.color ?? '#1b1e24',
      true
    );

    const totalVolumeMm3 = parts.reduce((acc, p) => acc + p.volumeMm3, 0);
    const totalTriangles = parts.reduce((acc, p) => acc + p.numTriangles, 0);
    // Densité PLA ≈ 1.24 g/cm³ = 0.00124 g/mm³
    const estimatedGramsPLA = Number((totalVolumeMm3 * 0.00124).toFixed(1));

    return {
      parts,
      mergedPositions: mergedExtracted.positions,
      mergedIndices: mergedExtracted.indices,
      totalTriangles,
      totalVolumeMm3,
      estimatedGramsPLA,
      buildTimeMs: Math.round(performance.now() - t0),
    };
  } finally {
    for (const d of disposables) {
      try {
        d.delete();
      } catch {
        // ignore double delete
      }
    }
  }
}
