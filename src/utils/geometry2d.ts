import { getCockpitIcon } from '../data/icons';
import { getModuleDef } from '../data/modules';
import {
  CutoutShape,
  FaceplateProject,
  GraphicElement,
  MagnetPocket,
  PlacedModule,
  PlateConfig,
} from '../types/project';
import { measureTextWidth, Pt2, textToPolygons2D } from './fontEngine';

export function getGridOrigin(plate: PlateConfig): { originX: number; originY: number } {
  const gridW = plate.cols * plate.cellWidth;
  const gridH = plate.rows * plate.cellHeight;
  return {
    originX: (plate.width - gridW) / 2,
    originY: (plate.height - gridH) / 2,
  };
}

export function getGridCellCenter(
  plate: PlateConfig,
  col: number,
  row: number,
  colSpan = 1,
  rowSpan = 1
): { x: number; y: number } {
  const { originX, originY } = getGridOrigin(plate);
  return {
    x: Number((originX + (col + colSpan / 2) * plate.cellWidth).toFixed(2)),
    y: Number((originY + (row + rowSpan / 2) * plate.cellHeight).toFixed(2)),
  };
}

/**
 * Retourne l'emprise effective (colonnes × lignes) d'un module en tenant compte de sa rotation (90°/270°).
 */
export function getModuleSpan(
  moduleId: string,
  rotation: 0 | 90 | 180 | 270 = 0
): { colSpan: number; rowSpan: number } {
  const def = getModuleDef(moduleId);
  const swapped = rotation === 90 || rotation === 270;
  return {
    colSpan: swapped ? def.rowSpan : def.colSpan,
    rowSpan: swapped ? def.colSpan : def.rowSpan,
  };
}

/**
 * Teste si deux modules sur grille occupent au moins une cellule en commun.
 */
export function modulesOverlapOnGrid(
  a: { col: number; row: number; colSpan: number; rowSpan: number },
  b: { col: number; row: number; colSpan: number; rowSpan: number }
): boolean {
  return (
    a.col < b.col + b.colSpan &&
    a.col + a.colSpan > b.col &&
    a.row < b.row + b.rowSpan &&
    a.row + a.rowSpan > b.row
  );
}

/**
 * Teste si une cellule (col, row) est occupée par au moins un module verrouillé sur la grille.
 */
export function isGridCellOccupied(
  modules: PlacedModule[],
  col: number,
  row: number
): boolean {
  return modules.some((m) => {
    if (!m.gridLocked) return false;
    const { colSpan, rowSpan } = getModuleSpan(m.moduleId, m.rotation);
    return col >= m.col && col < m.col + colSpan && row >= m.row && row < m.row + rowSpan;
  });
}

/**
 * Retourne le module verrouillé sur la grille occupant la cellule (col, row), s'il existe.
 */
export function findGridModuleAtCell(
  modules: PlacedModule[],
  col: number,
  row: number,
  excludeId?: string
): PlacedModule | null {
  return (
    modules.find((m) => {
      if (!m.gridLocked || m.id === excludeId) return false;
      const { colSpan, rowSpan } = getModuleSpan(m.moduleId, m.rotation);
      return col >= m.col && col < m.col + colSpan && row >= m.row && row < m.row + rowSpan;
    }) ?? null
  );
}

export type GridDropPlan =
  | { kind: 'none' }
  | {
      kind: 'move';
      draggedId: string;
      destCol: number;
      destRow: number;
      colSpan: number;
      rowSpan: number;
    }
  | {
      kind: 'swap';
      draggedId: string;
      otherId: string;
      draggedDestCol: number;
      draggedDestRow: number;
      draggedColSpan: number;
      draggedRowSpan: number;
      otherDestCol: number;
      otherDestRow: number;
      otherColSpan: number;
      otherRowSpan: number;
    }
  | {
      kind: 'invalid';
      destCol: number;
      destRow: number;
      colSpan: number;
      rowSpan: number;
    };

/**
 * Calcule le résultat d'un glisser-déposer d'un module sur la grille :
 * - déplacement si l'emplacement cible est libre,
 * - échange (swap) si on relâche sur un autre module (avec vérification d'absence de collision),
 * - 'invalid' si l'opération provoquerait un chevauchement avec un 3e module.
 */
