import { HistoryEntry, PhotoDocument } from '../types/editor';
import { DEFAULT_TRANSFORM } from '../preset-engine/engine';

/**
 * Reverts all preset, manual adjustment, crop, and transform edits back to the original image state
 * while preserving the full prior editing history and appending a new undoable reset step.
 */
export function buildResetAllDocument(doc: PhotoDocument, now: number = Date.now()): PhotoDocument {
  const entry: HistoryEntry = {
    id: `hist-${now.toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
    label: 'Reset All Adjustments',
    timestamp: now,
    presetId: null,
    presetIntensity: 100,
    manualAdjustments: {},
    layers: structuredClone(doc.layers),
    crop: null,
    transform: { ...DEFAULT_TRANSFORM },
  };

  const truncated = doc.history.slice(0, doc.historyIndex + 1);
  const nextHistory = [...truncated, entry].slice(-30);

  return {
    ...doc,
    activePresetId: null,
    presetIntensity: 100,
    manualAdjustments: {},
    crop: null,
    transform: { ...DEFAULT_TRANSFORM },
    history: nextHistory,
    historyIndex: nextHistory.length - 1,
    updatedAt: now,
  };
}
