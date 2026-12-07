import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Cpu,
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
  getGridOrigin,
  getMagnetPocketPolygon,
  getModuleCutoutPolygons,
  getModuleSpan,
  graphicToPolyGroups2D,
  isGridCellOccupied,
  isIntersectionInsideModule,
  MagnetDiagnostic,
  polygonsToSvgPath,
  roundedRectPolygon,
} from '../utils/geometry2d';

interface Canvas2DProps {
  store: ProjectStore;
  activeTab: AppTab;
  activeModuleTool: string | null;
  magnetDiagnostics: MagnetDiagnostic[];
  fontsLoaded: boolean;
}

type DragState =
  | { kind: 'pan'; startClientX: number; startClientY: number; origX: number; origY: number }
  | {
      kind: 'move-graphic';
      id: string;
      startMmX: number;
      startMmY: number;
      origX: number;
      origY: number;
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
  magnetDiagnostics,
  fontsLoaded,
}) => {
  const { project, selection, setSelection } = store;
  const { plate } = project;

  const viewportRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [snapMm, setSnapMm] = useState<number>(0.5);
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

  useEffect(() => {
    setModuleMenu(null);
  }, [activeTab]);

  const isControlPanelView = activeTab === 'builder' && showHardware && !showFaceplateInBuilder;
  const shouldShowGraphics = activeTab !== 'builder' || showFaceplateInBuilder;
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
    } else if (drag.kind === 'move-graphic') {
      const dx = mm.x - drag.startMmX;
      const dy = mm.y - drag.startMmY;
      store.updateGraphic(
        drag.id,
        { x: snap(drag.origX + dx), y: snap(drag.origY + dy) },
        false
      );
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
    } else if (drag.kind === 'move-magnet') {
      const dx = mm.x - drag.startMmX;
      const dy = mm.y - drag.startMmY;
      store.updateMagnet(
        drag.id,
        { x: snap(drag.origX + dx), y: snap(drag.origY + dy) },
        false
      );
    }
  };

  const handleMouseUp = () => {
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
    setSelection({ kind: 'graphic', id: el.id });
    if (el.locked) return;
    const mm = clientToMm(e.clientX, e.clientY);
    setDrag({
      kind: 'move-graphic',
      id: el.id,
      startMmX: mm.x,
      startMmY: mm.y,
      origX: el.x,
      origY: el.y,
    });
  };

  const startMoveModule = (e: React.MouseEvent, mod: PlacedModule) => {
    e.stopPropagation();
    if (activeTab === 'builder' && activeModuleTool && mod.gridLocked) {
      // Calculer la cellule exacte cliquée (important quand on clique sur un module multi-slots !)
      const mm = clientToMm(e.clientX, e.clientY);
      const { originX: ox, originY: oy } = getGridOrigin(plate);
      const targetCol = Math.max(0, Math.min(plate.cols - 1, Math.floor((mm.x - ox) / plate.cellWidth)));
      const targetRow = Math.max(0, Math.min(plate.rows - 1, Math.floor((mm.y - oy) / plate.cellHeight)));
      store.placeModuleInCell(targetCol, targetRow, activeModuleTool);
      return;
    }
    setSelection({ kind: 'module', id: mod.id });
    if (activeTab === 'builder' && !mod.gridLocked) {
      const mm = clientToMm(e.clientX, e.clientY);
      setDrag({
        kind: 'move-module',
        id: mod.id,
        startMmX: mm.x,
        startMmY: mm.y,
        origX: mod.x,
        origY: mod.y,
      });
    }
  };

  const bannerHint =
    activeTab === 'builder'
      ? activeModuleTool
        ? `Mode placement : cliquez sur une case de la grille pour poser « ${getModuleDef(activeModuleTool).shortName} »`
        : 'Sélectionnez un module à gauche puis cliquez sur la grille Switchology'
      : activeTab === 'designer'
        ? 'Glissez les textes, cadres et symboles • Alt+Glisser ou molette pour naviguer'
        : 'Cliquez sur la plaque pour ajouter un aimant Ø 3×1 mm • Glissez pour ajuster';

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
    <div ref={viewportRef} className="viewport">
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
              : activeTab === 'magnets'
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
          const def = getModuleDef(mod.moduleId);
          const polys = getModuleCutoutPolygons(mod, plate.printTolerance);
          const d = polygonsToSvgPath(polys);
          const tileW = def.colSpan * plate.cellWidth;
          const tileH = def.rowSpan * plate.cellHeight;
          return (
            <g
              key={mod.id}
              onMouseDown={(e) => startMoveModule(e, mod)}
              style={{ cursor: activeTab === 'builder' ? 'pointer' : 'default' }}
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
        {activeTab === 'builder' && (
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

        {/* Éléments graphiques 2D vectorisés (faceplate) */}
        {shouldShowGraphics && renderedGraphics.map(({ el, groups, color }) => {
          const isSelected = selection?.kind === 'graphic' && selection.id === el.id;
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

        {/* Poignées d'édition de l'élément graphique sélectionné */}
        {selectedGraphic && selectedGraphic.type === 'box' && (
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

        {selectedGraphic &&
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

        {/* Poches d'aimants au dos (vue rayons X) */}
        {shouldShowMagnets &&
          project.magnets.map((mag) => {
            const isSelected = selection?.kind === 'magnet' && selection.id === mag.id;
            const diag = diagMap.get(mag.id);
            const poly = getMagnetPocketPolygon(mag);
            const d = polygonsToSvgPath([poly]);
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
                <path
                  d={d}
                  fill={fillColor}
                  stroke={isSelected ? '#ffffff' : strokeColor}
                  strokeWidth={isSelected ? 0.65 : 0.4}
                  strokeDasharray="1.1 0.8"
                />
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
            Rotation CW
          </button>
          <button
            className="module-menu-item"
            onClick={() => rotateModuleBy(activeMenuModule, 270)}
          >
            <RotateCcw size={15} />
            Rotation CCW
          </button>
          <button
            className="module-menu-item danger"
            onClick={() => {
              store.removeModule(activeMenuModule.id);
              setModuleMenu(null);
            }}
          >
            <Trash2 size={15} />
            Retirer
          </button>
        </div>
      )}

      {/* HUD flottant en bas du canvas */}
      <div className="canvas-hud">
        <button
          className="btn btn-icon btn-sm"
          onClick={() => setZoom((z) => Math.max(0.45, Number((z / 1.2).toFixed(2))))}
          title="Dézoomer"
        >
          <ZoomOut size={14} />
        </button>
        <span style={{ fontSize: 11.5, minWidth: 42, textAlign: 'center', color: 'var(--text-muted)' }}>
          {Math.round(zoom * 100)}%
        </span>
        <button
          className="btn btn-icon btn-sm"
          onClick={() => setZoom((z) => Math.min(8, Number((z * 1.2).toFixed(2))))}
          title="Zoomer"
        >
          <ZoomIn size={14} />
        </button>
        <button
          className="btn btn-icon btn-sm"
          onClick={() => {
            setZoom(1);
            setPan({ x: 0, y: 0 });
          }}
          title="Recentrer la vue"
        >
          <Maximize2 size={14} />
        </button>

        <div className="hud-divider" />

        <label style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 11.5, color: 'var(--text-muted)' }}>
          Pas
          <select
            className="select"
            style={{ width: 72, padding: '3px 6px', fontSize: 11.5 }}
            value={snapMm}
            onChange={(e) => setSnapMm(Number(e.target.value))}
          >
            <option value={0}>Libre</option>
            <option value={0.5}>0.5 mm</option>
            <option value={1}>1 mm</option>
            <option value={2.5}>2.5 mm</option>
            <option value={5}>5 mm</option>
          </select>
        </label>

        <div className="hud-divider" />

        <button
          className={`btn btn-sm ${showHardware ? 'btn-primary' : ''}`}
          onClick={() => setShowHardware((v) => !v)}
          title="Afficher le rendu réaliste des modules hardware Switchology"
        >
          <Cpu size={13} />
          Hardware
        </button>

        {showHardware && (
          <button
            className={`btn btn-sm ${showBacklight ? 'btn-primary' : ''}`}
            onClick={() => setShowBacklight((v) => !v)}
            title="Allumer ou éteindre le rétroéclairage LED vert Switchology"
          >
            <Lightbulb size={13} />
            LED
          </button>
        )}

        {activeTab === 'builder' && (
          <button
            className={`btn btn-sm ${showFaceplateInBuilder ? 'btn-primary' : ''}`}
            onClick={() => setShowFaceplateInBuilder((v) => !v)}
            title="Superposer les graphismes de la faceplate sur le panneau"
          >
            <Layers size={13} />
            Faceplate
          </button>
        )}

        {!showHardware && (
          <button
            className={`btn btn-sm ${showGuides ? 'btn-primary' : ''}`}
            onClick={() => setShowGuides((v) => !v)}
            title="Afficher les guides d'encombrement des boutons/capuchons"
          >
            {showGuides ? <Eye size={13} /> : <EyeOff size={13} />}
            Guides
          </button>
        )}

        <button
          className={`btn btn-sm ${shouldShowMagnets ? 'btn-primary' : ''}`}
          onClick={() => setShowMagnetsXray((v) => !v)}
          title="Afficher les poches d'aimants au dos (rayons X)"
        >
          <Magnet size={13} />
          Aimants ({project.magnets.length})
        </button>

        <div className="hud-divider" />

        <div className="coords-readout">
          {cursorMm ? `X ${cursorMm.x.toFixed(1)} · Y ${cursorMm.y.toFixed(1)}` : '—'}
        </div>
      </div>
    </div>
  );
};
