import React, { useEffect, useRef, useState } from 'react';
import {
  Columns2,
  ExternalLink,
  EyeOff,
  FolderPlus,
  GripVertical,
  Lock,
  Minus,
  MoreHorizontal,
  MoveHorizontal,
  PanelLeftOpen,
  PanelRightOpen,
  Pin,
  PinOff,
  RotateCcw,
  Rows2,
  Unlock,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { RightPanelTab } from '../types/editor';

const DOCK_SPRING = { type: 'spring' as const, stiffness: 420, damping: 36, mass: 0.72 };
const PANE_SPRING = { type: 'spring' as const, stiffness: 390, damping: 34, mass: 0.75 };
const BODY_SPRING = { type: 'spring' as const, stiffness: 440, damping: 38, mass: 0.65 };
const INSTANT_TRANSITION = { duration: 0 };
import {
  WDockConfig,
  WPanelGroupSlot,
  WPanelState,
  WPanelZone,
  WSplitDirection,
  W_PANEL_CATALOG,
  clampFloatingRect,
  getWPanelLabel,
} from './workspaceEngine';
import { renderStudioPanel } from './studioPanels';

export interface PanelHeaderMenuProps {
  panel: WPanelState;
  isSplitActive: boolean;
  splitDirection?: WSplitDirection;
  onUpdatePanel: (id: RightPanelTab, patch: Partial<WPanelState>) => void;
  onMovePanel: (id: RightPanelTab, zone: WPanelZone, slot?: WPanelGroupSlot) => void;
  onAddToTabGroup: (memberId: RightPanelTab, zone: WPanelZone, slot: WPanelGroupSlot) => void;
  onToggleSplit: (id: RightPanelTab) => void;
  onToggleSplitDir?: () => void;
  onClose: (id: RightPanelTab) => void;
  onResetSize: () => void;
  onResetLayout: () => void;
}

export const PanelHeaderControls: React.FC<PanelHeaderMenuProps> = ({
  panel,
  isSplitActive,
  splitDirection = 'vertical',
  onUpdatePanel,
  onMovePanel,
  onAddToTabGroup,
  onToggleSplit,
  onToggleSplitDir,
  onClose,
  onResetSize,
  onResetLayout,
}) => {
  const [menuOpen, setMenuOpen] = useState(false);
  const [tabGroupOpen, setTabGroupOpen] = useState(false);
  const [menuPos, setMenuPos] = useState({ x: 80, y: 80 });
  const btnRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const label = getWPanelLabel(panel.id);

  useEffect(() => {
    if (!menuOpen) {
      setTabGroupOpen(false);
      return;
    }
    const onDown = (e: MouseEvent) => {
      if (menuRef.current?.contains(e.target as Node)) return;
      if (btnRef.current?.contains(e.target as Node)) return;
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
      x: Math.max(8, Math.min(rect.right - 228, vw - 236)),
      y: Math.max(8, Math.min(rect.bottom + 4, vh - 420)),
    });
    setMenuOpen(true);
  };

  return (
    <div className="flex items-center gap-0.5 shrink-0">
      {/* 9. Lock indicator button when locked */}
      {panel.locked && (
        <button
          type="button"
          aria-label={`Unlock ${label} Position`}
          title={`${label} position is locked — click to unlock`}
          onClick={(e) => {
            e.stopPropagation();
            onUpdatePanel(panel.id, { locked: false });
          }}
          className="p-0.5 rounded-xs text-amber-400 hover:bg-amber-500/20"
        >
          <Lock className="w-3 h-3" />
        </button>
      )}

      {/* 3. Pin / Unpin */}
      <button
        type="button"
        aria-label={panel.pinned ? `Unpin ${label}` : `Pin ${label}`}
        aria-pressed={panel.pinned}
        title={panel.pinned ? `Unpin ${label} (Auto Hide)` : `Pin ${label} Open`}
        onClick={(e) => {
          e.stopPropagation();
          onUpdatePanel(panel.id, { pinned: !panel.pinned, autoHide: panel.pinned });
        }}
        className={`p-0.5 rounded-xs transition-colors ${
          panel.pinned
            ? 'text-sky-400 hover:bg-sky-500/15'
            : 'text-[var(--ws-muted)] hover:text-[var(--ws-text)] hover:bg-[var(--ws-hover)]'
        }`}
      >
        {panel.pinned ? <Pin className="w-3 h-3" /> : <PinOff className="w-3 h-3" />}
      </button>

      {/* Full 11-action Panel Menu */}
      <button
        ref={btnRef}
        type="button"
        aria-label={`${label} Panel Options`}
        aria-expanded={menuOpen}
        title={`${label} Options`}
        onClick={toggleMenu}
        className="p-0.5 rounded-xs text-[var(--ws-muted)] hover:text-[var(--ws-text)] hover:bg-[var(--ws-hover)] transition-colors"
      >
        <MoreHorizontal className="w-3 h-3" />
      </button>

      {/* 1. Close Button */}
      <button
        type="button"
        aria-label={`Close ${label}`}
        title={`Close ${label}`}
        onClick={(e) => {
          e.stopPropagation();
          onClose(panel.id);
        }}
        className="p-0.5 rounded-xs text-[var(--ws-muted)] hover:text-rose-400 hover:bg-rose-500/15 transition-colors"
      >
        <X className="w-3 h-3" />
      </button>

      {menuOpen && (
        <div
          ref={menuRef}
          role="menu"
          aria-label={`${label} Options Menu`}
          style={{ left: `${menuPos.x}px`, top: `${menuPos.y}px` }}
          onClick={(e) => e.stopPropagation()}
          className="fixed z-[170] w-56 rounded-md border border-[var(--ws-border-strong)] bg-[var(--ws-menu)] text-[var(--ws-text)] shadow-2xl p-1.5 text-[11px] space-y-0.5 select-none"
        >
          <div className="px-2 py-1 border-b border-[var(--ws-border)] flex items-center justify-between mb-1">
            <span className="font-semibold truncate">{label}</span>
            {panel.locked && <span className="text-[10px] font-medium text-amber-400">Locked</span>}
          </div>

          {/* 2. Auto Hide */}
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              onUpdatePanel(panel.id, { autoHide: !panel.autoHide, pinned: panel.autoHide });
              setMenuOpen(false);
            }}
            className="w-full px-2 py-1 rounded-xs flex items-center justify-between hover:bg-sky-500 hover:text-white transition-colors"
          >
            <span className="flex items-center gap-2">
              <EyeOff className="w-3 h-3" />
              <span>{panel.autoHide ? 'Disable Auto Hide' : 'Auto Hide'}</span>
            </span>
            {panel.autoHide && <span className="text-[10px] font-semibold">ON</span>}
          </button>

          {/* 3. Pin / Unpin */}
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              onUpdatePanel(panel.id, { pinned: !panel.pinned, autoHide: panel.pinned });
              setMenuOpen(false);
            }}
            className="w-full px-2 py-1 rounded-xs flex items-center gap-2 hover:bg-sky-500 hover:text-white transition-colors"
          >
            {panel.pinned ? <PinOff className="w-3 h-3" /> : <Pin className="w-3 h-3" />}
            <span>{panel.pinned ? 'Unpin Panel' : 'Pin Panel'}</span>
          </button>

          <div className="my-1 border-t border-[var(--ws-border)]" />

          {/* 4. Dock Left */}
          <button
            type="button"
            role="menuitem"
            disabled={panel.locked || (panel.zone === 'left' && panel.groupSlot === 'primary')}
            onClick={() => {
              onMovePanel(panel.id, 'left', 'primary');
              setMenuOpen(false);
            }}
            className="w-full px-2 py-1 rounded-xs flex items-center gap-2 hover:bg-sky-500 hover:text-white disabled:opacity-35 transition-colors"
          >
            <PanelLeftOpen className="w-3 h-3" />
            <span>Dock Left</span>
          </button>

          {/* 5. Dock Right */}
          <button
            type="button"
            role="menuitem"
            disabled={panel.locked || (panel.zone === 'right' && panel.groupSlot === 'primary')}
            onClick={() => {
              onMovePanel(panel.id, 'right', 'primary');
              setMenuOpen(false);
            }}
            className="w-full px-2 py-1 rounded-xs flex items-center gap-2 hover:bg-sky-500 hover:text-white disabled:opacity-35 transition-colors"
          >
            <PanelRightOpen className="w-3 h-3" />
            <span>Dock Right</span>
          </button>

          {/* 6. Float */}
          <button
            type="button"
            role="menuitem"
            disabled={panel.locked || panel.zone === 'floating'}
            onClick={() => {
              onMovePanel(panel.id, 'floating', 'primary');
              setMenuOpen(false);
            }}
            className="w-full px-2 py-1 rounded-xs flex items-center gap-2 hover:bg-sky-500 hover:text-white disabled:opacity-35 transition-colors"
          >
            <ExternalLink className="w-3 h-3" />
            <span>Float Panel</span>
          </button>

          {/* 7. Tab Group */}
          <button
            type="button"
            role="menuitem"
            disabled={panel.locked}
            onClick={() => setTabGroupOpen((v) => !v)}
            className="w-full px-2 py-1 rounded-xs flex items-center justify-between hover:bg-sky-500 hover:text-white disabled:opacity-35 transition-colors"
          >
            <span className="flex items-center gap-2">
              <FolderPlus className="w-3 h-3" />
              <span>Tab Group</span>
            </span>
            <span className="text-[10px] opacity-75">{tabGroupOpen ? '▾' : '▸'}</span>
          </button>

          {tabGroupOpen && (
            <div className="mx-1 p-1 rounded-xs border border-[var(--ws-border)] bg-black/20 max-h-40 overflow-y-auto space-y-0.5">
              <div className="px-1.5 py-0.5 text-[10px] text-[var(--ws-muted)]">Add panel to this group</div>
              {W_PANEL_CATALOG.filter((p) => p.id !== panel.id).map((p) => (
                <button
                  key={p.id}
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    const targetZone: WPanelZone = panel.zone === 'floating' ? 'right' : panel.zone;
                    onAddToTabGroup(p.id, targetZone, panel.groupSlot);
                    setMenuOpen(false);
                  }}
                  className="w-full px-2 py-0.5 rounded-xs text-left text-[11px] hover:bg-sky-500 hover:text-white"
                >
                  + {p.label}
                </button>
              ))}
            </div>
          )}

          {/* 8. Split Panel */}
          <button
            type="button"
            role="menuitem"
            disabled={panel.locked}
            onClick={() => {
              onToggleSplit(panel.id);
              setMenuOpen(false);
            }}
            className="w-full px-2 py-1 rounded-xs flex items-center gap-2 hover:bg-sky-500 hover:text-white disabled:opacity-35 transition-colors"
          >
            <Columns2 className="w-3 h-3" />
            <span>{isSplitActive ? 'Close Split Panel' : 'Split Panel'}</span>
          </button>

          {isSplitActive && onToggleSplitDir && panel.zone !== 'floating' && (
            <button
              type="button"
              role="menuitem"
              disabled={panel.locked}
              onClick={() => {
                onToggleSplitDir();
                setMenuOpen(false);
              }}
              className="w-full px-2 py-1 rounded-xs flex items-center gap-2 hover:bg-sky-500 hover:text-white disabled:opacity-35 transition-colors"
            >
              {splitDirection === 'vertical' ? <Columns2 className="w-3 h-3" /> : <Rows2 className="w-3 h-3" />}
              <span>{splitDirection === 'vertical' ? 'Split Side by Side' : 'Split Top / Bottom'}</span>
            </button>
          )}

          <div className="my-1 border-t border-[var(--ws-border)]" />

          {/* 9. Lock Position */}
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              onUpdatePanel(panel.id, { locked: !panel.locked });
              setMenuOpen(false);
            }}
            className="w-full px-2 py-1 rounded-xs flex items-center gap-2 hover:bg-sky-500 hover:text-white transition-colors"
          >
            {panel.locked ? <Unlock className="w-3 h-3" /> : <Lock className="w-3 h-3" />}
            <span>{panel.locked ? 'Unlock Position' : 'Lock Position'}</span>
          </button>

          {/* 10. Resize Reset */}
          <button
            type="button"
            role="menuitem"
            disabled={panel.locked}
            onClick={() => {
              onResetSize();
              setMenuOpen(false);
            }}
            className="w-full px-2 py-1 rounded-xs flex items-center gap-2 hover:bg-sky-500 hover:text-white disabled:opacity-35 transition-colors"
          >
            <MoveHorizontal className="w-3 h-3" />
            <span>{panel.locked ? 'Resize Locked' : 'Reset Panel Size'}</span>
          </button>

          <div className="my-1 border-t border-[var(--ws-border)]" />

          {/* 11. Reset Default Layout */}
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              onResetLayout();
              setMenuOpen(false);
            }}
            className="w-full px-2 py-1 rounded-xs flex items-center gap-2 hover:bg-sky-500 hover:text-white transition-colors"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Reset Default Layout</span>
          </button>

          {/* 1. Close Panel */}
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              onClose(panel.id);
              setMenuOpen(false);
            }}
            className="w-full px-2 py-1 rounded-xs flex items-center gap-2 text-rose-400 hover:bg-rose-600 hover:text-white transition-colors"
          >
            <X className="w-3 h-3" />
            <span>Close Panel</span>
          </button>
        </div>
      )}
    </div>
  );
};

