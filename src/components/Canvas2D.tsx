import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Cpu,
  Crosshair,
  Eye,
  EyeOff,
  Layers,
  Lightbulb,
  Magnet,
  Maximize2,
  RotateCcw,
  RotateCw,
  Trash2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { getModuleDef } from '../data/modules';
import { getModuleText, useI18n } from '../i18n';
import { ProjectStore } from '../store/useProjectStore';
import { ModuleHardwareBody, ModuleHardwareDefs } from './ModuleHardwareSvg';
import {
  AppTab,
  BoxGraphic,
  GraphicElement,
  LineGraphic,
  ArrowGraphic,
  PlacedModule,
} from '../types/project';
import {
  Bounds2D,
  computeGridDropPlan,
  getGraphicBounds,
  getGridOrigin,
  getMagnetCounterborePolygon,
  getMagnetCupOuterPolygon,
  getMagnetPocketPolygon,
  getModuleCutoutPolygons,
  getModuleSpan,
  getPerimeterCounterborePolygon,
  getPerimeterCounterbores,
  graphicToPolyGroups2D,
  isGridCellOccupied,
  isIntersectionInsideModule,
  MagnetDiagnostic,
  modulesOverlapOnGrid,
  polygonsToSvgPath,
  roundedRectPolygon,
} from '../utils/geometry2d';

interface Canvas2DProps {
  store: ProjectStore;
  activeTab: AppTab;
  activeModuleTool: string | null;
  draggingCatalogModuleId?: string | null;
  onClearCatalogDrag?: () => void;
  magnetDiagnostics: MagnetDiagnostic[];
  fontsLoaded: boolean;
  referenceModuleId?: string | null;
  pickingModuleTarget?: boolean;
  onPickReferenceModule?: (moduleId: string) => void;
}

interface SnapTarget {
  pos: number;
  kind: 'module' | 'plate' | 'graphic';
}

interface ActiveSmartGuide {
  axis: 'x' | 'y';
  pos: number;
  kind: 'module' | 'plate' | 'graphic';
}

type DragState =
  | { kind: 'pan'; startClientX: number; startClientY: number; origX: number; origY: number }
  | {
      kind: 'marquee';
      startMmX: number;
      startMmY: number;
      currMmX: number;
      currMmY: number;
      additive: boolean;
    }
  | {
      kind: 'move-graphics';
      items: Array<{ id: string; origX: number; origY: number }>;
      startMmX: number;
      startMmY: number;
      groupBounds: Bounds2D;
      xTargets: SnapTarget[];
      yTargets: SnapTarget[];
    }
  | {
      kind: 'resize-box';
      id: string;
      startMmX: number;
      startMmY: number;
      origW: number;
      origH: number;
    }
  | {
      kind: 'move-vector-end';
      id: string;
      startMmX: number;
      startMmY: number;
      origX2: number;
      origY2: number;
    }
  | {
      kind: 'move-module';
      id: string;
      startMmX: number;
      startMmY: number;
      origX: number;
      origY: number;
    }
  | {
      kind: 'drag-grid-module';
      id: string;
      startMmX: number;
      startMmY: number;
      currMmX: number;
      currMmY: number;
      active: boolean; // devient true après 2.5 mm de mouvement (distingue clic et drag)
      cursorCol: number;
      cursorRow: number;
    }
  | {
      kind: 'move-magnet';
      id: string;
      startMmX: number;
      startMmY: number;
      origX: number;
      origY: number;
    };

