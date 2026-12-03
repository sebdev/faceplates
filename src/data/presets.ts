import {
  FaceplateProject,
  Filament,
  MagnetDefaults,
  PlateConfig,
} from '../types/project';
import { generateAutoMagnets, getGridCellCenter } from '../utils/geometry2d';

export interface PlatePreset {
  id: string;
  name: string;
  description: string;
  config: Partial<PlateConfig>;
}

/**
 * Dimensions officielles Switchology 3×5 : 7.0" × 4.2" = 178 × 107 mm (15 emplacements).
 * Tous les paramètres restent ajustables au 0.1 mm dans l'interface.
 */
export const PLATE_PRESETS: PlatePreset[] = [
  {
    id: 'switchology-3x5',
    name: 'Switchology Base 3×5',
    description: '178 × 107 mm (7" × 4.2") — 15 emplacements modulaires',
    config: {
      presetId: 'switchology-3x5',
      width: 178,
      height: 107,
      thickness: 2.2,
      cornerRadius: 4,
      bevelSize: 0.4,
      gridEnabled: true,
      cols: 5,
      rows: 3,
      cellWidth: 34,
      cellHeight: 34,
    },
  },
  {
    id: 'switchology-3x6',
    name: 'Switchology Étendu 3×6',
    description: '212 × 107 mm — 18 emplacements modulaires',
    config: {
      presetId: 'switchology-3x6',
      width: 212,
      height: 107,
      thickness: 2.2,
      cornerRadius: 4,
      bevelSize: 0.4,
      gridEnabled: true,
      cols: 6,
      rows: 3,
      cellWidth: 34,
      cellHeight: 34,
    },
  },
  {
    id: 'compact-2x4',
    name: 'Compact 2×4',
    description: '144 × 74 mm — 8 emplacements modulaires',
    config: {
      presetId: 'compact-2x4',
      width: 144,
      height: 74,
      thickness: 2.2,
      cornerRadius: 4,
      bevelSize: 0.4,
      gridEnabled: true,
      cols: 4,
      rows: 2,
      cellWidth: 34,
      cellHeight: 34,
    },
  },
  {
    id: 'diy-custom',
    name: 'Boîtier DIY Libre',
    description: 'Dimensions et placement entièrement libres (sans grille imposée)',
    config: {
      presetId: 'diy-custom',
      width: 160,
      height: 100,
      thickness: 2.5,
      cornerRadius: 3,
      bevelSize: 0.4,
      gridEnabled: false,
      cols: 4,
      rows: 3,
      cellWidth: 34,
      cellHeight: 34,
    },
  },
];

export const DEFAULT_FILAMENTS: Filament[] = [
  { id: 'fil-base', name: 'PLA Noir Mat (Base)', color: '#1b1e24' },
  { id: 'fil-white', name: 'PLA Blanc (Texte)', color: '#f1f5f9' },
  { id: 'fil-amber', name: 'PLA Jaune Cockpit', color: '#f59e0b' },
  { id: 'fil-red', name: 'PLA Rouge Alerte', color: '#ef4444' },
  { id: 'fil-cyan', name: 'PLA Cyan Instrument', color: '#38bdf8' },
];

/** Aimants Ø 3 mm × 1 mm d'épaisseur par défaut (spécifiés par l'utilisateur) */
export const DEFAULT_MAGNET_DEFAULTS: MagnetDefaults = {
  shape: 'circle',
  diameter: 3.0,
  width: 6.0,
  height: 3.0,
  depth: 1.0,
  xyClearance: 0.15,
  depthClearance: 0.15,
  edgeOffset: 4.5,
};

function makeBasePlate(): PlateConfig {
  return {
    presetId: 'switchology-3x5',
    width: 178,
    height: 107,
    thickness: 2.2,
    cornerRadius: 4,
    bevelSize: 0.4,
    gridEnabled: true,
    cols: 5,
    rows: 3,
    cellWidth: 34,
    cellHeight: 34,
    printTolerance: 0.2,
    baseFilamentId: 'fil-base',
    markingMode: 'inlay',
    markingDepth: 0.45,
    flipFaceDownExport: false,
  };
}

