import { CrashRecoverySnapshot, PhotoDocument } from '../types/editor';

export const BLOB_TOKEN_PREFIX = 'pmblob://';
export const MAX_DEDUP_HISTORY_ENTRIES = 50;
const CRASH_RECOVERY_KEY = 'photomaster_crash_recovery_v1';

const memoryBlobStore = new Map<string, string>();
let memoryCrashSnapshot: CrashRecoverySnapshot | null = null;
let cachedOpfsDir: FileSystemDirectoryHandle | null = null;
let opfsDisabled = false;

export interface OpfsStorageStats {
  backend: 'opfs' | 'indexeddb-memory';
  cachedBlobs: number;
  deduplicatedRefsSaved: number;
}

let deduplicatedRefsSavedCount = 0;

/**
 * Deterministic 64-bit FNV-1a hex digest for fast synchronous content-addressable blob hashing.
 */
export function hashDataUrlContent(dataUrl: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < dataUrl.length; i++) {
    const ch = dataUrl.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193) >>> 0;
    h2 ^= (ch + i) & 0xff;
    h2 = Math.imul(h2, 0x85ebca6b) >>> 0;
  }
  return `${h1.toString(16).padStart(8, '0')}${h2.toString(16).padStart(8, '0')}_${dataUrl.length.toString(16)}`;
}

export function isBlobToken(val: string | undefined | null): val is string {
  return typeof val === 'string' && val.startsWith(BLOB_TOKEN_PREFIX);
}

async function getOpfsBlobDirectory(): Promise<FileSystemDirectoryHandle | null> {
  if (opfsDisabled || typeof navigator === 'undefined' || !navigator.storage?.getDirectory) {
    return null;
  }
  if (cachedOpfsDir) return cachedOpfsDir;
  try {
    const root = await navigator.storage.getDirectory();
    cachedOpfsDir = await root.getDirectoryHandle('pm_blobs_v1', { create: true });
    return cachedOpfsDir;
  } catch {
    opfsDisabled = true;
    return null;
  }
}

export async function putContentAddressedBlob(dataUrl: string): Promise<string> {
  if (!dataUrl || dataUrl.length < 128 || isBlobToken(dataUrl)) return dataUrl;
  const hash = hashDataUrlContent(dataUrl);
  const token = `${BLOB_TOKEN_PREFIX}${hash}`;

  if (memoryBlobStore.has(hash)) {
    deduplicatedRefsSavedCount++;
    return token;
  }

  memoryBlobStore.set(hash, dataUrl);

  const dir = await getOpfsBlobDirectory();
  if (dir) {
    try {
      const fh = await dir.getFileHandle(`${hash}.txt`, { create: true });
      const writable = await fh.createWritable();
      await writable.write(dataUrl);
      await writable.close();
    } catch {
      // Keep memory/IDB store intact if OPFS write is restricted in headless sandboxes
    }
  }
  return token;
}

export async function resolveContentAddressedBlob(tokenOrDataUrl: string): Promise<string> {
  if (!isBlobToken(tokenOrDataUrl)) return tokenOrDataUrl;
  const hash = tokenOrDataUrl.slice(BLOB_TOKEN_PREFIX.length);
  const mem = memoryBlobStore.get(hash);
  if (mem) return mem;

  const dir = await getOpfsBlobDirectory();
  if (dir) {
    try {
      const fh = await dir.getFileHandle(`${hash}.txt`);
      const file = await fh.getFile();
      const text = await file.text();
      if (text) {
        memoryBlobStore.set(hash, text);
        return text;
      }
    } catch {
      // Fall through if missing
    }
  }
  return tokenOrDataUrl;
}

/**
 * Replaces duplicate image DataURLs across the active document + up to 50 history states with compact
 * content-addressed `pmblob://` references backed by OPFS.
 */
export async function dehydrateDocumentWithOpfs(doc: PhotoDocument): Promise<PhotoDocument> {
  const seenInDoc = new Set<string>();
  const dehydrate = async (val?: string): Promise<string | undefined> => {
    if (!val || val.length < 128) return val;
    if (seenInDoc.has(val)) {
      deduplicatedRefsSavedCount++;
    } else {
      seenInDoc.add(val);
    }
    return putContentAddressedBlob(val);
  };

  const historySlice = doc.history.slice(-MAX_DEDUP_HISTORY_ENTRIES);
  const historyOffset = Math.max(0, doc.history.length - historySlice.length);

  const dehydratedLayers = await Promise.all(
    doc.layers.map(async (layer) => ({
      ...layer,
      rasterDataUrl: await dehydrate(layer.rasterDataUrl),
      maskDataUrl: await dehydrate(layer.maskDataUrl),
      smartOriginalDataUrl: await dehydrate(layer.smartOriginalDataUrl),
    }))
  );

  const dehydratedHistory = await Promise.all(
    historySlice.map(async (entry) => ({
      ...entry,
      layers: await Promise.all(
        entry.layers.map(async (l) => ({
          ...l,
          rasterDataUrl: await dehydrate(l.rasterDataUrl),
          maskDataUrl: await dehydrate(l.maskDataUrl),
          smartOriginalDataUrl: await dehydrate(l.smartOriginalDataUrl),
        }))
      ),
    }))
  );

  return {
    ...doc,
    originalDataUrl: (await dehydrate(doc.originalDataUrl)) ?? doc.originalDataUrl,
    layers: dehydratedLayers,
    history: dehydratedHistory,
    historyIndex: Math.max(0, Math.min(dehydratedHistory.length - 1, doc.historyIndex - historyOffset)),
  };
}