export const Canvas2D: React.FC<Canvas2DProps> = ({
  store,
  activeTab,
  activeModuleTool,
  draggingCatalogModuleId = null,
  onClearCatalogDrag,
  magnetDiagnostics,
  fontsLoaded,
  referenceModuleId = null,
  pickingModuleTarget = false,
  onPickReferenceModule,
}) => {
  const { locale, tr } = useI18n();
  const { project, selection, selectedGraphicIds, setSelection } = store;
  const { plate } = project;

  const viewportRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [snapMm, setSnapMm] = useState<number>(0.5);
  const [smartGuidesEnabled, setSmartGuidesEnabled] = useState(true);
  const [activeGuides, setActiveGuides] = useState<ActiveSmartGuide[]>([]);
  const [showGuides, setShowGuides] = useState(true);
  const [showHardware, setShowHardware] = useState(true);
  const [showBacklight, setShowBacklight] = useState(true);
  const [showFaceplateInBuilder, setShowFaceplateInBuilder] = useState(false);
  const [showMagnetsXray, setShowMagnetsXray] = useState(false);
  const [cursorMm, setCursorMm] = useState<{ x: number; y: number } | null>(null);
  const [drag, setDrag] = useState<DragState | null>(null);
  const [moduleMenu, setModuleMenu] = useState<{
    moduleId: string;
    left: number;
    top: number;
  } | null>(null);
  const [catalogDropPreview, setCatalogDropPreview] = useState<{
    moduleId: string;
    col: number;
    row: number;
    colSpan: number;
    rowSpan: number;
    valid: boolean;
  } | null>(null);

  useEffect(() => {
    setModuleMenu(null);
    setCatalogDropPreview(null);
  }, [activeTab]);

  useEffect(() => {
    if (!draggingCatalogModuleId) {
      setCatalogDropPreview(null);
    }
  }, [draggingCatalogModuleId]);

  const isControlPanelView = activeTab === 'builder' && showHardware && !showFaceplateInBuilder;
  const shouldShowGraphics =
    activeTab === 'designer' || (activeTab === 'builder' && showFaceplateInBuilder);
  const shouldShowMagnets = activeTab === 'magnets' || showMagnetsXray;

  const filamentMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const f of project.filaments) map.set(f.id, f.color);
    return map;
  }, [project.filaments]);

  const diagMap = useMemo(() => {
    const map = new Map<string, MagnetDiagnostic>();
    for (const d of magnetDiagnostics) map.set(d.magnetId, d);
    return map;
  }, [magnetDiagnostics]);

  const baseColor = filamentMap.get(plate.baseFilamentId) ?? '#1b1e24';

  const pad = 26;
  const baseViewW = plate.width + pad * 2;
  const baseViewH = plate.height + pad * 2;
  const viewW = baseViewW / zoom;
  const viewH = baseViewH / zoom;
  const viewX = -pad + (baseViewW - viewW) / 2 - pan.x;
  const viewY = -pad + (baseViewH - viewH) / 2 - pan.y;

  const snap = useCallback(
    (v: number) => {
      if (snapMm <= 0) return Number(v.toFixed(2));
      return Number((Math.round(v / snapMm) * snapMm).toFixed(2));
    },
    [snapMm]
  );

  const clientToMm = useCallback(
    (clientX: number, clientY: number) => {
      const svg = svgRef.current;
      if (!svg) return { x: 0, y: 0 };
      const pt = svg.createSVGPoint();
      pt.x = clientX;
      pt.y = clientY;
      const ctm = svg.getScreenCTM();
      if (!ctm) return { x: 0, y: 0 };
      const res = pt.matrixTransform(ctm.inverse());
      return { x: res.x, y: res.y };
    },
    []
  );

  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    setModuleMenu(null);
    const factor = e.deltaY < 0 ? 1.12 : 0.89;
    setZoom((z) => Math.max(0.45, Math.min(8, Number((z * factor).toFixed(3)))));
  };

  const handleSvgMouseDown = (e: React.MouseEvent<SVGSVGElement>) => {
    setModuleMenu(null);
    // Clic milieu ou Alt+clic pour déplacer la vue
    if (e.button === 1 || (e.button === 0 && e.altKey)) {
      e.preventDefault();
      setDrag({
        kind: 'pan',
        startClientX: e.clientX,
        startClientY: e.clientY,
        origX: pan.x,
        origY: pan.y,
      });
      return;
    }

    if (e.target === svgRef.current || (e.target as Element).getAttribute('data-bg') === 'true') {
      const mm = clientToMm(e.clientX, e.clientY);
      if (
        activeTab === 'magnets' &&
        mm.x >= 0 &&
        mm.x <= plate.width &&
        mm.y >= 0 &&
        mm.y <= plate.height
      ) {
        store.addMagnet(snap(mm.x), snap(mm.y));
      } else if (activeTab === 'designer' && e.button === 0) {
        if (!e.shiftKey) setSelection(null);
        setDrag({
          kind: 'marquee',
          startMmX: mm.x,
          startMmY: mm.y,
          currMmX: mm.x,
          currMmY: mm.y,
          additive: e.shiftKey,
        });
      } else {
        setSelection(null);
      }
    }
  };

  const handleMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    const mm = clientToMm(e.clientX, e.clientY);
    setCursorMm({ x: Number(mm.x.toFixed(1)), y: Number(mm.y.toFixed(1)) });

    if (!drag) return;
    if (drag.kind === 'pan') {
      const svg = svgRef.current;
      if (!svg) return;
      const rect = svg.getBoundingClientRect();
      const scaleX = viewW / rect.width;
      const scaleY = viewH / rect.height;
      const s = Math.max(scaleX, scaleY);
      setPan({
        x: drag.origX + (e.clientX - drag.startClientX) * s,
        y: drag.origY + (e.clientY - drag.startClientY) * s,
      });
    } else if (drag.kind === 'marquee') {
      setDrag({ ...drag, currMmX: mm.x, currMmY: mm.y });
    } else if (drag.kind === 'move-graphics') {
      const rawDx = mm.x - drag.startMmX;
      const rawDy = mm.y - drag.startMmY;
      const guides: ActiveSmartGuide[] = [];
      let finalDx = snap(drag.items[0].origX + rawDx) - drag.items[0].origX;
      let finalDy = snap(drag.items[0].origY + rawDy) - drag.items[0].origY;

      if (smartGuidesEnabled && !e.altKey) {
        const threshold = Math.max(0.45, Math.min(1.4, 1.15 / Math.sqrt(zoom)));
        const b = drag.groupBounds;

        // Recherche du meilleur accrochage X (gauche, centre, droite)
        let bestXDist = threshold;
        let bestXDelta: number | null = null;
        let bestXGuide: ActiveSmartGuide | null = null;
        const candX = [b.minX + rawDx, b.cx + rawDx, b.maxX + rawDx];
        for (const t of drag.xTargets) {
          for (const cx of candX) {
            const dist = Math.abs(t.pos - cx);
            if (dist < bestXDist) {
              bestXDist = dist;
              bestXDelta = rawDx + (t.pos - cx);
              bestXGuide = { axis: 'x', pos: t.pos, kind: t.kind };
            }
          }
        }
        if (bestXDelta !== null && bestXGuide) {
          finalDx = bestXDelta;
          guides.push(bestXGuide);
        }

        // Recherche du meilleur accrochage Y (haut, centre, bas)
        let bestYDist = threshold;
        let bestYDelta: number | null = null;
        let bestYGuide: ActiveSmartGuide | null = null;
        const candY = [b.minY + rawDy, b.cy + rawDy, b.maxY + rawDy];
        for (const t of drag.yTargets) {
          for (const cy of candY) {
            const dist = Math.abs(t.pos - cy);
            if (dist < bestYDist) {
              bestYDist = dist;
              bestYDelta = rawDy + (t.pos - cy);
              bestYGuide = { axis: 'y', pos: t.pos, kind: t.kind };
            }
          }
        }
        if (bestYDelta !== null && bestYGuide) {
          finalDy = bestYDelta;
          guides.push(bestYGuide);
        }
      }

      setActiveGuides(guides);
      for (const item of drag.items) {
        store.updateGraphic(
          item.id,
          {
            x: Number((item.origX + finalDx).toFixed(2)),
            y: Number((item.origY + finalDy).toFixed(2)),
          },
          false
        );
      }
    } else if (drag.kind === 'resize-box') {
      const dx = mm.x - drag.startMmX;
      const dy = mm.y - drag.startMmY;
      store.updateGraphic(
        drag.id,
        {
          width: Math.max(6, snap(drag.origW + dx)),
          height: Math.max(6, snap(drag.origH + dy)),
        },
        false
      );
    } else if (drag.kind === 'move-vector-end') {
      const dx = mm.x - drag.startMmX;
      const dy = mm.y - drag.startMmY;
      store.updateGraphic(
        drag.id,
        {
          x2: snap(drag.origX2 + dx),
          y2: snap(drag.origY2 + dy),
        },
        false
      );
    } else if (drag.kind === 'move-module') {
      const dx = mm.x - drag.startMmX;
      const dy = mm.y - drag.startMmY;
      store.updateModule(
        drag.id,
        {
          gridLocked: false,
          x: snap(drag.origX + dx),
          y: snap(drag.origY + dy),
        },
        false
      );
    } else if (drag.kind === 'drag-grid-module') {
      const moved = Math.hypot(mm.x - drag.startMmX, mm.y - drag.startMmY);
      const active = drag.active || moved > 2.5;
      const { originX: ox, originY: oy } = getGridOrigin(plate);
      const cursorCol = Math.max(
        0,
        Math.min(plate.cols - 1, Math.floor((mm.x - ox) / plate.cellWidth))
      );
      const cursorRow = Math.max(
        0,
        Math.min(plate.rows - 1, Math.floor((mm.y - oy) / plate.cellHeight))
      );
      setDrag({
        ...drag,
        currMmX: mm.x,
        currMmY: mm.y,
        active,
        cursorCol,
        cursorRow,
      });
    } else if (drag.kind === 'move-magnet') {
      const dx = mm.x - drag.startMmX;
      const dy = mm.y - drag.startMmY;
      let nx = snap(drag.origX + dx);
      let ny = snap(drag.origY + dy);
      // Aimantation exacte sur les intersections de la grille Switchology (évite un décalage de 0.25 mm)
      if (plate.gridEnabled) {
        const { originX: ox, originY: oy } = getGridOrigin(plate);
        const rawX = drag.origX + dx;
        const rawY = drag.origY + dy;
        for (let c = 1; c < plate.cols; c++) {
          for (let r = 1; r < plate.rows; r++) {
            const ix = Number((ox + c * plate.cellWidth).toFixed(2));
            const iy = Number((oy + r * plate.cellHeight).toFixed(2));
            if (Math.hypot(rawX - ix, rawY - iy) <= 2.0) {
              nx = ix;
              ny = iy;
            }
          }
        }
      }
      store.updateMagnet(drag.id, { x: nx, y: ny }, false);
    }
  };

  const handleMouseUp = () => {
    if (drag?.kind === 'drag-grid-module' && drag.active) {
      store.moveOrSwapGridModule(drag.id, drag.cursorCol, drag.cursorRow);
    } else if (drag?.kind === 'marquee') {
      const x1 = Math.min(drag.startMmX, drag.currMmX);
      const x2 = Math.max(drag.startMmX, drag.currMmX);
      const y1 = Math.min(drag.startMmY, drag.currMmY);
      const y2 = Math.max(drag.startMmY, drag.currMmY);
      if (x2 - x1 > 1.2 || y2 - y1 > 1.2) {
        const hitIds = project.graphics
          .filter((g) => {
            const b = getGraphicBounds(g);
            return b.maxX >= x1 && b.minX <= x2 && b.maxY >= y1 && b.minY <= y2;
          })
          .map((g) => g.id);
        store.setGraphicSelection(
          drag.additive ? [...selectedGraphicIds, ...hitIds] : hitIds
        );
      }
    }
    setActiveGuides([]);
    setDrag(null);
  };

  const plateOutlinePath = useMemo(
    () => polygonsToSvgPath([roundedRectPolygon(0, 0, plate.width, plate.height, plate.cornerRadius, 12)]),
    [plate.width, plate.height, plate.cornerRadius]
  );

  const { originX, originY } = getGridOrigin(plate);

  // Recalcule les polygones graphiques (réactif au chargement des polices TTF)
  const renderedGraphics = useMemo(() => {
    void fontsLoaded;
    return project.graphics.map((el) => {
      const groups = graphicToPolyGroups2D(el).map((g) => ({
        path: polygonsToSvgPath(g.polys),
        fillRule: g.mode === 'evenodd' ? ('evenodd' as const) : ('nonzero' as const),
      }));
      return {
        el,
        groups,
        color: filamentMap.get(el.filamentId) ?? '#ffffff',
      };
    });
  }, [project.graphics, filamentMap, fontsLoaded]);

  const startMoveGraphic = (e: React.MouseEvent, el: GraphicElement) => {
    e.stopPropagation();
    if (e.shiftKey) {
      store.toggleGraphicSelection(el.id);
      return;
    }

    const activeIds = selectedGraphicIds.includes(el.id)
      ? selectedGraphicIds
      : [el.id];
    if (!selectedGraphicIds.includes(el.id)) {
      setSelection({ kind: 'graphic', id: el.id });
    }

    const movable = project.graphics.filter(
      (g) => activeIds.includes(g.id) && !g.locked
    );
    if (movable.length === 0) return;

    const movingSet = new Set(movable.map((g) => g.id));
    const boundsList = movable.map((g) => getGraphicBounds(g));
    const minX = Math.min(...boundsList.map((b) => b.minX));
    const maxX = Math.max(...boundsList.map((b) => b.maxX));
    const minY = Math.min(...boundsList.map((b) => b.minY));
    const maxY = Math.max(...boundsList.map((b) => b.maxY));
    const groupBounds: Bounds2D = {
      minX,
      maxX,
      minY,
      maxY,
      cx: (minX + maxX) / 2,
      cy: (minY + maxY) / 2,
      width: maxX - minX,
      height: maxY - minY,
    };

    // Cibles d'alignement magnétiques (centre plaque + centres modules + bords/centres autres graphismes)
    const xTargets: SnapTarget[] = [{ pos: plate.width / 2, kind: 'plate' }];
    const yTargets: SnapTarget[] = [{ pos: plate.height / 2, kind: 'plate' }];

    for (const m of project.modules) {
      xTargets.push({ pos: m.x, kind: 'module' });
      yTargets.push({ pos: m.y, kind: 'module' });
    }
    for (const other of project.graphics) {
      if (movingSet.has(other.id)) continue;
      const ob = getGraphicBounds(other);
      xTargets.push(
        { pos: ob.minX, kind: 'graphic' },
        { pos: ob.cx, kind: 'graphic' },
        { pos: ob.maxX, kind: 'graphic' }
      );
      yTargets.push(
        { pos: ob.minY, kind: 'graphic' },
        { pos: ob.cy, kind: 'graphic' },
        { pos: ob.maxY, kind: 'graphic' }
      );
    }

    const mm = clientToMm(e.clientX, e.clientY);
    setDrag({
      kind: 'move-graphics',
      items: movable.map((g) => ({ id: g.id, origX: g.x, origY: g.y })),
      startMmX: mm.x,
      startMmY: mm.y,
      groupBounds,
      xTargets,
      yTargets,
    });
  };

  const startMoveModule = (e: React.MouseEvent, mod: PlacedModule) => {
    e.stopPropagation();
    setModuleMenu(null);
    if (activeTab === 'designer' && pickingModuleTarget) {
      onPickReferenceModule?.(mod.id);
      return;
    }
    setSelection({ kind: 'module', id: mod.id });
    if (activeTab === 'builder' && e.button === 0) {
      const mm = clientToMm(e.clientX, e.clientY);
      if (mod.gridLocked && plate.gridEnabled) {
        setDrag({
          kind: 'drag-grid-module',
          id: mod.id,
          startMmX: mm.x,
          startMmY: mm.y,
          currMmX: mm.x,
          currMmY: mm.y,
          active: false,
          cursorCol: mod.col,
          cursorRow: mod.row,
        });
      } else if (!mod.gridLocked) {
        setDrag({
          kind: 'move-module',
          id: mod.id,
          startMmX: mm.x,
          startMmY: mm.y,
          origX: mod.x,
          origY: mod.y,
        });
      }
    }
  };

  const gridDropPlan = useMemo(() => {
    if (drag?.kind !== 'drag-grid-module' || !drag.active) return null;
    return computeGridDropPlan(plate, project.modules, drag.id, drag.cursorCol, drag.cursorRow);
  }, [drag, plate, project.modules]);

  const computeCatalogDrop = useCallback(
    (clientX: number, clientY: number, moduleId: string) => {
      const mm = clientToMm(clientX, clientY);
      const { originX: ox, originY: oy } = getGridOrigin(plate);
      const { colSpan, rowSpan } = getModuleSpan(moduleId, 0);
      if (colSpan > plate.cols || rowSpan > plate.rows) {
        return { moduleId, col: 0, row: 0, colSpan, rowSpan, valid: false };
      }
      const rawCol = Math.floor((mm.x - ox) / plate.cellWidth - (colSpan - 1) / 2);
      const rawRow = Math.floor((mm.y - oy) / plate.cellHeight - (rowSpan - 1) / 2);
      const col = Math.max(0, Math.min(plate.cols - colSpan, rawCol));
      const row = Math.max(0, Math.min(plate.rows - rowSpan, rawRow));
      const rect = { col, row, colSpan, rowSpan };
      const hasOverlap = project.modules.some((m) => {
        const sp = getModuleSpan(m.moduleId, m.rotation);
        return modulesOverlapOnGrid(
          { col: m.col, row: m.row, colSpan: sp.colSpan, rowSpan: sp.rowSpan },
          rect
        );
      });
      return { moduleId, col, row, colSpan, rowSpan, valid: !hasOverlap };
    },
    [clientToMm, plate, project.modules]
  );

  const handleViewportDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    if (activeTab !== 'builder') return;
    const modId =
      draggingCatalogModuleId ||
      (e.dataTransfer.types.includes('application/x-faceplate-module') ? activeModuleTool : null);
    if (!modId) return;
    e.preventDefault();
    const preview = computeCatalogDrop(e.clientX, e.clientY, modId);
    e.dataTransfer.dropEffect = preview.valid ? 'copy' : 'none';
    setCatalogDropPreview(preview);
  };

  const handleViewportDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
    const vp = viewportRef.current;
    if (vp && e.relatedTarget instanceof Node && vp.contains(e.relatedTarget)) {
      return;
    }
    setCatalogDropPreview(null);
  };

  const handleViewportDrop = (e: React.DragEvent<HTMLDivElement>) => {
    if (activeTab !== 'builder') return;
    const modId =
      e.dataTransfer.getData('application/x-faceplate-module') || draggingCatalogModuleId;
    if (!modId) return;
    e.preventDefault();
    const preview = computeCatalogDrop(e.clientX, e.clientY, modId);
    if (preview.valid) {
      store.placeModuleInCell(preview.col, preview.row, modId);
    }
    setCatalogDropPreview(null);
    onClearCatalogDrag?.();
  };

  const bannerHint =
    activeTab === 'builder'
      ? catalogDropPreview
        ? (() => {
            const def = getModuleDef(catalogDropPreview.moduleId);
            const shortName = getModuleText(def.id, def, locale).shortName;
            return catalogDropPreview.valid
              ? tr(
                  `Relâchez pour poser « ${shortName} » en C${catalogDropPreview.col + 1}·L${catalogDropPreview.row + 1}`,
                  `Release to drop "${shortName}" at C${catalogDropPreview.col + 1}·R${catalogDropPreview.row + 1}`
                )
              : tr(
                  `Emplacement occupé (impossible de poser « ${shortName} » ici)`,
                  `Slot occupied (cannot drop "${shortName}" here)`
                );
          })()
        : drag?.kind === 'drag-grid-module' && drag.active
        ? gridDropPlan?.kind === 'swap'
          ? tr(
              'Relâchez pour échanger (⇄) la position des 2 modules',
              'Release to swap (⇄) the 2 modules'
            )
          : gridDropPlan?.kind === 'move'
            ? tr(
                'Relâchez pour déplacer le module sur cet emplacement',
                'Release to move module to this slot'
              )
            : gridDropPlan?.kind === 'invalid'
              ? tr(
                  'Emplacement bloqué (pas assez de place sans chevaucher un autre module)',
                  'Blocked slot (not enough room without overlapping another module)'
                )
              : tr(
                  'Glissez sur une case vide ou sur un autre module pour échanger',
                  'Drag onto an empty slot or another module to swap'
                )
        : activeModuleTool
          ? (() => {
              const def = getModuleDef(activeModuleTool);
              const shortName = getModuleText(def.id, def, locale).shortName;
              return tr(
                `Glissez un module du catalogue ou cliquez sur une case vide pour poser « ${shortName} » • Glissez pour échanger`,
                `Drag a module from the catalog or click an empty slot to place "${shortName}" • Drag to swap`
              );
            })()
          : tr(
              'Glissez un module du catalogue sur le boîtier • Glissez un module posé sur un autre pour échanger',
              'Drag a module from the catalog onto the panel • Drag a placed module onto another to swap'
            )
      : activeTab === 'designer'
        ? pickingModuleTarget
          ? tr(
              'Mode cible : cliquez sur un module de la plaque pour le choisir comme référence d’alignement (Échap pour annuler)',
              'Pick mode: click a module on the plate to use as alignment reference (Esc to cancel)'
            )
          : selectedGraphicIds.length > 1
            ? tr(
                `${selectedGraphicIds.length} éléments sélectionnés • Utilisez les outils d'alignement à droite ou les flèches du clavier`,
                `${selectedGraphicIds.length} items selected • Use alignment tools on the right or arrow keys`
              )
            : tr(
                'Glissez pour aligner (guides aimantés) • Shift+Clic ou cadre pour multi-sélection • Flèches = ±0.5 mm',
                'Drag to align (smart guides) • Shift+Click or marquee to multi-select • Arrows = ±0.5 mm'
              )
        : project.magnetDefaults.throughHoles
          ? tr(
              'Cliquez sur la plaque pour ajouter un trou traversant • Glissez pour ajuster',
              'Click the plate to add a through-hole • Drag to adjust'
            )
          : tr(
              'Cliquez sur la plaque pour ajouter un aimant Ø 3×1 mm • Glissez pour ajuster',
              'Click the plate to add a Ø 3×1 mm magnet • Drag to adjust'
            );

  const openModuleMenu = (e: React.MouseEvent, mod: PlacedModule) => {
    e.stopPropagation();
    setSelection({ kind: 'module', id: mod.id });
    if (moduleMenu?.moduleId === mod.id) {
      setModuleMenu(null);
      return;
    }
    const vp = viewportRef.current;
    if (!vp) return;
    const rect = vp.getBoundingClientRect();
    const menuW = 176;
    const menuH = 128;
    let left = e.clientX - rect.left - 12;
    let top = e.clientY - rect.top + 14;
    if (left + menuW > rect.width - 10) left = Math.max(10, rect.width - menuW - 10);
    if (top + menuH > rect.height - 64) top = Math.max(10, e.clientY - rect.top - menuH - 12);
    setModuleMenu({ moduleId: mod.id, left, top });
  };

  const activeMenuModule = moduleMenu
    ? project.modules.find((m) => m.id === moduleMenu.moduleId) ?? null
    : null;

  const rotateModuleBy = (mod: PlacedModule, delta: 90 | 270) => {
    const nextRot = ((mod.rotation + delta) % 360) as 0 | 90 | 180 | 270;
    store.updateModule(mod.id, { rotation: nextRot });
  };

  const selectedGraphic =
    selection?.kind === 'graphic'
      ? project.graphics.find((g) => g.id === selection.id)
      : null;

  return (
    <div
      ref={viewportRef}
      className="viewport"
      onDragOver={handleViewportDragOver}
      onDragLeave={handleViewportDragLeave}
      onDrop={handleViewportDrop}
    >
      <div className="canvas-banner">
        <span>{bannerHint}</span>
      </div>

      <svg
        ref={svgRef}
        style={{
          width: '100%',
          height: '100%',
          cursor:
            drag?.kind === 'pan'
              ? 'grabbing'
              : activeTab === 'magnets' || pickingModuleTarget
                ? 'crosshair'
                : 'default',
        }}
        viewBox={`${viewX} ${viewY} ${viewW} ${viewH}`}
        onWheel={handleWheel}
        onMouseDown={handleSvgMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
      >
        <defs>
          <pattern id="mm-grid-small" width="5" height="5" patternUnits="userSpaceOnUse">
            <path d="M 5 0 L 0 0 0 5" fill="none" stroke="rgba(148,163,184,0.08)" strokeWidth="0.18" />
          </pattern>
          <pattern id="mm-grid-major" width="20" height="20" patternUnits="userSpaceOnUse">
            <rect width="20" height="20" fill="url(#mm-grid-small)" />
            <path d="M 20 0 L 0 0 0 20" fill="none" stroke="rgba(148,163,184,0.16)" strokeWidth="0.28" />
          </pattern>
          <filter id="plate-shadow" x="-10%" y="-10%" width="120%" height="120%">
            <feDropShadow dx="0" dy="2.5" stdDeviation="3.5" floodColor="#000000" floodOpacity="0.65" />
          </filter>
          <clipPath id="plate-outline-clip">
            <path d={plateOutlinePath} />
          </clipPath>
        </defs>
        <ModuleHardwareDefs idPrefix="hw" />

        {/* Fond quadrillé */}
        <rect
          data-bg="true"
          x={viewX - 200}
          y={viewY - 200}
          width={viewW + 400}
          height={viewH + 400}
          fill="url(#mm-grid-major)"
        />

        {/* Cotations extérieures en mm */}
        <g stroke="#475569" strokeWidth="0.35" fill="#94a3b8" fontSize="3.4" fontFamily="Share Tech Mono, monospace">
          <line x1={0} y1={-6} x2={plate.width} y2={-6} />
          <line x1={0} y1={-8} x2={0} y2={-4} />
          <line x1={plate.width} y1={-8} x2={plate.width} y2={-4} />
          <text x={plate.width / 2} y={-8.2} textAnchor="middle" stroke="none">
            {plate.width.toFixed(1)} mm
          </text>

          <line x1={-6} y1={0} x2={-6} y2={plate.height} />
          <line x1={-8} y1={0} x2={-4} y2={0} />
          <line x1={-8} y1={plate.height} x2={-4} y2={plate.height} />
          <text
            x={-8.5}
            y={plate.height / 2}
            textAnchor="middle"
            stroke="none"
            transform={`rotate(-90 -8.5 ${plate.height / 2})`}
          >
            {plate.height.toFixed(1)} mm
          </text>
        </g>

        {/* Corps de la plaque / Châssis Switchology */}
        <path
          data-bg="true"
          d={plateOutlinePath}
          fill={isControlPanelView ? '#141820' : baseColor}
          stroke={isControlPanelView ? '#334155' : '#475569'}
          strokeWidth={isControlPanelView ? '1.1' : '0.55'}
          filter="url(#plate-shadow)"
        />
        {isControlPanelView && (
          <rect
            x={1.4}
            y={1.4}
            width={plate.width - 2.8}
            height={plate.height - 2.8}
            rx={Math.max(1, plate.cornerRadius - 1)}
            fill="none"
            stroke="rgba(255,255,255,0.06)"
            strokeWidth="0.4"
            pointerEvents="none"
          />
        )}

        {/* Grille Switchology interactive */}
        {plate.gridEnabled && (
          <g>
            {Array.from({ length: plate.rows }).map((_, r) =>
              Array.from({ length: plate.cols }).map((__, c) => {
                const gx = originX + c * plate.cellWidth;
                const gy = originY + r * plate.cellHeight;
                const occupied = isGridCellOccupied(project.modules, c, r);
                return (
                  <g key={`cell-${c}-${r}`}>
                    <rect
                      x={gx + 0.6}
                      y={gy + 0.6}
                      width={plate.cellWidth - 1.2}
                      height={plate.cellHeight - 1.2}
                      rx={2.0}
                      fill={
                        isControlPanelView && !occupied
                          ? '#0c1016'
                          : activeTab === 'builder' && !occupied
                            ? 'rgba(56, 189, 248, 0.04)'
                            : 'transparent'
                      }
                      stroke={
                        isControlPanelView && !occupied
                          ? '#263142'
                          : activeTab === 'builder'
                            ? 'rgba(56, 189, 248, 0.35)'
                            : 'rgba(148, 163, 184, 0.14)'
                      }
                      strokeWidth={activeTab === 'builder' ? 0.4 : 0.22}
                      strokeDasharray={isControlPanelView && !occupied ? 'none' : '1.8 1.5'}
                      style={{
                        cursor: activeTab === 'builder' && activeModuleTool ? 'pointer' : 'default',
                        pointerEvents: activeTab === 'builder' ? 'all' : 'none',
                      }}
                      onClick={(e) => {
                        if (activeTab === 'builder' && activeModuleTool) {
                          e.stopPropagation();
                          store.placeModuleInCell(c, r, activeModuleTool);
                        }
                      }}
                    />
                    {isControlPanelView && !occupied && (
                      <text
                        x={gx + plate.cellWidth / 2}
                        y={gy + plate.cellHeight / 2 + 1}
                        textAnchor="middle"
                        fill="#334155"
                        fontSize="2.7"
                        fontFamily="Share Tech Mono, monospace"
                        pointerEvents="none"
                      >
                        VIDE
                      </text>
                    )}
                  </g>
                );
              })
            )}
          </g>
        )}

        {/* Guides d'encombrement visuels des modules (quand la vue hardware est masquée) */}
        {showGuides &&
          !showHardware &&
          project.modules.map((mod) => {
            const def = getModuleDef(mod.moduleId);
            return (
              <g
                key={`guide-${mod.id}`}
                transform={`translate(${mod.x} ${mod.y}) rotate(${mod.rotation})`}
                pointerEvents="none"
              >
                {def.guides.map((g, idx) =>
                  g.kind === 'circle' ? (
                    <circle
                      key={idx}
                      cx={g.dx}
                      cy={g.dy}
                      r={g.width / 2}
                      fill="none"
                      stroke="rgba(148, 163, 184, 0.26)"
                      strokeWidth="0.28"
                      strokeDasharray="1.4 1.2"
                    />
                  ) : (
                    <rect
                      key={idx}
                      x={g.dx - g.width / 2}
                      y={g.dy - (g.height ?? g.width) / 2}
                      width={g.width}
                      height={g.height ?? g.width}
                      rx={1}
                      fill="none"
                      stroke="rgba(148, 163, 184, 0.26)"
                      strokeWidth="0.28"
                      strokeDasharray="1.4 1.2"
                    />
                  )
                )}
              </g>
            );
          })}

        {/* Découpes des modules (toujours présentes sous le hardware ou seules en mode découpes) */}
        {project.modules.map((mod) => {
          const isSelected = selection?.kind === 'module' && selection.id === mod.id;
          const isBeingDragged =
            drag?.kind === 'drag-grid-module' && drag.active && drag.id === mod.id;
          const def = getModuleDef(mod.moduleId);
          const polys = getModuleCutoutPolygons(mod, plate.printTolerance);
          const d = polygonsToSvgPath(polys);
          const tileW = def.colSpan * plate.cellWidth;
          const tileH = def.rowSpan * plate.cellHeight;
          return (
            <g
              key={mod.id}
              onMouseDown={(e) => startMoveModule(e, mod)}
              opacity={isBeingDragged ? 0.3 : 1}
              style={{
                cursor:
                  activeTab === 'builder'
                    ? isBeingDragged
                      ? 'grabbing'
                      : 'grab'
                    : 'default',
              }}
            >
              {!isControlPanelView && (
                <path
                  d={d}
                  fill="#070a0f"
                  stroke={isSelected ? '#38bdf8' : '#64748b'}
                  strokeWidth={isSelected ? 0.65 : 0.35}
                />
              )}

              {showHardware && (
                <g transform={`translate(${mod.x} ${mod.y}) rotate(${mod.rotation})`}>
                  <ModuleHardwareBody
                    moduleId={mod.moduleId}
                    idPrefix="hw"
                    showTileBacking={isControlPanelView && mod.gridLocked}
                    backlit={showBacklight}
                    tileWidth={tileW}
                    tileHeight={tileH}
                    customShape={mod.customShape}
                    customWidth={mod.customWidth}
                    customHeight={mod.customHeight}
                  />
                  {isSelected && (
                    <rect
                      x={-tileW / 2 + 0.5}
                      y={-tileH / 2 + 0.5}
                      width={tileW - 1}
                      height={tileH - 1}
                      rx={2.2}
                      fill="none"
                      stroke="#38bdf8"
                      strokeWidth={0.75}
                      pointerEvents="none"
                    />
                  )}
                </g>
              )}

              {/* Repère centre du module en mode découpes Builder */}
              {activeTab === 'builder' && !showHardware && (
                <g pointerEvents="none">
                  <line x1={mod.x - 1.5} y1={mod.y} x2={mod.x + 1.5} y2={mod.y} stroke="#38bdf8" strokeWidth="0.25" opacity="0.6" />
                  <line x1={mod.x} y1={mod.y - 1.5} x2={mod.x} y2={mod.y + 1.5} stroke="#38bdf8" strokeWidth="0.25" opacity="0.6" />
                </g>
              )}

              {/* Filigrane diagonal "NON TESTÉ / UNTESTED" uniquement en vue 1. Modules */}
              {activeTab === 'builder' && def.verified === false && (() => {
                const span = getModuleSpan(mod.moduleId, mod.rotation);
                const spanW = span.colSpan * plate.cellWidth;
                const spanH = span.rowSpan * plate.cellHeight;
                const diag = Math.hypot(spanW, spanH);
                const fontSize = Math.min(spanW, spanH) >= 60 ? 5.6 : 4.2;
                const bandH = fontSize * 1.75;
                const clipId = `untested-clip-${mod.id}`;
                return (
                  <g transform={`translate(${mod.x} ${mod.y})`} pointerEvents="none">
                    <defs>
                      <clipPath id={clipId}>
                        <rect
                          x={-spanW / 2 + 0.6}
                          y={-spanH / 2 + 0.6}
                          width={spanW - 1.2}
                          height={spanH - 1.2}
                          rx={2.2}
                        />
                      </clipPath>
                    </defs>
                    <g clipPath={`url(#${clipId})`} transform="rotate(-32)">
                      <rect
                        x={-diag}
                        y={-bandH / 2}
                        width={diag * 2}
                        height={bandH}
                        fill="rgba(245, 158, 11, 0.16)"
                        stroke="rgba(245, 158, 11, 0.58)"
                        strokeWidth={0.32}
                      />
                      <text
                        x={0}
                        y={0}
                        textAnchor="middle"
                        dominantBaseline="central"
                        fontSize={fontSize}
                        fontWeight={800}
                        letterSpacing="0.55"
                        fill="#fbbf24"
                        fillOpacity={0.86}
                        stroke="#090d14"
                        strokeWidth={0.65}
                        paintOrder="stroke"
                      >
                        {tr('NON TESTÉ', 'UNTESTED')}
                      </text>
                    </g>
                  </g>
                );
              })()}
            </g>
          );
        })}

        {/* Vis de fixation métalliques aux intersections de la grille Switchology (hors intérieur des modules multi-slots) */}
        {isControlPanelView && plate.gridEnabled && (
          <g pointerEvents="none">
            {Array.from({ length: Math.max(0, plate.cols - 1) }).map((_, ci) =>
              Array.from({ length: Math.max(0, plate.rows - 1) }).map((__, ri) => {
                if (isIntersectionInsideModule(project.modules, ci + 1, ri + 1)) return null;
                const sx = originX + (ci + 1) * plate.cellWidth;
                const sy = originY + (ri + 1) * plate.cellHeight;
                return (
                  <g key={`screw-${ci}-${ri}`} transform={`translate(${sx} ${sy})`}>
                    <circle cx={0} cy={0} r={1.65} fill="#0b0f16" stroke="#334155" strokeWidth={0.3} />
                    <circle cx={0} cy={0} r={1.25} fill="url(#hw-chrome)" />
                    <circle cx={0} cy={0} r={0.55} fill="#1e293b" />
                  </g>
                );
              })
            )}
          </g>
        )}

        {/* Boutons 3 points (menu Rotation CW / Rotation CCW / Retirer) au premier plan en mode 1. Modules */}
        {activeTab === 'builder' && !(drag?.kind === 'drag-grid-module' && drag.active) && (
          <g>
            {project.modules.map((mod) => {
              const span = getModuleSpan(mod.moduleId, mod.rotation);
              const halfW = (span.colSpan * plate.cellWidth) / 2;
              const halfH = (span.rowSpan * plate.cellHeight) / 2;
              const bx = mod.x + halfW - 3.6;
              const by = mod.y - halfH + 3.6;
              const isMenuOpen = moduleMenu?.moduleId === mod.id;
              return (
                <g
                  key={`dots-${mod.id}`}
                  className={`module-dots-trigger ${isMenuOpen ? 'open' : ''}`}
                  transform={`translate(${bx} ${by})`}
                  style={{ cursor: 'pointer' }}
                  onMouseDown={(e) => e.stopPropagation()}
                  onClick={(e) => openModuleMenu(e, mod)}
                >
                  <circle
                    cx={0}
                    cy={0}
                    r={2.55}
                    fill={isMenuOpen ? '#ffffff' : '#e2e8f0'}
                    stroke="#334155"
                    strokeWidth={0.35}
                  />
                  <circle cx={-1.05} cy={0} r={0.34} fill="#0f172a" />
                  <circle cx={0} cy={0} r={0.34} fill="#0f172a" />
                  <circle cx={1.05} cy={0} r={0.34} fill="#0f172a" />
                </g>
              );
            })}
          </g>
        )}

        {/* Prévisualisation en direct du glisser-déposer / échange (swap) de module sur la grille */}
        {activeTab === 'builder' &&
          drag?.kind === 'drag-grid-module' &&
          drag.active &&
          (() => {
            const draggedMod = project.modules.find((m) => m.id === drag.id);
            if (!draggedMod) return null;
            const def = getModuleDef(draggedMod.moduleId);
            const tileW = def.colSpan * plate.cellWidth;
            const tileH = def.rowSpan * plate.cellHeight;
            const ghostX = draggedMod.x + (drag.currMmX - drag.startMmX);
            const ghostY = draggedMod.y + (drag.currMmY - drag.startMmY);

            return (
              <g pointerEvents="none">
                {gridDropPlan?.kind === 'move' && (
                  <rect
                    x={originX + gridDropPlan.destCol * plate.cellWidth + 0.6}
                    y={originY + gridDropPlan.destRow * plate.cellHeight + 0.6}
                    width={gridDropPlan.colSpan * plate.cellWidth - 1.2}
                    height={gridDropPlan.rowSpan * plate.cellHeight - 1.2}
                    rx={2.2}
                    fill="rgba(34, 197, 94, 0.16)"
                    stroke="#22c55e"
                    strokeWidth={0.9}
                    strokeDasharray="2.4 1.4"
                  />
                )}

                {gridDropPlan?.kind === 'swap' && (
                  <>
                    {/* Destination du module déplacé (sur l'autre module) */}
                    <rect
                      x={originX + gridDropPlan.draggedDestCol * plate.cellWidth + 0.6}
                      y={originY + gridDropPlan.draggedDestRow * plate.cellHeight + 0.6}
                      width={gridDropPlan.draggedColSpan * plate.cellWidth - 1.2}
                      height={gridDropPlan.draggedRowSpan * plate.cellHeight - 1.2}
                      rx={2.2}
                      fill="rgba(245, 158, 11, 0.22)"
                      stroke="#f59e0b"
                      strokeWidth={1.0}
                    />
                    {/* Destination de l'autre module (sur la place libérée) */}
                    <rect
                      x={originX + gridDropPlan.otherDestCol * plate.cellWidth + 0.6}
                      y={originY + gridDropPlan.otherDestRow * plate.cellHeight + 0.6}
                      width={gridDropPlan.otherColSpan * plate.cellWidth - 1.2}
                      height={gridDropPlan.otherRowSpan * plate.cellHeight - 1.2}
                      rx={2.2}
                      fill="rgba(245, 158, 11, 0.14)"
                      stroke="#f59e0b"
                      strokeWidth={0.8}
                      strokeDasharray="2.2 1.4"
                    />
                    {/* Badge échange ⇄ */}
                    <g
                      transform={`translate(${
                        originX +
                        (gridDropPlan.draggedDestCol + gridDropPlan.draggedColSpan / 2) *
                          plate.cellWidth
                      } ${
                        originY +
                        (gridDropPlan.draggedDestRow + gridDropPlan.draggedRowSpan / 2) *
                          plate.cellHeight
                      })`}
                    >
                      <circle cx={0} cy={0} r={4.8} fill="#f59e0b" stroke="#1c1204" strokeWidth={0.5} />
                      <text
                        x={0}
                        y={1.6}
                        textAnchor="middle"
                        fill="#1c1204"
                        fontSize="5.2"
                        fontWeight="700"
                      >
                        ⇄
                      </text>
                    </g>
                  </>
                )}

                {gridDropPlan?.kind === 'invalid' && (
                  <rect
                    x={originX + gridDropPlan.destCol * plate.cellWidth + 0.6}
                    y={originY + gridDropPlan.destRow * plate.cellHeight + 0.6}
                    width={gridDropPlan.colSpan * plate.cellWidth - 1.2}
                    height={gridDropPlan.rowSpan * plate.cellHeight - 1.2}
                    rx={2.2}
                    fill="rgba(239, 68, 68, 0.2)"
                    stroke="#ef4444"
                    strokeWidth={0.9}
                    strokeDasharray="2 1.4"
                  />
                )}

                {/* Fantôme flottant du module sous le curseur */}
                <g
                  transform={`translate(${ghostX} ${ghostY}) rotate(${draggedMod.rotation})`}
                  opacity={0.78}
                >
                  <ModuleHardwareBody
                    moduleId={draggedMod.moduleId}
                    idPrefix="hw"
                    showTileBacking={true}
                    backlit={showBacklight}
                    tileWidth={tileW}
                    tileHeight={tileH}
                    customShape={draggedMod.customShape}
                    customWidth={draggedMod.customWidth}
                    customHeight={draggedMod.customHeight}
                  />
                </g>
              </g>
            );
          })()}

        {/* Prévisualisation en direct du glisser-déposer depuis le catalogue de gauche */}
        {activeTab === 'builder' && catalogDropPreview && (() => {
          const tileW = catalogDropPreview.colSpan * plate.cellWidth;
          const tileH = catalogDropPreview.rowSpan * plate.cellHeight;
          const destX = originX + catalogDropPreview.col * plate.cellWidth;
          const destY = originY + catalogDropPreview.row * plate.cellHeight;
          const cx = destX + tileW / 2;
          const cy = destY + tileH / 2;
          return (
            <g pointerEvents="none">
              <rect
                x={destX + 0.6}
                y={destY + 0.6}
                width={tileW - 1.2}
                height={tileH - 1.2}
                rx={2.2}
                fill={
                  catalogDropPreview.valid
                    ? 'rgba(56, 189, 248, 0.22)'
                    : 'rgba(239, 68, 68, 0.22)'
                }
                stroke={catalogDropPreview.valid ? '#38bdf8' : '#ef4444'}
                strokeWidth={0.95}
                strokeDasharray="2.2 1.4"
              />
              <g transform={`translate(${cx} ${cy})`} opacity={catalogDropPreview.valid ? 0.78 : 0.45}>
                <ModuleHardwareBody
                  moduleId={catalogDropPreview.moduleId}
                  idPrefix="hw"
                  showTileBacking={true}
                  backlit={showBacklight}
                  tileWidth={tileW}
                  tileHeight={tileH}
                />
              </g>
            </g>
          );
        })()}

        {/* Éléments graphiques 2D vectorisés (faceplate) */}
        {shouldShowGraphics && renderedGraphics.map(({ el, groups, color }) => {
          const isSelected = selectedGraphicIds.includes(el.id);
          return (
            <g
              key={el.id}
              onMouseDown={(e) => startMoveGraphic(e, el)}
              style={{ cursor: el.locked ? 'not-allowed' : 'move' }}
            >
              {groups.map((grp, idx) => (
                <React.Fragment key={idx}>
                  <path
                    d={grp.path}
                    fill="transparent"
                    stroke="transparent"
                    strokeWidth={2.2}
                    fillRule={grp.fillRule}
                  />
                  <path
                    d={grp.path}
                    fill={color}
                    fillRule={grp.fillRule}
                    stroke={isSelected ? '#38bdf8' : 'none'}
                    strokeWidth={isSelected ? 0.45 : 0}
                  />
                </React.Fragment>
              ))}
            </g>
          );
        })}

        {/* Cadre englobant de multi-sélection */}
        {activeTab === 'designer' && selectedGraphicIds.length > 1 && (() => {
          const selGraphics = project.graphics.filter((g) => selectedGraphicIds.includes(g.id));
          if (selGraphics.length < 2) return null;
          const bs = selGraphics.map((g) => getGraphicBounds(g));
          const minX = Math.min(...bs.map((b) => b.minX)) - 1.2;
          const maxX = Math.max(...bs.map((b) => b.maxX)) + 1.2;
          const minY = Math.min(...bs.map((b) => b.minY)) - 1.2;
          const maxY = Math.max(...bs.map((b) => b.maxY)) + 1.2;
          return (
            <rect
              x={minX}
              y={minY}
              width={maxX - minX}
              height={maxY - minY}
              fill="rgba(56, 189, 248, 0.05)"
              stroke="#38bdf8"
              strokeWidth={0.4}
              strokeDasharray="1.8 1.2"
              pointerEvents="none"
            />
          );
        })()}

        {/* Guides d'alignement intelligents (Smart Guides) en direct */}
        {activeGuides.length > 0 && (
          <g pointerEvents="none">
            {activeGuides.map((g, i) => {
              const strokeColor =
                g.kind === 'module'
                  ? '#f59e0b'
                  : g.kind === 'plate'
                    ? '#38bdf8'
                    : '#ec4899';
              return g.axis === 'x' ? (
                <g key={`sg-x-${i}`}>
                  <line
                    x1={g.pos}
                    y1={-4}
                    x2={g.pos}
                    y2={plate.height + 4}
                    stroke={strokeColor}
                    strokeWidth={0.35}
                    strokeDasharray="1.6 1.2"
                  />
                </g>
              ) : (
                <g key={`sg-y-${i}`}>
                  <line
                    x1={-4}
                    y1={g.pos}
                    x2={plate.width + 4}
                    y2={g.pos}
                    stroke={strokeColor}
                    strokeWidth={0.35}
                    strokeDasharray="1.6 1.2"
                  />
                </g>
              );
            })}
          </g>
        )}

        {/* Repère visuel du module de référence sélectionné + zones cliquables en mode pipette (Designer 2D) */}
        {activeTab === 'designer' &&
          (pickingModuleTarget || (referenceModuleId && selectedGraphicIds.length > 0)) && (
            <g>
              {project.modules.map((mod) => {
                const isRef = mod.id === referenceModuleId;
                if (!pickingModuleTarget && !isRef) return null;
                const span = getModuleSpan(mod.moduleId, mod.rotation);
                const w = span.colSpan * plate.cellWidth;
                const h = span.rowSpan * plate.cellHeight;
                return (
                  <g
                    key={`refmod-${mod.id}`}
                    onMouseDown={(e) => {
                      if (!pickingModuleTarget) return;
                      e.stopPropagation();
                      onPickReferenceModule?.(mod.id);
                    }}
                    style={{
                      cursor: pickingModuleTarget ? 'crosshair' : 'default',
                      pointerEvents: pickingModuleTarget ? 'all' : 'none',
                    }}
                  >
                    <rect
                      x={mod.x - w / 2 + 0.8}
                      y={mod.y - h / 2 + 0.8}
                      width={w - 1.6}
                      height={h - 1.6}
                      rx={2}
                      fill={
                        isRef
                          ? 'rgba(245, 158, 11, 0.08)'
                          : 'rgba(245, 158, 11, 0.03)'
                      }
                      stroke="#f59e0b"
                      strokeWidth={isRef ? 0.65 : 0.4}
                      strokeDasharray={isRef ? '2.2 1.2' : '1.4 1.4'}
                    />
                    {isRef && (
                      <g pointerEvents="none">
                        <line x1={mod.x - 2.4} y1={mod.y} x2={mod.x + 2.4} y2={mod.y} stroke="#f59e0b" strokeWidth={0.45} />
                        <line x1={mod.x} y1={mod.y - 2.4} x2={mod.x} y2={mod.y + 2.4} stroke="#f59e0b" strokeWidth={0.45} />
                      </g>
                    )}
                  </g>
                );
              })}
            </g>
          )}

        {/* Rectangle de sélection (Marquee) */}
        {drag?.kind === 'marquee' && (
          <rect
            x={Math.min(drag.startMmX, drag.currMmX)}
            y={Math.min(drag.startMmY, drag.currMmY)}
            width={Math.abs(drag.currMmX - drag.startMmX)}
            height={Math.abs(drag.currMmY - drag.startMmY)}
            fill="rgba(56, 189, 248, 0.12)"
            stroke="#38bdf8"
            strokeWidth={0.4}
            strokeDasharray="1.6 1.2"
            pointerEvents="none"
          />
        )}

        {/* Poignées d'édition de l'élément graphique sélectionné */}
        {shouldShowGraphics && selectedGraphic && selectedGraphic.type === 'box' && (
          <g>
            <rect
              x={selectedGraphic.x}
              y={selectedGraphic.y}
              width={(selectedGraphic as BoxGraphic).width}
              height={(selectedGraphic as BoxGraphic).height}
              fill="none"
              stroke="#38bdf8"
              strokeWidth="0.3"
              strokeDasharray="1.2 1.2"
              pointerEvents="none"
            />
            <circle
              cx={selectedGraphic.x + (selectedGraphic as BoxGraphic).width}
              cy={selectedGraphic.y + (selectedGraphic as BoxGraphic).height}
              r={2.1}
              fill="#38bdf8"
              stroke="#06131f"
              strokeWidth="0.4"
              style={{ cursor: 'nwse-resize' }}
              onMouseDown={(e) => {
                e.stopPropagation();
                const mm = clientToMm(e.clientX, e.clientY);
                setDrag({
                  kind: 'resize-box',
                  id: selectedGraphic.id,
                  startMmX: mm.x,
                  startMmY: mm.y,
                  origW: (selectedGraphic as BoxGraphic).width,
                  origH: (selectedGraphic as BoxGraphic).height,
                });
              }}
            />
          </g>
        )}

        {shouldShowGraphics && selectedGraphic && selectedGraphic.type === 'radial' && (
          <g pointerEvents="none">
            <circle
              cx={selectedGraphic.x}
              cy={selectedGraphic.y}
              r={1.1}
              fill="none"
              stroke="#38bdf8"
              strokeWidth={0.35}
            />
            <line
              x1={selectedGraphic.x - 2.2}
              y1={selectedGraphic.y}
              x2={selectedGraphic.x + 2.2}
              y2={selectedGraphic.y}
              stroke="#38bdf8"
              strokeWidth={0.35}
            />
            <line
              x1={selectedGraphic.x}
              y1={selectedGraphic.y - 2.2}
              x2={selectedGraphic.x}
              y2={selectedGraphic.y + 2.2}
              stroke="#38bdf8"
              strokeWidth={0.35}
            />
          </g>
        )}

        {shouldShowGraphics &&
          selectedGraphic &&
          (selectedGraphic.type === 'line' || selectedGraphic.type === 'arrow') && (
            <circle
              cx={selectedGraphic.x + (selectedGraphic as LineGraphic | ArrowGraphic).x2}
              cy={selectedGraphic.y + (selectedGraphic as LineGraphic | ArrowGraphic).y2}
              r={2.0}
              fill="#38bdf8"
              stroke="#06131f"
              strokeWidth="0.4"
              style={{ cursor: 'crosshair' }}
              onMouseDown={(e) => {
                e.stopPropagation();
                const mm = clientToMm(e.clientX, e.clientY);
                setDrag({
                  kind: 'move-vector-end',
                  id: selectedGraphic.id,
                  startMmX: mm.x,
                  startMmY: mm.y,
                  origX2: (selectedGraphic as LineGraphic | ArrowGraphic).x2,
                  origY2: (selectedGraphic as LineGraphic | ArrowGraphic).y2,
                });
              }}
            />
          )}

        {/* Trous traversants de collerettes (visibles en Design 2D & Aimants, masqués en vue 1. Modules) */}
        {activeTab !== 'builder' && (
          <g clipPath="url(#plate-outline-clip)" pointerEvents="none">
            {getPerimeterCounterbores(project)
              .filter((pcb) => pcb.throughHole)
              .map((pcb, idx) => (
                <path
                  key={`pcb-thru-${idx}`}
                  d={polygonsToSvgPath([getPerimeterCounterborePolygon(pcb)])}
                  fill="#090d14"
                  stroke="#475569"
                  strokeWidth={0.35}
                />
              ))}
            {project.magnets
              .filter((m) => m.throughHoles)
              .map((mag) => {
                const holePoly = getMagnetCounterborePolygon(mag) ?? getMagnetPocketPolygon(mag);
                return (
                  <path
                    key={`mag-thru-${mag.id}`}
                    d={polygonsToSvgPath([holePoly])}
                    fill="#090d14"
                    stroke="#475569"
                    strokeWidth={0.35}
                  />
                );
              })}
          </g>
        )}

        {/* Dégagements périphériques de collerettes (demis sur les bords, quarts aux 4 coins — sans aimant) */}
        {shouldShowMagnets && (
          <g clipPath="url(#plate-outline-clip)" pointerEvents="none">
            {getPerimeterCounterbores(project).map((pcb, idx) => (
              <path
                key={`pcb-${idx}`}
                d={polygonsToSvgPath([getPerimeterCounterborePolygon(pcb)])}
                fill={pcb.throughHole ? 'rgba(56, 189, 248, 0.14)' : 'rgba(99, 102, 241, 0.14)'}
                stroke={pcb.throughHole ? '#38bdf8' : '#818cf8'}
                strokeOpacity={0.8}
                strokeWidth={0.35}
                strokeDasharray={pcb.throughHole ? undefined : '1.5 0.9'}
              />
            ))}
          </g>
        )}

        {/* Poches d'aimants au dos (vue rayons X) ou trous traversants sélectionnables */}
        {shouldShowMagnets &&
          project.magnets.map((mag) => {
            const isSelected = selection?.kind === 'magnet' && selection.id === mag.id;
            const diag = diagMap.get(mag.id);
            const isThrough = !!mag.throughHoles;
            const poly = getMagnetPocketPolygon(mag);
            const d = polygonsToSvgPath([poly]);
            const cbPoly = getMagnetCounterborePolygon(mag);
            const cbD = cbPoly ? polygonsToSvgPath([cbPoly]) : null;
            const cupPoly = getMagnetCupOuterPolygon(mag);
            const cupD = cupPoly ? polygonsToSvgPath([cupPoly]) : null;
            const strokeColor =
              diag?.severity === 'error'
                ? '#ef4444'
                : diag?.severity === 'warning'
                  ? '#f59e0b'
                  : '#38bdf8';
            const fillColor =
              diag?.severity === 'error'
                ? 'rgba(239, 68, 68, 0.32)'
                : diag?.severity === 'warning'
                  ? 'rgba(245, 158, 11, 0.25)'
                  : 'rgba(56, 189, 248, 0.22)';
            const cbFillColor =
              diag?.severity === 'error'
                ? 'rgba(239, 68, 68, 0.12)'
                : diag?.severity === 'warning'
                  ? 'rgba(245, 158, 11, 0.12)'
                  : isThrough
                    ? 'rgba(56, 189, 248, 0.16)'
                    : 'rgba(99, 102, 241, 0.14)';

            return (
              <g
                key={mag.id}
                onMouseDown={(e) => {
                  e.stopPropagation();
                  setSelection({ kind: 'magnet', id: mag.id });
                  const mm = clientToMm(e.clientX, e.clientY);
                  setDrag({
                    kind: 'move-magnet',
                    id: mag.id,
                    startMmX: mm.x,
                    startMmY: mm.y,
                    origX: mag.x,
                    origY: mag.y,
                  });
                }}
                style={{ cursor: 'move' }}
              >
                {cbD && (
                  <path
                    d={cbD}
                    fill={cbFillColor}
                    stroke={isSelected ? '#ffffff' : strokeColor}
                    strokeOpacity={isSelected ? 0.95 : 0.8}
                    strokeWidth={isSelected ? 0.6 : 0.4}
                    strokeDasharray={isThrough ? undefined : '1.5 0.9'}
                  />
                )}
                {cupD && (
                  <path
                    d={cupD}
                    fill="none"
                    stroke={isSelected ? '#ffffff' : strokeColor}
                    strokeOpacity={0.65}
                    strokeWidth={0.3}
                  />
                )}
                {!isThrough && (
                  <path
                    d={d}
                    fill={fillColor}
                    stroke={isSelected ? '#ffffff' : strokeColor}
                    strokeWidth={isSelected ? 0.65 : 0.4}
                    strokeDasharray="1.1 0.8"
                  />
                )}
                <circle cx={mag.x} cy={mag.y} r={0.35} fill={strokeColor} pointerEvents="none" />
              </g>
            );
          })}
      </svg>

      {/* Menu déroulant 3 points du module sélectionné */}
      {activeTab === 'builder' && activeMenuModule && moduleMenu && (
        <div
          className="module-menu-popover"
          style={{ left: moduleMenu.left, top: moduleMenu.top }}
          onMouseDown={(e) => e.stopPropagation()}
        >
          <button
            className="module-menu-item"
            onClick={() => rotateModuleBy(activeMenuModule, 90)}
          >
            <RotateCw size={15} />
            {tr('Rotation CW', 'Rotate CW')}
          </button>
          <button
            className="module-menu-item"
            onClick={() => rotateModuleBy(activeMenuModule, 270)}
          >
            <RotateCcw size={15} />
            {tr('Rotation CCW', 'Rotate CCW')}
          </button>
          <button
            className="module-menu-item danger"
            onClick={() => {
              store.removeModule(activeMenuModule.id);
              setModuleMenu(null);
            }}
          >
            <Trash2 size={15} />
            {tr('Retirer', 'Remove')}
          </button>
        </div>
      )}

      {/* HUD flottant en bas du canvas */}
      <div className="canvas-hud">
        <button
          className="btn btn-icon btn-sm"
          onClick={() => setZoom((z) => Math.max(0.45, Number((z / 1.2).toFixed(2))))}
          title={tr('Dézoomer', 'Zoom out')}
        >
          <ZoomOut size={14} />
        </button>
        <span style={{ fontSize: 11.5, minWidth: 42, textAlign: 'center', color: 'var(--text-muted)' }}>
          {Math.round(zoom * 100)}%
        </span>
        <button
          className="btn btn-icon btn-sm"
          onClick={() => setZoom((z) => Math.min(8, Number((z * 1.2).toFixed(2))))}
          title={tr('Zoomer', 'Zoom in')}
        >
          <ZoomIn size={14} />
        </button>
        <button
          className="btn btn-icon btn-sm"
          onClick={() => {
            setZoom(1);
            setPan({ x: 0, y: 0 });
          }}
          title={tr('Recentrer la vue', 'Reset view')}
        >
          <Maximize2 size={14} />
        </button>

        <div className="hud-divider" />

        <label style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 11.5, color: 'var(--text-muted)' }}>
          {tr('Pas', 'Snap')}
          <select
            className="select"
            style={{ width: 72, padding: '3px 6px', fontSize: 11.5 }}
            value={snapMm}
            onChange={(e) => setSnapMm(Number(e.target.value))}
          >
            <option value={0}>{tr('Libre', 'Free')}</option>
            <option value={0.5}>0.5 mm</option>
            <option value={1}>1 mm</option>
            <option value={2.5}>2.5 mm</option>
            <option value={5}>5 mm</option>
          </select>
        </label>

        <div className="hud-divider" />

        {activeTab === 'designer' && (
          <button
            className={`btn btn-sm ${smartGuidesEnabled ? 'btn-primary' : ''}`}
            onClick={() => setSmartGuidesEnabled((v) => !v)}
            title={tr(
              "Activer les guides d'alignement magnétiques (centres modules, autres textes et plaque)",
              'Enable smart magnetic alignment guides (module centers, other graphics & plate)'
            )}
          >
            <Crosshair size={13} />
            {tr('Align. auto', 'Smart Align')}
          </button>
        )}

        <button
          className={`btn btn-sm ${showHardware ? 'btn-primary' : ''}`}
          onClick={() => setShowHardware((v) => !v)}
          title={tr(
            'Afficher le rendu réaliste des modules hardware Switchology',
            'Show realistic Switchology hardware modules'
          )}
        >
          <Cpu size={13} />
          Hardware
        </button>

        {showHardware && (
          <button
            className={`btn btn-sm ${showBacklight ? 'btn-primary' : ''}`}
            onClick={() => setShowBacklight((v) => !v)}
            title={tr(
              'Allumer ou éteindre le rétroéclairage LED vert Switchology',
              'Toggle Switchology green LED backlight'
            )}
          >
            <Lightbulb size={13} />
            LED
          </button>
        )}

        {activeTab === 'builder' && (
          <button
            className={`btn btn-sm ${showFaceplateInBuilder ? 'btn-primary' : ''}`}
            onClick={() => setShowFaceplateInBuilder((v) => !v)}
            title={tr(
              'Superposer les graphismes de la faceplate sur le panneau',
              'Overlay faceplate graphics on the panel'
            )}
          >
            <Layers size={13} />
            Faceplate
          </button>
        )}

        {!showHardware && (
          <button
            className={`btn btn-sm ${showGuides ? 'btn-primary' : ''}`}
            onClick={() => setShowGuides((v) => !v)}
            title={tr(
              "Afficher les guides d'encombrement des boutons/capuchons",
              'Show button/knob clearance guides'
            )}
          >
            {showGuides ? <Eye size={13} /> : <EyeOff size={13} />}
            Guides
          </button>
        )}

        <button
          className={`btn btn-sm ${shouldShowMagnets ? 'btn-primary' : ''}`}
          onClick={() => setShowMagnetsXray((v) => !v)}
          title={tr(
            "Afficher les poches d'aimants au dos (rayons X)",
            'Show back magnet pockets (X-ray)'
          )}
        >
          <Magnet size={13} />
          {project.magnetDefaults.throughHoles
            ? tr('Trous', 'Holes')
            : tr('Aimants', 'Magnets')}{' '}
          ({project.magnets.length})
        </button>

        <div className="hud-divider" />

        <div className="coords-readout">
          {cursorMm ? `X ${cursorMm.x.toFixed(1)} · Y ${cursorMm.y.toFixed(1)}` : '—'}
        </div>
      </div>
    </div>
  );
};
