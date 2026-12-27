import React, { useEffect, useRef, useState } from 'react';
import {
  Columns2,
  ExternalLink,
  EyeOff,
  Lock,
  MoreHorizontal,
  MoreVertical,
  PanelBottom,
  PanelLeft,
  PanelRight,
  PanelTop,
  RotateCcw,
  Rows2,
  SlidersHorizontal,
  Unlock,
  X,
} from 'lucide-react';
import {
  TOOLBAR_META,
  TOOLBAR_ORDER,
  ToolbarConfig,
  ToolbarConfigMap,
  ToolbarDock,
  ToolbarIconSize,
  ToolbarId,
  ToolbarOrientation,
  clampFloatingToolbarPosition,
  detectToolbarDockDrop,
} from '../../services/toolbarConfig';

export interface ToolbarHandleProps {
  config: ToolbarConfig;
  onUpdate: (id: ToolbarId, patch: Partial<ToolbarConfig>) => void;
  onReset: (id: ToolbarId) => void;
  onOpenManager: () => void;
  onDragDockPreview?: (zone: ToolbarDock | null) => void;
  compact?: boolean;
  extraControls?: React.ReactNode;
}

export const ToolbarHandle: React.FC<ToolbarHandleProps> = ({
  config,
  onUpdate,
  onReset,
  onOpenManager,
  onDragDockPreview,
  compact = false,
  extraControls,
}) => {
  const meta = TOOLBAR_META[config.id];
  const [menuOpen, setMenuOpen] = useState(false);
  const [menuPos, setMenuPos] = useState<{ x: number; y: number }>({ x: 80, y: 80 });
  const menuRef = useRef<HTMLDivElement | null>(null);
  const handleRef = useRef<HTMLDivElement | null>(null);
  const isHorizontal = config.orientation === 'horizontal';

  useEffect(() => {
    if (!menuOpen) return;
    const onDown = (e: MouseEvent) => {
      if (menuRef.current?.contains(e.target as Node)) return;
      if (handleRef.current?.contains(e.target as Node)) return;
      setMenuOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    window.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [menuOpen]);

  const openMenuAt = (x: number, y: number) => {
    const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
    const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
    setMenuPos({
      x: Math.max(8, Math.min(x, vw - 224)),
      y: Math.max(8, Math.min(y, vh - 332)),
    });
    setMenuOpen(true);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    if ((e.target as HTMLElement).closest('button')) return;
    if (config.locked) return;

    e.preventDefault();
    e.stopPropagation();

    const startX = e.clientX;
    const startY = e.clientY;
    const wasFloating = config.dock === 'floating';
    const originX = wasFloating ? config.floatingX : e.currentTarget.getBoundingClientRect().left;
    const originY = wasFloating ? config.floatingY : e.currentTarget.getBoundingClientRect().top;
    let detached = wasFloating;

    const handleMove = (ev: PointerEvent) => {
      const dx = ev.clientX - startX;
      const dy = ev.clientY - startY;
      if (!detached && Math.hypot(dx, dy) < 12) return;
      detached = true;

      const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
      const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
      const clamped = clampFloatingToolbarPosition(
        wasFloating ? originX + dx : ev.clientX - 24,
        wasFloating ? originY + dy : ev.clientY - 14,
        vw,
        vh
      );
      onUpdate(config.id, {
        dock: 'floating',
        floatingX: clamped.x,
        floatingY: clamped.y,
      });

      const dropZone = detectToolbarDockDrop(ev.clientX, ev.clientY, vw, vh, config.id);
      onDragDockPreview?.(dropZone);
    };

    const handleUp = (ev: PointerEvent) => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
      onDragDockPreview?.(null);

      if (!detached) return;
      const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
      const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
      const dropZone = detectToolbarDockDrop(ev.clientX, ev.clientY, vw, vh, config.id);
      if (dropZone) {
        const nextOrientation: ToolbarOrientation =
          dropZone === 'top' || dropZone === 'bottom' ? 'horizontal' : 'vertical';
        onUpdate(config.id, { dock: dropZone, orientation: nextOrientation });
      }
    };

    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
  };

  const dockButtons: Array<{ id: ToolbarDock; label: string; icon: React.ReactNode }> = [
    { id: 'left', label: 'Left', icon: <PanelLeft className="w-3 h-3" /> },
    { id: 'right', label: 'Right', icon: <PanelRight className="w-3 h-3" /> },
    ...(meta.supportsTop
      ? [{ id: 'top' as ToolbarDock, label: 'Top', icon: <PanelTop className="w-3 h-3" /> }]
      : []),
    ...(meta.supportsBottom
      ? [{ id: 'bottom' as ToolbarDock, label: 'Bottom', icon: <PanelBottom className="w-3 h-3" /> }]
      : []),
    { id: 'floating', label: 'Float', icon: <ExternalLink className="w-3 h-3" /> },
  ];

  const handleDockSelect = (dock: ToolbarDock) => {
    const nextOrientation: ToolbarOrientation =
      dock === 'top' || dock === 'bottom'
        ? 'horizontal'
        : dock === 'left' || dock === 'right'
          ? 'vertical'
          : config.orientation;
    onUpdate(config.id, { dock, orientation: nextOrientation });
  };

  return (
    <>
      <div
        ref={handleRef}
        onPointerDown={handlePointerDown}
        onContextMenu={(e) => {
          e.preventDefault();
          e.stopPropagation();
          openMenuAt(e.clientX, e.clientY);
        }}
        title={
          config.locked
            ? `${meta.label} (${meta.shortcut}) · Locked — right-click or click options to unlock`
            : `${meta.label} (${meta.shortcut}) · Drag to float/dock · Right-click for options`
        }
        className={`flex items-center justify-center gap-0.5 shrink-0 select-none ${
          isHorizontal
            ? `border-r border-[var(--ps-panel-border)] px-1 ${compact ? 'h-6' : 'h-full min-h-[24px]'} flex-col`
            : 'w-full border-b border-[var(--ps-panel-border)] py-0.5 px-0.5'
        } ${
          config.locked
            ? 'cursor-default opacity-80 bg-zinc-200/30 dark:bg-black/20'
            : 'cursor-move hover:bg-zinc-200/60 dark:hover:bg-white/5'
        }`}
      >
        <span
          className="text-[var(--ps-panel-muted)] flex items-center justify-center"
          aria-hidden="true"
        >
          {config.locked ? (
            <Lock className="w-2.5 h-2.5 text-amber-500" />
          ) : (
            <span
              data-grip-line="true"
              className={`block rounded-full bg-current ${
                isHorizontal ? 'w-[2px] h-4' : 'w-4 h-[2px]'
              }`}
            />
          )}
        </span>

        {extraControls}

        <button
          type="button"
          aria-label={`${meta.label} Options`}
          aria-expanded={menuOpen}
          title={`${meta.label} Settings (Show/Hide, Dock, Orientation, Lock, Icon Size)`}
          onClick={(e) => {
            e.stopPropagation();
            if (menuOpen) {
              setMenuOpen(false);
            } else {
              const rect = e.currentTarget.getBoundingClientRect();
              openMenuAt(rect.right + 4, rect.top);
            }
          }}
          className="p-0.5 rounded-xs text-[var(--ps-panel-muted)] hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-200 dark:hover:bg-[#38383f] transition-colors"
        >
          {isHorizontal ? (
            <MoreVertical className="w-2.5 h-2.5" />
          ) : (
            <MoreHorizontal className="w-2.5 h-2.5" />
          )}
        </button>
      </div>

      {menuOpen && (
        <div
          ref={menuRef}
          role="menu"
          aria-label={`${meta.label} Settings Menu`}
          style={{ left: `${menuPos.x}px`, top: `${menuPos.y}px` }}
          onClick={(e) => e.stopPropagation()}
          className="ps-menu fixed z-[120] w-52 rounded-md border border-[var(--ps-panel-border-strong)] shadow-2xl p-2 space-y-2 text-[11px] select-none"
        >
          <div className="flex items-center justify-between border-b border-[var(--ps-panel-border)] pb-1.5">
            <span className="font-semibold text-[var(--ps-panel-text)] truncate">
              {meta.label}
            </span>
            <span className="text-[9px] font-mono-nums text-[var(--ps-panel-muted)] shrink-0">
              {meta.shortcut}
            </span>
          </div>

          <div className="space-y-1">
            <div className="text-[9px] uppercase tracking-wider text-[var(--ps-panel-muted)] font-semibold">
              Dock Position
            </div>
            <div className="flex flex-wrap gap-1">
              {dockButtons.map((b) => (
                <button
                  key={b.id}
                  type="button"
                  role="menuitem"
                  onClick={() => handleDockSelect(b.id)}
                  className={`px-1.5 py-1 rounded-xs border text-[10px] flex items-center gap-1 transition-colors ${
                    config.dock === b.id
                      ? 'bg-[#1473e6] border-[#1473e6] text-white font-semibold'
                      : 'border-[var(--ps-panel-border)] text-[var(--ps-panel-text)] hover:bg-white/10'
                  }`}
                >
                  {b.icon}
                  <span>{b.label}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1">
            <div className="text-[9px] uppercase tracking-wider text-[var(--ps-panel-muted)] font-semibold">
              Orientation
            </div>
            <div className="grid grid-cols-2 gap-1">
              {(['vertical', 'horizontal'] as ToolbarOrientation[]).map((orient) => (
                <button
                  key={orient}
                  type="button"
                  role="menuitem"
                  onClick={() => onUpdate(config.id, { orientation: orient })}
                  className={`px-2 py-1 rounded-xs border text-[10px] flex items-center justify-center gap-1 capitalize transition-colors ${
                    config.orientation === orient
                      ? 'bg-[#1473e6] border-[#1473e6] text-white font-semibold'
                      : 'border-[var(--ps-panel-border)] text-[var(--ps-panel-text)] hover:bg-white/10'
                  }`}
                >
                  {orient === 'vertical' ? (
                    <Columns2 className="w-3 h-3" />
                  ) : (
                    <Rows2 className="w-3 h-3" />
                  )}
                  <span>{orient}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1">
            <div className="text-[9px] uppercase tracking-wider text-[var(--ps-panel-muted)] font-semibold">
              Icon Size
            </div>
            <div className="grid grid-cols-3 gap-1">
              {(
                [
                  { id: 'sm', label: 'Small' },
                  { id: 'md', label: 'Medium' },
                  { id: 'lg', label: 'Large' },
                ] as Array<{ id: ToolbarIconSize; label: string }>
              ).map((sz) => (
                <button
                  key={sz.id}
                  type="button"
                  role="menuitem"
                  onClick={() => onUpdate(config.id, { iconSize: sz.id })}
                  className={`px-1.5 py-1 rounded-xs border text-[10px] font-medium transition-colors ${
                    config.iconSize === sz.id
                      ? 'bg-[#1473e6] border-[#1473e6] text-white font-semibold'
                      : 'border-[var(--ps-panel-border)] text-[var(--ps-panel-text)] hover:bg-white/10'
                  }`}
                >
                  {sz.label}
                </button>
              ))}
            </div>
          </div>

          <div className="border-t border-[var(--ps-panel-border)] pt-1.5 space-y-0.5">
            <button
              type="button"
              role="menuitem"
              onClick={() => onUpdate(config.id, { locked: !config.locked })}
              className="w-full px-2 py-1 rounded-xs hover:bg-white/10 flex items-center justify-between text-[var(--ps-panel-text)]"
            >
              <span className="flex items-center gap-1.5">
                {config.locked ? (
                  <Unlock className="w-3 h-3 text-amber-400" />
                ) : (
                  <Lock className="w-3 h-3 text-[var(--ps-panel-muted)]" />
                )}
                <span>{config.locked ? 'Unlock Toolbar' : 'Lock Toolbar'}</span>
              </span>
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                onUpdate(config.id, { visible: false });
                setMenuOpen(false);
              }}
              className="w-full px-2 py-1 rounded-xs hover:bg-white/10 flex items-center justify-between text-[var(--ps-panel-text)]"
            >
              <span className="flex items-center gap-1.5">
                <EyeOff className="w-3 h-3 text-[var(--ps-panel-muted)]" />
                <span>Hide Toolbar</span>
              </span>
              <span className="text-[9px] font-mono-nums text-[var(--ps-panel-muted)]">
                {meta.shortcut}
              </span>
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                onReset(config.id);
                setMenuOpen(false);
              }}
              className="w-full px-2 py-1 rounded-xs hover:bg-white/10 flex items-center gap-1.5 text-[var(--ps-panel-text)]"
            >
              <RotateCcw className="w-3 h-3 text-[var(--ps-panel-muted)]" />
              <span>Reset Toolbar</span>
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setMenuOpen(false);
                onOpenManager();
              }}
              className="w-full px-2 py-1 rounded-xs hover:bg-white/10 flex items-center gap-1.5 text-sky-400 font-medium"
            >
              <SlidersHorizontal className="w-3 h-3" />
              <span>Manage All Toolbars...</span>
            </button>
          </div>
        </div>
      )}
    </>
  );
};

interface ToolbarManagerModalProps {
  open: boolean;
  onClose: () => void;
  toolbars: ToolbarConfigMap;
  onUpdate: (id: ToolbarId, patch: Partial<ToolbarConfig>) => void;
  onToggleAllLock: () => void;
  onResetAll: () => void;
}

export const ToolbarManagerModal: React.FC<ToolbarManagerModalProps> = ({
  open,
  onClose,
  toolbars,
  onUpdate,
  onToggleAllLock,
  onResetAll,
}) => {
  if (!open) return null;

  const allLocked = TOOLBAR_ORDER.every((id) => toolbars[id].locked);

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-[130] bg-black/65 backdrop-blur-xs flex items-center justify-center p-4"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Toolbar Manager"
        onClick={(e) => e.stopPropagation()}
        className="ps-panel w-full max-w-2xl rounded-lg border border-[var(--ps-panel-border-strong)] shadow-2xl overflow-hidden text-xs"
      >
        <div className="ps-panel-tabbar px-4 py-3 border-b flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <SlidersHorizontal className="w-4 h-4 text-sky-400" />
            <div>
              <h2 className="text-sm font-semibold text-[var(--ps-panel-text)]">
                Toolbar Manager
              </h2>
              <p className="text-[10px] text-[var(--ps-panel-muted)]">
                Show/hide, dock left/right/floating, orientation, lock &amp; icon size for every toolbar
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Toolbar Manager"
            className="p-1 rounded-xs text-[var(--ps-panel-muted)] hover:text-white hover:bg-white/10"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-2.5 max-h-[68vh] overflow-y-auto">
          {TOOLBAR_ORDER.map((id) => {
            const cfg = toolbars[id];
            const meta = TOOLBAR_META[id];
            const docks: ToolbarDock[] = [
              'left',
              'right',
              ...(meta.supportsTop ? (['top'] as ToolbarDock[]) : []),
              ...(meta.supportsBottom ? (['bottom'] as ToolbarDock[]) : []),
              'floating',
            ];
            return (
              <div
                key={id}
                className="rounded-md border border-[var(--ps-panel-border)] bg-black/15 p-3 space-y-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <label className="flex items-center gap-2 cursor-pointer font-semibold text-[var(--ps-panel-text)]">
                      <input
                        type="checkbox"
                        checked={cfg.visible}
                        onChange={(e) => onUpdate(id, { visible: e.target.checked })}
                        className="accent-sky-500"
                      />
                      <span>{meta.label}</span>
                    </label>
                    <span className="text-[10px] font-mono-nums px-1.5 py-0.5 rounded-xs bg-white/5 text-[var(--ps-panel-muted)] border border-[var(--ps-panel-border)]">
                      {meta.shortcut}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => onUpdate(id, { locked: !cfg.locked })}
                    aria-pressed={cfg.locked}
                    title={cfg.locked ? `Unlock ${meta.label}` : `Lock ${meta.label}`}
                    className={`px-2 py-1 rounded-xs border text-[10px] font-medium flex items-center gap-1 transition-colors ${
                      cfg.locked
                        ? 'bg-amber-500/20 border-amber-500/60 text-amber-400'
                        : 'border-[var(--ps-panel-border)] text-[var(--ps-panel-muted)] hover:text-white'
                    }`}
                  >
                    {cfg.locked ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
                    <span>{cfg.locked ? 'Locked' : 'Unlocked'}</span>
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-3 text-[10px]">
                  <div className="flex items-center gap-1">
                    <span className="text-[var(--ps-panel-muted)] mr-0.5">Dock:</span>
                    {docks.map((d) => (
                      <button
                        key={d}
                        type="button"
                        onClick={() =>
                          onUpdate(id, {
                            dock: d,
                            orientation:
                              d === 'top' || d === 'bottom'
                                ? 'horizontal'
                                : d === 'left' || d === 'right'
                                  ? 'vertical'
                                  : cfg.orientation,
                          })
                        }
                        className={`px-1.5 py-0.5 rounded-xs border capitalize ${
                          cfg.dock === d
                            ? 'bg-[#1473e6] border-[#1473e6] text-white font-semibold'
                            : 'border-[var(--ps-panel-border)] text-[var(--ps-panel-text)] hover:bg-white/10'
                        }`}
                      >
                        {d === 'floating' ? 'Float' : d}
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center gap-1">
                    <span className="text-[var(--ps-panel-muted)] mr-0.5">Layout:</span>
                    {(['vertical', 'horizontal'] as ToolbarOrientation[]).map((orient) => (
                      <button
                        key={orient}
                        type="button"
                        onClick={() => onUpdate(id, { orientation: orient })}
                        className={`px-1.5 py-0.5 rounded-xs border capitalize ${
                          cfg.orientation === orient
                            ? 'bg-[#1473e6] border-[#1473e6] text-white font-semibold'
                            : 'border-[var(--ps-panel-border)] text-[var(--ps-panel-text)] hover:bg-white/10'
                        }`}
                      >
                        {orient}
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center gap-1">
                    <span className="text-[var(--ps-panel-muted)] mr-0.5">Icons:</span>
                    {(['sm', 'md', 'lg'] as ToolbarIconSize[]).map((sz) => (
                      <button
                        key={sz}
                        type="button"
                        onClick={() => onUpdate(id, { iconSize: sz })}
                        className={`px-1.5 py-0.5 rounded-xs border uppercase ${
                          cfg.iconSize === sz
                            ? 'bg-[#1473e6] border-[#1473e6] text-white font-semibold'
                            : 'border-[var(--ps-panel-border)] text-[var(--ps-panel-text)] hover:bg-white/10'
                        }`}
                      >
                        {sz}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        <div className="ps-panel-tabbar px-4 py-2.5 border-t flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onToggleAllLock}
              title="Lock or Unlock All Toolbars (Alt+Shift+L)"
              className="px-2.5 py-1 rounded-xs border border-[var(--ps-panel-border)] hover:bg-white/10 text-[11px] flex items-center gap-1.5 text-[var(--ps-panel-text)]"
            >
              {allLocked ? <Unlock className="w-3.5 h-3.5 text-amber-400" /> : <Lock className="w-3.5 h-3.5" />}
              <span>{allLocked ? 'Unlock All' : 'Lock All'}</span>
            </button>
            <button
              type="button"
              onClick={onResetAll}
              title="Reset All Toolbars to Default Layout (Alt+Shift+0)"
              className="px-2.5 py-1 rounded-xs border border-[var(--ps-panel-border)] hover:bg-white/10 text-[11px] flex items-center gap-1.5 text-[var(--ps-panel-text)]"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset All</span>
            </button>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-1 rounded-xs bg-[#1473e6] hover:bg-[#0d66d0] text-white text-[11px] font-semibold"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
