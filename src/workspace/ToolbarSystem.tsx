import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlignCenterHorizontal,
  AlignLeft,
  AlignRight,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ArrowUpRight,
  Ban,
  Brush,
  Circle,
  ClipboardCopy,
  ClipboardPaste,
  Cloud,
  Columns2,
  Copy,
  Crop,
  Crosshair,
  Download,
  Eraser,
  ExternalLink,
  EyeOff,
  FilePlus2,
  Fingerprint,
  Flame,
  FlipHorizontal2,
  FlipVertical2,
  FolderOpen,
  FolderPlus,
  Grid3x3,
  Hand,
  Hash,
  Highlighter,
  Lasso,
  Lock,
  Maximize2,
  MessageSquare,
  Minus,
  MousePointer2,
  Move,
  PaintBucket,
  PanelBottom,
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
  Scan,
  Shapes,
  Sparkles,
  Square,
  Stamp,
  Star,
  Sun,
  Trash2,
  Triangle,
  Type,
  Undo2,
  Unlock,
  Wand2,
  ZoomIn,
  ZoomOut,
  Blend,
  Bandage,
  Droplet,
  Check,
  ChevronsLeftRight,
  CornerUpRight,
  Expand,
  Eye,
  FoldVertical,
  Group,
  Layers,
  Link2,
  Paintbrush,
  Palette,
  PlusSquare,
  Shrink,
  SlidersHorizontal,
  Spline,
  SquareDashed,
  SquarePlus,
  Scissors,
  MinusCircle,
  PlusCircle,
  ShieldCheck,
  ImageMinus,
  PaintBucket as PaintBucketIcon,
} from 'lucide-react';
import { useEditor } from '../state/EditorContext';
import { BlendMode, ToolId } from '../types/editor';
import { openUniversalOpenDialog, openUniversalSaveDialog } from '../components/UniversalFileDialog';
import { NumericStepperInput } from '../components/NumericStepperInput';
import {
  ToolbarDropTarget,
  W_TOOLBAR_META,
  WToolbarDock,
  WToolbarDockedZone,
  WToolbarIconSize,
  WToolbarId,
  WToolbarOrientation,
  WToolbarState,
  clampFullScreenToolbarPos,
  clampToolbarFloatPos,
  getWToolbarIconMetrics,
  isHorizontalDock,
} from './workspaceEngine';
import {
  PHOTOSHOP_TOOL_SLOTS,
  PhotoshopToolItem,
  PhotoshopToolSlot,
  findToolSlotMatch,
  getDefaultSlotSelections,
} from './photoshopToolCatalog';
import { BLEND_MODE_OPTIONS, ToolOptionsBarBody } from './ToolOptionsToolbar';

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

export interface ActiveToolbarDrag {
  sourceId: WToolbarId;
  x: number;
  y: number;
  target: ToolbarDropTarget | null;
}

interface ToolbarFrameProps {
  state: WToolbarState;
  onUpdate: (id: WToolbarId, patch: Partial<WToolbarState>) => void;
  onResetToolbar: (id: WToolbarId) => void;
  onMoveToTrack?: (id: WToolbarId, dock: WToolbarDockedZone, track: number, createNewTrack?: boolean) => void;
  onMoveWithinTrack?: (id: WToolbarId, delta: -1 | 1) => void;
  onDragStateChange?: (drag: ActiveToolbarDrag | null) => void;
  onCommitToolbarDrag?: (
    sourceId: WToolbarId,
    target: ToolbarDropTarget | null,
    cursor: { x: number; y: number }
  ) => void;
  trackIndex?: number;
  trackCount?: number;
  orderIndex?: number;
  orderCount?: number;
  isDraggingThis?: boolean;
  zIndex?: number;
  onFocus?: () => void;
  items: ToolbarActionItem[];
  customBody?: React.ReactNode;
  customFooter?: React.ReactNode;
}

function formatDockLabel(dock: WToolbarDockedZone): string {
  if (dock === 'top') return 'Top';
  if (dock === 'bottom') return 'Bottom';
  if (dock === 'left') return 'Left';
  return 'Right';
}

function getTrackCountForDock(dock: WToolbarDockedZone): number {
  if (typeof document === 'undefined') return 0;
  return document.querySelectorAll(`[data-toolbar-dock-zone="${dock}"] [data-toolbar-track]`).length;
}