export function createEmptyProject(): FaceplateProject {
  const plate = makeBasePlate();
  const project: FaceplateProject = {
    version: 1,
    name: 'Switchology 3×5 — Nouveau',
    plate,
    filaments: DEFAULT_FILAMENTS.map((f) => ({ ...f })),
    modules: [],
    graphics: [],
    magnets: [],
    magnetDefaults: { ...DEFAULT_MAGNET_DEFAULTS },
  };
  project.magnets = generateAutoMagnets(project, 'grid-intersections');
  return project;
}

export function createFA18Preset(): FaceplateProject {
  const plate = makeBasePlate();
  const c = (col: number, row: number) => getGridCellCenter(plate, col, row);

  const project: FaceplateProject = {
    version: 1,
    name: 'DCS F/A-18C — Armament & Systems',
    plate,
    filaments: DEFAULT_FILAMENTS.map((f) => ({ ...f })),
    modules: [
      { id: 'm1', moduleId: 'guarded-toggle', gridLocked: true, col: 0, row: 0, ...c(0, 0), rotation: 0 },
      { id: 'm2', moduleId: 'large-toggle', gridLocked: true, col: 1, row: 0, ...c(1, 0), rotation: 0 },
      { id: 'm3', moduleId: 'dual-toggle', gridLocked: true, col: 2, row: 0, ...c(2, 0), rotation: 0 },
      { id: 'm4', moduleId: 'rotary-selector', gridLocked: true, col: 3, row: 0, ...c(3, 0), rotation: 0 },
      { id: 'm5', moduleId: 'rotary-encoder', gridLocked: true, col: 4, row: 0, ...c(4, 0), rotation: 0 },

      { id: 'm6', moduleId: 'push-button-16', gridLocked: true, col: 0, row: 1, ...c(0, 1), rotation: 0 },
      { id: 'm7', moduleId: 'key-single', gridLocked: true, col: 1, row: 1, ...c(1, 1), rotation: 0 },
      { id: 'm8', moduleId: 'key-single', gridLocked: true, col: 2, row: 1, ...c(2, 1), rotation: 0 },
      { id: 'm9', moduleId: 'small-keys-2', gridLocked: true, col: 3, row: 1, ...c(3, 1), rotation: 0 },
      { id: 'm10', moduleId: 'rotary-encoder', gridLocked: true, col: 4, row: 1, ...c(4, 1), rotation: 0 },

      { id: 'm11', moduleId: 'large-toggle', gridLocked: true, col: 0, row: 2, ...c(0, 2), rotation: 0 },
      { id: 'm12', moduleId: 'large-toggle', gridLocked: true, col: 1, row: 2, ...c(1, 2), rotation: 0 },
      { id: 'm13', moduleId: 'dual-toggle', gridLocked: true, col: 2, row: 2, ...c(2, 2), rotation: 0 },
      { id: 'm14', moduleId: 'mini-joystick', gridLocked: true, col: 3, row: 2, ...c(3, 2), rotation: 0 },
      { id: 'm15', moduleId: 'slider-vertical', gridLocked: true, col: 4, row: 2, ...c(4, 2), rotation: 0 },
    ],
    graphics: [
      // Cadres de regroupement aéronautiques
      {
        id: 'g-box-1',
        type: 'box',
        x: 5,
        y: 4,
        width: 66,
        height: 65,
        strokeWidth: 0.7,
        cornerRadius: 2,
        title: 'MASTER ARM',
        titleFontSize: 3.4,
        fontId: 'barlow',
        rotation: 0,
        filamentId: 'fil-amber',
      },
      {
        id: 'g-box-2',
        type: 'box',
        x: 74,
        y: 4,
        width: 99,
        height: 31,
        strokeWidth: 0.65,
        cornerRadius: 2,
        title: 'SENSOR / RADAR',
        titleFontSize: 3.2,
        fontId: 'barlow',
        rotation: 0,
        filamentId: 'fil-white',
      },
      {
        id: 'g-box-3',
        type: 'box',
        x: 5,
        y: 72,
        width: 100,
        height: 31,
        strokeWidth: 0.65,
        cornerRadius: 2,
        title: 'EXT LIGHTS & GEAR',
        titleFontSize: 3.2,
        fontId: 'barlow',
        rotation: 0,
        filamentId: 'fil-white',
      },
      // Labels autour des modules rangée 0
      { id: 'g-t1', type: 'text', x: c(0, 0).x, y: c(0, 0).y - 11.5, text: 'ARM', fontSize: 3.6, fontId: 'barlow', letterSpacing: 0.4, align: 'center', rotation: 0, filamentId: 'fil-red' },
      { id: 'g-t2', type: 'text', x: c(0, 0).x, y: c(0, 0).y + 13.5, text: 'SAFE', fontSize: 3.0, fontId: 'barlow', letterSpacing: 0.3, align: 'center', rotation: 0, filamentId: 'fil-white' },
      { id: 'g-t3', type: 'text', x: c(1, 0).x, y: c(1, 0).y - 11.5, text: 'LASER', fontSize: 3.3, fontId: 'barlow', letterSpacing: 0.3, align: 'center', rotation: 0, filamentId: 'fil-white' },
      { id: 'g-t4', type: 'text', x: c(1, 0).x, y: c(1, 0).y + 12.5, text: 'OFF', fontSize: 2.8, fontId: 'barlow', letterSpacing: 0.2, align: 'center', rotation: 0, filamentId: 'fil-white' },
      { id: 'g-t5', type: 'text', x: c(2, 0).x - 7.5, y: c(2, 0).y - 10, text: 'FLIR', fontSize: 2.8, fontId: 'barlow', letterSpacing: 0.2, align: 'center', rotation: 0, filamentId: 'fil-white' },
      { id: 'g-t6', type: 'text', x: c(2, 0).x + 7.5, y: c(2, 0).y - 10, text: 'LTD', fontSize: 2.8, fontId: 'barlow', letterSpacing: 0.2, align: 'center', rotation: 0, filamentId: 'fil-white' },
      { id: 'g-t7', type: 'text', x: c(3, 0).x, y: c(3, 0).y + 13, text: 'RDR MODE', fontSize: 2.8, fontId: 'barlow', letterSpacing: 0.2, align: 'center', rotation: 0, filamentId: 'fil-white' },
      { id: 'g-rad1', type: 'radial', x: c(3, 0).x, y: c(3, 0).y, radius: 9.5, tickLength: 2.5, strokeWidth: 0.6, startAngle: -120, endAngle: 120, steps: 5, showArc: true, rotation: 0, filamentId: 'fil-white' },
      { id: 'g-t8', type: 'text', x: c(4, 0).x, y: c(4, 0).y + 13, text: 'HDG / CRS', fontSize: 2.8, fontId: 'barlow', letterSpacing: 0.2, align: 'center', rotation: 0, filamentId: 'fil-white' },
      { id: 'g-rad2', type: 'radial', x: c(4, 0).x, y: c(4, 0).y, radius: 9.5, tickLength: 2.0, strokeWidth: 0.55, startAngle: -135, endAngle: 135, steps: 9, showArc: false, rotation: 0, filamentId: 'fil-cyan' },

      // Rangée 1
      { id: 'g-t9', type: 'text', x: c(0, 1).x, y: c(0, 1).y - 12.5, text: 'JETTISON', fontSize: 3.1, fontId: 'barlow', letterSpacing: 0.2, align: 'center', rotation: 0, filamentId: 'fil-red' },
      { id: 'g-t10', type: 'text', x: c(1, 1).x, y: c(1, 1).y - 12.5, text: 'A/A', fontSize: 3.3, fontId: 'barlow', letterSpacing: 0.3, align: 'center', rotation: 0, filamentId: 'fil-amber' },
      { id: 'g-t11', type: 'text', x: c(2, 1).x, y: c(2, 1).y - 12.5, text: 'A/G', fontSize: 3.3, fontId: 'barlow', letterSpacing: 0.3, align: 'center', rotation: 0, filamentId: 'fil-amber' },
      { id: 'g-t12', type: 'text', x: c(3, 1).x, y: c(3, 1).y - 14, text: 'CMDS', fontSize: 2.8, fontId: 'barlow', letterSpacing: 0.2, align: 'center', rotation: 0, filamentId: 'fil-white' },
      { id: 'g-t13', type: 'text', x: c(4, 1).x, y: c(4, 1).y + 13, text: 'HUD BRT', fontSize: 2.8, fontId: 'barlow', letterSpacing: 0.2, align: 'center', rotation: 0, filamentId: 'fil-white' },

      // Rangée 2
      { id: 'g-t14', type: 'text', x: c(0, 2).x, y: c(0, 2).y - 10.5, text: 'GEAR', fontSize: 3.1, fontId: 'barlow', letterSpacing: 0.3, align: 'center', rotation: 0, filamentId: 'fil-white' },
      { id: 'g-t15', type: 'text', x: c(1, 2).x, y: c(1, 2).y - 10.5, text: 'HOOK', fontSize: 3.1, fontId: 'barlow', letterSpacing: 0.3, align: 'center', rotation: 0, filamentId: 'fil-white' },
      { id: 'g-t16', type: 'text', x: c(2, 2).x, y: c(2, 2).y - 10.5, text: 'NAV / STROBE', fontSize: 2.6, fontId: 'barlow', letterSpacing: 0.2, align: 'center', rotation: 0, filamentId: 'fil-white' },
      { id: 'g-t17', type: 'text', x: c(3, 2).x, y: c(3, 2).y - 13, text: 'TDC SLEW', fontSize: 2.8, fontId: 'barlow', letterSpacing: 0.2, align: 'center', rotation: 0, filamentId: 'fil-cyan' },
      { id: 'g-t18', type: 'text', x: c(4, 2).x, y: c(4, 2).y - 14.5, text: 'ZOOM', fontSize: 2.8, fontId: 'barlow', letterSpacing: 0.2, align: 'center', rotation: 0, filamentId: 'fil-white' },

      // Icônes et flèches
      { id: 'g-ico1', type: 'icon', x: 64, y: 12, iconId: 'warning', size: 6.5, rotation: 0, filamentId: 'fil-amber' },
      { id: 'g-arr1', type: 'arrow', x: c(4, 2).x - 8, y: c(4, 2).y + 8, x2: 0, y2: -16, strokeWidth: 0.7, headSize: 2.4, doubleHeaded: true, rotation: 0, filamentId: 'fil-white' },
    ],
    magnets: [],
    magnetDefaults: { ...DEFAULT_MAGNET_DEFAULTS },
  };
  project.magnets = generateAutoMagnets(project, 'grid-intersections');
  return project;
}

