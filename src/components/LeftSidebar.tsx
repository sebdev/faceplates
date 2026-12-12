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
import { getIconLabel, getModuleText, getPresetLabel, useI18n } from '../i18n';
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
  onCatalogDragChange?: (moduleId: string | null) => void;
  advancedMode: boolean;
}

export const LeftSidebar: React.FC<LeftSidebarProps> = ({
  store,
  activeTab,
  activeModuleTool,
  onSelectModuleTool,
  onCatalogDragChange,
  advancedMode,
}) => {
  const { locale, tr } = useI18n();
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
            <span>
              {advancedMode
                ? tr('Boîtier & Dimensions (mm)', 'Enclosure & Dimensions (mm)')
                : tr('Orientation du Boîtier', 'Enclosure Orientation')}
            </span>
            <span className="badge">
              {plate.height > plate.width ? tr('Portrait', 'Portrait') : tr('Paysage', 'Landscape')}
            </span>
          </h3>

          {advancedMode && (
            <div className="field">
              <label>{tr('Préréglage de boîtier', 'Enclosure Preset')}</label>
              <select
                className="select"
                value={plate.presetId}
                onChange={(e) => store.applyPlatePreset(e.target.value)}
              >
                {PLATE_PRESETS.map((pr) => (
                  <option key={pr.id} value={pr.id}>
                    {getPresetLabel(pr.id, pr.name, locale)}
                  </option>
                ))}
              </select>
            </div>
          )}

          <button
            className="btn btn-full"
            style={{ marginBottom: advancedMode ? 10 : 0 }}
            onClick={store.rotatePlate90}
            title={tr(
              'Basculer la plaque à 90° entre orientation Paysage et Portrait (grille, modules et aimants inclus)',
              'Rotate plate 90° between Landscape and Portrait (including grid, modules and magnets)'
            )}
          >
            <RotateCw size={13} />
            {tr('Pivoter la plaque à 90°', 'Rotate plate 90°')} ({plate.width}×{plate.height} → {plate.height}×{plate.width})
          </button>

          {advancedMode && (
            <>
              <div className="field-grid">
                <div className="field">
                  <label>{tr('Largeur (mm)', 'Width (mm)')}</label>
                  <NumberInput
                    step={0.5}
                    min={30}
                    max={400}
                    value={plate.width}
                    onChange={(v) => store.updatePlate({ width: v })}
                  />
                </div>
                <div className="field">
                  <label>{tr('Hauteur (mm)', 'Height (mm)')}</label>
                  <NumberInput
                    step={0.5}
                    min={30}
                    max={300}
                    value={plate.height}
                    onChange={(v) => store.updatePlate({ height: v })}
                  />
                </div>
                <div className="field">
                  <label>{tr('Épaisseur (mm)', 'Thickness (mm)')}</label>
                  <NumberInput
                    step={0.1}
                    min={1}
                    max={8}
                    value={plate.thickness}
                    onChange={(v) => store.updatePlate({ thickness: v })}
                  />
                </div>
                <div className="field">
                  <label>{tr('Coins arrondis', 'Corner Radius')}</label>
                  <NumberInput
                    step={0.5}
                    min={0}
                    max={20}
                    value={plate.cornerRadius}
                    onChange={(v) => store.updatePlate({ cornerRadius: v })}
                  />
                </div>
              </div>

              <div className="field-grid" style={{ marginTop: 6 }}>
                <div className="field">
                  <label>{tr('Colonnes', 'Columns')}</label>
                  <NumberInput
                    step={1}
                    min={1}
                    max={10}
                    value={plate.cols}
                    onChange={(v) => store.updatePlate({ cols: Math.round(v) })}
                  />
                </div>
                <div className="field">
                  <label>{tr('Lignes', 'Rows')}</label>
                  <NumberInput
                    step={1}
                    min={1}
                    max={8}
                    value={plate.rows}
                    onChange={(v) => store.updatePlate({ rows: Math.round(v) })}
                  />
                </div>
                <div className="field">
                  <label>{tr('Pas X (mm)', 'Pitch X (mm)')}</label>
                  <NumberInput
                    step={0.1}
                    min={15}
                    max={60}
                    value={plate.cellWidth}
                    onChange={(v) => store.updatePlate({ cellWidth: v })}
                  />
                </div>
                <div className="field">
                  <label>{tr('Pas Y (mm)', 'Pitch Y (mm)')}</label>
                  <NumberInput
                    step={0.1}
                    min={15}
                    max={60}
                    value={plate.cellHeight}
                    onChange={(v) => store.updatePlate({ cellHeight: v })}
                  />
                </div>
              </div>

              <div className="field" style={{ marginTop: 8 }}>
                <label>
                  {tr('Tolérance découpes 3D (mm)', '3D Cutout Tolerance (mm)')}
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
            </>
          )}
        </div>

        <div className="panel-section" style={{ flex: 1 }}>
          <h3 className="panel-title">
            <span>{tr('Catalogue de Modules', 'Module Catalog')}</span>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <span className="badge">
                {project.modules.length} {tr('posés', 'placed')}
              </span>
              <button
                className="btn btn-danger btn-sm"
                style={{ padding: '2px 7px', fontSize: 11 }}
                disabled={project.modules.length === 0}
                title={tr(
                  'Retirer tous les modules posés sur la plaque (annulable avec Ctrl+Z)',
                  'Remove all modules from the plate (undoable with Ctrl+Z)'
                )}
                onClick={() => {
                  if (
                    window.confirm(
                      tr(
                        `Retirer les ${project.modules.length} module(s) de la plaque ?`,
                        `Remove all ${project.modules.length} module(s) from the plate?`
                      )
                    )
                  ) {
                    store.clearModules();
                  }
                }}
              >
                <Trash2 size={11} />
                {tr('Vider', 'Clear')}
              </button>
            </div>
          </h3>

          <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', marginBottom: 10 }}>
            {[
              ['all', tr('Tous', 'All')],
              ['toggle', 'Toggles'],
              ['button', tr('Boutons', 'Buttons')],
              ['rotary', tr('Rotatifs', 'Rotaries')],
              ['analog', tr('Axes / Leviers', 'Axes / Levers')],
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
              const isUnverified = m.verified === false;
              const slotCount = m.colSpan * m.rowSpan;
              const mText = getModuleText(m.id, m, locale);
              return (
                <div
                  key={m.id}
                  className={`module-card ${activeModuleTool === m.id ? 'active' : ''} ${isUnverified ? 'unverified' : ''}`}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 9, cursor: 'grab' }}
                  title={
                    isUnverified
                      ? tr(
                          'Module non testé : dimensions pas encore validées par impression réelle',
                          'Untested module: dimensions not yet verified on real hardware'
                        )
                      : undefined
                  }
                  draggable
                  onDragStart={(e) => {
                    e.dataTransfer.setData('application/x-faceplate-module', m.id);
                    e.dataTransfer.setData('text/plain', m.id);
                    e.dataTransfer.effectAllowed = 'copy';
                    onSelectModuleTool(m.id);
                    onCatalogDragChange?.(m.id);
                  }}
                  onDragEnd={() => onCatalogDragChange?.(null)}
                  onClick={() =>
                    onSelectModuleTool(activeModuleTool === m.id ? null : m.id)
                  }
                >
                  {isUnverified && (
                    <div className="module-card-watermark" aria-hidden="true">
                      <span>{tr('NON TESTÉ', 'UNTESTED')}</span>
                    </div>
                  )}
                  <ModuleThumbnail moduleId={m.id} />
                  <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 2 }}>
                    <div className="module-card-title" style={{ gap: 4 }}>
                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {mText.name}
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
                        title={tr(
                          `${slotCount} emplacement${slotCount > 1 ? 's' : ''} (${m.colSpan}×${m.rowSpan})`,
                          `${slotCount} slot${slotCount > 1 ? 's' : ''} (${m.colSpan}×${m.rowSpan})`
                        )}
                      >
                        {m.colSpan}×{m.rowSpan}
                      </span>
                      <button
                        className="btn btn-sm"
                        style={{ padding: '2px 5px', fontSize: 10.5, flexShrink: 0 }}
                        title={tr(
                          'Ajouter sur le premier emplacement libre de la grille',
                          'Add to the first free grid slot'
                        )}
                        onClick={(e) => {
                          e.stopPropagation();
                          store.addFreeModule(m.id);
                        }}
                      >
                        <Plus size={11} />
                      </button>
                    </div>
                    <span className="module-card-desc">{mText.description}</span>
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
          <h3 className="panel-title">{tr('Ajouter un Élément', 'Add Element')}</h3>
          <div className="tool-grid">
            <button className="tool-tile" onClick={() => addToolGraphic('text')}>
              <Type size={18} color="#38bdf8" />
              {tr('Texte / Label', 'Text / Label')}
            </button>
            <button className="tool-tile" onClick={() => addToolGraphic('box')}>
              <Square size={18} color="#f59e0b" />
              {tr('Cadre Cockpit', 'Cockpit Box')}
            </button>
            <button className="tool-tile" onClick={() => addToolGraphic('line')}>
              <Minus size={18} color="#e2e8f0" />
              {tr('Ligne / Trait', 'Line / Rule')}
            </button>
            <button className="tool-tile" onClick={() => addToolGraphic('arrow')}>
              <ArrowRight size={18} color="#e2e8f0" />
              {tr('Flèche', 'Arrow')}
            </button>
            <button className="tool-tile" onClick={() => addToolGraphic('radial')}>
              <Compass size={18} color="#38bdf8" />
              {tr('Graduation', 'Radial Ticks')}
            </button>
            <button className="tool-tile" onClick={() => addToolGraphic('icon')}>
              <Shield size={18} color="#f59e0b" />
              {tr('Icône Cockpit', 'Cockpit Icon')}
            </button>
          </div>
        </div>

        <div className="panel-section">
          <h3 className="panel-title">{tr('Icônes Rapides', 'Quick Icons')}</h3>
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
                {getIconLabel(ico.id, ico.name, locale)}
              </button>
            ))}
          </div>
        </div>

        <div className="panel-section" style={{ flex: 1 }}>
          <h3 className="panel-title">
            {tr('Éléments', 'Elements')} ({project.graphics.length})
          </h3>
          <div className="module-list">
            {project.graphics.map((g) => {
              const fil = project.filaments.find((f) => f.id === g.filamentId);
              const isSel = store.selectedGraphicIds.includes(g.id);
              const label =
                g.type === 'text'
                  ? `T: ${g.text}`
                  : g.type === 'box'
                    ? `${tr('Cadre', 'Box')}: ${g.title || `${g.width}×${g.height}`}`
                    : g.type === 'radial'
                      ? `${tr('Graduations', 'Radial')} (${g.steps})`
                      : g.type === 'icon'
                        ? `${tr('Icône', 'Icon')}: ${g.iconId}`
                        : g.type === 'arrow'
                          ? tr('Flèche', 'Arrow')
                          : tr('Ligne', 'Line');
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
    const cbDia = magnetDefaults.counterboreDiameter ?? 9.5;
    const perimCount = getPerimeterCounterbores(project).length;

    return (
      <aside className="sidebar-left">
        <div className="panel-section">
          <h3 className="panel-title">
            {isThrough
              ? tr('Trous Collerettes (Sans Aimants)', 'Collar Holes (No Magnets)')
              : tr('Format des Aimants (Dos)', 'Magnet Format (Back)')}
            <span className="badge">
              {isThrough
                ? `${tr('Trous', 'Holes')} Ø ${cbDia} mm`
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
                    counterboreDiameter: magnetDefaults.counterboreDiameter ?? 9.5,
                  },
                  true
                )
              }
            />
            <span>
              {tr(
                'Trouer complètement la plaque (sans aimants)',
                'Drill through-holes in plate (no magnets)'
              )}
            </span>
          </label>

          {isThrough ? (
            <>
              {advancedMode && (
                <div className="field">
                  <label>{tr('Ø Trous collerettes (mm)', 'Collar Hole Ø (mm)')}</label>
                  <NumberInput
                    step={0.1}
                    min={4}
                    max={14}
                    value={cbDia}
                    onChange={(v) => store.updateMagnetDefaults({ counterboreDiameter: v }, true)}
                  />
                </div>
              )}

              {plate.gridEnabled && (
                <label className="checkbox-row" style={{ marginTop: advancedMode ? 8 : 0 }}>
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
                  <span>
                    {tr(
                      'Bords & coins (demi/quarts de collerettes)',
                      'Edges & corners (half/quarter collars)'
                    )}
                  </span>
                </label>
              )}

              <div className="alert alert-info" style={{ marginTop: 10, marginBottom: 0 }}>
                <div>
                  {tr('Trous traversants :', 'Through-holes:')}{' '}
                  <strong>Ø {cbDia.toFixed(1)} mm</strong> (
                  <strong>{project.magnets.length}</strong> {tr('internes', 'inner')}
                  {perimCount > 0 ? ` + ${perimCount} ${tr('bords/coins', 'edges/corners')}` : ''}).
                  <br />
                  {tr(
                    'Aucun aimant nécessaire : la plaque s’emboîte directement sur les collerettes de vis (idéal à l’horizontale, même sur plaque fine).',
                    'No magnets needed: the faceplate drops directly onto the screw collars (ideal for horizontal setups, even on thin plates).'
                  )}
                </div>
              </div>
            </>
          ) : (
            <>
              <div className="field-grid">
                <div className="field">
                  <label>{tr('Diamètre (mm)', 'Diameter (mm)')}</label>
                  <NumberInput
                    step={0.1}
                    min={2}
                    max={15}
                    value={magnetDefaults.diameter}
                    onChange={(v) => store.updateMagnetDefaults({ shape: 'circle', diameter: v }, true)}
                  />
                </div>
                <div className="field">
                  <label>{tr('Épaisseur (mm)', 'Thickness (mm)')}</label>
                  <NumberInput
                    step={0.1}
                    min={0.2}
                    max={5}
                    value={magnetDefaults.depth}
                    onChange={(v) => store.updateMagnetDefaults({ shape: 'circle', depth: v }, true)}
                  />
                </div>
              </div>

              {(advancedMode || !magnetDefaults.counterboreEnabled) && (
                <div className="field-grid" style={{ marginTop: 6 }}>
                  {advancedMode && (
                    <div className="field">
                      <label>{tr('Jeu XY (+mm)', 'XY Clearance (+mm)')}</label>
                      <NumberInput
                        step={0.05}
                        min={0}
                        max={1.2}
                        value={magnetDefaults.xyClearance}
                        onChange={(v) => store.updateMagnetDefaults({ xyClearance: v }, true)}
                      />
                    </div>
                  )}
                  {!magnetDefaults.counterboreEnabled && (
                    <div className="field">
                      <label>{tr('Jeu Prof. (+mm)', 'Depth Clear. (+mm)')}</label>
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
              )}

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
                          counterboreDiameter: magnetDefaults.counterboreDiameter ?? 9.5,
                          counterboreDepth: magnetDefaults.counterboreDepth ?? 1.4,
                          magnetSeatDepth: magnetDefaults.magnetSeatDepth ?? 1.0,
                          magnetRecessDepth: magnetDefaults.magnetRecessDepth ?? 0.3,
                          magnetCupWall: magnetDefaults.magnetCupWall ?? 1.4,
                        },
                        true
                      )
                    }
                  />
                  <span>
                    {tr(
                      'Lamage collerette + coupelle aimant',
                      'Collar counterbore + magnet cup'
                    )}
                  </span>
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
                        <span>
                          {tr(
                            'Bords & coins (demi/quarts de collerettes, sans aimant)',
                            'Edges & corners (half/quarter collars, no magnet)'
                          )}
                        </span>
                      </label>
                    )}
                    <div className="field-grid">
                      {advancedMode && (
                        <>
                          <div className="field">
                            <label>{tr('Ø Lamage (mm)', 'Counterbore Ø (mm)')}</label>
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
                            <label>{tr('Prof. Lamage (mm)', 'Counterbore Depth (mm)')}</label>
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
                        </>
                      )}
                      <div className="field">
                        <label>{tr('Appui aimant (mm)', 'Magnet Seat (mm)')}</label>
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
                        <label>{tr('Rebord centrage (mm)', 'Centering Lip (mm)')}</label>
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
                      {advancedMode && (
                        <div className="field" style={{ gridColumn: '1 / -1' }}>
                          <label>
                            {tr(
                              'Paroi coupelle vers l’extérieur (mm)',
                              'Outer Cup Wall Thickness (mm)'
                            )}
                          </label>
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
                      )}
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
                        {tr('Lamage :', 'Counterbore:')}{' '}
                        <strong>
                          Ø {cbDia.toFixed(1)} × {depths.counterboreDepth.toFixed(2)} mm
                        </strong>
                        {perimCount > 0 && (
                          <>
                            {' '}
                            (+ <strong>{perimCount}</strong> {tr('bords/coins', 'edges/corners')})
                          </>
                        )}
                        <br />
                        {tr('Coupelle :', 'Cup:')}{' '}
                        <strong>
                          {innerLabel}
                          {cupOuter ? ` (${tr('ext.', 'OD')} Ø ${cupOuter.toFixed(1)})` : ''}
                        </strong>{' '}
                        — {tr('appui à', 'seat at')}{' '}
                        <strong>{depths.seatDepth.toFixed(2)} mm</strong>, {tr('rebord', 'lip')}{' '}
                        <strong>{depths.lipHeight.toFixed(2)} mm</strong>.
                        <br />
                        {tr('Aimant :', 'Magnet:')}{' '}
                        <strong>
                          {Math.abs(flushOffset) < 0.01
                            ? tr('affleure au dos (0.00 mm)', 'flush with back (0.00 mm)')
                            : flushOffset > 0
                              ? tr(
                                `dépasse de +${flushOffset.toFixed(2)} mm`,
                                `protrudes by +${flushOffset.toFixed(2)} mm`
                              )
                              : tr(
                                `en retrait de ${Math.abs(flushOffset).toFixed(2)} mm`,
                                `recessed by ${Math.abs(flushOffset).toFixed(2)} mm`
                              )}
                        </strong>
                        .
                        <br />
                        {tr('Paroi restante :', 'Remaining wall:')}{' '}
                        <strong>{wallLamage.toFixed(2)} mm</strong> ({tr('lamage', 'counterbore')}) /{' '}
                        <strong>{wallCenter.toFixed(2)} mm</strong> ({tr('centre', 'center')}).
                      </div>
                    );
                  }
                  return (
                    <div>
                      {tr('Poche usinée :', 'Machined pocket:')}{' '}
                      <strong>{innerLabel}</strong> × {tr('prof.', 'depth')}{' '}
                      <strong>{depths.totalDepth.toFixed(2)} mm</strong>.
                      <br />
                      {tr('Paroi restante :', 'Remaining wall:')}{' '}
                      <strong>{(plate.thickness - depths.totalDepth).toFixed(2)} mm</strong> (
                      {tr('sur plaque', 'on plate')} {plate.thickness} mm).
                    </div>
                  );
                })()}
              </div>
            </>
          )}
        </div>

        <div className="panel-section">
          <h3 className="panel-title">{tr('Grille Switchology', 'Switchology Grid')}</h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <button
              className="btn btn-primary btn-full"
              onClick={() => store.applyAutoMagnets()}
            >
              <Grid size={13} />
              {tr('Appliquer la grille Switchology', 'Apply Switchology grid')}
            </button>
            <button className="btn btn-danger btn-full" onClick={store.clearMagnets}>
              <Trash2 size={13} />
              {isThrough
                ? tr('Effacer tous les trous internes', 'Clear all inner holes')
                : tr('Effacer tous les aimants', 'Clear all magnets')}
            </button>
          </div>
        </div>

        <div className="panel-section">
          <p style={{ margin: 0, fontSize: 11.5, color: 'var(--text-muted)', lineHeight: 1.45 }}>
            {tr(
              'Astuce : cliquez directement n’importe où sur la faceplate pour poser un aimant manuel, ou faites glisser un aimant existant pour l’ajuster au 0.5 mm.',
              'Tip: click anywhere on the faceplate to place a manual magnet/hole, or drag an existing one to adjust in 0.5 mm steps.'
            )}
          </p>
        </div>
      </aside>
    );
  }

  // Onglet Vue 3D : réglages d'impression 3D
  return (
    <aside className="sidebar-left">
      <div className="panel-section">
        <h3 className="panel-title">{tr('Mode d’Impression 3D', '3D Printing Mode')}</h3>
        <div className="field">
          <label>{tr('Technique de marquage', 'Marking Technique')}</label>
          <select
            className="select"
            value={plate.markingMode}
            onChange={(e) =>
              store.updatePlate({
                markingMode: e.target.value as 'deboss' | 'emboss' | 'inlay',
              })
            }
          >
            <option value="inlay">
              {tr('Incrustation affleurante (Multi-couleurs 3MF)', 'Flush Inlay (Multi-color 3MF)')}
            </option>
            <option value="deboss">
              {tr('Gravure en creux (Deboss)', 'Recessed Engraving (Deboss)')}
            </option>
            <option value="emboss">
              {tr('Texte en relief (Emboss / pause filament)', 'Raised Text (Emboss / filament swap)')}
            </option>
          </select>
        </div>

        {advancedMode && (
          <>
            <div className="field">
              <label>
                {plate.markingMode === 'emboss'
                  ? tr('Hauteur de relief (mm)', 'Relief Height (mm)')
                  : tr('Profondeur de gravure / inlay (mm)', 'Engraving / Inlay Depth (mm)')}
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
                {tr('Épaisseur totale plaque (mm)', 'Total Plate Thickness (mm)')}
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
                {tr('Chanfrein périphérique (mm)', 'Edge Chamfer / Bevel (mm)')}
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
          </>
        )}

        <label className="checkbox-row" style={{ marginTop: 8 }}>
          <input
            type="checkbox"
            checked={plate.flipFaceDownExport}
            onChange={(e) => store.updatePlate({ flipFaceDownExport: e.target.checked })}
          />
          {tr(
            'Orientation face vers le bas à l’export (AMS / plateau texturé)',
            'Flip face-down on export (AMS / textured PEI plate)'
          )}
        </label>
      </div>

      <div className="panel-section">
        <h3 className="panel-title">{tr('Conseils Impression 3D', '3D Printing Tips')}</h3>
        <div className="alert alert-info">
          <div>
            <strong>{tr('Mode Incrustation (AMS / MMU) :', 'Flush Inlay (AMS / MMU):')}</strong>{' '}
            {tr(
              'exportez en 3MF avec « face vers le bas » activé et une profondeur de 0.4–0.6 mm (2 à 3 couches en 0.2 mm). Le rendu sur plateau PEI texturé est quasi professionnel !',
              'export as 3MF with "face-down" enabled and 0.4–0.6 mm depth (2–3 layers at 0.2 mm). Textured PEI gives a clean, near-factory finish!'
            )}
          </div>
        </div>
        <div className="alert alert-info" style={{ marginBottom: 0 }}>
          <div>
            <strong>{tr('Imprimante mono-couleur :', 'Single-color printer:')}</strong>{' '}
            {tr(
              'utilisez le mode Relief (Emboss) et insérez un changement de filament (M600) à la couche',
              'use Raised Text (Emboss) mode and insert a filament change (M600) at layer height'
            )}{' '}
            <strong>{plate.thickness.toFixed(1)} mm</strong>.
          </div>
        </div>
      </div>
    </aside>
  );
};