export function computeGridDropPlan(
  plate: PlateConfig,
  modules: PlacedModule[],
  draggedId: string,
  cursorCol: number,
  cursorRow: number
): GridDropPlan {
  const dragged = modules.find((m) => m.id === draggedId);
  if (!dragged || !dragged.gridLocked) return { kind: 'none' };

  const dSpan = getModuleSpan(dragged.moduleId, dragged.rotation);
  const clampedCursorCol = Math.max(0, Math.min(plate.cols - 1, cursorCol));
  const clampedCursorRow = Math.max(0, Math.min(plate.rows - 1, cursorRow));

  // Vérifier si le curseur est directement au-dessus d'un autre module (cas d'échange prioritaire)
  const hovered = findGridModuleAtCell(modules, clampedCursorCol, clampedCursorRow, draggedId);
  if (hovered) {
    const oSpan = getModuleSpan(hovered.moduleId, hovered.rotation);
    const dDestCol = Math.max(0, Math.min(Math.max(0, plate.cols - dSpan.colSpan), hovered.col));
    const dDestRow = Math.max(0, Math.min(Math.max(0, plate.rows - dSpan.rowSpan), hovered.row));
    const oDestCol = Math.max(0, Math.min(Math.max(0, plate.cols - oSpan.colSpan), dragged.col));
    const oDestRow = Math.max(0, Math.min(Math.max(0, plate.rows - oSpan.rowSpan), dragged.row));

    const dRect = { col: dDestCol, row: dDestRow, colSpan: dSpan.colSpan, rowSpan: dSpan.rowSpan };
    const oRect = { col: oDestCol, row: oDestRow, colSpan: oSpan.colSpan, rowSpan: oSpan.rowSpan };

    const overlapEachOther = modulesOverlapOnGrid(dRect, oRect);
    const overlapOthers = modules.some((m) => {
      if (!m.gridLocked || m.id === draggedId || m.id === hovered.id) return false;
      const sp = getModuleSpan(m.moduleId, m.rotation);
      const mRect = { col: m.col, row: m.row, colSpan: sp.colSpan, rowSpan: sp.rowSpan };
      return modulesOverlapOnGrid(dRect, mRect) || modulesOverlapOnGrid(oRect, mRect);
    });

    if (!overlapEachOther && !overlapOthers) {
      return {
        kind: 'swap',
        draggedId,
        otherId: hovered.id,
        draggedDestCol: dDestCol,
        draggedDestRow: dDestRow,
        draggedColSpan: dSpan.colSpan,
        draggedRowSpan: dSpan.rowSpan,
        otherDestCol: oDestCol,
        otherDestRow: oDestRow,
        otherColSpan: oSpan.colSpan,
        otherRowSpan: oSpan.rowSpan,
      };
    }

    return {
      kind: 'invalid',
      destCol: dDestCol,
      destRow: dDestRow,
      colSpan: dSpan.colSpan,
      rowSpan: dSpan.rowSpan,
    };
  }

  // Sinon, tentative de déplacement sur la case libre
  const destCol = Math.max(0, Math.min(Math.max(0, plate.cols - dSpan.colSpan), clampedCursorCol));
  const destRow = Math.max(0, Math.min(Math.max(0, plate.rows - dSpan.rowSpan), clampedCursorRow));

  if (destCol === dragged.col && destRow === dragged.row) {
    return { kind: 'none' };
  }

  const dRect = { col: destCol, row: destRow, colSpan: dSpan.colSpan, rowSpan: dSpan.rowSpan };
  const overlapping = modules.filter((m) => {
    if (!m.gridLocked || m.id === draggedId) return false;
    const sp = getModuleSpan(m.moduleId, m.rotation);
    return modulesOverlapOnGrid(dRect, {
      col: m.col,
      row: m.row,
      colSpan: sp.colSpan,
      rowSpan: sp.rowSpan,
    });
  });

  if (overlapping.length === 0) {
    return {
      kind: 'move',
      draggedId,
      destCol,
      destRow,
      colSpan: dSpan.colSpan,
      rowSpan: dSpan.rowSpan,
    };
  }

  return {
    kind: 'invalid',
    destCol,
    destRow,
    colSpan: dSpan.colSpan,
    rowSpan: dSpan.rowSpan,
  };
}

/**
 * Teste si une intersection interne (c, r) de la grille se trouve à l'intérieur d'un module multi-emplacements
 * (dans ce cas, il n'y a ni vis ni aimant à cet endroit).
 */
export function isIntersectionInsideModule(
  modules: PlacedModule[],
  c: number,
  r: number
): boolean {
  return modules.some((m) => {
    if (!m.gridLocked) return false;
    const { colSpan, rowSpan } = getModuleSpan(m.moduleId, m.rotation);
    if (colSpan === 1 && rowSpan === 1) return false;
    // Strictement à l'intérieur ou traversant l'axe interne d'un module 2×2 / 1×2 / 1×3
    const insideX = c > m.col && c < m.col + colSpan;
    const insideY = r > m.row && r < m.row + rowSpan;
    const onSpanX = c >= m.col && c <= m.col + colSpan;
    const onSpanY = r >= m.row && r <= m.row + rowSpan;
    return (insideX && insideY) || (insideX && onSpanY && rowSpan > 1) || (insideY && onSpanX && colSpan > 1);
  });
}

export function rotatePoint(x: number, y: number, deg: number): Pt2 {
  if (!deg) return [x, y];
  const r = (deg * Math.PI) / 180;
  const c = Math.cos(r);
  const s = Math.sin(r);
  return [x * c - y * s, x * s + y * c];
}

export function transformPolygons(
  polys: Pt2[][],
  tx: number,
  ty: number,
  deg = 0
): Pt2[][] {
  const r = (deg * Math.PI) / 180;
  const c = Math.cos(r);
  const s = Math.sin(r);
  return polys.map((poly) =>
    poly.map(([px, py]): Pt2 => [tx + px * c - py * s, ty + px * s + py * c])
  );
}

export function circlePolygon(cx: number, cy: number, radius: number, segs = 40): Pt2[] {
  const pts: Pt2[] = [];
  for (let i = 0; i < segs; i++) {
    const a = (i / segs) * Math.PI * 2;
    pts.push([cx + Math.cos(a) * radius, cy + Math.sin(a) * radius]);
  }
  return pts;
}

