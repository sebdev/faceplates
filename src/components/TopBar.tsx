import React, { useRef } from 'react';
import {
  Box,
  Cpu,
  Download,
  FolderOpen,
  Globe,
  Grid3X3,
  Library,
  Magnet,
  PenTool,
  Redo2,
  Save,
  Undo2,
} from 'lucide-react';
import { useI18n } from '../i18n';
import { ProjectStore } from '../store/useProjectStore';
import { AppTab } from '../types/project';
import { openJsonFileWithPersistence, setLastLibraryFilename } from '../utils/filePersistence';
import { downloadLibraryJsonFile } from './LibraryModal';

interface TopBarProps {
  store: ProjectStore;
  activeTab: AppTab;
  onTabChange: (tab: AppTab) => void;
  onOpenLibrary: () => void;
  onOpenExport: () => void;
  magnetErrorCount: number;
  advancedMode: boolean;
  onToggleAdvancedMode: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  store,
  activeTab,
  onTabChange,
  onOpenLibrary,
  onOpenExport,
  magnetErrorCount,
  advancedMode,
  onToggleAdvancedMode,
}) => {
  const { locale, toggleLocale, tr } = useI18n();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const importJsonText = (rawText: string, filename?: string) => {
    try {
      const parsed = JSON.parse(rawText);
      const res = store.importLibraryJson(parsed, 'merge');
      if (res.error) {
        alert(res.error);
      } else if (filename && parsed && typeof parsed === 'object' && Array.isArray(parsed.entries)) {
        setLastLibraryFilename(filename);
      }
    } catch {
      alert(tr('Impossible de lire le fichier JSON.', 'Unable to read JSON file.'));
    }
  };

  const handleOpenJson = async () => {
    const result = await openJsonFileWithPersistence();
    if (result.status === 'opened') {
      importJsonText(result.text, result.filename);
      return;
    }
    if (result.status === 'fallback') {
      fileInputRef.current?.click();
    }
  };

  const handleSaveJson = async () => {
    try {
      await downloadLibraryJsonFile(store);
    } catch {
      alert(tr("Impossible d'enregistrer le fichier JSON.", 'Unable to save JSON file.'));
    }
  };

  const handleLoadJson = (e: React.ChangeEvent<HTMLInputElement>) => {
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
    <header className="topbar">
      <div className="topbar-left">
        <div className="brand">
          <div className="brand-badge">
            <Cpu size={16} />
          </div>
          <span>Faceplate Studio 3D</span>
        </div>

        <button
          className="btn"
          onClick={onOpenLibrary}
          title={tr(
            'Ouvrir la bibliothèque de projets (tous sauvegardés dans un seul JSON)',
            'Open project library (all saved in a single JSON file)'
          )}
        >
          <Library size={14} color="#38bdf8" />
          {tr('Bibliothèque', 'Library')} ({store.library.entries.length})
        </button>

        <input
          className="project-name-input"
          value={store.project.name}
          onChange={(e) => store.setProjectName(e.target.value)}
          title={tr('Renommer le projet actif', 'Rename active project')}
        />
      </div>

      <nav className="topbar-center">
        <div className="tab-group">
          <button
            className={`tab-btn ${activeTab === 'builder' ? 'active' : ''}`}
            onClick={() => onTabChange('builder')}
          >
            <Grid3X3 size={14} />
            1. Modules
          </button>
          <button
            className={`tab-btn ${activeTab === 'magnets' ? 'active' : ''}`}
            onClick={() => onTabChange('magnets')}
          >
            <Magnet size={14} />
            {tr('2. Aimants', '2. Magnets')}
            {magnetErrorCount > 0 && (
              <span
                style={{
                  background: '#ef4444',
                  color: '#fff',
                  borderRadius: 999,
                  padding: '0 5px',
                  fontSize: 10,
                }}
              >
                {magnetErrorCount}
              </span>
            )}
          </button>
          <button
            className={`tab-btn ${activeTab === 'designer' ? 'active' : ''}`}
            onClick={() => onTabChange('designer')}
          >
            <PenTool size={14} />
            {tr('3. Designer 2D', '3. 2D Designer')}
          </button>
          <button
            className={`tab-btn ${activeTab === 'preview3d' ? 'active' : ''}`}
            onClick={() => onTabChange('preview3d')}
          >
            <Box size={14} />
            {tr('4. Vue 3D', '4. 3D Preview')}
          </button>
        </div>
      </nav>

      <div className="topbar-right">
        <button
          type="button"
          role="switch"
          aria-checked={advancedMode}
          className={`mode-switch ${advancedMode ? 'active' : ''}`}
          onClick={onToggleAdvancedMode}
          title={tr(
            advancedMode ? 'Désactiver le mode avancé' : 'Activer le mode avancé',
            advancedMode ? 'Disable advanced mode' : 'Enable advanced mode'
          )}
        >
          <span className="mode-switch-label">
            {advancedMode ? tr('Avancé', 'Advanced') : tr('Basique', 'Basic')}
          </span>
          <span className="mode-switch-track" aria-hidden="true">
            <span className="mode-switch-thumb" />
          </span>
        </button>

        <button
          className="btn btn-sm"
          onClick={toggleLocale}
          title={tr('Passer l’interface en anglais (EN)', 'Switch interface to French (FR)')}
          style={{ fontWeight: 700, letterSpacing: '0.04em', padding: '5px 8px' }}
        >
          <Globe size={13} color="#38bdf8" />
          {locale === 'fr' ? 'FR' : 'EN'}
        </button>

        <button
          className="btn btn-icon"
          onClick={store.undo}
          disabled={!store.canUndo}
          title={tr('Annuler (Ctrl+Z)', 'Undo (Ctrl+Z)')}
        >
          <Undo2 size={14} />
        </button>
        <button
          className="btn btn-icon"
          onClick={store.redo}
          disabled={!store.canRedo}
          title={tr('Rétablir (Ctrl+Y)', 'Redo (Ctrl+Y)')}
        >
          <Redo2 size={14} />
        </button>

        <button
          className="btn btn-icon"
          onClick={() => void handleSaveJson()}
          title={tr(
            'Sauvegarder toute la bibliothèque (1 seul fichier faceplates-library.json)',
            'Save entire library (single faceplates-library.json file)'
          )}
        >
          <Save size={14} />
        </button>
        <button
          className="btn btn-icon"
          onClick={() => void handleOpenJson()}
          title={tr(
            'Importer une bibliothèque ou un projet (.json)',
            'Import a library or project (.json)'
          )}
        >
          <FolderOpen size={14} />
        </button>
        <input
          ref={fileInputRef}
          type="file"
          accept=".json"
          style={{ display: 'none' }}
          onChange={handleLoadJson}
        />

        <button className="btn btn-primary" onClick={onOpenExport}>
          <Download size={14} />
          {tr('Exporter 3D / 2D', 'Export 3D / 2D')}
        </button>
      </div>
    </header>
  );
};
