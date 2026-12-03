import React, { useEffect, useMemo, useState } from 'react';
import { Canvas2D } from './components/Canvas2D';
import { ExportModal } from './components/ExportModal';
import { LeftSidebar } from './components/LeftSidebar';
import { Preview3D } from './components/Preview3D';
import { RightInspector } from './components/RightInspector';
import { TopBar } from './components/TopBar';
import { useProjectStore } from './store/useProjectStore';
import { AppTab } from './types/project';
import { preloadAllFonts } from './utils/fontEngine';
import { analyzeMagnets } from './utils/geometry2d';

export const App: React.FC = () => {
  const store = useProjectStore();
  const [activeTab, setActiveTab] = useState<AppTab>('builder');
  const [activeModuleTool, setActiveModuleTool] = useState<string | null>('large-toggle');
  const [exportOpen, setExportOpen] = useState(false);
  const [fontsLoaded, setFontsLoaded] = useState(false);

  // Préchargement des polices TTF locales pour le rendu vectoriel exact 2D / 3D / DXF
  useEffect(() => {
    preloadAllFonts()
      .then(() => setFontsLoaded(true))
      .catch((err) => console.error('Erreur chargement polices TTF:', err));
  }, []);

  // Raccourcis clavier (Undo, Redo, Duplicate, Delete)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT')
      ) {
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        e.preventDefault();
        store.undo();
      } else if (
        (e.ctrlKey || e.metaKey) &&
        (e.key.toLowerCase() === 'y' || (e.shiftKey && e.key.toLowerCase() === 'z'))
      ) {
        e.preventDefault();
        store.redo();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd') {
        e.preventDefault();
        store.duplicateSelected();
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        if (store.selection) {
          e.preventDefault();
          store.deleteSelected();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [store]);

  const magnetDiagnostics = useMemo(
    () => analyzeMagnets(store.project),
    [store.project]
  );

  const magnetErrorCount = useMemo(
    () => magnetDiagnostics.filter((d) => d.severity === 'error').length,
    [magnetDiagnostics]
  );

  return (
    <div className="app-shell">
      <TopBar
        store={store}
        activeTab={activeTab}
        onTabChange={setActiveTab}
        onOpenExport={() => setExportOpen(true)}
        magnetErrorCount={magnetErrorCount}
      />

      <main className="workspace">
        <LeftSidebar
          store={store}
          activeTab={activeTab}
          activeModuleTool={activeModuleTool}
          onSelectModuleTool={setActiveModuleTool}
        />

        {activeTab === 'preview3d' ? (
          <Preview3D project={store.project} />
        ) : (
          <Canvas2D
            store={store}
            activeTab={activeTab}
            activeModuleTool={activeModuleTool}
            magnetDiagnostics={magnetDiagnostics}
            fontsLoaded={fontsLoaded}
          />
        )}

        <RightInspector store={store} magnetDiagnostics={magnetDiagnostics} />
      </main>

      {exportOpen && (
        <ExportModal
          store={store}
          magnetDiagnostics={magnetDiagnostics}
          onClose={() => setExportOpen(false)}
        />
      )}
    </div>
  );
};

export default App;
