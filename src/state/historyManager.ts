import {
  ComparisonMode,
  CropRect,
  LayerItem,
  PhotoDocument,
  PresetParameters,
  RightPanelTab,
  ThemeMode,
  ToolId,
  TransformParams,
  WorkspacePlatformMode,
} from '../types/editor';
import { DEFAULT_TRANSFORM } from '../preset-engine/engine';

export interface EditorSettingsSnapshot {
  theme: ThemeMode;
  platformMode: WorkspacePlatformMode;
  comparisonMode: ComparisonMode;
  cropAspectRatio: 'free' | '1:1' | '4:5' | '16:9' | '3:4';
  brushSize: number;
  brushColor: string;
  brushOpacity: number;
  toolTolerance: number;
  showBottomFilmstrip: boolean;
  showLeftToolbar: boolean;
  rightPanelTab: RightPanelTab;
  activeTool: ToolId;
}

export interface DocumentHistorySnapshot {
  docId: string;
  activePresetId: string | null;
  presetIntensity: number;
  manualAdjustments: Partial<PresetParameters>;
  layers: LayerItem[];
  crop: CropRect | null;
  transform: TransformParams;
  docHistoryIndex: number;
}

export interface GlobalHistoryEntry {
  id: string;
  label: string;
  kind: 'initial' | 'image' | 'settings';
  timestamp: number;
  documentSnapshot: DocumentHistorySnapshot | null;
  settings: EditorSettingsSnapshot;
}

export interface GlobalHistoryState {
  entries: GlobalHistoryEntry[];
  index: number;
}

export const MAX_GLOBAL_HISTORY_ENTRIES = 50;

export function cloneLayersPreservingImmutableAssets(layers: LayerItem[]): LayerItem[] {
  return layers.map((l) => ({
    ...l,
    adjustmentParams: l.adjustmentParams ? structuredClone(l.adjustmentParams) : undefined,
    effects: l.effects ? structuredClone(l.effects) : undefined,
    // Preserve immutable data-URL strings (rasterDataUrl, maskDataUrl, smartOriginalDataUrl) by reference
  }));
}

export function cloneDocumentSnapshot(snap: DocumentHistorySnapshot): DocumentHistorySnapshot {
  return {
    ...snap,
    manualAdjustments: structuredClone(snap.manualAdjustments),
    layers: cloneLayersPreservingImmutableAssets(snap.layers),
    crop: snap.crop ? { ...snap.crop } : null,
    transform: { ...snap.transform },
  };
}

export function captureDocumentSnapshot(doc: PhotoDocument | null | undefined): DocumentHistorySnapshot | null {
  if (!doc) return null;
  return {
    docId: doc.id,
    activePresetId: doc.activePresetId,
    presetIntensity: doc.presetIntensity,
    manualAdjustments: structuredClone(doc.manualAdjustments),
    layers: cloneLayersPreservingImmutableAssets(doc.layers),
    crop: doc.crop ? { ...doc.crop } : null,
    transform: doc.transform ? { ...doc.transform } : { ...DEFAULT_TRANSFORM },
    docHistoryIndex: doc.historyIndex,
  };
}

export function createInitialGlobalHistoryState(
  settings: EditorSettingsSnapshot,
  doc?: PhotoDocument | null
): GlobalHistoryState {
  const initialEntry: GlobalHistoryEntry = {
    id: `gh-${Date.now().toString(36)}-init`,
    label: doc ? `Opened ${doc.name}` : 'Studio Initialized',
    kind: 'initial',
    timestamp: Date.now(),
    documentSnapshot: captureDocumentSnapshot(doc),
    settings: { ...settings },
  };
  return {
    entries: [initialEntry],
    index: 0,
  };
}

export function pushGlobalHistoryEntry(
  state: GlobalHistoryState,
  params: {
    label: string;
    kind: 'image' | 'settings';
    documentSnapshot: DocumentHistorySnapshot | null;
    settings: EditorSettingsSnapshot;
    coalesceMs?: number;
  }
): GlobalHistoryState {
  const now = Date.now();
  const truncated = state.entries.slice(0, state.index + 1);
  const current = truncated[truncated.length - 1];

  // Coalesce rapid identical settings edits (e.g. repeated brush '['/']' taps) within coalesceMs
  if (
    current &&
    params.coalesceMs &&
    current.kind === params.kind &&
    current.label === params.label &&
    now - current.timestamp <= params.coalesceMs
  ) {
    const replaced = [...truncated];
    replaced[replaced.length - 1] = {
      ...current,
      timestamp: now,
      documentSnapshot: params.documentSnapshot ? cloneDocumentSnapshot(params.documentSnapshot) : null,
      settings: { ...params.settings },
    };
    return {
      entries: replaced,
      index: replaced.length - 1,
    };
  }

  const nextEntry: GlobalHistoryEntry = {
    id: `gh-${now.toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    label: params.label,
    kind: params.kind,
    timestamp: now,
    documentSnapshot: params.documentSnapshot ? cloneDocumentSnapshot(params.documentSnapshot) : null,
    settings: { ...params.settings },
  };

  const nextEntries = [...truncated, nextEntry].slice(-MAX_GLOBAL_HISTORY_ENTRIES);
  return {
    entries: nextEntries,
    index: nextEntries.length - 1,
  };
}

export function canGlobalUndo(state: GlobalHistoryState): boolean {
  return state.index > 0;
}

export function canGlobalRedo(state: GlobalHistoryState): boolean {
  return state.index < state.entries.length - 1;
}

export function stepGlobalHistory(
  state: GlobalHistoryState,
  direction: 'undo' | 'redo'
): { nextState: GlobalHistoryState; targetEntry: GlobalHistoryEntry | null; steppedEntry: GlobalHistoryEntry | null } {
  const targetIndex = direction === 'undo' ? state.index - 1 : state.index + 1;
  if (targetIndex < 0 || targetIndex >= state.entries.length) {
    return { nextState: state, targetEntry: null, steppedEntry: null };
  }
  const targetEntry = state.entries[targetIndex];
  const steppedEntry = direction === 'undo' ? state.entries[state.index] : targetEntry;
  return {
    nextState: {
      ...state,
      index: targetIndex,
    },
    targetEntry,
    steppedEntry,
  };
}

export function jumpToGlobalHistoryIndex(
  state: GlobalHistoryState,
  targetIndex: number
): { nextState: GlobalHistoryState; targetEntry: GlobalHistoryEntry | null } {
  if (targetIndex < 0 || targetIndex >= state.entries.length) {
    return { nextState: state, targetEntry: null };
  }
  return {
    nextState: {
      ...state,
      index: targetIndex,
    },
    targetEntry: state.entries[targetIndex],
  };
}
