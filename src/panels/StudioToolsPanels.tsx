import React, { useState } from 'react';
import {
  CheckSquare,
  Circle,
  CircleDot,
  CircleDashed,
  Eye,
  EyeOff,
  FilePlus2,
  FolderOpen,
  PenTool,
  Play,
  Plus,
  Radio,
  Square,
  Terminal,
  Trash2,
  Wand2,
} from 'lucide-react';
import { useEditor } from '../state/EditorContext';
import { translate } from '../i18n/translations';
import { FILTER_SCRIPT_PRESETS, validateFilterScript } from '../services/filterScriptSandbox';
import { PanelMenuButton, PanelMenuItem } from './PanelChrome';

export const ChannelsPanel: React.FC = React.memo(() => {
  const {
    activeDoc,
    channelVisibility,
    setChannelVisibility,
    selection,
    saveActiveSelectionChannel,
    loadSavedSelectionChannel,
    deleteSavedSelectionChannel,
    showToast,
    language,
  } = useEditor();
  const [channelName, setChannelName] = useState('');
  const [selectedRow, setSelectedRow] = useState<'all' | 'r' | 'g' | 'b' | string>('all');

  if (!activeDoc) return null;

  const isAllRgb = channelVisibility.r && channelVisibility.g && channelVisibility.b;

  const toggleChannel = (key: 'r' | 'g' | 'b') => {
    setChannelVisibility({
      ...channelVisibility,
      [key]: !channelVisibility[key],
    });
  };

  const soloChannel = (key: 'r' | 'g' | 'b' | 'all') => {
    setSelectedRow(key);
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

  const channels: Array<{
    key: 'r' | 'g' | 'b';
    label: string;
    shortcut: string;
    thumbStyle: string;
  }> = [
    { key: 'r', label: 'Red', shortcut: 'Ctrl+3', thumbStyle: 'from-zinc-900 via-rose-400 to-white' },
    { key: 'g', label: 'Green', shortcut: 'Ctrl+4', thumbStyle: 'from-zinc-900 via-emerald-400 to-white' },
    { key: 'b', label: 'Blue', shortcut: 'Ctrl+5', thumbStyle: 'from-zinc-900 via-sky-400 to-white' },
  ];

  const menuItems: PanelMenuItem[] = [
    {
      id: 'new-ch',
      label: 'New Channel...',
      onSelect: () => {
        saveActiveSelectionChannel(channelName || `Alpha ${(activeDoc.savedChannels?.length ?? 0) + 1}`);
        setChannelName('');
      },
      disabled: !selection,
    },
    {
      id: 'dup-ch',
      label: 'Duplicate Channel...',
      onSelect: () => showToast('Channel duplicate saved in Alpha list'),
      disabled: !selection,
    },
    {
      id: 'del-ch',
      label: 'Delete Channel',
      disabled: !activeDoc.savedChannels?.some((c) => c.id === selectedRow),
      onSelect: () => {
        if (activeDoc.savedChannels?.some((c) => c.id === selectedRow)) {
          deleteSavedSelectionChannel(selectedRow);
          setSelectedRow('all');
        }
      },
    },
    { id: 'div1', divider: true },
    {
      id: 'spot',
      label: 'New Spot Channel...',
      onSelect: () => showToast('Spot channel preset prepared (CMYK plate)'),
    },
    {
      id: 'merge-ch',
      label: 'Reset RGB Composite',
      onSelect: () => soloChannel('all'),
    },
    { id: 'div2', divider: true },
    {
      id: 'cmyk-c',
      label: 'View Cyan Plate',
      checked: channelVisibility.cmykPlate === 'c',
      onSelect: () => setChannelVisibility({ ...channelVisibility, cmykPlate: 'c' }),
    },
    {
      id: 'cmyk-m',
      label: 'View Magenta Plate',
      checked: channelVisibility.cmykPlate === 'm',
      onSelect: () => setChannelVisibility({ ...channelVisibility, cmykPlate: 'm' }),
    },
    {
      id: 'cmyk-y',
      label: 'View Yellow Plate',
      checked: channelVisibility.cmykPlate === 'y',
      onSelect: () => setChannelVisibility({ ...channelVisibility, cmykPlate: 'y' }),
    },
    {
      id: 'cmyk-k',
      label: 'View Black (K) Plate',
      checked: channelVisibility.cmykPlate === 'k',
      onSelect: () => setChannelVisibility({ ...channelVisibility, cmykPlate: 'k' }),
    },
  ];

  const activeAlpha = activeDoc.savedChannels?.find((c) => c.id === selectedRow);

  return (
    <div className="ps-panel flex flex-col h-full text-[11px] select-none">
      {/* Subtle Photoshop CC subheader + hamburger menu */}
      <div className="px-2.5 py-1 border-b border-[var(--ps-panel-border)] flex items-center justify-between bg-[var(--ps-panel-surface)] shrink-0">
        <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--ps-panel-muted)]">
          {translate(language, 'panel.channels')}
        </span>
        <PanelMenuButton items={menuItems} title="Channels Panel Menu" />
      </div>

      <div className="flex-1 overflow-y-auto">
        {/* Authentic Photoshop CC Channel Stack Rows */}
        <div className="divide-y divide-[var(--ps-panel-border)] border-b border-[var(--ps-panel-border)]">
          {/* RGB Composite Row */}
          <div
            onClick={() => soloChannel('all')}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => e.key === 'Enter' && soloChannel('all')}
            className={`flex items-center h-11 cursor-pointer transition-colors ${
              selectedRow === 'all' || isAllRgb
                ? 'bg-[var(--ps-panel-row-active)]'
                : 'bg-[var(--ps-panel-bg)] hover:bg-[var(--ps-panel-row-hover)]'
            }`}
          >
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                soloChannel('all');
              }}
              title="Show RGB Composite"
              aria-label="Show RGB Composite"
              aria-pressed={isAllRgb}
              className="w-8 h-full flex items-center justify-center border-r border-[var(--ps-panel-border)] shrink-0 text-[var(--ps-panel-text)]"
            >
              {isAllRgb ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5 opacity-40" />}
            </button>
            <div className="flex items-center gap-2.5 px-2.5 flex-1 min-w-0">
              <div className="w-8 h-7 border border-[var(--ps-panel-border-strong)] bg-white overflow-hidden shrink-0">
                {activeDoc.originalDataUrl ? (
                  <img
                    src={activeDoc.originalDataUrl}
                    alt="RGB"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full bg-gradient-to-tr from-rose-500 via-emerald-500 to-sky-500" />
                )}
              </div>
              <span className="font-medium truncate">RGB</span>
            </div>
            <span className="pr-3 text-[10px] font-mono-nums text-[var(--ps-panel-muted)] shrink-0">
              Ctrl+2
            </span>
          </div>

          {/* Red, Green, Blue Rows */}
          {channels.map((ch) => {
            const visible = channelVisibility[ch.key];
            const isSel = selectedRow === ch.key;
            return (
              <div
                key={ch.key}
                onClick={() => soloChannel(ch.key)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => e.key === 'Enter' && soloChannel(ch.key)}
                className={`flex items-center h-11 cursor-pointer transition-colors ${
                  isSel
                    ? 'bg-[var(--ps-panel-row-active)]'
                    : 'bg-[var(--ps-panel-bg)] hover:bg-[var(--ps-panel-row-hover)]'
                } ${visible ? '' : 'opacity-65'}`}
              >
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    toggleChannel(ch.key);
                  }}
                  title={visible ? `Hide ${ch.label} channel` : `Show ${ch.label} channel`}
                  aria-label={visible ? `Hide ${ch.label} channel` : `Show ${ch.label} channel`}
                  aria-pressed={visible}
                  className="w-8 h-full flex items-center justify-center border-r border-[var(--ps-panel-border)] shrink-0 text-[var(--ps-panel-text)]"
                >
                  {visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5 opacity-40" />}
                </button>
                <div className="flex items-center gap-2.5 px-2.5 flex-1 min-w-0">
                  <div
                    className={`w-8 h-7 border border-[var(--ps-panel-border-strong)] bg-gradient-to-br ${ch.thumbStyle} shrink-0`}
                  />
                  <span className="font-medium truncate">{ch.label}</span>
                </div>
                <span className="pr-3 text-[10px] font-mono-nums text-[var(--ps-panel-muted)] shrink-0">
                  {ch.shortcut}
                </span>
              </div>
            );
          })}

          {/* Saved Alpha Selection Channels */}
          {activeDoc.savedChannels?.map((ch) => {
            const isSel = selectedRow === ch.id;
            return (
              <div
                key={ch.id}
                onClick={() => setSelectedRow(ch.id)}
                className={`flex items-center h-11 cursor-pointer transition-colors ${
                  isSel
                    ? 'bg-[var(--ps-panel-row-active)]'
                    : 'bg-[var(--ps-panel-bg)] hover:bg-[var(--ps-panel-row-hover)]'
                }`}
              >
                <div className="w-8 h-full flex items-center justify-center border-r border-[var(--ps-panel-border)] shrink-0">
                  <CircleDot className="w-3.5 h-3.5 text-sky-400" />
                </div>
                <div className="flex items-center gap-2.5 px-2.5 flex-1 min-w-0">
                  <div className="w-8 h-7 border border-[var(--ps-panel-border-strong)] bg-black flex items-center justify-center shrink-0">
                    <div className="w-4 h-4 rounded-sm bg-white/90" />
                  </div>
                  <div className="min-w-0">
                    <div className="font-medium truncate">{ch.name}</div>
                    <div className="text-[9px] text-[var(--ps-panel-muted)]">
                      {ch.selection.shape} · {Math.round(ch.selection.width * 100)}%×{Math.round(ch.selection.height * 100)}%
                    </div>
                  </div>
                </div>
                <div className="pr-2 flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      loadSavedSelectionChannel(ch.id);
                    }}
                    title="Load selection onto canvas"
                    aria-label={`Load selection ${ch.name}`}
                    className="px-1.5 py-0.5 rounded-xs bg-black/20 hover:bg-[#1473e6] hover:text-white text-[10px]"
                  >
                    Load
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      deleteSavedSelectionChannel(ch.id);
                    }}
                    title="Delete Alpha channel"
                    aria-label={`Delete Alpha channel ${ch.name}`}
                    className="p-0.5 text-[var(--ps-panel-muted)] hover:text-rose-400"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {/* CMYK Ink Plates & AM Halftone Screen */}
        <div className="p-2.5 space-y-2 border-b border-[var(--ps-panel-border)]">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--ps-panel-muted)]">
              CMYK Ink Plates &amp; Halftone
            </span>
            {channelVisibility.cmykPlate && channelVisibility.cmykPlate !== 'all' && (
              <button
                type="button"
                onClick={() => setChannelVisibility({ ...channelVisibility, cmykPlate: 'all' })}
                className="text-[10px] text-sky-400 hover:underline font-medium"
              >
                Reset CMYK
              </button>
            )}
          </div>

          <div className="grid grid-cols-5 gap-1">
            {(
              [
                { id: 'all', label: 'CMYK', dot: 'bg-gradient-to-tr from-cyan-400 via-pink-500 to-yellow-400' },
                { id: 'c', label: 'C', dot: 'bg-cyan-400' },
                { id: 'm', label: 'M', dot: 'bg-pink-500' },
                { id: 'y', label: 'Y', dot: 'bg-yellow-400' },
                { id: 'k', label: 'K', dot: 'bg-zinc-900 dark:bg-zinc-200' },
              ] as const
            ).map((plate) => {
              const active = (channelVisibility.cmykPlate ?? 'all') === plate.id;
              return (
                <button
                  key={plate.id}
                  type="button"
                  aria-label={`Isolate ${plate.label} Plate`}
                  onClick={() =>
                    setChannelVisibility({
                      ...channelVisibility,
                      cmykPlate: plate.id,
                    })
                  }
                  className={`py-1 px-1 rounded-xs border text-[10px] font-semibold flex flex-col items-center gap-0.5 transition-colors ${
                    active
                      ? 'border-[#1473e6] bg-[#1473e6]/20 text-[var(--ps-panel-text)]'
                      : 'border-[var(--ps-panel-border)] bg-[var(--ps-panel-surface)] text-[var(--ps-panel-muted)] hover:bg-[var(--ps-panel-row-hover)]'
                  }`}
                >
                  <span className={`w-2 h-2 rounded-full ${plate.dot}`} />
                  <span>{plate.label}</span>
                </button>
              );
            })}
          </div>

          <div className="ps-panel-well p-2 rounded-xs space-y-1">
            <div className="flex items-center justify-between text-[10px]">
              <span className="font-medium">AM Halftone Screen</span>
              <span className="font-mono-nums text-sky-400 font-semibold">
                {(channelVisibility.halftoneLpi ?? 0) > 0 ? `${channelVisibility.halftoneLpi} LPI` : 'Off'}
              </span>
            </div>
            <input
              type="range"
              aria-label="Halftone Screen LPI"
              min={0}
              max={150}
              step={5}
              value={channelVisibility.halftoneLpi ?? 0}
              onChange={(e) =>
                setChannelVisibility({
                  ...channelVisibility,
                  halftoneLpi: Number(e.target.value),
                })
              }
              className="w-full studio-slider"
            />
            <div className="grid grid-cols-4 gap-1">
              {[0, 45, 85, 133].map((lpiVal) => (
                <button
                  key={lpiVal}
                  type="button"
                  onClick={() => setChannelVisibility({ ...channelVisibility, halftoneLpi: lpiVal })}
                  className={`py-0.5 rounded-xs text-[9px] font-mono-nums ${
                    (channelVisibility.halftoneLpi ?? 0) === lpiVal
                      ? 'bg-[#1473e6] text-white font-semibold'
                      : 'bg-black/15 text-[var(--ps-panel-muted)]'
                  }`}
                >
                  {lpiVal === 0 ? 'Off' : `${lpiVal} LPI`}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Save Alpha Channel input */}
        <div className="p-2.5 space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--ps-panel-muted)]">
              Saved Alpha Selections
            </span>
            <span className="text-[10px] font-mono-nums text-[var(--ps-panel-muted)]">
              {activeDoc.savedChannels?.length ?? 0}
            </span>
          </div>
          <div className="flex gap-1.5">
            <input
              type="text"
              value={channelName}
              onChange={(e) => setChannelName(e.target.value)}
              placeholder="Alpha channel name..."
              className="ps-panel-input flex-1 px-2 py-1 rounded-xs text-[10px]"
            />
            <button
              type="button"
              disabled={!selection}
              onClick={() => {
                saveActiveSelectionChannel(channelName);
                setChannelName('');
              }}
              className="px-2 py-1 rounded-xs bg-[#1473e6] hover:bg-[#0d66d0] text-white font-semibold text-[10px] flex items-center gap-1 disabled:opacity-40"
            >
              <Plus className="w-3 h-3" /> Save
            </button>
          </div>
        </div>
      </div>

      {/* Authentic Photoshop CC Channels Footer Bar (4 icons) */}
      <div className="border-t border-[var(--ps-panel-border)] bg-[var(--ps-panel-surface)] px-3 py-1.5 flex items-center justify-end gap-3 shrink-0">
        <button
          type="button"
          disabled={!activeAlpha}
          onClick={() => activeAlpha && loadSavedSelectionChannel(activeAlpha.id)}
          title="Load channel as selection"
          aria-label="Load channel as selection"
          className="p-1 rounded-xs text-[var(--ps-panel-text)] hover:bg-black/15 dark:hover:bg-white/10 disabled:opacity-35"
        >
          <CircleDashed className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          disabled={!selection}
          onClick={() => {
            saveActiveSelectionChannel(channelName);
            setChannelName('');
          }}
          title="Save selection as channel"
          aria-label="Save selection as channel"
          className="p-1 rounded-xs text-[var(--ps-panel-text)] hover:bg-black/15 dark:hover:bg-white/10 disabled:opacity-35"
        >
          <svg viewBox="0 0 18 14" className="w-4 h-3.5 fill-current">
            <path d="M1 0h16a1 1 0 011 1v12a1 1 0 01-1 1H1a1 1 0 01-1-1V1a1 1 0 011-1zm8 3a4 4 0 100 8 4 4 0 000-8z" />
          </svg>
        </button>
        <button
          type="button"
          disabled={!selection}
          onClick={() => {
            saveActiveSelectionChannel(`Alpha ${(activeDoc.savedChannels?.length ?? 0) + 1}`);
          }}
          title="Create new channel"
          aria-label="Create new channel"
          className="p-1 rounded-xs text-[var(--ps-panel-text)] hover:bg-black/15 dark:hover:bg-white/10 disabled:opacity-35"
        >
          <FilePlus2 className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          disabled={!activeAlpha}
          onClick={() => {
            if (activeAlpha) {
              deleteSavedSelectionChannel(activeAlpha.id);
              setSelectedRow('all');
            }
          }}
          title="Delete current channel"
          aria-label="Delete current channel"
          className="p-1 rounded-xs text-[var(--ps-panel-text)] hover:text-rose-400 hover:bg-black/15 dark:hover:bg-white/10 disabled:opacity-35"
        >
          <Trash2 className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
});

