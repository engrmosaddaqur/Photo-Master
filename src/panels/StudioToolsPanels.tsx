import React, { useState } from 'react';
import {
  CheckSquare,
  CircleDot,
  Eye,
  EyeOff,
  FolderOpen,
  PenTool,
  Play,
  Plus,
  Radio,
  Square,
  Trash2,
  Wand2,
} from 'lucide-react';
import { useEditor } from '../state/EditorContext';

export const ChannelsPanel: React.FC = () => {
  const {
    activeDoc,
    channelVisibility,
    setChannelVisibility,
    selection,
    saveActiveSelectionChannel,
    loadSavedSelectionChannel,
    deleteSavedSelectionChannel,
  } = useEditor();
  const [channelName, setChannelName] = useState('');

  if (!activeDoc) return null;

  const isAllRgb = channelVisibility.r && channelVisibility.g && channelVisibility.b;

  const toggleChannel = (key: 'r' | 'g' | 'b') => {
    setChannelVisibility({
      ...channelVisibility,
      [key]: !channelVisibility[key],
    });
  };

  const soloChannel = (key: 'r' | 'g' | 'b' | 'all') => {
    if (key === 'all') {
      setChannelVisibility({ r: true, g: true, b: true });
      return;
    }
    setChannelVisibility({
      r: key === 'r',
      g: key === 'g',
      b: key === 'b',
    });
  };

  const channels: Array<{ key: 'r' | 'g' | 'b'; label: string; dot: string }> = [
    { key: 'r', label: 'Red', dot: 'bg-rose-500' },
    { key: 'g', label: 'Green', dot: 'bg-emerald-500' },
    { key: 'b', label: 'Blue', dot: 'bg-sky-500' },
  ];

  return (
    <div className="flex flex-col h-full overflow-y-auto p-3 space-y-4 text-xs">
      <div>
        <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 mb-2">
          Color Channels
        </div>
        <div className="space-y-1.5">
          <button
            type="button"
            onClick={() => soloChannel('all')}
            className={`w-full px-2.5 py-2 rounded-lg border flex items-center justify-between transition-colors ${
              isAllRgb
                ? 'border-amber-500 bg-amber-500/10 text-zinc-900 dark:text-zinc-100 font-semibold'
                : 'border-zinc-200 dark:border-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-800/70'
            }`}
          >
            <span className="flex items-center gap-2">
              <span className="w-3.5 h-3.5 rounded-full bg-gradient-to-tr from-rose-500 via-emerald-500 to-sky-500" />
              RGB Composite
            </span>
            <span className="text-[10px] font-mono-nums text-zinc-500">
              {isAllRgb ? 'Active' : 'Restore All'}
            </span>
          </button>

          {channels.map((ch) => {
            const visible = channelVisibility[ch.key];
            return (
              <div
                key={ch.key}
                className={`px-2.5 py-1.5 rounded-lg border flex items-center justify-between ${
                  visible
                    ? 'border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/60'
                    : 'border-zinc-200/50 dark:border-zinc-800/40 opacity-55'
                }`}
              >
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => toggleChannel(ch.key)}
                    title={visible ? `Hide ${ch.label} channel` : `Show ${ch.label} channel`}
                    className="text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100"
                  >
                    {visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                  </button>
                  <span className={`w-2.5 h-2.5 rounded-full ${ch.dot}`} />
                  <span className="font-medium">{ch.label}</span>
                </div>
                <button
                  type="button"
                  onClick={() => soloChannel(ch.key)}
                  className="px-2 py-0.5 rounded bg-zinc-200/70 dark:bg-zinc-800 hover:bg-amber-500 hover:text-zinc-950 text-[10px] font-medium"
                >
                  Solo
                </button>
              </div>
            );
          })}
        </div>
      </div>

      <div className="border-t border-zinc-200 dark:border-zinc-800 pt-3 space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
            Saved Alpha Selections
          </span>
          <span className="text-[10px] font-mono-nums text-zinc-400">
            {activeDoc.savedChannels?.length ?? 0}
          </span>
        </div>

        <div className="flex gap-1.5">
          <input
            type="text"
            value={channelName}
            onChange={(e) => setChannelName(e.target.value)}
            placeholder="Alpha channel name..."
            className="flex-1 px-2 py-1 rounded-md bg-zinc-100 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-[11px]"
          />
          <button
            type="button"
            disabled={!selection}
            onClick={() => {
              saveActiveSelectionChannel(channelName);
              setChannelName('');
            }}
            title={selection ? 'Save active marquee/lasso/wand selection' : 'Make a selection on canvas first'}
            className="px-2.5 py-1 rounded-md bg-amber-500 hover:bg-amber-400 text-zinc-950 font-semibold text-[11px] flex items-center gap-1 disabled:opacity-40"
          >
            <Plus className="w-3 h-3" /> Save
          </button>
        </div>

        {!activeDoc.savedChannels?.length ? (
          <div className="p-3 rounded-lg border border-dashed border-zinc-200 dark:border-zinc-800 text-[11px] text-zinc-500 text-center">
            Make a selection with Marquee, Lasso, or Magic Wand and click Save to store reusable Alpha masks.
          </div>
        ) : (
          <div className="space-y-1.5">
            {activeDoc.savedChannels.map((ch) => (
              <div
                key={ch.id}
                className="p-2 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 flex items-center justify-between gap-2"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <CircleDot className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                  <div className="min-w-0">
                    <div className="font-medium truncate">{ch.name}</div>
                    <div className="text-[10px] text-zinc-500">
                      {ch.selection.shape} · {Math.round(ch.selection.width * 100)}%×{Math.round(ch.selection.height * 100)}%
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => loadSavedSelectionChannel(ch.id)}
                    title="Load selection onto canvas"
                    className="px-2 py-1 rounded bg-zinc-200 dark:bg-zinc-800 hover:bg-amber-500 hover:text-zinc-950 text-[10px] font-medium flex items-center gap-1"
                  >
                    <CheckSquare className="w-3 h-3" /> Load
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteSavedSelectionChannel(ch.id)}
                    className="p-1 text-zinc-400 hover:text-rose-500"
                    title="Delete Alpha channel"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export const PathsPanel: React.FC = () => {
  const {
    activeDoc,
    setActiveTool,
    editingPathId,
    setEditingPathId,
    strokeSavedPath,
    fillSavedPath,
    selectionFromSavedPath,
    deleteSavedPath,
    combinePathsBoolean,
    convertPathToVectorMask,
  } = useEditor();

  const [pathAId, setPathAId] = useState<string>('');
  const [pathBId, setPathBId] = useState<string>('');

  if (!activeDoc) return null;

  const savedPaths = activeDoc.savedPaths ?? [];
  const effectiveA = savedPaths.some((p) => p.id === pathAId) ? pathAId : savedPaths[0]?.id ?? '';
  const effectiveB = savedPaths.some((p) => p.id === pathBId)
    ? pathBId
    : savedPaths[1]?.id ?? savedPaths[0]?.id ?? '';

  return (
    <div className="flex flex-col h-full overflow-y-auto p-3 space-y-3 text-xs">
      <div className="flex items-center justify-between">
        <div>
          <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
            Vector Work Paths
          </div>
          <p className="text-[10px] text-zinc-500">
            Paths drawn with the Pen Tool (P) are stored here.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setEditingPathId(null);
            setActiveTool('pen');
          }}
          className="px-2 py-1 rounded-md bg-amber-500/15 hover:bg-amber-500/25 text-amber-500 font-semibold text-[11px] flex items-center gap-1"
        >
          <PenTool className="w-3 h-3" /> Pen Tool
        </button>
      </div>

      {savedPaths.length >= 2 && (
        <div className="p-2.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 space-y-2">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
            Pathfinder Booleans
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            <select
              aria-label="Boolean Path A"
              value={effectiveA}
              onChange={(e) => setPathAId(e.target.value)}
              className="px-2 py-1 rounded bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-[11px]"
            >
              {savedPaths.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
            <select
              aria-label="Boolean Path B"
              value={effectiveB}
              onChange={(e) => setPathBId(e.target.value)}
              className="px-2 py-1 rounded bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-[11px]"
            >
              {savedPaths.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-4 gap-1">
            {(['unite', 'subtract', 'intersect', 'exclude'] as const).map((op) => (
              <button
                key={op}
                type="button"
                disabled={!effectiveA || !effectiveB || effectiveA === effectiveB}
                onClick={() => combinePathsBoolean(effectiveA, effectiveB, op)}
                className="py-1 px-1.5 rounded bg-zinc-200 dark:bg-zinc-800 hover:bg-amber-500 hover:text-zinc-950 text-[10px] font-semibold capitalize disabled:opacity-40"
              >
                {op}
              </button>
            ))}
          </div>
        </div>
      )}

      {!savedPaths.length ? (
        <div className="p-4 rounded-xl border border-dashed border-zinc-200 dark:border-zinc-800 text-center space-y-2">
          <PenTool className="w-6 h-6 mx-auto text-zinc-400" />
          <div className="text-[11px] text-zinc-500">
            No saved paths yet. Switch to the Pen Tool (P), click vertices on canvas, and double-click to save a Work Path.
          </div>
        </div>
      ) : (
        <div className="space-y-2">
          {savedPaths.map((p) => {
            const isEditing = editingPathId === p.id;
            return (
              <div
                key={p.id}
                className={`p-2.5 rounded-lg border space-y-2 ${
                  isEditing
                    ? 'border-sky-500 bg-sky-500/10'
                    : 'border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900'
                }`}
              >
                <div className="flex items-center justify-between">
                  <div className="font-medium flex items-center gap-1.5 truncate">
                    <PenTool className={`w-3.5 h-3.5 shrink-0 ${isEditing ? 'text-sky-500' : 'text-amber-500'}`} />
                    <span className="truncate">{p.name}</span>
                    {isEditing && (
                      <span className="px-1.5 py-0.5 rounded bg-sky-500 text-white text-[9px] font-semibold">
                        Editing
                      </span>
                    )}
                  </div>
                  <span className="text-[10px] font-mono-nums text-zinc-500">
                    {p.points.length} pts {p.closed ? '· Closed' : ''}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      if (isEditing) {
                        setEditingPathId(null);
                      } else {
                        setEditingPathId(p.id);
                        setActiveTool('pen');
                      }
                    }}
                    className={`py-1 px-1 rounded text-[10px] font-medium flex items-center justify-center gap-0.5 ${
                      isEditing
                        ? 'bg-sky-500 text-white'
                        : 'bg-zinc-200 dark:bg-zinc-800 hover:bg-sky-500 hover:text-white'
                    }`}
                  >
                    <PenTool className="w-3 h-3" /> {isEditing ? 'Done' : 'Edit Nodes'}
                  </button>
                  <button
                    type="button"
                    onClick={() => strokeSavedPath(p.id)}
                    className="py-1 px-1 rounded bg-zinc-200 dark:bg-zinc-800 hover:bg-amber-500 hover:text-zinc-950 text-[10px] font-medium flex items-center justify-center gap-0.5"
                  >
                    <Wand2 className="w-3 h-3" /> Stroke
                  </button>
                  <button
                    type="button"
                    onClick={() => fillSavedPath(p.id)}
                    className="py-1 px-1 rounded bg-zinc-200 dark:bg-zinc-800 hover:bg-sky-500 hover:text-white text-[10px] font-medium flex items-center justify-center gap-0.5"
                  >
                    <Square className="w-3 h-3" /> Fill
                  </button>
                  <button
                    type="button"
                    onClick={() => selectionFromSavedPath(p.id)}
                    className="py-1 px-1 rounded bg-zinc-200 dark:bg-zinc-800 hover:bg-amber-500 hover:text-zinc-950 text-[10px] font-medium flex items-center justify-center gap-0.5"
                  >
                    <FolderOpen className="w-3 h-3" /> Select
                  </button>
                  <button
                    type="button"
                    onClick={() => convertPathToVectorMask(p.id)}
                    className="py-1 px-1 rounded bg-zinc-200 dark:bg-zinc-800 hover:bg-amber-500 hover:text-zinc-950 text-[10px] font-medium flex items-center justify-center gap-0.5"
                  >
                    <Square className="w-3 h-3" /> To Mask
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (isEditing) setEditingPathId(null);
                      deleteSavedPath(p.id);
                    }}
                    className="py-1 px-1 rounded bg-zinc-200 dark:bg-zinc-800 hover:bg-rose-500 hover:text-white text-[10px] font-medium flex items-center justify-center gap-0.5"
                  >
                    <Trash2 className="w-3 h-3" /> Delete
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export const ActionsPanel: React.FC = () => {
  const {
    actionMacros,
    isRecordingAction,
    recordedSteps,
    startRecordingAction,
    stopRecordingAction,
    playActionMacro,
    deleteActionMacro,
    importAbrOrBrushFile,
    importPatPatternFile,
    importedPatterns,
  } = useEditor();
  const [macroName, setMacroName] = useState('');

  return (
    <div className="flex flex-col h-full overflow-y-auto p-3 space-y-3 text-xs">
      <div className="p-2.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 space-y-2">
        <div className="flex items-center justify-between">
          <span className="font-semibold text-[11px] uppercase tracking-wider text-zinc-500">
            Action Recorder
          </span>
          {isRecordingAction && (
            <span className="text-[10px] font-semibold text-rose-500 flex items-center gap-1 animate-pulse">
              <Radio className="w-3 h-3" /> REC ({recordedSteps.length})
            </span>
          )}
        </div>

        {!isRecordingAction ? (
          <button
            type="button"
            onClick={startRecordingAction}
            className="w-full py-1.5 px-3 rounded-lg bg-rose-500/15 hover:bg-rose-500 hover:text-white border border-rose-500/40 text-rose-500 font-semibold flex items-center justify-center gap-1.5 transition-colors"
          >
            <Radio className="w-3.5 h-3.5" /> Record New Action
          </button>
        ) : (
          <div className="space-y-1.5">
            <input
              type="text"
              value={macroName}
              onChange={(e) => setMacroName(e.target.value)}
              placeholder="Action name (e.g. Portrait Pop)..."
              className="w-full px-2 py-1 rounded-md bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-[11px]"
            />
            <button
              type="button"
              onClick={() => {
                stopRecordingAction(macroName);
                setMacroName('');
              }}
              className="w-full py-1.5 px-3 rounded-lg bg-amber-500 hover:bg-amber-400 text-zinc-950 font-semibold flex items-center justify-center gap-1.5"
            >
              <Square className="w-3 h-3" /> Stop & Save Action ({recordedSteps.length} steps)
            </button>
          </div>
        )}
      </div>

      {/* Adobe Brush (.ABR) & Pattern (.PAT) Pack Importers */}
      <div className="p-2.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 space-y-2">
        <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
          Adobe Asset Packs (.ABR / .PAT)
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          <label className="py-1.5 px-2 rounded-lg bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 hover:border-amber-500 text-center text-[11px] font-medium cursor-pointer whitespace-nowrap">
            Import .ABR Brush
            <input
              type="file"
              accept=".abr,.json"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void importAbrOrBrushFile(f);
                e.target.value = '';
              }}
            />
          </label>
          <label className="py-1.5 px-2 rounded-lg bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 hover:border-amber-500 text-center text-[11px] font-medium cursor-pointer whitespace-nowrap">
            Import .PAT Pattern
            <input
              type="file"
              accept=".pat"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void importPatPatternFile(f);
                e.target.value = '';
              }}
            />
          </label>
        </div>
        {importedPatterns.length > 0 && (
          <div className="grid grid-cols-4 gap-1.5 pt-1">
            {importedPatterns.slice(0, 8).map((pat) => (
              <div
                key={pat.id}
                title={`${pat.name} (${pat.width}×${pat.height})`}
                className="aspect-square rounded border border-zinc-300 dark:border-zinc-700 overflow-hidden bg-zinc-200 dark:bg-zinc-800"
              >
                <img src={pat.previewDataUrl} alt={pat.name} className="w-full h-full object-cover" />
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="space-y-1.5">
        <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
          Saved Action Macros
        </div>
        {actionMacros.map((macro) => (
          <div
            key={macro.id}
            className="p-2.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/70 space-y-1.5"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="font-semibold truncate">{macro.name}</div>
                <div className="text-[10px] text-zinc-500">
                  {macro.steps.length} step{macro.steps.length === 1 ? '' : 's'}
                  {macro.isBuiltin ? ' · Studio Macro' : ' · Custom'}
                </div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => playActionMacro(macro.id)}
                  className="px-2.5 py-1 rounded-md bg-amber-500 hover:bg-amber-400 text-zinc-950 font-semibold text-[11px] flex items-center gap-1"
                >
                  <Play className="w-3 h-3" /> Play
                </button>
                {!macro.isBuiltin && (
                  <button
                    type="button"
                    onClick={() => deleteActionMacro(macro.id)}
                    className="p-1 text-zinc-400 hover:text-rose-500"
                    title="Delete custom action"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
            <div className="text-[10px] text-zinc-500 space-y-0.5 pl-2 border-l border-zinc-200 dark:border-zinc-800">
              {macro.steps.map((s, idx) => (
                <div key={idx} className="truncate">
                  {idx + 1}. {s.label}
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
