import { PhotoDocument, PresetDefinition } from '../types/editor';
import { dehydrateDocumentWithOpfs, hydrateDocumentFromOpfs } from './opfsStorage';
import { readSafeStorageJson, writeSafeStorageJson, writeSafeStorageString } from './safeStorage';

const DB_NAME = 'photo_master_db';
const DB_VERSION = 1;
const STORE_PROJECTS = 'projects';
const STORE_META = 'meta';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_PROJECTS)) {
        db.createObjectStore(STORE_PROJECTS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_META)) {
        db.createObjectStore(STORE_META, { keyPath: 'key' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveProjectToDb(doc: PhotoDocument): Promise<void> {
  try {
    const compactDoc = await dehydrateDocumentWithOpfs(doc);
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_PROJECTS, 'readwrite');
      tx.objectStore(STORE_PROJECTS).put(compactDoc);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Fallback silent in test/non-IDB environments
  }
}

export async function loadAllProjectsFromDb(): Promise<PhotoDocument[]> {
  try {
    const db = await openDb();
    const rawRows = await new Promise<PhotoDocument[]>((resolve, reject) => {
      const tx = db.transaction(STORE_PROJECTS, 'readonly');
      const req = tx.objectStore(STORE_PROJECTS).getAll();
      req.onsuccess = () => {
        const rows = (req.result as PhotoDocument[]) ?? [];
        rows.sort((a, b) => b.updatedAt - a.updatedAt);
        resolve(rows);
      };
      req.onerror = () => reject(req.error);
    });
    return await Promise.all(rawRows.map((row) => hydrateDocumentFromOpfs(row)));
  } catch {
    return [];
  }
}

export async function deleteProjectFromDb(id: string): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_PROJECTS, 'readwrite');
      tx.objectStore(STORE_PROJECTS).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // ignore
  }
}

const MEMORY_META_FALLBACK = new Map<string, string>();

export async function saveMetaValue<T>(key: string, value: T): Promise<void> {
  const serialized = JSON.stringify(value);
  MEMORY_META_FALLBACK.set(key, serialized);
  writeSafeStorageString(`pm_${key}`, serialized);
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_META, 'readwrite');
      tx.objectStore(STORE_META).put({ key, value });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // ignore
  }
}

export function loadLocalMeta<T>(key: string, fallback: T): T {
  const sentinel = Symbol('missing');
  const stored = readSafeStorageJson<T | typeof sentinel>(`pm_${key}`, sentinel);
  if (stored !== sentinel) return stored;
  const mem = MEMORY_META_FALLBACK.get(key);
  if (mem !== undefined) {
    try {
      return JSON.parse(mem) as T;
    } catch {
      return fallback;
    }
  }
  return fallback;
}

export function saveCustomPresetsLocal(presets: PresetDefinition[]): void {
  writeSafeStorageJson('pm_custom_presets', presets);
}

export function loadCustomPresetsLocal(): PresetDefinition[] {
  return loadLocalMeta<PresetDefinition[]>('custom_presets', []);
}
