import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import { ChevronsLeft, ChevronsRight, PanelRight, X } from 'lucide-react';
import { RightPanelTab } from '../types/editor';
import { renderStudioPanel } from './studioPanels';
import { CanvasErrorBoundary } from '../components/CanvasErrorBoundary';

export const PANEL_RAIL_STORAGE_KEY = 'photomaster_panel_rail_v1';
const STRIP_WIDTH = 36;
const DRAWER_WIDTH = 304;
const SNAP_RIGHT_THRESHOLD = 36;
const VIEWPORT_MARGIN = 8;

export interface PanelRailIconDef {
  id: RightPanelTab;
  label: string;
  icon: React.FC<{ className?: string }>;
}

export interface FloatingPanelRailState {
  floating: boolean;
  x: number;
  y: number;
  linkedExpanded: boolean;
  activeFloatingPanel: RightPanelTab | null;
  lastPanelId: RightPanelTab;
}

export const DEFAULT_PANEL_RAIL_STATE: FloatingPanelRailState = {
  floating: false,
  x: 920,
  y: 96,
  linkedExpanded: false,
  activeFloatingPanel: null,
  lastPanelId: 'layers',
};

export function clampFloatingRailPosition(
  x: number,
  y: number,
  viewportW: number,
  viewportH: number
): { x: number; y: number } {
  const maxX = Math.max(VIEWPORT_MARGIN, viewportW - STRIP_WIDTH - VIEWPORT_MARGIN);
  const maxY = Math.max(VIEWPORT_MARGIN, viewportH - 140);
  return {
    x: Math.round(Math.max(VIEWPORT_MARGIN, Math.min(x, maxX))),
    y: Math.round(Math.max(VIEWPORT_MARGIN, Math.min(y, maxY))),
  };
}

export function shouldSnapRailToRightEdge(clientX: number, viewportW: number): boolean {
  return clientX >= viewportW - SNAP_RIGHT_THRESHOLD;
}

export function loadFloatingPanelRailState(): FloatingPanelRailState {
  if (typeof window === 'undefined') return DEFAULT_PANEL_RAIL_STATE;
  try {
    const raw = window.localStorage.getItem(PANEL_RAIL_STORAGE_KEY);
    if (!raw) return DEFAULT_PANEL_RAIL_STATE;
    const parsed = JSON.parse(raw) as Partial<FloatingPanelRailState>;
    const clamped = clampFloatingRailPosition(
      typeof parsed.x === 'number' ? parsed.x : window.innerWidth - 52,
      typeof parsed.y === 'number' ? parsed.y : 96,
      window.innerWidth || 1280,
      window.innerHeight || 800
    );
    return {
      floating: Boolean(parsed.floating),
      x: clamped.x,
      y: clamped.y,
      linkedExpanded: Boolean(parsed.linkedExpanded),
      activeFloatingPanel: (parsed.activeFloatingPanel as RightPanelTab | null) ?? null,
      lastPanelId: (parsed.lastPanelId as RightPanelTab) || 'layers',
    };
  } catch {
    return DEFAULT_PANEL_RAIL_STATE;
  }
}

export function saveFloatingPanelRailState(state: FloatingPanelRailState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(PANEL_RAIL_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors
  }
}

export interface FloatingPanelRailProps {
  icons: PanelRailIconDef[];
  visibleRightColumnIds: RightPanelTab[];
  onSingleClick: (id: RightPanelTab) => void;
  onDoubleClick: (id: RightPanelTab) => void;
  onCollapseAllRightPanels: () => void;
  onExpandRightPanel: (id: RightPanelTab) => void;
  renderPanelBody?: (panelId: RightPanelTab) => React.ReactNode;
}