export function roundedRectPolygon(
  x: number,
  y: number,
  w: number,
  h: number,
  r = 0,
  arcSegs = 8
): Pt2[] {
  const rr = Math.max(0, Math.min(r, w / 2 - 0.001, h / 2 - 0.001));
  if (rr <= 0.01) {
    return [
      [x, y],
      [x + w, y],
      [x + w, y + h],
      [x, y + h],
    ];
  }
  const pts: Pt2[] = [];
  const corners: Array<{ cx: number; cy: number; start: number; end: number }> = [
    { cx: x + w - rr, cy: y + rr, start: -Math.PI / 2, end: 0 },
    { cx: x + w - rr, cy: y + h - rr, start: 0, end: Math.PI / 2 },
    { cx: x + rr, cy: y + h - rr, start: Math.PI / 2, end: Math.PI },
    { cx: x + rr, cy: y + rr, start: Math.PI, end: (3 * Math.PI) / 2 },
  ];
  for (const corner of corners) {
    for (let i = 0; i <= arcSegs; i++) {
      const a = corner.start + ((corner.end - corner.start) * i) / arcSegs;
      pts.push([corner.cx + Math.cos(a) * rr, corner.cy + Math.sin(a) * rr]);
    }
  }
  return pts;
}

export function slotPolygon(cx: number, cy: number, w: number, h: number, arcSegs = 12): Pt2[] {
  const r = Math.min(w, h) / 2;
  return roundedRectPolygon(cx - w / 2, cy - h / 2, w, h, r, arcSegs);
}

/**
 * Construit un segment épais (capsule rectangulaire ou biseautée) entre p1 et p2
 */
export function thickenSegment(p1: Pt2, p2: Pt2, width: number): Pt2[] | null {
  const dx = p2[0] - p1[0];
  const dy = p2[1] - p1[1];
  const len = Math.hypot(dx, dy);
  if (len < 1e-4 || width <= 0) return null;
  const nx = (-dy / len) * (width / 2);
  const ny = (dx / len) * (width / 2);
  return [
    [p1[0] + nx, p1[1] + ny],
    [p2[0] + nx, p2[1] + ny],
    [p2[0] - nx, p2[1] - ny],
    [p1[0] - nx, p1[1] - ny],
  ];
}

/**
 * Génère les formes de découpe effectives d'un module placé (gère custom-cutout)
 */
export function getEffectiveCutouts(mod: PlacedModule): CutoutShape[] {
  if (mod.moduleId === 'custom-cutout') {
    const shape = mod.customShape ?? 'circle';
    const w = mod.customWidth ?? 12;
    const h = mod.customHeight ?? 12;
    const r = mod.customRadius ?? 1;
    if (shape === 'circle') {
      return [{ kind: 'circle', dx: 0, dy: 0, diameter: w }];
    }
    if (shape === 'slot') {
      return [{ kind: 'slot', dx: 0, dy: 0, width: w, height: h }];
    }
    return [{ kind: 'rect', dx: 0, dy: 0, width: w, height: h, radius: r }];
  }
  return getModuleDef(mod.moduleId).cutouts;
}

/**
 * Polygones 2D (en mm, coordonnées plaque) de toutes les découpes d'un module
 */
export function getModuleCutoutPolygons(
  mod: PlacedModule,
  tolerance = 0
): Pt2[][] {
  const cutouts = getEffectiveCutouts(mod);
  const polys: Pt2[][] = [];

  for (const c of cutouts) {
    if (c.kind === 'circle') {
      const r = (c.diameter + tolerance) / 2;
      const base = circlePolygon(c.dx, c.dy, r, 48);
      polys.push(base);
      if (c.keyway) {
        const kw = c.keyway.width + tolerance * 0.6;
        const kd = c.keyway.depth + tolerance * 0.4;
        const angle = ((c.keyway.angleDeg ?? 90) * Math.PI) / 180;
        // Petit rectangle chevauchant le bord du cercle pour former l'encoche
        const cos = Math.cos(angle);
        const sin = Math.sin(angle);
        const cx = c.dx + cos * (r + kd / 2 - 0.4);
        const cy = c.dy + sin * (r + kd / 2 - 0.4);
        const rect = roundedRectPolygon(-kd / 2 - 0.4, -kw / 2, kd + 0.8, kw, 0.2, 4);
        const rotated = rect.map(([px, py]): Pt2 => [
          cx + px * cos - py * sin,
          cy + px * sin + py * cos,
        ]);
        polys.push(rotated);
      }
    } else if (c.kind === 'rect') {
      const w = c.width + tolerance;
      const h = c.height + tolerance;
      polys.push(roundedRectPolygon(c.dx - w / 2, c.dy - h / 2, w, h, c.radius ?? 0.5, 8));
    } else if (c.kind === 'slot') {
      const w = c.width + tolerance;
      const h = c.height + tolerance;
      polys.push(slotPolygon(c.dx, c.dy, w, h, 12));
    }
  }

  return transformPolygons(polys, mod.x, mod.y, mod.rotation);
}

/**
 * Polygone 2D d'une poche d'aimant (en mm, coordonnées plaque)
 */
