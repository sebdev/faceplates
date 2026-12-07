import React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  Plus,
  RotateCw,
  Trash2,
} from 'lucide-react';
import { COCKPIT_ICONS } from '../data/icons';
import { getModuleDef, MODULE_CATALOG } from '../data/modules';
import { ProjectStore } from '../store/useProjectStore';
import { FontId, GraphicElement } from '../types/project';
import { FONT_LIST } from '../utils/fontEngine';
import { getModuleSpan, MagnetDiagnostic } from '../utils/geometry2d';

interface RightInspectorProps {
  store: ProjectStore;
  magnetDiagnostics: MagnetDiagnostic[];
}

export const RightInspector: React.FC<RightInspectorProps> = ({
  store,
  magnetDiagnostics,
}) => {
  const { project, selection } = store;

  const selectedModule =
    selection?.kind === 'module'
      ? project.modules.find((m) => m.id === selection.id)
      : null;
  const selectedGraphic =
    selection?.kind === 'graphic'
      ? project.graphics.find((g) => g.id === selection.id)
      : null;
  const selectedMagnet =
    selection?.kind === 'magnet'
      ? project.magnets.find((m) => m.id === selection.id)
      : null;

  const errorDiags = magnetDiagnostics.filter((d) => d.severity === 'error');
  const warnDiags = magnetDiagnostics.filter((d) => d.severity === 'warning');

  return (
    <aside className="sidebar-right">
      {/* Inspecteur contextuel */}
      {selectedModule && (
        <div className="panel-section">
          <h3 className="panel-title">
            Module Sélectionné
            <div style={{ display: 'flex', gap: 4 }}>
              <button
                className="btn btn-icon btn-sm"
                onClick={store.duplicateSelected}
                title="Dupliquer"
              >
                <Copy size={12} />
              </button>
              <button
                className="btn btn-danger btn-icon btn-sm"
                onClick={() => store.removeModule(selectedModule.id)}
                title="Supprimer"
              >
                <Trash2 size={12} />
              </button>
            </div>
          </h3>

          <div className="field">
            <label>Type de module</label>
            <select
              className="select"
              value={selectedModule.moduleId}
              onChange={(e) =>
                store.updateModule(selectedModule.id, { moduleId: e.target.value })
              }
            >
              {MODULE_CATALOG.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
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
            Verrouillé sur la grille Switchology
          </label>

          {selectedModule.gridLocked ? (() => {
            const { colSpan, rowSpan } = getModuleSpan(selectedModule.moduleId, selectedModule.rotation);
            const maxCol = Math.max(1, project.plate.cols - colSpan + 1);
            const maxRow = Math.max(1, project.plate.rows - rowSpan + 1);
            return (
              <div style={{ marginTop: 6 }}>
                {(colSpan > 1 || rowSpan > 1) && (
                  <div style={{ fontSize: 11, color: '#fbbf24', marginBottom: 6 }}>
                    Emprise : <strong>{colSpan}×{rowSpan}</strong> ({colSpan * rowSpan} emplacements)
                  </div>
                )}
                <div className="field-grid">
                  <div className="field">
                    <label>Colonne (1–{maxCol})</label>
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
                    <label>Ligne (1–{maxRow})</label>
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
                <label>Centre X (mm)</label>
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
                <label>Centre Y (mm)</label>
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
            <label>Orientation</label>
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
                <label>Forme de découpe</label>
                <select
                  className="select"
                  value={selectedModule.customShape ?? 'circle'}
                  onChange={(e) =>
                    store.updateModule(selectedModule.id, {
                      customShape: e.target.value as 'circle' | 'rect' | 'slot',
                    })
                  }
                >
                  <option value="circle">Cercle</option>
                  <option value="rect">Rectangle arrondi</option>
                  <option value="slot">Fente oblongue</option>
                </select>
              </div>
              <div className="field-grid">
                <div className="field">
                  <label>
                    {(selectedModule.customShape ?? 'circle') === 'circle'
                      ? 'Diamètre (mm)'
                      : 'Largeur (mm)'}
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
                    <label>Hauteur (mm)</label>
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
              Ancrage rapide d’étiquette autour du module :
            </div>
            <div className="field-grid">
              <button
                className="btn btn-sm"
                onClick={() => store.addQuickLabelForModule(selectedModule, 'top', 'ON')}
              >
                + Label Haut
              </button>
              <button
                className="btn btn-sm"
                onClick={() => store.addQuickLabelForModule(selectedModule, 'bottom', 'OFF')}
              >
                + Label Bas
              </button>
              <button
                className="btn btn-sm"
                onClick={() => store.addQuickLabelForModule(selectedModule, 'left', 'L')}
              >
                + Label Gauche
              </button>
              <button
                className="btn btn-sm"
                onClick={() => store.addQuickLabelForModule(selectedModule, 'right', 'R')}
              >
                + Label Droite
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
                <RotateCw size={12} /> + Graduations radiales centrées
              </button>
            )}
          </div>
        </div>
      )}

      {selectedGraphic && (
        <div className="panel-section">
          <h3 className="panel-title">
            Propriétés Graphiques
            <div style={{ display: 'flex', gap: 4 }}>
              <button
                className="btn btn-icon btn-sm"
                onClick={store.duplicateSelected}
                title="Dupliquer (Ctrl+D)"
              >
                <Copy size={12} />
              </button>
              <button
                className="btn btn-danger btn-icon btn-sm"
                onClick={() => store.removeGraphic(selectedGraphic.id)}
                title="Supprimer (Suppr)"
              >
                <Trash2 size={12} />
              </button>
            </div>
          </h3>

          {/* Couleur / Filament */}
          <div className="field">
            <label>Couleur / Filament 3MF</label>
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
                <label>Texte</label>
                <input
                  className="input"
                  value={selectedGraphic.text}
                  onChange={(e) =>
                    store.updateGraphic(selectedGraphic.id, { text: e.target.value })
                  }
                />
              </div>
              <div className="field">
                <label>Police vectorielle</label>
                <select
                  className="select"
                  value={selectedGraphic.fontId}
                  onChange={(e) =>
                    store.updateGraphic(selectedGraphic.id, { fontId: e.target.value as FontId })
                  }
                >
                  {FONT_LIST.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field-grid">
                <div className="field">
                  <label>Hauteur (mm)</label>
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
                  <label>Espacement</label>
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
                <label>Alignement</label>
                <div style={{ display: 'flex', gap: 4 }}>
                  {(['left', 'center', 'right'] as const).map((al) => (
                    <button
                      key={al}
                      className={`btn btn-sm ${selectedGraphic.align === al ? 'btn-primary' : ''}`}
                      style={{ flex: 1 }}
                      onClick={() => store.updateGraphic(selectedGraphic.id, { align: al })}
                    >
                      {al === 'left' ? 'Gauche' : al === 'center' ? 'Centre' : 'Droite'}
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}

          {selectedGraphic.type === 'box' && (
            <>
              <div className="field">
                <label>Titre intégré (optionnel)</label>
                <input
                  className="input"
                  value={selectedGraphic.title ?? ''}
                  placeholder="ex: MASTER ARM"
                  onChange={(e) =>
                    store.updateGraphic(selectedGraphic.id, { title: e.target.value })
                  }
                />
              </div>
              <div className="field-grid">
                <div className="field">
                  <label>Largeur (mm)</label>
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
                  <label>Hauteur (mm)</label>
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
                  <label>Épaisseur trait</label>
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
                  <label>Rayon coins</label>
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
                Zone pleine (bandeau de couleur)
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
                  <label>Épaisseur (mm)</label>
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
                    <label>Taille pointe</label>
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
                  Trait pointillé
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
                  Double flèche
                </label>
              )}
            </>
          )}

          {selectedGraphic.type === 'radial' && (
            <>
              <div className="field-grid">
                <div className="field">
                  <label>Rayon (mm)</label>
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
                  <label>Long. traits</label>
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
                  <label>Angle début (°)</label>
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
                  <label>Angle fin (°)</label>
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
                  <label>Nb repères</label>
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
                  <label>Épaisseur</label>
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
                Afficher l’arc reliant les repères
              </label>
            </>
          )}

          {selectedGraphic.type === 'icon' && (
            <>
              <div className="field">
                <label>Symbole</label>
                <select
                  className="select"
                  value={selectedGraphic.iconId}
                  onChange={(e) =>
                    store.updateGraphic(selectedGraphic.id, { iconId: e.target.value })
                  }
                >
                  {COCKPIT_ICONS.map((ico) => (
                    <option key={ico.id} value={ico.id}>
                      {ico.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label>Taille (mm)</label>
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
            Poche d’Aimant Sélectionnée
            <button
              className="btn btn-danger btn-icon btn-sm"
              onClick={() => store.removeMagnet(selectedMagnet.id)}
              title="Supprimer cet aimant"
            >
              <Trash2 size={12} />
            </button>
          </h3>

          <div className="field-grid">
            <div className="field">
              <label>Centre X (mm)</label>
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
              <label>Centre Y (mm)</label>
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
            <div className="field">
              <label>Diamètre (mm)</label>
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
              <label>Épaisseur (mm)</label>
              <input
                type="number"
                step="0.1"
                min="0.5"
                className="input"
                value={selectedMagnet.depth}
                onChange={(e) =>
                  store.updateMagnet(selectedMagnet.id, { depth: Number(e.target.value) })
                }
              />
            </div>
          </div>

          {(() => {
            const diag = magnetDiagnostics.find((d) => d.magnetId === selectedMagnet.id);
            if (!diag) return null;
            if (diag.severity === 'ok') {
              return (
                <div className="alert alert-success" style={{ marginTop: 8, marginBottom: 0 }}>
                  <CheckCircle2 size={15} />
                  <span>Paroi restante OK ({diag.remainingWall} mm), aucune collision.</span>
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
                    <div key={i}>{m}</div>
                  ))}
                </div>
              </div>
            );
          })()}
        </div>
      )}

      {!selectedModule && !selectedGraphic && !selectedMagnet && (
        <div className="panel-section">
          <h3 className="panel-title">Inspecteur</h3>
          <p style={{ margin: 0, fontSize: 12, color: 'var(--text-muted)', lineHeight: 1.45 }}>
            Cliquez sur un module, un texte, un cadre ou un aimant dans la vue 2D pour modifier
            ses propriétés précises au dixième de millimètre.
          </p>
        </div>
      )}

      {/* Palette de filaments (pour 3MF multi-couleurs) */}
      <div className="panel-section">
        <h3 className="panel-title">
          Filaments (3MF Multi-Couleurs)
          <button
            className="btn btn-sm"
            onClick={() => store.addFilament(`Filament ${project.filaments.length + 1}`, '#22c55e')}
          >
            <Plus size={12} /> Ajouter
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
                title="Changer la couleur du filament"
              />
              <input
                className="input"
                style={{ padding: '4px 6px', fontSize: 12 }}
                value={f.name}
                onChange={(e) => store.updateFilament(f.id, { name: e.target.value })}
              />
              {isBase ? (
                <span className="badge" title="Filament de la plaque principale">
                  Plaque
                </span>
              ) : (
                <button
                  className="btn btn-icon btn-sm"
                  onClick={() => store.removeFilament(f.id)}
                  title="Supprimer ce filament"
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
        <h3 className="panel-title">Contrôle Impression 3D</h3>
        {errorDiags.length > 0 ? (
          <div className="alert alert-error">
            <AlertTriangle size={16} />
            <div>
              <strong>{errorDiags.length} problème(s) détecté(s) sur les aimants :</strong>
              <br />
              Vérifiez l’onglet Aimants (les zones rouges signalent une collision ou un percement).
            </div>
          </div>
        ) : warnDiags.length > 0 ? (
          <div className="alert alert-warning">
            <AlertTriangle size={16} />
            <div>
              <strong>{warnDiags.length} avertissement(s) de paroi fine</strong> sur les aimants.
            </div>
          </div>
        ) : (
          <div className="alert alert-success">
            <CheckCircle2 size={16} />
            <div>
              Géométrie saine : {project.modules.length} module(s), {project.magnets.length}{' '}
              aimant(s) Ø {project.magnetDefaults.diameter}×{project.magnetDefaults.depth} mm.
            </div>
          </div>
        )}

        <div style={{ fontSize: 11.5, color: 'var(--text-muted)', lineHeight: 1.55 }}>
          <div>
            Format : <strong>{project.plate.width} × {project.plate.height} × {project.plate.thickness} mm</strong>
          </div>
          <div>
            Mode 3D :{' '}
            <strong>
              {project.plate.markingMode === 'inlay'
                ? 'Incrustation multi-couleurs'
                : project.plate.markingMode === 'deboss'
                  ? 'Gravure en creux'
                  : 'Texte en relief'}
            </strong>{' '}
            ({project.plate.markingDepth} mm)
          </div>
        </div>
      </div>
    </aside>
  );
};
