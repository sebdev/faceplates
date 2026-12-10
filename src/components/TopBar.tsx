import React, { useRef } from 'react';
import {
  Box,
  Cpu,
  Download,
  FolderOpen,
  Grid3X3,
  Library,
  Magnet,
  PenTool,
  Redo2,
  Save,
  Undo2,
} from 'lucide-react';
import { ProjectStore } from '../store/useProjectStore';
import { AppTab } from '../types/project';
import { downloadLibraryJsonFile } from './LibraryModal';

interface TopBarProps {
  store: ProjectStore;
  activeTab: AppTab;
  onTabChange: (tab: AppTab) => void;
  onOpenLibrary: () => void;
  onOpenExport: () => void;
  magnetErrorCount: number;
}

export const TopBar: React.FC<TopBarProps> = ({
  store,
  activeTab,
  onTabChange,
  onOpenLibrary,
  onOpenExport,
  magnetErrorCount,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleLoadJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        const res = store.importLibraryJson(parsed, 'merge');
        if (res.error) {
          alert(res.error);
        }
      } catch {
        alert('Impossible de lire le fichier JSON.');
      }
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
          title="Ouvrir la bibliothèque de projets (tous sauvegardés dans un seul JSON)"
        >
          <Library size={14} color="#38bdf8" />
          Bibliothèque ({store.library.entries.length})
        </button>

        <input
          className="project-name-input"
          value={store.project.name}
          onChange={(e) => store.setProjectName(e.target.value)}
          title="Renommer le projet actif"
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
            2. Aimants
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
            3. Designer 2D
          </button>
          <button
            className={`tab-btn ${activeTab === 'preview3d' ? 'active' : ''}`}
            onClick={() => onTabChange('preview3d')}
          >
            <Box size={14} />
            4. Vue 3D
          </button>
        </div>
      </nav>

      <div className="topbar-right">
        <button
          className="btn btn-icon"
          onClick={store.undo}
          disabled={!store.canUndo}
          title="Annuler (Ctrl+Z)"
        >
          <Undo2 size={14} />
        </button>
        <button
          className="btn btn-icon"
          onClick={store.redo}
          disabled={!store.canRedo}
          title="Rétablir (Ctrl+Y)"
        >
          <Redo2 size={14} />
        </button>

        <button
          className="btn btn-icon"
          onClick={() => downloadLibraryJsonFile(store)}
          title="Sauvegarder toute la bibliothèque (1 seul fichier faceplates-library.json)"
        >
          <Save size={14} />
        </button>
        <button
          className="btn btn-icon"
          onClick={() => fileInputRef.current?.click()}
          title="Importer une bibliothèque ou un projet (.json)"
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
          Exporter 3D / 2D
        </button>
      </div>
    </header>
  );
};