function resolveToolbarDropTarget(
  clientX: number,
  clientY: number,
  sourceId: WToolbarId
): ToolbarDropTarget | null {
  if (typeof document === 'undefined') return null;

  // 1. Check direct dock edge rails (explicit "+ New Row" / "+ New Col" strips when hovering outer/inner seams)
  const dockZoneEls = Array.from(
    document.querySelectorAll('[data-toolbar-dock-zone]')
  ) as HTMLElement[];

  // 2. Check docked toolbars for exact inline insert-before / insert-after inside the SAME row or column
  const toolbarEls = Array.from(document.querySelectorAll('[data-toolbar-id]')) as HTMLElement[];
  for (const el of toolbarEls) {
    const tid = el.dataset.toolbarId as WToolbarId | undefined;
    const dock = el.dataset.toolbarDock as WToolbarDock | undefined;
    if (!tid || !dock || dock === 'floating') continue;
    const rect = el.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) continue;

    // Give a small generous hit box around each docked toolbar
    const pad = 4;
    if (
      clientX < rect.left - pad ||
      clientX > rect.right + pad ||
      clientY < rect.top - pad ||
      clientY > rect.bottom + pad
    ) {
      continue;
    }

    const track = Number(el.dataset.toolbarTrackIndex ?? '0');
    const order = Number(el.dataset.toolbarOrderIndex ?? '0');

    // Don't create a useless no-op indicator directly on top of the source toolbar itself
    if (tid === sourceId) return null;

    // Adjust insert index if source is already ahead of target in the same dock & track
    const sourceEl = document.querySelector(
      `[data-toolbar-id="${sourceId}"]`
    ) as HTMLElement | null;
    const sameTrack =
      sourceEl &&
      sourceEl.dataset.toolbarDock === dock &&
      Number(sourceEl.dataset.toolbarTrackIndex ?? '-1') === track;
    const sourceOrder = sameTrack ? Number(sourceEl.dataset.toolbarOrderIndex ?? '-1') : -1;

    if (isHorizontalDock(dock)) {
      const isBefore = clientX < rect.left + rect.width / 2;
      let insertIndex = isBefore ? order : order + 1;
      if (sameTrack && sourceOrder >= 0 && sourceOrder < insertIndex) {
        insertIndex -= 1;
      }
      return {
        dock,
        track,
        insertIndex: Math.max(0, insertIndex),
        createNewTrack: false,
        rect: {
          x: isBefore ? rect.left - 3 : rect.right - 1,
          y: rect.top - 1,
          width: 4,
          height: rect.height + 2,
        },
        label: `${formatDockLabel(dock)} · Row ${track + 1} (${isBefore ? 'Before' : 'After'} ${W_TOOLBAR_META[tid].shortLabel})`,
      };
    } else {
      const isBefore = clientY < rect.top + rect.height / 2;
      let insertIndex = isBefore ? order : order + 1;
      if (sameTrack && sourceOrder >= 0 && sourceOrder < insertIndex) {
        insertIndex -= 1;
      }
      return {
        dock,
        track,
        insertIndex: Math.max(0, insertIndex),
        createNewTrack: false,
        rect: {
          x: rect.left - 1,
          y: isBefore ? rect.top - 3 : rect.bottom - 1,
          width: rect.width + 2,
          height: 4,
        },
        label: `${formatDockLabel(dock)} · Col ${track + 1} (${isBefore ? 'Above' : 'Below'} ${W_TOOLBAR_META[tid].shortLabel})`,
      };
    }
  }

  // 3. Check explicit existing dock containers (append to existing row/col OR create a new row/col on outer/inner seams)
  for (const zoneEl of dockZoneEls) {
    const dock = zoneEl.dataset.toolbarDockZone as WToolbarDockedZone | undefined;
    if (!dock) continue;
    const zRect = zoneEl.getBoundingClientRect();
    const pad = 10;
    if (
      clientX < zRect.left - pad ||
      clientX > zRect.right + pad ||
      clientY < zRect.top - pad ||
      clientY > zRect.bottom + pad
    ) {
      continue;
    }

    const trackEls = Array.from(
      zoneEl.querySelectorAll('[data-toolbar-track]')
    ) as HTMLElement[];
    const totalTracks = trackEls.length;

    if (isHorizontalDock(dock)) {
      // Check outer/inner seam for NEW row
      if (clientY <= zRect.top + 8) {
        return {
          dock,
          track: 0,
          insertIndex: 0,
          createNewTrack: true,
          rect: { x: zRect.left + 2, y: zRect.top - 2, width: Math.max(120, zRect.width - 4), height: 4 },
          label: `${formatDockLabel(dock)} · + New Row 1`,
        };
      }
      if (clientY >= zRect.bottom - 8) {
        return {
          dock,
          track: totalTracks,
          insertIndex: 0,
          createNewTrack: true,
          rect: { x: zRect.left + 2, y: zRect.bottom - 2, width: Math.max(120, zRect.width - 4), height: 4 },
          label: `${formatDockLabel(dock)} · + New Row ${totalTracks + 1}`,
        };
      }
      // Check gaps between existing rows to insert a new row between them
      for (let i = 0; i < trackEls.length - 1; i++) {
        const a = trackEls[i].getBoundingClientRect();
        const b = trackEls[i + 1].getBoundingClientRect();
        if (clientY >= a.bottom - 2 && clientY <= b.top + 2) {
          const midY = (a.bottom + b.top) / 2;
          return {
            dock,
            track: i + 1,
            insertIndex: 0,
            createNewTrack: true,
            rect: { x: zRect.left + 2, y: midY - 2, width: Math.max(120, zRect.width - 4), height: 4 },
            label: `${formatDockLabel(dock)} · + New Row ${i + 2}`,
          };
        }
      }
      // Otherwise append to the hovered row!
      for (let i = 0; i < trackEls.length; i++) {
        const tRect = trackEls[i].getBoundingClientRect();
        if (clientY >= tRect.top && clientY <= tRect.bottom) {
          const existingCount = trackEls[i].querySelectorAll('[data-toolbar-id]').length;
          const lastChild = Array.from(trackEls[i].querySelectorAll('[data-toolbar-id]')).pop() as HTMLElement | undefined;
          const lastRect = lastChild?.getBoundingClientRect();
          const lineX = lastRect ? lastRect.right + 2 : tRect.left + 4;
          return {
            dock,
            track: i,
            insertIndex: existingCount,
            createNewTrack: false,
            rect: { x: lineX, y: tRect.top, width: 4, height: Math.max(24, tRect.height) },
            label: `${formatDockLabel(dock)} · Row ${i + 1} (End)`,
          };
        }
      }
    } else {
      // Vertical dock: Left or Right
      if (clientX <= zRect.left + 8) {
        return {
          dock,
          track: 0,
          insertIndex: 0,
          createNewTrack: true,
          rect: { x: zRect.left - 2, y: zRect.top + 2, width: 4, height: Math.max(120, zRect.height - 4) },
          label: `${formatDockLabel(dock)} · + New Col 1`,
        };
      }
      if (clientX >= zRect.right - 8) {
        return {
          dock,
          track: totalTracks,
          insertIndex: 0,
          createNewTrack: true,
          rect: { x: zRect.right - 2, y: zRect.top + 2, width: 4, height: Math.max(120, zRect.height - 4) },
          label: `${formatDockLabel(dock)} · + New Col ${totalTracks + 1}`,
        };
      }
      // Check gaps between existing columns to insert a new column between them
      for (let i = 0; i < trackEls.length - 1; i++) {
        const a = trackEls[i].getBoundingClientRect();
        const b = trackEls[i + 1].getBoundingClientRect();
        if (clientX >= a.right - 2 && clientX <= b.left + 2) {
          const midX = (a.right + b.left) / 2;
          return {
            dock,
            track: i + 1,
            insertIndex: 0,
            createNewTrack: true,
            rect: { x: midX - 2, y: zRect.top + 2, width: 4, height: Math.max(120, zRect.height - 4) },
            label: `${formatDockLabel(dock)} · + New Col ${i + 2}`,
          };
        }
      }
      // Otherwise append to the hovered column!
      for (let i = 0; i < trackEls.length; i++) {
        const tRect = trackEls[i].getBoundingClientRect();
        if (clientX >= tRect.left && clientX <= tRect.right) {
          const existingCount = trackEls[i].querySelectorAll('[data-toolbar-id]').length;
          const lastChild = Array.from(trackEls[i].querySelectorAll('[data-toolbar-id]')).pop() as HTMLElement | undefined;
          const lastRect = lastChild?.getBoundingClientRect();
          const lineY = lastRect ? lastRect.bottom + 2 : tRect.top + 4;
          return {
            dock,
            track: i,
            insertIndex: existingCount,
            createNewTrack: false,
            rect: { x: tRect.left, y: lineY, width: Math.max(24, tRect.width), height: 4 },
            label: `${formatDockLabel(dock)} · Col ${i + 1} (End)`,
          };
        }
      }
    }
  }

  // 4. Check main canvas stage edge drop strips AND full-screen outer edges (works even over full screen or when a dock is empty)
  const stageEl = document.querySelector('[data-ws-canvas-stage]') as HTMLElement | null;
  const cRect = stageEl
    ? stageEl.getBoundingClientRect()
    : {
        left: 0,
        top: 0,
        right: typeof window !== 'undefined' ? window.innerWidth : 1440,
        bottom: typeof window !== 'undefined' ? window.innerHeight : 900,
        width: typeof window !== 'undefined' ? window.innerWidth : 1440,
        height: typeof window !== 'undefined' ? window.innerHeight : 900,
      };
  const vw = typeof window !== 'undefined' ? window.innerWidth : cRect.right;
  const vh = typeof window !== 'undefined' ? window.innerHeight : cRect.bottom;
  const edgeX = 48;
  const edgeY = 44;

  const nearTop =
    (clientY >= cRect.top && clientY <= cRect.top + edgeY && clientX >= cRect.left && clientX <= cRect.right) ||
    clientY <= 18;
  const nearBottom =
    (clientY >= cRect.bottom - edgeY && clientY <= cRect.bottom && clientX >= cRect.left && clientX <= cRect.right) ||
    clientY >= vh - 18;
  const nearLeft =
    (clientX >= cRect.left && clientX <= cRect.left + edgeX && clientY >= cRect.top && clientY <= cRect.bottom) ||
    clientX <= 18;
  const nearRight =
    (clientX >= cRect.right - edgeX && clientX <= cRect.right && clientY >= cRect.top && clientY <= cRect.bottom) ||
    clientX >= vw - 18;

  if (nearTop) {
    const count = getTrackCountForDock('top');
    return {
      dock: 'top',
      track: count,
      insertIndex: 0,
      createNewTrack: true,
      rect: { x: cRect.left + 8, y: cRect.top + 4, width: Math.max(120, cRect.width - 16), height: 28 },
      label: count === 0 ? 'Dock Top · Row 1' : `Dock Top · + New Row ${count + 1}`,
    };
  }
  if (nearBottom) {
    const count = getTrackCountForDock('bottom');
    return {
      dock: 'bottom',
      track: 0,
      insertIndex: 0,
      createNewTrack: true,
      rect: { x: cRect.left + 8, y: cRect.bottom - 32, width: Math.max(120, cRect.width - 16), height: 28 },
      label: count === 0 ? 'Dock Bottom · Row 1' : 'Dock Bottom · + New Row',
    };
  }
  if (nearLeft) {
    const count = getTrackCountForDock('left');
    return {
      dock: 'left',
      track: count,
      insertIndex: 0,
      createNewTrack: true,
      rect: { x: cRect.left + 4, y: cRect.top + 8, width: 32, height: Math.max(120, cRect.height - 16) },
      label: count === 0 ? 'Dock Left · Col 1' : `Dock Left · + New Col ${count + 1}`,
    };
  }
  if (nearRight) {
    const count = getTrackCountForDock('right');
    return {
      dock: 'right',
      track: 0,
      insertIndex: 0,
      createNewTrack: true,
      rect: { x: cRect.right - 36, y: cRect.top + 8, width: 32, height: Math.max(120, cRect.height - 16) },
      label: count === 0 ? 'Dock Right · Col 1' : 'Dock Right · + New Col',
    };
  }

  // 5. Not over any dock/toolbar/edge -> release floats toolbar at cursor
  return null;
}

