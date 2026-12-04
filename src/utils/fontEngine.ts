import * as opentype from 'opentype.js';
import barlowFontUrl from '../assets/fonts/BarlowCondensed-Bold.ttf?url';
import chakraFontUrl from '../assets/fonts/ChakraPetch-Bold.ttf?url';
import sharetechFontUrl from '../assets/fonts/ShareTechMono-Regular.ttf?url';
import { FontId } from '../types/project';

export type Pt2 = [number, number];

export interface FontMeta {
  id: FontId;
  name: string;
  cssFamily: string;
  url: string;
}

export const FONT_LIST: FontMeta[] = [
  {
    id: 'barlow',
    name: 'Barlow Condensed (Aviation)',
    cssFamily: '"Barlow Condensed", sans-serif',
    url: barlowFontUrl,
  },
  {
    id: 'chakra',
    name: 'Chakra Petch (Sci-Fi / Switchology)',
    cssFamily: '"Chakra Petch", sans-serif',
    url: chakraFontUrl,
  },
  {
    id: 'sharetech',
    name: 'Share Tech Mono (Technique)',
    cssFamily: '"Share Tech Mono", monospace',
    url: sharetechFontUrl,
  },
];

const fontCache = new Map<FontId, opentype.Font>();
const loadingPromises = new Map<FontId, Promise<opentype.Font>>();

export async function loadFont(fontId: FontId): Promise<opentype.Font> {
  const cached = fontCache.get(fontId);
  if (cached) return cached;

  const existing = loadingPromises.get(fontId);
  if (existing) return existing;

  const meta = FONT_LIST.find((f) => f.id === fontId) ?? FONT_LIST[0];
  const promise = fetch(meta.url)
    .then((res) => {
      if (!res.ok) throw new Error(`Impossible de charger la police ${meta.url}`);
      return res.arrayBuffer();
    })
    .then((buf) => {
      const font = opentype.parse(buf);
      fontCache.set(fontId, font);
      return font;
    });

  loadingPromises.set(fontId, promise);
  return promise;
}

export async function preloadAllFonts(): Promise<void> {
  await Promise.all(FONT_LIST.map((f) => loadFont(f.id)));
}

export function getLoadedFont(fontId: FontId): opentype.Font | undefined {
  return fontCache.get(fontId);
}

/**
 * Échantillonne une courbe quadratique de Bézier
 */
function sampleQuad(
  p0: Pt2,
  p1: Pt2,
  p2: Pt2,
  steps: number,
  out: Pt2[]
) {
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const mt = 1 - t;
    out.push([
      mt * mt * p0[0] + 2 * mt * t * p1[0] + t * t * p2[0],
      mt * mt * p0[1] + 2 * mt * t * p1[1] + t * t * p2[1],
    ]);
  }
}

/**
 * Échantillonne une courbe cubique de Bézier
 */
function sampleCubic(
  p0: Pt2,
  p1: Pt2,
  p2: Pt2,
  p3: Pt2,
  steps: number,
  out: Pt2[]
) {
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const mt = 1 - t;
    const mt2 = mt * mt;
    const t2 = t * t;
    out.push([
      mt2 * mt * p0[0] + 3 * mt2 * t * p1[0] + 3 * mt * t2 * p2[0] + t2 * t * p3[0],
      mt2 * mt * p0[1] + 3 * mt2 * t * p1[1] + 3 * mt * t2 * p2[1] + t2 * t * p3[1],
    ]);
  }
}

/**
 * Mesure la largeur approximative d'une chaîne en mm pour un fontSize donné (en mm).
 * Note : fontSize représente approximativement la hauteur des majuscules (cap height ≈ 0.72 × em).
 */