interface DockPanelRegionProps {
  side: 'left' | 'right';
  dock: WDockConfig;
  panels: Record<RightPanelTab, WPanelState>;
  onSelectTab: (side: 'left' | 'right', slot: WPanelGroupSlot, tabId: RightPanelTab) => void;
  onUpdateDock: (side: 'left' | 'right', patch: Partial<WDockConfig>) => void;
  onUpdatePanel: (id: RightPanelTab, patch: Partial<WPanelState>) => void;
  onMovePanel: (id: RightPanelTab, zone: WPanelZone, slot?: WPanelGroupSlot) => void;
  onToggleSplit: (side: 'left' | 'right', panelId?: RightPanelTab) => void;
  onReorderTab: (side: 'left' | 'right', slot: WPanelGroupSlot, from: RightPanelTab, to: RightPanelTab) => void;
  onClosePanel: (id: RightPanelTab) => void;
  onResetLayout: () => void;
}

export const DockPanelRegion: React.FC<DockPanelRegionProps> = ({
  side,
  dock,
  panels,
  onSelectTab,
  onUpdateDock,
  onUpdatePanel,
  onMovePanel,
  onToggleSplit,
  onReorderTab,
  onClosePanel,
  onResetLayout,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const lastEdgeLabelRef = useRef<string>('');
  const [hoveredAutoHide, setHoveredAutoHide] = useState<string | null>(null);
  const [dragOverSlot, setDragOverSlot] = useState<'primary' | 'secondary' | null>(null);
  const [stackWeights, setStackWeights] = useState<Record<string, number>>({});
  const [isResizing, setIsResizing] = useState(false);

  const stackedIds = (dock.stackedPanels ?? []).filter((id) => panels[id]?.open && panels[id]?.zone === side);
  const isMultiStacked = stackedIds.length >= 2;

  const primaryTabs = dock.primaryOrder.filter((id) => panels[id]?.open);
  const secondaryTabs = dock.splitActive ? dock.secondaryOrder.filter((id) => panels[id]?.open) : [];

  const activePrimaryId = dock.activePrimary && primaryTabs.includes(dock.activePrimary)
    ? dock.activePrimary
    : primaryTabs[0] ?? null;
  const activeSecondaryId = dock.activeSecondary && secondaryTabs.includes(dock.activeSecondary)
    ? dock.activeSecondary
    : secondaryTabs[0] ?? null;

  const hasContent = isMultiStacked || Boolean(activePrimaryId) || Boolean(activeSecondaryId);

  const primaryPanel = isMultiStacked ? panels[stackedIds[0]] : activePrimaryId ? panels[activePrimaryId] : null;
  const secondaryPanel = isMultiStacked ? panels[stackedIds[1]] : activeSecondaryId ? panels[activeSecondaryId] : null;

  const primaryAutoHidden = Boolean(primaryPanel?.autoHide && hoveredAutoHide !== 'primary');
  const secondaryAutoHidden = Boolean(secondaryPanel?.autoHide && hoveredAutoHide !== 'secondary');
  const dockLocked = Boolean(primaryPanel?.locked);

  // If the entire dock's primary panel is auto-hidden and there is no visible secondary panel, show sleek edge tab
  const collapsedToEdge = hasContent && !isMultiStacked && primaryAutoHidden && (!activeSecondaryId || secondaryAutoHidden);

  const edgeTargetId = activePrimaryId ?? activeSecondaryId;
  if (edgeTargetId) {
    lastEdgeLabelRef.current = getWPanelLabel(edgeTargetId);
  }

  const startResizeEdge = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dockLocked) return;
    e.preventDefault();
    setIsResizing(true);
    const startX = e.clientX;
    const startW = dock.width;

    const onMove = (ev: PointerEvent) => {
      const delta = side === 'left' ? ev.clientX - startX : startX - ev.clientX;
      const next = Math.max(220, Math.min(560, startW + delta));
      onUpdateDock(side, { width: Math.round(next) });
    };
    const onUp = () => {
      setIsResizing(false);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const startSplitResize = (e: React.PointerEvent<HTMLDivElement>) => {
    if (secondaryPanel?.locked || primaryPanel?.locked) return;
    e.preventDefault();
    setIsResizing(true);
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) {
      setIsResizing(false);
      return;
    }

    const onMove = (ev: PointerEvent) => {
      const ratio =
        dock.splitDirection === 'vertical'
          ? (ev.clientY - rect.top) / Math.max(1, rect.height)
          : (ev.clientX - rect.left) / Math.max(1, rect.width);
      onUpdateDock(side, { splitRatio: Math.max(0.2, Math.min(0.8, Number(ratio.toFixed(3)))) });
    };
    const onUp = () => {
      setIsResizing(false);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const renderSlot = (slot: WPanelGroupSlot, tabs: RightPanelTab[], activeId: RightPanelTab | null) => {
    if (!activeId) return null;
    const panel = panels[activeId];
    const autoHidden = panel.autoHide && hoveredAutoHide !== slot;

    return (
      <div
        data-panel-id={activeId}
        data-panel-zone={side}
        data-panel-slot={slot}
        onMouseEnter={() => panel.autoHide && setHoveredAutoHide(slot)}
        onMouseLeave={() => hoveredAutoHide === slot && setHoveredAutoHide(null)}
        onDragOver={(e) => {
          if (panel.locked) return;
          if (e.dataTransfer.types.includes('application/x-pm-panel-id')) {
            e.preventDefault();
            setDragOverSlot(slot);
          }
        }}
        onDragLeave={() => setDragOverSlot((prev) => (prev === slot ? null : prev))}
        onDrop={(e) => {
          if (panel.locked) return;
          const draggedId = e.dataTransfer.getData('application/x-pm-panel-id') as RightPanelTab;
          if (draggedId) {
            e.preventDefault();
            e.stopPropagation();
            onMovePanel(draggedId, side, slot);
          }
          setDragOverSlot(null);
        }}
        className={`ps-panel flex flex-col min-w-0 min-h-0 overflow-hidden bg-[var(--ws-surface)] ${
          dragOverSlot === slot ? 'ring-2 ring-inset ring-sky-500' : ''
        } flex-1`}
      >
        {/* Tab Group Header */}
        <header className="h-8 px-1.5 border-b border-[var(--ws-border)] bg-[var(--ws-header)] flex items-center gap-1 shrink-0 select-none">
          <div className="flex-1 flex items-center gap-0.5 overflow-x-auto min-w-0">
            {tabs.map((tabId) => {
              const isActive = tabId === activeId;
              const tabPanel = panels[tabId];
              return (
                <button
                  key={tabId}
                  type="button"
                  draggable={!tabPanel?.locked}
                  onDragStart={(e) => {
                    if (tabPanel?.locked) return;
                    e.dataTransfer.setData('application/x-pm-panel-id', tabId);
                    e.dataTransfer.effectAllowed = 'move';
                  }}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.stopPropagation();
                    const src = e.dataTransfer.getData('application/x-pm-panel-id') as RightPanelTab;
                    if (src && tabs.includes(src)) {
                      onReorderTab(side, slot, src, tabId);
                    } else if (src) {
                      onMovePanel(src, side, slot);
                    }
                    setDragOverSlot(null);
                  }}
                  onClick={() => onSelectTab(side, slot, tabId)}
                  className={`px-2 py-1 text-[11px] font-medium rounded-xs whitespace-nowrap shrink-0 transition-colors ${
                    isActive
                      ? 'bg-[var(--ws-surface)] text-[var(--ws-text)] shadow-xs'
                      : 'text-[var(--ws-muted)] hover:text-[var(--ws-text)]'
                  }`}
                >
                  {getWPanelLabel(tabId)}
                </button>
              );
            })}
          </div>
          <PanelHeaderControls
            panel={panel}
            isSplitActive={dock.splitActive}
            splitDirection={dock.splitDirection}
            onUpdatePanel={onUpdatePanel}
            onMovePanel={onMovePanel}
            onAddToTabGroup={(memberId, zone, targetSlot) => onMovePanel(memberId, zone, targetSlot)}
            onToggleSplit={() => onToggleSplit(side, slot === 'secondary' ? undefined : undefined)}
            onToggleSplitDir={() =>
              onUpdateDock(side, {
                splitDirection: dock.splitDirection === 'vertical' ? 'horizontal' : 'vertical',
              })
            }
            onClose={onClosePanel}
            onResetSize={() => {
              if (slot === 'secondary') {
                onUpdateDock(side, { splitRatio: 0.5 });
              } else {
                onUpdateDock(side, { width: side === 'right' ? 320 : 280 });
              }
            }}
            onResetLayout={onResetLayout}
          />
        </header>

        {/* Panel Body */}
        <AnimatePresence initial={false}>
          {!autoHidden ? (
            <motion.div
              key={activeId}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, height: 0 }}
              transition={isResizing ? INSTANT_TRANSITION : BODY_SPRING}
              className="flex-1 min-h-0 overflow-auto"
            >
              {renderStudioPanel(activeId)}
            </motion.div>
          ) : (
            <motion.div
              key="auto-hide-hint"
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              transition={BODY_SPRING}
              className="px-2 py-1 text-[11px] text-[var(--ws-muted)] italic overflow-hidden"
            >
              Auto-hidden — hover header to expand
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    );
  };

  const resizeHandle = (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label={`Resize ${side === 'left' ? 'Left' : 'Right'} Dock`}
      onPointerDown={startResizeEdge}
      onDoubleClick={() => !dockLocked && onUpdateDock(side, { width: side === 'right' ? 320 : 280 })}
      title={
        dockLocked
          ? `${side === 'left' ? 'Left' : 'Right'} Dock Locked — unlock to resize`
          : `Drag to resize ${side === 'left' ? 'Left' : 'Right'} Dock (Double-click to reset)`
      }
      className={`w-1 shrink-0 transition-colors ${
        dockLocked
          ? 'cursor-not-allowed bg-amber-500/20'
          : 'cursor-col-resize bg-transparent hover:bg-sky-500/70'
      }`}
    />
  );

  const effectiveWidth =
    dock.splitActive && dock.splitDirection === 'horizontal'
      ? Math.max(dock.width, 460)
      : dock.width;

  const startStackPairResize = (
    e: React.PointerEvent<HTMLDivElement>,
    upperId: RightPanelTab,
    lowerId: RightPanelTab
  ) => {
    if (panels[upperId]?.locked || panels[lowerId]?.locked) return;
    e.preventDefault();
    setIsResizing(true);
    const container = containerRef.current;
    if (!container) {
      setIsResizing(false);
      return;
    }
    const upperEl = container.querySelector<HTMLElement>(`[data-stack-pane="${upperId}"]`);
    const lowerEl = container.querySelector<HTMLElement>(`[data-stack-pane="${lowerId}"]`);
    if (!upperEl || !lowerEl) {
      setIsResizing(false);
      return;
    }

    const startY = e.clientY;
    const startUpperH = upperEl.getBoundingClientRect().height;
    const startLowerH = lowerEl.getBoundingClientRect().height;
    const totalPairH = Math.max(160, startUpperH + startLowerH);
    const totalPairWeight = (stackWeights[upperId] ?? 1) + (stackWeights[lowerId] ?? 1);

    const onMove = (ev: PointerEvent) => {
      const nextUpperH = Math.max(96, Math.min(totalPairH - 96, startUpperH + (ev.clientY - startY)));
      const ratio = nextUpperH / totalPairH;
      setStackWeights((prev) => ({
        ...prev,
        [upperId]: Number((totalPairWeight * ratio).toFixed(3)),
        [lowerId]: Number((totalPairWeight * (1 - ratio)).toFixed(3)),
      }));
    };
    const onUp = () => {
      setIsResizing(false);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const dockBody = isMultiStacked ? (
    <aside
      ref={containerRef}
      aria-label={`${side === 'left' ? 'Left' : 'Right'} Studio Dock`}
      style={{ width: `${dock.width}px` }}
      onMouseLeave={() => setHoveredAutoHide(null)}
      className={`shrink-0 flex flex-col min-h-0 overflow-hidden border-[var(--ws-border)] ${
        side === 'left' ? 'border-r' : 'border-l'
      }`}
    >
      <AnimatePresence initial={false}>
        {stackedIds.map((id, idx) => {
          const p = panels[id];
          const autoHidden = Boolean(p.autoHide && hoveredAutoHide !== id);
          const weight = stackWeights[id] ?? 1;
          const nextId = stackedIds[idx + 1];
          return (
            <React.Fragment key={id}>
              <motion.div
                layout={isResizing ? false : 'position'}
                data-stack-pane={id}
                data-panel-id={id}
                data-panel-zone={side}
                initial={{ opacity: 0, flexGrow: 0.0001, flexBasis: 0 }}
                animate={{
                  opacity: 1,
                  flexGrow: autoHidden ? 0 : weight,
                  flexBasis: autoHidden ? 32 : 0,
                }}
                exit={{ opacity: 0, flexGrow: 0.0001, flexBasis: 0 }}
                transition={isResizing ? INSTANT_TRANSITION : PANE_SPRING}
                onMouseEnter={() => p.autoHide && setHoveredAutoHide(id)}
                onMouseLeave={() => hoveredAutoHide === id && setHoveredAutoHide(null)}
                className="ps-panel flex flex-col min-w-0 min-h-[32px] overflow-hidden bg-[var(--ws-surface)]"
              >
                <header className="h-8 px-2 border-b border-[var(--ws-border)] bg-[var(--ws-header)] flex items-center justify-between gap-1 shrink-0 select-none">
                  <span className="text-[11px] font-semibold text-[var(--ws-text)] truncate">
                    {getWPanelLabel(id)}
                  </span>
                  <PanelHeaderControls
                    panel={p}
                    isSplitActive={true}
                    splitDirection="vertical"
                    onUpdatePanel={onUpdatePanel}
                    onMovePanel={onMovePanel}
                    onAddToTabGroup={(memberId, zone, targetSlot) => onMovePanel(memberId, zone, targetSlot)}
                    onToggleSplit={() => onToggleSplit(side, id)}
                    onClose={onClosePanel}
                    onResetSize={() => setStackWeights({})}
                    onResetLayout={onResetLayout}
                  />
                </header>
                <AnimatePresence initial={false}>
                  {!autoHidden && (
                    <motion.div
                      key={`${id}-body`}
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -4 }}
                      transition={isResizing ? INSTANT_TRANSITION : BODY_SPRING}
                      className="flex-1 min-h-0 overflow-auto"
                    >
                      {renderStudioPanel(id)}
                    </motion.div>
                  )}
                </AnimatePresence>
              </motion.div>
              {nextId && (
                <motion.div
                  key={`sep-${id}`}
                  role="separator"
                  aria-orientation="horizontal"
                  aria-label={`Resize between ${getWPanelLabel(id)} and ${getWPanelLabel(nextId)}`}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={BODY_SPRING}
                  onPointerDown={(e) => startStackPairResize(e, id, nextId)}
                  onDoubleClick={() => setStackWeights({})}
                  title="Drag to resize panels (Double-click to equalize)"
                  className={`h-1 w-full shrink-0 transition-colors ${
                    p.locked || panels[nextId]?.locked
                      ? 'cursor-not-allowed bg-amber-500/25'
                      : 'cursor-row-resize bg-[var(--ws-border)] hover:bg-sky-500'
                  }`}
                />
              )}
            </React.Fragment>
          );
        })}
      </AnimatePresence>
    </aside>
  ) : (
    <aside
      ref={containerRef}
      aria-label={`${side === 'left' ? 'Left' : 'Right'} Studio Dock`}
      style={{ width: `${effectiveWidth}px` }}
      onMouseLeave={() => setHoveredAutoHide(null)}
      className={`shrink-0 flex min-h-0 overflow-hidden border-[var(--ws-border)] ${
        side === 'left' ? 'border-r' : 'border-l'
      } ${dock.splitActive && dock.splitDirection === 'horizontal' ? 'flex-row' : 'flex-col'}`}
    >
      {activePrimaryId && (
        <motion.div
          animate={
            dock.splitActive && activeSecondaryId
              ? dock.splitDirection === 'vertical'
                ? { height: `${Math.round(dock.splitRatio * 100)}%`, width: '100%' }
                : { width: `${Math.round(dock.splitRatio * 100)}%`, height: '100%' }
              : { height: '100%', width: '100%' }
          }
          transition={isResizing ? INSTANT_TRANSITION : PANE_SPRING}
          className={`flex min-w-0 min-h-0 overflow-hidden ${dock.splitActive && activeSecondaryId ? 'shrink-0' : 'flex-1'}`}
        >
          {renderSlot('primary', primaryTabs, activePrimaryId)}
        </motion.div>
      )}

      <AnimatePresence initial={false}>
        {dock.splitActive && activePrimaryId && activeSecondaryId && (
          <motion.div
            key="split-sep"
            role="separator"
            aria-orientation={dock.splitDirection === 'vertical' ? 'horizontal' : 'vertical'}
            aria-label={`Resize ${side === 'left' ? 'Left' : 'Right'} Split`}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={BODY_SPRING}
            onPointerDown={startSplitResize}
            onDoubleClick={() =>
              !(primaryPanel?.locked || secondaryPanel?.locked) && onUpdateDock(side, { splitRatio: 0.5 })
            }
            title={
              primaryPanel?.locked || secondaryPanel?.locked
                ? 'Split locked — unlock to resize'
                : 'Drag to resize split pane (Double-click snaps 50/50)'
            }
            className={`shrink-0 transition-colors ${
              dock.splitDirection === 'vertical' ? 'h-1 w-full' : 'w-1 h-full'
            } ${
              primaryPanel?.locked || secondaryPanel?.locked
                ? 'cursor-not-allowed bg-amber-500/25'
                : dock.splitDirection === 'vertical'
                  ? 'cursor-row-resize bg-[var(--ws-border)] hover:bg-sky-500'
                  : 'cursor-col-resize bg-[var(--ws-border)] hover:bg-sky-500'
            }`}
          />
        )}
      </AnimatePresence>

      <AnimatePresence initial={false}>
        {dock.splitActive && activeSecondaryId && (
          <motion.div
            key={`secondary-${dock.splitDirection}`}
            initial={
              dock.splitDirection === 'vertical'
                ? { opacity: 0, height: 0 }
                : { opacity: 0, width: 0 }
            }
            animate={
              dock.splitDirection === 'vertical'
                ? { opacity: 1, height: 'auto' }
                : { opacity: 1, width: 'auto' }
            }
            exit={
              dock.splitDirection === 'vertical'
                ? { opacity: 0, height: 0 }
                : { opacity: 0, width: 0 }
            }
            transition={isResizing ? INSTANT_TRANSITION : PANE_SPRING}
            className="flex flex-1 min-w-0 min-h-0 overflow-hidden"
          >
            {renderSlot('secondary', secondaryTabs, activeSecondaryId)}
          </motion.div>
        )}
      </AnimatePresence>
    </aside>
  );

  return (
    <AnimatePresence initial={false}>
      {hasContent && collapsedToEdge && (
        <motion.div
          key="dock-edge"
          initial={{ opacity: 0, width: 0 }}
          animate={{ opacity: 1, width: 28 }}
          exit={{ opacity: 0, width: 0 }}
          transition={DOCK_SPRING}
          onMouseEnter={() => setHoveredAutoHide('primary')}
          className={`shrink-0 overflow-hidden bg-[var(--ws-header)] border-[var(--ws-border)] ${
            side === 'left' ? 'border-r' : 'border-l'
          } flex flex-col items-center py-3 gap-2 select-none cursor-pointer hover:bg-[var(--ws-hover)]`}
          title={`Hover or click to expand ${lastEdgeLabelRef.current}`}
          onClick={() => {
            if (edgeTargetId) onUpdatePanel(edgeTargetId, { autoHide: false, pinned: true });
          }}
        >
          <span
            className="text-[11px] font-medium text-[var(--ws-muted)] tracking-wide whitespace-nowrap"
            style={{ writingMode: 'vertical-rl' }}
          >
            {lastEdgeLabelRef.current}
          </span>
        </motion.div>
      )}

      {hasContent && !collapsedToEdge && (
        <motion.div
          key="dock-open"
          initial={{ opacity: 0, width: 0 }}
          animate={{ opacity: 1, width: effectiveWidth + 4 }}
          exit={{ opacity: 0, width: 0 }}
          transition={isResizing ? INSTANT_TRANSITION : DOCK_SPRING}
          className="flex shrink-0 min-h-0 overflow-hidden"
        >
          {side === 'right' && resizeHandle}
          {dockBody}
          {side === 'left' && resizeHandle}
        </motion.div>
      )}
    </AnimatePresence>
  );
};