export const ToolbarFrame: React.FC<ToolbarFrameProps> = ({
  state,
  onUpdate,
  onResetToolbar,
  onMoveToTrack,
  onMoveWithinTrack,
  onDragStateChange,
  onCommitToolbarDrag,
  trackIndex = 0,
  trackCount = 1,
  orderIndex = 0,
  orderCount = 1,
  isDraggingThis = false,
  zIndex = 70,
  onFocus,
  items,
  customBody,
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
  const suppressNextClickRef = useRef(false);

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

  const openMenuAtAnchor = (el: HTMLElement) => {
    const rect = el.getBoundingClientRect();
    const vw = typeof window !== 'undefined' ? window.innerWidth : 1440;
    const vh = typeof window !== 'undefined' ? window.innerHeight : 900;
    setMenuPos({
      x: Math.max(8, Math.min(rect.left, vw - 252)),
      y: Math.max(8, Math.min(rect.bottom + 6, vh - 420)),
    });
    setMenuOpen(true);
  };

  const toggleMenu = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    if (suppressNextClickRef.current) {
      suppressNextClickRef.current = false;
      return;
    }
    if (menuOpen) {
      setMenuOpen(false);
      return;
    }
    openMenuAtAnchor(e.currentTarget);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLElement>) => {
    if (e.button !== 0) return;
    onFocus?.();
    const clickedBtn = (e.target as HTMLElement).closest('button');
    const isMenuButton = clickedBtn === menuBtnRef.current;

    // Clicking/dragging directly on the '...' button BOTH opens menu on click AND drags on move!
    if (clickedBtn && !isMenuButton) return;

    e.stopPropagation();
    const startX = e.clientX;
    const startY = e.clientY;
    const origFloatX = state.floatingX;
    const origFloatY = state.floatingY;
    let moved = false;
    let latestTarget: ToolbarDropTarget | null = null;
    let cancelled = false;

    const cleanup = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onCancel);
      window.removeEventListener('keydown', onKeyDown);
      onDragStateChange?.(null);
    };

    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') {
        cancelled = true;
        cleanup();
      }
    };

    const onCancel = () => {
      cancelled = true;
      cleanup();
    };

    const onMove = (ev: PointerEvent) => {
      if (state.locked) return;
      const dx = ev.clientX - startX;
      const dy = ev.clientY - startY;
      if (!moved && Math.hypot(dx, dy) < 6) return;
      if (!moved) {
        moved = true;
        setMenuOpen(false);
      }
      // Move floating toolbars smoothly in real time across the entire full screen!
      if (isFloating) {
        const pos = clampFullScreenToolbarPos(origFloatX + dx, origFloatY + dy);
        onUpdate(state.id, { floatingX: pos.x, floatingY: pos.y });
      }
      latestTarget = resolveToolbarDropTarget(ev.clientX, ev.clientY, state.id);
      onDragStateChange?.({
        sourceId: state.id,
        x: ev.clientX,
        y: ev.clientY,
        target: latestTarget,
      });
    };

    const onUp = (ev: PointerEvent) => {
      cleanup();
      if (cancelled) return;

      if (isMenuButton) {
        suppressNextClickRef.current = true;
        if (!moved) {
          if (menuOpen) setMenuOpen(false);
          else if (menuBtnRef.current) openMenuAtAnchor(menuBtnRef.current);
          return;
        }
      }

      if (!moved || state.locked) return;

      const finalTarget = resolveToolbarDropTarget(ev.clientX, ev.clientY, state.id) ?? latestTarget;
      if (onCommitToolbarDrag) {
        onCommitToolbarDrag(state.id, finalTarget, { x: ev.clientX, y: ev.clientY });
      } else if (finalTarget) {
        onUpdate(state.id, {
          dock: finalTarget.dock,
          orientation: isHorizontalDock(finalTarget.dock) ? 'horizontal' : 'vertical',
          track: finalTarget.track,
        });
      } else {
        const pos = isFloating
          ? clampFullScreenToolbarPos(origFloatX + (ev.clientX - startX), origFloatY + (ev.clientY - startY))
          : clampFullScreenToolbarPos(ev.clientX - 24, ev.clientY - 14);
        onUpdate(state.id, { dock: 'floating', floatingX: pos.x, floatingY: pos.y });
      }
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onCancel);
    window.addEventListener('keydown', onKeyDown);
  };

  if (!state.visible) return null;

  const floatingStyle: React.CSSProperties | undefined = isFloating
    ? {
        position: 'fixed',
        left: `${state.floatingX}px`,
        top: `${state.floatingY}px`,
        zIndex: isDraggingThis ? 105 : zIndex,
        maxWidth: 'calc(100vw - 8px)',
        maxHeight: 'calc(100vh - 8px)',
      }
    : undefined;

  const containerClasses = [
    'pm-toolbar select-none border border-[var(--ws-border)] bg-[var(--ws-surface)] text-[var(--ws-text)] w-fit transition-opacity',
    isFloating ? 'rounded-md shadow-2xl border-[var(--ws-border-strong)]' : 'rounded-xs shrink-0 max-w-full',
    isHoriz ? 'flex flex-row items-center' : 'flex flex-col items-center',
    isFloating
      ? 'overflow-auto'
      : isHoriz
        ? 'overflow-x-auto overflow-y-hidden [scrollbar-width:none] [&::-webkit-scrollbar]:hidden'
        : 'overflow-y-auto overflow-x-hidden [scrollbar-width:none] [&::-webkit-scrollbar]:hidden',
    state.locked ? 'ring-1 ring-inset ring-amber-500/35' : '',
    isDraggingThis && !isFloating ? 'opacity-35 ring-1 ring-sky-400' : '',
    isDraggingThis && isFloating ? 'ring-2 ring-sky-400/80' : '',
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
      data-toolbar-track-index={trackIndex}
      data-toolbar-order-index={orderIndex}
      data-toolbar-locked={state.locked ? 'true' : 'false'}
      data-toolbar-icon-size={state.iconSize}
      style={floatingStyle}
      onPointerDown={() => {
        if (isFloating) onFocus?.();
      }}
      className={containerClasses}
    >
      {/* Single Clean Toolbar Handle: Click for Options, Drag to ANY Row, Column, or Float */}
      <div
        onPointerDown={handlePointerDown}
        title={
          state.locked
            ? `${meta.label} (${meta.shortcut}) — Locked`
            : `Click for options or drag to dock ${meta.label} into any row/column`
        }
        className={[
          'shrink-0 flex items-center justify-center border-[var(--ws-border)] bg-[var(--ws-header)]',
          isHoriz
            ? 'flex-row px-1 py-1 border-r h-full self-stretch'
            : 'flex-col py-1 px-0.5 border-b w-full',
          state.locked ? 'cursor-default' : 'cursor-grab active:cursor-grabbing',
        ].join(' ')}
      >
        <button
          ref={menuBtnRef}
          type="button"
          aria-label={`${meta.label} Options`}
          aria-expanded={menuOpen}
          title={
            state.locked
              ? `${meta.label} Options (${meta.shortcut}) — Locked`
              : `${meta.label} Options · Drag to move/dock (${meta.shortcut})`
          }
          onClick={toggleMenu}
          className={`w-4 h-4 flex items-center justify-center rounded-xs transition-colors ${
            state.locked
              ? 'text-amber-400/90 hover:bg-amber-500/15'
              : 'text-[var(--ws-muted)] hover:text-[var(--ws-text)] hover:bg-[var(--ws-hover)]'
          } ${state.locked ? 'cursor-pointer' : 'cursor-grab active:cursor-grabbing'}`}
        >
          <span
            aria-hidden="true"
            data-grip-line="true"
            className={`block rounded-full bg-current transition-all ${
              isHoriz ? 'w-[2px] h-4' : 'w-4 h-[2px]'
            }`}
          />
        </button>
      </div>

      {/* Action Buttons or Custom Body */}
      {customBody ? (
        customBody
      ) : (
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
              <motion.button
                key={item.id}
                type="button"
                whileTap={item.disabled ? undefined : { scale: 0.9 }}
                transition={{ type: 'spring', stiffness: 520, damping: 32 }}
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
              </motion.button>
            );
          })}
          {customFooter}
        </div>
      )}

      {/* Toolbar Options Popover (all 7 features cleanly organized) */}
      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {menuOpen && (
              <motion.div
                key="toolbar-options-menu"
                ref={menuRef}
                role="menu"
                aria-label={`${meta.label} Settings`}
                initial={{ opacity: 0, scale: 0.95, y: -4 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.96, y: -4 }}
                transition={{ type: 'spring', stiffness: 460, damping: 34, mass: 0.65 }}
                style={{ left: `${menuPos.x}px`, top: `${menuPos.y}px`, transformOrigin: 'top left' }}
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
            <div className="grid grid-cols-3 gap-1">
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
                  role="menuitem"
                  disabled={state.locked}
                  onClick={() => {
                    if (dock === 'floating') {
                      const pos = clampToolbarFloatPos(state.floatingX, state.floatingY);
                      onUpdate(state.id, { dock: 'floating', floatingX: pos.x, floatingY: pos.y });
                    } else if (onMoveToTrack) {
                      onMoveToTrack(state.id, dock, 0, false);
                    } else {
                      onUpdate(state.id, {
                        dock,
                        orientation: isHorizontalDock(dock) ? 'horizontal' : 'vertical',
                      });
                    }
                    setMenuOpen(false);
                  }}
                  className={`px-1.5 py-1 rounded-xs flex items-center justify-center gap-1 text-[11px] border transition-colors disabled:opacity-35 ${
                    state.dock === dock
                      ? 'bg-sky-500/20 border-sky-500/60 text-sky-400 font-medium'
                      : 'border-[var(--ws-border)] hover:bg-[var(--ws-hover)]'
                  }`}
                >
                  <Icon className="w-3 h-3 shrink-0" />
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

          {/* Row / Column Track Placement (share any row or column) */}
          {!isFloating && (
            <div className="space-y-1">
              <div className="text-[11px] text-[var(--ws-muted)]">
                {isHorizontalDock(state.dock)
                  ? 'Row (share horizontally)'
                  : 'Column (stack vertically)'}
              </div>
              <div className="flex flex-wrap gap-1">
                {Array.from({ length: Math.max(1, trackCount) }, (_, idx) => (
                  <button
                    key={idx}
                    type="button"
                    role="menuitem"
                    disabled={state.locked}
                    onClick={() => {
                      if (onMoveToTrack) {
                        onMoveToTrack(state.id, state.dock as WToolbarDockedZone, idx, false);
                      } else {
                        onUpdate(state.id, { track: idx });
                      }
                      setMenuOpen(false);
                    }}
                    className={`px-2 py-0.5 rounded-xs text-[11px] border transition-colors disabled:opacity-35 ${
                      trackIndex === idx
                        ? 'bg-sky-500/20 border-sky-500/60 text-sky-400 font-medium'
                        : 'border-[var(--ws-border)] hover:bg-[var(--ws-hover)]'
                    }`}
                  >
                    {isHorizontalDock(state.dock) ? `Row ${idx + 1}` : `Col ${idx + 1}`}
                  </button>
                ))}
                <button
                  type="button"
                  role="menuitem"
                  disabled={state.locked}
                  onClick={() => {
                    if (onMoveToTrack) {
                      onMoveToTrack(state.id, state.dock as WToolbarDockedZone, trackCount, true);
                    } else {
                      onUpdate(state.id, { track: trackCount });
                    }
                    setMenuOpen(false);
                  }}
                  className="px-2 py-0.5 rounded-xs text-[11px] border border-[var(--ws-border)] hover:bg-[var(--ws-hover)] disabled:opacity-35"
                >
                  {isHorizontalDock(state.dock) ? '+ New Row' : '+ New Col'}
                </button>
              </div>
              {orderCount > 1 && onMoveWithinTrack && (
                <div className="grid grid-cols-2 gap-1 pt-1">
                  <button
                    type="button"
                    role="menuitem"
                    disabled={state.locked || orderIndex <= 0}
                    onClick={() => onMoveWithinTrack(state.id, -1)}
                    className="px-2 py-1 rounded-xs text-[11px] border border-[var(--ws-border)] hover:bg-[var(--ws-hover)] flex items-center justify-center gap-1 disabled:opacity-35"
                  >
                    {isHorizontalDock(state.dock) ? (
                      <>
                        <ArrowLeft className="w-3 h-3" />
                        <span>Move Left</span>
                      </>
                    ) : (
                      <>
                        <ArrowUp className="w-3 h-3" />
                        <span>Move Up</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    disabled={state.locked || orderIndex >= orderCount - 1}
                    onClick={() => onMoveWithinTrack(state.id, 1)}
                    className="px-2 py-1 rounded-xs text-[11px] border border-[var(--ws-border)] hover:bg-[var(--ws-hover)] flex items-center justify-center gap-1 disabled:opacity-35"
                  >
                    {isHorizontalDock(state.dock) ? (
                      <>
                        <span>Move Right</span>
                        <ArrowRight className="w-3 h-3" />
                      </>
                    ) : (
                      <>
                        <span>Move Down</span>
                        <ArrowDown className="w-3 h-3" />
                      </>
                    )}
                  </button>
                </div>
              )}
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
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}
    </div>
  );
};

interface StudioToolbarRendererProps {
  state: WToolbarState;
  onUpdate: (id: WToolbarId, patch: Partial<WToolbarState>) => void;
  onResetToolbar: (id: WToolbarId) => void;
  onMoveToTrack?: (id: WToolbarId, dock: WToolbarDockedZone, track: number, createNewTrack?: boolean) => void;
  onMoveWithinTrack?: (id: WToolbarId, delta: -1 | 1) => void;
  onDragStateChange?: (drag: ActiveToolbarDrag | null) => void;
  onCommitToolbarDrag?: (
    sourceId: WToolbarId,
    target: ToolbarDropTarget | null,
    cursor: { x: number; y: number }
  ) => void;
  trackIndex?: number;
  trackCount?: number;
  orderIndex?: number;
  orderCount?: number;
  isDraggingThis?: boolean;
  zIndex?: number;
  onFocus?: () => void;
}

export const StudioToolbarRenderer: React.FC<StudioToolbarRendererProps> = ({
  state,
  onUpdate,
  onResetToolbar,
  onMoveToTrack,
  onMoveWithinTrack,
  onDragStateChange,
  onCommitToolbarDrag,
  trackIndex,
  trackCount,
  orderIndex,
  orderCount,
  isDraggingThis,
  zIndex,
  onFocus,
}) => {
  const ed = useEditor();
  const activeTool = ed.activeTool;
  const setTool = (tool: ToolId) => ed.setActiveTool(tool);
  const activeDoc = ed.activeDoc;
  const metrics = getWToolbarIconMetrics(state.iconSize);

  const sharedFrameProps = {
    state,
    onUpdate,
    onResetToolbar,
    onMoveToTrack,
    onMoveWithinTrack,
    onDragStateChange,
    onCommitToolbarDrag,
    trackIndex,
    trackCount,
    orderIndex,
    orderCount,
    isDraggingThis,
    zIndex,
    onFocus,
  };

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
      { id: 'save-as', label: 'Save As (.pmd)', shortcut: 'Ctrl+Shift+S', icon: FilePlus2, disabled: !activeDoc, onClick: () => openUniversalSaveDialog('pmd') },
      { id: 'undo', label: 'Undo', shortcut: 'Ctrl+Z', icon: Undo2, disabled: !ed.canUndo, onClick: () => ed.undo() },
      { id: 'redo', label: 'Redo', shortcut: 'Ctrl+Shift+Z', icon: Redo2, disabled: !ed.canRedo, onClick: () => ed.redo() },
      { id: 'copy', label: 'Copy', shortcut: 'Ctrl+C', icon: ClipboardCopy, disabled: !activeDoc, onClick: () => void ed.copySelectionToClipboard() },
      { id: 'paste', label: 'Paste', shortcut: 'Ctrl+V', icon: ClipboardPaste, disabled: !activeDoc, onClick: () => void ed.pasteClipboard() },
      { id: 'zoom-in', label: 'Zoom In', shortcut: 'Ctrl++', icon: ZoomIn, disabled: !activeDoc, onClick: () => ed.setZoom(Math.min(8, Number((ed.zoom * 1.25).toFixed(2)))) },
      { id: 'zoom-out', label: 'Zoom Out', shortcut: 'Ctrl+-', icon: ZoomOut, disabled: !activeDoc, onClick: () => ed.setZoom(Math.max(0.1, Number((ed.zoom / 1.25).toFixed(2)))) },
      { id: 'fit', label: 'Fit to Screen', shortcut: 'Ctrl+0', icon: Maximize2, disabled: !activeDoc, onClick: () => { ed.setZoom(1); ed.setPan({ x: 0, y: 0 }); } },
      { id: 'actual', label: 'Actual Size (100%)', shortcut: 'Ctrl+1', icon: Scan, disabled: !activeDoc, onClick: () => ed.setZoom(1) },
      { id: 'rulers', label: 'Toggle Rulers', shortcut: 'Ctrl+R', icon: Ruler, active: ed.showRulers, onClick: () => ed.setShowRulers(!ed.showRulers) },
      { id: 'grid', label: 'Toggle Grid', shortcut: "Ctrl+'", icon: Grid3x3, active: ed.showGrid, onClick: () => ed.setShowGrid(!ed.showGrid) },
      {
        id: 'split',
        label: 'Preview / Split Compare',
        shortcut: '\\',
        icon: Columns2,
        active: ed.comparisonMode === 'split',
        disabled: !activeDoc,
        onClick: () => ed.setComparisonMode(ed.comparisonMode === 'split' ? 'none' : 'split'),
      },
      { id: 'export', label: 'Export', shortcut: 'Ctrl+E', icon: Download, disabled: !activeDoc, onClick: () => ed.setExportModalOpen(true) },
    ];
    return <ToolbarFrame {...sharedFrameProps} items={items} />;
  }

  if (state.id === 'options') {
    return (
      <ToolbarFrame
        {...sharedFrameProps}
        items={[]}
        customBody={<ToolOptionsBarBody isVertical={state.orientation === 'vertical'} />}
      />
    );
  }

  if (state.id === 'tools') {
    return (
      <ToolbarFrame
        {...sharedFrameProps}
        items={[]}
        customBody={<PhotoshopToolsPaletteBody state={state} />}
      />
    );
  }

  if (state.id === 'modify') {
    const t = activeDoc?.transform;
    const selectedId = activeDoc?.selectedLayerId;
    const items: ToolbarActionItem[] = [
      { id: 'auto', label: 'Auto Enhance', shortcut: 'A', icon: Sparkles, disabled: !activeDoc, onClick: () => void ed.runAutoEnhance('balanced') },
      { id: 'transform', label: 'Scale / Free Transform', shortcut: 'Ctrl+T', icon: MousePointer2, active: ed.freeTransformActive, disabled: !activeDoc, onClick: () => ed.setFreeTransformActive(!ed.freeTransformActive) },
      { id: 'resize', label: 'Resize Image', icon: Maximize2, disabled: !activeDoc, onClick: () => ed.setImageSizeModalOpen(true) },
      { id: 'warp', label: 'Skew / Distort / Warp', icon: Grid3x3, disabled: !activeDoc, onClick: () => ed.setMeshWarpModalOpen(true) },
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
      { id: 'dist-h', label: 'Distribute Horizontally', icon: Columns2, disabled: !activeDoc, onClick: () => ed.alignSelectedLayers('dist-h') },
      { id: 'dist-v', label: 'Distribute Vertically', icon: Rows2, disabled: !activeDoc, onClick: () => ed.alignSelectedLayers('dist-v') },
      { id: 'dup', label: 'Duplicate Layer', shortcut: 'Ctrl+J', icon: Copy, disabled: !selectedId, onClick: () => selectedId && ed.duplicateLayer(selectedId) },
      { id: 'grp', label: 'Group Layer', shortcut: 'Ctrl+G', icon: FolderPlus, disabled: !activeDoc, onClick: () => ed.groupSelectedLayer() },
      { id: 'del', label: 'Delete Layer', icon: Trash2, danger: true, disabled: !selectedId || (activeDoc?.layers.length ?? 0) <= 1, onClick: () => selectedId && ed.deleteLayer(selectedId) },
    ];
    return <ToolbarFrame {...sharedFrameProps} items={items} />;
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
          ed.addLayer('text', { name: 'Markup Text', parentId, textContent: 'Note', textColor: '#38bdf8' });
        },
      },
      {
        id: 'arrow',
        label: 'Arrow / Leader',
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
        id: 'cloud',
        label: 'Revision Cloud',
        icon: Cloud,
        disabled: !activeDoc,
        onClick: () => {
          const parentId = ensureAnnotationLayer();
          ed.addLayer('shape', { name: 'Revision Cloud', parentId, shapeKind: 'circle', width: 0.24, height: 0.16, fillColor: 'transparent', strokeColor: '#a855f7' });
        },
      },
      {
        id: 'callout',
        label: 'Comment Callout',
        icon: MessageSquare,
        active: activeTool === 'note',
        onClick: () => setTool('note'),
      },
      {
        id: 'freehand',
        label: 'Freehand Mark',
        icon: PenTool,
        active: activeTool === 'freeform-pen',
        onClick: () => setTool('freeform-pen'),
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
        id: 'dim',
        label: 'Dimension Label',
        icon: Maximize2,
        disabled: !activeDoc,
        onClick: () => {
          const parentId = ensureAnnotationLayer();
          ed.addLayer('text', { name: 'Dimension', parentId, textContent: `${activeDoc?.width ?? 0} × ${activeDoc?.height ?? 0} px`, textColor: '#f59e0b' });
        },
      },
      {
        id: 'measure',
        label: 'Measure / Ruler Tool',
        icon: Ruler,
        active: activeTool === 'ruler',
        onClick: () => setTool('ruler'),
      },
      {
        id: 'marker',
        label: 'Number Marker',
        icon: Hash,
        active: activeTool === 'count',
        onClick: () => setTool('count'),
      },
      {
        id: 'symbol',
        label: 'Symbol Stamp',
        icon: Star,
        disabled: !activeDoc,
        onClick: () => {
          const parentId = ensureAnnotationLayer();
          ed.addLayer('text', { name: 'Symbol Marker', parentId, textContent: '★', textColor: '#facc15' });
        },
      },
    ];
    return <ToolbarFrame {...sharedFrameProps} items={items} />;
  }

  if (state.id === 'selection') {
    const hasSel = Boolean(ed.selection);
    const items: ToolbarActionItem[] = [
      {
        id: 'sel-all',
        label: 'Select All',
        shortcut: 'Ctrl+A',
        icon: SquareDashed,
        disabled: !activeDoc,
        onClick: () => ed.setSelection({ x: 0, y: 0, width: 1, height: 1, shape: 'rect' }),
      },
      {
        id: 'sel-deselect',
        label: 'Deselect',
        shortcut: 'Ctrl+D',
        icon: Ban,
        disabled: !hasSel,
        onClick: () => ed.setSelection(null),
      },
      {
        id: 'sel-reselect',
        label: 'Reselect',
        shortcut: 'Ctrl+Shift+D',
        icon: RotateCcw,
        disabled: !ed.lastSelection,
        onClick: () => ed.reselectLastSelection(),
      },
      {
        id: 'sel-invert',
        label: 'Invert Selection',
        shortcut: 'Ctrl+Shift+I',
        icon: FlipHorizontal2,
        disabled: !hasSel,
        onClick: () => ed.invertActiveSelection(),
      },
      {
        id: 'sel-subject',
        label: 'Select Subject',
        icon: Sparkles,
        disabled: !activeDoc,
        onClick: () => void ed.performAiVisionSubjectMask(),
      },
      {
        id: 'sel-color-range',
        label: 'Color Range…',
        icon: Palette,
        disabled: !activeDoc,
        onClick: () => ed.setColorRangeModalOpen(true),
      },
      {
        id: 'sel-and-mask',
        label: 'Select & Mask…',
        icon: Scan,
        disabled: !activeDoc,
        onClick: () => ed.setSelectAndMaskModalOpen(true),
      },
      {
        id: 'sel-expand',
        label: 'Expand Selection (+4px)',
        icon: Expand,
        disabled: !hasSel,
        onClick: () => ed.modifyActiveSelection(4),
      },
      {
        id: 'sel-contract',
        label: 'Contract Selection (-4px)',
        icon: Shrink,
        disabled: !hasSel,
        onClick: () => ed.modifyActiveSelection(-4),
      },
      {
        id: 'sel-fill',
        label: 'Fill Selection',
        icon: PaintBucketIcon,
        disabled: !hasSel,
        onClick: () => void ed.fillSelectionArea(ed.brushColor),
      },
      {
        id: 'sel-stroke',
        label: 'Stroke Selection',
        icon: Square,
        disabled: !hasSel,
        onClick: () => void ed.strokeSelectionBorder(ed.brushColor, 2),
      },
      {
        id: 'sel-clear',
        label: 'Clear Selected Pixels',
        shortcut: 'Del',
        icon: Scissors,
        danger: true,
        disabled: !hasSel,
        onClick: () => void ed.clearSelectionPixels(),
      },
      {
        id: 'sel-rmbg',
        label: 'Remove Background',
        icon: ImageMinus,
        disabled: !activeDoc,
        onClick: () => void ed.performBackgroundRemoval(),
      },
      {
        id: 'sel-qmask',
        label: 'Quick Mask Mode',
        shortcut: 'Q',
        icon: ShieldCheck,
        active: ed.quickMaskMode,
        onClick: () => ed.setQuickMaskMode(!ed.quickMaskMode),
      },
    ];
    return <ToolbarFrame {...sharedFrameProps} items={items} />;
  }

  if (state.id === 'layers') {
    const selectedId = activeDoc?.selectedLayerId;
    const selectedLayer = activeDoc?.layers.find((l) => l.id === selectedId) ?? null;
    const isHoriz = state.orientation === 'horizontal';
    const items: ToolbarActionItem[] = [
      { id: 'lay-new', label: 'New Paint Layer', icon: PlusSquare, disabled: !activeDoc, onClick: () => ed.addLayer('paint') },
      { id: 'lay-group', label: 'New Layer Group', shortcut: 'Ctrl+G', icon: Group, disabled: !activeDoc, onClick: () => ed.groupSelectedLayer() },
      { id: 'lay-adj', label: 'Add Curves Adjustment Layer', icon: SlidersHorizontal, disabled: !activeDoc, onClick: () => ed.addAdjustmentLayerPreset('curves') },
      { id: 'lay-mask', label: 'Toggle Layer Mask', icon: Scan, disabled: !selectedId, active: Boolean(selectedLayer?.hasMask), onClick: () => selectedId && ed.toggleLayerMask(selectedId) },
      { id: 'lay-invmask', label: 'Invert Layer Mask', icon: FlipVertical2, disabled: !selectedLayer?.hasMask, onClick: () => void ed.invertLayerMask(selectedId ?? undefined) },
      { id: 'lay-clip', label: 'Toggle Clipping Mask', icon: Link2, disabled: !selectedId, active: Boolean(selectedLayer?.clippingMask), onClick: () => selectedId && ed.toggleClippingMask(selectedId) },
      { id: 'lay-smart', label: 'Convert to Smart Object', icon: Layers, disabled: !selectedId, onClick: () => selectedId && ed.convertLayerToSmartObject(selectedId) },
      { id: 'lay-mergedown', label: 'Merge Down', shortcut: 'Ctrl+E', icon: FoldVertical, disabled: !selectedId, onClick: () => selectedId && void ed.mergeDownLayer(selectedId) },
      { id: 'lay-stamp', label: 'Stamp Visible Layer', shortcut: 'Ctrl+Alt+Shift+E', icon: Stamp, disabled: !activeDoc, onClick: () => void ed.stampVisibleLayer() },
      { id: 'lay-dup', label: 'Duplicate Layer', shortcut: 'Ctrl+J', icon: Copy, disabled: !selectedId, onClick: () => selectedId && ed.duplicateLayer(selectedId) },
      { id: 'lay-vis', label: 'Toggle Layer Visibility', icon: selectedLayer?.visible === false ? EyeOff : Eye, disabled: !selectedId, onClick: () => selectedId && ed.toggleLayerVisibility(selectedId) },
      { id: 'lay-lock', label: 'Toggle Layer Lock', icon: selectedLayer?.locked ? Lock : Unlock, disabled: !selectedId, active: Boolean(selectedLayer?.locked), onClick: () => selectedId && ed.toggleLayerLock(selectedId) },
      { id: 'lay-up', label: 'Move Layer Up', icon: ArrowUp, disabled: !selectedId, onClick: () => selectedId && ed.arrangeActiveLayer('forward', selectedId) },
      { id: 'lay-down', label: 'Move Layer Down', icon: ArrowDown, disabled: !selectedId, onClick: () => selectedId && ed.arrangeActiveLayer('backward', selectedId) },
      { id: 'lay-del', label: 'Delete Layer', icon: Trash2, danger: true, disabled: !selectedId || (activeDoc?.layers.length ?? 0) <= 1, onClick: () => selectedId && ed.deleteLayer(selectedId) },
    ];
    const blendFooter = selectedLayer ? (
      <div
        className={`flex items-center gap-1 p-0.5 shrink-0 ${
          isHoriz ? 'flex-row border-l border-[var(--ws-border)] pl-1.5 ml-0.5' : 'flex-col border-t border-[var(--ws-border)] pt-1 mt-0.5 w-full'
        }`}
      >
        {isHoriz && (
          <select
            aria-label="Active Layer Blend Mode"
            value={selectedLayer.blendMode}
            onChange={(e) => ed.updateLayerProps(selectedLayer.id, { blendMode: e.target.value as BlendMode }, true)}
            className="h-6 px-1 rounded-xs border border-[var(--ws-border)] bg-[var(--ws-surface)] text-[10px] text-[var(--ws-text)] max-w-24"
          >
            {BLEND_MODE_OPTIONS.map((bm) => (
              <option key={bm.value} value={bm.value}>
                {bm.label}
              </option>
            ))}
          </select>
        )}
        <div className={`flex items-center gap-1 text-[10px] text-[var(--ws-muted)] ${isHoriz ? 'flex-row' : 'flex-col'}`}>
          {isHoriz && <span>Opacity:</span>}
          <NumericStepperInput
            ariaLabel="Active Layer Opacity"
            value={Math.round(selectedLayer.opacity)}
            min={0}
            max={100}
            step={1}
            unit="%"
            compact
            widthClass={isHoriz ? 'w-[64px]' : 'w-[54px]'}
            onChange={(val) => ed.updateLayerProps(selectedLayer.id, { opacity: val }, false)}
            onCommit={(val) => ed.updateLayerProps(selectedLayer.id, { opacity: val }, true)}
          />
        </div>
      </div>
    ) : null;
    return <ToolbarFrame {...sharedFrameProps} items={items} customFooter={blendFooter} />;
  }

  if (state.id === 'type-vector') {
    const items: ToolbarActionItem[] = [
      { id: 'tv-text', label: 'Horizontal Type Tool', shortcut: 'T', icon: Type, active: activeTool === 'text', onClick: () => setTool('text') },
      { id: 'tv-vtext', label: 'Vertical Type Tool', icon: Columns2, active: activeTool === 'vertical-text', onClick: () => setTool('vertical-text') },
      { id: 'tv-tmask', label: 'Horizontal Type Mask Tool', icon: Minus, active: activeTool === 'text-mask', onClick: () => setTool('text-mask') },
      { id: 'tv-vtmask', label: 'Vertical Type Mask Tool', icon: Rows2, active: activeTool === 'vertical-text-mask', onClick: () => setTool('vertical-text-mask') },
      { id: 'tv-pen', label: 'Pen Tool', shortcut: 'P', icon: PenTool, active: activeTool === 'pen', onClick: () => setTool('pen') },
      { id: 'tv-free-pen', label: 'Freeform Pen Tool', icon: Spline, active: activeTool === 'freeform-pen', onClick: () => setTool('freeform-pen') },
      { id: 'tv-curve-pen', label: 'Curvature Pen Tool', icon: Circle, active: activeTool === 'curvature-pen', onClick: () => setTool('curvature-pen') },
      { id: 'tv-add-anchor', label: 'Add Anchor Point Tool', icon: PlusCircle, active: activeTool === 'add-anchor', onClick: () => setTool('add-anchor') },
      { id: 'tv-del-anchor', label: 'Delete Anchor Point Tool', icon: MinusCircle, active: activeTool === 'delete-anchor', onClick: () => setTool('delete-anchor') },
      { id: 'tv-conv-pt', label: 'Convert Point Tool', icon: CornerUpRight, active: activeTool === 'convert-point', onClick: () => setTool('convert-point') },
      { id: 'tv-path-sel', label: 'Path Selection Tool', shortcut: 'A', icon: MousePointer2, active: activeTool === 'path-select', onClick: () => setTool('path-select') },
      { id: 'tv-dir-sel', label: 'Direct Selection Tool', shortcut: 'Shift+A', icon: Crosshair, active: activeTool === 'direct-select', onClick: () => setTool('direct-select') },
      { id: 'tv-rect', label: 'Rectangle Shape', shortcut: 'U', icon: Square, active: activeTool === 'shape' && ed.shapeKindChoice === 'rectangle', onClick: () => { ed.setShapeKindChoice('rectangle'); setTool('shape'); } },
      { id: 'tv-round', label: 'Rounded Rectangle Shape', icon: SquarePlus, active: activeTool === 'shape' && ed.shapeKindChoice === 'rounded', onClick: () => { ed.setShapeKindChoice('rounded'); setTool('shape'); } },
      { id: 'tv-ellipse', label: 'Ellipse Shape', icon: Circle, active: activeTool === 'shape' && ed.shapeKindChoice === 'circle', onClick: () => { ed.setShapeKindChoice('circle'); setTool('shape'); } },
      { id: 'tv-tri', label: 'Triangle Shape', icon: Triangle, active: activeTool === 'shape' && ed.shapeKindChoice === 'triangle', onClick: () => { ed.setShapeKindChoice('triangle'); setTool('shape'); } },
      { id: 'tv-poly', label: 'Polygon / Star Shape', icon: Star, active: activeTool === 'shape' && ed.shapeKindChoice === 'polygon', onClick: () => { ed.setShapeKindChoice('polygon'); setTool('shape'); } },
      { id: 'tv-line', label: 'Line Shape', icon: ArrowUpRight, active: activeTool === 'shape' && ed.shapeKindChoice === 'line', onClick: () => { ed.setShapeKindChoice('line'); setTool('shape'); } },
    ];
    return <ToolbarFrame {...sharedFrameProps} items={items} />;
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

  return <ToolbarFrame {...sharedFrameProps} items={colorItems} customFooter={swatchBox} />;
};