export const PathsPanel: React.FC = React.memo(() => {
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
    showToast,
    language,
  } = useEditor();

  const [pathAId, setPathAId] = useState<string>('');
  const [pathBId, setPathBId] = useState<string>('');
  const [selectedPathId, setSelectedPathId] = useState<string>('');

  if (!activeDoc) return null;

  const savedPaths = activeDoc.savedPaths ?? [];
  const effectiveA = savedPaths.some((p) => p.id === pathAId) ? pathAId : savedPaths[0]?.id ?? '';
  const effectiveB = savedPaths.some((p) => p.id === pathBId)
    ? pathBId
    : savedPaths[1]?.id ?? savedPaths[0]?.id ?? '';
  const activePath = savedPaths.find((p) => p.id === selectedPathId) ?? savedPaths[0];

  const menuItems: PanelMenuItem[] = [
    {
      id: 'new-path',
      label: 'New Path...',
      onSelect: () => {
        setEditingPathId(null);
        setActiveTool('pen');
      },
    },
    {
      id: 'dup-path',
      label: 'Duplicate Path...',
      disabled: !activePath,
      onSelect: () => showToast('Path ready in Pen Tool (P)'),
    },
    {
      id: 'del-path',
      label: 'Delete Path',
      disabled: !activePath,
      onSelect: () => activePath && deleteSavedPath(activePath.id),
    },
    { id: 'd1', divider: true },
    {
      id: 'make-sel',
      label: 'Make Selection...',
      disabled: !activePath,
      onSelect: () => activePath && selectionFromSavedPath(activePath.id),
    },
    {
      id: 'fill-path',
      label: 'Fill Path...',
      disabled: !activePath,
      onSelect: () => activePath && fillSavedPath(activePath.id),
    },
    {
      id: 'stroke-path',
      label: 'Stroke Path...',
      disabled: !activePath,
      onSelect: () => activePath && strokeSavedPath(activePath.id),
    },
    {
      id: 'clip-path',
      label: 'Convert to Vector Mask',
      disabled: !activePath,
      onSelect: () => activePath && convertPathToVectorMask(activePath.id),
    },
  ];

  return (
    <div className="ps-panel flex flex-col h-full text-[11px] select-none">
      {/* Header + Hamburger Menu */}
      <div className="px-2.5 py-1 border-b border-[var(--ps-panel-border)] flex items-center justify-between bg-[var(--ps-panel-surface)] shrink-0">
        <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--ps-panel-muted)]">
          {translate(language, 'panel.paths')}
        </span>
        <PanelMenuButton items={menuItems} title="Paths Panel Menu" />
      </div>

      <div className="flex-1 overflow-y-auto p-2.5 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <p className="text-[10px] text-[var(--ps-panel-muted)]">
            Paths drawn with the Pen Tool (P) appear here.
          </p>
          <button
            type="button"
            onClick={() => {
              setEditingPathId(null);
              setActiveTool('pen');
            }}
            className="px-2 py-1 rounded-xs bg-[var(--ps-panel-surface)] hover:bg-[var(--ps-panel-row-hover)] border border-[var(--ps-panel-border)] font-medium text-[10px] flex items-center gap-1 shrink-0"
          >
            <PenTool className="w-3 h-3" /> Pen Tool
          </button>
        </div>

        {savedPaths.length >= 2 && (
          <div className="ps-panel-well p-2 rounded-xs space-y-2">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--ps-panel-muted)]">
              Pathfinder Booleans
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              <select
                aria-label="Boolean Path A"
                value={effectiveA}
                onChange={(e) => setPathAId(e.target.value)}
                className="ps-panel-input px-1.5 py-1 rounded-xs text-[10px]"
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
                className="ps-panel-input px-1.5 py-1 rounded-xs text-[10px]"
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
                  className="py-1 px-1.5 rounded-xs bg-[var(--ps-panel-surface)] border border-[var(--ps-panel-border)] hover:bg-[#1473e6] hover:text-white text-[10px] font-semibold capitalize disabled:opacity-40"
                >
                  {op}
                </button>
              ))}
            </div>
          </div>
        )}

        {!savedPaths.length ? (
          <div className="py-10 px-4 text-center space-y-2 text-[var(--ps-panel-muted)]">
            <PenTool className="w-5 h-5 mx-auto opacity-50" />
            <div className="text-[10px]">
              No saved paths yet. Select the Pen Tool (P) to create a Work Path.
            </div>
          </div>
        ) : (
          <div className="space-y-1.5">
            {savedPaths.map((p) => {
              const isEditing = editingPathId === p.id;
              const isSel = activePath?.id === p.id;
              return (
                <div
                  key={p.id}
                  onClick={() => setSelectedPathId(p.id)}
                  className={`p-2 rounded-xs border space-y-2 cursor-pointer transition-colors ${
                    isEditing
                      ? 'border-[#1473e6] bg-[#1473e6]/20'
                      : isSel
                        ? 'border-[#8a8a8a] bg-[var(--ps-panel-row-active)]'
                        : 'border-[var(--ps-panel-border)] bg-[var(--ps-panel-surface)] hover:bg-[var(--ps-panel-row-hover)]'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div className="font-medium flex items-center gap-1.5 truncate">
                      <PenTool className="w-3.5 h-3.5 shrink-0 text-sky-400" />
                      <span className="truncate">{p.name}</span>
                      {isEditing && (
                        <span className="px-1 py-0.5 rounded-xs bg-[#1473e6] text-white text-[9px] font-semibold">
                          Editing
                        </span>
                      )}
                    </div>
                    <span className="text-[10px] font-mono-nums text-[var(--ps-panel-muted)]">
                      {p.points.length} pts {p.closed ? '· Closed' : ''}
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-1">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        if (isEditing) {
                          setEditingPathId(null);
                        } else {
                          setEditingPathId(p.id);
                          setActiveTool('pen');
                        }
                      }}
                      className={`py-1 px-1 rounded-xs text-[10px] font-medium flex items-center justify-center gap-0.5 ${
                        isEditing
                          ? 'bg-[#1473e6] text-white'
                          : 'bg-black/20 hover:bg-[#1473e6] hover:text-white'
                      }`}
                    >
                      <PenTool className="w-3 h-3" /> {isEditing ? 'Done' : 'Edit Nodes'}
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        strokeSavedPath(p.id);
                      }}
                      className="py-1 px-1 rounded-xs bg-black/20 hover:bg-[#1473e6] hover:text-white text-[10px] font-medium flex items-center justify-center gap-0.5"
                    >
                      <Wand2 className="w-3 h-3" /> Stroke
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        fillSavedPath(p.id);
                      }}
                      className="py-1 px-1 rounded-xs bg-black/20 hover:bg-[#1473e6] hover:text-white text-[10px] font-medium flex items-center justify-center gap-0.5"
                    >
                      <Square className="w-3 h-3" /> Fill
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        selectionFromSavedPath(p.id);
                      }}
                      className="py-1 px-1 rounded-xs bg-black/20 hover:bg-[#1473e6] hover:text-white text-[10px] font-medium flex items-center justify-center gap-0.5"
                    >
                      <FolderOpen className="w-3 h-3" /> Select
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        convertPathToVectorMask(p.id);
                      }}
                      className="py-1 px-1 rounded-xs bg-black/20 hover:bg-[#1473e6] hover:text-white text-[10px] font-medium flex items-center justify-center gap-0.5"
                    >
                      <Square className="w-3 h-3" /> To Mask
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        if (isEditing) setEditingPathId(null);
                        deleteSavedPath(p.id);
                      }}
                      className="py-1 px-1 rounded-xs bg-black/20 hover:bg-rose-500 hover:text-white text-[10px] font-medium flex items-center justify-center gap-0.5"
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

      {/* Authentic Photoshop CC Paths Footer Bar (7 icons) */}
      <div className="border-t border-[var(--ps-panel-border)] bg-[var(--ps-panel-surface)] px-2 py-1.5 flex items-center justify-around shrink-0">
        <button
          type="button"
          disabled={!activePath}
          onClick={() => activePath && fillSavedPath(activePath.id)}
          title="Fill path with foreground color"
          aria-label="Fill path with foreground color"
          className="p-1 rounded-xs text-[var(--ps-panel-text)] hover:bg-black/15 dark:hover:bg-white/10 disabled:opacity-35"
        >
          <Circle className="w-3.5 h-3.5 fill-current" />
        </button>
        <button
          type="button"
          disabled={!activePath}
          onClick={() => activePath && strokeSavedPath(activePath.id)}
          title="Stroke path with brush"
          aria-label="Stroke path with brush"
          className="p-1 rounded-xs text-[var(--ps-panel-text)] hover:bg-black/15 dark:hover:bg-white/10 disabled:opacity-35"
        >
          <Circle className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          disabled={!activePath}
          onClick={() => activePath && selectionFromSavedPath(activePath.id)}
          title="Load path as a selection"
          aria-label="Load path as a selection"
          className="p-1 rounded-xs text-[var(--ps-panel-text)] hover:bg-black/15 dark:hover:bg-white/10 disabled:opacity-35"
        >
          <CircleDashed className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => showToast('Select the Pen Tool (P) to draw a work path')}
          title="Make work path from selection"
          aria-label="Make work path from selection"
          className="p-1 rounded-xs text-[var(--ps-panel-text)] hover:bg-black/15 dark:hover:bg-white/10"
        >
          <CheckSquare className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          disabled={!activePath}
          onClick={() => activePath && convertPathToVectorMask(activePath.id)}
          title="Add a vector mask"
          aria-label="Add a vector mask"
          className="p-1 rounded-xs text-[var(--ps-panel-text)] hover:bg-black/15 dark:hover:bg-white/10 disabled:opacity-35"
        >
          <svg viewBox="0 0 18 14" className="w-4 h-3.5 fill-current">
            <path d="M1 0h16a1 1 0 011 1v12a1 1 0 01-1 1H1a1 1 0 01-1-1V1a1 1 0 011-1zm8 3a4 4 0 100 8 4 4 0 000-8z" />
          </svg>
        </button>
        <button
          type="button"
          onClick={() => {
            setEditingPathId(null);
            setActiveTool('pen');
          }}
          title="Create new path"
          aria-label="Create new path"
          className="p-1 rounded-xs text-[var(--ps-panel-text)] hover:bg-black/15 dark:hover:bg-white/10"
        >
          <FilePlus2 className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          disabled={!activePath}
          onClick={() => activePath && deleteSavedPath(activePath.id)}
          title="Delete current path"
          aria-label="Delete current path"
          className="p-1 rounded-xs text-[var(--ps-panel-text)] hover:text-rose-400 hover:bg-black/15 dark:hover:bg-white/10 disabled:opacity-35"
        >
          <Trash2 className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
});

export const ActionsPanel: React.FC = React.memo(() => {
  const {
    activeDoc,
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
    runCustomFilterScript,
    language,
  } = useEditor();
  const [macroName, setMacroName] = useState('');
  const [scriptCode, setScriptCode] = useState<string>(FILTER_SCRIPT_PRESETS[0].code);
  const scriptValidation = validateFilterScript(scriptCode);

  return (
    <div className="ps-panel flex flex-col h-full text-[11px] select-none">
      <div className="flex-1 overflow-y-auto p-2.5 space-y-2.5">
        <div className="ps-panel-well p-2 rounded-xs space-y-2">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-[10px] uppercase tracking-wider text-[var(--ps-panel-muted)]">
              {translate(language, 'panel.actions')}
            </span>
            {isRecordingAction && (
              <span className="text-[10px] font-semibold text-rose-400 flex items-center gap-1 animate-pulse">
                <Radio className="w-3 h-3" /> REC ({recordedSteps.length})
              </span>
            )}
          </div>

          {!isRecordingAction ? (
            <button
              type="button"
              onClick={startRecordingAction}
              className="w-full py-1.5 px-2.5 rounded-xs bg-rose-500/20 hover:bg-rose-500 hover:text-white border border-rose-500/40 text-rose-400 font-semibold flex items-center justify-center gap-1.5 transition-colors"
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
                className="ps-panel-input w-full px-2 py-1 rounded-xs text-[10px]"
              />
              <button
                type="button"
                onClick={() => {
                  stopRecordingAction(macroName);
                  setMacroName('');
                }}
                className="w-full py-1.5 px-2.5 rounded-xs bg-[#1473e6] hover:bg-[#0d66d0] text-white font-semibold flex items-center justify-center gap-1.5"
              >
                <Square className="w-3 h-3" /> Stop &amp; Save Action ({recordedSteps.length} steps)
              </button>
            </div>
          )}
        </div>

        {/* Saved Action Macros (matching Photoshop CC list with checkmarks & play) */}
        <div className="space-y-1">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--ps-panel-muted)]">
            Saved Action Macros
          </div>
          {actionMacros.map((macro) => (
            <div
              key={macro.id}
              className="p-2 rounded-xs border border-[var(--ps-panel-border)] bg-[var(--ps-panel-surface)] space-y-1"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0 flex items-center gap-1.5">
                  <span className="text-[10px] text-[var(--ps-panel-muted)]">✓</span>
                  <div className="min-w-0">
                    <div className="font-semibold truncate">{macro.name}</div>
                    <div className="text-[9px] text-[var(--ps-panel-muted)]">
                      {macro.steps.length} step{macro.steps.length === 1 ? '' : 's'}
                      {macro.isBuiltin ? ' · Studio Macro' : ' · Custom'}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => playActionMacro(macro.id)}
                    className="px-2 py-0.5 rounded-xs bg-[#1473e6] hover:bg-[#0d66d0] text-white font-semibold text-[10px] flex items-center gap-1"
                  >
                    <Play className="w-2.5 h-2.5" /> Play
                  </button>
                  {!macro.isBuiltin && (
                    <button
                      type="button"
                      onClick={() => deleteActionMacro(macro.id)}
                      className="p-1 text-[var(--ps-panel-muted)] hover:text-rose-400"
                      title="Delete custom action"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  )}
                </div>
              </div>
              <div className="text-[10px] text-[var(--ps-panel-muted)] space-y-0.5 pl-3 border-l border-[var(--ps-panel-border)]">
                {macro.steps.map((s, idx) => (
                  <div key={idx} className="truncate">
                    {idx + 1}. {s.label}
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>

        {/* Adobe Brush (.ABR) & Pattern (.PAT) Pack Importers */}
        <div className="ps-panel-well p-2 rounded-xs space-y-2">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--ps-panel-muted)]">
            Adobe Asset Packs (.ABR / .PAT)
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            <label className="py-1 px-2 rounded-xs bg-[var(--ps-panel-surface)] border border-[var(--ps-panel-border)] hover:border-[#1473e6] text-center text-[10px] font-medium cursor-pointer whitespace-nowrap">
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
            <label className="py-1 px-2 rounded-xs bg-[var(--ps-panel-surface)] border border-[var(--ps-panel-border)] hover:border-[#1473e6] text-center text-[10px] font-medium cursor-pointer whitespace-nowrap">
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
                  className="aspect-square rounded-xs border border-[var(--ps-panel-border)] overflow-hidden bg-black/20"
                >
                  <img src={pat.previewDataUrl} alt={pat.name} className="w-full h-full object-cover" />
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Zero-eval Sandboxed Pixel Filter Script Console */}
        <div className="ps-panel-well p-2 rounded-xs space-y-2">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-[10px] uppercase tracking-wider text-[var(--ps-panel-muted)] flex items-center gap-1.5">
              <Terminal className="w-3.5 h-3.5 text-sky-400" /> Filter Script Sandbox
            </span>
            <span
              className={`text-[10px] font-mono-nums font-semibold ${
                scriptValidation.valid ? 'text-emerald-400' : 'text-rose-400'
              }`}
            >
              {scriptValidation.valid ? `${scriptValidation.statementCount} ops ready` : 'Syntax Error'}
            </span>
          </div>
          <div className="grid grid-cols-2 gap-1">
            {FILTER_SCRIPT_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => setScriptCode(preset.code)}
                className="py-1 px-1.5 rounded-xs bg-[var(--ps-panel-surface)] border border-[var(--ps-panel-border)] hover:border-[#1473e6] text-[10px] font-medium truncate text-left"
              >
                {preset.name}
              </button>
            ))}
          </div>
          <textarea
            aria-label="Filter Script Code"
            rows={5}
            value={scriptCode}
            onChange={(e) => setScriptCode(e.target.value)}
            spellCheck={false}
            className="w-full p-2 rounded-xs bg-[#222222] text-zinc-100 border border-[var(--ps-panel-border)] font-mono-nums text-[10px] leading-relaxed focus:outline-none focus:border-[#1473e6]"
          />
          {!scriptValidation.valid && scriptValidation.error && (
            <div className="text-[10px] text-rose-400 font-mono-nums">{scriptValidation.error}</div>
          )}
          <button
            type="button"
            disabled={!activeDoc || !scriptValidation.valid}
            onClick={() => void runCustomFilterScript(scriptCode, 'Sandboxed Filter Script')}
            className="w-full py-1.5 px-2.5 rounded-xs bg-[#1473e6] hover:bg-[#0d66d0] text-white font-semibold text-[10px] flex items-center justify-center gap-1.5 disabled:opacity-40"
          >
            <Play className="w-3 h-3" /> Run Pixel Script
          </button>
        </div>
      </div>
    </div>
  );
});