export function measureTextWidth(
  text: string,
  fontSize: number,
  fontId: FontId,
  letterSpacing = 0
): number {
  if (!text) return 0;
  const font = getLoadedFont(fontId);
  const emSize = fontSize / 0.72;
  if (!font) {
    return text.length * (fontSize * 0.62 + letterSpacing);
  }
  const lsEm = emSize > 0 ? letterSpacing / emSize : 0;
  return font.getAdvanceWidth(text, emSize, { letterSpacing: lsEm, kerning: true });
}

/**
 * Convertit un texte en polygones 2D (mm, origine haut-gauche, Y vers le bas),
 * centrés verticalement autour de `y` et alignés horizontalement selon `align` autour de `x`.
 */
export function textToPolygons2D(
  text: string,
  x: number,
  y: number,
  fontSize: number,
  fontId: FontId,
  letterSpacing = 0,
  align: 'left' | 'center' | 'right' = 'center',
  rotationDeg = 0,
  curveSteps = 6
): Pt2[][] {
  if (!text.trim()) return [];
  const font = getLoadedFont(fontId);
  if (!font) return [];

  const emSize = fontSize / 0.72;
  const lsEm = emSize > 0 ? letterSpacing / emSize : 0;
  const width = font.getAdvanceWidth(text, emSize, { letterSpacing: lsEm, kerning: true });

  let startX = 0;
  if (align === 'center') startX = -width / 2;
  else if (align === 'right') startX = -width;

  // Baseline centrée verticalement pour que y corresponde au centre visuel des majuscules
  const baselineY = fontSize * 0.48;
  const path = font.getPath(text, startX, baselineY, emSize, {
    letterSpacing: lsEm,
    kerning: true,
  });

  const contours: Pt2[][] = [];
  let current: Pt2[] = [];
  let cursor: Pt2 = [0, 0];

  for (const cmd of path.commands) {
    if (cmd.type === 'M' && cmd.x !== undefined && cmd.y !== undefined) {
      if (current.length >= 3) contours.push(current);
      cursor = [cmd.x, cmd.y];
      current = [cursor];
    } else if (cmd.type === 'L' && cmd.x !== undefined && cmd.y !== undefined) {
      const next: Pt2 = [cmd.x, cmd.y];
      if (Math.hypot(next[0] - cursor[0], next[1] - cursor[1]) > 1e-4) {
        current.push(next);
        cursor = next;
      }
    } else if (
      cmd.type === 'Q' &&
      cmd.x1 !== undefined &&
      cmd.y1 !== undefined &&
      cmd.x !== undefined &&
      cmd.y !== undefined
    ) {
      const p1: Pt2 = [cmd.x1, cmd.y1];
      const p2: Pt2 = [cmd.x, cmd.y];
      sampleQuad(cursor, p1, p2, curveSteps, current);
      cursor = p2;
    } else if (
      cmd.type === 'C' &&
      cmd.x1 !== undefined &&
      cmd.y1 !== undefined &&
      cmd.x2 !== undefined &&
      cmd.y2 !== undefined &&
      cmd.x !== undefined &&
      cmd.y !== undefined
    ) {
      const p1: Pt2 = [cmd.x1, cmd.y1];
      const p2: Pt2 = [cmd.x2, cmd.y2];
      const p3: Pt2 = [cmd.x, cmd.y];
      sampleCubic(cursor, p1, p2, p3, curveSteps, current);
      cursor = p3;
    } else if (cmd.type === 'Z') {
      if (current.length >= 3) {
        // Retire le dernier point s'il est identique au premier
        const first = current[0];
        const last = current[current.length - 1];
        if (Math.hypot(first[0] - last[0], first[1] - last[1]) < 1e-4) {
          current.pop();
        }
        if (current.length >= 3) contours.push(current);
      }
      current = [];
    }
  }
  if (current.length >= 3) contours.push(current);

  const rad = (rotationDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);

  return contours.map((poly) =>
    poly.map(([px, py]): Pt2 => [
      x + px * cos - py * sin,
      y + px * sin + py * cos,
    ])
  );
}
