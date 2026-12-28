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

export interface BinaryDirtyPatch {
  x: number;
  y: number;
  width: number;
  height: number;
  fullWidth: number;
  fullHeight: number;
  /** Tightly packed RGBA bytes for the modified bounding rectangle only. */
  patchBytes: Uint8ClampedArray;
  /** Byte ratio compared to storing a full RGBA frame (0..1). */
  compressionRatio: number;
}

/**
 * Computes the minimal axis-aligned RGBA rectangle that differs between
 * `prevRgba` and `nextRgba`. Returns null when buffers are byte-identical.
 */
export function computeRgbaDirtyPatch(
  prevRgba: Uint8ClampedArray | Uint8Array,
  nextRgba: Uint8ClampedArray | Uint8Array,
  width: number,
  height: number
): BinaryDirtyPatch | null {
  const safeW = Math.max(0, Math.round(width));
  const safeH = Math.max(0, Math.round(height));
  const expectedLen = safeW * safeH * 4;
  if (expectedLen === 0 || prevRgba.byteLength !== expectedLen || nextRgba.byteLength !== expectedLen) {
    return null;
  }

  let minX = safeW;
  let minY = safeH;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < safeH; y++) {
    const rowStart = y * safeW * 4;
    for (let x = 0; x < safeW; x++) {
      const i = rowStart + x * 4;
      if (
        prevRgba[i] !== nextRgba[i] ||
        prevRgba[i + 1] !== nextRgba[i + 1] ||
        prevRgba[i + 2] !== nextRgba[i + 2] ||
        prevRgba[i + 3] !== nextRgba[i + 3]
      ) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX < minX || maxY < minY) return null;

  const patchW = maxX - minX + 1;
  const patchH = maxY - minY + 1;
  const patchBytes = new Uint8ClampedArray(patchW * patchH * 4);
  for (let row = 0; row < patchH; row++) {
    const srcOffset = ((minY + row) * safeW + minX) * 4;
    const dstOffset = row * patchW * 4;
    patchBytes.set(nextRgba.subarray(srcOffset, srcOffset + patchW * 4), dstOffset);
  }

  return {
    x: minX,
    y: minY,
    width: patchW,
    height: patchH,
    fullWidth: safeW,
    fullHeight: safeH,
    patchBytes,
    compressionRatio: patchBytes.byteLength / expectedLen,
  };
}

/**
 * Applies a dirty-rect patch onto a copy of `baseRgba`, producing the exact
 * reconstructed frame without mutating the source buffer.
 */
export function reconstructBinarySnapshot(
  baseRgba: Uint8ClampedArray | Uint8Array,
  patch: BinaryDirtyPatch
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(baseRgba.byteLength);
  out.set(baseRgba);
  const { x, y, width, height, fullWidth, patchBytes } = patch;
  for (let row = 0; row < height; row++) {
    const dstOffset = ((y + row) * fullWidth + x) * 4;
    const srcOffset = row * width * 4;
    out.set(patchBytes.subarray(srcOffset, srcOffset + width * 4), dstOffset);
  }
  return out;
}

/**
 * Stores only the changed bounding rectangle in OPFS/memory when smaller than
 * 85% of the full frame, drastically reducing RAM/disk usage for brush, clone,
 * dodge/burn, and local retouch history steps.
 */
export async function putBinaryHistoryDelta(
  id: string,
  docId: string,
  label: string,
  width: number,
  height: number,
  prevRgba: Uint8ClampedArray | Uint8Array,
  nextRgba: Uint8ClampedArray | Uint8Array
): Promise<{ meta: BinarySnapshotMeta; patch: BinaryDirtyPatch | null; storedAsDelta: boolean }> {
  const patch = computeRgbaDirtyPatch(prevRgba, nextRgba, width, height);
  if (patch && patch.compressionRatio < 0.85) {
    const meta = await putBinaryHistorySnapshot(
      id,
      docId,
      `${label} (delta)`,
      patch.width,
      patch.height,
      patch.patchBytes
    );
    return { meta, patch, storedAsDelta: true };
  }
  const meta = await putBinaryHistorySnapshot(id, docId, label, width, height, nextRgba);
  return { meta, patch, storedAsDelta: false };
}

