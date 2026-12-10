import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  AlignCenterHorizontal,
  AlignCenterVertical,
  AlignEndHorizontal,
  AlignEndVertical,
  AlignHorizontalSpaceAround,
  AlignStartHorizontal,
  AlignStartVertical,
  AlignVerticalSpaceAround,
  CheckCircle2,
  Copy,
  Crosshair,
  Plus,
  RotateCw,
  Trash2,
} from 'lucide-react';
import { COCKPIT_ICONS } from '../data/icons';
import { getModuleDef, MODULE_CATALOG } from '../data/modules';
import {
  getFontLabel,
  getIconLabel,
  getModuleText,
  translateMagnetDiagnosticMessage,
  useI18n,
} from '../i18n';
import { ProjectStore } from '../store/useProjectStore';
import { FontId, GraphicElement } from '../types/project';
import { FONT_LIST } from '../utils/fontEngine';
import { getGraphicBounds, getModuleSpan, MagnetDiagnostic } from '../utils/geometry2d';

interface RightInspectorProps {
  store: ProjectStore;
  magnetDiagnostics: MagnetDiagnostic[];
  referenceModuleId?: string | null;
  pickingModuleTarget?: boolean;
  onChangeReferenceModule?: (id: string | null) => void;
  onTogglePickModuleTarget?: () => void;
}