export function getMagnetPocketPolygon(magnet: MagnetPocket): Pt2[] {
  if (magnet.shape === 'circle') {
    const r = (magnet.diameter + magnet.xyClearance) / 2;
    return circlePolygon(magnet.x, magnet.y, r, 32);
  }
  const w = magnet.width + magnet.xyClearance;
  const h = magnet.height + magnet.xyClearance;
  return roundedRectPolygon(magnet.x - w / 2, magnet.y - h / 2, w, h, 0.4, 4);
}

/**
 * Polygone 2D du lamage extérieur (collerette de vis Switchology) si activé (ou en mode trous traversants).
 */
export function getMagnetCounterborePolygon(magnet: MagnetPocket): Pt2[] | null {
  if (!magnet.counterboreEnabled && !magnet.throughHoles) return null;
  const dia = magnet.counterboreDiameter ?? 9.0;
  if (dia <= 0.5) return null;
  return circlePolygon(magnet.x, magnet.y, dia / 2, 40);
}

/** Épaisseur de paroi par défaut (mm) du rebord de la coupelle centrale porte-aimant */
export const MAGNET_CUP_WALL = 1.4;

/**
 * Diamètre extérieur (mm) de la coupelle centrale porte-aimant en mode lamage.
 * Retourne null si le lamage est désactivé, en mode trous traversants, ou trop étroit pour loger une coupelle.
 */
export function getMagnetCupOuterDiameter(magnet: {
  shape: 'circle' | 'rect';
  diameter: number;
  width: number;
  height: number;
  xyClearance: number;
  counterboreEnabled?: boolean;
  counterboreDiameter?: number;
  magnetCupWall?: number;
  throughHoles?: boolean;
}): number | null {
  if (!magnet.counterboreEnabled || magnet.throughHoles) return null;
  const cbDia = magnet.counterboreDiameter ?? 9.0;
  const wall = Math.max(0.4, magnet.magnetCupWall ?? MAGNET_CUP_WALL);
  const innerSpan =
    magnet.shape === 'circle'
      ? magnet.diameter + magnet.xyClearance
      : Math.hypot(magnet.width + magnet.xyClearance, magnet.height + magnet.xyClearance);
  const desiredOuter = innerSpan + 2 * wall;
  if (desiredOuter >= cbDia - 0.6) return null;
  return Number(desiredOuter.toFixed(2));
}

/**
 * Polygone 2D du bord extérieur de la coupelle centrale porte-aimant (mm, coordonnées plaque).
 */
export function getMagnetCupOuterPolygon(magnet: MagnetPocket): Pt2[] | null {
  const outerDia = getMagnetCupOuterDiameter(magnet);
  if (!outerDia) return null;
  return circlePolygon(magnet.x, magnet.y, outerDia / 2, 36);
}

export interface PerimeterCounterbore {
  x: number;
  y: number;
  diameter: number;
  depth: number;
  kind: 'corner' | 'edge';
  throughHole: boolean;
}

/**
 * Calcule les dégagements de collerettes périphériques (demi-collerettes sur les bords
 * et quarts de collerettes aux 4 coins de la grille Switchology), sans support d'aimant.
 */
export function getPerimeterCounterbores(project: FaceplateProject): PerimeterCounterbore[] {
  const { plate, magnetDefaults } = project;
  const isThrough = !!magnetDefaults.throughHoles;
  if (!plate.gridEnabled || (!magnetDefaults.counterboreEnabled && !isThrough)) return [];
  if (magnetDefaults.perimeterCounterbores === false) return [];

  const diameter = magnetDefaults.counterboreDiameter ?? 9.0;
  const depth = isThrough ? plate.thickness + 2 : Math.max(0.1, magnetDefaults.counterboreDepth ?? 1.4);
  if (diameter <= 0.5) return [];

  const { originX, originY } = getGridOrigin(plate);
  const out: PerimeterCounterbore[] = [];

  for (let c = 0; c <= plate.cols; c++) {
    for (let r = 0; r <= plate.rows; r++) {
      const isEdgeC = c === 0 || c === plate.cols;
      const isEdgeR = r === 0 || r === plate.rows;
      if (!isEdgeC && !isEdgeR) continue;
      out.push({
        x: Number((originX + c * plate.cellWidth).toFixed(2)),
        y: Number((originY + r * plate.cellHeight).toFixed(2)),
        diameter,
        depth,
        kind: isEdgeC && isEdgeR ? 'corner' : 'edge',
        throughHole: isThrough,
      });
    }
  }
  return out;
}

export function getPerimeterCounterborePolygon(cb: PerimeterCounterbore): Pt2[] {
  return circlePolygon(cb.x, cb.y, cb.diameter / 2, 40);
}

export interface PolyGroup {
  polys: Pt2[][];
  /**
   * 'union' = tous les polygones sont des pleins unis entre eux ;
   * 'nonzero' = contours orientés (pleins + trous internes) tolérant les chevauchements ;
   * 'evenodd' = contours avec trous internes (ex. glyphes TTF, anneaux)
   */
  mode: 'union' | 'nonzero' | 'evenodd';
}

/**
 * Convertit un élément graphique 2D en groupes de polygones avec règle de remplissage exacte
 * (évite tout artefact EvenOdd aux chevauchements de segments, flèches, cadres et icônes).
 */
