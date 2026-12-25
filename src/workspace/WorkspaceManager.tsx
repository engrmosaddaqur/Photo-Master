import React, { useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Columns2,
  ExternalLink,
  Eye,
  EyeOff,
  Lock,
  PanelBottom,
  PanelLeft,
  PanelRight,
  PanelTop,
  Pin,
  PinOff,
  RotateCcw,
  Rows2,
  SlidersHorizontal,
  Unlock,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { RightPanelTab } from '../types/editor';
import {
  WPanelGroupSlot,
  WPanelState,
  WPanelZone,
  WToolbarDock,
  WToolbarDockedZone,
  WToolbarIconSize,
  WToolbarId,
  WToolbarState,
  W_PANEL_CATALOG,
  W_TOOLBAR_META,
  W_TOOLBAR_ORDER,
  W_WORKSPACE_PRESETS,
  WWorkspacePresetId,
  WorkspaceEngineState,
  getToolbarTrackNeighbors,
  isHorizontalDock,
} from './workspaceEngine';

interface WorkspaceManagerProps {
  open: boolean;
  onClose: () => void;
  state: WorkspaceEngineState;
  activePreset: WWorkspacePresetId;
  onApplyPreset: (preset: WWorkspacePresetId) => void;
  onSaveCustomPreset: () => void;
  onUpdateToolbar: (id: WToolbarId, patch: Partial<WToolbarState>) => void;
  onMoveToolbarToTrack: (id: WToolbarId, dock: WToolbarDockedZone, track: number, createNewTrack?: boolean) => void;
  onMoveToolbarWithinTrack: (id: WToolbarId, delta: -1 | 1) => void;
  onLockAllToolbars: (locked: boolean) => void;
  onFloatAllToolbars: () => void;
  onUpdatePanel: (id: RightPanelTab, patch: Partial<WPanelState>) => void;
  onTogglePanelOpen: (id: RightPanelTab) => void;
  onMovePanel: (id: RightPanelTab, zone: WPanelZone, slot?: WPanelGroupSlot) => void;
  onFloatAllPanels: () => void;
  onResetDefaultLayout: () => void;
}

export const WorkspaceManager: React.FC<WorkspaceManagerProps> = ({
  open,
  onClose,
  state,
  activePreset,
  onApplyPreset,
  onSaveCustomPreset,
  onUpdateToolbar,
  onMoveToolbarToTrack,
  onMoveToolbarWithinTrack,
  onLockAllToolbars,
  onFloatAllToolbars,
  onUpdatePanel,
  onTogglePanelOpen,
  onMovePanel,
  onFloatAllPanels,
  onResetDefaultLayout,
}) => {
  const [tab, setTab] = useState<'toolbars' | 'panels'>('toolbars');

  const allToolbarsLocked = W_TOOLBAR_ORDER.every((id) => state.toolbars[id].locked);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="ws-mgr-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          className="fixed inset-0 z-[150] bg-black/45 backdrop-blur-[2px] flex items-center justify-center p-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
        >
          <motion.div
            key="ws-mgr-dialog"
            role="dialog"
            aria-modal="true"
            aria-label="Workspace Manager"
            initial={{ opacity: 0, scale: 0.95, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            transition={{ type: 'spring', stiffness: 430, damping: 34, mass: 0.72 }}
            className="w-full max-w-2xl max-h-[82vh] rounded-lg border border-[var(--ws-border-strong)] bg-[var(--ws-surface)] text-[var(--ws-text)] shadow-2xl flex flex-col overflow-hidden"
          >
        {/* Header */}
        <header className="px-5 py-3.5 border-b border-[var(--ws-border)] bg-[var(--ws-header)] flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <SlidersHorizontal className="w-4 h-4 text-sky-400 shrink-0" />
            <div className="min-w-0">
              <h2 className="text-sm font-semibold leading-tight truncate">Workspace Manager</h2>
              <p className="text-[11px] text-[var(--ws-muted)] truncate">
                Configure every toolbar & panel independently · Alt+Shift+0 resets default layout
              </p>
            </div>
          </div>
          <motion.button
            type="button"
            whileTap={{ scale: 0.9 }}
            aria-label="Close Workspace Manager"
            onClick={onClose}
            className="p-1.5 rounded-xs text-[var(--ws-muted)] hover:text-[var(--ws-text)] hover:bg-[var(--ws-hover)]"
          >
            <X className="w-4 h-4" />
          </motion.button>
        </header>

        {/* Tab Strip */}
        <div className="px-5 py-2 border-b border-[var(--ws-border)] flex items-center justify-between gap-3 shrink-0 bg-[var(--ws-surface)]">
          <div className="relative flex items-center gap-1 p-0.5 rounded-md bg-[var(--ws-header)] border border-[var(--ws-border)]">
            <button
              type="button"
              onClick={() => setTab('toolbars')}
              className={`relative px-3 py-1 text-xs font-medium rounded-xs transition-colors whitespace-nowrap ${
                tab === 'toolbars' ? 'text-white' : 'text-[var(--ws-muted)] hover:text-[var(--ws-text)]'
              }`}
            >
              {tab === 'toolbars' && (
                <motion.span
                  layoutId="ws-mgr-tab-pill"
                  transition={{ type: 'spring', stiffness: 480, damping: 36, mass: 0.65 }}
                  className="absolute inset-0 rounded-xs bg-sky-500 -z-0"
                />
              )}
              <span className="relative z-10">Toolbars ({W_TOOLBAR_ORDER.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('panels')}
              className={`relative px-3 py-1 text-xs font-medium rounded-xs transition-colors whitespace-nowrap ${
                tab === 'panels' ? 'text-white' : 'text-[var(--ws-muted)] hover:text-[var(--ws-text)]'
              }`}
            >
              {tab === 'panels' && (
                <motion.span
                  layoutId="ws-mgr-tab-pill"
                  transition={{ type: 'spring', stiffness: 480, damping: 36, mass: 0.65 }}
                  className="absolute inset-0 rounded-xs bg-sky-500 -z-0"
                />
              )}
              <span className="relative z-10">Panels ({W_PANEL_CATALOG.length})</span>
            </button>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {tab === 'toolbars' ? (
              <>
                <button
                  type="button"
                  onClick={onFloatAllToolbars}
                  className="px-2.5 py-1 rounded-xs border border-[var(--ws-border)] text-[11px] font-medium flex items-center gap-1.5 hover:bg-[var(--ws-hover)] whitespace-nowrap"
                >
                  <ExternalLink className="w-3 h-3 text-sky-400" />
                  <span>Float All</span>
                </button>
                <button
                  type="button"
                  onClick={() => onLockAllToolbars(!allToolbarsLocked)}
                  className="px-2.5 py-1 rounded-xs border border-[var(--ws-border)] text-[11px] font-medium flex items-center gap-1.5 hover:bg-[var(--ws-hover)] whitespace-nowrap"
                >
                  {allToolbarsLocked ? <Unlock className="w-3 h-3 text-amber-400" /> : <Lock className="w-3 h-3" />}
                  <span>{allToolbarsLocked ? 'Unlock All' : 'Lock All'}</span>
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={onFloatAllPanels}
                className="px-2.5 py-1 rounded-xs border border-[var(--ws-border)] text-[11px] font-medium flex items-center gap-1.5 hover:bg-[var(--ws-hover)] whitespace-nowrap"
              >
                <ExternalLink className="w-3 h-3 text-sky-400" />
                <span>Float All</span>
              </button>
            )}
            <button
              type="button"
              onClick={onResetDefaultLayout}
              className="px-2.5 py-1 rounded-xs border border-[var(--ws-border)] text-[11px] font-medium flex items-center gap-1.5 hover:bg-[var(--ws-hover)] whitespace-nowrap"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Reset Default Layout</span>
            </button>
          </div>
        </div>

        {/* 7 Workspace Presets Bar */}
        <div className="px-5 py-2 border-b border-[var(--ws-border)] bg-[var(--ws-header)]/50 flex flex-wrap items-center gap-1.5 shrink-0 text-[11px]">
          <span className="text-[var(--ws-muted)] font-medium mr-1">Workspace Preset:</span>
          {W_WORKSPACE_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              title={preset.description}
              onClick={() => onApplyPreset(preset.id)}
              className={`px-2 py-0.5 rounded-xs border transition-colors whitespace-nowrap ${
                activePreset === preset.id
                  ? 'bg-sky-500/20 border-sky-500/60 text-sky-400 font-medium'
                  : 'border-[var(--ws-border)] text-[var(--ws-muted)] hover:text-[var(--ws-text)] hover:bg-[var(--ws-hover)]'
              }`}
            >
              {preset.label}
            </button>
          ))}
          <button
            type="button"
            onClick={onSaveCustomPreset}
            className="ml-auto px-2 py-0.5 rounded-xs border border-sky-500/40 text-sky-400 hover:bg-sky-500/15 font-medium whitespace-nowrap"
          >
            Save as Custom
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-4">
          <AnimatePresence mode="wait" initial={false}>
          {tab === 'toolbars' ? (
            <motion.div
              key="ws-mgr-tab-toolbars"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.14 }}
              className="space-y-2"
            >
              <div className="px-2.5 py-1.5 rounded-xs border border-[var(--ws-border)] bg-[var(--ws-header)]/40 text-[11px] text-[var(--ws-muted)]">
                Tip: Drag any toolbar&apos;s <strong>···</strong> button to dock it before/after another toolbar, create a new row or column, or float freely.
              </div>
              {W_TOOLBAR_ORDER.map((id) => {
                const tb = state.toolbars[id];
                const meta = W_TOOLBAR_META[id];
                const neighbors = getToolbarTrackNeighbors(state.toolbars, id);
                const isHorizDock = isHorizontalDock(tb.dock);
                return (
                <div
                  key={id}
                  className="p-3 rounded-md border border-[var(--ws-border)] bg-[var(--ws-header)]/60 flex flex-col gap-2.5"
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-semibold truncate">{meta.label}</span>
                        <span className="text-[11px] font-mono-nums text-[var(--ws-muted)]">{meta.shortcut}</span>
                      </div>
                      <p className="text-[11px] text-[var(--ws-muted)] truncate">{meta.description}</p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        aria-label={`${tb.visible ? 'Hide' : 'Show'} ${meta.label}`}
                        disabled={tb.locked && tb.visible}
                        onClick={() => onUpdateToolbar(id, { visible: !tb.visible })}
                        className={`px-2 py-1 rounded-xs text-[11px] font-medium flex items-center gap-1 border transition-colors disabled:opacity-35 ${
                          tb.visible
                            ? 'bg-sky-500/20 border-sky-500/50 text-sky-400'
                            : 'border-[var(--ws-border)] text-[var(--ws-muted)] hover:bg-[var(--ws-hover)]'
                        }`}
                      >
                        {tb.visible ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
                        <span>{tb.visible ? 'Shown' : 'Hidden'}</span>
                      </button>
                      <button
                        type="button"
                        aria-label={`${tb.locked ? 'Unlock' : 'Lock'} ${meta.label}`}
                        onClick={() => onUpdateToolbar(id, { locked: !tb.locked })}
                        className={`p-1 rounded-xs border transition-colors ${
                          tb.locked
                            ? 'border-amber-500/50 bg-amber-500/15 text-amber-400'
                            : 'border-[var(--ws-border)] text-[var(--ws-muted)] hover:bg-[var(--ws-hover)]'
                        }`}
                        title={tb.locked ? 'Unlock Toolbar' : 'Lock Toolbar'}
                      >
                        {tb.locked ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 text-[11px]">
                    <div className="flex items-center gap-1">
                      <span className="text-[var(--ws-muted)] mr-1">Dock:</span>
                      {(
                        [
                          { dock: 'left', label: 'Left', icon: PanelLeft },
                          { dock: 'right', label: 'Right', icon: PanelRight },
                          { dock: 'top', label: 'Top', icon: PanelTop },
                          { dock: 'bottom', label: 'Bottom', icon: PanelBottom },
                          { dock: 'floating', label: 'Float', icon: ExternalLink },
                        ] as Array<{ dock: WToolbarDock; label: string; icon: React.FC<{ className?: string }> }>
                      ).map(({ dock, label, icon: Icon }) => (
                        <button
                          key={dock}
                          type="button"
                          disabled={tb.locked}
                          onClick={() => {
                            if (dock === 'floating') {
                              onUpdateToolbar(id, { dock: 'floating' });
                            } else {
                              onMoveToolbarToTrack(id, dock, 0, false);
                            }
                          }}
                          className={`px-2 py-0.5 rounded-xs border flex items-center gap-1 disabled:opacity-35 ${
                            tb.dock === dock
                              ? 'bg-sky-500/20 border-sky-500/50 text-sky-400'
                              : 'border-[var(--ws-border)] hover:bg-[var(--ws-hover)]'
                          }`}
                        >
                          <Icon className="w-3 h-3" />
                          <span>{label}</span>
                        </button>
                      ))}
                    </div>

                    <div className="flex items-center gap-1">
                      <span className="text-[var(--ws-muted)] mr-1">Layout:</span>
                      <button
                        type="button"
                        disabled={tb.locked}
                        onClick={() => onUpdateToolbar(id, { orientation: 'vertical' })}
                        className={`px-2 py-0.5 rounded-xs border flex items-center gap-1 disabled:opacity-35 ${
                          tb.orientation === 'vertical'
                            ? 'bg-sky-500/20 border-sky-500/50 text-sky-400'
                            : 'border-[var(--ws-border)] hover:bg-[var(--ws-hover)]'
                        }`}
                      >
                        <Columns2 className="w-3 h-3" />
                        <span>Vert</span>
                      </button>
                      <button
                        type="button"
                        disabled={tb.locked}
                        onClick={() => onUpdateToolbar(id, { orientation: 'horizontal' })}
                        className={`px-2 py-0.5 rounded-xs border flex items-center gap-1 disabled:opacity-35 ${
                          tb.orientation === 'horizontal'
                            ? 'bg-sky-500/20 border-sky-500/50 text-sky-400'
                            : 'border-[var(--ws-border)] hover:bg-[var(--ws-hover)]'
                        }`}
                      >
                        <Rows2 className="w-3 h-3" />
                        <span>Horiz</span>
                      </button>
                    </div>

                    <div className="flex items-center gap-1">
                      <span className="text-[var(--ws-muted)] mr-1">Icons:</span>
                      {(['sm', 'md', 'lg'] as WToolbarIconSize[]).map((sz) => (
                        <button
                          key={sz}
                          type="button"
                          onClick={() => onUpdateToolbar(id, { iconSize: sz })}
                          className={`px-2 py-0.5 rounded-xs border uppercase ${
                            tb.iconSize === sz
                              ? 'bg-sky-500/20 border-sky-500/50 text-sky-400 font-medium'
                              : 'border-[var(--ws-border)] hover:bg-[var(--ws-hover)]'
                          }`}
                        >
                          {sz}
                        </button>
                      ))}
                    </div>

                    {tb.dock !== 'floating' && (
                      <div className="flex items-center gap-1">
                        <span className="text-[var(--ws-muted)] mr-1">
                          {isHorizDock ? 'Row:' : 'Col:'}
                        </span>
                        {Array.from({ length: Math.max(1, neighbors.trackCount) }, (_, idx) => (
                          <button
                            key={idx}
                            type="button"
                            disabled={tb.locked}
                            onClick={() => onMoveToolbarToTrack(id, tb.dock as WToolbarDockedZone, idx, false)}
                            className={`px-2 py-0.5 rounded-xs border disabled:opacity-35 ${
                              neighbors.trackIndex === idx
                                ? 'bg-sky-500/20 border-sky-500/50 text-sky-400 font-medium'
                                : 'border-[var(--ws-border)] hover:bg-[var(--ws-hover)]'
                            }`}
                          >
                            {idx + 1}
                          </button>
                        ))}
                        <button
                          type="button"
                          disabled={tb.locked}
                          onClick={() =>
                            onMoveToolbarToTrack(
                              id,
                              tb.dock as WToolbarDockedZone,
                              neighbors.trackCount,
                              true
                            )
                          }
                          className="px-2 py-0.5 rounded-xs border border-[var(--ws-border)] hover:bg-[var(--ws-hover)] disabled:opacity-35"
                        >
                          + New
                        </button>
                        {neighbors.count > 1 && (
                          <div className="flex items-center gap-0.5 ml-1">
                            <button
                              type="button"
                              title={isHorizDock ? 'Move Left in row' : 'Move Up in column'}
                              disabled={tb.locked || neighbors.index <= 0}
                              onClick={() => onMoveToolbarWithinTrack(id, -1)}
                              className="p-0.5 rounded-xs border border-[var(--ws-border)] hover:bg-[var(--ws-hover)] disabled:opacity-35"
                            >
                              {isHorizDock ? <ArrowLeft className="w-3 h-3" /> : <ArrowUp className="w-3 h-3" />}
                            </button>
                            <button
                              type="button"
                              title={isHorizDock ? 'Move Right in row' : 'Move Down in column'}
                              disabled={tb.locked || neighbors.index >= neighbors.count - 1}
                              onClick={() => onMoveToolbarWithinTrack(id, 1)}
                              className="p-0.5 rounded-xs border border-[var(--ws-border)] hover:bg-[var(--ws-hover)] disabled:opacity-35"
                            >
                              {isHorizDock ? <ArrowRight className="w-3 h-3" /> : <ArrowDown className="w-3 h-3" />}
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
                );
              })}
            </motion.div>
          ) : (
            <motion.div
              key="ws-mgr-tab-panels"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.14 }}
              className="grid grid-cols-1 sm:grid-cols-2 gap-2"
            >
              {W_PANEL_CATALOG.map((entry) => {
                const p = state.panels[entry.id];
                return (
                  <div
                    key={entry.id}
                    className="p-2.5 rounded-md border border-[var(--ws-border)] bg-[var(--ws-header)]/60 flex flex-col gap-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-semibold truncate">{entry.label}</span>
                          {entry.shortcut && (
                            <span className="text-[10px] font-mono-nums text-[var(--ws-muted)]">{entry.shortcut}</span>
                          )}
                        </div>
                        <p className="text-[11px] text-[var(--ws-muted)] truncate">{entry.description}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onTogglePanelOpen(entry.id)}
                        className={`px-2 py-0.5 rounded-xs text-[11px] font-medium border shrink-0 ${
                          p.open
                            ? 'bg-sky-500/20 border-sky-500/50 text-sky-400'
                            : 'border-[var(--ws-border)] text-[var(--ws-muted)] hover:bg-[var(--ws-hover)]'
                        }`}
                      >
                        {p.open ? 'Open' : 'Hidden'}
                      </button>
                    </div>

                    <div className="flex items-center justify-between gap-1 text-[10px]">
                      <div className="flex flex-wrap items-center gap-1">
                        {(
                          [
                            { zone: 'left', label: 'Left', icon: PanelLeft },
                            { zone: 'right', label: 'Right', icon: PanelRight },
                            { zone: 'top', label: 'Top', icon: PanelTop },
                            { zone: 'bottom', label: 'Bottom', icon: PanelBottom },
                            { zone: 'floating', label: 'Float', icon: ExternalLink },
                          ] as Array<{ zone: WPanelZone; label: string; icon: React.FC<{ className?: string }> }>
                        ).map(({ zone, label, icon: Icon }) => (
                          <button
                            key={zone}
                            type="button"
                            disabled={p.locked}
                            onClick={() => onMovePanel(entry.id, zone, 'primary')}
                            className={`px-1.5 py-0.5 rounded-xs border flex items-center gap-1 disabled:opacity-35 ${
                              p.open && p.zone === zone
                                ? 'bg-sky-500/20 border-sky-500/50 text-sky-400'
                                : 'border-[var(--ws-border)] hover:bg-[var(--ws-hover)]'
                            }`}
                          >
                            <Icon className="w-2.5 h-2.5" />
                            <span>{label}</span>
                          </button>
                        ))}
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          title={p.pinned ? 'Unpin (Auto Hide)' : 'Pin Open'}
                          onClick={() => onUpdatePanel(entry.id, { pinned: !p.pinned, autoHide: p.pinned })}
                          className={`p-1 rounded-xs border ${
                            p.pinned
                              ? 'border-sky-500/40 text-sky-400 bg-sky-500/10'
                              : 'border-[var(--ws-border)] text-[var(--ws-muted)] hover:bg-[var(--ws-hover)]'
                          }`}
                        >
                          {p.pinned ? <Pin className="w-3 h-3" /> : <PinOff className="w-3 h-3" />}
                        </button>
                        <button
                          type="button"
                          title={p.locked ? 'Unlock Position' : 'Lock Position'}
                          onClick={() => onUpdatePanel(entry.id, { locked: !p.locked })}
                          className={`p-1 rounded-xs border ${
                            p.locked
                              ? 'border-amber-500/40 text-amber-400 bg-amber-500/10'
                              : 'border-[var(--ws-border)] text-[var(--ws-muted)] hover:bg-[var(--ws-hover)]'
                          }`}
                        >
                          {p.locked ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </motion.div>
          )}
          </AnimatePresence>
        </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
