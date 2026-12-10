import React, { useState } from 'react';
import {
  ArrowRight,
  Compass,
  Grid,
  Minus,
  Plus,
  RotateCw,
  Shield,
  Square,
  Trash2,
  Type,
} from 'lucide-react';
import { COCKPIT_ICONS } from '../data/icons';
import { MODULE_CATALOG } from '../data/modules';
import { PLATE_PRESETS } from '../data/presets';
import { ProjectStore } from '../store/useProjectStore';
import { AppTab, GraphicElement } from '../types/project';
import {
  getMagnetCupOuterDiameter,
  getMagnetSteppedDepths,
  getPerimeterCounterbores,
} from '../utils/geometry2d';
import { ModuleThumbnail } from './ModuleHardwareSvg';
import { NumberInput } from './NumberInput';

interface LeftSidebarProps {
  store: ProjectStore;
  activeTab: AppTab;
  activeModuleTool: string | null;
  onSelectModuleTool: (id: string | null) => void;
}

export const LeftSidebar: React.FC<LeftSidebarProps> = ({
  store,
  activeTab,
  activeModuleTool,
  onSelectModuleTool,
}) => {
  const { project } = store;
  const { plate, magnetDefaults } = project;
  const [moduleFilter, setModuleFilter] = useState<string>('all');

  const defaultTextFil = project.filaments[1]?.id ?? project.filaments[0].id;
  const cx = Number((plate.width / 2).toFixed(1));
  const cy = Number((plate.height / 2).toFixed(1));

  const addToolGraphic = (kind: GraphicElement['type']) => {
    if (kind === 'text') {
      store.addGraphic({
        type: 'text',
        x: cx,
        y: cy,
        text: 'LABEL',
        fontSize: 3.7,
        fontId: 'barlow',
        letterSpacing: 0.25,
        align: 'center',
        rotation: 0,
        filamentId: defaultTextFil,
      } as Omit<GraphicElement, 'id'>);
    } else if (kind === 'box') {
      store.addGraphic({
        type: 'box',
        x: Math.max(4, cx - 22),
        y: Math.max(4, cy - 14),
        width: 44,
        height: 28,
        strokeWidth: 0.7,
        cornerRadius: 2,
        title: 'SYSTEM',
        titleFontSize: 3.2,
        fontId: 'barlow',
        rotation: 0,
        filamentId: defaultTextFil,
      } as Omit<GraphicElement, 'id'>);
    } else if (kind === 'line') {
      store.addGraphic({
        type: 'line',
        x: cx - 14,
        y: cy,
        x2: 28,
        y2: 0,
        strokeWidth: 0.7,
        dashed: false,
        rotation: 0,
        filamentId: defaultTextFil,
      } as Omit<GraphicElement, 'id'>);
    } else if (kind === 'arrow') {
      store.addGraphic({
        type: 'arrow',
        x: cx - 10,
        y: cy,
        x2: 20,
        y2: 0,
        strokeWidth: 0.7,
        headSize: 2.5,
        doubleHeaded: false,
        rotation: 0,
        filamentId: defaultTextFil,
      } as Omit<GraphicElement, 'id'>);
    } else if (kind === 'radial') {
      store.addGraphic({
        type: 'radial',
        x: cx,
        y: cy,
        radius: 11.2,
        tickLength: 2.2,
        strokeWidth: 0.6,
        startAngle: -135,
        endAngle: 135,
        steps: 7,
        showArc: true,
        rotation: 0,
        filamentId: defaultTextFil,
      } as Omit<GraphicElement, 'id'>);
    } else if (kind === 'icon') {
      store.addGraphic({
        type: 'icon',
        x: cx,
        y: cy,
        iconId: 'power',
        size: 7,
        rotation: 0,
        filamentId: defaultTextFil,
      } as Omit<GraphicElement, 'id'>);
    }
  };

  if (activeTab === 'builder') {
    const filtered =
      moduleFilter === 'all'
        ? MODULE_CATALOG
        : MODULE_CATALOG.filter((m) => m.category === moduleFilter);

    return (
      <aside className="sidebar-left">
        <div className="panel-section">
          <h3 className="panel-title">
            <span>Boîtier & Dimensions (mm)</span>
            <span className="badge">
              {plate.height > plate.width ? 'Portrait' : 'Paysage'}
            </span>
          </h3>
          <div className="field">
            <label>Préréglage de boîtier</label>
            <select
              className="select"
              value={plate.presetId}
              onChange={(e) => store.applyPlatePreset(e.target.value)}
            >
              {PLATE_PRESETS.map((pr) => (
                <option key={pr.id} value={pr.id}>
                  {pr.name}
                </option>
              ))}
            </select>
          </div>

          <button
            className="btn btn-full"
            style={{ marginBottom: 10 }}
            onClick={store.rotatePlate90}
            title="Basculer la plaque à 90° entre orientation Paysage et Portrait (grille, modules et aimants inclus)"
          >
            <RotateCw size={13} />
            Pivoter la plaque à 90° ({plate.width}×{plate.height} → {plate.height}×{plate.width})
          </button>

          <div className="field-grid">
            <div className="field">
              <label>Largeur (mm)</label>
              <NumberInput
                step={0.5}
                min={30}
                max={400}
                value={plate.width}
                onChange={(v) => store.updatePlate({ width: v })}
              />
            </div>
            <div className="field">
              <label>Hauteur (mm)</label>
              <NumberInput
                step={0.5}
                min={30}
                max={300}
                value={plate.height}
                onChange={(v) => store.updatePlate({ height: v })}
              />
            </div>
            <div className="field">
              <label>Épaisseur (mm)</label>
              <NumberInput
                step={0.1}
                min={1}
                max={8}
                value={plate.thickness}
                onChange={(v) => store.updatePlate({ thickness: v })}
              />
            </div>
            <div className="field">
              <label>Coins arrondis</label>
              <NumberInput
                step={0.5}
                min={0}
                max={20}
                value={plate.cornerRadius}
                onChange={(v) => store.updatePlate({ cornerRadius: v })}
              />
            </div>
          </div>

          <label className="checkbox-row">
            <input
              type="checkbox"
              checked={plate.gridEnabled}
              onChange={(e) => store.updatePlate({ gridEnabled: e.target.checked })}
            />
            Activer la grille modulaire Switchology
          </label>

          {plate.gridEnabled && (
            <div className="field-grid" style={{ marginTop: 6 }}>
              <div className="field">
                <label>Colonnes</label>
                <NumberInput
                  step={1}
                  min={1}
                  max={10}
                  value={plate.cols}
                  onChange={(v) => store.updatePlate({ cols: Math.round(v) })}
                />
              </div>
              <div className="field">
                <label>Lignes</label>
                <NumberInput
                  step={1}
                  min={1}
                  max={8}
                  value={plate.rows}
                  onChange={(v) => store.updatePlate({ rows: Math.round(v) })}
                />
              </div>
              <div className="field">
                <label>Pas X (mm)</label>
                <NumberInput
                  step={0.1}
                  min={15}
                  max={60}
                  value={plate.cellWidth}
                  onChange={(v) => store.updatePlate({ cellWidth: v })}
                />
              </div>
              <div className="field">
                <label>Pas Y (mm)</label>
                <NumberInput
                  step={0.1}
                  min={15}
                  max={60}
                  value={plate.cellHeight}
                  onChange={(v) => store.updatePlate({ cellHeight: v })}
                />
              </div>
            </div>
          )}

          <div className="field" style={{ marginTop: 8 }}>
            <label>
              Tolérance découpes 3D (mm)
              <span className="badge">+{plate.printTolerance} mm</span>
            </label>
            <input
              type="range"
              min="0"
              max="2.0"
              step="0.05"
              value={plate.printTolerance}
              onChange={(e) => store.updatePlate({ printTolerance: Number(e.target.value) })}
            />
          </div>
        </div>

        <div className="panel-section" style={{ flex: 1 }}>
          <h3 className="panel-title">
            <span>Catalogue de Modules</span>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <span className="badge">{project.modules.length} posés</span>
              <button
                className="btn btn-danger btn-sm"
                style={{ padding: '2px 7px', fontSize: 11 }}
                disabled={project.modules.length === 0}
                title="Retirer tous les modules posés sur la plaque (annulable avec Ctrl+Z)"
                onClick={() => {
                  if (
                    window.confirm(
                      `Retirer les ${project.modules.length} module(s) de la plaque ?`
                    )
                  ) {
                    store.clearModules();
                  }
                }}
              >
                <Trash2 size={11} />
                Vider
              </button>
            </div>
          </h3>

          <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', marginBottom: 10 }}>
            {[
              ['all', 'Tous'],
              ['toggle', 'Toggles'],
              ['button', 'Boutons'],
              ['rotary', 'Rotatifs'],
              ['analog', 'Axes / Leviers'],
              ['custom', 'Custom'],
            ].map(([cat, label]) => (
              <button
                key={cat}
                className={`btn btn-sm ${moduleFilter === cat ? 'btn-primary' : ''}`}
                onClick={() => setModuleFilter(cat)}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="module-list">
            {filtered.map((m) => {
              const isMulti = m.colSpan > 1 || m.rowSpan > 1;
              const slotCount = m.colSpan * m.rowSpan;
              return (
                <div
                  key={m.id}
                  className={`module-card ${activeModuleTool === m.id ? 'active' : ''}`}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 9 }}
                  onClick={() =>
                    onSelectModuleTool(activeModuleTool === m.id ? null : m.id)
                  }
                >
                  <ModuleThumbnail moduleId={m.id} />
                  <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 2 }}>
                    <div className="module-card-title" style={{ gap: 4 }}>
                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {m.name}
                      </span>
                      <span
                        className="badge"
                        style={
                          isMulti
                            ? {
                                background: 'rgba(245, 158, 11, 0.16)',
                                borderColor: 'rgba(245, 158, 11, 0.45)',
                                color: '#fbbf24',
                                flexShrink: 0,
                              }
                            : { flexShrink: 0 }
                        }
                        title={`${slotCount} emplacement${slotCount > 1 ? 's' : ''} (${m.colSpan}×${m.rowSpan})`}
                      >
                        {m.colSpan}×{m.rowSpan}
                      </span>
                      <button
                        className="btn btn-sm"
                        style={{ padding: '2px 5px', fontSize: 10.5, flexShrink: 0 }}
                        title="Ajouter en placement libre au centre"
                        onClick={(e) => {
                          e.stopPropagation();
                          store.addFreeModule(m.id);
                        }}
                      >
                        <Plus size={11} />
                      </button>
                    </div>
                    <span className="module-card-desc">{m.description}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </aside>
    );
  }

  if (activeTab === 'designer') {
    return (
      <aside className="sidebar-left">
        <div className="panel-section">
          <h3 className="panel-title">Ajouter un Élément</h3>
          <div className="tool-grid">
            <button className="tool-tile" onClick={() => addToolGraphic('text')}>
              <Type size={18} color="#38bdf8" />
              Texte / Label
            </button>
            <button className="tool-tile" onClick={() => addToolGraphic('box')}>
              <Square size={18} color="#f59e0b" />
              Cadre Cockpit
            </button>
            <button className="tool-tile" onClick={() => addToolGraphic('line')}>
              <Minus size={18} color="#e2e8f0" />
              Ligne / Trait
            </button>
            <button className="tool-tile" onClick={() => addToolGraphic('arrow')}>
              <ArrowRight size={18} color="#e2e8f0" />
              Flèche
            </button>
            <button className="tool-tile" onClick={() => addToolGraphic('radial')}>
              <Compass size={18} color="#38bdf8" />
              Graduation
            </button>
            <button className="tool-tile" onClick={() => addToolGraphic('icon')}>
              <Shield size={18} color="#f59e0b" />
              Icône Cockpit
            </button>
          </div>
        </div>

        <div className="panel-section">
          <h3 className="panel-title">Icônes Rapides</h3>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
            {COCKPIT_ICONS.map((ico) => (
              <button
                key={ico.id}
                className="btn btn-sm"
                onClick={() =>
                  store.addGraphic({
                    type: 'icon',
                    x: cx,
                    y: cy,
                    iconId: ico.id,
                    size: 6.5,
                    rotation: 0,
                    filamentId: defaultTextFil,
                  } as Omit<GraphicElement, 'id'>)
                }
              >
                {ico.name}
              </button>
            ))}
          </div>
        </div>

        <div className="panel-section" style={{ flex: 1 }}>
          <h3 className="panel-title">
            Éléments ({project.graphics.length})
          </h3>
          <div className="module-list">
            {project.graphics.map((g) => {
              const fil = project.filaments.find((f) => f.id === g.filamentId);
              const isSel = store.selectedGraphicIds.includes(g.id);
              const label =
                g.type === 'text'
                  ? `T: ${g.text}`
                  : g.type === 'box'
                    ? `Cadre: ${g.title || `${g.width}×${g.height}`}`
                    : g.type === 'radial'
                      ? `Graduations (${g.steps})`
                      : g.type === 'icon'
                        ? `Icône: ${g.iconId}`
                        : g.type === 'arrow'
                          ? 'Flèche'
                          : 'Ligne';
              return (
                <button
                  key={g.id}
                  className={`module-card ${isSel ? 'active' : ''}`}
                  style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}
                  onClick={(e) => {
                    if (e.shiftKey) {
                      store.toggleGraphicSelection(g.id);
                    } else {
                      store.setSelection({ kind: 'graphic', id: g.id });
                    }
                  }}
                >
                  <span style={{ display: 'flex', alignItems: 'center', gap: 6, overflow: 'hidden' }}>
                    <span
                      style={{
                        width: 10,
                        height: 10,
                        borderRadius: 3,
                        background: fil?.color ?? '#fff',
                        border: '1px solid rgba(255,255,255,0.3)',
                        flexShrink: 0,
                      }}
                    />
                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {label}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </aside>
    );
  }

  if (activeTab === 'magnets') {
    const isThrough = !!magnetDefaults.throughHoles;
    const cbDia = magnetDefaults.counterboreDiameter ?? 9.0;
    const perimCount = getPerimeterCounterbores(project).length;

    return (
      <aside className="sidebar-left">
        <div className="panel-section">
          <h3 className="panel-title">
            {isThrough ? 'Trous Collerettes (Sans Aimants)' : 'Format des Aimants (Dos)'}
            <span className="badge">
              {isThrough
                ? `Trous Ø ${cbDia} mm`
                : `Ø ${magnetDefaults.diameter}×${magnetDefaults.depth} mm`}
            </span>
          </h3>

          <label className="checkbox-row" style={{ marginBottom: 10 }}>
            <input
              type="checkbox"
              checked={isThrough}
              onChange={(e) =>
                store.updateMagnetDefaults(
                  {
                    throughHoles: e.target.checked,
                    counterboreDiameter: magnetDefaults.counterboreDiameter ?? 9.0,
                  },
                  true
                )
              }
            />
            <span>Trouer complètement la plaque (sans aimants)</span>
          </label>

          {isThrough ? (
            <>
              <div className="field">
                <label>Ø Trous collerettes (mm)</label>
                <NumberInput
                  step={0.1}
                  min={4}
                  max={14}
                  value={cbDia}
                  onChange={(v) => store.updateMagnetDefaults({ counterboreDiameter: v }, true)}
                />
              </div>

              {plate.gridEnabled && (
                <label className="checkbox-row" style={{ marginTop: 8 }}>
                  <input
                    type="checkbox"
                    checked={magnetDefaults.perimeterCounterbores !== false}
                    onChange={(e) =>
                      store.updateMagnetDefaults(
                        { perimeterCounterbores: e.target.checked },
                        false
                      )
                    }
                  />
                  <span>Bords & coins (demi/quarts de collerettes)</span>
                </label>
              )}

              <div className="alert alert-info" style={{ marginTop: 10, marginBottom: 0 }}>
                <div>
                  Trous traversants : <strong>Ø {cbDia.toFixed(1)} mm</strong> (
                  <strong>{project.magnets.length}</strong> internes
                  {perimCount > 0 ? ` + ${perimCount} bords/coins` : ''}).
                  <br />
                  Aucun aimant nécessaire : la plaque s’emboîte directement sur les collerettes de vis
                  (idéal à l’horizontale, même sur plaque fine).
                </div>
              </div>
            </>
          ) : (
            <>
              <div className="field-grid">
                <div className="field">
                  <label>Diamètre (mm)</label>
                  <NumberInput
                    step={0.1}
                    min={2}
                    max={15}
                    value={magnetDefaults.diameter}
                    onChange={(v) => store.updateMagnetDefaults({ shape: 'circle', diameter: v }, true)}
                  />
                </div>
                <div className="field">
                  <label>Épaisseur (mm)</label>
                  <NumberInput
                    step={0.1}
                    min={0.2}
                    max={5}
                    value={magnetDefaults.depth}
                    onChange={(v) => store.updateMagnetDefaults({ shape: 'circle', depth: v }, true)}
                  />
                </div>
              </div>

              <div className="field-grid" style={{ marginTop: 6 }}>
                <div className="field">
                  <label>Jeu XY (+mm)</label>
                  <NumberInput
                    step={0.05}
                    min={0}
                    max={1.2}
                    value={magnetDefaults.xyClearance}
                    onChange={(v) => store.updateMagnetDefaults({ xyClearance: v }, true)}
                  />
                </div>
                {!magnetDefaults.counterboreEnabled && (
                  <div className="field">
                    <label>Jeu Prof. (+mm)</label>
                    <NumberInput
                      step={0.05}
                      min={0}
                      max={0.8}
                      value={magnetDefaults.depthClearance}
                      onChange={(v) => store.updateMagnetDefaults({ depthClearance: v }, true)}
                    />
                  </div>
                )}
              </div>

              <div
                style={{
                  marginTop: 10,
                  paddingTop: 10,
                  borderTop: '1px solid var(--border)',
                }}
              >
                <label className="checkbox-row" style={{ marginBottom: 8 }}>
                  <input
                    type="checkbox"
                    checked={!!magnetDefaults.counterboreEnabled}
                    onChange={(e) =>
                      store.updateMagnetDefaults(
                        {
                          counterboreEnabled: e.target.checked,
                          counterboreDiameter: magnetDefaults.counterboreDiameter ?? 9.0,
                          counterboreDepth: magnetDefaults.counterboreDepth ?? 1.4,
                          magnetSeatDepth: magnetDefaults.magnetSeatDepth ?? 1.0,
                          magnetRecessDepth: magnetDefaults.magnetRecessDepth ?? 0.3,
                          magnetCupWall: magnetDefaults.magnetCupWall ?? 1.4,
                        },
                        true
                      )
                    }
                  />
                  <span>Lamage collerette + coupelle aimant</span>
                </label>

                {magnetDefaults.counterboreEnabled && (
                  <>
                    {plate.gridEnabled && (
                      <label className="checkbox-row" style={{ marginBottom: 8, marginLeft: 4 }}>
                        <input
                          type="checkbox"
                          checked={magnetDefaults.perimeterCounterbores !== false}
                          onChange={(e) =>
                            store.updateMagnetDefaults(
                              { perimeterCounterbores: e.target.checked },
                              false
                            )
                          }
                        />
                        <span>Bords & coins (demi/quarts de collerettes, sans aimant)</span>
                      </label>
                    )}
                    <div className="field-grid">
                      <div className="field">
                        <label>Ø Lamage (mm)</label>
                        <NumberInput
                          step={0.1}
                          min={4}
                          max={14}
                          value={cbDia}
                          onChange={(v) =>
                            store.updateMagnetDefaults({ counterboreDiameter: v }, true)
                          }
                        />
                      </div>
                      <div className="field">
                        <label>Prof. Lamage (mm)</label>
                        <NumberInput
                          step={0.05}
                          min={0.2}
                          max={3}
                          value={magnetDefaults.counterboreDepth ?? 1.4}
                          onChange={(v) =>
                            store.updateMagnetDefaults({ counterboreDepth: v }, true)
                          }
                        />
                      </div>
                      <div className="field">
                        <label>Appui aimant (mm)</label>
                        <NumberInput
                          step={0.05}
                          min={0.2}
                          max={3}
                          value={magnetDefaults.magnetSeatDepth ?? magnetDefaults.depth}
                          onChange={(v) =>
                            store.updateMagnetDefaults({ magnetSeatDepth: v }, true)
                          }
                        />
                      </div>
                      <div className="field">
                        <label>Rebord centrage (mm)</label>
                        <NumberInput
                          step={0.05}
                          min={0}
                          max={1.2}
                          value={magnetDefaults.magnetRecessDepth ?? 0.3}
                          onChange={(v) =>
                            store.updateMagnetDefaults({ magnetRecessDepth: v }, true)
                          }
                        />
                      </div>
                      <div className="field" style={{ gridColumn: '1 / -1' }}>
                        <label>Paroi coupelle vers l’extérieur (mm)</label>
                        <NumberInput
                          step={0.1}
                          min={0.4}
                          max={3.0}
                          value={magnetDefaults.magnetCupWall ?? 1.4}
                          onChange={(v) =>
                            store.updateMagnetDefaults({ magnetCupWall: v }, true)
                          }
                        />
                      </div>
                    </div>
                  </>
                )}
              </div>

              <div className="alert alert-info" style={{ marginTop: 10, marginBottom: 0 }}>
                {(() => {
                  const depths = getMagnetSteppedDepths(magnetDefaults);
                  const innerLabel = `Ø ${(magnetDefaults.diameter + magnetDefaults.xyClearance).toFixed(2)} mm`;
                  if (depths.counterboreEnabled) {
                    const cupOuter = getMagnetCupOuterDiameter(magnetDefaults);
                    const flushOffset = Number(
                      (magnetDefaults.depth - depths.seatDepth).toFixed(2)
                    );
                    const wallLamage = Number(
                      (plate.thickness - depths.counterboreDepth).toFixed(2)
                    );
                    const wallCenter = Number((plate.thickness - depths.seatDepth).toFixed(2));
                    return (
                      <div>
                        Lamage :{' '}
                        <strong>
                          Ø {cbDia.toFixed(1)} × {depths.counterboreDepth.toFixed(2)} mm
                        </strong>
                        {perimCount > 0 && (
                          <>
                            {' '}
                            (+ <strong>{perimCount}</strong> bords/coins)
                          </>
                        )}
                        <br />
                        Coupelle :{' '}
                        <strong>
                          {innerLabel}
                          {cupOuter ? ` (ext. Ø ${cupOuter.toFixed(1)})` : ''}
                        </strong>{' '}
                        — appui à <strong>{depths.seatDepth.toFixed(2)} mm</strong>, rebord{' '}
                        <strong>{depths.lipHeight.toFixed(2)} mm</strong>.
                        <br />
                        Aimant :{' '}
                        <strong>
                          {Math.abs(flushOffset) < 0.01
                            ? 'affleure au dos (0.00 mm)'
                            : flushOffset > 0
                              ? `dépasse de +${flushOffset.toFixed(2)} mm`
                              : `en retrait de ${Math.abs(flushOffset).toFixed(2)} mm`}
                        </strong>
                        .
                        <br />
                        Paroi restante : <strong>{wallLamage.toFixed(2)} mm</strong> (lamage) /{' '}
                        <strong>{wallCenter.toFixed(2)} mm</strong> (centre).
                      </div>
                    );
                  }
                  return (
                    <div>
                      Poche usinée : <strong>{innerLabel}</strong> × prof.{' '}
                      <strong>{depths.totalDepth.toFixed(2)} mm</strong>.
                      <br />
                      Paroi restante :{' '}
                      <strong>{(plate.thickness - depths.totalDepth).toFixed(2)} mm</strong> (sur
                      plaque {plate.thickness} mm).
                    </div>
                  );
                })()}
              </div>
            </>
          )}
        </div>

        <div className="panel-section">
          <h3 className="panel-title">Grille Switchology</h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <button
              className="btn btn-primary btn-full"
              onClick={() => store.applyAutoMagnets()}
            >
              <Grid size={13} />
              Appliquer la grille Switchology
            </button>
            <button className="btn btn-danger btn-full" onClick={store.clearMagnets}>
              <Trash2 size={13} />
              Effacer tous les aimants
            </button>
          </div>
        </div>

        <div className="panel-section">
          <p style={{ margin: 0, fontSize: 11.5, color: 'var(--text-muted)', lineHeight: 1.45 }}>
            Astuce : cliquez directement n’importe où sur la faceplate pour poser un aimant manuel,
            ou faites glisser un aimant existant pour l’ajuster au 0.5 mm.
          </p>
        </div>
      </aside>
    );
  }

  // Onglet Vue 3D : réglages d'impression 3D
  return (
    <aside className="sidebar-left">
      <div className="panel-section">
        <h3 className="panel-title">Mode d’Impression 3D</h3>
        <div className="field">
          <label>Technique de marquage</label>
          <select
            className="select"
            value={plate.markingMode}
            onChange={(e) =>
              store.updatePlate({
                markingMode: e.target.value as 'deboss' | 'emboss' | 'inlay',
              })
            }
          >
            <option value="inlay">Incrustation affleurante (Multi-couleurs 3MF)</option>
            <option value="deboss">Gravure en creux (Deboss)</option>
            <option value="emboss">Texte en relief (Emboss / pause filament)</option>
          </select>
        </div>

        <div className="field">
          <label>
            {plate.markingMode === 'emboss'
              ? 'Hauteur de relief (mm)'
              : 'Profondeur de gravure / inlay (mm)'}
            <span className="badge">{plate.markingDepth.toFixed(2)} mm</span>
          </label>
          <input
            type="range"
            min="0.2"
            max="1.2"
            step="0.05"
            value={plate.markingDepth}
            onChange={(e) => store.updatePlate({ markingDepth: Number(e.target.value) })}
          />
        </div>

        <div className="field">
          <label>
            Épaisseur totale plaque (mm)
            <span className="badge">{plate.thickness.toFixed(1)} mm</span>
          </label>
          <input
            type="range"
            min="1.4"
            max="5.0"
            step="0.1"
            value={plate.thickness}
            onChange={(e) => store.updatePlate({ thickness: Number(e.target.value) })}
          />
        </div>

        <div className="field">
          <label>
            Chanfrein périphérique (mm)
            <span className="badge">{plate.bevelSize.toFixed(1)} mm</span>
          </label>
          <input
            type="range"
            min="0"
            max="1.2"
            step="0.1"
            value={plate.bevelSize}
            onChange={(e) => store.updatePlate({ bevelSize: Number(e.target.value) })}
          />
        </div>

        <label className="checkbox-row" style={{ marginTop: 8 }}>
          <input
            type="checkbox"
            checked={plate.flipFaceDownExport}
            onChange={(e) => store.updatePlate({ flipFaceDownExport: e.target.checked })}
          />
          Orientation face vers le bas à l’export (AMS / plateau texturé)
        </label>
      </div>

      <div className="panel-section">
        <h3 className="panel-title">Conseils Impression 3D</h3>
        <div className="alert alert-info">
          <div>
            <strong>Mode Incrustation (AMS / MMU) :</strong> exportez en <strong>3MF</strong> avec
            « face vers le bas » activé et une profondeur de <strong>0.4–0.6 mm</strong> (2 à 3 couches
            en 0.2 mm). Le rendu sur plateau PEI texturé est quasi professionnel !
          </div>
        </div>
        <div className="alert alert-info" style={{ marginBottom: 0 }}>
          <div>
            <strong>Imprimante mono-couleur :</strong> utilisez le mode <strong>Relief (Emboss)</strong>{' '}
            et insérez un changement de filament (M600) à la couche{' '}
            <strong>{plate.thickness.toFixed(1)} mm</strong>.
          </div>
        </div>
      </div>
    </aside>
  );
};