interface FloatingPanelWindowProps {
  panel: WPanelState;
  onUpdatePanel: (id: RightPanelTab, patch: Partial<WPanelState>) => void;
  onMovePanel: (id: RightPanelTab, zone: WPanelZone, slot?: WPanelGroupSlot) => void;
  onToggleSplit: (id: RightPanelTab) => void;
  onClose: (id: RightPanelTab) => void;
  onResetLayout: () => void;
}

export const FloatingPanelWindow: React.FC<FloatingPanelWindowProps> = ({
  panel,
  onUpdatePanel,
  onMovePanel,
  onToggleSplit,
  onClose,
  onResetLayout,
}) => {
  const [hovered, setHovered] = useState(false);
  const label = getWPanelLabel(panel.id);
  const autoHidden = panel.autoHide && !hovered;
  const collapsed = panel.minimized || autoHidden;

  const startDrag = (e: React.PointerEvent<HTMLElement>) => {
    if (panel.locked || e.button !== 0) return;
    if ((e.target as HTMLElement).closest('button')) return;
    e.preventDefault();
    const ox = e.clientX - panel.floatingX;
    const oy = e.clientY - panel.floatingY;

    const onMove = (ev: PointerEvent) => {
      const clamped = clampFloatingRect(ev.clientX - ox, ev.clientY - oy, panel.floatingW, panel.floatingH);
      onUpdatePanel(panel.id, { floatingX: clamped.x, floatingY: clamped.y });
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const startResize = (e: React.PointerEvent<HTMLDivElement>) => {
    if (panel.locked || e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    const startX = e.clientX;
    const startY = e.clientY;
    const startW = panel.floatingW;
    const startH = panel.floatingH;

    const onMove = (ev: PointerEvent) => {
      const clamped = clampFloatingRect(
        panel.floatingX,
        panel.floatingY,
        startW + (ev.clientX - startX),
        startH + (ev.clientY - startY)
      );
      onUpdatePanel(panel.id, { floatingW: clamped.width, floatingH: clamped.height });
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  return (
    <section
      aria-label={`Floating ${label} Panel`}
      data-panel-id={panel.id}
      data-panel-zone="floating"
      onMouseEnter={() => panel.autoHide && setHovered(true)}
      onMouseLeave={() => hovered && setHovered(false)}
      style={{
        left: `${panel.floatingX}px`,
        top: `${panel.floatingY}px`,
        width: `${panel.floatingW}px`,
        height: collapsed ? '34px' : `${panel.floatingH}px`,
      }}
      className="ps-panel fixed z-50 rounded-md border border-[var(--ws-border-strong)] bg-[var(--ws-surface)] shadow-2xl flex flex-col overflow-hidden"
    >
      <header
        onPointerDown={startDrag}
        className={`h-8 px-2 border-b border-[var(--ws-border)] bg-[var(--ws-header)] flex items-center justify-between gap-1 shrink-0 select-none ${
          panel.locked ? 'cursor-default' : 'cursor-move'
        }`}
      >
        <div className="flex items-center gap-1 min-w-0">
          <GripVertical className="w-3 h-3 text-[var(--ws-muted)] shrink-0" />
          <span className="text-[11px] font-semibold truncate">{label}</span>
        </div>
        <div className="flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            aria-label={`Minimize ${label}`}
            title={panel.minimized ? 'Expand Panel' : 'Minimize Panel'}
            onClick={() => onUpdatePanel(panel.id, { minimized: !panel.minimized })}
            className="p-0.5 rounded-xs text-[var(--ws-muted)] hover:text-[var(--ws-text)] hover:bg-[var(--ws-hover)]"
          >
            <Minus className="w-3 h-3" />
          </button>
          <PanelHeaderControls
            panel={panel}
            isSplitActive={false}
            onUpdatePanel={onUpdatePanel}
            onMovePanel={onMovePanel}
            onAddToTabGroup={(memberId, zone, slot) => onMovePanel(memberId, zone, slot)}
            onToggleSplit={onToggleSplit}
            onClose={onClose}
            onResetSize={() => onUpdatePanel(panel.id, { floatingW: 310, floatingH: 390 })}
            onResetLayout={onResetLayout}
          />
        </div>
      </header>

      {!collapsed && (
        <div className="flex-1 min-h-0 overflow-auto relative">
          {renderStudioPanel(panel.id)}
          <div
            role="separator"
            aria-label={`Resize ${label}`}
            onPointerDown={startResize}
            title={panel.locked ? 'Position Locked — unlock to resize' : 'Drag corner to resize'}
            className={`absolute bottom-0 right-0 w-4 h-4 flex items-end justify-end p-0.5 ${
              panel.locked
                ? 'cursor-not-allowed text-amber-500/60'
                : 'cursor-nwse-resize text-[var(--ws-muted)] hover:text-sky-400'
            }`}
          >
            <span className="w-2 h-2 border-r-2 border-b-2 border-current" />
          </div>
        </div>
      )}
    </section>
  );
};
