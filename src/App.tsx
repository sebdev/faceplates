import React, { useEffect, useMemo, useState } from 'react';
import { Canvas2D } from './components/Canvas2D';
import { ExportModal } from './components/ExportModal';
import { LeftSidebar } from './components/LeftSidebar';
import { LibraryModal } from './components/LibraryModal';
import { Preview3D } from './components/Preview3D';
import { RightInspector } from './components/RightInspector';
import { TopBar } from './components/TopBar';
import { useProjectStore } from './store/useProjectStore';
import { AppTab } from './types/project';
import { preloadFileHandles } from './utils/filePersistence';
import { preloadAllFonts } from './utils/fontEngine';
import { analyzeMagnets } from './utils/geometry2d';

export const App: React.FC = () => {
  const store = useProjectStore();
  const [activeTab, setActiveTab] = useState<AppTab>('builder');
  const [activeModuleTool, setActiveModuleTool] = useState<string | null>('large-toggle');
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [fontsLoaded, setFontsLoaded] = useState(false);
  const [referenceModuleId, setReferenceModuleId] = useState<string | null>(null);
  const [pickingModuleTarget, setPickingModuleTarget] = useState(false);
  const [draggingCatalogModuleId, setDraggingCatalogModuleId] = useState<string | null>(null);
  const [advancedMode, setAdvancedMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem('faceplate_studio_advanced_mode_v1') === 'true';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem('faceplate_studio_advanced_mode_v1', String(advancedMode));
    } catch {
      // ignore storage error
    }
  }, [advancedMode]);

  useEffect(() => {
    setPickingModuleTarget(false);
  }, [activeTab]);

  // Préchargement des polices TTF locales pour le rendu vectoriel exact 2D / 3D / DXF
  useEffect(() => {
    preloadAllFonts()
      .then(() => setFontsLoaded(true))
      .catch((err) => console.error('Erreur chargement polices TTF:', err));
    void preloadFileHandles();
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
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a' && activeTab === 'designer') {
        e.preventDefault();
        store.setGraphicSelection(store.project.graphics.map((g) => g.id));
      } else if (
        activeTab === 'designer' &&
        store.selectedGraphicIds.length > 0 &&
        ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)
      ) {
        e.preventDefault();
        const step = e.altKey ? 0.1 : e.shiftKey ? 2.0 : 0.5;
        const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0;
        const dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0;
        store.moveGraphicsBy(store.selectedGraphicIds, dx, dy);
      } else if (e.key === 'Escape' && pickingModuleTarget) {
        e.preventDefault();
        setPickingModuleTarget(false);
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        if (store.selection) {
          e.preventDefault();
          store.deleteSelected();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [store, activeTab, pickingModuleTarget]);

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
        onOpenLibrary={() => setLibraryOpen(true)}
        onOpenExport={() => setExportOpen(true)}
        magnetErrorCount={magnetErrorCount}
        advancedMode={advancedMode}
        onToggleAdvancedMode={() => setAdvancedMode((v) => !v)}
      />

      <main className="workspace">
        <LeftSidebar
          store={store}
          activeTab={activeTab}
          activeModuleTool={activeModuleTool}
          onSelectModuleTool={setActiveModuleTool}
          onCatalogDragChange={setDraggingCatalogModuleId}
          advancedMode={advancedMode}
        />

        {activeTab === 'preview3d' ? (
          <Preview3D project={store.project} />
        ) : (
          <Canvas2D
            store={store}
            activeTab={activeTab}
            activeModuleTool={activeModuleTool}
            draggingCatalogModuleId={draggingCatalogModuleId}
            onClearCatalogDrag={() => setDraggingCatalogModuleId(null)}
            magnetDiagnostics={magnetDiagnostics}
            fontsLoaded={fontsLoaded}
            referenceModuleId={referenceModuleId}
            pickingModuleTarget={pickingModuleTarget}
            onPickReferenceModule={(modId) => {
              setReferenceModuleId(modId);
              setPickingModuleTarget(false);
            }}
          />
        )}

        <RightInspector
          store={store}
          magnetDiagnostics={magnetDiagnostics}
          referenceModuleId={referenceModuleId}
          pickingModuleTarget={pickingModuleTarget}
          onChangeReferenceModule={setReferenceModuleId}
          onTogglePickModuleTarget={() => setPickingModuleTarget((v) => !v)}
        />
      </main>

      {libraryOpen && (
        <LibraryModal store={store} onClose={() => setLibraryOpen(false)} />
      )}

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
