import { useCallback, useEffect, useState } from 'react';
import { createFA18Preset, PLATE_PRESETS } from '../data/presets';
import {
  FaceplateProject,
  Filament,
  GraphicElement,
  MagnetDefaults,
  MagnetPocket,
  PlacedModule,
  PlateConfig,
  SelectionItem,
} from '../types/project';
import {
  generateAutoMagnets,
  getGridCellCenter,
  getModuleSpan,
  modulesOverlapOnGrid,
} from '../utils/geometry2d';

const STORAGE_KEY = 'faceplate_studio_project_v1';
const MAX_HISTORY = 50;

function normalizeGridModules(project: FaceplateProject): FaceplateProject {
  const { plate } = project;
  const modules = project.modules.map((m) => {
    if (!m.gridLocked) return m;
    const { colSpan, rowSpan } = getModuleSpan(m.moduleId, m.rotation);
    const col = Math.max(0, Math.min(Math.max(0, plate.cols - colSpan), m.col));
    const row = Math.max(0, Math.min(Math.max(0, plate.rows - rowSpan), m.row));
    const center = getGridCellCenter(plate, col, row, colSpan, rowSpan);
    return { ...m, col, row, ...center };
  });
  return { ...project, modules };
}

function loadInitialProject(): FaceplateProject {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as FaceplateProject;
      if (parsed && parsed.plate && Array.isArray(parsed.modules)) {
        return normalizeGridModules(parsed);
      }
    }
  } catch {
    // ignore corrupted local storage
  }
  return createFA18Preset();
}

