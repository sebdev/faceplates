/**
 * Persistance des derniers dossiers / fichiers utilisés entre sessions
 * via la File System Access API (Chrome / Edge / Chromium) + IndexedDB,
 * avec repli transparent vers <a download> / <input type="file"> sur les autres navigateurs.
 */

export type FilePickerCategory = 'json' | 'export';

export interface FilePickerAcceptType {
  description?: string;
  accept: Record<string, string[]>;
}

interface WritableFileStreamLike {
  write: (data: Blob | Uint8Array | string) => Promise<void>;
  close: () => Promise<void>;
}

export interface PersistedFileHandle {
  readonly kind?: 'file';
  readonly name: string;
  getFile: () => Promise<File>;
  createWritable: () => Promise<WritableFileStreamLike>;
}

interface ShowSaveFilePickerOptionsLike {
  id?: string;
  suggestedName?: string;
  startIn?: PersistedFileHandle | string;
  types?: FilePickerAcceptType[];
  excludeAcceptAllOption?: boolean;
}

interface ShowOpenFilePickerOptionsLike {
  id?: string;
  multiple?: boolean;
  startIn?: PersistedFileHandle | string;
  types?: FilePickerAcceptType[];
  excludeAcceptAllOption?: boolean;
}

type WindowWithFilePickers = Window & {
  showSaveFilePicker?: (options?: ShowSaveFilePickerOptionsLike) => Promise<PersistedFileHandle>;
  showOpenFilePicker?: (options?: ShowOpenFilePickerOptionsLike) => Promise<PersistedFileHandle[]>;
};

const DB_NAME = 'faceplate_studio_file_handles_v1';
const DB_VERSION = 1;
const STORE_NAME = 'handles';
const LAST_LIBRARY_FILENAME_KEY = 'faceplate_studio_last_library_filename_v1';

const PICKER_IDS: Record<FilePickerCategory, string> = {
  json: 'faceplate-json',
  export: 'faceplate-export',
};

const cachedHandles: Partial<Record<FilePickerCategory, PersistedFileHandle>> = {};
let preloadPromise: Promise<void> | null = null;

function openHandlesDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('IndexedDB open error'));
  });
}

async function readHandleFromDb(key: FilePickerCategory): Promise<PersistedFileHandle | null> {
  try {
    const db = await openHandlesDb();
    return await new Promise<PersistedFileHandle | null>((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(key);
      req.onsuccess = () => {
        resolve((req.result as PersistedFileHandle | undefined) ?? null);
      };
      req.onerror = () => resolve(null);
      tx.oncomplete = () => db.close();
      tx.onerror = () => db.close();
    });
  } catch {
    return null;
  }
}

async function saveHandleToDb(key: FilePickerCategory, handle: PersistedFileHandle): Promise<void> {
  cachedHandles[key] = handle;
  try {
    const db = await openHandlesDb();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(handle, key);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    });
  } catch {
    // Ignore persistence failures (private mode, quota, etc.)
  }
}

/**
 * Précharge en mémoire les derniers FileSystemFileHandle depuis IndexedDB
 * pour pouvoir appeler showSaveFilePicker / showOpenFilePicker de façon synchrone
 * dans les clics utilisateur (sans perdre la user activation).
 */
export function preloadFileHandles(): Promise<void> {
  if (!preloadPromise) {
    preloadPromise = (async () => {
      const [jsonHandle, exportHandle] = await Promise.all([
        readHandleFromDb('json'),
        readHandleFromDb('export'),
      ]);
      if (jsonHandle) cachedHandles.json = jsonHandle;
      if (exportHandle) cachedHandles.export = exportHandle;
    })();
  }
  return preloadPromise;
}

export function isSavePickerSupported(): boolean {
  return typeof window !== 'undefined' && typeof (window as WindowWithFilePickers).showSaveFilePicker === 'function';
}

export function isOpenPickerSupported(): boolean {
  return typeof window !== 'undefined' && typeof (window as WindowWithFilePickers).showOpenFilePicker === 'function';
}

