/**
 * Binary OPFS History Store
 * Stores large pixel history snapshots as raw binary blobs (Uint8Array / ArrayBuffer)
 * inside Origin Private File System with an automatic LRU memory fallback for browsers
 * or headless environments without OPFS access.
 */

export interface BinarySnapshotMeta {
  id: string;
  docId: string;
  label: string;
  width: number;
  height: number;
  byteLength: number;
  storage: 'opfs' | 'memory';
  createdAt: number;
}

export interface BinaryHistoryStats {
  snapshotCount: number;
  totalBytes: number;
  opfsAvailable: boolean;
  maxMemoryBytes: number;
  memoryBytesUsed: number;
}

const OPFS_HISTORY_DIR = 'photomaster-binary-history';
const DEFAULT_MAX_MEMORY_BYTES = 48 * 1024 * 1024; // 48 MB memory fallback budget

const memorySnapshots = new Map<string, Uint8Array>();
const snapshotMetaIndex = new Map<string, BinarySnapshotMeta>();
let maxMemoryBytesBudget = DEFAULT_MAX_MEMORY_BYTES;

function isOpfsAvailable(): boolean {
  return (
    typeof navigator !== 'undefined' &&
    Boolean(navigator.storage) &&
    typeof navigator.storage.getDirectory === 'function'
  );
}

async function getHistoryDir(): Promise<FileSystemDirectoryHandle | null> {
  if (!isOpfsAvailable()) return null;
  try {
    const root = await navigator.storage.getDirectory();
    return await root.getDirectoryHandle(OPFS_HISTORY_DIR, { create: true });
  } catch {
    return null;
  }
}

function getMemoryBytesUsed(): number {
  let total = 0;
  for (const buf of memorySnapshots.values()) {
    total += buf.byteLength;
  }
  return total;
}

function enforceMemoryBudget(): void {
  while (getMemoryBytesUsed() > maxMemoryBytesBudget && memorySnapshots.size > 0) {
    const oldestKey = memorySnapshots.keys().next().value;
    if (!oldestKey) break;
    memorySnapshots.delete(oldestKey);
    const meta = snapshotMetaIndex.get(oldestKey);
    if (meta && meta.storage === 'memory') {
      snapshotMetaIndex.delete(oldestKey);
    }
  }
}

export function setBinaryHistoryMemoryBudget(bytes: number): void {
  maxMemoryBytesBudget = Math.max(1024 * 1024, Math.round(bytes));
  enforceMemoryBudget();
}

export async function putBinaryHistorySnapshot(
  id: string,
  docId: string,
  label: string,
  width: number,
  height: number,
  rgbaBytes: Uint8ClampedArray | Uint8Array
): Promise<BinarySnapshotMeta> {
  const backing = new ArrayBuffer(rgbaBytes.byteLength);
  const safeBytes = new Uint8Array(backing);
  safeBytes.set(rgbaBytes);
  const dir = await getHistoryDir();

  if (dir) {
    try {
      const safeName = `${id.replace(/[^a-zA-Z0-9_-]/g, '_')}.bin`;
      const fh = await dir.getFileHandle(safeName, { create: true });
      const writable = await fh.createWritable();
      await writable.write(safeBytes);
      await writable.close();
      const meta: BinarySnapshotMeta = {
        id,
        docId,
        label,
        width,
        height,
        byteLength: safeBytes.byteLength,
        storage: 'opfs',
        createdAt: Date.now(),
      };
      snapshotMetaIndex.set(id, meta);
      return meta;
    } catch {
      // Fall back to bounded LRU memory store below
    }
  }

  // LRU memory fallback
  if (memorySnapshots.has(id)) memorySnapshots.delete(id);
  memorySnapshots.set(id, safeBytes);
  const meta: BinarySnapshotMeta = {
    id,
    docId,
    label,
    width,
    height,
    byteLength: safeBytes.byteLength,
    storage: 'memory',
    createdAt: Date.now(),
  };
  snapshotMetaIndex.set(id, meta);
  enforceMemoryBudget();
  return meta;
}

export async function getBinaryHistorySnapshot(id: string): Promise<Uint8ClampedArray | null> {
  const meta = snapshotMetaIndex.get(id);
  if (!meta) return null;

  if (meta.storage === 'opfs') {
    const dir = await getHistoryDir();
    if (dir) {
      try {
        const safeName = `${id.replace(/[^a-zA-Z0-9_-]/g, '_')}.bin`;
        const fh = await dir.getFileHandle(safeName);
        const file = await fh.getFile();
        const ab = await file.arrayBuffer();
        return new Uint8ClampedArray(ab);
      } catch {
        return null;
      }
    }
  }

  const mem = memorySnapshots.get(id);
  if (!mem) return null;
  // Refresh LRU recency
  memorySnapshots.delete(id);
  memorySnapshots.set(id, mem);
  return new Uint8ClampedArray(mem);
}

export async function deleteBinaryHistorySnapshot(id: string): Promise<void> {
  const meta = snapshotMetaIndex.get(id);
  snapshotMetaIndex.delete(id);
  memorySnapshots.delete(id);

  if (meta?.storage === 'opfs') {
    const dir = await getHistoryDir();
    if (dir) {
      try {
        const safeName = `${id.replace(/[^a-zA-Z0-9_-]/g, '_')}.bin`;
        await dir.removeEntry(safeName);
      } catch {
        // Ignore missing entry
      }
    }
  }
}

export async function clearBinaryHistoryForDoc(docId: string): Promise<void> {
  const ids = Array.from(snapshotMetaIndex.values())
    .filter((m) => m.docId === docId)
    .map((m) => m.id);
  for (const id of ids) {
    await deleteBinaryHistorySnapshot(id);
  }
}

export function getBinaryHistoryStats(): BinaryHistoryStats {
  let totalBytes = 0;
  for (const meta of snapshotMetaIndex.values()) {
    totalBytes += meta.byteLength;
  }
  return {
    snapshotCount: snapshotMetaIndex.size,
    totalBytes,
    opfsAvailable: isOpfsAvailable(),
    maxMemoryBytes: maxMemoryBytesBudget,
    memoryBytesUsed: getMemoryBytesUsed(),
  };
}

export function listBinaryHistorySnapshots(docId?: string): BinarySnapshotMeta[] {
  const all = Array.from(snapshotMetaIndex.values());
  return (docId ? all.filter((m) => m.docId === docId) : all).sort(
    (a, b) => a.createdAt - b.createdAt
  );
}
