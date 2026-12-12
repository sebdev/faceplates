import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  createEmptyProject,
  createFA18Preset,
  createStarCitizenPreset,
  DEFAULT_MAGNET_DEFAULTS,
  DEFAULT_MARKING_DEPTH,
  PLATE_PRESETS,
} from '../data/presets';
import {
  FaceplateProject,
  Filament,
  GraphicElement,
  LibraryEntry,
  MagnetDefaults,
  MagnetPocket,
  PlacedModule,
  PlateConfig,
  ProjectLibrary,
  SelectionItem,
} from '../types/project';
import {
  computeGridDropPlan,
  generateAutoMagnets,
  getGraphicBounds,
  getGridCellCenter,
  getGridOrigin,
  getModuleCutoutBounds,
  getModuleSpan,
  modulesOverlapOnGrid,
} from '../utils/geometry2d';

const LEGACY_STORAGE_KEY = 'faceplate_studio_project_v1';
const LIBRARY_STORAGE_KEY = 'faceplate_studio_library_v1';
const MAX_HISTORY = 50;

function uid(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

/**
 * Recale proprement les aimants proches d'une intersection interne de la grille Switchology
 * sur les coordonnées exactes (originX + c * cellWidth, originY + r * cellHeight).
 * Utile lors d'un changement de dimensions / pas de grille ou au chargement d'un ancien projet.
 */
function alignMagnetsToGrid(
  newPlate: PlateConfig,
  magnets: MagnetPocket[],
  oldPlate?: PlateConfig
): MagnetPocket[] {
  if (!newPlate.gridEnabled || magnets.length === 0) return magnets;
  const refPlate = oldPlate && oldPlate.gridEnabled ? oldPlate : newPlate;
  const refOrigin = getGridOrigin(refPlate);
  const newOrigin = getGridOrigin(newPlate);
  const maxSnapDist = oldPlate ? 1.8 : 2.5;

  return magnets.map((mag) => {
    let bestC = -1;
    let bestR = -1;
    let bestDist = Infinity;

    for (let c = 1; c < refPlate.cols; c++) {
      for (let r = 1; r < refPlate.rows; r++) {
        const ix = refOrigin.originX + c * refPlate.cellWidth;
        const iy = refOrigin.originY + r * refPlate.cellHeight;
        const d = Math.hypot(mag.x - ix, mag.y - iy);
        if (d < bestDist) {
          bestDist = d;
          bestC = c;
          bestR = r;
        }
      }
    }

    if (
      bestDist <= maxSnapDist &&
      bestC >= 1 &&
      bestC < newPlate.cols &&
      bestR >= 1 &&
      bestR < newPlate.rows
    ) {
      return {
        ...mag,
        x: Number((newOrigin.originX + bestC * newPlate.cellWidth).toFixed(2)),
        y: Number((newOrigin.originY + bestR * newPlate.cellHeight).toFixed(2)),
      };
    }
    return mag;
  });
}

function findFirstFreeGridSlot(
  plate: PlateConfig,
  modules: PlacedModule[],
  colSpan: number,
  rowSpan: number
): { col: number; row: number } | null {
  for (let row = 0; row <= plate.rows - rowSpan; row++) {
    for (let col = 0; col <= plate.cols - colSpan; col++) {
      const rect = { col, row, colSpan, rowSpan };
      const occupied = modules.some((m) => {
        const sp = getModuleSpan(m.moduleId, m.rotation);
        return modulesOverlapOnGrid(
          { col: m.col, row: m.row, colSpan: sp.colSpan, rowSpan: sp.rowSpan },
          rect
        );
      });
      if (!occupied) return { col, row };
    }
  }
  return null;
}

function normalizeGridModules(project: FaceplateProject): FaceplateProject {
  const plate: PlateConfig = { ...project.plate, gridEnabled: true };
  const { originX, originY } = getGridOrigin(plate);
  const modules: PlacedModule[] = [];

  for (const m of project.modules) {
    const { colSpan, rowSpan } = getModuleSpan(m.moduleId, m.rotation);
    let col = m.gridLocked
      ? Math.max(0, Math.min(Math.max(0, plate.cols - colSpan), m.col))
      : Math.max(
          0,
          Math.min(
            Math.max(0, plate.cols - colSpan),
            Math.floor((m.x - originX) / plate.cellWidth)
          )
        );
    let row = m.gridLocked
      ? Math.max(0, Math.min(Math.max(0, plate.rows - rowSpan), m.row))
      : Math.max(
          0,
          Math.min(
            Math.max(0, plate.rows - rowSpan),
            Math.floor((m.y - originY) / plate.cellHeight)
          )
        );
    // Si un ancien module libre tombait sur une case déjà occupée, trouver la première case libre
    const rect = { col, row, colSpan, rowSpan };
    const collides = modules.some((existing) => {
      const sp = getModuleSpan(existing.moduleId, existing.rotation);
      return modulesOverlapOnGrid(
        { col: existing.col, row: existing.row, colSpan: sp.colSpan, rowSpan: sp.rowSpan },
        rect
      );
    });
    if (collides) {
      const fallback = findFirstFreeGridSlot(plate, modules, colSpan, rowSpan);
      if (!fallback) continue;
      col = fallback.col;
      row = fallback.row;
    }
    const center = getGridCellCenter(plate, col, row, colSpan, rowSpan);
    modules.push({ ...m, gridLocked: true, col, row, ...center });
  }

  // Migration transparente : active/met à jour le lamage collerette Switchology
  // (Ø 9.0 × 1.4 mm + coupelle aimant Ø 3.2 mm, appui 1.0 mm, rebord 0.3 mm) sur les projets existants.
  const rawDefaults = project.magnetDefaults ?? DEFAULT_MAGNET_DEFAULTS;
  const needsCounterboreInit = rawDefaults.counterboreEnabled === undefined;
  const isPrevCounterboreDefault =
    rawDefaults.counterboreEnabled === true &&
    ((rawDefaults.counterboreDiameter === 8.6 && rawDefaults.counterboreDepth === 1.1) ||
      (rawDefaults.magnetSeatDepth === undefined && rawDefaults.counterboreDiameter === 10.0));

  const magnetDefaults: MagnetDefaults = {
    ...DEFAULT_MAGNET_DEFAULTS,
    ...rawDefaults,
    xyClearance:
      (needsCounterboreInit || isPrevCounterboreDefault) && rawDefaults.xyClearance === 0.35
        ? DEFAULT_MAGNET_DEFAULTS.xyClearance
        : rawDefaults.xyClearance,
    counterboreEnabled: needsCounterboreInit
      ? (plate.gridEnabled ?? true)
      : rawDefaults.counterboreEnabled,
    counterboreDiameter: isPrevCounterboreDefault
      ? DEFAULT_MAGNET_DEFAULTS.counterboreDiameter
      : (rawDefaults.counterboreDiameter ?? DEFAULT_MAGNET_DEFAULTS.counterboreDiameter),
    counterboreDepth: isPrevCounterboreDefault
      ? DEFAULT_MAGNET_DEFAULTS.counterboreDepth
      : (rawDefaults.counterboreDepth ?? DEFAULT_MAGNET_DEFAULTS.counterboreDepth),
    magnetSeatDepth: rawDefaults.magnetSeatDepth ?? DEFAULT_MAGNET_DEFAULTS.magnetSeatDepth,
    magnetRecessDepth:
      rawDefaults.magnetSeatDepth === undefined && rawDefaults.magnetRecessDepth === 0.25
        ? DEFAULT_MAGNET_DEFAULTS.magnetRecessDepth
        : (rawDefaults.magnetRecessDepth ?? DEFAULT_MAGNET_DEFAULTS.magnetRecessDepth),
    magnetCupWall: rawDefaults.magnetCupWall ?? DEFAULT_MAGNET_DEFAULTS.magnetCupWall,
    perimeterCounterbores:
      rawDefaults.perimeterCounterbores ?? DEFAULT_MAGNET_DEFAULTS.perimeterCounterbores,
  };

  const magnets = (project.magnets ?? []).map((mag) => {
    if (mag.counterboreEnabled === undefined) {
      return {
        ...mag,
        xyClearance: mag.xyClearance === 0.35 ? magnetDefaults.xyClearance : mag.xyClearance,
        counterboreEnabled: magnetDefaults.counterboreEnabled,
        counterboreDiameter: magnetDefaults.counterboreDiameter,
        counterboreDepth: magnetDefaults.counterboreDepth,
        magnetSeatDepth: magnetDefaults.magnetSeatDepth,
        magnetRecessDepth: magnetDefaults.magnetRecessDepth,
        magnetCupWall: magnetDefaults.magnetCupWall,
      };
    }
    if (
      mag.counterboreEnabled === true &&
      ((mag.counterboreDiameter === 8.6 && mag.counterboreDepth === 1.1) ||
        (mag.magnetSeatDepth === undefined && mag.counterboreDiameter === 10.0))
    ) {
      return {
        ...mag,
        xyClearance: mag.xyClearance === 0.35 ? DEFAULT_MAGNET_DEFAULTS.xyClearance : mag.xyClearance,
        counterboreDiameter: DEFAULT_MAGNET_DEFAULTS.counterboreDiameter,
        counterboreDepth: DEFAULT_MAGNET_DEFAULTS.counterboreDepth,
        magnetSeatDepth: mag.magnetSeatDepth ?? DEFAULT_MAGNET_DEFAULTS.magnetSeatDepth,
        magnetRecessDepth:
          mag.magnetSeatDepth === undefined && mag.magnetRecessDepth === 0.25
            ? DEFAULT_MAGNET_DEFAULTS.magnetRecessDepth
            : (mag.magnetRecessDepth ?? DEFAULT_MAGNET_DEFAULTS.magnetRecessDepth),
        magnetCupWall: mag.magnetCupWall ?? DEFAULT_MAGNET_DEFAULTS.magnetCupWall,
      };
    }
    if (mag.magnetSeatDepth === undefined || mag.magnetCupWall === undefined) {
      return {
        ...mag,
        magnetSeatDepth: mag.magnetSeatDepth ?? magnetDefaults.magnetSeatDepth,
        magnetRecessDepth:
          mag.magnetSeatDepth === undefined && mag.magnetRecessDepth === 0.25
            ? DEFAULT_MAGNET_DEFAULTS.magnetRecessDepth
            : (mag.magnetRecessDepth ?? magnetDefaults.magnetRecessDepth),
        magnetCupWall: mag.magnetCupWall ?? magnetDefaults.magnetCupWall,
      };
    }
    return mag;
  });

  const alignedMagnets = alignMagnetsToGrid(plate, magnets);

  return { ...project, plate, modules, magnetDefaults, magnets: alignedMagnets };
}

function deepClone<T>(obj: T): T {
  return JSON.parse(JSON.stringify(obj)) as T;
}

function loadInitialLibrary(): ProjectLibrary {
  const now = new Date().toISOString();
  try {
    const rawLib = localStorage.getItem(LIBRARY_STORAGE_KEY);
    if (rawLib) {
      const parsed = JSON.parse(rawLib) as ProjectLibrary;
      if (parsed && Array.isArray(parsed.entries) && parsed.entries.length > 0) {
        const entries = parsed.entries
          .filter((e) => e && e.project && e.project.plate && Array.isArray(e.project.modules))
          .map((e) => ({
            id: e.id || uid('proj'),
            updatedAt: e.updatedAt || now,
            project: normalizeGridModules(e.project),
          }));
        if (entries.length > 0) {
          const activeId = entries.some((e) => e.id === parsed.activeId)
            ? parsed.activeId
            : entries[0].id;
          return { version: 1, activeId, entries };
        }
      }
    }
  } catch {
    // ignore corrupted library storage
  }

  // Migration transparente depuis l'ancien stockage mono-projet
  const entries: LibraryEntry[] = [];
  try {
    const rawLegacy = localStorage.getItem(LEGACY_STORAGE_KEY);
    if (rawLegacy) {
      const legacyProj = JSON.parse(rawLegacy) as FaceplateProject;
      if (legacyProj && legacyProj.plate && Array.isArray(legacyProj.modules)) {
        entries.push({
          id: uid('proj'),
          updatedAt: now,
          project: normalizeGridModules(legacyProj),
        });
      }
    }
  } catch {
    // ignore
  }

  if (entries.length === 0) {
    entries.push({
      id: uid('proj'),
      updatedAt: now,
      project: createFA18Preset(),
    });
  }

  // Ajouter Star Citizen comme 2e projet exemple si absent
  if (!entries.some((e) => e.project.name.includes('Star Citizen'))) {
    entries.push({
      id: uid('proj'),
      updatedAt: now,
      project: createStarCitizenPreset(),
    });
  }

  return {
    version: 1,
    activeId: entries[0].id,
    entries,
  };
}

export function useProjectStore() {
  const [library, setLibrary] = useState<ProjectLibrary>(loadInitialLibrary);
  const [past, setPast] = useState<FaceplateProject[]>([]);
  const [future, setFuture] = useState<FaceplateProject[]>([]);
  const [selection, setSelectionState] = useState<SelectionItem>(null);
  const [selectedGraphicIds, setSelectedGraphicIds] = useState<string[]>([]);

  const project = useMemo(() => {
    const found = library.entries.find((e) => e.id === library.activeId);
    return found ? found.project : library.entries[0].project;
  }, [library]);

  useEffect(() => {
    try {
      localStorage.setItem(LIBRARY_STORAGE_KEY, JSON.stringify(library));
    } catch {
      // ignore quota error
    }
  }, [library]);

  const setActiveProjectDirect = useCallback((nextProject: FaceplateProject) => {
    const now = new Date().toISOString();
    setLibrary((lib) => ({
      ...lib,
      entries: lib.entries.map((entry) =>
        entry.id === lib.activeId
          ? { ...entry, updatedAt: now, project: nextProject }
          : entry
      ),
    }));
  }, []);

  const setSelection = useCallback((item: SelectionItem) => {
    setSelectionState(item);
    if (item?.kind === 'graphic') {
      setSelectedGraphicIds([item.id]);
    } else {
      setSelectedGraphicIds([]);
    }
  }, []);

  const setGraphicSelection = useCallback((ids: string[]) => {
    const unique = Array.from(new Set(ids));
    setSelectedGraphicIds(unique);
    if (unique.length > 0) {
      setSelectionState({ kind: 'graphic', id: unique[unique.length - 1] });
    } else {
      setSelectionState((s) => (s?.kind === 'graphic' ? null : s));
    }
  }, []);

  const toggleGraphicSelection = useCallback((id: string) => {
    setSelectedGraphicIds((prev) => {
      const exists = prev.includes(id);
      const next = exists ? prev.filter((x) => x !== id) : [...prev, id];
      if (next.length > 0) {
        setSelectionState({ kind: 'graphic', id: next[next.length - 1] });
      } else {
        setSelectionState((s) => (s?.kind === 'graphic' ? null : s));
      }
      return next;
    });
  }, []);

  const commit = useCallback(
    (updater: (prev: FaceplateProject) => FaceplateProject, recordHistory = true) => {
      setLibrary((lib) => {
        const activeEntry =
          lib.entries.find((e) => e.id === lib.activeId) ?? lib.entries[0];
        const prev = activeEntry.project;
        const next = updater(prev);
        if (next === prev) return lib;
        if (recordHistory) {
          setPast((p) => [...p.slice(-(MAX_HISTORY - 1)), prev]);
          setFuture([]);
        }
        const now = new Date().toISOString();
        return {
          ...lib,
          entries: lib.entries.map((e) =>
            e.id === activeEntry.id ? { ...e, updatedAt: now, project: next } : e
          ),
        };
      });
    },
    []
  );

  const undo = useCallback(() => {
    setPast((p) => {
      if (p.length === 0) return p;
      const previous = p[p.length - 1];
      setLibrary((lib) => {
        const activeEntry =
          lib.entries.find((e) => e.id === lib.activeId) ?? lib.entries[0];
        setFuture((f) => [activeEntry.project, ...f.slice(0, MAX_HISTORY - 1)]);
        return {
          ...lib,
          entries: lib.entries.map((e) =>
            e.id === activeEntry.id
              ? { ...e, updatedAt: new Date().toISOString(), project: previous }
              : e
          ),
        };
      });
      return p.slice(0, -1);
    });
  }, []);

  const redo = useCallback(() => {
    setFuture((f) => {
      if (f.length === 0) return f;
      const next = f[0];
      setLibrary((lib) => {
        const activeEntry =
          lib.entries.find((e) => e.id === lib.activeId) ?? lib.entries[0];
        setPast((p) => [...p.slice(-(MAX_HISTORY - 1)), activeEntry.project]);
        return {
          ...lib,
          entries: lib.entries.map((e) =>
            e.id === activeEntry.id
              ? { ...e, updatedAt: new Date().toISOString(), project: next }
              : e
          ),
        };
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
      commit(() => normalizeGridModules(next), true);
      setSelection(null);
    },
    [commit, setSelection]
  );

  // --- Gestion de la bibliothèque multi-projets ---

  const selectLibraryProject = useCallback(
    (id: string) => {
      setLibrary((lib) => {
        if (!lib.entries.some((e) => e.id === id) || lib.activeId === id) return lib;
        return { ...lib, activeId: id };
      });
      setPast([]);
      setFuture([]);
      setSelection(null);
    },
    [setSelection]
  );

  const addProjectToLibrary = useCallback(
    (proj: FaceplateProject) => {
      const id = uid('proj');
      const now = new Date().toISOString();
      const entry: LibraryEntry = {
        id,
        updatedAt: now,
        project: normalizeGridModules(deepClone(proj)),
      };
      setLibrary((lib) => ({
        ...lib,
        activeId: id,
        entries: [entry, ...lib.entries],
      }));
      setPast([]);
      setFuture([]);
      setSelection(null);
      return id;
    },
    [setSelection]
  );

  const createBlankLibraryProject = useCallback(() => {
    return addProjectToLibrary(createEmptyProject());
  }, [addProjectToLibrary]);

  const createFaceplateKeepingModules = useCallback(() => {
    const cloned = deepClone(project);
    cloned.name = `${project.name} — Variante`;
    cloned.graphics = [];
    return addProjectToLibrary(cloned);
  }, [project, addProjectToLibrary]);

  const duplicateLibraryProject = useCallback(
    (id: string) => {
      const target = library.entries.find((e) => e.id === id);
      if (!target) return;
      const cloned = deepClone(target.project);
      cloned.name = `${cloned.name} (copie)`;
      addProjectToLibrary(cloned);
    },
    [library.entries, addProjectToLibrary]
  );

  const deleteLibraryProject = useCallback(
    (id: string) => {
      setLibrary((lib) => {
        if (lib.entries.length <= 1) return lib;
        const remaining = lib.entries.filter((e) => e.id !== id);
        const activeId = lib.activeId === id ? remaining[0].id : lib.activeId;
        return { ...lib, activeId, entries: remaining };
      });
      setPast([]);
      setFuture([]);
      setSelection(null);
    },
    [setSelection]
  );

  const importLibraryJson = useCallback(
    (parsed: unknown, mode: 'merge' | 'replace' = 'merge'): { count: number; error?: string } => {
      const now = new Date().toISOString();

      // Cas 1 : fichier bibliothèque complet ({ entries: [...] })
      if (
        parsed &&
        typeof parsed === 'object' &&
        'entries' in parsed &&
        Array.isArray((parsed as ProjectLibrary).entries)
      ) {
        const rawEntries = (parsed as ProjectLibrary).entries;
        const validEntries: LibraryEntry[] = rawEntries
          .filter((e) => e && e.project && e.project.plate && Array.isArray(e.project.modules))
          .map((e) => ({
            id: mode === 'replace' && e.id ? e.id : uid('proj'),
            updatedAt: e.updatedAt || now,
            project: normalizeGridModules(e.project),
          }));

        if (validEntries.length === 0) {
          return { count: 0, error: 'Aucun projet valide trouvé dans ce fichier bibliothèque.' };
        }

        setLibrary((lib) => {
          if (mode === 'replace') {
            const desiredActive = (parsed as ProjectLibrary).activeId;
            const activeId = validEntries.some((e) => e.id === desiredActive)
              ? desiredActive
              : validEntries[0].id;
            return { version: 1, activeId, entries: validEntries };
          }
          return {
            ...lib,
            activeId: validEntries[0].id,
            entries: [...validEntries, ...lib.entries],
          };
        });
        setPast([]);
        setFuture([]);
        setSelection(null);
        return { count: validEntries.length };
      }

      // Cas 2 : ancien fichier mono-projet (.faceplate.json)
      if (
        parsed &&
        typeof parsed === 'object' &&
        'plate' in parsed &&
        Array.isArray((parsed as FaceplateProject).modules)
      ) {
        addProjectToLibrary(parsed as FaceplateProject);
        return { count: 1 };
      }

      return { count: 0, error: 'Format JSON non reconnu (ni bibliothèque ni projet Faceplate).' };
    },
    [addProjectToLibrary, setSelection]
  );

  void setActiveProjectDirect;

  const updatePlate = useCallback(
    (patch: Partial<PlateConfig>) => {
      commit((p) => {
        const nextPatch = { ...patch };
        if (
          nextPatch.markingMode !== undefined &&
          nextPatch.markingMode !== p.plate.markingMode &&
          nextPatch.markingDepth === undefined
        ) {
          const prevDefault = DEFAULT_MARKING_DEPTH[p.plate.markingMode];
          if (Math.abs(p.plate.markingDepth - prevDefault) < 1e-6) {
            nextPatch.markingDepth = DEFAULT_MARKING_DEPTH[nextPatch.markingMode];
          }
        }
        const plate: PlateConfig = { ...p.plate, ...nextPatch, gridEnabled: true };
        // Recalculer automatiquement les positions des modules verrouillés sur la grille (y compris multi-slots)
        const modules = p.modules.map((m) => {
          const { colSpan, rowSpan } = getModuleSpan(m.moduleId, m.rotation);
          const clampedCol = Math.max(0, Math.min(Math.max(0, plate.cols - colSpan), m.col));
          const clampedRow = Math.max(0, Math.min(Math.max(0, plate.rows - rowSpan), m.row));
          const center = getGridCellCenter(plate, clampedCol, clampedRow, colSpan, rowSpan);
          return { ...m, gridLocked: true, col: clampedCol, row: clampedRow, ...center };
        });
        const gridGeometryChanged =
          plate.width !== p.plate.width ||
          plate.height !== p.plate.height ||
          plate.cols !== p.plate.cols ||
          plate.rows !== p.plate.rows ||
          plate.cellWidth !== p.plate.cellWidth ||
          plate.cellHeight !== p.plate.cellHeight;
        const magnets = gridGeometryChanged
          ? alignMagnetsToGrid(plate, p.magnets, p.plate)
          : p.magnets;
        return { ...p, plate, modules, magnets };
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

  /**
   * Fait pivoter toute la plaque de 90° sens horaire (Paysage <-> Portrait),
   * en transformant proprement la grille, tous les modules (y compris multi-slots),
   * les aimants et les éléments graphiques.
   */
  const rotatePlate90 = useCallback(() => {
    commit((p) => {
      const oldW = p.plate.width;
      const oldH = p.plate.height;
      const newPlate: PlateConfig = {
        ...p.plate,
        width: oldH,
        height: oldW,
        cols: p.plate.rows,
        rows: p.plate.cols,
        cellWidth: p.plate.cellHeight,
        cellHeight: p.plate.cellWidth,
      };

      const modules: PlacedModule[] = p.modules.map((m) => {
        const nextRot = ((m.rotation + 90) % 360) as 0 | 90 | 180 | 270;
        if (m.gridLocked) {
          const oldSpan = getModuleSpan(m.moduleId, m.rotation);
          const newCol = Math.max(0, p.plate.rows - (m.row + oldSpan.rowSpan));
          const newRow = Math.max(0, m.col);
          const newSpan = getModuleSpan(m.moduleId, nextRot);
          const center = getGridCellCenter(
            newPlate,
            newCol,
            newRow,
            newSpan.colSpan,
            newSpan.rowSpan
          );
          return {
            ...m,
            col: newCol,
            row: newRow,
            rotation: nextRot,
            ...center,
          };
        }
        return {
          ...m,
          x: Number((oldH - m.y).toFixed(2)),
          y: Number(m.x.toFixed(2)),
          rotation: nextRot,
        };
      });

      const magnets: MagnetPocket[] = p.magnets.map((mag) => ({
        ...mag,
        x: Number((oldH - mag.y).toFixed(2)),
        y: Number(mag.x.toFixed(2)),
        width: mag.shape === 'rect' ? mag.height : mag.width,
        height: mag.shape === 'rect' ? mag.width : mag.height,
      }));

      const graphics: GraphicElement[] = p.graphics.map((g) => {
        if (g.type === 'box' && g.rotation === 0) {
          return {
            ...g,
            x: Number((oldH - (g.y + g.height)).toFixed(2)),
            y: Number(g.x.toFixed(2)),
            width: g.height,
            height: g.width,
          };
        }
        if (g.type === 'line' || g.type === 'arrow') {
          return {
            ...g,
            x: Number((oldH - g.y).toFixed(2)),
            y: Number(g.x.toFixed(2)),
            x2: Number((-g.y2).toFixed(2)),
            y2: Number(g.x2.toFixed(2)),
          };
        }
        const nextDeg = ((g.rotation + 90 + 180) % 360) - 180;
        return {
          ...g,
          x: Number((oldH - g.y).toFixed(2)),
          y: Number(g.x.toFixed(2)),
          rotation: nextDeg,
        } as GraphicElement;
      });

      return {
        ...p,
        plate: newPlate,
        modules,
        magnets,
        graphics,
      };
    });
  }, [commit]);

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
    (moduleId: string) => {
      let createdId: string | null = null;
      commit((p) => {
        const { colSpan, rowSpan } = getModuleSpan(moduleId, 0);
        const slot = findFirstFreeGridSlot(p.plate, p.modules, colSpan, rowSpan);
        if (!slot) return p;
        const newId = uid('mod');
        createdId = newId;
        const center = getGridCellCenter(p.plate, slot.col, slot.row, colSpan, rowSpan);
        const mod: PlacedModule = {
          id: newId,
          moduleId,
          gridLocked: true,
          col: slot.col,
          row: slot.row,
          ...center,
          rotation: 0,
          ...(moduleId === 'custom-cutout'
            ? { customShape: 'circle', customWidth: 12, customHeight: 12, customRadius: 1 }
            : {}),
        };
        return { ...p, modules: [...p.modules, mod] };
      });
      if (createdId) {
        setSelection({ kind: 'module', id: createdId });
      }
    },
    [commit]
  );

  const updateModule = useCallback(
    (id: string, patch: Partial<PlacedModule>, recordHistory = true) => {
      commit(
        (p) => {
          const target = p.modules.find((m) => m.id === id);
          if (!target) return p;
          const next = { ...target, ...patch, gridLocked: true };
          const needsGridRecalc =
            patch.col !== undefined ||
            patch.row !== undefined ||
            patch.rotation !== undefined ||
            patch.moduleId !== undefined;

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
      setSelectionState((s) => (s?.kind === 'module' && s.id === id ? null : s));
    },
    [commit]
  );

  const clearModules = useCallback(() => {
    commit((p) => ({ ...p, modules: [] }));
    setSelectionState((s) => (s?.kind === 'module' ? null : s));
  }, [commit]);

  const moveOrSwapGridModule = useCallback(
    (draggedId: string, cursorCol: number, cursorRow: number) => {
      commit((p) => {
        const plan = computeGridDropPlan(p.plate, p.modules, draggedId, cursorCol, cursorRow);
        if (plan.kind === 'none' || plan.kind === 'invalid') return p;

        if (plan.kind === 'move') {
          const center = getGridCellCenter(
            p.plate,
            plan.destCol,
            plan.destRow,
            plan.colSpan,
            plan.rowSpan
          );
          return {
            ...p,
            modules: p.modules.map((m) =>
              m.id === plan.draggedId
                ? { ...m, col: plan.destCol, row: plan.destRow, ...center }
                : m
            ),
          };
        }

        // plan.kind === 'swap'
        const draggedCenter = getGridCellCenter(
          p.plate,
          plan.draggedDestCol,
          plan.draggedDestRow,
          plan.draggedColSpan,
          plan.draggedRowSpan
        );
        const otherCenter = getGridCellCenter(
          p.plate,
          plan.otherDestCol,
          plan.otherDestRow,
          plan.otherColSpan,
          plan.otherRowSpan
        );
        return {
          ...p,
          modules: p.modules.map((m) => {
            if (m.id === plan.draggedId) {
              return {
                ...m,
                col: plan.draggedDestCol,
                row: plan.draggedDestRow,
                ...draggedCenter,
              };
            }
            if (m.id === plan.otherId) {
              return {
                ...m,
                col: plan.otherDestCol,
                row: plan.otherDestRow,
                ...otherCenter,
              };
            }
            return m;
          }),
        };
      });
    },
    [commit]
  );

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
      setSelectedGraphicIds((prev) => prev.filter((x) => x !== id));
      setSelectionState((s) => (s?.kind === 'graphic' && s.id === id ? null : s));
    },
    [commit]
  );

  const moveGraphicsBy = useCallback(
    (ids: string[], dx: number, dy: number, recordHistory = true) => {
      if (ids.length === 0 || (dx === 0 && dy === 0)) return;
      const idSet = new Set(ids);
      commit(
        (p) => ({
          ...p,
          graphics: p.graphics.map((g) =>
            idSet.has(g.id) && !g.locked
              ? ({
                  ...g,
                  x: Number((g.x + dx).toFixed(2)),
                  y: Number((g.y + dy).toFixed(2)),
                } as GraphicElement)
              : g
          ),
        }),
        recordHistory
      );
    },
    [commit]
  );

  const updateGraphicsBatch = useCallback(
    (ids: string[], patch: Partial<GraphicElement>, recordHistory = true) => {
      if (ids.length === 0) return;
      const idSet = new Set(ids);
      commit(
        (p) => ({
          ...p,
          graphics: p.graphics.map((g) =>
            idSet.has(g.id) ? ({ ...g, ...patch } as GraphicElement) : g
          ),
        }),
        recordHistory
      );
    },
    [commit]
  );

  const alignGraphics = useCallback(
    (
      ids: string[],
      mode: 'left' | 'centerX' | 'right' | 'top' | 'centerY' | 'bottom',
      reference: 'selection' | 'plate' = 'selection'
    ) => {
      if (ids.length === 0) return;
      commit((p) => {
        const targets = p.graphics.filter((g) => ids.includes(g.id) && !g.locked);
        if (targets.length === 0) return p;

        const boundsList = targets.map((g) => ({ g, b: getGraphicBounds(g) }));
        const usePlate = reference === 'plate' || targets.length === 1;
        const margin = 4;

        let refVal = 0;
        if (usePlate) {
          if (mode === 'left') refVal = margin;
          else if (mode === 'centerX') refVal = p.plate.width / 2;
          else if (mode === 'right') refVal = p.plate.width - margin;
          else if (mode === 'top') refVal = margin;
          else if (mode === 'centerY') refVal = p.plate.height / 2;
          else if (mode === 'bottom') refVal = p.plate.height - margin;
        } else {
          const allMinX = Math.min(...boundsList.map((x) => x.b.minX));
          const allMaxX = Math.max(...boundsList.map((x) => x.b.maxX));
          const allMinY = Math.min(...boundsList.map((x) => x.b.minY));
          const allMaxY = Math.max(...boundsList.map((x) => x.b.maxY));
          if (mode === 'left') refVal = allMinX;
          else if (mode === 'centerX') refVal = (allMinX + allMaxX) / 2;
          else if (mode === 'right') refVal = allMaxX;
          else if (mode === 'top') refVal = allMinY;
          else if (mode === 'centerY') refVal = (allMinY + allMaxY) / 2;
          else if (mode === 'bottom') refVal = allMaxY;
        }

        const deltaMap = new Map<string, { dx: number; dy: number }>();
        for (const { g, b } of boundsList) {
          let dx = 0;
          let dy = 0;
          if (mode === 'left') dx = refVal - b.minX;
          else if (mode === 'centerX') dx = refVal - b.cx;
          else if (mode === 'right') dx = refVal - b.maxX;
          else if (mode === 'top') dy = refVal - b.minY;
          else if (mode === 'centerY') dy = refVal - b.cy;
          else if (mode === 'bottom') dy = refVal - b.maxY;
          deltaMap.set(g.id, { dx, dy });
        }

        return {
          ...p,
          graphics: p.graphics.map((g) => {
            const d = deltaMap.get(g.id);
            if (!d) return g;
            return {
              ...g,
              x: Number((g.x + d.dx).toFixed(2)),
              y: Number((g.y + d.dy).toFixed(2)),
            } as GraphicElement;
          }),
        };
      });
    },
    [commit]
  );

  const distributeGraphics = useCallback(
    (ids: string[], axis: 'horizontal' | 'vertical') => {
      if (ids.length < 3) return;
      commit((p) => {
        const targets = p.graphics.filter((g) => ids.includes(g.id) && !g.locked);
        if (targets.length < 3) return p;

        const items = targets
          .map((g) => ({ g, b: getGraphicBounds(g) }))
          .sort((a, b) => (axis === 'horizontal' ? a.b.cx - b.b.cx : a.b.cy - b.b.cy));

        const first = items[0];
        const last = items[items.length - 1];
        const deltaMap = new Map<string, { dx: number; dy: number }>();

        if (axis === 'horizontal') {
          const step = (last.b.cx - first.b.cx) / (items.length - 1);
          items.forEach((item, idx) => {
            const targetCx = first.b.cx + step * idx;
            deltaMap.set(item.g.id, { dx: targetCx - item.b.cx, dy: 0 });
          });
        } else {
          const step = (last.b.cy - first.b.cy) / (items.length - 1);
          items.forEach((item, idx) => {
            const targetCy = first.b.cy + step * idx;
            deltaMap.set(item.g.id, { dx: 0, dy: targetCy - item.b.cy });
          });
        }

        return {
          ...p,
          graphics: p.graphics.map((g) => {
            const d = deltaMap.get(g.id);
            if (!d) return g;
            return {
              ...g,
              x: Number((g.x + d.dx).toFixed(2)),
              y: Number((g.y + d.dy).toFixed(2)),
            } as GraphicElement;
          }),
        };
      });
    },
    [commit]
  );

  const alignGraphicsToModule = useCallback(
    (
      ids: string[],
      moduleId: string,
      mode:
        | 'centerX'
        | 'centerY'
        | 'centerXY'
        | 'left'
        | 'right'
        | 'top'
        | 'bottom'
        | 'above'
        | 'below'
        | 'toLeft'
        | 'toRight',
      gapMm = 2.2
    ) => {
      if (ids.length === 0) return;
      commit((p) => {
        const mod = p.modules.find((m) => m.id === moduleId);
        if (!mod) return p;

        const targets = p.graphics.filter((g) => ids.includes(g.id) && !g.locked);
        if (targets.length === 0) return p;

        const span = getModuleSpan(mod.moduleId, mod.rotation);
        const tileHalfW = (span.colSpan * p.plate.cellWidth) / 2;
        const tileHalfH = (span.rowSpan * p.plate.cellHeight) / 2;
        const cutB = getModuleCutoutBounds(mod, p.plate.printTolerance);

        const deltaMap = new Map<string, { dx: number; dy: number }>();

        for (const g of targets) {
          const b = getGraphicBounds(g);
          let dx = 0;
          let dy = 0;

          if (mode === 'centerX') {
            dx = mod.x - b.cx;
          } else if (mode === 'centerY') {
            dy = mod.y - b.cy;
          } else if (mode === 'centerXY') {
            dx = mod.x - b.cx;
            dy = mod.y - b.cy;
          } else if (mode === 'left') {
            dx = mod.x - tileHalfW + 1.5 - b.minX;
          } else if (mode === 'right') {
            dx = mod.x + tileHalfW - 1.5 - b.maxX;
          } else if (mode === 'top') {
            dy = mod.y - tileHalfH + 1.5 - b.minY;
          } else if (mode === 'bottom') {
            dy = mod.y + tileHalfH - 1.5 - b.maxY;
          } else if (mode === 'above') {
            dx = mod.x - b.cx;
            dy = cutB.minY - gapMm - b.maxY;
          } else if (mode === 'below') {
            dx = mod.x - b.cx;
            dy = cutB.maxY + gapMm - b.minY;
          } else if (mode === 'toLeft') {
            dx = cutB.minX - gapMm - b.maxX;
            dy = mod.y - b.cy;
          } else if (mode === 'toRight') {
            dx = cutB.maxX + gapMm - b.minX;
            dy = mod.y - b.cy;
          }

          deltaMap.set(g.id, { dx, dy });
        }

        return {
          ...p,
          graphics: p.graphics.map((item) => {
            const d = deltaMap.get(item.id);
            if (!d) return item;
            return {
              ...item,
              x: Number((item.x + d.dx).toFixed(2)),
              y: Number((item.y + d.dy).toFixed(2)),
            } as GraphicElement;
          }),
        };
      });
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
        fontSize: 3.7,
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
          counterboreEnabled: d.counterboreEnabled,
          counterboreDiameter: d.counterboreDiameter,
          counterboreDepth: d.counterboreDepth,
          magnetSeatDepth: d.magnetSeatDepth,
          magnetRecessDepth: d.magnetRecessDepth,
          magnetCupWall: d.magnetCupWall,
          throughHoles: d.throughHoles,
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
      setSelectionState((s) => (s?.kind === 'magnet' && s.id === id ? null : s));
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
              counterboreEnabled: magnetDefaults.counterboreEnabled,
              counterboreDiameter: magnetDefaults.counterboreDiameter,
              counterboreDepth: magnetDefaults.counterboreDepth,
              magnetSeatDepth: magnetDefaults.magnetSeatDepth,
              magnetRecessDepth: magnetDefaults.magnetRecessDepth,
              magnetCupWall: magnetDefaults.magnetCupWall,
              throughHoles: magnetDefaults.throughHoles,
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
    setSelectionState((s) => (s?.kind === 'magnet' ? null : s));
  }, [commit]);

  const clearMagnets = useCallback(() => {
    commit((p) => ({ ...p, magnets: [] }));
    setSelectionState((s) => (s?.kind === 'magnet' ? null : s));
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
    if (selectedGraphicIds.length > 1) {
      const newIds: string[] = [];
      commit((p) => {
        const copies: GraphicElement[] = [];
        for (const gid of selectedGraphicIds) {
          const item = p.graphics.find((g) => g.id === gid);
          if (!item) continue;
          const newId = uid('gfx');
          newIds.push(newId);
          copies.push({
            ...item,
            id: newId,
            x: Number((item.x + 4).toFixed(1)),
            y: Number((item.y + 4).toFixed(1)),
          } as GraphicElement);
        }
        return { ...p, graphics: [...p.graphics, ...copies] };
      });
      if (newIds.length > 0) setGraphicSelection(newIds);
      return;
    }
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
      let createdId: string | null = null;
      commit((p) => {
        const { colSpan, rowSpan } = getModuleSpan(item.moduleId, item.rotation);
        const slot = findFirstFreeGridSlot(p.plate, p.modules, colSpan, rowSpan);
        if (!slot) return p;
        const newId = uid('mod');
        createdId = newId;
        const center = getGridCellCenter(p.plate, slot.col, slot.row, colSpan, rowSpan);
        return {
          ...p,
          modules: [
            ...p.modules,
            {
              ...item,
              id: newId,
              gridLocked: true,
              col: slot.col,
              row: slot.row,
              ...center,
            },
          ],
        };
      });
      if (createdId) {
        setSelection({ kind: 'module', id: createdId });
      }
    }
  }, [selection, selectedGraphicIds, project, addGraphic, addMagnet, commit, setGraphicSelection, setSelection]);

  const deleteSelected = useCallback(() => {
    if (selectedGraphicIds.length > 1) {
      const idSet = new Set(selectedGraphicIds);
      commit((p) => ({ ...p, graphics: p.graphics.filter((g) => !idSet.has(g.id)) }));
      setSelection(null);
      return;
    }
    if (!selection) return;
    if (selection.kind === 'module') removeModule(selection.id);
    else if (selection.kind === 'graphic') removeGraphic(selection.id);
    else if (selection.kind === 'magnet') removeMagnet(selection.id);
  }, [selection, selectedGraphicIds, commit, setSelection, removeModule, removeGraphic, removeMagnet]);

  return {
    library,
    project,
    selection,
    selectedGraphicIds,
    setSelection,
    setGraphicSelection,
    toggleGraphicSelection,
    canUndo: past.length > 0,
    canRedo: future.length > 0,
    undo,
    redo,
    setProjectName,
    loadProject,
    selectLibraryProject,
    addProjectToLibrary,
    createBlankLibraryProject,
    createFaceplateKeepingModules,
    duplicateLibraryProject,
    deleteLibraryProject,
    importLibraryJson,
    updatePlate,
    applyPlatePreset,
    rotatePlate90,
    placeModuleInCell,
    addFreeModule,
    updateModule,
    removeModule,
    clearModules,
    moveOrSwapGridModule,
    addGraphic,
    updateGraphic,
    removeGraphic,
    moveGraphicsBy,
    updateGraphicsBatch,
    alignGraphics,
    distributeGraphics,
    alignGraphicsToModule,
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
