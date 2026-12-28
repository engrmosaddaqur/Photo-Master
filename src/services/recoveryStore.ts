import { CropRect, LayerItem, PresetParameters, TransformParams } from '../types/editor';

export const RECOVERY_STORAGE_KEY = 'photomaster_recovery_checkpoints_v1';
export const MAX_RECOVERY_CHECKPOINTS = 5;

export interface RecoveryCheckpoint {
  id: string;
  docId: string;
  docName: string;
  savedAt: string;
  layerCount: number;
  width: number;
  height: number;
  activePresetId: string | null;
  presetIntensity: number;
  manualAdjustments: Partial<PresetParameters>;
  crop: CropRect | null;
  transform: TransformParams;
  /** Lightweight layer metadata (omits heavy dataUrl blobs to avoid quota errors). */
  layersMeta: Array<{
    id: string;
    name: string;
    type: LayerItem['type'];
    visible: boolean;
    opacity: number;
    blendMode: LayerItem['blendMode'];
    x?: number;
    y?: number;
    width?: number;
    height?: number;
    rotation?: number;
  }>;
}

function getSafeStorage(storage?: Storage | null): Storage | null {
  if (storage !== undefined) return storage;
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null;
  }
}

export function listRecoveryCheckpoints(storage?: Storage | null): RecoveryCheckpoint[] {
  const store = getSafeStorage(storage);
  if (!store) return [];
  try {
    const raw = store.getItem(RECOVERY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as RecoveryCheckpoint[]) : [];
  } catch {
    return [];
  }
}

export function hasPendingRecovery(storage?: Storage | null): boolean {
  return listRecoveryCheckpoints(storage).length > 0;
}

/**
 * Saves a compact rolling crash-recovery checkpoint in localStorage (max 5).
 * Strips large image data URLs and trims older checkpoints automatically if
 * storage quota is tight.
 */
export function saveRecoveryCheckpoint(
  input: {
    docId: string;
    docName: string;
    width: number;
    height: number;
    activePresetId: string | null;
    presetIntensity: number;
    manualAdjustments: Partial<PresetParameters>;
    crop: CropRect | null;
    transform: TransformParams;
    layers: LayerItem[];
  },
  storage?: Storage | null
): RecoveryCheckpoint | null {
  const store = getSafeStorage(storage);
  if (!store) return null;

  const checkpoint: RecoveryCheckpoint = {
    id: `rec-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    docId: input.docId,
    docName: input.docName,
    savedAt: new Date().toISOString(),
    layerCount: input.layers.length,
    width: input.width,
    height: input.height,
    activePresetId: input.activePresetId,
    presetIntensity: input.presetIntensity,
    manualAdjustments: { ...input.manualAdjustments },
    crop: input.crop ? { ...input.crop } : null,
    transform: { ...input.transform },
    layersMeta: input.layers.map((l) => ({
      id: l.id,
      name: l.name,
      type: l.type,
      visible: l.visible,
      opacity: l.opacity,
      blendMode: l.blendMode,
      x: l.x,
      y: l.y,
      width: l.width,
      height: l.height,
      rotation: l.rotation,
    })),
  };

  const existing = listRecoveryCheckpoints(store).filter((c) => c.docId !== input.docId);
  let next = [checkpoint, ...existing].slice(0, MAX_RECOVERY_CHECKPOINTS);

  while (next.length > 0) {
    try {
      store.setItem(RECOVERY_STORAGE_KEY, JSON.stringify(next));
      return checkpoint;
    } catch {
      // Quota pressure — drop oldest checkpoint and retry
      next = next.slice(0, -1);
    }
  }
  return null;
}

export function clearRecoveryCheckpoint(docId?: string, storage?: Storage | null): void {
  const store = getSafeStorage(storage);
  if (!store) return;
  try {
    if (!docId) {
      store.removeItem(RECOVERY_STORAGE_KEY);
      return;
    }
    const remaining = listRecoveryCheckpoints(store).filter((c) => c.docId !== docId);
    if (remaining.length === 0) {
      store.removeItem(RECOVERY_STORAGE_KEY);
    } else {
      store.setItem(RECOVERY_STORAGE_KEY, JSON.stringify(remaining));
    }
  } catch {
    // Ignore storage errors
  }
}

export function exportRecoveryBackupJson(storage?: Storage | null): string {
  return JSON.stringify(
    {
      format: 'photomaster-recovery-backup-v1',
      exportedAt: new Date().toISOString(),
      checkpoints: listRecoveryCheckpoints(storage),
    },
    null,
    2
  );
}

function isValidCheckpoint(raw: unknown): raw is RecoveryCheckpoint {
  if (!raw || typeof raw !== 'object') return false;
  const c = raw as Record<string, unknown>;
  return (
    typeof c.id === 'string' &&
    typeof c.docId === 'string' &&
    typeof c.docName === 'string' &&
    typeof c.savedAt === 'string' &&
    typeof c.width === 'number' &&
    c.width > 0 &&
    typeof c.height === 'number' &&
    c.height > 0 &&
    typeof c.presetIntensity === 'number' &&
    typeof c.manualAdjustments === 'object' &&
    c.manualAdjustments !== null &&
    typeof c.transform === 'object' &&
    c.transform !== null &&
    Array.isArray(c.layersMeta)
  );
}

/**
 * Parses and validates a JSON recovery backup bundle exported by PHOTO MASTER.
 * Returns null if the JSON is malformed or does not match the v1 schema.
 */
export function parseRecoveryBackupJson(rawJson: string): RecoveryCheckpoint[] | null {
  try {
    const parsed: unknown = JSON.parse(rawJson);
    if (!parsed || typeof parsed !== 'object') return null;
    const obj = parsed as Record<string, unknown>;
    if (obj.format !== 'photomaster-recovery-backup-v1' || !Array.isArray(obj.checkpoints)) {
      return null;
    }
    const valid = obj.checkpoints.filter(isValidCheckpoint);
    return valid.length === obj.checkpoints.length ? valid : null;
  } catch {
    return null;
  }
}

/**
 * Imports checkpoints from a validated backup JSON string into localStorage.
 * Merges with existing checkpoints (deduplicated by docId, keeping newest up to MAX_RECOVERY_CHECKPOINTS).
 */
export function importRecoveryCheckpoints(
  rawJson: string,
  storage?: Storage | null
): { importedCount: number; error?: string } {
  const store = getSafeStorage(storage);
  if (!store) return { importedCount: 0, error: 'Local storage unavailable.' };

  const incoming = parseRecoveryBackupJson(rawJson);
  if (!incoming) {
    return { importedCount: 0, error: 'Invalid recovery backup JSON format.' };
  }
  if (incoming.length === 0) {
    return { importedCount: 0, error: 'Backup file contains no checkpoints.' };
  }

  const incomingIds = new Set(incoming.map((c) => c.docId));
  const retained = listRecoveryCheckpoints(store).filter((c) => !incomingIds.has(c.docId));
  const merged = [...incoming, ...retained]
    .sort((a, b) => Date.parse(b.savedAt) - Date.parse(a.savedAt))
    .slice(0, MAX_RECOVERY_CHECKPOINTS);

  try {
    store.setItem(RECOVERY_STORAGE_KEY, JSON.stringify(merged));
    return { importedCount: incoming.length };
  } catch {
    return { importedCount: 0, error: 'Local storage quota exceeded.' };
  }
}
