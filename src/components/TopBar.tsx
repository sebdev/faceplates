import React, { useRef } from 'react';
import {
  Box,
  Cpu,
  Download,
  FolderOpen,
  Grid3X3,
  Layers,
  Magnet,
  PenTool,
  Redo2,
  Save,
  Undo2,
} from 'lucide-react';
import { PROJECT_TEMPLATES } from '../data/presets';
import { ProjectStore } from '../store/useProjectStore';
import { AppTab, FaceplateProject } from '../types/project';

interface TopBarProps {
  store: ProjectStore;
  activeTab: AppTab;
  onTabChange: (tab: AppTab) => void;
  onOpenExport: () => void;
  magnetErrorCount: number;
}

export const TopBar: React.FC<TopBarProps> = ({
  store,
  activeTab,
  onTabChange,
  onOpenExport,
  magnetErrorCount,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleSaveJson = () => {
    const blob = new Blob([JSON.stringify(store.project, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${store.project.name.replace(/[^a-z0-9-_]+/gi, '_').toLowerCase()}.faceplate.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleLoadJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as FaceplateProject;
        if (parsed && parsed.plate && Array.isArray(parsed.modules)) {
          store.loadProject(parsed);
        } else {
          alert('Fichier projet invalide.');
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

        <input
          className="project-name-input"
          value={store.project.name}
          onChange={(e) => store.setProjectName(e.target.value)}
          title="Nom du projet"
        />

        <select
          className="select"
          style={{ width: 170 }}
          value=""
          onChange={(e) => {
            const tpl = PROJECT_TEMPLATES.find((t) => t.id === e.target.value);
            if (tpl && window.confirm(`Charger le modèle « ${tpl.name} » ?`)) {
              store.loadProject(tpl.create());
            }
          }}
        >
          <option value="" disabled>
            Modèles prêts...
          </option>
          {PROJECT_TEMPLATES.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </select>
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
            className={`tab-btn ${activeTab === 'designer' ? 'active' : ''}`}
            onClick={() => onTabChange('designer')}
          >
            <PenTool size={14} />
            2. Designer 2D
          </button>
          <button
            className={`tab-btn ${activeTab === 'magnets' ? 'active' : ''}`}
            onClick={() => onTabChange('magnets')}
          >
            <Magnet size={14} />
            3. Aimants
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

        <button className="btn btn-icon" onClick={handleSaveJson} title="Sauvegarder projet (.json)">
          <Save size={14} />
        </button>
        <button
          className="btn btn-icon"
          onClick={() => fileInputRef.current?.click()}
          title="Ouvrir projet (.json)"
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
