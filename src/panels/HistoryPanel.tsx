import React, { useState } from 'react';
import {
  Camera,
  Check,
  Clock,
  Crop,
  History as HistoryIcon,
  Layers,
  Redo2,
  RotateCcw,
  Settings,
  Sliders,
  Sparkles,
  Trash2,
  Undo2,
} from 'lucide-react';
import { useEditor } from '../state/EditorContext';
import { HistoryEntry } from '../types/editor';

export function summarizeHistoryEntry(entry: HistoryEntry, presetName?: string): string {
  const parts: string[] = [];
  if (presetName) {
    parts.push(`${presetName} (${entry.presetIntensity}%)`);
  }
  const adjCount = Object.entries(entry.manualAdjustments).filter(
    ([key, val]) => key !== 'creative' && typeof val === 'number' && val !== 0
  ).length;
  if (adjCount > 0) {
    parts.push(`${adjCount} adjustment${adjCount === 1 ? '' : 's'}`);
  }
  if (entry.layers.length > 1) {
    parts.push(`${entry.layers.length} layers`);
  }
  if (entry.crop) {
    parts.push('Cropped');
  }
  if (
    entry.transform &&
    (entry.transform.rotation90 !== 0 ||
      entry.transform.flipH ||
      entry.transform.flipV ||
      Math.abs(entry.transform.straighten) > 0.1)
  ) {
    parts.push('Transformed');
  }
  return parts.join(' · ') || 'Base original image';
}

