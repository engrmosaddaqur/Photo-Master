import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Clock,
  Columns2,
  Download,
  FilePlus2,
  FolderOpen,
  Grid3x3,
  History as HistoryIcon,
  Info,
  Layers,
  Lock,
  MessageSquare,
  Moon,
  Palette,
  PenTool,
  Plus,
  RotateCcw,
  Ruler,
  Sliders,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Unlock,
  X,
  Brush,
  Compass,
  Wand2,
  Film,
  Stamp,
  Settings,
} from 'lucide-react';
import { useEditor } from '../state/EditorContext';
import { RightPanelTab } from '../types/editor';
import { CanvasStage } from './CanvasStage';
import { openUniversalOpenDialog } from './UniversalFileDialog';
import { BRAND_EMBLEM_URL, SAMPLE_PHOTOS } from '../services/samplePhotos';
import {
  ToolbarDropTarget,
  WDockConfig,
  WPanelGroupSlot,
  WPanelState,
  WPanelZone,
  WToolbarDockedZone,
  WToolbarId,
  WToolbarState,
  W_PANEL_CATALOG,
  W_TOOLBAR_META,
  W_TOOLBAR_ORDER,
  WorkspaceEngineState,
  applyToolbarDropTarget,
  clampToolbarFloatPos,
  closePanelInState,
  compactToolbarDockTracks,
  createDefaultWorkspaceState,
  groupToolbarsIntoTracks,
  loadWorkspaceState,
  movePanelToZone,
  moveToolbarToDockTrack,
  moveToolbarWithinTrack,
  openPanelInState,
  reorderPanelTabOrder,
  saveWorkspaceState,
  toggleSplitForDock,
} from '../workspace/workspaceEngine';
import { ActiveToolbarDrag, StudioToolbarRenderer } from '../workspace/ToolbarSystem';
import { DockPanelRegion, FloatingPanelWindow } from '../workspace/PanelSystem';
import { WorkspaceManager } from '../workspace/WorkspaceManager';

type TopMenuKey = 'file' | 'edit' | 'view' | 'toolbars' | 'panels' | 'help' | null;

const PANEL_RAIL_ICONS: Array<{ id: RightPanelTab; label: string; icon: React.FC<{ className?: string }> }> = [
  { id: 'layers', label: 'Layers (F7)', icon: Layers },
  { id: 'properties', label: 'Properties', icon: Settings },
  { id: 'adjustments', label: 'Adjustments', icon: Sliders },
  { id: 'presets', label: 'Presets', icon: Sparkles },
  { id: 'color', label: 'Color', icon: Palette },
  { id: 'history', label: 'History', icon: HistoryIcon },
  { id: 'navigator', label: 'Navigator', icon: Compass },
  { id: 'channels', label: 'Channels', icon: Columns2 },
  { id: 'paths', label: 'Paths', icon: PenTool },
  { id: 'brush-settings', label: 'Brushes', icon: Brush },
  { id: 'actions', label: 'Actions (Alt+F9)', icon: Clock },
  { id: 'clone-source', label: 'Clone Source', icon: Stamp },
  { id: 'timeline', label: 'Timeline', icon: Film },
  { id: 'info', label: 'Info', icon: Info },
  { id: 'notes', label: 'Notes', icon: MessageSquare },
  { id: 'ai-assistant', label: 'Smart Tools', icon: Wand2 },
];