function uid(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export function useProjectStore() {
  const [project, setProject] = useState<FaceplateProject>(loadInitialProject);
  const [past, setPast] = useState<FaceplateProject[]>([]);
  const [future, setFuture] = useState<FaceplateProject[]>([]);
  const [selection, setSelection] = useState<SelectionItem>(null);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(project));
    } catch {
      // ignore quota error
    }
  }, [project]);

  const commit = useCallback(
    (updater: (prev: FaceplateProject) => FaceplateProject, recordHistory = true) => {
      setProject((prev) => {
        const next = updater(prev);
        if (next === prev) return prev;
        if (recordHistory) {
          setPast((p) => [...p.slice(-(MAX_HISTORY - 1)), prev]);
          setFuture([]);
        }
        return next;
      });
    },
    []
  );

  const undo = useCallback(() => {
    setPast((p) => {
      if (p.length === 0) return p;
      const previous = p[p.length - 1];
      setProject((curr) => {
        setFuture((f) => [curr, ...f.slice(0, MAX_HISTORY - 1)]);
        return previous;
      });
      return p.slice(0, -1);
    });
  }, []);

  const redo = useCallback(() => {
    setFuture((f) => {
      if (f.length === 0) return f;
      const next = f[0];
      setProject((curr) => {
        setPast((p) => [...p.slice(-(MAX_HISTORY - 1)), curr]);
        return next;
      });
      return f.slice(1);
    });
  }, []);

  const setProjectName = useCallback(
    (name: string) => commit((p) => ({ ...p, name }), false),
    [commit]
  );

  const loadProject = useCallback(
    (next: FaceplateProject) => {
      commit(() => next, true);
      setSelection(null);
    },
    [commit]
  );

  const updatePlate = useCallback(
    (patch: Partial<PlateConfig>) => {
      commit((p) => {
        const plate = { ...p.plate, ...patch };
        // Recalculer automatiquement les positions des modules verrouillés sur la grille (y compris multi-slots)
        const modules = p.modules.map((m) => {
          if (!m.gridLocked) return m;
          const { colSpan, rowSpan } = getModuleSpan(m.moduleId, m.rotation);
          const clampedCol = Math.max(0, Math.min(Math.max(0, plate.cols - colSpan), m.col));
          const clampedRow = Math.max(0, Math.min(Math.max(0, plate.rows - rowSpan), m.row));
          const center = getGridCellCenter(plate, clampedCol, clampedRow, colSpan, rowSpan);
          return { ...m, col: clampedCol, row: clampedRow, ...center };
        });
        return { ...p, plate, modules };
      });
    },
    [commit]
  );

  const applyPlatePreset = useCallback(
    (presetId: string) => {
      const preset = PLATE_PRESETS.find((pr) => pr.id === presetId);
      if (!preset) return;
      updatePlate(preset.config);
    },
    [updatePlate]
  );

  const placeModuleInCell = useCallback(
    (col: number, row: number, moduleId: string) => {
      const newId = uid('mod');
      let placed = false;
      commit((p) => {
        const { colSpan, rowSpan } = getModuleSpan(moduleId, 0);
        const clampedCol = Math.max(0, Math.min(Math.max(0, p.plate.cols - colSpan), col));
        const clampedRow = Math.max(0, Math.min(Math.max(0, p.plate.rows - rowSpan), row));
        const newRect = { col: clampedCol, row: clampedRow, colSpan, rowSpan };

        // Ne jamais écraser un module déjà présent sur la grille
        const hasOverlap = p.modules.some((m) => {
          if (!m.gridLocked) return false;
          const span = getModuleSpan(m.moduleId, m.rotation);
          return modulesOverlapOnGrid(
            { col: m.col, row: m.row, colSpan: span.colSpan, rowSpan: span.rowSpan },
            newRect
          );
        });
        if (hasOverlap) return p;

        const center = getGridCellCenter(p.plate, clampedCol, clampedRow, colSpan, rowSpan);
        const mod: PlacedModule = {
          id: newId,
          moduleId,
          gridLocked: true,
          col: clampedCol,
          row: clampedRow,
          x: center.x,
          y: center.y,
          rotation: 0,
        };
        placed = true;
        return { ...p, modules: [...p.modules, mod] };
      });
      if (placed) {
        setSelection({ kind: 'module', id: newId });
      }
    },
    [commit]
  );

  const addFreeModule = useCallback(
    (moduleId: string, x?: number, y?: number) => {
      const newId = uid('mod');
      commit((p) => {
        const mod: PlacedModule = {
          id: newId,
          moduleId,
          gridLocked: false,
          col: 0,
          row: 0,
          x: x ?? Number((p.plate.width / 2).toFixed(1)),
          y: y ?? Number((p.plate.height / 2).toFixed(1)),
          rotation: 0,
          ...(moduleId === 'custom-cutout'
            ? { customShape: 'circle', customWidth: 12, customHeight: 12, customRadius: 1 }
            : {}),
        };
        return { ...p, modules: [...p.modules, mod] };
      });
      setSelection({ kind: 'module', id: newId });
    },
    [commit]
  );

  const updateModule = useCallback(
    (id: string, patch: Partial<PlacedModule>, recordHistory = true) => {
      commit(
        (p) => {
          const target = p.modules.find((m) => m.id === id);
          if (!target) return p;
          const next = { ...target, ...patch };
          const needsGridRecalc =
            next.gridLocked &&
            (patch.col !== undefined ||
              patch.row !== undefined ||
              patch.rotation !== undefined ||
              patch.moduleId !== undefined ||
              patch.gridLocked === true);

          if (!needsGridRecalc) {
            return {
              ...p,
              modules: p.modules.map((m) => (m.id === id ? next : m)),
            };
          }

          const { colSpan, rowSpan } = getModuleSpan(next.moduleId, next.rotation);
          const col = Math.max(0, Math.min(Math.max(0, p.plate.cols - colSpan), next.col));
          const row = Math.max(0, Math.min(Math.max(0, p.plate.rows - rowSpan), next.row));
          const center = getGridCellCenter(p.plate, col, row, colSpan, rowSpan);
          const updatedMod: PlacedModule = { ...next, col, row, ...center };
          const newRect = { col, row, colSpan, rowSpan };

          // Empêcher d'écraser un autre module déjà présent sur la grille
          const hasOverlap = p.modules.some((m) => {
            if (m.id === id || !m.gridLocked) return false;
            const sp = getModuleSpan(m.moduleId, m.rotation);
            return modulesOverlapOnGrid(
              { col: m.col, row: m.row, colSpan: sp.colSpan, rowSpan: sp.rowSpan },
              newRect
            );
          });
          if (hasOverlap) return p;

          const modules = p.modules.map((m) => (m.id === id ? updatedMod : m));
          return { ...p, modules };
        },
        recordHistory
      );
    },
    [commit]
  );

  const removeModule = useCallback(
    (id: string) => {
      commit((p) => ({ ...p, modules: p.modules.filter((m) => m.id !== id) }));
      setSelection((s) => (s?.kind === 'module' && s.id === id ? null : s));
    },
    [commit]
  );

  const clearModules = useCallback(() => {
    commit((p) => ({ ...p, modules: [] }));
    setSelection((s) => (s?.kind === 'module' ? null : s));
  }, [commit]);

  const addGraphic = useCallback(
    (el: Omit<GraphicElement, 'id'>) => {
      const newId = uid('gfx');
      commit((p) => ({
        ...p,
        graphics: [...p.graphics, { ...el, id: newId } as GraphicElement],
      }));
      setSelection({ kind: 'graphic', id: newId });
      return newId;
    },
    [commit]
  );

  const updateGraphic = useCallback(
    (id: string, patch: Partial<GraphicElement>, recordHistory = true) => {
      commit(
        (p) => ({
          ...p,
          graphics: p.graphics.map((g) =>
            g.id === id ? ({ ...g, ...patch } as GraphicElement) : g
          ),
        }),
        recordHistory
      );
    },
    [commit]
  );

  const removeGraphic = useCallback(
    (id: string) => {
      commit((p) => ({ ...p, graphics: p.graphics.filter((g) => g.id !== id) }));
      setSelection((s) => (s?.kind === 'graphic' && s.id === id ? null : s));
    },
    [commit]
  );

  const addQuickLabelForModule = useCallback(
    (mod: PlacedModule, position: 'top' | 'bottom' | 'left' | 'right', text = 'LABEL') => {
      const offset = 12;
      const posMap = {
        top: { x: mod.x, y: Number((mod.y - offset).toFixed(1)) },
        bottom: { x: mod.x, y: Number((mod.y + offset).toFixed(1)) },
        left: { x: Number((mod.x - offset).toFixed(1)), y: mod.y },
        right: { x: Number((mod.x + offset).toFixed(1)), y: mod.y },
      };
      const defaultFil = project.filaments[1]?.id ?? project.filaments[0].id;
      addGraphic({
        type: 'text',
        x: posMap[position].x,
        y: posMap[position].y,
        text,
        fontSize: 3.2,
        fontId: 'barlow',
        letterSpacing: 0.25,
        align: 'center',
        rotation: 0,
        filamentId: defaultFil,
      } as Omit<GraphicElement, 'id'>);
    },
    [addGraphic, project.filaments]
  );

  const addMagnet = useCallback(
    (x?: number, y?: number) => {
      const newId = uid('mag');
      commit((p) => {
        const d = p.magnetDefaults;
        const mag: MagnetPocket = {
          id: newId,
          shape: d.shape,
          x: x ?? Number((p.plate.width / 2).toFixed(1)),
          y: y ?? Number((p.plate.height / 2).toFixed(1)),
          diameter: d.diameter,
          width: d.width,
          height: d.height,
          depth: d.depth,
          xyClearance: d.xyClearance,
          depthClearance: d.depthClearance,
        };
        return { ...p, magnets: [...p.magnets, mag] };
      });
      setSelection({ kind: 'magnet', id: newId });
    },
    [commit]
  );

  const updateMagnet = useCallback(
    (id: string, patch: Partial<MagnetPocket>, recordHistory = true) => {
      commit(
        (p) => ({
          ...p,
          magnets: p.magnets.map((m) => (m.id === id ? { ...m, ...patch } : m)),
        }),
        recordHistory
      );
    },
    [commit]
  );

  const removeMagnet = useCallback(
    (id: string) => {
      commit((p) => ({ ...p, magnets: p.magnets.filter((m) => m.id !== id) }));
      setSelection((s) => (s?.kind === 'magnet' && s.id === id ? null : s));
    },
    [commit]
  );

  const updateMagnetDefaults = useCallback(
    (patch: Partial<MagnetDefaults>, applyToAll = false) => {
      commit((p) => {
        const magnetDefaults = { ...p.magnetDefaults, ...patch };
        const magnets = applyToAll
          ? p.magnets.map((m) => ({
              ...m,
              shape: magnetDefaults.shape,
              diameter: magnetDefaults.diameter,
              width: magnetDefaults.width,
              height: magnetDefaults.height,
              depth: magnetDefaults.depth,
              xyClearance: magnetDefaults.xyClearance,
              depthClearance: magnetDefaults.depthClearance,
            }))
          : p.magnets;
        return { ...p, magnetDefaults, magnets };
      });
    },
    [commit]
  );

  const applyAutoMagnets = useCallback(() => {
    commit((p) => ({
      ...p,
      magnets: generateAutoMagnets(p),
    }));
    setSelection((s) => (s?.kind === 'magnet' ? null : s));
  }, [commit]);

  const clearMagnets = useCallback(() => {
    commit((p) => ({ ...p, magnets: [] }));
    setSelection((s) => (s?.kind === 'magnet' ? null : s));
  }, [commit]);

  const addFilament = useCallback(
    (name: string, color: string) => {
      const id = uid('fil');
      commit((p) => ({
        ...p,
        filaments: [...p.filaments, { id, name, color }],
      }));
      return id;
    },
    [commit]
  );

  const updateFilament = useCallback(
    (id: string, patch: Partial<Filament>) => {
      commit((p) => ({
        ...p,
        filaments: p.filaments.map((f) => (f.id === id ? { ...f, ...patch } : f)),
      }));
    },
    [commit]
  );

  const removeFilament = useCallback(
    (id: string) => {
      commit((p) => {
        if (p.filaments.length <= 2 || id === p.plate.baseFilamentId) return p;
        const fallback = p.filaments.find((f) => f.id !== id && f.id !== p.plate.baseFilamentId)?.id ?? p.filaments[0].id;
        return {
          ...p,
          filaments: p.filaments.filter((f) => f.id !== id),
          graphics: p.graphics.map((g) => (g.filamentId === id ? { ...g, filamentId: fallback } : g)),
        };
      });
    },
    [commit]
  );

  const duplicateSelected = useCallback(() => {
    if (!selection) return;
    if (selection.kind === 'graphic') {
      const item = project.graphics.find((g) => g.id === selection.id);
      if (!item) return;
      const { id: _old, ...rest } = item;
      addGraphic({
        ...rest,
        x: Number((item.x + 4).toFixed(1)),
        y: Number((item.y + 4).toFixed(1)),
      } as Omit<GraphicElement, 'id'>);
    } else if (selection.kind === 'magnet') {
      const item = project.magnets.find((m) => m.id === selection.id);
      if (!item) return;
      addMagnet(Number((item.x + 6).toFixed(1)), Number((item.y + 6).toFixed(1)));
    } else if (selection.kind === 'module') {
      const item = project.modules.find((m) => m.id === selection.id);
      if (!item) return;
      const newId = uid('mod');
      commit((p) => ({
        ...p,
        modules: [
          ...p.modules,
          {
            ...item,
            id: newId,
            gridLocked: false,
            x: Number((item.x + 10).toFixed(1)),
            y: Number((item.y + 10).toFixed(1)),
          },
        ],
      }));
      setSelection({ kind: 'module', id: newId });
    }
  }, [selection, project, addGraphic, addMagnet, commit]);

  const deleteSelected = useCallback(() => {
    if (!selection) return;
    if (selection.kind === 'module') removeModule(selection.id);
    else if (selection.kind === 'graphic') removeGraphic(selection.id);
    else if (selection.kind === 'magnet') removeMagnet(selection.id);
  }, [selection, removeModule, removeGraphic, removeMagnet]);

  return {
    project,
    selection,
    setSelection,
    canUndo: past.length > 0,
    canRedo: future.length > 0,
    undo,
    redo,
    setProjectName,
    loadProject,
    updatePlate,
    applyPlatePreset,
    placeModuleInCell,
    addFreeModule,
    updateModule,
    removeModule,
    clearModules,
    addGraphic,
    updateGraphic,
    removeGraphic,
    addQuickLabelForModule,
    addMagnet,
    updateMagnet,
    removeMagnet,
    updateMagnetDefaults,
    applyAutoMagnets,
    clearMagnets,
    addFilament,
    updateFilament,
    removeFilament,
    duplicateSelected,
    deleteSelected,
  };
}

export type ProjectStore = ReturnType<typeof useProjectStore>;
