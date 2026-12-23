import React, { useEffect, useRef, useState } from 'react';
import {
  AlignCenterHorizontal,
  AlignLeft,
  AlignRight,
  ArrowUpRight,
  Ban,
  Brush,
  Circle,
  Columns2,
  Copy,
  Crop,
  Download,
  Eraser,
  ExternalLink,
  EyeOff,
  FilePlus2,
  FlipHorizontal2,
  FlipVertical2,
  FolderOpen,
  FolderPlus,
  Grid3x3,
  Hand,
  Highlighter,
  Lasso,
  Lock,
  Maximize2,
  MessageSquare,
  Minus,
  MoreHorizontal,
  MousePointer2,
  Move,
  PaintBucket,
  PanelLeft,
  PanelRight,
  PanelTop,
  Pencil,
  PenTool,
  Pipette,
  Redo2,
  RotateCcw,
  RotateCw,
  Rows2,
  Ruler,
  Save,
  Shapes,
  Sparkles,
  Square,
  Stamp,
  Sun,
  Trash2,
  Type,
  Undo2,
  Unlock,
  Wand2,
  ZoomIn,
  ZoomOut,
  Blend,
  Bandage,
  Droplet,
} from 'lucide-react';
import { useEditor } from '../state/EditorContext';
import { ToolId } from '../types/editor';
import { openUniversalOpenDialog } from '../components/UniversalFileDialog';
import {
  W_TOOLBAR_META,
  WToolbarDock,
  WToolbarIconSize,
  WToolbarId,
  WToolbarOrientation,
  WToolbarState,
  clampToolbarFloatPos,
  getWToolbarIconMetrics,
} from './workspaceEngine';

export interface ToolbarActionItem {
  id: string;
  label: string;
  shortcut?: string;
  icon: React.FC<{ className?: string }>;
  active?: boolean;
  disabled?: boolean;
  danger?: boolean;
  onClick: () => void;
}

interface ToolbarFrameProps {
  state: WToolbarState;
  onUpdate: (id: WToolbarId, patch: Partial<WToolbarState>) => void;
  onDragZoneChange?: (zone: WToolbarDock | null) => void;
  onResetToolbar: (id: WToolbarId) => void;
  onSnapToToolbar?: (sourceId: WToolbarId, targetId: WToolbarId) => void;
  trackCount?: number;
  items: ToolbarActionItem[];
  customFooter?: React.ReactNode;
}

function detectDockZone(clientX: number, clientY: number): WToolbarDock | null {
  const vw = typeof window !== 'undefined' ? window.innerWidth : 1440;
  if (clientY < 105 && clientX > 120 && clientX < vw - 120) return 'top';
  if (clientX < 84) return 'left';
  if (clientX > vw - 84) return 'right';
  return null;
}

function findToolbarTargetAt(clientX: number, clientY: number, excludeId: WToolbarId): WToolbarId | null {
  if (typeof document === 'undefined' || typeof document.elementsFromPoint !== 'function') return null;
  const els = document.elementsFromPoint(clientX, clientY);
  for (const el of els) {
    const host = (el as HTMLElement).closest?.('[data-toolbar-id]') as HTMLElement | null;
    if (!host) continue;
    const tid = host.dataset.toolbarId as WToolbarId | undefined;
    const dock = host.dataset.toolbarDock;
    if (tid && tid !== excludeId && (dock === 'top' || dock === 'left' || dock === 'right')) {
      return tid;
    }
  }
  return null;
}