export const DesktopWorkspace: React.FC = () => {
  const ed = useEditor();
  const [ws, setWs] = useState<WorkspaceEngineState>(() => loadWorkspaceState());
  const [openMenu, setOpenMenu] = useState<TopMenuKey>(null);
  const [managerOpen, setManagerOpen] = useState(false);
  const [activeToolbarDrag, setActiveToolbarDrag] = useState<ActiveToolbarDrag | null>(null);
  const menuContainerRef = useRef<HTMLDivElement | null>(null);

  // Persist every workspace layout change cleanly
  useEffect(() => {
    saveWorkspaceState(ws);
  }, [ws]);

  // Close top menus on outside click or Escape
  useEffect(() => {
    if (!openMenu) return;
    const onDown = (e: MouseEvent) => {
      if (menuContainerRef.current?.contains(e.target as Node)) return;
      setOpenMenu(null);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenMenu(null);
    };
    window.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [openMenu]);

  // Toolbar actions
  const updateToolbar = useCallback((id: WToolbarId, patch: Partial<WToolbarState>) => {
    setWs((prev) => {
      const current = prev.toolbars[id];
      const nextDock = patch.dock ?? current.dock;
      let nextToolbars: Record<WToolbarId, WToolbarState> = {
        ...prev.toolbars,
        [id]: { ...current, ...patch, id },
      };
      if (current.dock !== 'floating' && nextDock !== current.dock) {
        nextToolbars = compactToolbarDockTracks(nextToolbars, current.dock);
      }
      if (nextDock !== 'floating' && patch.visible !== undefined && !patch.visible) {
        nextToolbars = compactToolbarDockTracks(nextToolbars, nextDock);
      }
      return { ...prev, toolbars: nextToolbars };
    });
  }, []);

  const resetToolbar = useCallback((id: WToolbarId) => {
    const def = createDefaultWorkspaceState().toolbars[id];
    setWs((prev) => ({
      ...prev,
      toolbars: {
        ...prev.toolbars,
        [id]: def,
      },
    }));
    ed.showToast(`${W_TOOLBAR_META[id].label} reset`);
  }, [ed]);

  const handleMoveToolbarToTrack = useCallback(
    (id: WToolbarId, dock: WToolbarDockedZone, track: number, createNewTrack = false) => {
      setWs((prev) => moveToolbarToDockTrack(prev, id, dock, track, createNewTrack));
    },
    []
  );

  const handleMoveToolbarWithinTrack = useCallback((id: WToolbarId, delta: -1 | 1) => {
    setWs((prev) => moveToolbarWithinTrack(prev, id, delta));
  }, []);

  const handleCommitToolbarDrag = useCallback(
    (
      sourceId: WToolbarId,
      target: ToolbarDropTarget | null,
      cursor: { x: number; y: number }
    ) => {
      if (target) {
        setWs((prev) => applyToolbarDropTarget(prev, sourceId, target));
        ed.showToast(`${W_TOOLBAR_META[sourceId].shortLabel} → ${target.label}`);
      } else {
        const pos = clampToolbarFloatPos(cursor.x - 24, cursor.y - 14);
        setWs((prev) => {
          const source = prev.toolbars[sourceId];
          if (!source || source.locked) return prev;
          let nextToolbars: Record<WToolbarId, WToolbarState> = {
            ...prev.toolbars,
            [sourceId]: {
              ...source,
              dock: 'floating',
              floatingX: pos.x,
              floatingY: pos.y,
            },
          };
          if (source.dock !== 'floating') {
            nextToolbars = compactToolbarDockTracks(nextToolbars, source.dock);
          }
          return { ...prev, toolbars: nextToolbars };
        });
      }
    },
    [ed]
  );

  const lockAllToolbars = useCallback((locked: boolean) => {
    setWs((prev) => {
      const nextToolbars = { ...prev.toolbars };
      for (const id of W_TOOLBAR_ORDER) {
        nextToolbars[id] = { ...nextToolbars[id], locked };
      }
      return { ...prev, toolbars: nextToolbars };
    });
    ed.showToast(locked ? 'All toolbars locked' : 'All toolbars unlocked');
  }, [ed]);

  // Panel actions
  const updatePanel = useCallback((id: RightPanelTab, patch: Partial<WPanelState>) => {
    setWs((prev) => ({
      ...prev,
      panels: {
        ...prev.panels,
        [id]: { ...prev.panels[id], ...patch, id },
      },
    }));
  }, []);

  const movePanel = useCallback((id: RightPanelTab, zone: WPanelZone, slot: WPanelGroupSlot = 'primary') => {
    setWs((prev) => movePanelToZone(prev, id, zone, slot));
  }, []);

  const closePanel = useCallback((id: RightPanelTab) => {
    setWs((prev) => closePanelInState(prev, id));
  }, []);

  const openOrTogglePanel = useCallback((id: RightPanelTab) => {
    setWs((prev) => {
      const p = prev.panels[id];
      if (!p) return prev;
      if (p.open && (
        (p.zone === 'right' && (prev.rightDock.activePrimary === id || (prev.rightDock.splitActive && prev.rightDock.activeSecondary === id))) ||
        (p.zone === 'left' && (prev.leftDock.activePrimary === id || (prev.leftDock.splitActive && prev.leftDock.activeSecondary === id))) ||
        p.zone === 'floating'
      )) {
        return closePanelInState(prev, id);
      }
      return openPanelInState(prev, id);
    });
  }, []);

  const togglePanelOpenFromManager = useCallback((id: RightPanelTab) => {
    setWs((prev) => (prev.panels[id]?.open ? closePanelInState(prev, id) : openPanelInState(prev, id)));
  }, []);

  const selectDockTab = useCallback((side: 'left' | 'right', slot: WPanelGroupSlot, tabId: RightPanelTab) => {
    setWs((prev) => {
      const key = side === 'left' ? 'leftDock' : 'rightDock';
      return {
        ...prev,
        [key]: {
          ...prev[key],
          activePrimary: slot === 'primary' ? tabId : prev[key].activePrimary,
          activeSecondary: slot === 'secondary' ? tabId : prev[key].activeSecondary,
        },
      };
    });
  }, []);

  const updateDock = useCallback((side: 'left' | 'right', patch: Partial<WDockConfig>) => {
    setWs((prev) => {
      const key = side === 'left' ? 'leftDock' : 'rightDock';
      return {
        ...prev,
        [key]: { ...prev[key], ...patch },
      };
    });
  }, []);

  const toggleSplitDock = useCallback((side: 'left' | 'right', panelId?: RightPanelTab) => {
    setWs((prev) => toggleSplitForDock(prev, side, panelId));
  }, []);

  const toggleSplitForFloating = useCallback((panelId: RightPanelTab) => {
    setWs((prev) => toggleSplitForDock(prev, 'right', panelId));
  }, []);

  const reorderTab = useCallback(
    (side: 'left' | 'right', slot: WPanelGroupSlot, fromId: RightPanelTab, toId: RightPanelTab) => {
      setWs((prev) => reorderPanelTabOrder(prev, side, slot, fromId, toId));
    },
    []
  );

  const resetDefaultLayout = useCallback(() => {
    const fresh = createDefaultWorkspaceState();
    setWs(fresh);
    saveWorkspaceState(fresh);
    ed.showToast('Default workspace layout restored');
  }, [ed]);

  // Global keyboard shortcuts for toolbars & layout reset
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable)
      ) {
        return;
      }

      // Alt+1..5 toggles individual toolbars independently
      if (e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey) {
        const matchedId = W_TOOLBAR_ORDER.find((id) => W_TOOLBAR_META[id].shortcutKey === e.key);
        if (matchedId) {
          e.preventDefault();
          setWs((prev) => {
            const tb = prev.toolbars[matchedId];
            if (tb.locked && tb.visible) return prev;
            const nextVis = !tb.visible;
            ed.showToast(`${W_TOOLBAR_META[matchedId].label} ${nextVis ? 'shown' : 'hidden'}`);
            return {
              ...prev,
              toolbars: { ...prev.toolbars, [matchedId]: { ...tb, visible: nextVis } },
            };
          });
        }
      }

      // Alt+Shift+L locks/unlocks all toolbars
      if (e.altKey && e.shiftKey && e.key.toLowerCase() === 'l') {
        e.preventDefault();
        setWs((prev) => {
          const allLocked = W_TOOLBAR_ORDER.every((id) => prev.toolbars[id].locked);
          const nextToolbars = { ...prev.toolbars };
          for (const id of W_TOOLBAR_ORDER) {
            nextToolbars[id] = { ...nextToolbars[id], locked: !allLocked };
          }
          ed.showToast(!allLocked ? 'All toolbars locked' : 'All toolbars unlocked');
          return { ...prev, toolbars: nextToolbars };
        });
      }

      // Alt+Shift+0 resets default layout
      if (e.altKey && e.shiftKey && e.key === '0') {
        e.preventDefault();
        resetDefaultLayout();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [ed, resetDefaultLayout]);

  // Grouped toolbar views (shared rows for Top / Bottom, shared columns for Left / Right)
  const topTracks = useMemo(
    () => groupToolbarsIntoTracks(W_TOOLBAR_ORDER.map((id) => ws.toolbars[id]).filter((tb) => tb.visible && tb.dock === 'top')),
    [ws.toolbars]
  );
  const bottomTracks = useMemo(
    () => groupToolbarsIntoTracks(W_TOOLBAR_ORDER.map((id) => ws.toolbars[id]).filter((tb) => tb.visible && tb.dock === 'bottom')),
    [ws.toolbars]
  );
  const leftTracks = useMemo(
    () => groupToolbarsIntoTracks(W_TOOLBAR_ORDER.map((id) => ws.toolbars[id]).filter((tb) => tb.visible && tb.dock === 'left')),
    [ws.toolbars]
  );
  const rightTracks = useMemo(
    () => groupToolbarsIntoTracks(W_TOOLBAR_ORDER.map((id) => ws.toolbars[id]).filter((tb) => tb.visible && tb.dock === 'right')),
    [ws.toolbars]
  );
  const floatingToolbars = useMemo(
    () => W_TOOLBAR_ORDER.map((id) => ws.toolbars[id]).filter((tb) => tb.visible && tb.dock === 'floating'),
    [ws.toolbars]
  );
  const floatingPanels = useMemo(
    () => W_PANEL_CATALOG.map((p) => ws.panels[p.id]).filter((p) => p.open && p.zone === 'floating'),
    [ws.panels]
  );

  const allToolbarsLocked = W_TOOLBAR_ORDER.every((id) => ws.toolbars[id].locked);
  const activeDoc = ed.activeDoc;

  const cycleTheme = () => {
    const order: Array<'dark' | 'midnight' | 'light'> = ['dark', 'midnight', 'light'];
    const current = order.indexOf(ed.theme as 'dark' | 'midnight' | 'light');
    const next = order[(current + 1) % order.length];
    ed.setThemeMode(next);
  };

  const renderMenuButton = (key: TopMenuKey, label: string) => (
    <button
      key={key}
      type="button"
      aria-expanded={openMenu === key}
      onClick={() => setOpenMenu((prev) => (prev === key ? null : key))}
      className={`px-2.5 py-1 rounded-xs text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
        openMenu === key
          ? 'bg-sky-500 text-white'
          : 'text-[var(--ws-muted)] hover:text-[var(--ws-text)] hover:bg-[var(--ws-hover)]'
      }`}
    >
      {label}
    </button>
  );

  return (
    <div className="h-screen w-screen overflow-hidden flex flex-col bg-[var(--ws-canvas)] text-[var(--ws-text)] select-none">
      {/* 1. CLEAN SINGLE-ROW TOP APPLICATION BAR */}
      <header className="h-11 px-3 border-b border-[var(--ws-border)] bg-[var(--ws-header)] flex items-center justify-between gap-4 shrink-0 z-40">
        {/* Zone 1: Brand */}
        <div className="flex items-center gap-2.5 shrink-0">
          <img
            src={BRAND_EMBLEM_URL}
            alt="Photo Master"
            className="w-6 h-6 rounded-sm object-cover shrink-0"
          />
          <span className="font-display text-sm font-semibold tracking-tight whitespace-nowrap shrink-0">
            Photo Master
          </span>
        </div>

        {/* Zone 2: Menus */}
        <div ref={menuContainerRef} className="relative flex items-center gap-1 min-w-0">
          {renderMenuButton('file', 'File')}
          {renderMenuButton('edit', 'Edit')}
          {renderMenuButton('view', 'View')}
          {renderMenuButton('toolbars', 'Toolbars')}
          {renderMenuButton('panels', 'Panels')}
          {renderMenuButton('help', 'Help')}

          {openMenu && (
            <div
              role="menu"
              className="absolute top-full left-0 mt-1.5 z-[160] w-64 rounded-md border border-[var(--ws-border-strong)] bg-[var(--ws-menu)] text-[var(--ws-text)] shadow-2xl p-1.5 text-xs space-y-0.5"
            >
              {openMenu === 'file' && (
                <>
                  <button type="button" role="menuitem" onClick={() => { ed.setNewDocModalOpen(true); setOpenMenu(null); }} className="w-full px-2.5 py-1.5 rounded-xs flex items-center justify-between hover:bg-sky-500 hover:text-white">
                    <span>New Document</span><span className="text-[10px] opacity-70 font-mono-nums">Ctrl+N</span>
                  </button>
                  <button type="button" role="menuitem" onClick={() => { openUniversalOpenDialog(); setOpenMenu(null); }} className="w-full px-2.5 py-1.5 rounded-xs flex items-center justify-between hover:bg-sky-500 hover:text-white">
                    <span>Open File...</span><span className="text-[10px] opacity-70 font-mono-nums">Ctrl+O</span>
                  </button>
                  <button type="button" role="menuitem" disabled={!activeDoc} onClick={() => { void ed.saveCurrentProject(); setOpenMenu(null); }} className="w-full px-2.5 py-1.5 rounded-xs flex items-center justify-between hover:bg-sky-500 hover:text-white disabled:opacity-35">
                    <span>Save Project</span><span className="text-[10px] opacity-70 font-mono-nums">Ctrl+S</span>
                  </button>
                  <div className="my-1 border-t border-[var(--ws-border)]" />
                  <button type="button" role="menuitem" disabled={!activeDoc} onClick={() => { ed.setExportModalOpen(true); setOpenMenu(null); }} className="w-full px-2.5 py-1.5 rounded-xs flex items-center justify-between hover:bg-sky-500 hover:text-white disabled:opacity-35">
                    <span>Export...</span><span className="text-[10px] opacity-70 font-mono-nums">Ctrl+E</span>
                  </button>
                  <button type="button" role="menuitem" disabled={!activeDoc} onClick={() => { ed.openPrintModal(); setOpenMenu(null); }} className="w-full px-2.5 py-1.5 rounded-xs flex items-center justify-between hover:bg-sky-500 hover:text-white disabled:opacity-35">
                    <span>Print...</span><span className="text-[10px] opacity-70 font-mono-nums">Ctrl+P</span>
                  </button>
                </>
              )}

              {openMenu === 'edit' && (
                <>
                  <button type="button" role="menuitem" disabled={!ed.canUndo} onClick={() => { ed.undo(); setOpenMenu(null); }} className="w-full px-2.5 py-1.5 rounded-xs flex items-center justify-between hover:bg-sky-500 hover:text-white disabled:opacity-35">
                    <span>Undo</span><span className="text-[10px] opacity-70 font-mono-nums">Ctrl+Z</span>
                  </button>
                  <button type="button" role="menuitem" disabled={!ed.canRedo} onClick={() => { ed.redo(); setOpenMenu(null); }} className="w-full px-2.5 py-1.5 rounded-xs flex items-center justify-between hover:bg-sky-500 hover:text-white disabled:opacity-35">
                    <span>Redo</span><span className="text-[10px] opacity-70 font-mono-nums">Ctrl+Shift+Z</span>
                  </button>
                  <div className="my-1 border-t border-[var(--ws-border)]" />
                  <button type="button" role="menuitem" disabled={!activeDoc} onClick={() => { void ed.runAutoEnhance('balanced'); setOpenMenu(null); }} className="w-full px-2.5 py-1.5 rounded-xs flex items-center justify-between hover:bg-sky-500 hover:text-white disabled:opacity-35">
                    <span>Auto Enhance</span><span className="text-[10px] opacity-70 font-mono-nums">A</span>
                  </button>
                  <button type="button" role="menuitem" disabled={!activeDoc} onClick={() => { ed.resetAllEdits(); setOpenMenu(null); }} className="w-full px-2.5 py-1.5 rounded-xs flex items-center justify-between hover:bg-sky-500 hover:text-white disabled:opacity-35">
                    <span>Reset All Edits</span><span className="text-[10px] opacity-70 font-mono-nums">Shift+BS</span>
                  </button>
                </>
              )}

              {openMenu === 'view' && (
                <>
                  <button type="button" role="menuitem" onClick={() => { ed.setShowRulers(!ed.showRulers); setOpenMenu(null); }} className="w-full px-2.5 py-1.5 rounded-xs flex items-center justify-between hover:bg-sky-500 hover:text-white">
                    <span className="flex items-center gap-2">{ed.showRulers ? <Check className="w-3 h-3" /> : <span className="w-3" />}Rulers</span>
                    <span className="text-[10px] opacity-70 font-mono-nums">Ctrl+R</span>
                  </button>
                  <button type="button" role="menuitem" onClick={() => { ed.setShowGrid(!ed.showGrid); setOpenMenu(null); }} className="w-full px-2.5 py-1.5 rounded-xs flex items-center justify-between hover:bg-sky-500 hover:text-white">
                    <span className="flex items-center gap-2">{ed.showGrid ? <Check className="w-3 h-3" /> : <span className="w-3" />}Grid</span>
                    <span className="text-[10px] opacity-70 font-mono-nums">Ctrl+&apos;</span>
                  </button>
                  <button type="button" role="menuitem" disabled={!activeDoc} onClick={() => { ed.setZoom(1); ed.setPan({ x: 0, y: 0 }); setOpenMenu(null); }} className="w-full px-2.5 py-1.5 rounded-xs flex items-center justify-between hover:bg-sky-500 hover:text-white disabled:opacity-35">
                    <span>Fit to Screen (100%)</span><span className="text-[10px] opacity-70 font-mono-nums">Ctrl+0</span>
                  </button>
                  <div className="my-1 border-t border-[var(--ws-border)]" />
                  <button type="button" role="menuitem" onClick={() => { ed.setThemeMode('dark'); setOpenMenu(null); }} className="w-full px-2.5 py-1.5 rounded-xs flex items-center gap-2 hover:bg-sky-500 hover:text-white">
                    {ed.theme === 'dark' ? <Check className="w-3 h-3" /> : <span className="w-3" />}Dark Studio Theme
                  </button>
                  <button type="button" role="menuitem" onClick={() => { ed.setThemeMode('midnight'); setOpenMenu(null); }} className="w-full px-2.5 py-1.5 rounded-xs flex items-center gap-2 hover:bg-sky-500 hover:text-white">
                    {ed.theme === 'midnight' ? <Check className="w-3 h-3" /> : <span className="w-3" />}Midnight Blue Theme
                  </button>
                  <button type="button" role="menuitem" onClick={() => { ed.setThemeMode('light'); setOpenMenu(null); }} className="w-full px-2.5 py-1.5 rounded-xs flex items-center gap-2 hover:bg-sky-500 hover:text-white">
                    {ed.theme === 'light' ? <Check className="w-3 h-3" /> : <span className="w-3" />}Light Studio Theme
                  </button>
                </>
              )}

              {openMenu === 'toolbars' && (
                <>
                  {W_TOOLBAR_ORDER.map((id) => {
                    const tb = ws.toolbars[id];
                    const meta = W_TOOLBAR_META[id];
                    return (
                      <button
                        key={id}
                        type="button"
                        role="menuitem"
                        disabled={tb.locked && tb.visible}
                        onClick={() => updateToolbar(id, { visible: !tb.visible })}
                        className="w-full px-2.5 py-1.5 rounded-xs flex items-center justify-between hover:bg-sky-500 hover:text-white disabled:opacity-35"
                      >
                        <span className="flex items-center gap-2">
                          {tb.visible ? <Check className="w-3 h-3" /> : <span className="w-3" />}
                          <span>{meta.label}</span>
                        </span>
                        <span className="text-[10px] opacity-70 font-mono-nums">{meta.shortcut}</span>
                      </button>
                    );
                  })}
                  <div className="my-1 border-t border-[var(--ws-border)]" />
                  <button type="button" role="menuitem" onClick={() => { lockAllToolbars(!allToolbarsLocked); setOpenMenu(null); }} className="w-full px-2.5 py-1.5 rounded-xs flex items-center justify-between hover:bg-sky-500 hover:text-white">
                    <span className="flex items-center gap-2">
                      {allToolbarsLocked ? <Unlock className="w-3 h-3 text-amber-400" /> : <Lock className="w-3 h-3" />}
                      <span>{allToolbarsLocked ? 'Unlock All Toolbars' : 'Lock All Toolbars'}</span>
                    </span>
                    <span className="text-[10px] opacity-70 font-mono-nums">Alt+Shift+L</span>
                  </button>
                  <button type="button" role="menuitem" onClick={() => { setManagerOpen(true); setOpenMenu(null); }} className="w-full px-2.5 py-1.5 rounded-xs flex items-center gap-2 hover:bg-sky-500 hover:text-white">
                    <SlidersHorizontal className="w-3 h-3" />
                    <span>Customize Toolbars...</span>
                  </button>
                </>
              )}

              {openMenu === 'panels' && (
                <>
                  <div className="max-h-64 overflow-y-auto space-y-0.5">
                    {W_PANEL_CATALOG.map((entry) => {
                      const p = ws.panels[entry.id];
                      return (
                        <button
                          key={entry.id}
                          type="button"
                          role="menuitem"
                          onClick={() => openOrTogglePanel(entry.id)}
                          className="w-full px-2.5 py-1 rounded-xs flex items-center justify-between hover:bg-sky-500 hover:text-white"
                        >
                          <span className="flex items-center gap-2">
                            {p.open ? <Check className="w-3 h-3" /> : <span className="w-3" />}
                            <span>{entry.label}</span>
                          </span>
                          <span className="text-[10px] opacity-65 capitalize">{p.open ? p.zone : entry.shortcut ?? ''}</span>
                        </button>
                      );
                    })}
                  </div>
                  <div className="my-1 border-t border-[var(--ws-border)]" />
                  <button type="button" role="menuitem" onClick={() => { resetDefaultLayout(); setOpenMenu(null); }} className="w-full px-2.5 py-1.5 rounded-xs flex items-center justify-between hover:bg-sky-500 hover:text-white">
                    <span className="flex items-center gap-2"><RotateCcw className="w-3 h-3" />Reset Default Layout</span>
                    <span className="text-[10px] opacity-70 font-mono-nums">Alt+Shift+0</span>
                  </button>
                </>
              )}

              {openMenu === 'help' && (
                <>
                  <button type="button" role="menuitem" onClick={() => { ed.setShortcutsModalOpen(true); setOpenMenu(null); }} className="w-full px-2.5 py-1.5 rounded-xs flex items-center justify-between hover:bg-sky-500 hover:text-white">
                    <span>Keyboard Shortcuts</span><span className="text-[10px] opacity-70 font-mono-nums">?</span>
                  </button>
                  <button type="button" role="menuitem" onClick={() => { ed.setSettingsModalOpen(true); setOpenMenu(null); }} className="w-full px-2.5 py-1.5 rounded-xs flex items-center gap-2 hover:bg-sky-500 hover:text-white">
                    Preferences
                  </button>
                  <button type="button" role="menuitem" onClick={() => { ed.setAboutModalOpen(true); setOpenMenu(null); }} className="w-full px-2.5 py-1.5 rounded-xs flex items-center gap-2 hover:bg-sky-500 hover:text-white">
                    About Photo Master
                  </button>
                </>
              )}
            </div>
          )}
        </div>

        {/* Zone 3: Workspace Controls & Primary Action */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setManagerOpen(true)}
            title="Customize all toolbars & panels"
            className="px-2.5 py-1 rounded-xs border border-[var(--ws-border)] hover:bg-[var(--ws-hover)] text-xs font-medium flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>Customize</span>
          </button>
          <button
            type="button"
            aria-label="Reset Default Layout"
            title="Reset Default Layout (Alt+Shift+0)"
            onClick={resetDefaultLayout}
            className="p-1.5 rounded-xs border border-[var(--ws-border)] hover:bg-[var(--ws-hover)] text-[var(--ws-muted)] hover:text-[var(--ws-text)] shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            disabled={!activeDoc}
            onClick={() => ed.setExportModalOpen(true)}
            className="px-3 py-1 rounded-xs bg-sky-500 hover:bg-sky-400 text-white text-xs font-medium flex items-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-40 transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export</span>
          </button>
        </div>
      </header>

      {/* 2. TOP DOCKED TOOLBARS (share any row side-by-side) */}
      {topTracks.length > 0 && (
        <div
          data-toolbar-dock-zone="top"
          className="px-1 py-1 border-b border-[var(--ws-border)] bg-[var(--ws-surface)] flex flex-col gap-1 shrink-0"
        >
          {topTracks.map((row, rowIdx) => (
            <div
              key={rowIdx}
              data-toolbar-track={rowIdx}
              className="flex flex-row flex-wrap items-center gap-1 min-h-7"
            >
              {row.map((tb, orderIdx) => (
                <StudioToolbarRenderer
                  key={tb.id}
                  state={tb}
                  trackIndex={rowIdx}
                  trackCount={topTracks.length}
                  orderIndex={orderIdx}
                  orderCount={row.length}
                  isDraggingThis={activeToolbarDrag?.sourceId === tb.id}
                  onUpdate={updateToolbar}
                  onResetToolbar={resetToolbar}
                  onMoveToTrack={handleMoveToolbarToTrack}
                  onMoveWithinTrack={handleMoveToolbarWithinTrack}
                  onDragStateChange={setActiveToolbarDrag}
                  onCommitToolbarDrag={handleCommitToolbarDrag}
                />
              ))}
            </div>
          ))}
        </div>
      )}

      {/* 3. OPEN DOCUMENT TABS */}
      {ed.documents.length > 0 && (
        <div className="h-8 px-2 border-b border-[var(--ws-border)] bg-[var(--ws-header)] flex items-center gap-1 overflow-x-auto shrink-0">
          {ed.documents.map((doc) => {
            const isActive = activeDoc?.id === doc.id;
            return (
              <div
                key={doc.id}
                onClick={() => ed.setActiveDocId(doc.id)}
                className={`h-6 px-2.5 rounded-xs flex items-center gap-2 text-[11px] font-medium cursor-pointer shrink-0 transition-colors ${
                  isActive
                    ? 'bg-[var(--ws-surface)] text-[var(--ws-text)] border border-[var(--ws-border)]'
                    : 'text-[var(--ws-muted)] hover:text-[var(--ws-text)] hover:bg-[var(--ws-hover)]'
                }`}
              >
                <span className="max-w-44 truncate">{doc.name}</span>
                <button
                  type="button"
                  aria-label={`Close ${doc.name}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    ed.closeDocument(doc.id);
                  }}
                  className="p-0.5 rounded-xs hover:bg-rose-500/20 hover:text-rose-400"
                >
                  <X className="w-2.5 h-2.5" />
                </button>
              </div>
            );
          })}
          <button
            type="button"
            title="New Document (Ctrl+N)"
            onClick={() => ed.setNewDocModalOpen(true)}
            className="h-6 px-1.5 rounded-xs text-[var(--ws-muted)] hover:text-[var(--ws-text)] hover:bg-[var(--ws-hover)] flex items-center shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* 4. MAIN WORKSPACE AREA */}
      <div className="flex-1 min-h-0 flex relative overflow-hidden">
        {/* LEFT DOCKED TOOLBARS (share any column top-to-bottom) */}
        {leftTracks.length > 0 && (
          <div
            data-toolbar-dock-zone="left"
            className="p-0.5 gap-0.5 border-r border-[var(--ws-border)] bg-[var(--ws-header)] flex flex-row items-stretch overflow-y-auto shrink-0 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            {leftTracks.map((col, colIdx) => (
              <div
                key={colIdx}
                data-toolbar-track={colIdx}
                className="flex flex-col items-center gap-0.5 shrink-0 min-w-7"
              >
                {col.map((tb, orderIdx) => (
                  <StudioToolbarRenderer
                    key={tb.id}
                    state={tb}
                    trackIndex={colIdx}
                    trackCount={leftTracks.length}
                    orderIndex={orderIdx}
                    orderCount={col.length}
                    isDraggingThis={activeToolbarDrag?.sourceId === tb.id}
                    onUpdate={updateToolbar}
                    onResetToolbar={resetToolbar}
                    onMoveToTrack={handleMoveToolbarToTrack}
                    onMoveWithinTrack={handleMoveToolbarWithinTrack}
                    onDragStateChange={setActiveToolbarDrag}
                    onCommitToolbarDrag={handleCommitToolbarDrag}
                  />
                ))}
              </div>
            ))}
          </div>
        )}

        {/* LEFT DOCKABLE PANELS */}
        <DockPanelRegion
          side="left"
          dock={ws.leftDock}
          panels={ws.panels}
          onSelectTab={selectDockTab}
          onUpdateDock={updateDock}
          onUpdatePanel={updatePanel}
          onMovePanel={movePanel}
          onToggleSplit={toggleSplitDock}
          onReorderTab={reorderTab}
          onClosePanel={closePanel}
          onResetLayout={resetDefaultLayout}
        />

        {/* CENTER CANVAS VIEWPORT */}
        <main
          data-ws-canvas-stage="true"
          className="flex-1 min-w-0 min-h-0 relative overflow-hidden bg-[var(--ws-canvas)] flex flex-col"
        >
          {activeDoc ? (
            <CanvasStage />
          ) : (
            <div className="flex-1 overflow-y-auto p-8 flex flex-col items-center justify-center gap-6">
              <div className="max-w-xl w-full text-center space-y-3">
                <img
                  src={BRAND_EMBLEM_URL}
                  alt="Photo Master"
                  className="w-16 h-16 mx-auto rounded-xl object-cover shadow-lg"
                />
                <h1 className="font-display text-2xl font-semibold tracking-tight">
                  Photo Master Workspace
                </h1>
                <p className="text-sm text-[var(--ws-muted)]">
                  Drag any toolbar or panel to dock left, dock right, split, stack into tab groups, or float freely.
                </p>
                <div className="pt-2 flex items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => openUniversalOpenDialog()}
                    className="px-4 py-2 rounded-md bg-sky-500 hover:bg-sky-400 text-white text-xs font-medium flex items-center gap-2 transition-colors"
                  >
                    <FolderOpen className="w-4 h-4" />
                    <span>Open Image</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => ed.setNewDocModalOpen(true)}
                    className="px-4 py-2 rounded-md border border-[var(--ws-border-strong)] hover:bg-[var(--ws-hover)] text-xs font-medium flex items-center gap-2 transition-colors"
                  >
                    <FilePlus2 className="w-4 h-4" />
                    <span>New Canvas</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setManagerOpen(true)}
                    className="px-4 py-2 rounded-md border border-[var(--ws-border)] hover:bg-[var(--ws-hover)] text-xs font-medium flex items-center gap-2 transition-colors"
                  >
                    <SlidersHorizontal className="w-4 h-4" />
                    <span>Customize Workspace</span>
                  </button>
                </div>
              </div>

              {SAMPLE_PHOTOS.length > 0 && (
                <div className="max-w-2xl w-full space-y-2.5">
                  <div className="text-xs font-medium text-[var(--ws-muted)]">Sample Photos</div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    {SAMPLE_PHOTOS.slice(0, 4).map((sample) => (
                      <button
                        key={sample.id}
                        type="button"
                        onClick={() => void ed.openSamplePhoto(sample.url, sample.name)}
                        className="group rounded-md overflow-hidden border border-[var(--ws-border)] bg-[var(--ws-surface)] text-left hover:border-sky-500/70 transition-colors"
                      >
                        <div className="aspect-[4/3] overflow-hidden bg-black/20">
                          <img
                            src={sample.url}
                            alt={sample.name}
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                          />
                        </div>
                        <div className="px-2 py-1.5 text-[11px] font-medium truncate">{sample.name}</div>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* SUBTLE 4-EDGE DOCK GUIDES WHILE DRAGGING A TOOLBAR */}
          {activeToolbarDrag && (
            <>
              <div
                aria-hidden="true"
                className={`pointer-events-none absolute top-2 left-2 bottom-2 w-10 rounded-md border border-dashed transition-colors ${
                  activeToolbarDrag.target?.dock === 'left'
                    ? 'border-sky-400/80 bg-sky-500/15'
                    : 'border-sky-500/30 bg-sky-500/5'
                }`}
              />
              <div
                aria-hidden="true"
                className={`pointer-events-none absolute top-2 right-2 bottom-2 w-10 rounded-md border border-dashed transition-colors ${
                  activeToolbarDrag.target?.dock === 'right'
                    ? 'border-sky-400/80 bg-sky-500/15'
                    : 'border-sky-500/30 bg-sky-500/5'
                }`}
              />
              <div
                aria-hidden="true"
                className={`pointer-events-none absolute top-2 left-14 right-14 h-8 rounded-md border border-dashed transition-colors ${
                  activeToolbarDrag.target?.dock === 'top'
                    ? 'border-sky-400/80 bg-sky-500/15'
                    : 'border-sky-500/30 bg-sky-500/5'
                }`}
              />
              <div
                aria-hidden="true"
                className={`pointer-events-none absolute bottom-2 left-14 right-14 h-8 rounded-md border border-dashed transition-colors ${
                  activeToolbarDrag.target?.dock === 'bottom'
                    ? 'border-sky-400/80 bg-sky-500/15'
                    : 'border-sky-500/30 bg-sky-500/5'
                }`}
              />
            </>
          )}
        </main>

        {/* RIGHT DOCKABLE PANELS */}
        <DockPanelRegion
          side="right"
          dock={ws.rightDock}
          panels={ws.panels}
          onSelectTab={selectDockTab}
          onUpdateDock={updateDock}
          onUpdatePanel={updatePanel}
          onMovePanel={movePanel}
          onToggleSplit={toggleSplitDock}
          onReorderTab={reorderTab}
          onClosePanel={closePanel}
          onResetLayout={resetDefaultLayout}
        />

        {/* RIGHT DOCKED TOOLBARS (share any column top-to-bottom) */}
        {rightTracks.length > 0 && (
          <div
            data-toolbar-dock-zone="right"
            className="p-0.5 gap-0.5 border-l border-[var(--ws-border)] bg-[var(--ws-header)] flex flex-row items-stretch overflow-y-auto shrink-0 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            {rightTracks.map((col, colIdx) => (
              <div
                key={colIdx}
                data-toolbar-track={colIdx}
                className="flex flex-col items-center gap-0.5 shrink-0 min-w-7"
              >
                {col.map((tb, orderIdx) => (
                  <StudioToolbarRenderer
                    key={tb.id}
                    state={tb}
                    trackIndex={colIdx}
                    trackCount={rightTracks.length}
                    orderIndex={orderIdx}
                    orderCount={col.length}
                    isDraggingThis={activeToolbarDrag?.sourceId === tb.id}
                    onUpdate={updateToolbar}
                    onResetToolbar={resetToolbar}
                    onMoveToTrack={handleMoveToolbarToTrack}
                    onMoveWithinTrack={handleMoveToolbarWithinTrack}
                    onDragStateChange={setActiveToolbarDrag}
                    onCommitToolbarDrag={handleCommitToolbarDrag}
                  />
                ))}
              </div>
            ))}
          </div>
        )}

        {/* RIGHT SLIM PANEL ICON RAIL */}
        <aside
          aria-label="Panel Quick Access Rail"
          className="w-9 border-l border-[var(--ws-border)] bg-[var(--ws-header)] py-1.5 flex flex-col items-center gap-0.5 overflow-y-auto shrink-0"
        >
          {PANEL_RAIL_ICONS.map(({ id, label, icon: Icon }) => {
            const isOpen = ws.panels[id]?.open;
            return (
              <button
                key={id}
                type="button"
                aria-label={`Toggle ${label}`}
                aria-pressed={isOpen}
                title={label}
                onClick={() => openOrTogglePanel(id)}
                className={`w-7 h-7 rounded-xs flex items-center justify-center shrink-0 transition-colors ${
                  isOpen
                    ? 'bg-sky-500/20 text-sky-400'
                    : 'text-[var(--ws-muted)] hover:text-[var(--ws-text)] hover:bg-[var(--ws-hover)]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
              </button>
            );
          })}
        </aside>
      </div>

      {/* 4B. BOTTOM DOCKED TOOLBARS (share any row side-by-side) */}
      {bottomTracks.length > 0 && (
        <div
          data-toolbar-dock-zone="bottom"
          className="px-1 py-1 border-t border-[var(--ws-border)] bg-[var(--ws-surface)] flex flex-col gap-1 shrink-0"
        >
          {bottomTracks.map((row, rowIdx) => (
            <div
              key={rowIdx}
              data-toolbar-track={rowIdx}
              className="flex flex-row flex-wrap items-center gap-1 min-h-7"
            >
              {row.map((tb, orderIdx) => (
                <StudioToolbarRenderer
                  key={tb.id}
                  state={tb}
                  trackIndex={rowIdx}
                  trackCount={bottomTracks.length}
                  orderIndex={orderIdx}
                  orderCount={row.length}
                  isDraggingThis={activeToolbarDrag?.sourceId === tb.id}
                  onUpdate={updateToolbar}
                  onResetToolbar={resetToolbar}
                  onMoveToTrack={handleMoveToolbarToTrack}
                  onMoveWithinTrack={handleMoveToolbarWithinTrack}
                  onDragStateChange={setActiveToolbarDrag}
                  onCommitToolbarDrag={handleCommitToolbarDrag}
                />
              ))}
            </div>
          ))}
        </div>
      )}

      {/* 5. FLOATING TOOLBARS (full drag-to-dock-into-any-row/col support!) */}
      {floatingToolbars.map((tb) => (
        <StudioToolbarRenderer
          key={tb.id}
          state={tb}
          isDraggingThis={activeToolbarDrag?.sourceId === tb.id}
          onUpdate={updateToolbar}
          onResetToolbar={resetToolbar}
          onMoveToTrack={handleMoveToolbarToTrack}
          onMoveWithinTrack={handleMoveToolbarWithinTrack}
          onDragStateChange={setActiveToolbarDrag}
          onCommitToolbarDrag={handleCommitToolbarDrag}
        />
      ))}

      {/* 5B. LIVE TOOLBAR INSERTION LINE & CURSOR PREVIEW */}
      {activeToolbarDrag && (
        <>
          {activeToolbarDrag.target && (
            <div
              aria-hidden="true"
              className="pointer-events-none fixed z-[200] rounded-sm bg-sky-400/90 shadow-[0_0_12px_rgba(56,189,248,0.8)] border border-sky-200/80 transition-all duration-75"
              style={{
                left: `${activeToolbarDrag.target.rect.x}px`,
                top: `${activeToolbarDrag.target.rect.y}px`,
                width: `${activeToolbarDrag.target.rect.width}px`,
                height: `${activeToolbarDrag.target.rect.height}px`,
              }}
            />
          )}
          <div
            aria-hidden="true"
            className="pointer-events-none fixed z-[210] px-2.5 py-1 rounded-md border border-sky-400/80 bg-[var(--ws-menu)] text-[var(--ws-text)] shadow-2xl text-[11px] font-medium flex items-center gap-1.5 whitespace-nowrap"
            style={{
              left: `${Math.min(activeToolbarDrag.x + 14, (typeof window !== 'undefined' ? window.innerWidth : 1440) - 240)}px`,
              top: `${Math.max(8, activeToolbarDrag.y + 14)}px`,
            }}
          >
            <span className="font-semibold text-sky-400">
              {W_TOOLBAR_META[activeToolbarDrag.sourceId].shortLabel}
            </span>
            <span className="text-[var(--ws-muted)]">→</span>
            <span>
              {activeToolbarDrag.target
                ? `${activeToolbarDrag.target.label}`
                : 'Float here'}
            </span>
          </div>
        </>
      )}

      {/* 6. FLOATING PANELS */}
      {floatingPanels.map((panel) => (
        <FloatingPanelWindow
          key={panel.id}
          panel={panel}
          onUpdatePanel={updatePanel}
          onMovePanel={movePanel}
          onToggleSplit={toggleSplitForFloating}
          onClose={closePanel}
          onResetLayout={resetDefaultLayout}
        />
      ))}

      {/* 7. WORKSPACE MANAGER MODAL */}
      <WorkspaceManager
        open={managerOpen}
        onClose={() => setManagerOpen(false)}
        state={ws}
        onUpdateToolbar={updateToolbar}
        onMoveToolbarToTrack={handleMoveToolbarToTrack}
        onMoveToolbarWithinTrack={handleMoveToolbarWithinTrack}
        onLockAllToolbars={lockAllToolbars}
        onUpdatePanel={updatePanel}
        onTogglePanelOpen={togglePanelOpenFromManager}
        onMovePanel={movePanel}
        onResetDefaultLayout={resetDefaultLayout}
      />

      {/* 8. QUIET BOTTOM STATUS BAR */}
      <footer className="h-7 px-3 border-t border-[var(--ws-border)] bg-[var(--ws-header)] flex items-center justify-between gap-4 text-[11px] text-[var(--ws-muted)] shrink-0">
        <div className="flex items-center gap-3 min-w-0 font-mono-nums">
          <span className="text-[var(--ws-text)] capitalize whitespace-nowrap">{ed.activeTool.replace(/-/g, ' ')}</span>
          {activeDoc && (
            <>
              <span aria-hidden="true">·</span>
              <span className="whitespace-nowrap">
                {activeDoc.width} × {activeDoc.height} px
              </span>
              <span aria-hidden="true">·</span>
              <span className="whitespace-nowrap">{activeDoc.layers.length} layers</span>
            </>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => ed.setShowRulers(!ed.showRulers)}
            title="Toggle Rulers (Ctrl+R)"
            className={`px-1.5 py-0.5 rounded-xs flex items-center gap-1 transition-colors ${
              ed.showRulers ? 'bg-sky-500/20 text-sky-400' : 'hover:bg-[var(--ws-hover)]'
            }`}
          >
            <Ruler className="w-3 h-3" />
            <span>Rulers</span>
          </button>
          <button
            type="button"
            onClick={() => ed.setShowGrid(!ed.showGrid)}
            title="Toggle Grid (Ctrl+')"
            className={`px-1.5 py-0.5 rounded-xs flex items-center gap-1 transition-colors ${
              ed.showGrid ? 'bg-sky-500/20 text-sky-400' : 'hover:bg-[var(--ws-hover)]'
            }`}
          >
            <Grid3x3 className="w-3 h-3" />
            <span>Grid</span>
          </button>
          <button
            type="button"
            onClick={cycleTheme}
            title="Switch theme (Dark / Midnight / Light)"
            className="px-1.5 py-0.5 rounded-xs flex items-center gap-1 hover:bg-[var(--ws-hover)] capitalize"
          >
            {ed.theme === 'light' ? <Sun className="w-3 h-3" /> : <Moon className="w-3 h-3" />}
            <span>{ed.theme}</span>
          </button>
          <span aria-hidden="true">|</span>
          <div className="flex items-center gap-1 font-mono-nums">
            <button
              type="button"
              aria-label="Zoom Out"
              disabled={!activeDoc}
              onClick={() => ed.setZoom(Math.max(0.1, Number((ed.zoom / 1.25).toFixed(2))))}
              className="px-1 rounded-xs hover:bg-[var(--ws-hover)] disabled:opacity-35"
            >
              -
            </button>
            <button
              type="button"
              title="Reset zoom to 100% (Ctrl+0)"
              disabled={!activeDoc}
              onClick={() => { ed.setZoom(1); ed.setPan({ x: 0, y: 0 }); }}
              className="w-11 text-center text-[var(--ws-text)] hover:text-sky-400 disabled:opacity-40"
            >
              {Math.round(ed.zoom * 100)}%
            </button>
            <button
              type="button"
              aria-label="Zoom In"
              disabled={!activeDoc}
              onClick={() => ed.setZoom(Math.min(8, Number((ed.zoom * 1.25).toFixed(2))))}
              className="px-1 rounded-xs hover:bg-[var(--ws-hover)] disabled:opacity-35"
            >
              +
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
};
