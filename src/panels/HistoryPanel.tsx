import React, { useEffect, useState } from 'react';
import {
  Bookmark,
  Camera,
  Check,
  ChevronDown,
  ChevronRight,
  Clock,
  Copy,
  Crop,
  Eye,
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
import { translate } from '../i18n/translations';
import { HistoryEntry, PresetParameters } from '../types/editor';
import {
  HistoryLookSnapshot,
  copySnapshotToDocuments,
  deleteHistorySnapshot,
  loadHistorySnapshots,
  saveHistorySnapshot,
} from '../services/historySnapshotsStore';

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

export const HistoryPanel: React.FC = React.memo(() => {
  const {
    activeDoc,
    documents,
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
    applyPreset,
    updateManualAdjustmentsBatch,
    manualAdjustments,
    showToast,
    language,
  } = useEditor();

  const [snapshotName, setSnapshotName] = useState('');
  const [showSnapshotInput, setShowSnapshotInput] = useState(false);
  const [scope, setScope] = useState<'global' | 'document'>('global');
  const [savedSnapshots, setSavedSnapshots] = useState<HistoryLookSnapshot[]>([]);
  const [branchOpen, setBranchOpen] = useState(true);
  const [previewBaseline, setPreviewBaseline] = useState<{
    snapId: string;
    snapName: string;
    presetId: string | null;
    presetIntensity: number;
    manualAdjustments: Partial<PresetParameters>;
  } | null>(null);

  const activeDocId = activeDoc?.id ?? '';

  useEffect(() => {
    setSavedSnapshots(activeDocId ? loadHistorySnapshots(activeDocId) : []);
  }, [activeDocId]);

  if (!activeDoc) return null;

  const isGlobalView = scope === 'global';
  const totalSteps = isGlobalView ? globalHistory.length : activeDoc.history.length;
  const activeIndex = isGlobalView ? globalHistoryIndex : activeDoc.historyIndex;
  const futureCount = Math.max(0, totalSteps - 1 - activeIndex);

  const handleSaveSnapshot = (e: React.FormEvent) => {
    e.preventDefault();
    const label = snapshotName.trim() || `Snapshot ${savedSnapshots.length + 1}`;
    createHistorySnapshot(label);
    const res = saveHistorySnapshot({
      docId: activeDoc.id,
      name: label,
      presetId: activeDoc.activePresetId,
      presetIntensity: activeDoc.presetIntensity,
      manualAdjustments,
      layerCount: activeDoc.layers.length,
    });
    setSavedSnapshots(res.list);
    setBranchOpen(true);
    setSnapshotName('');
    setShowSnapshotInput(false);
    if (res.saved) {
      showToast(`Saved snapshot "${res.saved.name}"`);
    }
  };

  const handleRestoreSnapshot = (snap: HistoryLookSnapshot) => {
    setPreviewBaseline(null);
    applyPreset(snap.presetId, snap.presetIntensity);
    updateManualAdjustmentsBatch(snap.manualAdjustments, `Restore Snapshot: ${snap.name}`);
    showToast(`Restored snapshot "${snap.name}"`);
  };

  const handleTogglePreviewSnapshot = (snap: HistoryLookSnapshot) => {
    if (previewBaseline && previewBaseline.snapId === snap.id) {
      applyPreset(previewBaseline.presetId, previewBaseline.presetIntensity);
      updateManualAdjustmentsBatch(previewBaseline.manualAdjustments, 'Revert Snapshot Preview');
      setPreviewBaseline(null);
      return;
    }
    const basePresetId = previewBaseline ? previewBaseline.presetId : activeDoc.activePresetId;
    const baseIntensity = previewBaseline ? previewBaseline.presetIntensity : activeDoc.presetIntensity;
    const baseAdj = previewBaseline
      ? previewBaseline.manualAdjustments
      : JSON.parse(JSON.stringify(manualAdjustments ?? {}));
    setPreviewBaseline({
      snapId: snap.id,
      snapName: snap.name,
      presetId: basePresetId,
      presetIntensity: baseIntensity,
      manualAdjustments: baseAdj,
    });
    applyPreset(snap.presetId, snap.presetIntensity);
    updateManualAdjustmentsBatch(snap.manualAdjustments, `Preview Snapshot: ${snap.name}`);
  };

  const handleRevertPreview = () => {
    if (!previewBaseline) return;
    applyPreset(previewBaseline.presetId, previewBaseline.presetIntensity);
    updateManualAdjustmentsBatch(previewBaseline.manualAdjustments, 'Revert Snapshot Preview');
    setPreviewBaseline(null);
  };

  const handleCopySnapshotToAll = (snap: HistoryLookSnapshot) => {
    const otherIds = documents.map((d) => d.id).filter((id) => id !== activeDoc.id);
    if (otherIds.length === 0) {
      showToast('Open another photo to copy this look snapshot');
      return;
    }
    const copied = copySnapshotToDocuments(snap, otherIds);
    showToast(`Copied "${snap.name}" to ${copied} open photo${copied === 1 ? '' : 's'}`);
  };

  const handleDeleteSnapshot = (snap: HistoryLookSnapshot) => {
    if (previewBaseline?.snapId === snap.id) {
      handleRevertPreview();
    }
    const next = deleteHistorySnapshot(activeDoc.id, snap.id);
    setSavedSnapshots(next);
  };

  return (
    <div className="ps-panel flex flex-col h-full overflow-hidden text-[11px] select-none">
      {/* Header & Quick Controls */}
      <div className="p-2.5 border-b border-[var(--ps-panel-border)] space-y-2 bg-[var(--ps-panel-surface)]">
        <div className="flex items-center justify-between">
          <div className="font-semibold flex items-center gap-1.5">
            <HistoryIcon className="w-3.5 h-3.5 text-sky-400" />
            <span>{translate(language, 'history.title')}</span>
          </div>
          <span className="font-mono-nums text-[10px] text-[var(--ps-panel-muted)]">
            {translate(language, 'history.step')} {activeIndex + 1} / {Math.max(1, totalSteps)}
          </span>
        </div>

        {/* Scope Switcher */}
        <div className="grid grid-cols-2 gap-0.5 p-0.5 rounded-xs bg-black/15">
          <button
            type="button"
            onClick={() => setScope('global')}
            className={`py-1 rounded-xs text-[10px] font-medium transition-colors ${
              isGlobalView
                ? 'bg-[var(--ps-panel-row-active)] text-[var(--ps-panel-text)]'
                : 'text-[var(--ps-panel-muted)] hover:text-[var(--ps-panel-text)]'
            }`}
          >
            {translate(language, 'history.global')} ({globalHistory.length})
          </button>
          <button
            type="button"
            onClick={() => setScope('document')}
            className={`py-1 rounded-xs text-[10px] font-medium transition-colors ${
              !isGlobalView
                ? 'bg-[var(--ps-panel-row-active)] text-[var(--ps-panel-text)]'
                : 'text-[var(--ps-panel-muted)] hover:text-[var(--ps-panel-text)]'
            }`}
          >
            {translate(language, 'history.photo')} ({activeDoc.history.length})
          </button>
        </div>

        {/* Navigation Strip */}
        <div className="grid grid-cols-4 gap-1">
          <button
            type="button"
            onClick={undo}
            disabled={!canUndo}
            title="Step Back (Ctrl+Z)"
            aria-label="Step Back"
            className="py-1 px-1.5 rounded-xs bg-[var(--ps-panel-bg)] border border-[var(--ps-panel-border)] hover:bg-[var(--ps-panel-row-hover)] disabled:opacity-35 flex items-center justify-center gap-1 font-medium text-[10px]"
          >
            <Undo2 className="w-3 h-3" /> {translate(language, 'history.back')}
          </button>
          <button
            type="button"
            onClick={redo}
            disabled={!canRedo}
            title="Step Forward (Ctrl+Shift+Z)"
            aria-label="Step Forward"
            className="py-1 px-1.5 rounded-xs bg-[var(--ps-panel-bg)] border border-[var(--ps-panel-border)] hover:bg-[var(--ps-panel-row-hover)] disabled:opacity-35 flex items-center justify-center gap-1 font-medium text-[10px]"
          >
            <Redo2 className="w-3 h-3" /> {translate(language, 'history.next')}
          </button>
          <button
            type="button"
            onClick={() => (isGlobalView ? jumpToGlobalHistory(0) : jumpToHistory(0))}
            disabled={activeIndex === 0}
            title="Jump back to initial opened state"
            className="py-1 px-1.5 rounded-xs bg-[var(--ps-panel-bg)] border border-[var(--ps-panel-border)] hover:bg-[var(--ps-panel-row-hover)] disabled:opacity-35 flex items-center justify-center gap-1 font-medium text-[10px]"
          >
            <RotateCcw className="w-3 h-3" /> {translate(language, 'history.original')}
          </button>
          <button
            type="button"
            onClick={() => setShowSnapshotInput((v) => !v)}
            title="Bookmark current edit state as a named snapshot"
            className="py-1 px-1.5 rounded-xs bg-[#1473e6] hover:bg-[#0d66d0] text-white font-semibold flex items-center justify-center gap-1 text-[10px]"
          >
            <Camera className="w-3 h-3" /> {translate(language, 'history.snap')}
          </button>
        </div>

        {showSnapshotInput && (
          <form onSubmit={handleSaveSnapshot} className="flex items-center gap-1.5 pt-0.5">
            <input
              type="text"
              value={snapshotName}
              onChange={(e) => setSnapshotName(e.target.value)}
              placeholder={translate(language, 'history.checkpointPlaceholder')}
              autoFocus
              className="ps-panel-input flex-1 px-2 py-1 rounded-xs text-[10px] focus:outline-none focus:border-[#1473e6]"
            />
            <button
              type="submit"
              className="px-2.5 py-1 rounded-xs bg-[#1473e6] text-white font-semibold text-[10px]"
            >
              {translate(language, 'history.save')}
            </button>
          </form>
        )}
      </div>

      {/* Saved Branch Snapshots (Persisted Offline Per Document) */}
      {savedSnapshots.length > 0 && (
        <div
          data-testid="saved-branch-snapshots"
          className="border-b border-[var(--ps-panel-border)] bg-[var(--ps-panel-surface)]/70"
        >
          <button
            type="button"
            onClick={() => setBranchOpen((v) => !v)}
            className="w-full px-2.5 py-1.5 flex items-center justify-between text-[10px] font-semibold uppercase tracking-wide text-sky-400 hover:bg-[var(--ps-panel-row-hover)]"
          >
            <span className="inline-flex items-center gap-1">
              {branchOpen ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
              <Bookmark className="w-3 h-3" />
              {translate(language, 'snapshots.saved')} ({savedSnapshots.length})
            </span>
          </button>
          {previewBaseline && (
            <div className="px-2.5 py-1 bg-sky-500/15 border-y border-sky-500/30 flex items-center justify-between gap-2 text-[9px] text-sky-200">
              <span className="truncate">Preview: {previewBaseline.snapName}</span>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => setPreviewBaseline(null)}
                  className="px-1.5 py-0.5 rounded bg-sky-600 text-white font-semibold"
                >
                  Keep
                </button>
                <button
                  type="button"
                  onClick={handleRevertPreview}
                  className="px-1.5 py-0.5 rounded bg-black/30 hover:bg-black/45 text-slate-200"
                >
                  Revert
                </button>
              </div>
            </div>
          )}
          {branchOpen && (
            <div className="max-h-32 overflow-y-auto divide-y divide-[var(--ps-panel-border)]/60">
              {savedSnapshots.map((snap) => {
                const isPreviewing = previewBaseline?.snapId === snap.id;
                return (
                  <div
                    key={snap.id}
                    className={`px-2.5 py-1.5 flex items-center justify-between gap-1.5 hover:bg-[var(--ps-panel-row-hover)] ${
                      isPreviewing ? 'bg-sky-500/10' : ''
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => handleRestoreSnapshot(snap)}
                      title={translate(language, 'snapshots.restore')}
                      className="min-w-0 flex-1 text-left"
                    >
                      <div className="text-[10px] font-medium truncate text-[var(--ps-panel-text)]">
                        {snap.name}
                      </div>
                      <div className="text-[9px] font-mono-nums text-[var(--ps-panel-muted)] truncate">
                        {snap.presetId ? `${snap.presetIntensity}% preset` : 'Manual look'} · {snap.layerCount}L
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleTogglePreviewSnapshot(snap)}
                      aria-pressed={isPreviewing}
                      aria-label={`${translate(language, 'snapshots.preview')} ${snap.name}`}
                      title={translate(language, 'snapshots.preview')}
                      className={`p-1 rounded-xs shrink-0 ${
                        isPreviewing
                          ? 'bg-sky-500/30 text-sky-300'
                          : 'text-[var(--ps-panel-muted)] hover:text-sky-300 hover:bg-black/20'
                      }`}
                    >
                      <Eye className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleCopySnapshotToAll(snap)}
                      aria-label={`${translate(language, 'snapshots.applyAll')}: ${snap.name}`}
                      title={translate(language, 'snapshots.applyAll')}
                      className="p-1 rounded-xs text-[var(--ps-panel-muted)] hover:text-emerald-300 hover:bg-black/20 shrink-0"
                    >
                      <Copy className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteSnapshot(snap)}
                      aria-label={`Delete snapshot ${snap.name}`}
                      className="p-1 rounded-xs text-[var(--ps-panel-muted)] hover:text-rose-400 hover:bg-black/20 shrink-0"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Photoshop CC History State Rows */}
      <div className="flex-1 overflow-y-auto divide-y divide-[var(--ps-panel-border)]">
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
                  className={`w-full text-left px-2.5 py-2 transition-colors flex items-start gap-2 ${
                    isCurrent
                      ? 'bg-[var(--ps-panel-row-active)]'
                      : isFuture
                        ? 'bg-[var(--ps-panel-surface)] opacity-50 hover:opacity-85'
                        : 'bg-[var(--ps-panel-bg)] hover:bg-[var(--ps-panel-row-hover)]'
                  }`}
                >
                  <div
                    className={`mt-0.5 w-4 h-4 rounded-xs flex items-center justify-center shrink-0 font-mono-nums text-[9px] font-semibold ${
                      isCurrent ? 'bg-[#1473e6] text-white' : 'bg-black/20 text-[var(--ps-panel-muted)]'
                    }`}
                  >
                    {isCurrent ? <Check className="w-2.5 h-2.5 stroke-[3]" /> : idx + 1}
                  </div>
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium truncate">{entry.label}</span>
                      <span className="text-[9px] font-mono-nums text-[var(--ps-panel-muted)] flex items-center gap-0.5 shrink-0">
                        <Clock className="w-2.5 h-2.5" /> {timeLabel}
                      </span>
                    </div>
                    <div className="text-[10px] text-[var(--ps-panel-muted)] truncate flex items-center gap-1">
                      {entry.kind === 'settings' ? (
                        <Settings className="w-2.5 h-2.5 text-sky-400 shrink-0" />
                      ) : (
                        <Sparkles className="w-2.5 h-2.5 text-sky-400 shrink-0" />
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
                  className={`w-full text-left px-2.5 py-2 transition-colors flex items-start gap-2 ${
                    isCurrent
                      ? 'bg-[var(--ps-panel-row-active)]'
                      : isFuture
                        ? 'bg-[var(--ps-panel-surface)] opacity-50 hover:opacity-85'
                        : 'bg-[var(--ps-panel-bg)] hover:bg-[var(--ps-panel-row-hover)]'
                  }`}
                >
                  <div
                    className={`mt-0.5 w-4 h-4 rounded-xs flex items-center justify-center shrink-0 font-mono-nums text-[9px] font-semibold ${
                      isCurrent ? 'bg-[#1473e6] text-white' : 'bg-black/20 text-[var(--ps-panel-muted)]'
                    }`}
                  >
                    {isCurrent ? <Check className="w-2.5 h-2.5 stroke-[3]" /> : idx + 1}
                  </div>
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium truncate">{entry.label}</span>
                      <span className="text-[9px] font-mono-nums text-[var(--ps-panel-muted)] flex items-center gap-0.5 shrink-0">
                        <Clock className="w-2.5 h-2.5" /> {timeLabel}
                      </span>
                    </div>
                    <div className="text-[10px] text-[var(--ps-panel-muted)] truncate flex items-center gap-1">
                      {entry.presetId && <Sparkles className="w-2.5 h-2.5 text-sky-400 shrink-0" />}
                      {!entry.presetId && Object.keys(entry.manualAdjustments).length > 0 && (
                        <Sliders className="w-2.5 h-2.5 text-sky-400 shrink-0" />
                      )}
                      {entry.layers.length > 1 && <Layers className="w-2.5 h-2.5 text-emerald-400 shrink-0" />}
                      {entry.crop && <Crop className="w-2.5 h-2.5 text-purple-400 shrink-0" />}
                      <span className="truncate">{summary}</span>
                    </div>
                  </div>
                </button>
              );
            })}
      </div>

      {/* Footer Branch Info */}
      <div className="px-2.5 py-1.5 border-t border-[var(--ps-panel-border)] flex items-center justify-between text-[10px] text-[var(--ps-panel-muted)] bg-[var(--ps-panel-surface)]">
        <span>
          {futureCount > 0
            ? `${futureCount} redo step${futureCount === 1 ? '' : 's'} ahead`
            : 'Tracks image & settings changes'}
        </span>
        {futureCount > 0 && (
          <button
            type="button"
            onClick={isGlobalView ? truncateGlobalFutureHistory : truncateFutureHistory}
            className="text-rose-400 hover:underline flex items-center gap-1 font-medium"
          >
            <Trash2 className="w-3 h-3" /> Clear Redo
          </button>
        )}
      </div>
    </div>
  );
});