/**
 * Restores `pmblob://` tokens in a persisted PhotoDocument back to live base64 data URLs.
 */
export async function hydrateDocumentFromOpfs(doc: PhotoDocument): Promise<PhotoDocument> {
  const resolveOpt = async (val?: string) => (val && isBlobToken(val) ? resolveContentAddressedBlob(val) : val);

  const hydratedLayers = await Promise.all(
    doc.layers.map(async (layer) => ({
      ...layer,
      rasterDataUrl: await resolveOpt(layer.rasterDataUrl),
      maskDataUrl: await resolveOpt(layer.maskDataUrl),
      smartOriginalDataUrl: await resolveOpt(layer.smartOriginalDataUrl),
    }))
  );

  const hydratedHistory = await Promise.all(
    (doc.history ?? []).map(async (entry) => ({
      ...entry,
      layers: await Promise.all(
        entry.layers.map(async (l) => ({
          ...l,
          rasterDataUrl: await resolveOpt(l.rasterDataUrl),
          maskDataUrl: await resolveOpt(l.maskDataUrl),
          smartOriginalDataUrl: await resolveOpt(l.smartOriginalDataUrl),
        }))
      ),
    }))
  );

  return {
    ...doc,
    originalDataUrl: (await resolveOpt(doc.originalDataUrl)) ?? doc.originalDataUrl,
    layers: hydratedLayers,
    history: hydratedHistory,
  };
}

export function getOpfsStorageStats(): OpfsStorageStats {
  return {
    backend: cachedOpfsDir && !opfsDisabled ? 'opfs' : 'indexeddb-memory',
    cachedBlobs: memoryBlobStore.size,
    deduplicatedRefsSaved: deduplicatedRefsSavedCount,
  };
}

/**
 * Persists a local crash-recovery snapshot into OPFS (+ localStorage index fallback).
 */
export async function saveCrashRecoverySnapshot(doc: PhotoDocument): Promise<CrashRecoverySnapshot> {
  const dehydrated = await dehydrateDocumentWithOpfs({
    ...doc,
    history: doc.history.slice(-12),
  });
  const snapshot: CrashRecoverySnapshot = {
    savedAt: Date.now(),
    docId: doc.id,
    docName: doc.name,
    document: dehydrated,
  };
  memoryCrashSnapshot = snapshot;

  const dir = await getOpfsBlobDirectory();
  if (dir) {
    try {
      const fh = await dir.getFileHandle('crash_recovery.json', { create: true });
      const writable = await fh.createWritable();
      await writable.write(JSON.stringify(snapshot));
      await writable.close();
    } catch {
      // Fallback below
    }
  }

  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(CRASH_RECOVERY_KEY, JSON.stringify(snapshot));
    }
  } catch {
    // Ignore localStorage quota overflow when OPFS holds full snapshot
  }
  return snapshot;
}

export async function loadCrashRecoverySnapshot(): Promise<CrashRecoverySnapshot | null> {
  const dir = await getOpfsBlobDirectory();
  if (dir) {
    try {
      const fh = await dir.getFileHandle('crash_recovery.json');
      const file = await fh.getFile();
      const raw = await file.text();
      if (raw) {
        const parsed = JSON.parse(raw) as CrashRecoverySnapshot;
        if (parsed?.document) {
          return { ...parsed, document: await hydrateDocumentFromOpfs(parsed.document) };
        }
      }
    } catch {
      // Fall through to localStorage / memory
    }
  }

  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const raw = window.localStorage.getItem(CRASH_RECOVERY_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as CrashRecoverySnapshot;
        if (parsed?.document) {
          return { ...parsed, document: await hydrateDocumentFromOpfs(parsed.document) };
        }
      }
    }
  } catch {
    // Ignore malformed JSON
  }

  if (memoryCrashSnapshot) {
    return {
      ...memoryCrashSnapshot,
      document: await hydrateDocumentFromOpfs(memoryCrashSnapshot.document),
    };
  }
  return null;
}

export async function clearCrashRecoverySnapshot(): Promise<void> {
  memoryCrashSnapshot = null;
  const dir = await getOpfsBlobDirectory();
  if (dir) {
    try {
      await dir.removeEntry('crash_recovery.json');
    } catch {
      // Ignore if absent
    }
  }
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.removeItem(CRASH_RECOVERY_KEY);
    }
  } catch {
    // Ignore
  }
}