/**
 * Full Adobe Photoshop Tools Palette with:
 * - All 63 ToolId tools organized into 20 classic flyout slots
 * - Fixed Dodge / Burn / Sponge sub-modes
 * - Flyout popover via right-click, long-press, corner triangle, or clicking active multi-tool slot
 * - Classic 1-Column / 2-Column toggle when vertical
 */
const PhotoshopToolsPaletteBody: React.FC<{ state: WToolbarState }> = ({ state }) => {
  const ed = useEditor();
  const metrics = getWToolbarIconMetrics(state.iconSize);
  const isHoriz = state.orientation === 'horizontal';
  const twoCol = !isHoriz && ed.twoColumnToolbar;

  const [slotSelections, setSlotSelections] = useState<Record<string, string>>(() => getDefaultSlotSelections());
  const [flyout, setFlyout] = useState<{ slot: PhotoshopToolSlot; x: number; y: number } | null>(null);
  const flyoutRef = useRef<HTMLDivElement | null>(null);
  const longPressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Sync displayed slot icon when activeTool / dodgeBurnMode changes via shortcut or menu
  useEffect(() => {
    const match = findToolSlotMatch(ed.activeTool, ed.dodgeBurnMode);
    if (!match) return;
    setSlotSelections((prev) =>
      prev[match.slot.slotId] === match.item.id ? prev : { ...prev, [match.slot.slotId]: match.item.id }
    );
  }, [ed.activeTool, ed.dodgeBurnMode]);

  useEffect(() => {
    if (!flyout) return;
    const onDown = (e: MouseEvent) => {
      if (flyoutRef.current?.contains(e.target as Node)) return;
      setFlyout(null);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setFlyout(null);
    };
    window.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [flyout]);

  const activateToolItem = (slot: PhotoshopToolSlot, item: PhotoshopToolItem) => {
    setSlotSelections((prev) => ({ ...prev, [slot.slotId]: item.id }));
    if (item.dodgeBurnMode) {
      ed.setDodgeBurnMode(item.dodgeBurnMode);
    }
    ed.setActiveTool(item.toolId);
    setFlyout(null);
  };

  const openFlyoutForSlot = (slot: PhotoshopToolSlot, anchorEl: HTMLElement) => {
    if (slot.items.length <= 1) return;
    const rect = anchorEl.getBoundingClientRect();
    const vw = typeof window !== 'undefined' ? window.innerWidth : 1440;
    const vh = typeof window !== 'undefined' ? window.innerHeight : 900;
    const estH = Math.min(340, slot.items.length * 32 + 30);
    const x = isHoriz ? Math.max(8, Math.min(rect.left, vw - 224)) : Math.max(8, Math.min(rect.right + 4, vw - 224));
    const y = isHoriz ? Math.max(8, Math.min(rect.bottom + 4, vh - estH)) : Math.max(8, Math.min(rect.top, vh - estH));
    setFlyout({ slot, x, y });
  };

  const isItemActive = (item: PhotoshopToolItem): boolean => {
    if (ed.activeTool !== item.toolId) return false;
    if (item.toolId === 'dodge-burn') return ed.dodgeBurnMode === item.dodgeBurnMode;
    return true;
  };

  return (
    <>
      <div
        className={[
          'p-0.5',
          metrics.gapClass,
          isHoriz
            ? 'flex flex-row flex-nowrap items-center'
            : twoCol
              ? 'grid grid-cols-2 place-items-center'
              : 'flex flex-col flex-nowrap items-center',
        ].join(' ')}
      >
        {!isHoriz && (
          <button
            type="button"
            aria-label={twoCol ? 'Switch to Single-Column Tools' : 'Switch to Two-Column Tools'}
            title={twoCol ? 'Single Column' : 'Two Columns'}
            onClick={() => ed.setTwoColumnToolbar(!ed.twoColumnToolbar)}
            className={[
              twoCol ? 'col-span-2 w-full h-4' : 'w-6 h-4',
              'rounded-xs flex items-center justify-center text-[var(--ws-muted)] hover:text-[var(--ws-text)] hover:bg-[var(--ws-hover)] transition-colors mb-0.5',
            ].join(' ')}
          >
            <ChevronsLeftRight className="w-3 h-3" />
          </button>
        )}

        {PHOTOSHOP_TOOL_SLOTS.map((slot) => {
          const selectedId = slotSelections[slot.slotId] ?? slot.defaultItemId;
          const activeSubItem = slot.items.find((i) => i.id === selectedId) ?? slot.items[0];
          const Icon = activeSubItem.icon;
          const isSlotActive = slot.items.some((i) => isItemActive(i));
          const hasFlyout = slot.items.length > 1;
          const title = hasFlyout
            ? `${activeSubItem.label}${activeSubItem.shortcut ? ` (${activeSubItem.shortcut})` : ''} — Right-click, hold, or Shift+Click to switch (${slot.items.length} tools)`
            : `${activeSubItem.label}${activeSubItem.shortcut ? ` (${activeSubItem.shortcut})` : ''}`;

          return (
            <React.Fragment key={slot.slotId}>
              {slot.separatorBefore && (
                <div
                  aria-hidden="true"
                  className={
                    twoCol && !isHoriz
                      ? 'col-span-2 h-px w-[82%] bg-[var(--ws-border)]/80 my-1 shrink-0'
                      : isHoriz
                        ? 'w-px h-4 bg-[var(--ws-border)] mx-0.5 shrink-0'
                        : 'h-px w-4 bg-[var(--ws-border)] my-0.5 shrink-0'
                  }
                />
              )}
              <div className="relative shrink-0">
                <button
                  type="button"
                  aria-label={activeSubItem.label}
                  aria-pressed={isSlotActive}
                  aria-haspopup={hasFlyout ? 'menu' : undefined}
                  aria-keyshortcuts={activeSubItem.shortcut}
                  data-tool-slot={slot.slotId}
                  title={title}
                  onClick={(e) => {
                    if (e.currentTarget.dataset.didLongPress === '1') {
                      e.currentTarget.dataset.didLongPress = '0';
                      return;
                    }
                    if (e.shiftKey && hasFlyout) {
                      const curIdx = slot.items.findIndex((i) => i.id === activeSubItem.id);
                      const nextItem = slot.items[(curIdx + 1) % slot.items.length];
                      activateToolItem(slot, nextItem);
                      return;
                    }
                    if (isSlotActive && hasFlyout) {
                      openFlyoutForSlot(slot, e.currentTarget);
                    } else {
                      activateToolItem(slot, activeSubItem);
                    }
                  }}
                  onContextMenu={(e) => {
                    if (!hasFlyout) return;
                    e.preventDefault();
                    openFlyoutForSlot(slot, e.currentTarget);
                  }}
                  onPointerDown={(e) => {
                    e.currentTarget.dataset.didLongPress = '0';
                    if (!hasFlyout || e.button !== 0) return;
                    const el = e.currentTarget;
                    if (longPressTimerRef.current) clearTimeout(longPressTimerRef.current);
                    longPressTimerRef.current = setTimeout(() => {
                      el.dataset.didLongPress = '1';
                      openFlyoutForSlot(slot, el);
                    }, 380);
                  }}
                  onPointerUp={() => {
                    if (longPressTimerRef.current) {
                      clearTimeout(longPressTimerRef.current);
                      longPressTimerRef.current = null;
                    }
                  }}
                  onPointerLeave={() => {
                    if (longPressTimerRef.current) {
                      clearTimeout(longPressTimerRef.current);
                      longPressTimerRef.current = null;
                    }
                  }}
                  className={[
                    metrics.buttonClass,
                    'rounded-xs flex items-center justify-center shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-sky-500',
                    isSlotActive
                      ? 'bg-sky-500 text-white shadow-sm'
                      : 'text-[var(--ws-text)] hover:bg-[var(--ws-hover)]',
                  ].join(' ')}
                >
                  <Icon className={metrics.iconClass} />
                </button>
                {hasFlyout && (
                  <span
                    role="button"
                    tabIndex={-1}
                    aria-label={`${slot.label} Flyout`}
                    onClick={(e) => {
                      e.stopPropagation();
                      const parentBtn = e.currentTarget.previousElementSibling as HTMLElement | null;
                      openFlyoutForSlot(slot, parentBtn ?? e.currentTarget);
                    }}
                    className={`absolute bottom-[1px] right-[1px] w-0 h-0 cursor-pointer border-l-[4px] border-l-transparent border-b-[4px] ${
                      isSlotActive ? 'border-b-white/90' : 'border-b-[var(--ws-muted)]'
                    }`}
                  />
                )}
              </div>
            </React.Fragment>
          );
        })}
      </div>

      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {flyout && (
              <motion.div
                key={`flyout-${flyout.slot.slotId}`}
                ref={flyoutRef}
                role="menu"
                aria-label={`${flyout.slot.label} Tools`}
                initial={{ opacity: 0, scale: 0.95, x: -4 }}
                animate={{ opacity: 1, scale: 1, x: 0 }}
                exit={{ opacity: 0, scale: 0.96, x: -4 }}
                transition={{ duration: 0.12 }}
                style={{ left: `${flyout.x}px`, top: `${flyout.y}px` }}
                onClick={(e) => e.stopPropagation()}
                className="fixed z-[170] min-w-[216px] rounded-md border border-[var(--ws-border-strong)] bg-[var(--ws-menu)] text-[var(--ws-text)] shadow-2xl p-1"
              >
                <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wide text-[var(--ws-muted)] border-b border-[var(--ws-border)] mb-0.5">
                  {flyout.slot.label}
                </div>
                {flyout.slot.items.map((item) => {
                  const SubIcon = item.icon;
                  const active = isItemActive(item);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      role="menuitem"
                      onClick={() => activateToolItem(flyout.slot, item)}
                      className={`w-full px-2 py-1.5 rounded-xs flex items-center gap-2 text-left text-[11px] transition-colors ${
                        active
                          ? 'bg-sky-500/20 text-sky-400 font-medium'
                          : 'hover:bg-[var(--ws-hover)] text-[var(--ws-text)]'
                      }`}
                    >
                      <SubIcon className="w-3.5 h-3.5 shrink-0" />
                      <span className="flex-1 truncate">{item.label}</span>
                      {item.shortcut && (
                        <span className="text-[10px] font-mono-nums text-[var(--ws-muted)] shrink-0">
                          {item.shortcut}
                        </span>
                      )}
                      {active && <Check className="w-3 h-3 text-sky-400 shrink-0" />}
                    </button>
                  );
                })}
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}
    </>
  );
};
