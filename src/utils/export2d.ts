import { FaceplateProject } from '../types/project';
import { preloadAllFonts, Pt2 } from './fontEngine';
import {
  getMagnetCounterborePolygon,
  getMagnetPocketPolygon,
  getModuleCutoutPolygons,
  getPerimeterCounterborePolygon,
  getPerimeterCounterbores,
  graphicToPolygons2D,
  polygonsToSvgPath,
  roundedRectPolygon,
} from './geometry2d';
import { sanitizeFilename, triggerDownload } from './exportStl';

/**
 * Exporte un fichier SVG vectoriel à l'échelle exacte 1:1 en millimètres,
 * organisé en calques : OUTLINE, CUTOUTS, GRAPHICS (par couleur), MAGNETS_BACK.
 */
export async function buildSvg1To1(project: FaceplateProject): Promise<string> {
  await preloadAllFonts();
  const { plate, modules, graphics, magnets, filaments } = project;
  const W = plate.width;
  const H = plate.height;

  const outlinePath = polygonsToSvgPath([
    roundedRectPolygon(0, 0, W, H, plate.cornerRadius, 14),
  ]);

  const perimeterCbs = getPerimeterCounterbores(project);
  const throughCutoutPaths = [
    ...magnets
      .filter((m) => m.throughHoles)
      .map((m) => polygonsToSvgPath([getMagnetCounterborePolygon(m) ?? getMagnetPocketPolygon(m)])),
    ...perimeterCbs
      .filter((pcb) => pcb.throughHole)
      .map((pcb) => polygonsToSvgPath([getPerimeterCounterborePolygon(pcb)])),
  ]
    .filter(Boolean)
    .map((d) => `    <path d="${d}" fill="none" stroke="#ef4444" stroke-width="0.15" />`);

  const cutoutPaths = [
    ...modules
      .map((m) => polygonsToSvgPath(getModuleCutoutPolygons(m, plate.printTolerance)))
      .filter(Boolean)
      .map((d) => `    <path d="${d}" fill="none" stroke="#ef4444" stroke-width="0.15" />`),
    ...throughCutoutPaths,
  ].join('\n');

  const graphicPaths = graphics
    .map((g) => {
      const d = polygonsToSvgPath(graphicToPolygons2D(g));
      if (!d) return '';
      const color = filaments.find((f) => f.id === g.filamentId)?.color ?? '#000000';
      return `    <path d="${d}" fill="${color}" fill-rule="evenodd" stroke="none" />`;
    })
    .filter(Boolean)
    .join('\n');

  const magnetPaths = [
    ...magnets
      .filter((m) => !m.throughHoles)
      .flatMap((mag) => {
        const out: string[] = [];
        const cb = getMagnetCounterborePolygon(mag);
        if (cb) {
          out.push(
            `    <path d="${polygonsToSvgPath([cb])}" fill="none" stroke="#6366f1" stroke-width="0.15" stroke-dasharray="1.4 0.8" />`
          );
        }
        const d = polygonsToSvgPath([getMagnetPocketPolygon(mag)]);
        if (d) {
          out.push(
            `    <path d="${d}" fill="none" stroke="#0ea5e9" stroke-width="0.15" stroke-dasharray="1 0.8" />`
          );
        }
        return out;
      }),
    ...perimeterCbs
      .filter((pcb) => !pcb.throughHole)
      .map(
        (pcb) =>
          `    <path d="${polygonsToSvgPath([getPerimeterCounterborePolygon(pcb)])}" fill="none" stroke="#6366f1" stroke-width="0.15" stroke-dasharray="1.4 0.8" />`
      ),
  ].join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${W}mm" height="${H}mm" viewBox="0 0 ${W} ${H}">
  <!-- Généré par Faceplate Studio 3D (échelle 1:1 en millimètres) -->
  <g id="OUTLINE">
    <path d="${outlinePath}" fill="none" stroke="#000000" stroke-width="0.2" />
  </g>
  <g id="CUTOUTS">
${cutoutPaths}
  </g>
  <g id="GRAPHICS">
${graphicPaths}
  </g>
  <g id="MAGNETS_BACK">
${magnetPaths}
  </g>
</svg>`;
}

export async function downloadSvg(project: FaceplateProject) {
  const svg = await buildSvg1To1(project);
  triggerDownload(svg, `${sanitizeFilename(project.name)}.svg`, 'image/svg+xml');
}

function dxfPolyline(poly: Pt2[], layer: string, plateHeight: number): string {
  if (poly.length < 3) return '';
  const lines: string[] = [
    '0', 'POLYLINE',
    '8', layer,
    '66', '1',
    '70', '1', // fermé
  ];
  for (const [x, y] of poly) {
    lines.push(
      '0', 'VERTEX',
      '8', layer,
      '10', x.toFixed(4),
      '20', (plateHeight - y).toFixed(4), // Y vers le haut pour CAO
      '30', '0.0'
    );
  }
  lines.push('0', 'SEQEND', '8', layer);
  return lines.join('\n');
}

/**
 * Exporte un fichier DXF R12 (AC1009) en millimètres avec calques CAO standard :
 * OUTLINE, CUTOUTS, GRAPHICS, MAGNETS_BACK.
 */
export async function buildDxf(project: FaceplateProject): Promise<string> {
  await preloadAllFonts();
  const { plate, modules, graphics, magnets } = project;
  const H = plate.height;

  const entities: string[] = [];

  // Contour extérieur
  entities.push(
    dxfPolyline(roundedRectPolygon(0, 0, plate.width, H, plate.cornerRadius, 16), 'OUTLINE', H)
  );

  // Découpes modules
  for (const mod of modules) {
    for (const poly of getModuleCutoutPolygons(mod, plate.printTolerance)) {
      entities.push(dxfPolyline(poly, 'CUTOUTS', H));
    }
  }

  // Graphismes
  for (const g of graphics) {
    for (const poly of graphicToPolygons2D(g)) {
      entities.push(dxfPolyline(poly, 'GRAPHICS', H));
    }
  }

  // Poches aimants au dos (+ lamages collerette) ou découpes traversantes en mode sans aimants
  for (const mag of magnets) {
    if (mag.throughHoles) {
      entities.push(
        dxfPolyline(getMagnetCounterborePolygon(mag) ?? getMagnetPocketPolygon(mag), 'CUTOUTS', H)
      );
      continue;
    }
    const cb = getMagnetCounterborePolygon(mag);
    if (cb) {
      entities.push(dxfPolyline(cb, 'MAGNETS_BACK', H));
    }
    entities.push(dxfPolyline(getMagnetPocketPolygon(mag), 'MAGNETS_BACK', H));
  }
  for (const pcb of getPerimeterCounterbores(project)) {
    entities.push(
      dxfPolyline(getPerimeterCounterborePolygon(pcb), pcb.throughHole ? 'CUTOUTS' : 'MAGNETS_BACK', H)
    );
  }

  const layers = [
    { name: 'OUTLINE', color: 7 },
    { name: 'CUTOUTS', color: 1 },
    { name: 'GRAPHICS', color: 2 },
    { name: 'MAGNETS_BACK', color: 4 },
  ];

  const layerTable = layers
    .map(
      (l) => `0
LAYER
2
${l.name}
70
0
62
${l.color}
6
CONTINUOUS`
    )
    .join('\n');

  return `0
SECTION
2
HEADER
9
$ACADVER
1
AC1009
9
$INSUNITS
70
4
0
ENDSEC
0
SECTION
2
TABLES
0
TABLE
2
LAYER
70
${layers.length}
${layerTable}
0
ENDTAB
0
ENDSEC
0
SECTION
2
ENTITIES
${entities.filter(Boolean).join('\n')}
0
ENDSEC
0
EOF
`;
}

export async function downloadDxf(project: FaceplateProject) {
  const dxf = await buildDxf(project);
  triggerDownload(dxf, `${sanitizeFilename(project.name)}.dxf`, 'application/dxf');
}
