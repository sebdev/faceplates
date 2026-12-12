export type AppTab = 'builder' | 'designer' | 'magnets' | 'preview3d';

export type MarkingMode = 'deboss' | 'emboss' | 'inlay';

export type FontId = 'barlow' | 'chakra' | 'sharetech';

export interface Filament {
  id: string;
  name: string;
  color: string; // hex #RRGGBB
}

export interface PlateConfig {
  presetId: string;
  width: number;          // mm
  height: number;         // mm
  thickness: number;      // mm (ex: 2.2)
  cornerRadius: number;   // mm
  bevelSize: number;      // mm (chanfrein léger sur bord supérieur, 0 = désactivé)
  gridEnabled: boolean;
  cols: number;
  rows: number;
  cellWidth: number;      // mm
  cellHeight: number;     // mm
  printTolerance: number; // mm (jeu ajouté aux diamètres/largeurs des découpes)
  baseFilamentId: string;
  markingMode: MarkingMode;
  markingDepth: number;   // mm (profondeur de gravure/inlay ou hauteur de relief)
  flipFaceDownExport: boolean; // retourner face avant sur le plateau pour export 3D
}

export type CutoutShape =
  | {
      kind: 'circle';
      dx: number; // offset en mm par rapport au centre du module
      dy: number;
      diameter: number;
      keyway?: { width: number; depth: number; angleDeg?: number }; // encoche anti-rotation
    }
  | {
      kind: 'rect';
      dx: number;
      dy: number;
      width: number;
      height: number;
      radius?: number;
    }
  | {
      kind: 'slot';
      dx: number;
      dy: number;
      width: number;
      height: number;
    };

export interface VisualGuide {
  kind: 'circle' | 'rect';
  dx: number;
  dy: number;
  width: number;  // ou diameter pour circle
  height?: number;
  label?: string;
}

export interface ModuleDefinition {
  id: string;
  name: string;
  shortName: string;
  category: 'toggle' | 'button' | 'rotary' | 'analog' | 'custom';
  description: string;
  colSpan: number;
  rowSpan: number;
  verified?: boolean; // false si les cotes du module n'ont pas encore été validées sur matériel réel
  cutouts: CutoutShape[];
  guides: VisualGuide[]; // encombrement visuel (capuchon, écrou, bouton) non découpé
}

export interface PlacedModule {
  id: string;
  moduleId: string;
  // Si sur grille : col/row, sinon x/y libre en mm
  gridLocked: boolean;
  col: number;
  row: number;
  x: number; // centre X en mm
  y: number; // centre Y en mm
  rotation: 0 | 90 | 180 | 270;
  // Surcharges pour module personnalisé
  customShape?: 'circle' | 'rect' | 'slot';
  customWidth?: number;  // ou diamètre si circle
  customHeight?: number;
  customRadius?: number;
  label?: string; // nom interne de repère
}

export type GraphicType = 'text' | 'box' | 'line' | 'arrow' | 'radial' | 'icon';

export interface BaseGraphic {
  id: string;
  type: GraphicType;
  x: number; // mm
  y: number; // mm
  rotation: number; // degrés
  filamentId: string;
  locked?: boolean;
}

export interface TextGraphic extends BaseGraphic {
  type: 'text';
  text: string;
  fontSize: number; // hauteur majuscule approx en mm
  fontId: FontId;
  letterSpacing: number; // mm
  align: 'left' | 'center' | 'right';
}

export interface BoxGraphic extends BaseGraphic {
  type: 'box';
  width: number;
  height: number;
  strokeWidth: number; // mm
  cornerRadius: number;
  title?: string;
  titleFontSize?: number;
  fontId?: FontId;
  filled?: boolean;
}

export interface LineGraphic extends BaseGraphic {
  type: 'line';
  x2: number; // relatif à x (dx)
  y2: number; // relatif à y (dy)
  strokeWidth: number;
  dashed?: boolean;
}

export interface ArrowGraphic extends BaseGraphic {
  type: 'arrow';
  x2: number; // relatif à x (dx)
  y2: number; // relatif à y (dy)
  strokeWidth: number;
  headSize: number;
  doubleHeaded?: boolean;
}

export interface RadialGraphic extends BaseGraphic {
  type: 'radial';
  radius: number;       // rayon intérieur des graduations en mm
  tickLength: number;   // longueur des traits en mm
  strokeWidth: number;
  startAngle: number;   // degrés (-135 = bas gauche, 0 = haut)
  endAngle: number;     // degrés (+135 = bas droit)
  steps: number;        // nombre de traits (>= 2)
  showArc: boolean;
}

export interface IconGraphic extends BaseGraphic {
  type: 'icon';
  iconId: string;
  size: number; // taille en mm
}

export type GraphicElement =
  | TextGraphic
  | BoxGraphic
  | LineGraphic
  | ArrowGraphic
  | RadialGraphic
  | IconGraphic;

export interface MagnetPocket {
  id: string;
  shape: 'circle' | 'rect';
  x: number; // centre X en mm
  y: number; // centre Y en mm
  diameter: number; // mm (pour circle)
  width: number;    // mm (pour rect)
  height: number;   // mm (pour rect)
  depth: number;    // mm (épaisseur aimant)
  xyClearance: number;    // mm (jeu radial/diamètre pour press-fit)
  depthClearance: number; // mm (jeu en profondeur en mode poche simple)
  // Lamage extérieur + coupelle centrale porte-aimant (collerette de vis Switchology)
  counterboreEnabled?: boolean;
  counterboreDiameter?: number; // mm (ex: 9.5)
  counterboreDepth?: number;    // mm (ex: 1.4)
  magnetSeatDepth?: number;     // mm — profondeur de la face d'appui de l'aimant depuis le dos (ex: 1.0)
  magnetRecessDepth?: number;   // mm — hauteur du rebord de centrage de la coupelle (ex: 0.3 ; 0 = plot plat)
  magnetCupWall?: number;       // mm — épaisseur de paroi vers l'extérieur de la coupelle (ex: 1.4)
  throughHoles?: boolean;       // si true : trou traversant plein au Ø du lamage (sans aimant)
}

export interface MagnetDefaults {
  shape: 'circle' | 'rect';
  diameter: number;
  width: number;
  height: number;
  depth: number;
  xyClearance: number;
  depthClearance: number;
  edgeOffset: number; // distance du centre au bord pour placement auto
  counterboreEnabled?: boolean;
  counterboreDiameter?: number;
  counterboreDepth?: number;
  magnetSeatDepth?: number;
  magnetRecessDepth?: number;
  magnetCupWall?: number;
  perimeterCounterbores?: boolean; // demi-collerettes sur les bords + quarts aux 4 coins (sans coupelle aimant)
  throughHoles?: boolean;          // perce complètement la plaque aux collerettes (pose horizontale sans aimants)
}

export interface FaceplateProject {
  version: number;
  name: string;
  plate: PlateConfig;
  filaments: Filament[];
  modules: PlacedModule[];
  graphics: GraphicElement[];
  magnets: MagnetPocket[];
  magnetDefaults: MagnetDefaults;
}

export interface LibraryEntry {
  id: string;
  updatedAt: string;
  project: FaceplateProject;
}

export interface ProjectLibrary {
  version: number;
  activeId: string;
  entries: LibraryEntry[];
}

export type SelectionItem =
  | { kind: 'module'; id: string }
  | { kind: 'graphic'; id: string }
  | { kind: 'magnet'; id: string }
  | null;
