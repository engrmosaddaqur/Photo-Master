import {
  BinaryDirtyPatch,
  getBinaryHistorySnapshot,
  putBinaryHistoryDelta,
  reconstructBinarySnapshot,
} from '../services/binaryHistoryStore';

interface CachedFrame {
  width: number;
  height: number;
  rgba: Uint8ClampedArray;
}

interface StoredDeltaRecord {
  snapshotId: string;
  label: string;
  width: number;
  height: number;
  patch: Omit<BinaryDirtyPatch, 'patchBytes'> | null;
  storedAsDelta: boolean;
}

const previousFrameByLayer = new Map<string, CachedFrame>();
const deltaStacksByLayer = new Map<string, { entries: StoredDeltaRecord[]; cursor: number }>();
const MAX_CACHED_FRAMES = 6;
const MAX_DELTA_STEPS = 40;

/**
 * Records a compact OPFS/LRU binary delta snapshot for a raster layer edit.
 * Stores only the modified bounding rectangle when smaller than 85% of the
 * full frame, keeping RAM/disk pressure low during rapid brush, clone, heal,
 * eraser, and dodge/burn strokes.
 */
export async function recordRasterLayerDelta(
  docId: string,
  layerId: string,
  label: string,
  canvas: HTMLCanvasElement
): Promise<{ storedAsDelta: boolean; byteLength: number } | null> {
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx || canvas.width <= 0 || canvas.height <= 0) return null;

  let nextRgba: Uint8ClampedArray;
  try {
    nextRgba = new Uint8ClampedArray(ctx.getImageData(0, 0, canvas.width, canvas.height).data);
  } catch {
    return null;
  }

  const key = `${docId}:${layerId}`;
  const prev = previousFrameByLayer.get(key);
  const stepId = `raster-${docId}-${layerId}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

  let res: Awaited<ReturnType<typeof putBinaryHistoryDelta>>;
  if (prev && prev.width === canvas.width && prev.height === canvas.height) {
    res = await putBinaryHistoryDelta(
      stepId,
      docId,
      label,
      canvas.width,
      canvas.height,
      prev.rgba,
      nextRgba
    );
  } else {
    res = await putBinaryHistoryDelta(
      stepId,
      docId,
      label,
      canvas.width,
      canvas.height,
      nextRgba,
      nextRgba
    );
  }

  const stack = deltaStacksByLayer.get(key) ?? { entries: [], cursor: -1 };
  const truncated = stack.entries.slice(0, stack.cursor + 1);
  truncated.push({
    snapshotId: stepId,
    label,
    width: canvas.width,
    height: canvas.height,
    patch: res.patch
      ? {
          x: res.patch.x,
          y: res.patch.y,
          width: res.patch.width,
          height: res.patch.height,
          fullWidth: res.patch.fullWidth,
          fullHeight: res.patch.fullHeight,
          compressionRatio: res.patch.compressionRatio,
        }
      : null,
    storedAsDelta: res.storedAsDelta,
  });
  while (truncated.length > MAX_DELTA_STEPS) truncated.shift();
  deltaStacksByLayer.set(key, { entries: truncated, cursor: truncated.length - 1 });

  updateFrameCache(key, canvas.width, canvas.height, nextRgba);
  return { storedAsDelta: res.storedAsDelta, byteLength: res.meta.byteLength };
}

/**
 * Reconstructs the exact RGBA buffer for the given delta history record index
 * (for low-memory raster undo/redo without keeping full base64 PNG strings).
 */
export async function reconstructRasterHistoryAtCursor(
  docId: string,
  layerId: string,
  targetCursor: number
): Promise<{ width: number; height: number; rgba: Uint8ClampedArray } | null> {
  const key = `${docId}:${layerId}`;
  const stack = deltaStacksByLayer.get(key);
  if (!stack || stack.entries.length === 0) return null;
  const clamped = Math.max(0, Math.min(stack.entries.length - 1, targetCursor));

  // Find latest full snapshot at or before targetCursor
  let baseIdx = 0;
  for (let i = clamped; i >= 0; i--) {
    if (!stack.entries[i].storedAsDelta) {
      baseIdx = i;
      break;
    }
  }

  const baseEntry = stack.entries[baseIdx];
  const baseBytes = await getBinaryHistorySnapshot(baseEntry.snapshotId);
  if (!baseBytes) return null;

  let working: Uint8ClampedArray = new Uint8ClampedArray(baseBytes);
  for (let i = baseIdx + 1; i <= clamped; i++) {
    const entry = stack.entries[i];
    const bytes = await getBinaryHistorySnapshot(entry.snapshotId);
    if (!bytes) continue;
    if (entry.storedAsDelta && entry.patch) {
      working = new Uint8ClampedArray(
        reconstructBinarySnapshot(working, { ...entry.patch, patchBytes: bytes })
      );
    } else {
      working = new Uint8ClampedArray(bytes);
    }
  }

  stack.cursor = clamped;
  const target = stack.entries[clamped];
  updateFrameCache(key, target.width, target.height, working);
  return { width: target.width, height: target.height, rgba: working };
}

export function getRasterDeltaStackInfo(
  docId: string,
  layerId: string
): { count: number; cursor: number; canUndo: boolean; canRedo: boolean } {
  const stack = deltaStacksByLayer.get(`${docId}:${layerId}`);
  if (!stack) return { count: 0, cursor: -1, canUndo: false, canRedo: false };
  return {
    count: stack.entries.length,
    cursor: stack.cursor,
    canUndo: stack.cursor > 0,
    canRedo: stack.cursor < stack.entries.length - 1,
  };
}

function updateFrameCache(key: string, width: number, height: number, rgba: Uint8ClampedArray): void {
  if (previousFrameByLayer.has(key)) previousFrameByLayer.delete(key);
  previousFrameByLayer.set(key, { width, height, rgba });
  while (previousFrameByLayer.size > MAX_CACHED_FRAMES) {
    const oldest = previousFrameByLayer.keys().next().value;
    if (!oldest) break;
    previousFrameByLayer.delete(oldest);
  }
}

export function clearRasterDeltaCache(docId?: string): void {
  if (!docId) {
    previousFrameByLayer.clear();
    deltaStacksByLayer.clear();
    return;
  }
  const prefix = `${docId}:`;
  for (const key of Array.from(previousFrameByLayer.keys())) {
    if (key.startsWith(prefix)) previousFrameByLayer.delete(key);
  }
  for (const key of Array.from(deltaStacksByLayer.keys())) {
    if (key.startsWith(prefix)) deltaStacksByLayer.delete(key);
  }
}