export const HistoryPanel: React.FC = () => {
  const {
    activeDoc,
    allPresets,
    undo,
    redo,
    canUndo,
    canRedo,
    jumpToHistory,
    createHistorySnapshot,
    truncateFutureHistory,
    globalHistory,
    globalHistoryIndex,
    jumpToGlobalHistory,
    truncateGlobalFutureHistory,
  } = useEditor();

  const [snapshotName, setSnapshotName] = useState('');
  const [showSnapshotInput, setShowSnapshotInput] = useState(false);
  const [scope, setScope] = useState<'global' | 'document'>('global');

  if (!activeDoc) return null;

  const isGlobalView = scope === 'global';
  const totalSteps = isGlobalView ? globalHistory.length : activeDoc.history.length;
  const activeIndex = isGlobalView ? globalHistoryIndex : activeDoc.historyIndex;
  const futureCount = Math.max(0, totalSteps - 1 - activeIndex);

  const handleSaveSnapshot = (e: React.FormEvent) => {
    e.preventDefault();
    createHistorySnapshot(snapshotName);
    setSnapshotName('');
    setShowSnapshotInput(false);
  };

  return (
    <div className="flex flex-col h-full overflow-hidden text-xs">
      {/* Header & Quick Controls */}
      <div className="p-3 border-b border-zinc-200 dark:border-zinc-800 space-y-2.5 bg-zinc-50 dark:bg-zinc-900/50">
        <div className="flex items-center justify-between">
          <div className="font-semibold text-zinc-900 dark:text-zinc-100 flex items-center gap-1.5">
            <HistoryIcon className="w-3.5 h-3.5 text-amber-500" />
            <span>History Manager</span>
          </div>
          <span className="font-mono-nums text-[11px] text-zinc-500">
            Step {activeIndex + 1} / {Math.max(1, totalSteps)}
          </span>
        </div>

        {/* Scope Switcher: Global (Images + Settings) vs Current Document */}
        <div className="grid grid-cols-2 gap-1 p-0.5 rounded-lg bg-zinc-200/70 dark:bg-zinc-800">
          <button
            type="button"
            onClick={() => setScope('global')}
            className={`py-1 rounded-md text-[11px] font-medium transition-colors ${
              isGlobalView
                ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 shadow-sm'
                : 'text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200'
            }`}
          >
            Global ({globalHistory.length})
          </button>
          <button
            type="button"
            onClick={() => setScope('document')}
            className={`py-1 rounded-md text-[11px] font-medium transition-colors ${
              !isGlobalView
                ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 shadow-sm'
                : 'text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200'
            }`}
          >
            Photo ({activeDoc.history.length})
          </button>
        </div>

        {/* Navigation Strip: Step Back, Forward, Jump to Original, Save Snapshot */}
        <div className="grid grid-cols-4 gap-1">
          <button
            type="button"
            onClick={undo}
            disabled={!canUndo}
            title="Step Back (Ctrl+Z)"
            className="py-1.5 px-2 rounded-lg bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 hover:border-amber-500 disabled:opacity-35 flex items-center justify-center gap-1 font-medium"
          >
            <Undo2 className="w-3 h-3" /> Back
          </button>
          <button
            type="button"
            onClick={redo}
            disabled={!canRedo}
            title="Step Forward (Ctrl+Shift+Z)"
            className="py-1.5 px-2 rounded-lg bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 hover:border-amber-500 disabled:opacity-35 flex items-center justify-center gap-1 font-medium"
          >
            <Redo2 className="w-3 h-3" /> Next
          </button>
          <button
            type="button"
            onClick={() => (isGlobalView ? jumpToGlobalHistory(0) : jumpToHistory(0))}
            disabled={activeIndex === 0}
            title="Jump back to initial opened state"
            className="py-1.5 px-2 rounded-lg bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 hover:border-amber-500 disabled:opacity-35 flex items-center justify-center gap-1 font-medium"
          >
            <RotateCcw className="w-3 h-3" /> Orig
          </button>
          <button
            type="button"
            onClick={() => setShowSnapshotInput((v) => !v)}
            title="Bookmark current edit state as a named snapshot"
            className="py-1.5 px-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-zinc-950 font-semibold flex items-center justify-center gap-1"
          >
            <Camera className="w-3 h-3" /> Snap
          </button>
        </div>

        {showSnapshotInput && (
          <form onSubmit={handleSaveSnapshot} className="flex items-center gap-1.5 pt-0.5">
            <input
              type="text"
              value={snapshotName}
              onChange={(e) => setSnapshotName(e.target.value)}
              placeholder="Checkpoint name..."
              autoFocus
              className="flex-1 px-2.5 py-1.5 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-700 text-xs focus:outline-none focus:border-amber-500"
            />
            <button
              type="submit"
              className="px-2.5 py-1.5 rounded-lg bg-amber-500 text-zinc-950 font-semibold"
            >
              Save
            </button>
          </form>
        )}
      </div>

      {/* Timeline List */}
      <div className="flex-1 overflow-y-auto p-3 space-y-1.5">
        {isGlobalView
          ? globalHistory.map((entry, idx) => {
              const isCurrent = idx === globalHistoryIndex;
              const isFuture = idx > globalHistoryIndex;
              const timeLabel = new Date(entry.timestamp).toLocaleTimeString([], {
                hour: '2-digit',
                minute: '2-digit',
                second: '2-digit',
              });
              const subtitle =
                entry.kind === 'settings'
                  ? `Theme: ${entry.settings.theme} · Brush ${entry.settings.brushSize}px · Aspect ${entry.settings.cropAspectRatio}`
                  : entry.documentSnapshot?.activePresetId
                    ? `Image & Filter (${entry.documentSnapshot.presetIntensity}%)`
                    : 'Image & Workspace State';

              return (
                <button
                  type="button"
                  key={entry.id}
                  onClick={() => jumpToGlobalHistory(idx)}
                  className={`w-full text-left p-2.5 rounded-xl border transition-all flex items-start gap-2.5 ${
                    isCurrent
                      ? 'border-amber-500 bg-amber-500/10 shadow-sm'
                      : isFuture
                        ? 'border-dashed border-zinc-300 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-900/30 opacity-55 hover:opacity-90'
                        : 'border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 hover:border-zinc-400 dark:hover:border-zinc-700'
                  }`}
                >
                  <div
                    className={`mt-0.5 w-5 h-5 rounded-md flex items-center justify-center shrink-0 font-mono-nums text-[10px] font-semibold ${
                      isCurrent
                        ? 'bg-amber-500 text-zinc-950'
                        : isFuture
                          ? 'bg-zinc-200 dark:bg-zinc-800 text-zinc-400'
                          : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300'
                    }`}
                  >
                    {isCurrent ? <Check className="w-3 h-3 stroke-[3]" /> : idx + 1}
                  </div>
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`font-semibold truncate ${
                          isCurrent ? 'text-amber-600 dark:text-amber-400' : 'text-zinc-900 dark:text-zinc-100'
                        }`}
                      >
                        {entry.label}
                      </span>
                      <span className="text-[10px] font-mono-nums text-zinc-400 flex items-center gap-0.5 shrink-0">
                        <Clock className="w-2.5 h-2.5" /> {timeLabel}
                      </span>
                    </div>
                    <div className="text-[11px] text-zinc-500 truncate flex items-center gap-1.5">
                      {entry.kind === 'settings' ? (
                        <Settings className="w-2.5 h-2.5 text-sky-500 shrink-0" />
                      ) : (
                        <Sparkles className="w-2.5 h-2.5 text-amber-500 shrink-0" />
                      )}
                      <span className="truncate">{subtitle}</span>
                    </div>
                  </div>
                </button>
              );
            })
          : activeDoc.history.map((entry, idx) => {
              const isCurrent = idx === activeDoc.historyIndex;
              const isFuture = idx > activeDoc.historyIndex;
              const preset = entry.presetId ? allPresets.find((p) => p.id === entry.presetId) : undefined;
              const summary = summarizeHistoryEntry(entry, preset?.name);
              const timeLabel = new Date(entry.timestamp).toLocaleTimeString([], {
                hour: '2-digit',
                minute: '2-digit',
                second: '2-digit',
              });

              return (
                <button
                  type="button"
                  key={entry.id}
                  onClick={() => jumpToHistory(idx)}
                  className={`w-full text-left p-2.5 rounded-xl border transition-all flex items-start gap-2.5 ${
                    isCurrent
                      ? 'border-amber-500 bg-amber-500/10 shadow-sm'
                      : isFuture
                        ? 'border-dashed border-zinc-300 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-900/30 opacity-55 hover:opacity-90'
                        : 'border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 hover:border-zinc-400 dark:hover:border-zinc-700'
                  }`}
                >
                  <div
                    className={`mt-0.5 w-5 h-5 rounded-md flex items-center justify-center shrink-0 font-mono-nums text-[10px] font-semibold ${
                      isCurrent
                        ? 'bg-amber-500 text-zinc-950'
                        : isFuture
                          ? 'bg-zinc-200 dark:bg-zinc-800 text-zinc-400'
                          : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300'
                    }`}
                  >
                    {isCurrent ? <Check className="w-3 h-3 stroke-[3]" /> : idx + 1}
                  </div>

                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`font-semibold truncate ${
                          isCurrent ? 'text-amber-600 dark:text-amber-400' : 'text-zinc-900 dark:text-zinc-100'
                        }`}
                      >
                        {entry.label}
                      </span>
                      <span className="text-[10px] font-mono-nums text-zinc-400 flex items-center gap-0.5 shrink-0">
                        <Clock className="w-2.5 h-2.5" /> {timeLabel}
                      </span>
                    </div>

                    <div className="text-[11px] text-zinc-500 truncate flex items-center gap-1.5">
                      {entry.presetId && <Sparkles className="w-2.5 h-2.5 text-amber-500 shrink-0" />}
                      {!entry.presetId && Object.keys(entry.manualAdjustments).length > 0 && (
                        <Sliders className="w-2.5 h-2.5 text-sky-500 shrink-0" />
                      )}
                      {entry.layers.length > 1 && <Layers className="w-2.5 h-2.5 text-emerald-500 shrink-0" />}
                      {entry.crop && <Crop className="w-2.5 h-2.5 text-purple-500 shrink-0" />}
                      <span className="truncate">{summary}</span>
                    </div>
                  </div>
                </button>
              );
            })}
      </div>

      {/* Footer Branch Info */}
      <div className="px-3 py-2 border-t border-zinc-200 dark:border-zinc-800 flex items-center justify-between text-[11px] text-zinc-500 bg-zinc-50 dark:bg-zinc-900/40">
        <span>
          {futureCount > 0
            ? `${futureCount} redo step${futureCount === 1 ? '' : 's'} ahead`
            : 'Tracks image & settings changes'}
        </span>
        {futureCount > 0 && (
          <button
            type="button"
            onClick={isGlobalView ? truncateGlobalFutureHistory : truncateFutureHistory}
            className="text-rose-500 hover:underline flex items-center gap-1 font-medium"
          >
            <Trash2 className="w-3 h-3" /> Clear Redo
          </button>
        )}
      </div>
    </div>
  );
};
