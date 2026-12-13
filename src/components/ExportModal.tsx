import React, { useState } from 'react';
import {
  AlertTriangle,
  Box,
  Download,
  FileCode2,
  Layers,
  Loader2,
  X,
} from 'lucide-react';
import { useI18n } from '../i18n';
import { ProjectStore } from '../store/useProjectStore';
import { buildDxf, buildSvg1To1 } from '../utils/export2d';
import { buildMultiColor3mf } from '../utils/export3mf';
import { buildBinaryStl, buildMultiStlZip, sanitizeFilename } from '../utils/exportStl';
import {
  fallbackTriggerDownload,
  FILE_PICKER_TYPES,
  FilePickerAcceptType,
  pickSaveTarget,
  writeDataToPickedHandle,
} from '../utils/filePersistence';
import { MagnetDiagnostic } from '../utils/geometry2d';
import { buildPlate3D } from '../utils/manifoldEngine';

interface ExportModalProps {
  store: ProjectStore;
  magnetDiagnostics: MagnetDiagnostic[];
  onClose: () => void;
}

export const ExportModal: React.FC<ExportModalProps> = ({
  store,
  magnetDiagnostics,
  onClose,
}) => {
  const { tr } = useI18n();
  const { project } = store;
  const { plate } = project;
  const [busy, setBusy] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);

  const errors = magnetDiagnostics.filter((d) => d.severity === 'error');

  const runExport = async (
    key: string,
    label: string,
    suggestedName: string,
    types: FilePickerAcceptType[],
    buildData: () => Promise<{ data: Uint8Array | string; mime: string }>
  ) => {
    // Ouvre le sélecteur "Enregistrer sous" immédiatement dans le geste utilisateur
    // (mémorise le dernier dossier entre sessions sans perdre la user activation pendant le calcul 3D)
    const target = await pickSaveTarget({
      category: 'export',
      suggestedName,
      types,
    });
    if (target.status === 'cancelled') return;

    setBusy(key);
    setFeedback(null);
    try {
      const { data, mime } = await buildData();
      let savedName = suggestedName;
      if (target.status === 'picked') {
        await writeDataToPickedHandle(target.handle, target.category, data, mime);
        savedName = target.handle.name;
      } else {
        fallbackTriggerDownload(data, suggestedName, mime);
      }
      setFeedback({
        kind: 'success',
        text: tr(
          `Export « ${label} » enregistré sous ${savedName}.`,
          `"${label}" export saved as ${savedName}.`
        ),
      });
    } catch (err) {
      setFeedback({
        kind: 'error',
        text: tr(
          `Erreur lors de l'export : ${err instanceof Error ? err.message : String(err)}`,
          `Export error: ${err instanceof Error ? err.message : String(err)}`
        ),
      });
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-box" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <h3 style={{ margin: 0, fontSize: 16 }}>
              {tr('Exporter la Faceplate (3D & 2D)', 'Export Faceplate (3D & 2D)')}
            </h3>
            <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>
              {project.name} — {plate.width} × {plate.height} × {plate.thickness} mm •{' '}
              {project.magnetDefaults.throughHoles
                ? tr(
                    `${project.magnets.length} trou(s) collerette Ø ${project.magnetDefaults.counterboreDiameter ?? 9.5} mm (sans aimants)`,
                    `${project.magnets.length} collar hole(s) Ø ${project.magnetDefaults.counterboreDiameter ?? 9.5} mm (no magnets)`
                  )
                : tr(
                    `${project.magnets.length} aimant(s) Ø ${project.magnetDefaults.diameter}×${project.magnetDefaults.depth} mm`,
                    `${project.magnets.length} magnet(s) Ø ${project.magnetDefaults.diameter}×${project.magnetDefaults.depth} mm`
                  )}
            </div>
          </div>
          <button className="btn btn-icon" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        <div className="modal-body">
          {errors.length > 0 && (
            <div className="alert alert-error">
              <AlertTriangle size={16} />
              <div>
                {tr('Attention :', 'Warning:')}{' '}
                <strong>
                  {tr(
                    `${errors.length} poche(s) d’aimant`,
                    `${errors.length} magnet pocket(s)`
                  )}
                </strong>{' '}
                {tr(
                  'présentent une erreur (collision avec une découpe ou percement de la plaque). Vérifiez l’onglet Aimants avant d’imprimer.',
                  'have an error (cutout collision or plate breakthrough). Check the Magnets tab before printing.'
                )}
              </div>
            </div>
          )}

          {/* Options rapides de géométrie 3D avant export */}
          <div
            style={{
              padding: 12,
              background: 'var(--bg-input)',
              borderRadius: 8,
              border: '1px solid var(--border)',
              marginBottom: 14,
            }}
          >
            <div className="field-grid">
              <div className="field">
                <label>{tr('Mode de marquage 3D', '3D Marking Mode')}</label>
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
                    {tr('Texte en relief (Emboss)', 'Raised Relief (Emboss)')}
                  </option>
                </select>
              </div>
              <div className="field">
                <label>{tr('Profondeur / Hauteur (mm)', 'Depth / Height (mm)')}</label>
                <input
                  type="number"
                  step="0.05"
                  min="0.15"
                  max="1.5"
                  className="input"
                  value={plate.markingDepth}
                  onChange={(e) =>
                    store.updatePlate({ markingDepth: Math.max(0.15, Number(e.target.value)) })
                  }
                />
              </div>
            </div>
            <label className="checkbox-row" style={{ marginTop: 6 }}>
              <input
                type="checkbox"
                checked={plate.flipFaceDownExport}
                onChange={(e) => store.updatePlate({ flipFaceDownExport: e.target.checked })}
              />
              {tr(
                'Retourner face avant sur le plateau (recommandé en mode Incrustation sur plateau PEI)',
                'Flip front face down on build plate (recommended for Flush Inlay on PEI sheet)'
              )}
            </label>
          </div>

          {/* 1. Export 3MF Multi-Couleurs */}
          <div className="export-card">
            <div>
              <h4 style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <Layers size={15} color="#38bdf8" />
                {tr(
                  '3MF Multi-Couleurs / Multi-Corps (AMS / MMU)',
                  'Multi-Color / Multi-Body 3MF (AMS / MMU)'
                )}
              </h4>
              <p>
                {tr(
                  'Exporte un assemblage ',
                  'Exports a single '
                )}
                <code>.3mf</code>
                {tr(
                  ' unique contenant la plaque et chaque couleur de filament dans son propre corps nommé et parfaitement aligné. Prêt pour Bambu Studio, OrcaSlicer et PrusaSlicer.',
                  ' assembly containing the plate and each filament color in its own named, perfectly aligned body. Ready for Bambu Studio, OrcaSlicer and PrusaSlicer.'
                )}
              </p>
            </div>
            <button
              className="btn btn-primary"
              disabled={busy !== null}
              onClick={() =>
                runExport(
                  '3mf',
                  tr('3MF multi-couleurs', 'Multi-color 3MF'),
                  `${sanitizeFilename(project.name)}.3mf`,
                  FILE_PICKER_TYPES.threemf,
                  async () => {
                    const built = await buildPlate3D(project, { applyFlipForExport: true });
                    return {
                      data: buildMultiColor3mf(built, project.name),
                      mime: 'model/3mf',
                    };
                  }
                )
              }
            >
              {busy === '3mf' ? (
                <Loader2 size={14} className="spin" />
              ) : (
                <Download size={14} />
              )}
              .3MF
            </button>
          </div>

          {/* 2. Export STL */}
          <div className="export-card">
            <div>
              <h4 style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <Box size={15} color="#f59e0b" />
                {tr('STL Binaire (Impression 3D Standard)', 'Binary STL (Standard 3D Printing)')}
              </h4>
              <p>
                {tr(
                  'Maillage 100 % étanche (manifold) incluant les découpes et les poches d’aimants au dos. Choisissez un fichier unique (gravure / relief) ou un ZIP de STL séparés par couleur.',
                  '100% watertight (manifold) mesh including cutouts and back magnet pockets. Choose a single merged file (deboss / emboss) or a ZIP of separate STLs per color.'
                )}
              </p>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <button
                className="btn btn-amber"
                disabled={busy !== null}
                onClick={() =>
                  runExport(
                    'stl',
                    tr('STL unique', 'Single STL'),
                    `${sanitizeFilename(project.name)}.stl`,
                    FILE_PICKER_TYPES.stl,
                    async () => {
                      const built = await buildPlate3D(project, { applyFlipForExport: true });
                      return {
                        data: buildBinaryStl(
                          built.mergedPositions,
                          built.mergedIndices,
                          project.name
                        ),
                        mime: 'model/stl',
                      };
                    }
                  )
                }
              >
                {busy === 'stl' ? <Loader2 size={14} className="spin" /> : <Download size={14} />}
                {tr('.STL Unique', 'Single .STL')}
              </button>
              <button
                className="btn btn-sm"
                disabled={busy !== null}
                onClick={() =>
                  runExport(
                    'zip',
                    tr('ZIP multi-STL', 'Multi-STL ZIP'),
                    `${sanitizeFilename(project.name)}_multi_stl.zip`,
                    FILE_PICKER_TYPES.zip,
                    async () => {
                      const built = await buildPlate3D(project, { applyFlipForExport: true });
                      return {
                        data: buildMultiStlZip(built),
                        mime: 'application/zip',
                      };
                    }
                  )
                }
              >
                {tr('ZIP Multi-STL', 'Multi-STL ZIP')}
              </button>
            </div>
          </div>

          {/* 3. Export SVG & DXF */}
          <div
            className="export-card unverified"
            style={{ marginBottom: 0 }}
            title={tr(
              'Export non testé : format pas encore vérifié en gravure/découpe réelle',
              'Untested export: format not yet verified on real cutting/engraving hardware'
            )}
          >
            <div className="export-card-watermark" aria-hidden="true">
              <span>{tr('NON TESTÉ', 'UNTESTED')}</span>
            </div>
            <div>
              <h4 style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <FileCode2 size={15} color="#22c55e" />
                {tr('SVG (1:1 mm) & DXF (CAO / Découpe Laser)', 'SVG (1:1 mm) & DXF (CAD / Laser Cutting)')}
              </h4>
              <p>
                {tr(
                  'Plans vectoriels exacts organisés par calques (',
                  'Exact vector drawings organized by layers ('
                )}
                <code>OUTLINE</code>, <code>CUTOUTS</code>, <code>GRAPHICS</code>,{' '}
                <code>MAGNETS_BACK</code>
                {tr(
                  ') pour Fusion 360, FreeCAD, LightBurn ou gravure laser.',
                  ') for Fusion 360, FreeCAD, LightBurn or laser engraving.'
                )}
              </p>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <button
                className="btn"
                disabled={busy !== null}
                onClick={() =>
                  runExport(
                    'svg',
                    'SVG 1:1',
                    `${sanitizeFilename(project.name)}.svg`,
                    FILE_PICKER_TYPES.svg,
                    async () => ({
                      data: await buildSvg1To1(project),
                      mime: 'image/svg+xml',
                    })
                  )
                }
              >
                <Download size={14} /> .SVG
              </button>
              <button
                className="btn"
                disabled={busy !== null}
                onClick={() =>
                  runExport(
                    'dxf',
                    tr('DXF CAO', 'CAD DXF'),
                    `${sanitizeFilename(project.name)}.dxf`,
                    FILE_PICKER_TYPES.dxf,
                    async () => ({
                      data: await buildDxf(project),
                      mime: 'application/dxf',
                    })
                  )
                }
              >
                <Download size={14} /> .DXF
              </button>
            </div>
          </div>

          {feedback && (
            <div
              className={`alert ${feedback.kind === 'error' ? 'alert-error' : 'alert-success'}`}
              style={{ marginTop: 12, marginBottom: 0 }}
            >
              {feedback.text}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
