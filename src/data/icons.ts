export interface CockpitIconDef {
  id: string;
  name: string;
  /** Polygones normalisés dans [-0.5, 0.5] × [-0.5, 0.5] (sens anti-horaire = solide, horaire = trou) */
  polygons: [number, number][][];
}

function makeCirclePoly(cx: number, cy: number, r: number, segs = 20, cw = false): [number, number][] {
  const pts: [number, number][] = [];
  for (let i = 0; i < segs; i++) {
    const a = ((cw ? -i : i) / segs) * Math.PI * 2;
    pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
  }
  return pts;
}

function makeRectPoly(x: number, y: number, w: number, h: number): [number, number][] {
  return [
    [x, y],
    [x + w, y],
    [x + w, y + h],
    [x, y + h],
  ];
}

function makeRingPolys(cx: number, cy: number, rOuter: number, rInner: number, segs = 24): [number, number][][] {
  return [makeCirclePoly(cx, cy, rOuter, segs, false), makeCirclePoly(cx, cy, rInner, segs, true)];
}

function makeArcRibbon(
  cx: number,
  cy: number,
  rOuter: number,
  rInner: number,
  startDeg: number,
  endDeg: number,
  segs = 18
): [number, number][] {
  const pts: [number, number][] = [];
  for (let i = 0; i <= segs; i++) {
    const a = ((startDeg + ((endDeg - startDeg) * i) / segs) * Math.PI) / 180;
    pts.push([cx + Math.cos(a) * rOuter, cy + Math.sin(a) * rOuter]);
  }
  for (let i = segs; i >= 0; i--) {
    const a = ((startDeg + ((endDeg - startDeg) * i) / segs) * Math.PI) / 180;
    pts.push([cx + Math.cos(a) * rInner, cy + Math.sin(a) * rInner]);
  }
  return pts;
}

export const COCKPIT_ICONS: CockpitIconDef[] = [
  {
    id: 'power',
    name: 'Alimentation',
    polygons: [
      makeArcRibbon(0, 0.04, 0.44, 0.30, -52, 232, 24),
      makeRectPoly(-0.075, -0.48, 0.15, 0.48),
    ],
  },
  {
    id: 'warning',
    name: 'Alerte / Master Caution',
    polygons: [
      [
        [0, -0.46],
        [0.48, 0.42],
        [-0.48, 0.42],
      ],
      [
        [0, -0.22],
        [-0.27, 0.28],
        [0.27, 0.28],
      ],
      makeRectPoly(-0.055, -0.10, 0.11, 0.24),
      makeRectPoly(-0.055, 0.18, 0.11, 0.08),
    ],
  },
  {
    id: 'crosshair',
    name: 'Cible / Radar',
    polygons: [
      ...makeRingPolys(0, 0, 0.34, 0.23, 24),
      makeRectPoly(-0.05, -0.48, 0.10, 0.26),
      makeRectPoly(-0.05, 0.22, 0.10, 0.26),
      makeRectPoly(-0.48, -0.05, 0.26, 0.10),
      makeRectPoly(0.22, -0.05, 0.26, 0.10),
      makeCirclePoly(0, 0, 0.07, 12, false),
    ],
  },
  {
    id: 'lightning',
    name: 'Électrique / Batterie',
    polygons: [
      [
        [0.08, -0.48],
        [0.02, -0.08],
        [0.32, -0.08],
        [-0.14, 0.48],
        [-0.02, 0.06],
        [-0.30, 0.06],
      ],
    ],
  },
  {
    id: 'light',
    name: 'Éclairage',
    polygons: [
      ...makeRingPolys(0, 0, 0.22, 0.11, 18),
      makeRectPoly(-0.05, -0.48, 0.10, 0.18),
      makeRectPoly(-0.05, 0.30, 0.10, 0.18),
      makeRectPoly(-0.48, -0.05, 0.18, 0.10),
      makeRectPoly(0.30, -0.05, 0.18, 0.10),
      // diagonales
      [
        [-0.36, -0.30],
        [-0.30, -0.36],
        [-0.17, -0.23],
        [-0.23, -0.17],
      ],
      [
        [0.30, -0.36],
        [0.36, -0.30],
        [0.23, -0.17],
        [0.17, -0.23],
      ],
      [
        [-0.36, 0.30],
        [-0.23, 0.17],
        [-0.17, 0.23],
        [-0.30, 0.36],
      ],
      [
        [0.17, 0.23],
        [0.23, 0.17],
        [0.36, 0.30],
        [0.30, 0.36],
      ],
    ],
  },
  {
    id: 'gear',
    name: 'Train d’atterrissage',
    polygons: [
      makeRectPoly(-0.06, -0.45, 0.12, 0.56),
      makeRectPoly(-0.34, -0.45, 0.68, 0.12),
      ...makeRingPolys(0, 0.22, 0.24, 0.10, 20),
    ],
  },
  {
    id: 'arrow-up',
    name: 'Flèche Haut',
    polygons: [
      [
        [0, -0.46],
        [0.38, -0.02],
        [0.15, -0.02],
        [0.15, 0.46],
        [-0.15, 0.46],
        [-0.15, -0.02],
        [-0.38, -0.02],
      ],
    ],
  },
  {
    id: 'lock',
    name: 'Verrouillage / Safe',
    polygons: [
      makeArcRibbon(0, -0.12, 0.28, 0.16, 180, 360, 16),
      makeRectPoly(-0.36, -0.08, 0.72, 0.54),
      makeCirclePoly(0, 0.18, 0.10, 14, true),
    ],
  },
  {
    id: 'radio',
    name: 'Radio / Comm',
    polygons: [
      makeCirclePoly(0, 0.12, 0.11, 14, false),
      makeRectPoly(-0.05, 0.12, 0.10, 0.36),
      makeArcRibbon(0, 0.12, 0.30, 0.21, -145, -35, 14),
      makeArcRibbon(0, 0.12, 0.46, 0.37, -145, -35, 16),
    ],
  },
  {
    id: 'shield',
    name: 'Bouclier / Défense',
    polygons: [
      [
        [0, -0.46],
        [0.40, -0.30],
        [0.36, 0.12],
        [0, 0.48],
        [-0.36, 0.12],
        [-0.40, -0.30],
      ],
      [
        [0, -0.32],
        [-0.26, -0.20],
        [-0.23, 0.08],
        [0, 0.32],
        [0.23, 0.08],
        [0.26, -0.20],
      ],
    ],
  },
];

export function getCockpitIcon(id: string): CockpitIconDef {
  return COCKPIT_ICONS.find((i) => i.id === id) ?? COCKPIT_ICONS[0];
}
