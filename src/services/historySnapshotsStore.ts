import { PresetParameters } from '../types/editor';
import { readSafeStorageJson, writeSafeStorageJson } from './safeStorage';

export const HISTORY_SNAPSHOTS_STORAGE_KEY = 'photomaster_history_snapshots_v1';
const MAX_SNAPSHOTS_PER_DOC = 24;

export interface HistoryLookSnapshot {
  id: string;
  docId: string;
  name: string;
  createdAt: string;
  presetId: string | null;
  presetIntensity: number;
  manualAdjustments: Partial<PresetParameters>;
  layerCount: number;
}

type SnapshotsMap = Record<string, HistoryLookSnapshot[]>;

function readMap(storage?: Storage | null): SnapshotsMap {
  const raw = readSafeStorageJson<unknown>(HISTORY_SNAPSHOTS_STORAGE_KEY, {}, storage);
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  return raw as SnapshotsMap;
}

function writeMap(map: SnapshotsMap, storage?: Storage | null): boolean {
  return writeSafeStorageJson(HISTORY_SNAPSHOTS_STORAGE_KEY, map, storage).ok;
}

export function loadHistorySnapshots(
  docId: string,
  storage?: Storage | null
): HistoryLookSnapshot[] {
  if (!docId) return [];
  const map = readMap(storage);
  const list = map[docId];
  if (!Array.isArray(list)) return [];
  return list.filter(
    (item): item is HistoryLookSnapshot =>
      Boolean(item) &&
      typeof item.id === 'string' &&
      typeof item.name === 'string' &&
      typeof item.docId === 'string' &&
      typeof item.presetIntensity === 'number'
  );
}

export function saveHistorySnapshot(
  input: {
    docId: string;
    name: string;
    presetId: string | null;
    presetIntensity: number;
    manualAdjustments: Partial<PresetParameters>;
    layerCount: number;
  },
  storage?: Storage | null
): { saved: HistoryLookSnapshot | null; list: HistoryLookSnapshot[] } {
  const docId = input.docId.trim();
  const cleanName = input.name.trim();
  if (!docId || !cleanName) {
    return { saved: null, list: loadHistorySnapshots(docId, storage) };
  }

  const map = readMap(storage);
  const existing = Array.isArray(map[docId]) ? map[docId] : [];
  const clonedAdjustments: Partial<PresetParameters> = {};
  for (const [k, v] of Object.entries(input.manualAdjustments ?? {})) {
    if (typeof v === 'number' || typeof v === 'string' || typeof v === 'boolean') {
      (clonedAdjustments as Record<string, unknown>)[k] = v;
    } else if (v && typeof v === 'object') {
      (clonedAdjustments as Record<string, unknown>)[k] = JSON.parse(JSON.stringify(v));
    }
  }

  const snapshot: HistoryLookSnapshot = {
    id: `snap-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    docId,
    name: cleanName.slice(0, 60),
    createdAt: new Date().toISOString(),
    presetId: input.presetId ?? null,
    presetIntensity: Math.max(0, Math.min(100, Math.round(input.presetIntensity))),
    manualAdjustments: clonedAdjustments,
    layerCount: Math.max(1, Math.round(input.layerCount)),
  };

  const next = [snapshot, ...existing].slice(0, MAX_SNAPSHOTS_PER_DOC);
  map[docId] = next;
  writeMap(map, storage);
  return { saved: snapshot, list: next };
}

export function deleteHistorySnapshot(
  docId: string,
  snapshotId: string,
  storage?: Storage | null
): HistoryLookSnapshot[] {
  if (!docId || !snapshotId) return loadHistorySnapshots(docId, storage);
  const map = readMap(storage);
  const existing = Array.isArray(map[docId]) ? map[docId] : [];
  const next = existing.filter((s) => s.id !== snapshotId);
  if (next.length > 0) {
    map[docId] = next;
  } else {
    delete map[docId];
  }
  writeMap(map, storage);
  return next;
}

/**
 * Copies a named look snapshot into every target open document's snapshot list (deduping by name).
 */
export function copySnapshotToDocuments(
  snapshot: HistoryLookSnapshot,
  targetDocIds: string[],
  storage?: Storage | null
): number {
  const map = readMap(storage);
  let copied = 0;
  for (const rawId of targetDocIds) {
    const docId = rawId.trim();
    if (!docId || docId === snapshot.docId) continue;
    const existing = Array.isArray(map[docId]) ? map[docId] : [];
    const filtered = existing.filter(
      (s) => s.name.toLowerCase() !== snapshot.name.toLowerCase()
    );
    const clone: HistoryLookSnapshot = {
      ...snapshot,
      id: `snap-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      docId,
      createdAt: new Date().toISOString(),
      manualAdjustments: JSON.parse(JSON.stringify(snapshot.manualAdjustments ?? {})),
    };
    map[docId] = [clone, ...filtered].slice(0, MAX_SNAPSHOTS_PER_DOC);
    copied++;
  }
  if (copied > 0) {
    writeMap(map, storage);
  }
  return copied;
}