export function graphicToPolyGroups2D(el: GraphicElement): PolyGroup[] {
  switch (el.type) {
    case 'text': {
      const polys = textToPolygons2D(
        el.text,
        el.x,
        el.y,
        el.fontSize,
        el.fontId,
        el.letterSpacing,
        el.align,
        el.rotation
      );
      return polys.length ? [{ polys, mode: 'evenodd' }] : [];
    }

    case 'line': {
      const polys: Pt2[][] = [];
      const dx = el.x2;
      const dy = el.y2;
      const len = Math.hypot(dx, dy);
      if (len < 0.05) return [];
      if (!el.dashed) {
        const seg = thickenSegment([0, 0], [dx, dy], el.strokeWidth);
        if (seg) polys.push(seg);
      } else {
        const dash = Math.max(1.8, el.strokeWidth * 3);
        const gap = Math.max(1.2, el.strokeWidth * 2.2);
        let d = 0;
        while (d < len) {
          const dEnd = Math.min(len, d + dash);
          const p1: Pt2 = [(dx * d) / len, (dy * d) / len];
          const p2: Pt2 = [(dx * dEnd) / len, (dy * dEnd) / len];
          const seg = thickenSegment(p1, p2, el.strokeWidth);
          if (seg) polys.push(seg);
          d += dash + gap;
        }
      }
      return [{ polys: transformPolygons(polys, el.x, el.y, el.rotation), mode: 'union' }];
    }

    case 'arrow': {
      const polys: Pt2[][] = [];
      const dx = el.x2;
      const dy = el.y2;
      const len = Math.hypot(dx, dy);
      if (len < 0.2) return [];
      const ux = dx / len;
      const uy = dy / len;
      const nx = -uy;
      const ny = ux;
      const hs = Math.min(el.headSize, len * 0.45);
      const hw = hs * 0.6;

      const startOffset = el.doubleHeaded ? hs * 0.75 : 0;
      const endOffset = hs * 0.75;
      if (len > startOffset + endOffset) {
        const shaft = thickenSegment(
          [ux * startOffset, uy * startOffset],
          [dx - ux * endOffset, dy - uy * endOffset],
          el.strokeWidth
        );
        if (shaft) polys.push(shaft);
      }

      polys.push([
        [dx, dy],
        [dx - ux * hs + nx * hw, dy - uy * hs + ny * hw],
        [dx - ux * hs - nx * hw, dy - uy * hs - ny * hw],
      ]);

      if (el.doubleHeaded) {
        polys.push([
          [0, 0],
          [ux * hs + nx * hw, uy * hs + ny * hw],
          [ux * hs - nx * hw, uy * hs - ny * hw],
        ]);
      }

      return [{ polys: transformPolygons(polys, el.x, el.y, el.rotation), mode: 'union' }];
    }

    case 'box': {
      const w = el.width;
      const h = el.height;
      const sw = el.strokeWidth;
      const r = Math.min(el.cornerRadius, w / 2 - 0.1, h / 2 - 0.1);

      if (el.filled) {
        return [
          {
            polys: transformPolygons([roundedRectPolygon(0, 0, w, h, r, 10)], el.x, el.y, el.rotation),
            mode: 'union',
          },
        ];
      }

      const title = el.title?.trim() ?? '';
      const tSize = el.titleFontSize ?? 3.2;
      const tFont = el.fontId ?? 'barlow';

      if (!title) {
        const outer = roundedRectPolygon(-sw / 2, -sw / 2, w + sw, h + sw, r + sw / 2, 10);
        const inner = roundedRectPolygon(
          sw / 2,
          sw / 2,
          Math.max(0.2, w - sw),
          Math.max(0.2, h - sw),
          Math.max(0, r - sw / 2),
          10
        ).reverse();
        return [{ polys: transformPolygons([outer, inner], el.x, el.y, el.rotation), mode: 'evenodd' }];
      }

      const borderPolys: Pt2[][] = [];
      const titleW = measureTextWidth(title, tSize, tFont, 0.25);
      const gapPad = 1.8;
      const gapHalf = Math.min(w / 2 - r - 1, titleW / 2 + gapPad);
      const midX = w / 2;
      const gapLeft = Math.max(r + 0.5, midX - gapHalf);
      const gapRight = Math.min(w - r - 0.5, midX + gapHalf);

      const pathPts: Pt2[] = [];
      const pushArc = (cx: number, cy: number, rad: number, a0: number, a1: number, segs = 8) => {
        if (rad <= 0.05) {
          pathPts.push([cx, cy]);
          return;
        }
        for (let i = 0; i <= segs; i++) {
          const a = a0 + ((a1 - a0) * i) / segs;
          pathPts.push([cx + Math.cos(a) * rad, cy + Math.sin(a) * rad]);
        }
      };

      pathPts.push([gapRight, 0]);
      pushArc(w - r, r, r, -Math.PI / 2, 0);
      pushArc(w - r, h - r, r, 0, Math.PI / 2);
      pushArc(r, h - r, r, Math.PI / 2, Math.PI);
      pushArc(r, r, r, Math.PI, (3 * Math.PI) / 2);
      pathPts.push([gapLeft, 0]);

      for (let i = 0; i < pathPts.length - 1; i++) {
        const seg = thickenSegment(pathPts[i], pathPts[i + 1], sw);
        if (seg) borderPolys.push(seg);
        borderPolys.push(circlePolygon(pathPts[i][0], pathPts[i][1], sw / 2, 12));
      }
      borderPolys.push(
        circlePolygon(pathPts[pathPts.length - 1][0], pathPts[pathPts.length - 1][1], sw / 2, 12)
      );

      const titlePolys = textToPolygons2D(title, midX, 0, tSize, tFont, 0.25, 'center', 0);
      const groups: PolyGroup[] = [
        { polys: transformPolygons(borderPolys, el.x, el.y, el.rotation), mode: 'union' },
      ];
      if (titlePolys.length > 0) {
        groups.push({
          polys: transformPolygons(titlePolys, el.x, el.y, el.rotation),
          mode: 'evenodd',
        });
      }
      return groups;
    }

    case 'radial': {
      const polys: Pt2[][] = [];
      const steps = Math.max(2, Math.round(el.steps));
      for (let i = 0; i < steps; i++) {
        const deg = el.startAngle + ((el.endAngle - el.startAngle) * i) / (steps - 1);
        const rad = ((deg - 90) * Math.PI) / 180;
        const p1: Pt2 = [Math.cos(rad) * el.radius, Math.sin(rad) * el.radius];
        const p2: Pt2 = [
          Math.cos(rad) * (el.radius + el.tickLength),
          Math.sin(rad) * (el.radius + el.tickLength),
        ];
        const seg = thickenSegment(p1, p2, el.strokeWidth);
        if (seg) polys.push(seg);
      }

      if (el.showArc) {
        const arcSegs = Math.max(16, Math.ceil(Math.abs(el.endAngle - el.startAngle) / 6));
        const rOuter = el.radius + el.strokeWidth / 2;
        const rInner = Math.max(0.5, el.radius - el.strokeWidth / 2);
        const ribbon: Pt2[] = [];
        for (let i = 0; i <= arcSegs; i++) {
          const deg = el.startAngle + ((el.endAngle - el.startAngle) * i) / arcSegs;
          const rad = ((deg - 90) * Math.PI) / 180;
          ribbon.push([Math.cos(rad) * rOuter, Math.sin(rad) * rOuter]);
        }
        for (let i = arcSegs; i >= 0; i--) {
          const deg = el.startAngle + ((el.endAngle - el.startAngle) * i) / arcSegs;
          const rad = ((deg - 90) * Math.PI) / 180;
          ribbon.push([Math.cos(rad) * rInner, Math.sin(rad) * rInner]);
        }
        polys.push(ribbon);
      }

      return [{ polys: transformPolygons(polys, el.x, el.y, el.rotation), mode: 'union' }];
    }

    case 'icon': {
      const icon = getCockpitIcon(el.iconId);
      const scaled = icon.polygons.map((poly) =>
        poly.map(([px, py]): Pt2 => [px * el.size, py * el.size])
      );
      return [{ polys: transformPolygons(scaled, el.x, el.y, el.rotation), mode: 'nonzero' }];
    }
  }
}