export const FloatingPanelRail: React.FC<FloatingPanelRailProps> = ({
  icons,
  visibleRightColumnIds,
  onSingleClick,
  onDoubleClick,
  onCollapseAllRightPanels,
  onExpandRightPanel,
  renderPanelBody = renderStudioPanel,
}) => {
  const [railState, setRailState] = useState<FloatingPanelRailState>(() => loadFloatingPanelRailState());
  const [dragging, setDragging] = useState(false);
  const [snapPreview, setSnapPreview] = useState(false);
  const [viewport, setViewport] = useState<{ w: number; h: number }>(() => ({
    w: typeof window !== 'undefined' ? window.innerWidth : 1280,
    h: typeof window !== 'undefined' ? window.innerHeight : 800,
  }));
  const clickTimerRef = useRef<number | null>(null);
  const stripRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    saveFloatingPanelRailState(railState);
  }, [railState]);

  useEffect(() => {
    const onResize = () => {
      const w = window.innerWidth || 1280;
      const h = window.innerHeight || 800;
      setViewport((prev) => (prev.w === w && prev.h === h ? prev : { w, h }));
      setRailState((prev) => {
        if (!prev.floating) return prev;
        const clamped = clampFloatingRailPosition(prev.x, prev.y, w, h);
        if (clamped.x === prev.x && clamped.y === prev.y) return prev;
        return { ...prev, x: clamped.x, y: clamped.y };
      });
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const primaryVisibleRightId = visibleRightColumnIds[0] ?? null;

  useEffect(() => {
    if (!primaryVisibleRightId) return;
    setRailState((prev) =>
      prev.lastPanelId === primaryVisibleRightId
        ? prev
        : { ...prev, lastPanelId: primaryVisibleRightId }
    );
  }, [primaryVisibleRightId]);

  useEffect(() => {
    return () => {
      if (clickTimerRef.current !== null) {
        window.clearTimeout(clickTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!railState.floating || !railState.linkedExpanded) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setRailState((prev) => (prev.linkedExpanded ? { ...prev, linkedExpanded: false } : prev));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [railState.floating, railState.linkedExpanded]);

  const startDrag = useCallback(
    (e: React.PointerEvent<HTMLElement>) => {
      if (e.button !== 0) return;
      e.preventDefault();
      e.stopPropagation();

      const startX = e.clientX;
      const startY = e.clientY;
      const rect = stripRef.current?.getBoundingClientRect();
      const originX = railState.floating ? railState.x : rect?.left ?? window.innerWidth - STRIP_WIDTH - 4;
      const originY = railState.floating ? railState.y : rect?.top ?? 80;
      const grabOffsetX = startX - originX;
      const grabOffsetY = startY - originY;
      let detached = railState.floating;
      let activeSnap = false;

      const onMove = (ev: PointerEvent) => {
        const vw = window.innerWidth || 1280;
        const vh = window.innerHeight || 800;
        const dx = ev.clientX - startX;
        const dy = ev.clientY - startY;

        if (!detached && Math.hypot(dx, dy) < 5) return;
        if (!detached) {
          detached = true;
          setDragging(true);
        }

        const clamped = clampFloatingRailPosition(
          ev.clientX - grabOffsetX,
          ev.clientY - grabOffsetY,
          vw,
          vh
        );
        activeSnap = shouldSnapRailToRightEdge(ev.clientX, vw);
        setSnapPreview(activeSnap);
        setRailState((prev) => {
          if (prev.floating && prev.x === clamped.x && prev.y === clamped.y) return prev;
          return {
            ...prev,
            floating: true,
            x: clamped.x,
            y: clamped.y,
          };
        });
      };

      const onEnd = (ev: PointerEvent) => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onEnd);
        window.removeEventListener('pointercancel', onEnd);
        setDragging(false);
        setSnapPreview(false);

        if (!detached) return;
        const vw = window.innerWidth || 1280;
        if (activeSnap || shouldSnapRailToRightEdge(ev.clientX, vw)) {
          setRailState((prev) => ({ ...prev, floating: false, linkedExpanded: false }));
        }
      };

      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onEnd);
      window.addEventListener('pointercancel', onEnd);
    },
    [railState.floating, railState.x, railState.y]
  );

  const handleDockRight = useCallback(() => {
    setRailState((prev) => ({ ...prev, floating: false, linkedExpanded: false }));
  }, []);

  const handleToggleLinkedExpand = useCallback(() => {
    if (railState.floating) {
      setRailState((prev) => {
        const nextExpanded = !prev.linkedExpanded;
        return {
          ...prev,
          linkedExpanded: nextExpanded,
          activeFloatingPanel: nextExpanded
            ? prev.activeFloatingPanel ?? prev.lastPanelId
            : prev.activeFloatingPanel,
        };
      });
      return;
    }

    if (visibleRightColumnIds.length > 0) {
      setRailState((prev) => ({ ...prev, lastPanelId: visibleRightColumnIds[0] }));
      onCollapseAllRightPanels();
    } else {
      onExpandRightPanel(railState.lastPanelId);
    }
  }, [
    onCollapseAllRightPanels,
    onExpandRightPanel,
    railState.floating,
    railState.lastPanelId,
    visibleRightColumnIds,
  ]);

  const handleIconClick = useCallback(
    (id: RightPanelTab, detail: number) => {
      if (railState.floating) {
        setRailState((prev) => {
          if (prev.linkedExpanded && prev.activeFloatingPanel === id) {
            return { ...prev, linkedExpanded: false };
          }
          return {
            ...prev,
            linkedExpanded: true,
            activeFloatingPanel: id,
            lastPanelId: id,
          };
        });
        return;
      }

      if (clickTimerRef.current !== null) {
        window.clearTimeout(clickTimerRef.current);
        clickTimerRef.current = null;
      }
      if (detail === 0) {
        setRailState((prev) => ({ ...prev, lastPanelId: id }));
        onSingleClick(id);
        return;
      }
      if (detail >= 2) return;
      clickTimerRef.current = window.setTimeout(() => {
        clickTimerRef.current = null;
        setRailState((prev) => ({ ...prev, lastPanelId: id }));
        onSingleClick(id);
      }, 220);
    },
    [onSingleClick, railState.floating]
  );

  const handleIconDoubleClick = useCallback(
    (id: RightPanelTab) => {
      if (clickTimerRef.current !== null) {
        window.clearTimeout(clickTimerRef.current);
        clickTimerRef.current = null;
      }
      if (railState.floating) return;
      setRailState((prev) => ({ ...prev, lastPanelId: id }));
      onDoubleClick(id);
    },
    [onDoubleClick, railState.floating]
  );

  const activeFloatingPanel = railState.floating && railState.linkedExpanded
    ? railState.activeFloatingPanel ?? railState.lastPanelId
    : null;

  const activePanelMeta = useMemo(
    () => (activeFloatingPanel ? icons.find((item) => item.id === activeFloatingPanel) ?? null : null),
    [activeFloatingPanel, icons]
  );

  const isLinkedOpen = railState.floating
    ? Boolean(railState.linkedExpanded && activeFloatingPanel)
    : visibleRightColumnIds.length > 0;

  const drawerOnLeft = railState.floating
    ? railState.x + STRIP_WIDTH / 2 > viewport.w / 2
    : true;

  const drawerLeft = useMemo(() => {
    if (!railState.floating) return 0;
    if (drawerOnLeft) {
      return Math.max(VIEWPORT_MARGIN, railState.x - DRAWER_WIDTH - 4);
    }
    return Math.min(
      Math.max(VIEWPORT_MARGIN, viewport.w - DRAWER_WIDTH - VIEWPORT_MARGIN),
      railState.x + STRIP_WIDTH + 4
    );
  }, [drawerOnLeft, railState.floating, railState.x, viewport.w]);

  const drawerTop = Math.max(
    VIEWPORT_MARGIN,
    Math.min(railState.y, Math.max(VIEWPORT_MARGIN, viewport.h - 240))
  );
  const drawerMaxHeight = Math.max(220, viewport.h - drawerTop - VIEWPORT_MARGIN);

  const ExpandIcon = drawerOnLeft
    ? isLinkedOpen
      ? ChevronsRight
      : ChevronsLeft
    : isLinkedOpen
      ? ChevronsLeft
      : ChevronsRight;

  const stripElement = (
    <aside
      ref={stripRef}
      aria-label="Panel Quick Access Rail"
      data-floating={railState.floating ? 'true' : 'false'}
      style={
        railState.floating
          ? {
              left: `${railState.x}px`,
              top: `${railState.y}px`,
              maxHeight: `calc(100vh - ${Math.max(16, railState.y + VIEWPORT_MARGIN)}px)`,
              zIndex: dragging ? 110 : 88,
            }
          : undefined
      }
      className={
        railState.floating
          ? 'fixed w-9 rounded-md border border-[var(--ws-border-strong)] bg-[var(--ws-header)]/95 backdrop-blur-sm py-0.5 flex flex-col items-center gap-0.5 overflow-y-auto shadow-2xl [scrollbar-width:none] [&::-webkit-scrollbar]:hidden'
          : 'w-9 border-l border-[var(--ws-border)] bg-[var(--ws-header)] py-0.5 flex flex-col items-center gap-0.5 overflow-y-auto shrink-0 relative z-20 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden'
      }
    >
      {/* Single Solid Line Drag Grip */}
      <button
        type="button"
        aria-label="Drag Panel Strip"
        title={
          railState.floating
            ? 'Drag anywhere over screen · Double-click or drop at right edge to dock'
            : 'Drag to float panel strip anywhere over screen'
        }
        onPointerDown={startDrag}
        onDoubleClick={(e) => {
          e.preventDefault();
          if (railState.floating) handleDockRight();
        }}
        className="w-full h-4 shrink-0 flex items-center justify-center text-[var(--ws-muted)] hover:text-[var(--ws-text)] hover:bg-[var(--ws-hover)] rounded-xs transition-colors cursor-grab active:cursor-grabbing border-b border-[var(--ws-border)] mb-0.5"
      >
        <span
          aria-hidden="true"
          data-grip-line="true"
          className="block w-5 h-[2px] rounded-full bg-current"
        />
      </button>

      {/* Linked Panels Expand / Collapse Toggle */}
      <button
        type="button"
        aria-label={isLinkedOpen ? 'Collapse Linked Panels' : 'Expand Linked Panels'}
        aria-expanded={isLinkedOpen}
        title={isLinkedOpen ? 'Collapse linked panels' : 'Expand linked panel'}
        onClick={handleToggleLinkedExpand}
        className={`w-7 h-5 rounded-xs flex items-center justify-center shrink-0 transition-colors ${
          isLinkedOpen
            ? 'text-sky-400 bg-sky-500/15 hover:bg-sky-500/25'
            : 'text-[var(--ws-muted)] hover:text-[var(--ws-text)] hover:bg-[var(--ws-hover)]'
        }`}
      >
        <ExpandIcon className="w-3.5 h-3.5" />
      </button>

      {/* Dock Back Button (only while floating) */}
      {railState.floating && (
        <button
          type="button"
          aria-label="Dock Panel Strip Right"
          title="Dock panel strip back to right edge"
          onClick={handleDockRight}
          className="w-7 h-5 rounded-xs flex items-center justify-center shrink-0 text-[var(--ws-muted)] hover:text-[var(--ws-text)] hover:bg-[var(--ws-hover)] transition-colors mb-0.5"
        >
          <PanelRight className="w-3 h-3" />
        </button>
      )}

      {/* Panel Icons */}
      <div
        role="toolbar"
        aria-orientation="vertical"
        aria-label="Panel Strip Icons"
        onKeyDown={(e) => {
          const btns = Array.from(
            e.currentTarget.querySelectorAll<HTMLButtonElement>('button[data-rail-icon]')
          );
          if (btns.length === 0) return;
          const idx = btns.indexOf(document.activeElement as HTMLButtonElement);
          let nextIdx = -1;
          if (e.key === 'ArrowDown') nextIdx = idx >= 0 ? (idx + 1) % btns.length : 0;
          else if (e.key === 'ArrowUp')
            nextIdx = idx >= 0 ? (idx - 1 + btns.length) % btns.length : btns.length - 1;
          else if (e.key === 'Home') nextIdx = 0;
          else if (e.key === 'End') nextIdx = btns.length - 1;
          if (nextIdx >= 0) {
            e.preventDefault();
            btns[nextIdx]?.focus();
          }
        }}
        className="flex flex-col items-center gap-0.5 w-full"
      >
        {icons.map(({ id, label, icon: Icon }) => {
          const isActive = railState.floating
            ? activeFloatingPanel === id
            : visibleRightColumnIds.includes(id);
          const isStackedMulti = !railState.floating && isActive && visibleRightColumnIds.length > 1;
          return (
            <motion.button
              key={id}
              type="button"
              data-rail-icon={id}
              whileTap={{ scale: 0.88 }}
              transition={{ type: 'spring', stiffness: 520, damping: 32 }}
              aria-label={`Toggle ${label}`}
              aria-pressed={isActive}
              title={
                railState.floating
                  ? `${label} — Click: expand/collapse linked panel`
                  : `${label} — Click: expand single · Double-click: stack in column`
              }
              onClick={(e) => handleIconClick(id, e.detail)}
              onDoubleClick={(e) => {
                e.preventDefault();
                handleIconDoubleClick(id);
              }}
              className={`relative w-7 h-7 rounded-md flex items-center justify-center shrink-0 transition-colors border focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-sky-400 ${
                isActive
                  ? 'bg-sky-500/18 border-sky-400/75 text-sky-300'
                  : 'border-transparent text-[var(--ws-muted)] hover:text-[var(--ws-text)] hover:bg-[var(--ws-hover)] hover:border-[var(--ws-border)]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <AnimatePresence>
                {isStackedMulti && (
                  <motion.span
                    key="stacked-dot"
                    aria-hidden="true"
                    initial={{ scale: 0, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    exit={{ scale: 0, opacity: 0 }}
                    transition={{ type: 'spring', stiffness: 540, damping: 28 }}
                    className="absolute top-0.5 right-0.5 w-1.5 h-1.5 rounded-full bg-sky-400"
                  />
                )}
              </AnimatePresence>
            </motion.button>
          );
        })}
      </div>
    </aside>
  );

  if (!railState.floating) {
    return stripElement;
  }

  return createPortal(
    <>
      {snapPreview && (
        <div
          aria-hidden="true"
          className="fixed top-0 right-0 bottom-0 w-9 bg-sky-500/25 border-l-2 border-sky-400 pointer-events-none z-[85]"
        />
      )}
      {stripElement}
      <AnimatePresence>
        {activeFloatingPanel && activePanelMeta && (
          <motion.section
            key={`linked-${activeFloatingPanel}`}
            role="region"
            aria-label={`Linked ${activePanelMeta.label} Panel`}
            data-linked-panel={activeFloatingPanel}
            initial={{ opacity: 0, x: drawerOnLeft ? 10 : -10, scale: 0.98 }}
            animate={{ opacity: 1, x: 0, scale: 1 }}
            exit={{ opacity: 0, x: drawerOnLeft ? 10 : -10, scale: 0.98 }}
            transition={dragging ? { duration: 0 } : { type: 'spring', stiffness: 460, damping: 36 }}
            style={{
              left: `${drawerLeft}px`,
              top: `${drawerTop}px`,
              width: `${Math.min(DRAWER_WIDTH, Math.max(240, viewport.w - STRIP_WIDTH - 24))}px`,
              maxHeight: `${drawerMaxHeight}px`,
              zIndex: dragging ? 109 : 87,
            }}
            className="fixed rounded-md border border-[var(--ws-border-strong)] bg-[var(--ws-surface)] shadow-2xl flex flex-col overflow-hidden"
          >
            <header
              onPointerDown={startDrag}
              title="Drag to move floating strip and linked panel together"
              className="h-8 px-2 border-b border-[var(--ws-border)] bg-[var(--ws-header)] flex items-center justify-between gap-2 shrink-0 select-none cursor-grab active:cursor-grabbing"
            >
              <div className="flex items-center gap-2 min-w-0">
                <span
                  aria-hidden="true"
                  data-grip-line="true"
                  className="block w-[2px] h-3.5 rounded-full bg-[var(--ws-muted)] shrink-0"
                />
                <span className="text-[11px] font-semibold truncate">{activePanelMeta.label}</span>
              </div>
              <div
                className="flex items-center gap-0.5 shrink-0"
                onPointerDown={(e) => e.stopPropagation()}
              >
                <button
                  type="button"
                  aria-label="Collapse Linked Panel"
                  title="Collapse linked panel"
                  onClick={() => setRailState((prev) => ({ ...prev, linkedExpanded: false }))}
                  className="p-0.5 rounded-xs text-[var(--ws-muted)] hover:text-[var(--ws-text)] hover:bg-[var(--ws-hover)] transition-colors"
                >
                  {drawerOnLeft ? (
                    <ChevronsRight className="w-3.5 h-3.5" />
                  ) : (
                    <ChevronsLeft className="w-3.5 h-3.5" />
                  )}
                </button>
                <button
                  type="button"
                  aria-label="Close Linked Panel"
                  title="Collapse linked panel"
                  onClick={() => setRailState((prev) => ({ ...prev, linkedExpanded: false }))}
                  className="p-0.5 rounded-xs text-[var(--ws-muted)] hover:text-rose-400 hover:bg-rose-500/15 transition-colors"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            </header>
            <div className="flex-1 min-h-0 overflow-auto relative">
              <CanvasErrorBoundary compact label={activePanelMeta.label}>
                {renderPanelBody(activeFloatingPanel)}
              </CanvasErrorBoundary>
            </div>
          </motion.section>
        )}
      </AnimatePresence>
    </>,
    document.body
  );
};