export const ToolbarFrame: React.FC<ToolbarFrameProps> = ({
  state,
  onUpdate,
  onDragZoneChange,
  onResetToolbar,
  onSnapToToolbar,
  trackCount = 1,
  items,
  customFooter,
}) => {
  const meta = W_TOOLBAR_META[state.id];
  const metrics = getWToolbarIconMetrics(state.iconSize);
  const isHoriz = state.orientation === 'horizontal';
  const isFloating = state.dock === 'floating';

  const [menuOpen, setMenuOpen] = useState(false);
  const [menuPos, setMenuPos] = useState({ x: 80, y: 80 });
  const menuBtnRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const onDown = (e: MouseEvent) => {
      if (menuRef.current?.contains(e.target as Node)) return;
      if (menuBtnRef.current?.contains(e.target as Node)) return;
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

  const toggleMenu = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    if (menuOpen) {
      setMenuOpen(false);
      return;
    }
    const rect = e.currentTarget.getBoundingClientRect();
    const vw = typeof window !== 'undefined' ? window.innerWidth : 1440;
    const vh = typeof window !== 'undefined' ? window.innerHeight : 900;
    setMenuPos({
      x: Math.max(8, Math.min(rect.left, vw - 248)),
      y: Math.max(8, Math.min(rect.bottom + 6, vh - 360)),
    });
    setMenuOpen(true);
  };

  const handleGripPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 || state.locked) return;
    if ((e.target as HTMLElement).closest('button')) return;
    e.preventDefault();
    e.stopPropagation();

    const startX = e.clientX;
    const startY = e.clientY;
    const originX = isFloating ? state.floatingX : e.currentTarget.getBoundingClientRect().left;
    const originY = isFloating ? state.floatingY : e.currentTarget.getBoundingClientRect().top;
    let moved = isFloating;

    const onMove = (ev: PointerEvent) => {
      const dx = ev.clientX - startX;
      const dy = ev.clientY - startY;
      if (!moved && Math.hypot(dx, dy) < 10) return;
      moved = true;
      const pos = clampToolbarFloatPos(
        isFloating ? originX + dx : ev.clientX - 20,
        isFloating ? originY + dy : ev.clientY - 12
      );
      onUpdate(state.id, { dock: 'floating', floatingX: pos.x, floatingY: pos.y });
      onDragZoneChange?.(detectDockZone(ev.clientX, ev.clientY));
    };

    const onUp = (ev: PointerEvent) => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      if (moved) {
        const targetToolbar = findToolbarTargetAt(ev.clientX, ev.clientY, state.id);
        if (targetToolbar && onSnapToToolbar) {
          onSnapToToolbar(state.id, targetToolbar);
        } else {
          const dropZone = detectDockZone(ev.clientX, ev.clientY);
          if (dropZone === 'left' || dropZone === 'right') {
            onUpdate(state.id, { dock: dropZone, orientation: 'vertical' });
          } else if (dropZone === 'top') {
            onUpdate(state.id, { dock: 'top', orientation: 'horizontal' });
          }
        }
      }
      onDragZoneChange?.(null);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  if (!state.visible) return null;

  const floatingStyle: React.CSSProperties | undefined = isFloating
    ? {
        position: 'fixed',
        left: `${state.floatingX}px`,
        top: `${state.floatingY}px`,
        zIndex: 45,
        maxWidth: 'calc(100vw - 24px)',
        maxHeight: 'calc(100vh - 96px)',
      }
    : undefined;

  const containerClasses = [
    'pm-toolbar select-none border border-[var(--ws-border)] bg-[var(--ws-surface)] text-[var(--ws-text)] w-fit',
    isFloating ? 'rounded-md shadow-2xl' : 'rounded-xs shrink-0 max-w-full',
    isHoriz ? 'flex flex-row items-center' : 'flex flex-col items-center',
    isFloating
      ? 'overflow-auto'
      : isHoriz
        ? 'overflow-x-auto overflow-y-hidden [scrollbar-width:none] [&::-webkit-scrollbar]:hidden'
        : 'overflow-y-auto overflow-x-hidden [scrollbar-width:none] [&::-webkit-scrollbar]:hidden',
    state.locked ? 'ring-1 ring-inset ring-amber-500/35' : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div
      role="toolbar"
      aria-label={`${meta.label} (${meta.shortcut})`}
      aria-orientation={state.orientation}
      data-toolbar-id={state.id}
      data-toolbar-dock={state.dock}
      data-toolbar-locked={state.locked ? 'true' : 'false'}
      data-toolbar-icon-size={state.iconSize}
      style={floatingStyle}
      className={containerClasses}
    >
      {/* Toolbar Handle + Inline Controls */}
      <div
        onPointerDown={handleGripPointerDown}
        title={
          state.locked
            ? `${meta.label} (${meta.shortcut}) — Locked`
            : `Drag to move or dock ${meta.label} (${meta.shortcut})`
        }
        className={[
          'shrink-0 flex items-center justify-center gap-0.5 border-[var(--ws-border)] bg-[var(--ws-header)]',
          isHoriz
            ? 'flex-row px-1 py-1 border-r h-full self-stretch'
            : 'flex-col py-1 px-0.5 border-b w-full',
          state.locked ? 'cursor-default' : 'cursor-grab active:cursor-grabbing',
        ].join(' ')}
      >
        {/* Toolbar Settings Menu */}
        <button
          ref={menuBtnRef}
          type="button"
          aria-label={`${meta.label} Options`}
          aria-expanded={menuOpen}
          title={`${meta.label} Options (${meta.shortcut})`}
          onClick={toggleMenu}
          className="w-4 h-4 flex items-center justify-center rounded-xs text-[var(--ws-muted)] hover:text-[var(--ws-text)] hover:bg-[var(--ws-hover)] transition-colors"
        >
          <MoreHorizontal className="w-2.5 h-2.5" />
        </button>
      </div>

      {/* Action Buttons */}
      <div
        className={[
          'flex items-center p-0.5',
          metrics.gapClass,
          isHoriz ? 'flex-row flex-nowrap' : 'flex-col flex-nowrap',
        ].join(' ')}
      >
        {items.map((item) => {
          const Icon = item.icon;
          const tooltip = item.shortcut ? `${item.label} (${item.shortcut})` : item.label;
          return (
            <button
              key={item.id}
              type="button"
              aria-label={item.label}
              aria-pressed={item.active}
              aria-keyshortcuts={item.shortcut}
              disabled={item.disabled}
              title={tooltip}
              onClick={item.onClick}
              className={[
                metrics.buttonClass,
                'rounded-xs flex items-center justify-center shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-sky-500 disabled:opacity-35',
                item.active
                  ? 'bg-sky-500 text-white shadow-sm'
                  : item.danger
                    ? 'text-[var(--ws-text)] hover:bg-rose-500/20 hover:text-rose-400'
                    : 'text-[var(--ws-text)] hover:bg-[var(--ws-hover)]',
              ].join(' ')}
            >
              <Icon className={metrics.iconClass} />
            </button>
          );
        })}
        {customFooter}
      </div>

      {/* Toolbar Options Popover (all 7 features cleanly organized) */}
      {menuOpen && (
        <div
          ref={menuRef}
          role="menu"
          aria-label={`${meta.label} Settings`}
          style={{ left: `${menuPos.x}px`, top: `${menuPos.y}px` }}
          onClick={(e) => e.stopPropagation()}
          className="fixed z-[160] w-60 rounded-md border border-[var(--ws-border-strong)] bg-[var(--ws-menu)] text-[var(--ws-text)] shadow-2xl p-2 text-xs space-y-2"
        >
          <div className="pb-1.5 border-b border-[var(--ws-border)] flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="font-semibold truncate">{meta.label}</div>
              <div className="text-[11px] text-[var(--ws-muted)] font-mono-nums">{meta.shortcut}</div>
            </div>
            {state.locked && (
              <span className="text-[10px] font-medium text-amber-400 shrink-0">Locked</span>
            )}
          </div>

          {/* Position / Dock */}
          <div className="space-y-1">
            <div className="text-[11px] text-[var(--ws-muted)]">Dock Position</div>
            <div className="grid grid-cols-2 gap-1">
              {(
                [
                  { dock: 'left', label: 'Left', icon: PanelLeft },
                  { dock: 'right', label: 'Right', icon: PanelRight },
                  { dock: 'top', label: 'Top', icon: PanelTop },
                  { dock: 'floating', label: 'Float', icon: ExternalLink },
                ] as Array<{ dock: WToolbarDock; label: string; icon: React.FC<{ className?: string }> }>
              ).map(({ dock, label, icon: Icon }) => (
                <button
                  key={dock}
                  type="button"
                  role="menuitem"
                  disabled={state.locked}
                  onClick={() => {
                    if (dock === 'left' || dock === 'right') {
                      onUpdate(state.id, { dock, orientation: 'vertical' });
                    } else if (dock === 'top') {
                      onUpdate(state.id, { dock: 'top', orientation: 'horizontal' });
                    } else {
                      const pos = clampToolbarFloatPos(state.floatingX, state.floatingY);
                      onUpdate(state.id, { dock: 'floating', floatingX: pos.x, floatingY: pos.y });
                    }
                    setMenuOpen(false);
                  }}
                  className={`px-2 py-1 rounded-xs flex items-center gap-1.5 text-[11px] border transition-colors disabled:opacity-35 ${
                    state.dock === dock
                      ? 'bg-sky-500/20 border-sky-500/60 text-sky-400 font-medium'
                      : 'border-[var(--ws-border)] hover:bg-[var(--ws-hover)]'
                  }`}
                >
                  <Icon className="w-3 h-3" />
                  <span>{label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Orientation */}
          <div className="space-y-1">
            <div className="text-[11px] text-[var(--ws-muted)]">Orientation</div>
            <div className="grid grid-cols-2 gap-1">
              {(
                [
                  { ori: 'vertical', label: 'Vertical', icon: Columns2 },
                  { ori: 'horizontal', label: 'Horizontal', icon: Rows2 },
                ] as Array<{ ori: WToolbarOrientation; label: string; icon: React.FC<{ className?: string }> }>
              ).map(({ ori, label, icon: Icon }) => (
                <button
                  key={ori}
                  type="button"
                  role="menuitem"
                  disabled={state.locked}
                  onClick={() => {
                    onUpdate(state.id, { orientation: ori });
                    setMenuOpen(false);
                  }}
                  className={`px-2 py-1 rounded-xs flex items-center gap-1.5 text-[11px] border transition-colors disabled:opacity-35 ${
                    state.orientation === ori
                      ? 'bg-sky-500/20 border-sky-500/60 text-sky-400 font-medium'
                      : 'border-[var(--ws-border)] hover:bg-[var(--ws-hover)]'
                  }`}
                >
                  <Icon className="w-3 h-3" />
                  <span>{label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Row / Column Track Placement (share same row or column) */}
          {!isFloating && (
            <div className="space-y-1">
              <div className="text-[11px] text-[var(--ws-muted)]">
                {state.dock === 'top' ? 'Row (share horizontally)' : 'Column (stack vertically)'}
              </div>
              <div className="flex flex-wrap gap-1">
                {Array.from({ length: Math.max(2, trackCount) }, (_, idx) => (
                  <button
                    key={idx}
                    type="button"
                    role="menuitem"
                    disabled={state.locked}
                    onClick={() => {
                      onUpdate(state.id, { track: idx });
                      setMenuOpen(false);
                    }}
                    className={`px-2 py-0.5 rounded-xs text-[11px] border transition-colors disabled:opacity-35 ${
                      state.track === idx
                        ? 'bg-sky-500/20 border-sky-500/60 text-sky-400 font-medium'
                        : 'border-[var(--ws-border)] hover:bg-[var(--ws-hover)]'
                    }`}
                  >
                    {state.dock === 'top' ? `Row ${idx + 1}` : `Col ${idx + 1}`}
                  </button>
                ))}
                <button
                  type="button"
                  role="menuitem"
                  disabled={state.locked}
                  onClick={() => {
                    onUpdate(state.id, { track: Math.max(trackCount, state.track + 1) });
                    setMenuOpen(false);
                  }}
                  className="px-2 py-0.5 rounded-xs text-[11px] border border-[var(--ws-border)] hover:bg-[var(--ws-hover)] disabled:opacity-35"
                >
                  + New
                </button>
              </div>
            </div>
          )}

          {/* Icon Size */}
          <div className="space-y-1">
            <div className="text-[11px] text-[var(--ws-muted)]">Icon Size</div>
            <div className="grid grid-cols-3 gap-1">
              {(
                [
                  { size: 'sm', label: 'Small' },
                  { size: 'md', label: 'Medium' },
                  { size: 'lg', label: 'Large' },
                ] as Array<{ size: WToolbarIconSize; label: string }>
              ).map(({ size, label }) => (
                <button
                  key={size}
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    onUpdate(state.id, { iconSize: size });
                  }}
                  className={`px-2 py-1 rounded-xs text-[11px] border transition-colors ${
                    state.iconSize === size
                      ? 'bg-sky-500/20 border-sky-500/60 text-sky-400 font-medium'
                      : 'border-[var(--ws-border)] hover:bg-[var(--ws-hover)]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {/* Lock / Reset / Hide */}
          <div className="pt-1.5 border-t border-[var(--ws-border)] space-y-0.5">
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                onUpdate(state.id, { locked: !state.locked });
                setMenuOpen(false);
              }}
              className="w-full px-2 py-1 rounded-xs flex items-center gap-2 hover:bg-[var(--ws-hover)]"
            >
              {state.locked ? <Unlock className="w-3.5 h-3.5 text-amber-400" /> : <Lock className="w-3.5 h-3.5" />}
              <span>{state.locked ? 'Unlock Toolbar' : 'Lock Toolbar'}</span>
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                onResetToolbar(state.id);
                setMenuOpen(false);
              }}
              className="w-full px-2 py-1 rounded-xs flex items-center gap-2 hover:bg-[var(--ws-hover)]"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset Toolbar</span>
            </button>
            <button
              type="button"
              role="menuitem"
              disabled={state.locked}
              onClick={() => {
                onUpdate(state.id, { visible: false });
                setMenuOpen(false);
              }}
              className="w-full px-2 py-1 rounded-xs flex items-center gap-2 text-rose-400 hover:bg-rose-500/15 disabled:opacity-35"
            >
              <EyeOff className="w-3.5 h-3.5" />
              <span>Hide Toolbar ({meta.shortcut})</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

interface StudioToolbarRendererProps {
  state: WToolbarState;
  onUpdate: (id: WToolbarId, patch: Partial<WToolbarState>) => void;
  onDragZoneChange?: (zone: WToolbarDock | null) => void;
  onResetToolbar: (id: WToolbarId) => void;
  onSnapToToolbar?: (sourceId: WToolbarId, targetId: WToolbarId) => void;
  trackCount?: number;
}

export const StudioToolbarRenderer: React.FC<StudioToolbarRendererProps> = ({
  state,
  onUpdate,
  onDragZoneChange,
  onResetToolbar,
  onSnapToToolbar,
  trackCount,
}) => {
  const ed = useEditor();
  const activeTool = ed.activeTool;
  const setTool = (tool: ToolId) => ed.setActiveTool(tool);
  const activeDoc = ed.activeDoc;
  const metrics = getWToolbarIconMetrics(state.iconSize);

  const ensureAnnotationLayer = () => {
    if (!activeDoc) return undefined;
    const existing = activeDoc.layers.find((l) => l.name === 'Annotations' && l.type === 'group');
    if (existing) return existing.id;
    ed.addLayer('group', { name: 'Annotations' });
    return undefined;
  };

  if (state.id === 'standard') {
    const items: ToolbarActionItem[] = [
      { id: 'new', label: 'New Document', shortcut: 'Ctrl+N', icon: FilePlus2, onClick: () => ed.setNewDocModalOpen(true) },
      { id: 'open', label: 'Open File', shortcut: 'Ctrl+O', icon: FolderOpen, onClick: () => openUniversalOpenDialog() },
      { id: 'save', label: 'Save Project', shortcut: 'Ctrl+S', icon: Save, disabled: !activeDoc, onClick: () => void ed.saveCurrentProject() },
      { id: 'undo', label: 'Undo', shortcut: 'Ctrl+Z', icon: Undo2, disabled: !ed.canUndo, onClick: () => ed.undo() },
      { id: 'redo', label: 'Redo', shortcut: 'Ctrl+Shift+Z', icon: Redo2, disabled: !ed.canRedo, onClick: () => ed.redo() },
      { id: 'zoom-in', label: 'Zoom In', shortcut: 'Ctrl++', icon: ZoomIn, disabled: !activeDoc, onClick: () => ed.setZoom(Math.min(8, Number((ed.zoom * 1.25).toFixed(2)))) },
      { id: 'zoom-out', label: 'Zoom Out', shortcut: 'Ctrl+-', icon: ZoomOut, disabled: !activeDoc, onClick: () => ed.setZoom(Math.max(0.1, Number((ed.zoom / 1.25).toFixed(2)))) },
      { id: 'fit', label: 'Fit to Screen', shortcut: 'Ctrl+0', icon: Maximize2, disabled: !activeDoc, onClick: () => { ed.setZoom(1); ed.setPan({ x: 0, y: 0 }); } },
      { id: 'rulers', label: 'Toggle Rulers', shortcut: 'Ctrl+R', icon: Ruler, active: ed.showRulers, onClick: () => ed.setShowRulers(!ed.showRulers) },
      { id: 'grid', label: 'Toggle Grid', shortcut: "Ctrl+'", icon: Grid3x3, active: ed.showGrid, onClick: () => ed.setShowGrid(!ed.showGrid) },
      {
        id: 'split',
        label: 'Before / After Split',
        shortcut: '\\',
        icon: Columns2,
        active: ed.comparisonMode === 'split',
        disabled: !activeDoc,
        onClick: () => ed.setComparisonMode(ed.comparisonMode === 'split' ? 'none' : 'split'),
      },
      { id: 'export', label: 'Export', shortcut: 'Ctrl+E', icon: Download, disabled: !activeDoc, onClick: () => ed.setExportModalOpen(true) },
    ];
    return (
      <ToolbarFrame
        state={state}
        onUpdate={onUpdate}
        onDragZoneChange={onDragZoneChange}
        onResetToolbar={onResetToolbar}
        onSnapToToolbar={onSnapToToolbar}
        trackCount={trackCount}
        items={items}
      />
    );
  }

  if (state.id === 'tools') {
    const items: ToolbarActionItem[] = [
      { id: 'move', label: 'Move Tool', shortcut: 'V', icon: Move, active: activeTool === 'move', onClick: () => setTool('move') },
      { id: 'marquee', label: 'Rectangle Select', shortcut: 'M', icon: Square, active: activeTool === 'marquee', onClick: () => setTool('marquee') },
      { id: 'lasso', label: 'Lasso Tool', shortcut: 'L', icon: Lasso, active: activeTool === 'lasso', onClick: () => setTool('lasso') },
      { id: 'wand', label: 'Magic Wand', shortcut: 'W', icon: Wand2, active: activeTool === 'magic-wand', onClick: () => setTool('magic-wand') },
      { id: 'crop', label: 'Crop Tool', shortcut: 'C', icon: Crop, active: activeTool === 'crop', onClick: () => setTool('crop') },
      { id: 'eyedropper', label: 'Eyedropper', shortcut: 'I', icon: Pipette, active: activeTool === 'eyedropper', onClick: () => setTool('eyedropper') },
      { id: 'healing', label: 'Healing Brush', shortcut: 'J', icon: Bandage, active: activeTool === 'healing', onClick: () => setTool('healing') },
      { id: 'brush', label: 'Brush Tool', shortcut: 'B', icon: Brush, active: activeTool === 'brush', onClick: () => setTool('brush') },
      { id: 'pencil', label: 'Pencil Tool', shortcut: 'B', icon: Pencil, active: activeTool === 'pencil', onClick: () => setTool('pencil') },
      { id: 'clone', label: 'Clone Stamp', shortcut: 'S', icon: Stamp, active: activeTool === 'clone-stamp', onClick: () => setTool('clone-stamp') },
      { id: 'eraser', label: 'Eraser Tool', shortcut: 'E', icon: Eraser, active: activeTool === 'eraser', onClick: () => setTool('eraser') },
      { id: 'gradient', label: 'Gradient Tool', shortcut: 'G', icon: Blend, active: activeTool === 'gradient', onClick: () => setTool('gradient') },
      { id: 'bucket', label: 'Paint Bucket', shortcut: 'G', icon: PaintBucket, active: activeTool === 'paint-bucket', onClick: () => setTool('paint-bucket') },
      { id: 'retouch', label: 'Blur / Soften', icon: Droplet, active: activeTool === 'retouch', onClick: () => setTool('retouch') },
      { id: 'dodge', label: 'Dodge / Burn', shortcut: 'O', icon: Sun, active: activeTool === 'dodge-burn', onClick: () => setTool('dodge-burn') },
      { id: 'pen', label: 'Pen Tool', shortcut: 'P', icon: PenTool, active: activeTool === 'pen', onClick: () => setTool('pen') },
      { id: 'text', label: 'Type Tool', shortcut: 'T', icon: Type, active: activeTool === 'text', onClick: () => setTool('text') },
      { id: 'shape', label: 'Shape Tool', shortcut: 'U', icon: Shapes, active: activeTool === 'shape', onClick: () => setTool('shape') },
      { id: 'hand', label: 'Hand Tool', shortcut: 'H', icon: Hand, active: activeTool === 'hand', onClick: () => setTool('hand') },
      { id: 'zoom', label: 'Zoom Tool', shortcut: 'Z', icon: ZoomIn, active: activeTool === 'zoom', onClick: () => setTool('zoom') },
    ];
    return (
      <ToolbarFrame
        state={state}
        onUpdate={onUpdate}
        onDragZoneChange={onDragZoneChange}
        onResetToolbar={onResetToolbar}
        onSnapToToolbar={onSnapToToolbar}
        trackCount={trackCount}
        items={items}
      />
    );
  }

  if (state.id === 'modify') {
    const t = activeDoc?.transform;
    const selectedId = activeDoc?.selectedLayerId;
    const items: ToolbarActionItem[] = [
      { id: 'auto', label: 'Auto Enhance', shortcut: 'A', icon: Sparkles, disabled: !activeDoc, onClick: () => void ed.runAutoEnhance('balanced') },
      { id: 'transform', label: 'Free Transform', shortcut: 'Ctrl+T', icon: MousePointer2, active: ed.freeTransformActive, disabled: !activeDoc, onClick: () => ed.setFreeTransformActive(!ed.freeTransformActive) },
      {
        id: 'rot-cw',
        label: 'Rotate +90° CW',
        shortcut: 'Shift+R',
        icon: RotateCw,
        disabled: !activeDoc,
        onClick: () =>
          ed.updateTransform(
            { rotation90: ((((t?.rotation90 ?? 0) + 90) % 360) as 0 | 90 | 180 | 270) },
            'Rotate +90°'
          ),
      },
      {
        id: 'rot-ccw',
        label: 'Rotate -90° CCW',
        shortcut: 'Shift+L',
        icon: RotateCcw,
        disabled: !activeDoc,
        onClick: () =>
          ed.updateTransform(
            { rotation90: ((((t?.rotation90 ?? 0) - 90 + 360) % 360) as 0 | 90 | 180 | 270) },
            'Rotate -90°'
          ),
      },
      { id: 'flip-h', label: 'Flip Horizontal', shortcut: 'Shift+H', icon: FlipHorizontal2, disabled: !activeDoc, onClick: () => ed.updateTransform({ flipH: !t?.flipH }, 'Flip Horizontal') },
      { id: 'flip-v', label: 'Flip Vertical', shortcut: 'Shift+V', icon: FlipVertical2, disabled: !activeDoc, onClick: () => ed.updateTransform({ flipV: !t?.flipV }, 'Flip Vertical') },
      { id: 'align-l', label: 'Align Left', icon: AlignLeft, disabled: !activeDoc, onClick: () => ed.alignSelectedLayers('left') },
      { id: 'align-c', label: 'Align Center', icon: AlignCenterHorizontal, disabled: !activeDoc, onClick: () => ed.alignSelectedLayers('center-h') },
      { id: 'align-r', label: 'Align Right', icon: AlignRight, disabled: !activeDoc, onClick: () => ed.alignSelectedLayers('right') },
      { id: 'dup', label: 'Duplicate Layer', shortcut: 'Ctrl+J', icon: Copy, disabled: !selectedId, onClick: () => selectedId && ed.duplicateLayer(selectedId) },
      { id: 'grp', label: 'Group Layer', shortcut: 'Ctrl+G', icon: FolderPlus, disabled: !activeDoc, onClick: () => ed.groupSelectedLayer() },
      { id: 'del', label: 'Delete Layer', icon: Trash2, danger: true, disabled: !selectedId || (activeDoc?.layers.length ?? 0) <= 1, onClick: () => selectedId && ed.deleteLayer(selectedId) },
    ];
    return (
      <ToolbarFrame
        state={state}
        onUpdate={onUpdate}
        onDragZoneChange={onDragZoneChange}
        onResetToolbar={onResetToolbar}
        onSnapToToolbar={onSnapToToolbar}
        trackCount={trackCount}
        items={items}
      />
    );
  }

  if (state.id === 'annotation') {
    const items: ToolbarActionItem[] = [
      {
        id: 'note-text',
        label: 'Text Annotation',
        icon: Type,
        disabled: !activeDoc,
        onClick: () => {
          const parentId = ensureAnnotationLayer();
          ed.addLayer('text', { name: 'Markup Text', parentId, textContent: 'Note', fillColor: '#38bdf8' });
        },
      },
      {
        id: 'arrow',
        label: 'Arrow Markup',
        icon: ArrowUpRight,
        disabled: !activeDoc,
        onClick: () => {
          const parentId = ensureAnnotationLayer();
          ed.addLayer('shape', { name: 'Arrow Markup', parentId, shapeKind: 'rectangle', width: 0.16, height: 0.025, fillColor: '#38bdf8' });
        },
      },
      {
        id: 'rect',
        label: 'Rectangle Callout',
        icon: Square,
        disabled: !activeDoc,
        onClick: () => {
          const parentId = ensureAnnotationLayer();
          ed.addLayer('shape', { name: 'Rect Markup', parentId, shapeKind: 'rectangle', width: 0.22, height: 0.14, fillColor: 'transparent', strokeColor: '#f59e0b' });
        },
      },
      {
        id: 'circle',
        label: 'Circle Markup',
        icon: Circle,
        disabled: !activeDoc,
        onClick: () => {
          const parentId = ensureAnnotationLayer();
          ed.addLayer('shape', { name: 'Circle Markup', parentId, shapeKind: 'circle', width: 0.16, height: 0.16, fillColor: 'transparent', strokeColor: '#ef4444' });
        },
      },
      {
        id: 'callout',
        label: 'Comment Pin',
        icon: MessageSquare,
        active: activeTool === 'note',
        onClick: () => setTool('note'),
      },
      {
        id: 'highlight',
        label: 'Highlighter',
        icon: Highlighter,
        disabled: !activeDoc,
        onClick: () => {
          const parentId = ensureAnnotationLayer();
          ed.addLayer('shape', { name: 'Highlight', parentId, shapeKind: 'rectangle', width: 0.28, height: 0.045, fillColor: '#facc15', opacity: 0.45 });
        },
      },
      {
        id: 'measure',
        label: 'Measure / Ruler Tool',
        icon: Ruler,
        active: activeTool === 'ruler',
        onClick: () => setTool('ruler'),
      },
    ];
    return (
      <ToolbarFrame
        state={state}
        onUpdate={onUpdate}
        onDragZoneChange={onDragZoneChange}
        onResetToolbar={onResetToolbar}
        onSnapToToolbar={onSnapToToolbar}
        trackCount={trackCount}
        items={items}
      />
    );
  }

  // colors toolbar
  const colorItems: ToolbarActionItem[] = [
    { id: 'swap', label: 'Swap FG / BG Colors', shortcut: 'X', icon: FlipHorizontal2, onClick: () => ed.swapFgBgColors() },
    { id: 'reset-bw', label: 'Default Black & White', shortcut: 'D', icon: Minus, onClick: () => ed.resetFgBgColors() },
    { id: 'quick-mask', label: 'Quick Mask Mode', shortcut: 'Q', icon: Ban, active: ed.quickMaskMode, onClick: () => ed.setQuickMaskMode(!ed.quickMaskMode) },
  ];

  const swatchBox = (
    <div
      className={`flex items-center justify-center p-0.5 ${
        state.orientation === 'horizontal' ? 'flex-row gap-1' : 'flex-col gap-1'
      }`}
    >
      <label
        title={`Foreground Color (${ed.brushColor})`}
        className="relative cursor-pointer rounded-xs border border-white/40 overflow-hidden block shrink-0"
        style={{ width: metrics.swatchSize, height: metrics.swatchSize, backgroundColor: ed.brushColor }}
      >
        <input
          type="color"
          aria-label="Foreground Color"
          value={ed.brushColor}
          onChange={(e) => ed.setBrushColor(e.target.value)}
          className="opacity-0 absolute inset-0 cursor-pointer"
        />
      </label>
      <label
        title={`Background Color (${ed.backgroundColor})`}
        className="relative cursor-pointer rounded-xs border border-white/30 overflow-hidden block shrink-0"
        style={{ width: metrics.swatchSize, height: metrics.swatchSize, backgroundColor: ed.backgroundColor }}
      >
        <input
          type="color"
          aria-label="Background Color"
          value={ed.backgroundColor}
          onChange={(e) => ed.setBackgroundColor(e.target.value)}
          className="opacity-0 absolute inset-0 cursor-pointer"
        />
      </label>
    </div>
  );

  return (
    <ToolbarFrame
      state={state}
      onUpdate={onUpdate}
      onDragZoneChange={onDragZoneChange}
      onResetToolbar={onResetToolbar}
      onSnapToToolbar={onSnapToToolbar}
      trackCount={trackCount}
      items={colorItems}
      customFooter={swatchBox}
    />
  );
};