export function getLastLibraryFilename(): string {
  try {
    const saved = localStorage.getItem(LAST_LIBRARY_FILENAME_KEY)?.trim();
    if (saved && saved.toLowerCase().endsWith('.json')) {
      return saved;
    }
  } catch {
    // ignore storage error
  }
  return 'faceplates-library.json';
}

export function setLastLibraryFilename(name: string): void {
  const trimmed = name.trim();
  if (!trimmed) return;
  try {
    localStorage.setItem(LAST_LIBRARY_FILENAME_KEY, trimmed);
  } catch {
    // ignore storage error
  }
}

function getPreferredStartIn(category: FilePickerCategory): PersistedFileHandle | undefined {
  if (category === 'json') {
    return cachedHandles.json ?? cachedHandles.export;
  }
  return cachedHandles.export ?? cachedHandles.json;
}

function isAbortError(err: unknown): boolean {
  return (
    err instanceof DOMException
      ? err.name === 'AbortError'
      : typeof err === 'object' && err !== null && (err as { name?: string }).name === 'AbortError'
  );
}

export function fallbackTriggerDownload(data: Uint8Array | string, filename: string, mime: string): void {
  const blob =
    typeof data === 'string'
      ? new Blob([data], { type: mime })
      : new Blob([data.slice()], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export interface PickSaveTargetOptions {
  category: FilePickerCategory;
  suggestedName: string;
  types?: FilePickerAcceptType[];
}

export type PickSaveTargetResult =
  | { status: 'picked'; handle: PersistedFileHandle; category: FilePickerCategory }
  | { status: 'cancelled' }
  | { status: 'fallback' };

/**
 * Ouvre immédiatement le sélecteur "Enregistrer sous" (synchrone dans le geste utilisateur),
 * pré-positionné sur le dernier dossier utilisé pour cette catégorie.
 */
export async function pickSaveTarget(options: PickSaveTargetOptions): Promise<PickSaveTargetResult> {
  const win = window as WindowWithFilePickers;
  if (typeof win.showSaveFilePicker !== 'function') {
    return { status: 'fallback' };
  }

  const baseOptions: ShowSaveFilePickerOptionsLike = {
    id: PICKER_IDS[options.category],
    suggestedName: options.suggestedName,
    types: options.types,
  };

  const startIn = getPreferredStartIn(options.category);

  try {
    const handle = await win.showSaveFilePicker(
      startIn ? { ...baseOptions, startIn } : baseOptions
    );
    return { status: 'picked', handle, category: options.category };
  } catch (err) {
    if (isAbortError(err)) {
      return { status: 'cancelled' };
    }
    // 1er repli : si le dossier mémorisé n'existe plus ou n'est plus valide, on retente sans startIn
    if (startIn) {
      try {
        const handle = await win.showSaveFilePicker(baseOptions);
        return { status: 'picked', handle, category: options.category };
      } catch (retryErr) {
        if (isAbortError(retryErr)) {
          return { status: 'cancelled' };
        }
      }
    }
    // 2e repli : si un filtre MIME a été refusé par le navigateur, on retente sans types
    if (options.types) {
      try {
        const minimalOptions: ShowSaveFilePickerOptionsLike = {
          id: PICKER_IDS[options.category],
          suggestedName: options.suggestedName,
        };
        const handle = await win.showSaveFilePicker(
          startIn ? { ...minimalOptions, startIn } : minimalOptions
        );
        return { status: 'picked', handle, category: options.category };
      } catch (retryErr) {
        if (isAbortError(retryErr)) {
          return { status: 'cancelled' };
        }
      }
    }
    return { status: 'fallback' };
  }
}

export async function writeDataToPickedHandle(
  handle: PersistedFileHandle,
  category: FilePickerCategory,
  data: Uint8Array | string,
  mime: string
): Promise<void> {
  const blob =
    typeof data === 'string'
      ? new Blob([data], { type: mime })
      : new Blob([data.slice()], { type: mime });
  const writable = await handle.createWritable();
  try {
    await writable.write(blob);
  } finally {
    await writable.close();
  }
  await saveHandleToDb(category, handle);
}

export type SaveFileResult =
  | { status: 'saved'; filename: string }
  | { status: 'cancelled' };

/**
 * Enregistre un fichier via showSaveFilePicker (avec mémorisation du dossier dans IndexedDB)
 * ou retombe sur un téléchargement classique <a download>.
 */
export async function saveFileWithPersistence(
  data: Uint8Array | string,
  filename: string,
  mime: string,
  options: {
    category: FilePickerCategory;
    types?: FilePickerAcceptType[];
    rememberAsLibraryFilename?: boolean;
  }
): Promise<SaveFileResult> {
  const picked = await pickSaveTarget({
    category: options.category,
    suggestedName: filename,
    types: options.types,
  });

  if (picked.status === 'cancelled') {
    return { status: 'cancelled' };
  }

  if (picked.status === 'picked') {
    await writeDataToPickedHandle(picked.handle, picked.category, data, mime);
    if (options.rememberAsLibraryFilename) {
      setLastLibraryFilename(picked.handle.name);
    }
    return { status: 'saved', filename: picked.handle.name };
  }

  fallbackTriggerDownload(data, filename, mime);
  return { status: 'saved', filename };
}

export type OpenJsonFileResult =
  | { status: 'opened'; text: string; filename: string }
  | { status: 'cancelled' }
  | { status: 'fallback' };

const JSON_FILE_TYPES: FilePickerAcceptType[] = [
  {
    description: 'JSON (*.json)',
    accept: { 'application/json': ['.json'] },
  },
];

/**
 * Ouvre un fichier .json via showOpenFilePicker en repartant du dernier dossier JSON utilisé,
 * puis mémorise le nouveau handle dans IndexedDB.
 */
export async function openJsonFileWithPersistence(): Promise<OpenJsonFileResult> {
  const win = window as WindowWithFilePickers;
  if (typeof win.showOpenFilePicker !== 'function') {
    return { status: 'fallback' };
  }

  const baseOptions: ShowOpenFilePickerOptionsLike = {
    id: PICKER_IDS.json,
    multiple: false,
    types: JSON_FILE_TYPES,
  };

  const startIn = getPreferredStartIn('json');
  let handles: PersistedFileHandle[] | null = null;

  try {
    handles = await win.showOpenFilePicker(
      startIn ? { ...baseOptions, startIn } : baseOptions
    );
  } catch (err) {
    if (isAbortError(err)) {
      return { status: 'cancelled' };
    }
    if (startIn) {
      try {
        handles = await win.showOpenFilePicker(baseOptions);
      } catch (retryErr) {
        if (isAbortError(retryErr)) {
          return { status: 'cancelled' };
        }
      }
    }
  }

  if (!handles || handles.length === 0) {
    return { status: 'fallback' };
  }

  const handle = handles[0];
  const file = await handle.getFile();
  const text = await file.text();
  await saveHandleToDb('json', handle);
  return { status: 'opened', text, filename: file.name || handle.name };
}

export const FILE_PICKER_TYPES = {
  json: JSON_FILE_TYPES,
  threemf: [
    {
      description: '3MF 3D Manufacturing Format (*.3mf)',
      accept: { 'model/3mf': ['.3mf'] },
    },
  ] as FilePickerAcceptType[],
  stl: [
    {
      description: 'STL 3D Mesh (*.stl)',
      accept: { 'model/stl': ['.stl'] },
    },
  ] as FilePickerAcceptType[],
  zip: [
    {
      description: 'ZIP Archive (*.zip)',
      accept: { 'application/zip': ['.zip'] },
    },
  ] as FilePickerAcceptType[],
  svg: [
    {
      description: 'SVG Vector Image (*.svg)',
      accept: { 'image/svg+xml': ['.svg'] },
    },
  ] as FilePickerAcceptType[],
  dxf: [
    {
      description: 'DXF CAD Drawing (*.dxf)',
      accept: { 'application/dxf': ['.dxf'] },
    },
  ] as FilePickerAcceptType[],
};