/**
 * Convertit un élément graphique 2D en liste plate de polygones (utile pour SVG/DXF).
 */
export function graphicToPolygons2D(el: GraphicElement): Pt2[][] {
  return graphicToPolyGroups2D(el).flatMap((g) => g.polys);
}

export interface Bounds2D {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  cx: number;
  cy: number;
  width: number;
  height: number;
}

/**
 * Calcule la boîte englobante exacte (en mm) d'un élément graphique à partir de ses polygones 2D.
 */
export function getGraphicBounds(el: GraphicElement): Bounds2D {
  const polys = graphicToPolygons2D(el);
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;

  for (const poly of polys) {
    for (const [x, y] of poly) {
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  }

  if (!Number.isFinite(minX)) {
    // Fallback si texte vide ou police non encore chargée
    if (el.type === 'box') {
      minX = el.x;
      maxX = el.x + el.width;
      minY = el.y;
      maxY = el.y + el.height;
    } else if (el.type === 'line' || el.type === 'arrow') {
      minX = Math.min(el.x, el.x + el.x2);
      maxX = Math.max(el.x, el.x + el.x2);
      minY = Math.min(el.y, el.y + el.y2);
      maxY = Math.max(el.y, el.y + el.y2);
    } else {
      minX = el.x - 2;
      maxX = el.x + 2;
      minY = el.y - 2;
      maxY = el.y + 2;
    }
  }

  return {
    minX,
    maxX,
    minY,
    maxY,
    // Pour une graduation radiale, le centre de référence est toujours le centre exact de l'arc (el.x, el.y)
    cx: el.type === 'radial' ? el.x : (minX + maxX) / 2,
    cy: el.type === 'radial' ? el.y : (minY + maxY) / 2,
    width: Math.max(0.01, maxX - minX),
    height: Math.max(0.01, maxY - minY),
  };
}

/**
 * Calcule la boîte englobante des découpes d'un module placé (fallback sur un carré 12×12 si module vide).
 */
export function getModuleCutoutBounds(mod: PlacedModule, tolerance = 0): Bounds2D {
  const polys = getModuleCutoutPolygons(mod, tolerance);
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;

  for (const poly of polys) {
    for (const [x, y] of poly) {
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  }

  if (!Number.isFinite(minX)) {
    return {
      minX: mod.x - 6,
      maxX: mod.x + 6,
      minY: mod.y - 6,
      maxY: mod.y + 6,
      cx: mod.x,
      cy: mod.y,
      width: 12,
      height: 12,
    };
  }

  return {
    minX,
    maxX,
    minY,
    maxY,
    cx: (minX + maxX) / 2,
    cy: (minY + maxY) / 2,
    width: Math.max(0.01, maxX - minX),
    height: Math.max(0.01, maxY - minY),
  };
}

export function polygonsToSvgPath(polys: Pt2[][]): string {
  return polys
    .filter((p) => p.length >= 3)
    .map(
      (poly) =>
        `M ${poly[0][0].toFixed(3)} ${poly[0][1].toFixed(3)} ` +
        poly
          .slice(1)
          .map(([x, y]) => `L ${x.toFixed(3)} ${y.toFixed(3)}`)
          .join(' ') +
        ' Z'
    )
    .join(' ');
}

export interface MagnetSteppedDepths {
  counterboreEnabled: boolean;
  counterboreDepth: number; // profondeur lamage extérieur depuis z = 0 (ex: 1.4 mm)
  seatDepth: number;        // profondeur de la face d'appui de l'aimant depuis z = 0 (ex: 1.0 mm)
  lipHeight: number;        // hauteur du rebord de centrage de la coupelle (ex: 0.3 mm ; 0 = plot plat)
  cupBottomZ: number;       // distance du bord inférieur de la coupelle depuis z = 0 (ex: 0.7 mm)
  totalDepth: number;       // profondeur maximale creusée depuis z = 0 = max(counterboreDepth, seatDepth)
}

/**
 * Calcule les profondeurs d'usinage d'une poche d'aimant (mode simple ou lamage + coupelle porte-aimant).
 */
export function getMagnetSteppedDepths(mag: {
  depth: number;
  depthClearance: number;
  counterboreEnabled?: boolean;
  counterboreDepth?: number;
  magnetSeatDepth?: number;
  magnetRecessDepth?: number;
}): MagnetSteppedDepths {
  if (mag.counterboreEnabled) {
    const counterboreDepth = Math.max(0.1, mag.counterboreDepth ?? 1.4);
    const seatDepth = Math.max(0.1, mag.magnetSeatDepth ?? mag.depth);
    const lipHeight = Math.max(0, Math.min(seatDepth, mag.magnetRecessDepth ?? 0.3));
    const cupBottomZ = Math.max(0, seatDepth - lipHeight);
    return {
      counterboreEnabled: true,
      counterboreDepth,
      seatDepth,
      lipHeight,
      cupBottomZ,
      totalDepth: Math.max(counterboreDepth, seatDepth),
    };
  }
  const totalDepth = Math.max(0.1, mag.depth + mag.depthClearance);
  return {
    counterboreEnabled: false,
    counterboreDepth: 0,
    seatDepth: totalDepth,
    lipHeight: totalDepth,
    cupBottomZ: 0,
    totalDepth,
  };
}

/**
 * Profondeur totale maximale usinée au dos de la plaque pour la poche d'aimant (mm).
 */
export function getMagnetPocketDepth(mag: {
  depth: number;
  depthClearance: number;
  counterboreEnabled?: boolean;
  counterboreDepth?: number;
  magnetSeatDepth?: number;
  magnetRecessDepth?: number;
}): number {
  return getMagnetSteppedDepths(mag).totalDepth;
}

export interface MagnetDiagnostic {
  magnetId: string;
  severity: 'ok' | 'warning' | 'error';
  messages: string[];
  remainingWall: number;
}

/**
 * Analyse la sécurité mécanique et les collisions de chaque poche d'aimant
 */
export function analyzeMagnets(project: FaceplateProject): MagnetDiagnostic[] {
  const { plate, modules, magnets } = project;
  const tol = plate.printTolerance;

  // Pré-calcul des géométries de découpes (cercles et rectangles arrondis) pour détection de collision exacte
  type CutoutShape =
    | { kind: 'circle'; x: number; y: number; r: number }
    | { kind: 'rect'; x: number; y: number; hw: number; hh: number; cr: number };

  const cutoutShapes: CutoutShape[] = [];
  for (const mod of modules) {
    const cutouts = getEffectiveCutouts(mod);
    const rotated90 = Math.abs(mod.rotation % 180) === 90;
    for (const c of cutouts) {
      const [rx, ry] = rotatePoint(c.dx, c.dy, mod.rotation);
      const cx = mod.x + rx;
      const cy = mod.y + ry;
      if (c.kind === 'circle') {
        const r = (c.diameter + tol) / 2 + (c.keyway ? c.keyway.depth : 0);
        cutoutShapes.push({ kind: 'circle', x: cx, y: cy, r });
      } else {
        const w = c.width + tol;
        const h = c.height + tol;
        const hw = (rotated90 ? h : w) / 2;
        const hh = (rotated90 ? w : h) / 2;
        const cr =
          c.kind === 'slot'
            ? Math.min(hw, hh)
            : Math.min(c.radius ?? 0.5, hw, hh);
        cutoutShapes.push({ kind: 'rect', x: cx, y: cy, hw, hh, cr });
      }
    }
  }

  return magnets.map((mag) => {
    const messages: string[] = [];
    let severity: 'ok' | 'warning' | 'error' = 'ok';

    const isThrough = !!mag.throughHoles;
    const pocketDepth = isThrough ? plate.thickness : getMagnetPocketDepth(mag);
    const remainingWall = isThrough ? 0 : Number((plate.thickness - pocketDepth).toFixed(2));
    const innerRadius =
      mag.shape === 'circle'
        ? (mag.diameter + mag.xyClearance) / 2
        : Math.hypot(mag.width + mag.xyClearance, mag.height + mag.xyClearance) / 2;
    const magRadius =
      mag.counterboreEnabled || isThrough
        ? Math.max(innerRadius, (mag.counterboreDiameter ?? 9.0) / 2)
        : innerRadius;

    if (!isThrough) {
      if (remainingWall <= 0.05) {
        severity = 'error';
        messages.push(`Traverse la plaque ! (paroi restante ${remainingWall} mm)`);
      } else if (remainingWall < 0.6) {
        severity = 'warning';
        messages.push(`Paroi fine au-dessus de l'aimant (${remainingWall} mm < 0.6 mm)`);
      } else if (
        plate.markingMode !== 'emboss' &&
        remainingWall - plate.markingDepth < 0.35
      ) {
        severity = 'warning';
        messages.push(
          `Risque de percement sous gravure (${(remainingWall - plate.markingDepth).toFixed(2)} mm)`
        );
      }
    }

    // Distance aux bords
    const minEdge = Math.min(
      mag.x - magRadius,
      plate.width - (mag.x + magRadius),
      mag.y - magRadius,
      plate.height - (mag.y + magRadius)
    );
    if (minEdge < 0.4) {
      severity = 'error';
      messages.push(`Sort du bord de la plaque (marge ${minEdge.toFixed(1)} mm)`);
    } else if (minEdge < 1.2) {
      if (severity === 'ok') severity = 'warning';
      messages.push(`Très proche du bord (${minEdge.toFixed(1)} mm)`);
    }

    // Collision découpes (distance exacte au cercle ou au rectangle arrondi)
    for (const shape of cutoutShapes) {
      let gap: number;
      if (shape.kind === 'circle') {
        gap = Math.hypot(mag.x - shape.x, mag.y - shape.y) - (magRadius + shape.r);
      } else {
        const qx = Math.abs(mag.x - shape.x) - (shape.hw - shape.cr);
        const qy = Math.abs(mag.y - shape.y) - (shape.hh - shape.cr);
        const distToRect =
          Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) +
          Math.min(Math.max(qx, qy), 0) -
          shape.cr;
        gap = distToRect - magRadius;
      }
      if (gap < 0.2) {
        severity = 'error';
        messages.push(`Collision avec une découpe de module`);
        break;
      } else if (gap < 1.0) {
        if (severity === 'ok') severity = 'warning';
        messages.push(`Paroi fine vers une découpe (${gap.toFixed(1)} mm)`);
        break;
      }
    }

    return { magnetId: mag.id, severity, messages, remainingWall };
  });
}

/**
 * Génère automatiquement les poches d'aimants aux intersections de la grille Switchology
 * (points d'ancrage entre modules), en évitant automatiquement toute collision avec les découpes.
 */
export function generateAutoMagnets(project: FaceplateProject): MagnetPocket[] {
  const { plate, magnetDefaults } = project;

  const coords: Array<[number, number]> = [];
  const addUnique = (x: number, y: number) => {
    const rx = Number(x.toFixed(2));
    const ry = Number(y.toFixed(2));
    if (rx < 1.5 || rx > plate.width - 1.5 || ry < 1.5 || ry > plate.height - 1.5) return;
    if (coords.some(([cx, cy]) => Math.hypot(cx - rx, cy - ry) < 4)) return;
    coords.push([rx, ry]);
  };

  const { originX, originY } = getGridOrigin(plate);

  // Intersections de la grille Switchology (vis/points d'ancrage entre modules, hors intérieur des multi-slots)
  for (let c = 1; c < plate.cols; c++) {
    for (let r = 1; r < plate.rows; r++) {
      if (isIntersectionInsideModule(project.modules, c, r)) continue;
      addUnique(originX + c * plate.cellWidth, originY + r * plate.cellHeight);
    }
  }

  const rawMagnets: MagnetPocket[] = coords.map(([x, y], idx) => ({
    id: `mag-${Date.now()}-${idx}`,
    shape: magnetDefaults.shape,
    x,
    y,
    diameter: magnetDefaults.diameter,
    width: magnetDefaults.width,
    height: magnetDefaults.height,
    depth: magnetDefaults.depth,
    xyClearance: magnetDefaults.xyClearance,
    depthClearance: magnetDefaults.depthClearance,
    counterboreEnabled: magnetDefaults.counterboreEnabled,
    counterboreDiameter: magnetDefaults.counterboreDiameter,
    counterboreDepth: magnetDefaults.counterboreDepth,
    magnetSeatDepth: magnetDefaults.magnetSeatDepth,
    magnetRecessDepth: magnetDefaults.magnetRecessDepth,
    magnetCupWall: magnetDefaults.magnetCupWall,
    throughHoles: magnetDefaults.throughHoles,
  }));

  // Filtrer uniquement ceux qui ne rentrent pas en collision directe avec un trou existant
  const testProject: FaceplateProject = { ...project, magnets: rawMagnets };
  const diags = analyzeMagnets(testProject);
  return rawMagnets.filter((_, i) => {
    const d = diags[i];
    return !d.messages.some((msg) => msg.includes('Collision') || msg.includes('Sort du bord'));
  });
}