export const RightInspector: React.FC<RightInspectorProps> = ({
  store,
  magnetDiagnostics,
  referenceModuleId = null,
  pickingModuleTarget = false,
  onChangeReferenceModule,
  onTogglePickModuleTarget,
}) => {
  const { locale, tr } = useI18n();
  const { project, selection, selectedGraphicIds } = store;
  const [moduleAlignGap, setModuleAlignGap] = useState(2.2);

  const selectedModule =
    selection?.kind === 'module'
      ? project.modules.find((m) => m.id === selection.id)
      : null;
  const isMultiGraphics = selectedGraphicIds.length > 1;
  const selectedGraphic =
    !isMultiGraphics && selection?.kind === 'graphic'
      ? project.graphics.find((g) => g.id === selection.id)
      : null;
  const selectedMagnet =
    selection?.kind === 'magnet'
      ? project.magnets.find((m) => m.id === selection.id)
      : null;

  // Module de référence effectif : celui choisi par l'utilisateur, sinon automatiquement le plus proche de la sélection graphique
  const effectiveRefModuleId = useMemo(() => {
    if (project.modules.length === 0) return '';
    if (referenceModuleId && project.modules.some((m) => m.id === referenceModuleId)) {
      return referenceModuleId;
    }
    const selGraphics = project.graphics.filter((g) => selectedGraphicIds.includes(g.id));
    if (selGraphics.length === 0) return project.modules[0].id;
    const bs = selGraphics.map((g) => getGraphicBounds(g));
    const cx = (Math.min(...bs.map((b) => b.minX)) + Math.max(...bs.map((b) => b.maxX))) / 2;
    const cy = (Math.min(...bs.map((b) => b.minY)) + Math.max(...bs.map((b) => b.maxY))) / 2;
    let nearest = project.modules[0];
    let bestDist = Infinity;
    for (const m of project.modules) {
      const d = Math.hypot(m.x - cx, m.y - cy);
      if (d < bestDist) {
        bestDist = d;
        nearest = m;
      }
    }
    return nearest.id;
  }, [project.modules, project.graphics, referenceModuleId, selectedGraphicIds]);

  const renderAlignToModulePanel = (targetGraphicIds: string[]) => (
    <div
      style={{
        padding: 8,
        borderRadius: 6,
        background: 'var(--bg-input)',
        border: '1px solid var(--border)',
        marginBottom: 10,
      }}
    >
      <div
        style={{
          fontSize: 10.5,
          color: 'var(--text-muted)',
          marginBottom: 6,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 4,
        }}
      >
        <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
          <Crosshair size={11} color="#f59e0b" /> {tr('Aligner par rapport à un module', 'Align to a module')}
        </span>
      </div>

      {project.modules.length === 0 ? (
        <div style={{ fontSize: 11, color: 'var(--text-dim)' }}>
          {tr('Aucun module posé sur la plaque.', 'No module placed on the plate.')}
        </div>
      ) : (
        <>
          <div style={{ display: 'flex', gap: 4, marginBottom: 7 }}>
            <select
              className="select"
              style={{ flex: 1, padding: '4px 6px', fontSize: 11.5 }}
              value={effectiveRefModuleId}
              onChange={(e) => onChangeReferenceModule?.(e.target.value)}
            >
              {project.modules.map((m) => {
                const def = getModuleDef(m.moduleId);
                const mText = getModuleText(def.id, def, locale);
                const posLabel = m.gridLocked
                  ? `${tr('C', 'C')}${m.col + 1}·${tr('L', 'R')}${m.row + 1}`
                  : `(${m.x.toFixed(0)},${m.y.toFixed(0)})`;
                return (
                  <option key={m.id} value={m.id}>
                    {posLabel} — {mText.shortName}
                  </option>
                );
              })}
            </select>
            <button
              className={`btn btn-sm ${pickingModuleTarget ? 'btn-amber' : ''}`}
              style={{ padding: '4px 8px', flexShrink: 0 }}
              title={tr(
                'Cliquer directement sur un module de la plaque pour le sélectionner comme référence',
                'Click directly on a module on the plate to select it as reference'
              )}
              onClick={() => onTogglePickModuleTarget?.()}
            >
              <Crosshair size={12} />
              {pickingModuleTarget ? tr('Cliquez...', 'Click...') : tr('Cibler', 'Pick')}
            </button>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 4, marginBottom: 6 }}>
            <button
              className="btn btn-sm"
              onClick={() =>
                store.alignGraphicsToModule(targetGraphicIds, effectiveRefModuleId, 'centerX', moduleAlignGap)
              }
            >
              {tr('Centrer X', 'Center X')}
            </button>
            <button
              className="btn btn-sm"
              onClick={() =>
                store.alignGraphicsToModule(targetGraphicIds, effectiveRefModuleId, 'centerY', moduleAlignGap)
              }
            >
              {tr('Centrer Y', 'Center Y')}
            </button>
            <button
              className="btn btn-sm"
              onClick={() =>
                store.alignGraphicsToModule(targetGraphicIds, effectiveRefModuleId, 'centerXY', moduleAlignGap)
              }
            >
              {tr('Centre X+Y', 'Center X+Y')}
            </button>
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              fontSize: 10.5,
              color: 'var(--text-muted)',
              marginBottom: 4,
            }}
          >
            <span>{tr('Placer autour de la découpe', 'Place around cutout')}</span>
            <label style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
              {tr('Marge', 'Gap')}
              <input
                type="number"
                step="0.5"
                min="0.5"
                max="12"
                className="input"
                style={{ width: 52, padding: '2px 4px', fontSize: 11 }}
                value={moduleAlignGap}
                onChange={(e) => setModuleAlignGap(Math.max(0, Number(e.target.value)))}
              />
              mm
            </label>
          </div>

          <div className="field-grid" style={{ gap: 4, marginBottom: 6 }}>
            <button
              className="btn btn-sm"
              onClick={() =>
                store.alignGraphicsToModule(targetGraphicIds, effectiveRefModuleId, 'above', moduleAlignGap)
              }
            >
              {tr('Au-dessus', 'Above')}
            </button>
            <button
              className="btn btn-sm"
              onClick={() =>
                store.alignGraphicsToModule(targetGraphicIds, effectiveRefModuleId, 'below', moduleAlignGap)
              }
            >
              {tr('En dessous', 'Below')}
            </button>
            <button
              className="btn btn-sm"
              onClick={() =>
                store.alignGraphicsToModule(targetGraphicIds, effectiveRefModuleId, 'toLeft', moduleAlignGap)
              }
            >
              {tr('À gauche', 'Left of')}
            </button>
            <button
              className="btn btn-sm"
              onClick={() =>
                store.alignGraphicsToModule(targetGraphicIds, effectiveRefModuleId, 'toRight', moduleAlignGap)
              }
            >
              {tr('À droite', 'Right of')}
            </button>
          </div>

          <div style={{ fontSize: 10.5, color: 'var(--text-muted)', marginBottom: 4 }}>
            {tr('Bords de l’emplacement du module', 'Module slot edges')}
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 4 }}>
            <button
              className="btn btn-icon btn-sm"
              style={{ width: '100%' }}
              title={tr("Bord gauche de l'emplacement du module", 'Left edge of module slot')}
              onClick={() =>
                store.alignGraphicsToModule(targetGraphicIds, effectiveRefModuleId, 'left', moduleAlignGap)
              }
            >
              <AlignStartVertical size={13} />
            </button>
            <button
              className="btn btn-icon btn-sm"
              style={{ width: '100%' }}
              title={tr("Bord droit de l'emplacement du module", 'Right edge of module slot')}
              onClick={() =>
                store.alignGraphicsToModule(targetGraphicIds, effectiveRefModuleId, 'right', moduleAlignGap)
              }
            >
              <AlignEndVertical size={13} />
            </button>
            <button
              className="btn btn-icon btn-sm"
              style={{ width: '100%' }}
              title={tr("Bord haut de l'emplacement du module", 'Top edge of module slot')}
              onClick={() =>
                store.alignGraphicsToModule(targetGraphicIds, effectiveRefModuleId, 'top', moduleAlignGap)
              }
            >
              <AlignStartHorizontal size={13} />
            </button>
            <button
              className="btn btn-icon btn-sm"
              style={{ width: '100%' }}
              title={tr("Bord bas de l'emplacement du module", 'Bottom edge of module slot')}
              onClick={() =>
                store.alignGraphicsToModule(targetGraphicIds, effectiveRefModuleId, 'bottom', moduleAlignGap)
              }
            >
              <AlignEndHorizontal size={13} />
            </button>
          </div>
        </>
      )}
    </div>
  );

  const errorDiags = magnetDiagnostics.filter((d) => d.severity === 'error');
  const warnDiags = magnetDiagnostics.filter((d) => d.severity === 'warning');

  return (
    <aside className="sidebar-right">
      {/* Inspecteur contextuel */}
      {selectedModule && (
        <div className="panel-section">
          <h3 className="panel-title">
            {tr('Module Sélectionné', 'Selected Module')}
            <div style={{ display: 'flex', gap: 4 }}>
              <button
                className="btn btn-icon btn-sm"
                onClick={store.duplicateSelected}
                title={tr('Dupliquer', 'Duplicate')}
              >
                <Copy size={12} />
              </button>
              <button
                className="btn btn-danger btn-icon btn-sm"
                onClick={() => store.removeModule(selectedModule.id)}
                title={tr('Supprimer', 'Delete')}
              >
                <Trash2 size={12} />
              </button>
            </div>
          </h3>

          <div className="field">
            <label>{tr('Type de module', 'Module Type')}</label>
            <select
              className="select"
              value={selectedModule.moduleId}
              onChange={(e) =>
                store.updateModule(selectedModule.id, { moduleId: e.target.value })
              }
            >
              {MODULE_CATALOG.map((m) => (
                <option key={m.id} value={m.id}>
                  {getModuleText(m.id, m, locale).name}
                </option>
              ))}
            </select>
          </div>

          <label className="checkbox-row">
            <input
              type="checkbox"
              checked={selectedModule.gridLocked}
              onChange={(e) =>
                store.updateModule(selectedModule.id, { gridLocked: e.target.checked })
              }
            />
            {tr('Verrouillé sur la grille Switchology', 'Locked to Switchology grid')}
          </label>

          {selectedModule.gridLocked ? (() => {
            const { colSpan, rowSpan } = getModuleSpan(selectedModule.moduleId, selectedModule.rotation);
            const maxCol = Math.max(1, project.plate.cols - colSpan + 1);
            const maxRow = Math.max(1, project.plate.rows - rowSpan + 1);
            return (
              <div style={{ marginTop: 6 }}>
                {(colSpan > 1 || rowSpan > 1) && (
                  <div style={{ fontSize: 11, color: '#fbbf24', marginBottom: 6 }}>
                    {tr('Emprise :', 'Footprint:')} <strong>{colSpan}×{rowSpan}</strong> ({colSpan * rowSpan}{' '}
                    {tr('emplacements', 'slots')})
                  </div>
                )}
                <div className="field-grid">
                  <div className="field">
                    <label>{tr('Colonne', 'Column')} (1–{maxCol})</label>
                    <input
                      type="number"
                      min={1}
                      max={maxCol}
                      className="input"
                      value={selectedModule.col + 1}
                      onChange={(e) =>
                        store.updateModule(selectedModule.id, { col: Number(e.target.value) - 1 })
                      }
                    />
                  </div>
                  <div className="field">
                    <label>{tr('Ligne', 'Row')} (1–{maxRow})</label>
                    <input
                      type="number"
                      min={1}
                      max={maxRow}
                      className="input"
                      value={selectedModule.row + 1}
                      onChange={(e) =>
                        store.updateModule(selectedModule.id, { row: Number(e.target.value) - 1 })
                      }
                    />
                  </div>
                </div>
              </div>
            );
          })() : (
            <div className="field-grid" style={{ marginTop: 6 }}>
              <div className="field">
                <label>{tr('Centre X (mm)', 'Center X (mm)')}</label>
                <input
                  type="number"
                  step="0.5"
                  className="input"
                  value={selectedModule.x}
                  onChange={(e) =>
                    store.updateModule(selectedModule.id, { x: Number(e.target.value) })
                  }
                />
              </div>
              <div className="field">
                <label>{tr('Centre Y (mm)', 'Center Y (mm)')}</label>
                <input
                  type="number"
                  step="0.5"
                  className="input"
                  value={selectedModule.y}
                  onChange={(e) =>
                    store.updateModule(selectedModule.id, { y: Number(e.target.value) })
                  }
                />
              </div>
            </div>
          )}

          <div className="field" style={{ marginTop: 8 }}>
            <label>{tr('Orientation', 'Rotation')}</label>
            <div style={{ display: 'flex', gap: 4 }}>
              {([0, 90, 180, 270] as const).map((deg) => (
                <button
                  key={deg}
                  className={`btn btn-sm ${selectedModule.rotation === deg ? 'btn-primary' : ''}`}
                  style={{ flex: 1 }}
                  onClick={() => store.updateModule(selectedModule.id, { rotation: deg })}
                >
                  {deg}°
                </button>
              ))}
            </div>
          </div>

          {selectedModule.moduleId === 'custom-cutout' && (
            <div style={{ marginTop: 10, paddingTop: 10, borderTop: '1px solid var(--border)' }}>
              <div className="field">
                <label>{tr('Forme de découpe', 'Cutout Shape')}</label>
                <select
                  className="select"
                  value={selectedModule.customShape ?? 'circle'}
                  onChange={(e) =>
                    store.updateModule(selectedModule.id, {
                      customShape: e.target.value as 'circle' | 'rect' | 'slot',
                    })
                  }
                >
                  <option value="circle">{tr('Cercle', 'Circle')}</option>
                  <option value="rect">{tr('Rectangle arrondi', 'Rounded rectangle')}</option>
                  <option value="slot">{tr('Fente oblongue', 'Oblong slot')}</option>
                </select>
              </div>
              <div className="field-grid">
                <div className="field">
                  <label>
                    {(selectedModule.customShape ?? 'circle') === 'circle'
                      ? tr('Diamètre (mm)', 'Diameter (mm)')
                      : tr('Largeur (mm)', 'Width (mm)')}
                  </label>
                  <input
                    type="number"
                    step="0.5"
                    min="2"
                    className="input"
                    value={selectedModule.customWidth ?? 12}
                    onChange={(e) =>
                      store.updateModule(selectedModule.id, {
                        customWidth: Math.max(1, Number(e.target.value)),
                      })
                    }
                  />
                </div>
                {(selectedModule.customShape ?? 'circle') !== 'circle' && (
                  <div className="field">
                    <label>{tr('Hauteur (mm)', 'Height (mm)')}</label>
                    <input
                      type="number"
                      step="0.5"
                      min="2"
                      className="input"
                      value={selectedModule.customHeight ?? 12}
                      onChange={(e) =>
                        store.updateModule(selectedModule.id, {
                          customHeight: Math.max(1, Number(e.target.value)),
                        })
                      }
                    />
                  </div>
                )}
              </div>
            </div>
          )}

          <div style={{ marginTop: 10, paddingTop: 10, borderTop: '1px solid var(--border)' }}>
            <div style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 6 }}>
              {tr('Ancrage rapide d’étiquette autour du module :', 'Quick label placement around module:')}
            </div>
            <div className="field-grid">
              <button
                className="btn btn-sm"
                onClick={() => store.addQuickLabelForModule(selectedModule, 'top', 'ON')}
              >
                {tr('+ Label Haut', '+ Top Label')}
              </button>
              <button
                className="btn btn-sm"
                onClick={() => store.addQuickLabelForModule(selectedModule, 'bottom', 'OFF')}
              >
                {tr('+ Label Bas', '+ Bottom Label')}
              </button>
              <button
                className="btn btn-sm"
                onClick={() => store.addQuickLabelForModule(selectedModule, 'left', 'L')}
              >
                {tr('+ Label Gauche', '+ Left Label')}
              </button>
              <button
                className="btn btn-sm"
                onClick={() => store.addQuickLabelForModule(selectedModule, 'right', 'R')}
              >
                {tr('+ Label Droite', '+ Right Label')}
              </button>
            </div>
            {getModuleDef(selectedModule.moduleId).category === 'rotary' && (
              <button
                className="btn btn-sm btn-full"
                style={{ marginTop: 6 }}
                onClick={() =>
                  store.addGraphic({
                    type: 'radial',
                    x: selectedModule.x,
                    y: selectedModule.y,
                    radius: 11.2,
                    tickLength: 2.2,
                    strokeWidth: 0.6,
                    startAngle: -135,
                    endAngle: 135,
                    steps: 7,
                    showArc: true,
                    rotation: 0,
                    filamentId: project.filaments[1]?.id ?? project.filaments[0].id,
                  } as Omit<GraphicElement, 'id'>)
                }
              >
                <RotateCw size={12} /> {tr('+ Graduations radiales centrées', '+ Centered radial ticks')}
              </button>
            )}
          </div>
        </div>
      )}

      {isMultiGraphics && (
        <div className="panel-section">
          <h3 className="panel-title">
            <span>
              {tr('Alignement', 'Alignment')} ({selectedGraphicIds.length}{' '}
              {tr('éléments', 'items')})
            </span>
            <div style={{ display: 'flex', gap: 4 }}>
              <button
                className="btn btn-icon btn-sm"
                onClick={store.duplicateSelected}
                title={tr('Dupliquer le groupe (Ctrl+D)', 'Duplicate group (Ctrl+D)')}
              >
                <Copy size={12} />
              </button>
              <button
                className="btn btn-danger btn-icon btn-sm"
                onClick={store.deleteSelected}
                title={tr('Supprimer le groupe (Suppr)', 'Delete group (Del)')}
              >
                <Trash2 size={12} />
              </button>
            </div>
          </h3>

          <div className="field">
            <label>{tr('Aligner entre eux', 'Align to each other')}</label>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, 1fr)', gap: 4 }}>
              <button
                className="btn btn-icon btn-sm"
                style={{ width: '100%' }}
                title={tr('Aligner à gauche', 'Align left')}
                onClick={() => store.alignGraphics(selectedGraphicIds, 'left', 'selection')}
              >
                <AlignStartVertical size={14} />
              </button>
              <button
                className="btn btn-icon btn-sm"
                style={{ width: '100%' }}
                title={tr('Centrer horizontalement', 'Center horizontally')}
                onClick={() => store.alignGraphics(selectedGraphicIds, 'centerX', 'selection')}
              >
                <AlignCenterVertical size={14} />
              </button>
              <button
                className="btn btn-icon btn-sm"
                style={{ width: '100%' }}
                title={tr('Aligner à droite', 'Align right')}
                onClick={() => store.alignGraphics(selectedGraphicIds, 'right', 'selection')}
              >
                <AlignEndVertical size={14} />
              </button>
              <button
                className="btn btn-icon btn-sm"
                style={{ width: '100%' }}
                title={tr('Aligner en haut', 'Align top')}
                onClick={() => store.alignGraphics(selectedGraphicIds, 'top', 'selection')}
              >
                <AlignStartHorizontal size={14} />
              </button>
              <button
                className="btn btn-icon btn-sm"
                style={{ width: '100%' }}
                title={tr('Centrer verticalement', 'Center vertically')}
                onClick={() => store.alignGraphics(selectedGraphicIds, 'centerY', 'selection')}
              >
                <AlignCenterHorizontal size={14} />
              </button>
              <button
                className="btn btn-icon btn-sm"
                style={{ width: '100%' }}
                title={tr('Aligner en bas', 'Align bottom')}
                onClick={() => store.alignGraphics(selectedGraphicIds, 'bottom', 'selection')}
              >
                <AlignEndHorizontal size={14} />
              </button>
            </div>
          </div>

          <div className="field" style={{ marginTop: 8 }}>
            <label>
              {tr('Distribuer uniformément', 'Distribute evenly')}
              {selectedGraphicIds.length < 3 && (
                <span className="badge">{tr('3+ requis', '3+ required')}</span>
              )}
            </label>
            <div className="field-grid">
              <button
                className="btn btn-sm"
                disabled={selectedGraphicIds.length < 3}
                onClick={() => store.distributeGraphics(selectedGraphicIds, 'horizontal')}
              >
                <AlignHorizontalSpaceAround size={13} /> Horizontal
              </button>
              <button
                className="btn btn-sm"
                disabled={selectedGraphicIds.length < 3}
                onClick={() => store.distributeGraphics(selectedGraphicIds, 'vertical')}
              >
                <AlignVerticalSpaceAround size={13} /> Vertical
              </button>
            </div>
          </div>

          <div style={{ marginTop: 10 }}>
            {renderAlignToModulePanel(selectedGraphicIds)}
          </div>

          <div className="field" style={{ marginTop: 8 }}>
            <label>{tr('Couleur / Filament du groupe', 'Group Color / Filament')}</label>
            <select
              className="select"
              defaultValue=""
              onChange={(e) => {
                if (e.target.value) {
                  store.updateGraphicsBatch(selectedGraphicIds, { filamentId: e.target.value });
                }
              }}
            >
              <option value="" disabled>
                {tr('Appliquer un filament à tous...', 'Apply filament to all...')}
              </option>
              {project.filaments.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </select>
          </div>

          <p style={{ margin: '8px 0 0', fontSize: 11, color: 'var(--text-muted)', lineHeight: 1.4 }}>
            {tr(
              'Astuce : utilisez les flèches du clavier pour déplacer finement (±0.5 mm, Alt = ±0.1 mm, Shift = ±2 mm).',
              'Tip: use arrow keys for fine nudging (±0.5 mm, Alt = ±0.1 mm, Shift = ±2 mm).'
            )}
          </p>
        </div>
      )}

      {selectedGraphic && (
        <div className="panel-section">
          <h3 className="panel-title">
            {tr('Propriétés Graphiques', 'Graphic Properties')}
            <div style={{ display: 'flex', gap: 4 }}>
              <button
                className="btn btn-icon btn-sm"
                onClick={store.duplicateSelected}
                title={tr('Dupliquer (Ctrl+D)', 'Duplicate (Ctrl+D)')}
              >
                <Copy size={12} />
              </button>
              <button
                className="btn btn-danger btn-icon btn-sm"
                onClick={() => store.removeGraphic(selectedGraphic.id)}
                title={tr('Supprimer (Suppr)', 'Delete (Del)')}
              >
                <Trash2 size={12} />
              </button>
            </div>
          </h3>

          {/* Alignement rapide par rapport à un module sélectionné */}
          {renderAlignToModulePanel([selectedGraphic.id])}

          {/* Couleur / Filament */}
          <div className="field">
            <label>{tr('Couleur / Filament 3MF', '3MF Color / Filament')}</label>
            <select
              className="select"
              value={selectedGraphic.filamentId}
              onChange={(e) =>
                store.updateGraphic(selectedGraphic.id, { filamentId: e.target.value })
              }
            >
              {project.filaments.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </select>
          </div>

          <div className="field-grid">
            <div className="field">
              <label>X (mm)</label>
              <input
                type="number"
                step="0.5"
                className="input"
                value={selectedGraphic.x}
                onChange={(e) =>
                  store.updateGraphic(selectedGraphic.id, { x: Number(e.target.value) })
                }
              />
            </div>
            <div className="field">
              <label>Y (mm)</label>
              <input
                type="number"
                step="0.5"
                className="input"
                value={selectedGraphic.y}
                onChange={(e) =>
                  store.updateGraphic(selectedGraphic.id, { y: Number(e.target.value) })
                }
              />
            </div>
          </div>

          <div className="field">
            <label>
              Rotation ({selectedGraphic.rotation}°)
            </label>
            <input
              type="range"
              min="-180"
              max="180"
              step="5"
              value={selectedGraphic.rotation}
              onChange={(e) =>
                store.updateGraphic(selectedGraphic.id, { rotation: Number(e.target.value) })
              }
            />
          </div>

          {selectedGraphic.type === 'text' && (
            <>
              <div className="field">
                <label>{tr('Texte', 'Text')}</label>
                <input
                  className="input"
                  value={selectedGraphic.text}
                  onChange={(e) =>
                    store.updateGraphic(selectedGraphic.id, { text: e.target.value })
                  }
                />
              </div>
              <div className="field">
                <label>{tr('Police vectorielle', 'Vector Font')}</label>
                <select
                  className="select"
                  value={selectedGraphic.fontId}
                  onChange={(e) =>
                    store.updateGraphic(selectedGraphic.id, { fontId: e.target.value as FontId })
                  }
                >
                  {FONT_LIST.map((f) => (
                    <option key={f.id} value={f.id}>
                      {getFontLabel(f.id, f.name, locale)}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field-grid">
                <div className="field">
                  <label>{tr('Hauteur (mm)', 'Height (mm)')}</label>
                  <input
                    type="number"
                    step="0.2"
                    min="1.5"
                    max="25"
                    className="input"
                    value={selectedGraphic.fontSize}
                    onChange={(e) =>
                      store.updateGraphic(selectedGraphic.id, {
                        fontSize: Math.max(1.2, Number(e.target.value)),
                      })
                    }
                  />
                </div>
                <div className="field">
                  <label>{tr('Espacement', 'Spacing')}</label>
                  <input
                    type="number"
                    step="0.1"
                    min="-0.5"
                    max="5"
                    className="input"
                    value={selectedGraphic.letterSpacing}
                    onChange={(e) =>
                      store.updateGraphic(selectedGraphic.id, {
                        letterSpacing: Number(e.target.value),
                      })
                    }
                  />
                </div>
              </div>
              <div className="field">
                <label>{tr('Alignement', 'Alignment')}</label>
                <div style={{ display: 'flex', gap: 4 }}>
                  {(['left', 'center', 'right'] as const).map((al) => (
                    <button
                      key={al}
                      className={`btn btn-sm ${selectedGraphic.align === al ? 'btn-primary' : ''}`}
                      style={{ flex: 1 }}
                      onClick={() => store.updateGraphic(selectedGraphic.id, { align: al })}
                    >
                      {al === 'left'
                        ? tr('Gauche', 'Left')
                        : al === 'center'
                          ? tr('Centre', 'Center')
                          : tr('Droite', 'Right')}
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}

          {selectedGraphic.type === 'box' && (
            <>
              <div className="field">
                <label>{tr('Titre intégré (optionnel)', 'Embedded Title (optional)')}</label>
                <input
                  className="input"
                  value={selectedGraphic.title ?? ''}
                  placeholder={tr('ex: MASTER ARM', 'e.g. MASTER ARM')}
                  onChange={(e) =>
                    store.updateGraphic(selectedGraphic.id, { title: e.target.value })
                  }
                />
              </div>
              <div className="field-grid">
                <div className="field">
                  <label>{tr('Largeur (mm)', 'Width (mm)')}</label>
                  <input
                    type="number"
                    step="0.5"
                    min="5"
                    className="input"
                    value={selectedGraphic.width}
                    onChange={(e) =>
                      store.updateGraphic(selectedGraphic.id, {
                        width: Math.max(5, Number(e.target.value)),
                      })
                    }
                  />
                </div>
                <div className="field">
                  <label>{tr('Hauteur (mm)', 'Height (mm)')}</label>
                  <input
                    type="number"
                    step="0.5"
                    min="5"
                    className="input"
                    value={selectedGraphic.height}
                    onChange={(e) =>
                      store.updateGraphic(selectedGraphic.id, {
                        height: Math.max(5, Number(e.target.value)),
                      })
                    }
                  />
                </div>
                <div className="field">
                  <label>{tr('Épaisseur trait', 'Stroke Width')}</label>
                  <input
                    type="number"
                    step="0.1"
                    min="0.4"
                    max="4"
                    className="input"
                    value={selectedGraphic.strokeWidth}
                    onChange={(e) =>
                      store.updateGraphic(selectedGraphic.id, {
                        strokeWidth: Math.max(0.3, Number(e.target.value)),
                      })
                    }
                  />
                </div>
                <div className="field">
                  <label>{tr('Rayon coins', 'Corner Radius')}</label>
                  <input
                    type="number"
                    step="0.5"
                    min="0"
                    max="15"
                    className="input"
                    value={selectedGraphic.cornerRadius}
                    onChange={(e) =>
                      store.updateGraphic(selectedGraphic.id, {
                        cornerRadius: Math.max(0, Number(e.target.value)),
                      })
                    }
                  />
                </div>
              </div>
              <label className="checkbox-row">
                <input
                  type="checkbox"
                  checked={Boolean(selectedGraphic.filled)}
                  onChange={(e) =>
                    store.updateGraphic(selectedGraphic.id, { filled: e.target.checked })
                  }
                />
                {tr('Zone pleine (bandeau de couleur)', 'Filled area (solid color band)')}
              </label>
            </>
          )}

          {(selectedGraphic.type === 'line' || selectedGraphic.type === 'arrow') && (
            <>
              <div className="field-grid">
                <div className="field">
                  <label>Delta X (mm)</label>
                  <input
                    type="number"
                    step="0.5"
                    className="input"
                    value={selectedGraphic.x2}
                    onChange={(e) =>
                      store.updateGraphic(selectedGraphic.id, { x2: Number(e.target.value) })
                    }
                  />
                </div>
                <div className="field">
                  <label>Delta Y (mm)</label>
                  <input
                    type="number"
                    step="0.5"
                    className="input"
                    value={selectedGraphic.y2}
                    onChange={(e) =>
                      store.updateGraphic(selectedGraphic.id, { y2: Number(e.target.value) })
                    }
                  />
                </div>
                <div className="field">
                  <label>{tr('Épaisseur (mm)', 'Thickness (mm)')}</label>
                  <input
                    type="number"
                    step="0.1"
                    min="0.4"
                    max="5"
                    className="input"
                    value={selectedGraphic.strokeWidth}
                    onChange={(e) =>
                      store.updateGraphic(selectedGraphic.id, {
                        strokeWidth: Math.max(0.3, Number(e.target.value)),
                      })
                    }
                  />
                </div>
                {selectedGraphic.type === 'arrow' && (
                  <div className="field">
                    <label>{tr('Taille pointe', 'Head Size')}</label>
                    <input
                      type="number"
                      step="0.2"
                      min="1"
                      max="8"
                      className="input"
                      value={selectedGraphic.headSize}
                      onChange={(e) =>
                        store.updateGraphic(selectedGraphic.id, {
                          headSize: Math.max(1, Number(e.target.value)),
                        })
                      }
                    />
                  </div>
                )}
              </div>
              {selectedGraphic.type === 'line' && (
                <label className="checkbox-row">
                  <input
                    type="checkbox"
                    checked={Boolean(selectedGraphic.dashed)}
                    onChange={(e) =>
                      store.updateGraphic(selectedGraphic.id, { dashed: e.target.checked })
                    }
                  />
                  {tr('Trait pointillé', 'Dashed line')}
                </label>
              )}
              {selectedGraphic.type === 'arrow' && (
                <label className="checkbox-row">
                  <input
                    type="checkbox"
                    checked={Boolean(selectedGraphic.doubleHeaded)}
                    onChange={(e) =>
                      store.updateGraphic(selectedGraphic.id, { doubleHeaded: e.target.checked })
                    }
                  />
                  {tr('Double flèche', 'Double-headed arrow')}
                </label>
              )}
            </>
          )}

          {selectedGraphic.type === 'radial' && (
            <>
              <div className="field-grid">
                <div className="field">
                  <label>{tr('Rayon (mm)', 'Radius (mm)')}</label>
                  <input
                    type="number"
                    step="0.5"
                    min="3"
                    className="input"
                    value={selectedGraphic.radius}
                    onChange={(e) =>
                      store.updateGraphic(selectedGraphic.id, { radius: Number(e.target.value) })
                    }
                  />
                </div>
                <div className="field">
                  <label>{tr('Long. traits', 'Tick Length')}</label>
                  <input
                    type="number"
                    step="0.2"
                    min="0.8"
                    className="input"
                    value={selectedGraphic.tickLength}
                    onChange={(e) =>
                      store.updateGraphic(selectedGraphic.id, {
                        tickLength: Number(e.target.value),
                      })
                    }
                  />
                </div>
                <div className="field">
                  <label>{tr('Angle début (°)', 'Start Angle (°)')}</label>
                  <input
                    type="number"
                    step="5"
                    className="input"
                    value={selectedGraphic.startAngle}
                    onChange={(e) =>
                      store.updateGraphic(selectedGraphic.id, {
                        startAngle: Number(e.target.value),
                      })
                    }
                  />
                </div>
                <div className="field">
                  <label>{tr('Angle fin (°)', 'End Angle (°)')}</label>
                  <input
                    type="number"
                    step="5"
                    className="input"
                    value={selectedGraphic.endAngle}
                    onChange={(e) =>
                      store.updateGraphic(selectedGraphic.id, {
                        endAngle: Number(e.target.value),
                      })
                    }
                  />
                </div>
                <div className="field">
                  <label>{tr('Nb repères', 'Tick Count')}</label>
                  <input
                    type="number"
                    min="2"
                    max="24"
                    className="input"
                    value={selectedGraphic.steps}
                    onChange={(e) =>
                      store.updateGraphic(selectedGraphic.id, {
                        steps: Math.max(2, Number(e.target.value)),
                      })
                    }
                  />
                </div>
                <div className="field">
                  <label>{tr('Épaisseur', 'Thickness')}</label>
                  <input
                    type="number"
                    step="0.1"
                    min="0.4"
                    className="input"
                    value={selectedGraphic.strokeWidth}
                    onChange={(e) =>
                      store.updateGraphic(selectedGraphic.id, {
                        strokeWidth: Number(e.target.value),
                      })
                    }
                  />
                </div>
              </div>
              <label className="checkbox-row">
                <input
                  type="checkbox"
                  checked={selectedGraphic.showArc}
                  onChange={(e) =>
                    store.updateGraphic(selectedGraphic.id, { showArc: e.target.checked })
                  }
                />
                {tr('Afficher l’arc reliant les repères', 'Show connecting arc')}
              </label>
            </>
          )}

          {selectedGraphic.type === 'icon' && (
            <>
              <div className="field">
                <label>{tr('Symbole', 'Symbol')}</label>
                <select
                  className="select"
                  value={selectedGraphic.iconId}
                  onChange={(e) =>
                    store.updateGraphic(selectedGraphic.id, { iconId: e.target.value })
                  }
                >
                  {COCKPIT_ICONS.map((ico) => (
                    <option key={ico.id} value={ico.id}>
                      {getIconLabel(ico.id, ico.name, locale)}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label>{tr('Taille (mm)', 'Size (mm)')}</label>
                <input
                  type="number"
                  step="0.5"
                  min="3"
                  max="30"
                  className="input"
                  value={selectedGraphic.size}
                  onChange={(e) =>
                    store.updateGraphic(selectedGraphic.id, {
                      size: Math.max(2, Number(e.target.value)),
                    })
                  }
                />
              </div>
            </>
          )}
        </div>
      )}

      {selectedMagnet && (
        <div className="panel-section">
          <h3 className="panel-title">
            {selectedMagnet.throughHoles
              ? tr('Trou Collerette Sélectionné', 'Selected Collar Hole')
              : tr('Poche d’Aimant Sélectionnée', 'Selected Magnet Pocket')}
            <button
              className="btn btn-danger btn-icon btn-sm"
              onClick={() => store.removeMagnet(selectedMagnet.id)}
              title={tr('Supprimer', 'Delete')}
            >
              <Trash2 size={12} />
            </button>
          </h3>

          <div className="field-grid">
            <div className="field">
              <label>{tr('Centre X (mm)', 'Center X (mm)')}</label>
              <input
                type="number"
                step="0.5"
                className="input"
                value={selectedMagnet.x}
                onChange={(e) =>
                  store.updateMagnet(selectedMagnet.id, { x: Number(e.target.value) })
                }
              />
            </div>
            <div className="field">
              <label>{tr('Centre Y (mm)', 'Center Y (mm)')}</label>
              <input
                type="number"
                step="0.5"
                className="input"
                value={selectedMagnet.y}
                onChange={(e) =>
                  store.updateMagnet(selectedMagnet.id, { y: Number(e.target.value) })
                }
              />
            </div>
            {!selectedMagnet.throughHoles && (
              <>
                <div className="field">
                  <label>{tr('Diamètre (mm)', 'Diameter (mm)')}</label>
                  <input
                    type="number"
                    step="0.5"
                    min="2"
                    className="input"
                    value={selectedMagnet.diameter}
                    onChange={(e) =>
                      store.updateMagnet(selectedMagnet.id, { diameter: Number(e.target.value) })
                    }
                  />
                </div>
                <div className="field">
                  <label>{tr('Épaisseur (mm)', 'Thickness (mm)')}</label>
                  <input
                    type="number"
                    step="0.1"
                    min="0.2"
                    className="input"
                    value={selectedMagnet.depth}
                    onChange={(e) =>
                      store.updateMagnet(selectedMagnet.id, { depth: Number(e.target.value) })
                    }
                  />
                </div>
              </>
            )}
          </div>

          <label className="checkbox-row" style={{ marginTop: 8 }}>
            <input
              type="checkbox"
              checked={!!selectedMagnet.throughHoles}
              onChange={(e) =>
                store.updateMagnet(selectedMagnet.id, {
                  throughHoles: e.target.checked,
                  counterboreDiameter: selectedMagnet.counterboreDiameter ?? 9.5,
                })
              }
            />
            <span>{tr('Trou traversant (sans aimant)', 'Through-hole (no magnet)')}</span>
          </label>

          {selectedMagnet.throughHoles ? (
            <div className="field" style={{ marginTop: 6 }}>
              <label>{tr('Ø Trou collerette (mm)', 'Collar Hole Ø (mm)')}</label>
              <input
                type="number"
                step="0.1"
                min="4"
                max="14"
                className="input"
                value={selectedMagnet.counterboreDiameter ?? 9.5}
                onChange={(e) =>
                  store.updateMagnet(selectedMagnet.id, {
                    counterboreDiameter: Number(e.target.value),
                  })
                }
              />
            </div>
          ) : (
            <>
              <label className="checkbox-row" style={{ marginTop: 8 }}>
                <input
                  type="checkbox"
                  checked={!!selectedMagnet.counterboreEnabled}
                  onChange={(e) =>
                    store.updateMagnet(selectedMagnet.id, {
                      counterboreEnabled: e.target.checked,
                      counterboreDiameter: selectedMagnet.counterboreDiameter ?? 9.5,
                      counterboreDepth: selectedMagnet.counterboreDepth ?? 1.4,
                      magnetSeatDepth: selectedMagnet.magnetSeatDepth ?? selectedMagnet.depth,
                      magnetRecessDepth: selectedMagnet.magnetRecessDepth ?? 0.3,
                      magnetCupWall: selectedMagnet.magnetCupWall ?? 1.4,
                    })
                  }
                />
                <span>{tr('Lamage + coupelle aimant', 'Counterbore + magnet cup')}</span>
              </label>

              {selectedMagnet.counterboreEnabled && (
                <div className="field-grid" style={{ marginTop: 6 }}>
                  <div className="field">
                    <label>{tr('Ø Lamage (mm)', 'Counterbore Ø (mm)')}</label>
                    <input
                      type="number"
                      step="0.1"
                      min="4"
                      max="14"
                      className="input"
                      value={selectedMagnet.counterboreDiameter ?? 9.5}
                      onChange={(e) =>
                        store.updateMagnet(selectedMagnet.id, {
                          counterboreDiameter: Number(e.target.value),
                        })
                      }
                    />
                  </div>
                  <div className="field">
                    <label>{tr('Prof. Lamage (mm)', 'Counterbore Depth (mm)')}</label>
                    <input
                      type="number"
                      step="0.05"
                      min="0.2"
                      max="3"
                      className="input"
                      value={selectedMagnet.counterboreDepth ?? 1.4}
                      onChange={(e) =>
                        store.updateMagnet(selectedMagnet.id, {
                          counterboreDepth: Number(e.target.value),
                        })
                      }
                    />
                  </div>
                  <div className="field">
                    <label>{tr('Appui aimant (mm)', 'Magnet Seat (mm)')}</label>
                    <input
                      type="number"
                      step="0.05"
                      min="0.2"
                      max="3"
                      className="input"
                      value={selectedMagnet.magnetSeatDepth ?? selectedMagnet.depth}
                      onChange={(e) =>
                        store.updateMagnet(selectedMagnet.id, {
                          magnetSeatDepth: Number(e.target.value),
                        })
                      }
                    />
                  </div>
                  <div className="field">
                    <label>{tr('Rebord centrage (mm)', 'Centering Lip (mm)')}</label>
                    <input
                      type="number"
                      step="0.05"
                      min="0"
                      max="1.2"
                      className="input"
                      value={selectedMagnet.magnetRecessDepth ?? 0.3}
                      onChange={(e) =>
                        store.updateMagnet(selectedMagnet.id, {
                          magnetRecessDepth: Number(e.target.value),
                        })
                      }
                    />
                  </div>
                  <div className="field" style={{ gridColumn: '1 / -1' }}>
                    <label>{tr('Paroi coupelle (mm)', 'Cup Wall (mm)')}</label>
                    <input
                      type="number"
                      step="0.1"
                      min="0.4"
                      max="3.0"
                      className="input"
                      value={selectedMagnet.magnetCupWall ?? 1.4}
                      onChange={(e) =>
                        store.updateMagnet(selectedMagnet.id, {
                          magnetCupWall: Number(e.target.value),
                        })
                      }
                    />
                  </div>
                </div>
              )}
            </>
          )}

          {(() => {
            const diag = magnetDiagnostics.find((d) => d.magnetId === selectedMagnet.id);
            if (!diag) return null;
            if (diag.severity === 'ok') {
              return (
                <div className="alert alert-success" style={{ marginTop: 8, marginBottom: 0 }}>
                  <CheckCircle2 size={15} />
                  <span>
                    {selectedMagnet.throughHoles
                      ? tr(
                          `Trou traversant Ø ${(selectedMagnet.counterboreDiameter ?? 9.5).toFixed(1)} mm OK, aucune collision.`,
                          `Through-hole Ø ${(selectedMagnet.counterboreDiameter ?? 9.5).toFixed(1)} mm OK, no collision.`
                        )
                      : tr(
                          `Paroi restante OK (${diag.remainingWall} mm), aucune collision.`,
                          `Remaining wall OK (${diag.remainingWall} mm), no collision.`
                        )}
                  </span>
                </div>
              );
            }
            return (
              <div
                className={`alert ${diag.severity === 'error' ? 'alert-error' : 'alert-warning'}`}
                style={{ marginTop: 8, marginBottom: 0 }}
              >
                <AlertTriangle size={15} />
                <div>
                  {diag.messages.map((m, i) => (
                    <div key={i}>{translateMagnetDiagnosticMessage(m, locale)}</div>
                  ))}
                </div>
              </div>
            );
          })()}
        </div>
      )}

      {!selectedModule && !selectedGraphic && !isMultiGraphics && !selectedMagnet && (
        <div className="panel-section">
          <h3 className="panel-title">{tr('Inspecteur', 'Inspector')}</h3>
          <p style={{ margin: 0, fontSize: 12, color: 'var(--text-muted)', lineHeight: 1.45 }}>
            {tr(
              'Cliquez sur un module, un texte, un cadre ou un aimant dans la vue 2D pour modifier ses propriétés précises au dixième de millimètre.',
              'Click a module, text, box or magnet in the 2D view to edit its exact properties down to 0.1 mm.'
            )}
          </p>
        </div>
      )}

      {/* Palette de filaments (pour 3MF multi-couleurs) */}
      <div className="panel-section">
        <h3 className="panel-title">
          {tr('Filaments (3MF Multi-Couleurs)', 'Filaments (Multi-Color 3MF)')}
          <button
            className="btn btn-sm"
            onClick={() => store.addFilament(`Filament ${project.filaments.length + 1}`, '#22c55e')}
          >
            <Plus size={12} /> {tr('Ajouter', 'Add')}
          </button>
        </h3>

        {project.filaments.map((f) => {
          const isBase = f.id === project.plate.baseFilamentId;
          return (
            <div key={f.id} className="filament-row">
              <input
                type="color"
                className="color-swatch"
                value={f.color}
                onChange={(e) => store.updateFilament(f.id, { color: e.target.value })}
                title={tr('Changer la couleur du filament', 'Change filament color')}
              />
              <input
                className="input"
                style={{ padding: '4px 6px', fontSize: 12 }}
                value={f.name}
                onChange={(e) => store.updateFilament(f.id, { name: e.target.value })}
              />
              {isBase ? (
                <span className="badge" title={tr('Filament de la plaque principale', 'Main plate filament')}>
                  {tr('Plaque', 'Base')}
                </span>
              ) : (
                <button
                  className="btn btn-icon btn-sm"
                  onClick={() => store.removeFilament(f.id)}
                  title={tr('Supprimer ce filament', 'Remove filament')}
                >
                  <Trash2 size={11} />
                </button>
              )}
            </div>
          );
        })}
      </div>

      {/* Diagnostic global d'imprimabilité 3D */}
      <div className="panel-section">
        <h3 className="panel-title">{tr('Contrôle Impression 3D', '3D Printability Check')}</h3>
        {errorDiags.length > 0 ? (
          <div className="alert alert-error">
            <AlertTriangle size={16} />
            <div>
              <strong>
                {tr(
                  `${errorDiags.length} problème(s) détecté(s) sur les aimants :`,
                  `${errorDiags.length} issue(s) detected on magnets:`
                )}
              </strong>
              <br />
              {tr(
                'Vérifiez l’onglet Aimants (les zones rouges signalent une collision ou un percement).',
                'Check the Magnets tab (red areas indicate a collision or breakthrough).'
              )}
            </div>
          </div>
        ) : warnDiags.length > 0 ? (
          <div className="alert alert-warning">
            <AlertTriangle size={16} />
            <div>
              <strong>
                {tr(
                  `${warnDiags.length} avertissement(s) de paroi fine`,
                  `${warnDiags.length} thin-wall warning(s)`
                )}
              </strong>{' '}
              {tr('sur les aimants.', 'on magnets.')}
            </div>
          </div>
        ) : (
          <div className="alert alert-success">
            <CheckCircle2 size={16} />
            <div>
              {tr('Géométrie saine :', 'Healthy geometry:')} {project.modules.length} module(s),{' '}
              {project.magnetDefaults.throughHoles
                ? tr(
                    `${project.magnets.length} trou(s) collerette Ø ${project.magnetDefaults.counterboreDiameter ?? 9.5} mm (sans aimants)`,
                    `${project.magnets.length} collar hole(s) Ø ${project.magnetDefaults.counterboreDiameter ?? 9.5} mm (no magnets)`
                  )
                : tr(
                    `${project.magnets.length} aimant(s) Ø ${project.magnetDefaults.diameter}×${project.magnetDefaults.depth} mm`,
                    `${project.magnets.length} magnet(s) Ø ${project.magnetDefaults.diameter}×${project.magnetDefaults.depth} mm`
                  )}
              .
            </div>
          </div>
        )}

        <div style={{ fontSize: 11.5, color: 'var(--text-muted)', lineHeight: 1.55 }}>
          <div>
            {tr('Format :', 'Size:')}{' '}
            <strong>{project.plate.width} × {project.plate.height} × {project.plate.thickness} mm</strong>
          </div>
          <div>
            {tr('Mode 3D :', '3D Mode:')}{' '}
            <strong>
              {project.plate.markingMode === 'inlay'
                ? tr('Incrustation multi-couleurs', 'Multi-color flush inlay')
                : project.plate.markingMode === 'deboss'
                  ? tr('Gravure en creux', 'Recessed engraving')
                  : tr('Texte en relief', 'Raised relief')}
            </strong>{' '}
            ({project.plate.markingDepth} mm)
          </div>
        </div>
      </div>
    </aside>
  );
};
