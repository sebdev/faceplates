import React, { useRef, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  FilePlus2,
  FolderOpen,
  Layers,
  Library,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { PROJECT_TEMPLATES } from '../data/presets';
import { getTemplateLabel, Locale, useI18n } from '../i18n';
import { ProjectStore } from '../store/useProjectStore';
import { LibraryEntry } from '../types/project';
import {
  FILE_PICKER_TYPES,
  getLastLibraryFilename,
  openJsonFileWithPersistence,
  SaveFileResult,
  saveFileWithPersistence,
  setLastLibraryFilename,
} from '../utils/filePersistence';

interface LibraryModalProps {
  store: ProjectStore;
  onClose: () => void;
}

export async function downloadLibraryJsonFile(store: ProjectStore): Promise<SaveFileResult> {
  const jsonText = JSON.stringify(store.library, null, 2);
  return saveFileWithPersistence(jsonText, getLastLibraryFilename(), 'application/json', {
    category: 'json',
    types: FILE_PICKER_TYPES.json,
    rememberAsLibraryFilename: true,
  });
}

async function downloadSingleEntryJson(entry: LibraryEntry): Promise<SaveFileResult> {
  const slug =
    entry.project.name
      .replace(/[^a-z0-9-_]+/gi, '_')
      .replace(/^_+|_+$/g, '')
      .toLowerCase() || 'faceplate';
  const jsonText = JSON.stringify(entry.project, null, 2);
  return saveFileWithPersistence(jsonText, `${slug}.faceplate.json`, 'application/json', {
    category: 'json',
    types: FILE_PICKER_TYPES.json,
  });
}

function formatDateLocale(iso: string, locale: Locale): string {
  try {
    return new Date(iso).toLocaleString(locale === 'fr' ? 'fr-FR' : 'en-US', {
      day: '2-digit',
      month: '2-digit',
      year: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

export const LibraryModal: React.FC<LibraryModalProps> = ({ store, onClose }) => {
  const { locale, tr } = useI18n();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [importMode, setImportMode] = useState<'merge' | 'replace'>('merge');
  const [feedback, setFeedback] = useState<{ kind: 'success' | 'error'; text: string } | null>(
    null
  );

  const importJsonText = (rawText: string, filename?: string) => {
    try {
      const parsed = JSON.parse(rawText);
      const res = store.importLibraryJson(parsed, importMode);
      if (res.error) {
        setFeedback({ kind: 'error', text: res.error });
      } else {
        if (filename && parsed && typeof parsed === 'object' && Array.isArray(parsed.entries)) {
          setLastLibraryFilename(filename);
        }
        setFeedback({
          kind: 'success',
          text:
            importMode === 'replace'
              ? tr(
                  `Bibliothèque remplacée (${res.count} projet${res.count > 1 ? 's' : ''}).`,
                  `Library replaced (${res.count} project${res.count > 1 ? 's' : ''}).`
                )
              : tr(
                  `${res.count} projet${res.count > 1 ? 's' : ''} importé${res.count > 1 ? 's' : ''} dans la bibliothèque.`,
                  `${res.count} project${res.count > 1 ? 's' : ''} imported into the library.`
                ),
        });
      }
    } catch {
      setFeedback({
        kind: 'error',
        text: tr('Impossible de lire le fichier JSON.', 'Unable to read JSON file.'),
      });
    }
  };

  const handleOpenImport = async () => {
    const result = await openJsonFileWithPersistence();
    if (result.status === 'opened') {
      importJsonText(result.text, result.filename);
      return;
    }
    if (result.status === 'fallback') {
      fileInputRef.current?.click();
    }
  };

  const handleFileImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      importJsonText(String(reader.result), file.name);
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-box"
        style={{ maxWidth: 740 }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Library size={18} color="#38bdf8" />
            <div>
              <h3 style={{ margin: 0, fontSize: 16 }}>
                {tr('Bibliothèque de Projets', 'Project Library')} ({store.library.entries.length})
              </h3>
              <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>
                {tr(
                  'Tous vos projets sont enregistrés ensemble et exportables dans un seul fichier JSON.',
                  'All your projects are saved together and exportable as a single JSON file.'
                )}
              </div>
            </div>
          </div>
          <button className="btn btn-icon" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        <div className="modal-body">
          {/* Barre Sauvegarde / Import JSON unique */}
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              gap: 8,
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: 12,
              borderRadius: 8,
              background: 'var(--bg-input)',
              border: '1px solid var(--border)',
              marginBottom: 14,
            }}
          >
            <button
              className="btn btn-primary"
              onClick={async () => {
                try {
                  const res = await downloadLibraryJsonFile(store);
                  if (res.status === 'saved') {
                    setFeedback({
                      kind: 'success',
                      text: tr(
                        `Bibliothèque complète enregistrée (${store.library.entries.length} projet${store.library.entries.length > 1 ? 's' : ''}) dans ${res.filename}.`,
                        `Full library saved (${store.library.entries.length} project${store.library.entries.length > 1 ? 's' : ''}) as ${res.filename}.`
                      ),
                    });
                  }
                } catch (err) {
                  setFeedback({
                    kind: 'error',
                    text: tr(
                      `Impossible d'enregistrer le fichier JSON : ${err instanceof Error ? err.message : String(err)}`,
                      `Unable to save JSON file: ${err instanceof Error ? err.message : String(err)}`
                    ),
                  });
                }
              }}
            >
              <Download size={14} />
              {tr('Sauvegarder la bibliothèque (1 seul .json)', 'Save library (single .json)')}
            </button>

            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <select
                className="select"
                style={{ width: 155, padding: '5px 8px', fontSize: 12 }}
                value={importMode}
                onChange={(e) => setImportMode(e.target.value as 'merge' | 'replace')}
                title={tr(
                  "Comportement lors de l'import d'un fichier bibliothèque",
                  'Behavior when importing a library file'
                )}
              >
                <option value="merge">{tr('Import : Fusionner', 'Import: Merge')}</option>
                <option value="replace">{tr('Import : Remplacer tout', 'Import: Replace all')}</option>
              </select>
              <button
                className="btn"
                onClick={() => void handleOpenImport()}
                title={tr(
                  'Charger une bibliothèque (.json) ou ajouter un projet individuel',
                  'Load a library (.json) or add a single project'
                )}
              >
                <Upload size={14} />
                {tr('Importer .json', 'Import .json')}
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept=".json"
                style={{ display: 'none' }}
                onChange={handleFileImport}
              />
            </div>
          </div>

          {feedback && (
            <div
              className={`alert ${feedback.kind === 'error' ? 'alert-error' : 'alert-success'}`}
              style={{ marginBottom: 12 }}
            >
              {feedback.text}
            </div>
          )}

          {/* Actions de création de projet */}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 14 }}>
            <button
              className="btn btn-amber"
              onClick={() => {
                store.createFaceplateKeepingModules();
                onClose();
              }}
              title={tr(
                'Crée une nouvelle faceplate en conservant exactement vos modules et aimants actuels',
                'Create a new faceplate keeping your current modules and magnets'
              )}
            >
              <Layers size={14} />
              {tr('+ Nouvelle faceplate (mêmes modules)', '+ New faceplate (same modules)')}
            </button>

            <button
              className="btn"
              onClick={() => {
                store.createBlankLibraryProject();
                onClose();
              }}
            >
              <FilePlus2 size={14} />
              {tr('+ Projet vierge', '+ Blank project')}
            </button>

            <select
              className="select"
              style={{ width: 215 }}
              value=""
              onChange={(e) => {
                const tpl = PROJECT_TEMPLATES.find((t) => t.id === e.target.value);
                if (tpl) {
                  store.addProjectToLibrary(tpl.create());
                  onClose();
                }
              }}
            >
              <option value="" disabled>
                {tr('+ Ajouter depuis un modèle...', '+ Add from template...')}
              </option>
              {PROJECT_TEMPLATES.map((t) => (
                <option key={t.id} value={t.id}>
                  {getTemplateLabel(t.id, t.name, locale)}
                </option>
              ))}
            </select>
          </div>

          {/* Liste des projets */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {store.library.entries.map((entry) => {
              const isActive = entry.id === store.library.activeId;
              const p = entry.project;
              return (
                <div
                  key={entry.id}
                  onClick={() => {
                    store.selectLibraryProject(entry.id);
                    onClose();
                  }}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 12,
                    padding: '11px 14px',
                    borderRadius: 8,
                    border: `1px solid ${isActive ? 'var(--accent)' : 'var(--border)'}`,
                    background: isActive ? 'var(--accent-soft)' : 'var(--bg-card)',
                    cursor: 'pointer',
                    transition: 'all 0.14s ease',
                  }}
                >
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 8,
                        fontWeight: 600,
                        fontSize: 13.5,
                      }}
                    >
                      <span
                        style={{
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {p.name}
                      </span>
                      {isActive && (
                        <span
                          className="badge"
                          style={{
                            background: 'var(--accent)',
                            color: '#06131f',
                            borderColor: 'var(--accent)',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 3,
                          }}
                        >
                          <Check size={10} /> {tr('Actif', 'Active')}
                        </span>
                      )}
                    </div>
                    <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 3 }}>
                      {p.plate.width}×{p.plate.height} mm ({p.plate.cols}×{p.plate.rows}) •{' '}
                      {p.modules.length} module{p.modules.length > 1 ? 's' : ''} •{' '}
                      {p.graphics.length}{' '}
                      {tr(
                        `graphisme${p.graphics.length > 1 ? 's' : ''}`,
                        `graphic${p.graphics.length > 1 ? 's' : ''}`
                      )}{' '}
                      • {p.magnets.length}{' '}
                      {tr(
                        `aimant${p.magnets.length > 1 ? 's' : ''}`,
                        `magnet${p.magnets.length > 1 ? 's' : ''}`
                      )}
                      {entry.updatedAt
                        ? ` • ${tr('Modifié', 'Updated')} ${formatDateLocale(entry.updatedAt, locale)}`
                        : ''}
                    </div>
                  </div>

                  <div
                    style={{ display: 'flex', alignItems: 'center', gap: 5, flexShrink: 0 }}
                    onClick={(e) => e.stopPropagation()}
                  >
                    {!isActive && (
                      <button
                        className="btn btn-sm btn-primary"
                        onClick={() => {
                          store.selectLibraryProject(entry.id);
                          onClose();
                        }}
                        title={tr('Ouvrir ce projet', 'Open this project')}
                      >
                        <FolderOpen size={12} /> {tr('Ouvrir', 'Open')}
                      </button>
                    )}
                    <button
                      className="btn btn-icon btn-sm"
                      onClick={() => store.duplicateLibraryProject(entry.id)}
                      title={tr('Dupliquer ce projet', 'Duplicate this project')}
                    >
                      <Copy size={12} />
                    </button>
                    <button
                      className="btn btn-icon btn-sm"
                      onClick={async () => {
                        try {
                          const res = await downloadSingleEntryJson(entry);
                          if (res.status === 'saved') {
                            setFeedback({
                              kind: 'success',
                              text: tr(
                                `Projet « ${p.name} » enregistré sous ${res.filename}.`,
                                `Project "${p.name}" saved as ${res.filename}.`
                              ),
                            });
                          }
                        } catch (err) {
                          setFeedback({
                            kind: 'error',
                            text: tr(
                              `Impossible d'enregistrer le projet : ${err instanceof Error ? err.message : String(err)}`,
                              `Unable to save project: ${err instanceof Error ? err.message : String(err)}`
                            ),
                          });
                        }
                      }}
                      title={tr('Exporter uniquement ce projet (.json)', 'Export only this project (.json)')}
                    >
                      <Download size={12} />
                    </button>
                    <button
                      className="btn btn-danger btn-icon btn-sm"
                      disabled={store.library.entries.length <= 1}
                      onClick={() => {
                        if (
                          window.confirm(
                            tr(
                              `Supprimer le projet « ${p.name} » de la bibliothèque ?`,
                              `Delete project "${p.name}" from the library?`
                            )
                          )
                        ) {
                          store.deleteLibraryProject(entry.id);
                        }
                      }}
                      title={tr('Supprimer de la bibliothèque', 'Delete from library')}
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