export function createStarCitizenPreset(): FaceplateProject {
  const plate = makeBasePlate();
  const c = (col: number, row: number) => getGridCellCenter(plate, col, row);

  const project: FaceplateProject = {
    version: 1,
    name: 'Star Citizen — Ship Command',
    plate,
    filaments: DEFAULT_FILAMENTS.map((f) => ({ ...f })),
    modules: [
      { id: 'sc1', moduleId: 'large-toggle', gridLocked: true, col: 0, row: 0, ...c(0, 0), rotation: 0 },
      { id: 'sc2', moduleId: 'large-toggle', gridLocked: true, col: 1, row: 0, ...c(1, 0), rotation: 0 },
      { id: 'sc3', moduleId: 'large-toggle', gridLocked: true, col: 2, row: 0, ...c(2, 0), rotation: 0 },
      { id: 'sc4', moduleId: 'push-button-16', gridLocked: true, col: 3, row: 0, ...c(3, 0), rotation: 0 },
      { id: 'sc5', moduleId: 'push-button-16', gridLocked: true, col: 4, row: 0, ...c(4, 0), rotation: 0 },

      { id: 'sc6', moduleId: 'key-single', gridLocked: true, col: 0, row: 1, ...c(0, 1), rotation: 0 },
      { id: 'sc7', moduleId: 'key-single', gridLocked: true, col: 1, row: 1, ...c(1, 1), rotation: 0 },
      { id: 'sc8', moduleId: 'key-single', gridLocked: true, col: 2, row: 1, ...c(2, 1), rotation: 0 },
      { id: 'sc9', moduleId: 'rotary-encoder', gridLocked: true, col: 3, row: 1, ...c(3, 1), rotation: 0 },
      { id: 'sc10', moduleId: 'rotary-encoder', gridLocked: true, col: 4, row: 1, ...c(4, 1), rotation: 0 },

      { id: 'sc11', moduleId: 'dual-toggle', gridLocked: true, col: 0, row: 2, ...c(0, 2), rotation: 0 },
      { id: 'sc12', moduleId: 'small-keys-2', gridLocked: true, col: 1, row: 2, ...c(1, 2), rotation: 0 },
      { id: 'sc13', moduleId: 'small-keys-2', gridLocked: true, col: 2, row: 2, ...c(2, 2), rotation: 0 },
      { id: 'sc14', moduleId: 'slider-vertical', gridLocked: true, col: 3, row: 2, ...c(3, 2), rotation: 0 },
      { id: 'sc15', moduleId: 'slider-vertical', gridLocked: true, col: 4, row: 2, ...c(4, 2), rotation: 0 },
    ],
    graphics: [
      { id: 'sc-b1', type: 'box', x: 5, y: 4, width: 100, height: 31, strokeWidth: 0.7, cornerRadius: 2.5, title: 'SHIP POWER', titleFontSize: 3.2, fontId: 'chakra', rotation: 0, filamentId: 'fil-cyan' },
      { id: 'sc-b2', type: 'box', x: 108, y: 4, width: 65, height: 31, strokeWidth: 0.7, cornerRadius: 2.5, title: 'QUANTUM', titleFontSize: 3.2, fontId: 'chakra', rotation: 0, filamentId: 'fil-amber' },
      { id: 'sc-t1', type: 'text', x: c(0, 0).x, y: c(0, 0).y + 12, text: 'FLIGHT RDY', fontSize: 2.8, fontId: 'chakra', letterSpacing: 0.2, align: 'center', rotation: 0, filamentId: 'fil-white' },
      { id: 'sc-t2', type: 'text', x: c(1, 0).x, y: c(1, 0).y + 12, text: 'ENGINES', fontSize: 2.8, fontId: 'chakra', letterSpacing: 0.2, align: 'center', rotation: 0, filamentId: 'fil-white' },
      { id: 'sc-t3', type: 'text', x: c(2, 0).x, y: c(2, 0).y + 12, text: 'SHIELDS', fontSize: 2.8, fontId: 'chakra', letterSpacing: 0.2, align: 'center', rotation: 0, filamentId: 'fil-white' },
      { id: 'sc-t4', type: 'text', x: c(3, 0).x, y: c(3, 0).y + 12.5, text: 'SPOOL', fontSize: 2.9, fontId: 'chakra', letterSpacing: 0.3, align: 'center', rotation: 0, filamentId: 'fil-amber' },
      { id: 'sc-t5', type: 'text', x: c(4, 0).x, y: c(4, 0).y + 12.5, text: 'ENGAGE', fontSize: 2.9, fontId: 'chakra', letterSpacing: 0.3, align: 'center', rotation: 0, filamentId: 'fil-red' },
      { id: 'sc-t6', type: 'text', x: c(0, 1).x, y: c(0, 1).y - 12.5, text: 'SCM / NAV', fontSize: 2.8, fontId: 'chakra', letterSpacing: 0.2, align: 'center', rotation: 0, filamentId: 'fil-cyan' },
      { id: 'sc-t7', type: 'text', x: c(1, 1).x, y: c(1, 1).y - 12.5, text: 'DECOUPLED', fontSize: 2.6, fontId: 'chakra', letterSpacing: 0.1, align: 'center', rotation: 0, filamentId: 'fil-white' },
      { id: 'sc-t8', type: 'text', x: c(2, 1).x, y: c(2, 1).y - 12.5, text: 'VTOL', fontSize: 2.9, fontId: 'chakra', letterSpacing: 0.2, align: 'center', rotation: 0, filamentId: 'fil-white' },
      { id: 'sc-t9', type: 'text', x: c(3, 1).x, y: c(3, 1).y + 13, text: 'SPD LIMIT', fontSize: 2.7, fontId: 'chakra', letterSpacing: 0.2, align: 'center', rotation: 0, filamentId: 'fil-white' },
      { id: 'sc-t10', type: 'text', x: c(4, 1).x, y: c(4, 1).y + 13, text: 'MINING PWR', fontSize: 2.6, fontId: 'chakra', letterSpacing: 0.1, align: 'center', rotation: 0, filamentId: 'fil-amber' },
      { id: 'sc-rad1', type: 'radial', x: c(3, 1).x, y: c(3, 1).y, radius: 9.5, tickLength: 2.2, strokeWidth: 0.6, startAngle: -135, endAngle: 135, steps: 9, showArc: true, rotation: 0, filamentId: 'fil-cyan' },
      { id: 'sc-rad2', type: 'radial', x: c(4, 1).x, y: c(4, 1).y, radius: 9.5, tickLength: 2.2, strokeWidth: 0.6, startAngle: -135, endAngle: 135, steps: 9, showArc: true, rotation: 0, filamentId: 'fil-amber' },
      { id: 'sc-ico1', type: 'icon', x: 97, y: 12, iconId: 'power', size: 6, rotation: 0, filamentId: 'fil-cyan' },
      { id: 'sc-t11', type: 'text', x: c(0, 2).x, y: c(0, 2).y - 10, text: 'DOORS / LOCK', fontSize: 2.5, fontId: 'chakra', letterSpacing: 0.1, align: 'center', rotation: 0, filamentId: 'fil-white' },
      { id: 'sc-t12', type: 'text', x: c(3, 2).x, y: c(3, 2).y - 14.5, text: 'THRUST', fontSize: 2.7, fontId: 'chakra', letterSpacing: 0.2, align: 'center', rotation: 0, filamentId: 'fil-white' },
      { id: 'sc-t13', type: 'text', x: c(4, 2).x, y: c(4, 2).y - 14.5, text: 'LASER', fontSize: 2.7, fontId: 'chakra', letterSpacing: 0.2, align: 'center', rotation: 0, filamentId: 'fil-amber' },
    ],
    magnets: [],
    magnetDefaults: { ...DEFAULT_MAGNET_DEFAULTS },
  };
  project.magnets = generateAutoMagnets(project, 'grid-intersections');
  return project;
}

export const PROJECT_TEMPLATES = [
  { id: 'fa18', name: 'DCS F/A-18C (Switchology 3×5)', create: createFA18Preset },
  { id: 'starcitizen', name: 'Star Citizen Command (3×5)', create: createStarCitizenPreset },
  { id: 'empty', name: 'Switchology 3×5 Vierge', create: createEmptyProject },
];
