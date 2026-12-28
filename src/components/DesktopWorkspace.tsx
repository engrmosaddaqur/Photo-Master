import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Clock,
  Columns2,
  Download,
  Grid3x3,
  History as HistoryIcon,
  Home,
  Info,
  Layers,
  Lock,
  MessageSquare,
  Monitor,
  Moon,
  Palette,
  PenTool,
  Plus,
  RotateCcw,
  Ruler,
  Search,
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
  Magnet,
  Maximize2,
  Minimize2,
  Printer,
  User,
  Layout,
  Save,
  Eye,
} from 'lucide-react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import { useEditor } from '../state/EditorContext';
import { RightPanelTab } from '../types/editor';
import { CanvasStage } from './CanvasStage';
import { CanvasErrorBoundary } from './CanvasErrorBoundary';
import { openUniversalOpenDialog, openUniversalSaveDialog } from './UniversalFileDialog';
import { UniversalDialog } from './UniversalDialog';
import { SearchableSelect } from './SearchableSelect';
import { QuickAccessActionId, QuickAccessToolbar } from '../workspace/QuickAccessToolbar';
import { installGlobalMiddlePanCursor } from '../workspace/universalToolSystem';
import { FilterGalleryModal } from './FilterGalleryModal';
import {
  AdjustmentStudioModal,
  AdjustmentStudioTab,
  FilterStudioModal,
  FilterStudioTab,
} from './PhotoshopWorkflowModals';
import { SelectStudioModal, SelectStudioTab } from './SelectStudioModal';
import { LayerEngineModal, LayerEngineTab } from './LayerEngineModal';
import { DevPipelineModal, DevPipelineTab } from './DevPipelineModal';
import { BRAND_EMBLEM_URL } from '../services/samplePhotos';
import { StartupScreen } from './StartupScreen';
import {
  PanelDropTarget,
  ToolbarDropTarget,
  WDockConfig,
  WPanelDockedZone,
  WPanelGroupSlot,
  WPanelState,
  WPanelZone,
  WToolbarDockedZone,
  WToolbarId,
  WToolbarState,
  WWorkspacePresetId,
  W_PANEL_CATALOG,
  W_TOOLBAR_META,
  W_TOOLBAR_ORDER,
  W_WORKSPACE_PRESETS,
  WorkspaceEngineState,
  applyToolbarDropTarget,
  applyWorkspacePreset,
  clampFullScreenToolbarPos,
  closePanelInState,
  compactToolbarDockTracks,
  createDefaultWorkspaceState,
  expandSinglePanelFromRail,
  floatAllOpenPanels,
  floatAllVisibleToolbars,
  getVisibleRightColumnPanels,
  getWPanelLabel,
  groupToolbarsIntoTracks,
  loadWorkspaceState,
  movePanelToZone,
  moveToolbarToDockTrack,
  moveToolbarWithinTrack,
  openPanelInState,
  reorderPanelTabOrder,
  saveCustomWorkspacePreset,
  saveWorkspaceState,
  toggleSplitForDock,
  toggleStackPanelInRail,
} from '../workspace/workspaceEngine';
import { ActiveToolbarDrag, StudioToolbarRenderer } from '../workspace/ToolbarSystem';
import { ActivePanelDrag, DockPanelRegion, FloatingPanelWindow } from '../workspace/PanelSystem';
import { WorkspaceManager } from '../workspace/WorkspaceManager';
import { CommandBar, WorkspaceCommandEntry } from '../workspace/CommandBar';
import { FloatingPanelRail } from '../workspace/FloatingPanelRail';

type TopMenuKey =
  | 'file'
  | 'edit'
  | 'image'
  | 'select'
  | 'layer'
  | 'effects'
  | 'colors'
  | 'view'
  | 'window'
  | 'help'
  | null;

type LayoutViewMode = 'model' | 'layout-01' | 'layout-02' | 'presentation';

const ACTIVE_PRESET_KEY = 'photomaster_active_preset_v1';
const UI_PREFS_KEY = 'photomaster_ribbon_prefs_v1';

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

const PANEL_RAIL_ORDER: RightPanelTab[] = PANEL_RAIL_ICONS.map((item) => item.id);

export const DesktopWorkspace: React.FC = () => {
  const ed = useEditor();
  const [ws, setWs] = useState<WorkspaceEngineState>(() => loadWorkspaceState());
  const [openMenu, setOpenMenu] = useState<TopMenuKey>(null);
  const [managerOpen, setManagerOpen] = useState(false);
  const [activeToolbarDrag, setActiveToolbarDrag] = useState<ActiveToolbarDrag | null>(null);
  const [activePanelDrag, setActivePanelDrag] = useState<ActivePanelDrag | null>(null);
  const [floatingZOrder, setFloatingZOrder] = useState<string[]>([]);
  const [activePreset, setActivePreset] = useState<WWorkspacePresetId>(() => {
    try {
      const saved = window.localStorage.getItem(ACTIVE_PRESET_KEY) as WWorkspacePresetId | null;
      return saved && W_WORKSPACE_PRESETS.some((p) => p.id === saved) ? saved : 'graphic-design';
    } catch {
      return 'graphic-design';
    }
  });
  const [commandBarVisible, setCommandBarVisible] = useState<boolean>(() => {
    try {
      const raw = window.localStorage.getItem(UI_PREFS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as { commandBar?: boolean };
        if (typeof parsed.commandBar === 'boolean') return parsed.commandBar;
      }
    } catch {
      // ignore
    }
    return true;
  });
  const [layoutViewMode, setLayoutViewMode] = useState<LayoutViewMode>('model');
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [cursorCoords, setCursorCoords] = useState<{ x: number; y: number } | null>(null);
  const [filterGalleryOpen, setFilterGalleryOpen] = useState(false);
  const [adjStudio, setAdjStudio] = useState<{ open: boolean; tab: AdjustmentStudioTab }>({
    open: false,
    tab: 'levels',
  });
  const [filterStudio, setFilterStudio] = useState<{ open: boolean; tab: FilterStudioTab }>({
    open: false,
    tab: 'gaussian-blur',
  });
  const [selectStudio, setSelectStudio] = useState<{ open: boolean; tab: SelectStudioTab }>({
    open: false,
    tab: 'modify',
  });
  const [layerEngine, setLayerEngine] = useState<{ open: boolean; tab: LayerEngineTab }>({
    open: false,
    tab: 'styles',
  });
  const [devPipeline, setDevPipeline] = useState<{ open: boolean; tab: DevPipelineTab }>({
    open: false,
    tab: 'code',
  });
  const [pendingCloseDocId, setPendingCloseDocId] = useState<string | null>(null);
  const [displayModalOpen, setDisplayModalOpen] = useState(false);
  const [screenInfo, setScreenInfo] = useState<{
    viewportW: number;
    viewportH: number;
    availW: number;
    availH: number;
    dpr: number;
    isExtended: boolean;
  }>(() => ({
    viewportW: typeof window !== 'undefined' ? window.innerWidth : 1280,
    viewportH: typeof window !== 'undefined' ? window.innerHeight : 720,
    availW: typeof window !== 'undefined' ? window.screen?.availWidth ?? 1280 : 1280,
    availH: typeof window !== 'undefined' ? window.screen?.availHeight ?? 720 : 720,
    dpr: typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1,
    isExtended:
      typeof window !== 'undefined'
        ? Boolean((window.screen as unknown as { isExtended?: boolean })?.isExtended)
        : false,
  }));

  const menuContainerRef = useRef<HTMLDivElement | null>(null);
  const commandInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const cleanupMiddlePan = installGlobalMiddlePanCursor();
    return () => {
      cleanupMiddlePan();
    };
  }, []);

  // Persist every workspace layout change cleanly
  useEffect(() => {
    saveWorkspaceState(ws);
  }, [ws]);

  useEffect(() => {
    try {
      window.localStorage.setItem(ACTIVE_PRESET_KEY, activePreset);
    } catch {
      // ignore
    }
  }, [activePreset]);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        UI_PREFS_KEY,
        JSON.stringify({ commandBar: commandBarVisible })
      );
    } catch {
      // ignore
    }
  }, [commandBarVisible]);

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    const onResize = () => {
      const next = {
        viewportW: window.innerWidth,
        viewportH: window.innerHeight,
        availW: window.screen?.availWidth ?? window.innerWidth,
        availH: window.screen?.availHeight ?? window.innerHeight,
        dpr: window.devicePixelRatio || 1,
        isExtended: Boolean((window.screen as unknown as { isExtended?: boolean })?.isExtended),
      };
      setScreenInfo((prev) =>
        prev.viewportW === next.viewportW &&
        prev.viewportH === next.viewportH &&
        prev.availW === next.availW &&
        prev.availH === next.availH &&
        prev.dpr === next.dpr &&
        prev.isExtended === next.isExtended
          ? prev
          : next
      );
      try {
        window.localStorage.setItem(
          'photomaster_window_state_v1',
          JSON.stringify({
            ...next,
            screenX: window.screenX,
            screenY: window.screenY,
            savedAt: Date.now(),
          })
        );
      } catch {
        // ignore storage errors
      }
    };
    onResize();
    document.addEventListener('fullscreenchange', onFsChange);
    window.addEventListener('resize', onResize);
    return () => {
      document.removeEventListener('fullscreenchange', onFsChange);
      window.removeEventListener('resize', onResize);
    };
  }, []);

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

  const bringFloatingToFront = useCallback((key: string) => {
    setFloatingZOrder((prev) => {
      if (prev[prev.length - 1] === key) return prev;
      return [...prev.filter((k) => k !== key), key];
    });
  }, []);

  const getFloatingZ = useCallback(
    (key: string) => {
      const idx = floatingZOrder.indexOf(key);
      return Math.min(99, 70 + (idx === -1 ? 0 : idx + 1));
    },
    [floatingZOrder]
  );

  const dockKeyFor = (side: WPanelDockedZone): 'leftDock' | 'rightDock' | 'topDock' | 'bottomDock' =>
    side === 'left'
      ? 'leftDock'
      : side === 'right'
        ? 'rightDock'
        : side === 'top'
          ? 'topDock'
          : 'bottomDock';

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
        const pos = clampFullScreenToolbarPos(cursor.x - 24, cursor.y - 14);
        bringFloatingToFront(`tb:${sourceId}`);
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
    [ed, bringFloatingToFront]
  );

  const handleFloatAllToolbars = useCallback(() => {
    setWs((prev) => floatAllVisibleToolbars(prev));
    ed.showToast('All unlocked visible toolbars floated');
  }, [ed]);

  const handleFloatAllPanels = useCallback(() => {
    setWs((prev) => floatAllOpenPanels(prev));
    ed.showToast('All unlocked open panels floated');
  }, [ed]);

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

  const movePanel = useCallback(
    (
      id: RightPanelTab,
      zone: WPanelZone,
      slot: WPanelGroupSlot = 'primary',
      floatPos?: { x: number; y: number }
    ) => {
      if (zone === 'floating') {
        bringFloatingToFront(`panel:${id}`);
      }
      setWs((prev) => movePanelToZone(prev, id, zone, slot, false, floatPos));
    },
    [bringFloatingToFront]
  );

  const handleCommitPanelDrag = useCallback(
    (
      panelId: RightPanelTab,
      target: PanelDropTarget | null,
      cursor: { x: number; y: number }
    ) => {
      const label = getWPanelLabel(panelId);
      if (target) {
        setWs((prev) => movePanelToZone(prev, panelId, target.zone, 'primary'));
        ed.showToast(`${label} → ${target.label}`);
      } else {
        bringFloatingToFront(`panel:${panelId}`);
        setWs((prev) =>
          movePanelToZone(prev, panelId, 'floating', 'primary', false, {
            x: cursor.x - 140,
            y: cursor.y - 16,
          })
        );
      }
    },
    [ed, bringFloatingToFront]
  );

  const closePanel = useCallback((id: RightPanelTab) => {
    setWs((prev) => closePanelInState(prev, id));
  }, []);

  const openOrTogglePanel = useCallback((id: RightPanelTab) => {
    setWs((prev) => {
      const p = prev.panels[id];
      if (!p) return prev;
      const isDockActive = (zone: WPanelDockedZone) => {
        const d = prev[dockKeyFor(zone)];
        return d.activePrimary === id || (d.splitActive && d.activeSecondary === id);
      };
      if (
        p.open &&
        ((p.zone !== 'floating' && isDockActive(p.zone)) || p.zone === 'floating')
      ) {
        return closePanelInState(prev, id);
      }
      return openPanelInState(prev, id);
    });
  }, []);

  const togglePanelOpenFromManager = useCallback((id: RightPanelTab) => {
    setWs((prev) => (prev.panels[id]?.open ? closePanelInState(prev, id) : openPanelInState(prev, id)));
  }, []);

  const handleRailPanelSingleClick = useCallback((id: RightPanelTab) => {
    setWs((prev) => expandSinglePanelFromRail(prev, id));
  }, []);

  const handleRailPanelDoubleClick = useCallback((id: RightPanelTab) => {
    setWs((prev) => toggleStackPanelInRail(prev, id, PANEL_RAIL_ORDER));
  }, []);

  const collapseAllRightPanels = useCallback(() => {
    setWs((prev) => {
      const visible = getVisibleRightColumnPanels(prev);
      return visible.reduce((acc, id) => closePanelInState(acc, id), prev);
    });
  }, []);

  const expandRightPanelFromRail = useCallback((id: RightPanelTab) => {
    setWs((prev) => openPanelInState(prev, id));
  }, []);

  const visibleRightColumnIds = useMemo(() => getVisibleRightColumnPanels(ws), [ws]);

  const selectDockTab = useCallback((side: WPanelDockedZone, slot: WPanelGroupSlot, tabId: RightPanelTab) => {
    setWs((prev) => {
      const key = dockKeyFor(side);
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

  const updateDock = useCallback((side: WPanelDockedZone, patch: Partial<WDockConfig>) => {
    setWs((prev) => {
      const key = dockKeyFor(side);
      return {
        ...prev,
        [key]: { ...prev[key], ...patch },
      };
    });
  }, []);

  const toggleSplitDock = useCallback((side: WPanelDockedZone, panelId?: RightPanelTab) => {
    setWs((prev) => toggleSplitForDock(prev, side, panelId));
  }, []);

  const toggleSplitForFloating = useCallback((panelId: RightPanelTab) => {
    setWs((prev) => toggleSplitForDock(prev, 'right', panelId));
  }, []);

  const reorderTab = useCallback(
    (side: WPanelDockedZone, slot: WPanelGroupSlot, fromId: RightPanelTab, toId: RightPanelTab) => {
      setWs((prev) => reorderPanelTabOrder(prev, side, slot, fromId, toId));
    },
    []
  );

  const resetDefaultLayout = useCallback(() => {
    const fresh = createDefaultWorkspaceState();
    setWs(fresh);
    saveWorkspaceState(fresh);
    setActivePreset('graphic-design');
    setCommandBarVisible(true);
    setLayoutViewMode('model');
    ed.showToast('Default workspace layout restored');
  }, [ed]);

  const handleApplyPreset = useCallback(
    (presetId: WWorkspacePresetId) => {
      setWs((prev) => applyWorkspacePreset(presetId, prev));
      setActivePreset(presetId);
      const label = W_WORKSPACE_PRESETS.find((p) => p.id === presetId)?.label ?? presetId;
      ed.showToast(`${label} workspace applied`);
    },
    [ed]
  );

  const handleSaveCustomPreset = useCallback(() => {
    saveCustomWorkspacePreset(ws);
    setActivePreset('custom');
    ed.showToast('Current layout saved as Custom Workspace');
  }, [ws, ed]);

  const toggleFullscreen = useCallback(() => {
    try {
      if (document.fullscreenElement) {
        void document.exitFullscreen?.();
      } else {
        void document.documentElement.requestFullscreen?.();
      }
    } catch {
      setLayoutViewMode((m) => (m === 'presentation' ? 'model' : 'presentation'));
    }
  }, []);

  // Global keyboard shortcuts for toolbars, Ctrl+K command bar & layout reset
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      // Ctrl+K / Cmd+K focuses Command & Search Bar
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandBarVisible(true);
        setTimeout(() => commandInputRef.current?.focus(), 0);
        return;
      }

      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable)
      ) {
        return;
      }

      // Alt+1..9 toggles individual universal Photoshop toolbars independently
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
  const activeDocFormat = useMemo(() => {
    if (!activeDoc?.name) return 'PMD';
    const parts = activeDoc.name.split('.');
    const ext = parts.length > 1 ? parts[parts.length - 1].toUpperCase() : 'PMD';
    return ext.length <= 5 ? ext : 'PMD';
  }, [activeDoc?.name]);

  const estDocSizeMb = useMemo(() => {
    if (!activeDoc) return '0.0';
    const bytesPerChannel = (activeDoc.bitDepth ?? 8) / 8;
    const rawBytes = activeDoc.width * activeDoc.height * 4 * bytesPerChannel * Math.max(1, activeDoc.layers.length * 0.45 + 0.55);
    return (rawBytes / (1024 * 1024)).toFixed(1);
  }, [activeDoc]);

  const commandEntries = useMemo<WorkspaceCommandEntry[]>(() => {
    const cmds: WorkspaceCommandEntry[] = [
      { id: 'cmd-open', command: 'OPEN IMAGE', label: 'Open Image / PSD / PSB / RAW', category: 'Command', shortcut: 'Ctrl+O', run: () => openUniversalOpenDialog() },
      { id: 'cmd-new', command: 'NEW DOCUMENT', label: 'Create New Canvas', category: 'Command', shortcut: 'Ctrl+N', run: () => ed.setNewDocModalOpen(true) },
      { id: 'cmd-save', command: 'SAVE PROJECT', label: 'Save Current Project', category: 'Command', shortcut: 'Ctrl+S', run: () => void ed.saveCurrentProject() },
      { id: 'cmd-save-pmd', command: 'SAVE AS PMD', label: 'Save As Photo Master (.pmd)', category: 'Command', run: () => openUniversalSaveDialog('pmd') },
      { id: 'cmd-resize', command: 'RESIZE IMAGE', label: 'Open Image Size Dialog', category: 'Command', shortcut: 'Alt+Ctrl+I', run: () => ed.setImageSizeModalOpen(true) },
      { id: 'cmd-canvas-size', command: 'CANVAS SIZE', label: 'Open Canvas Size Dialog', category: 'Command', run: () => ed.setCanvasSizeModalOpen(true) },
      { id: 'cmd-new-layer', command: 'CREATE NEW LAYER', label: 'Add Raster Layer', category: 'Command', shortcut: 'Shift+Ctrl+N', run: () => ed.addLayer('paint') },
      { id: 'cmd-dup-layer', command: 'DUPLICATE LAYER', label: 'Duplicate Active Layer', category: 'Command', shortcut: 'Ctrl+J', run: () => activeDoc?.selectedLayerId && ed.duplicateLayer(activeDoc.selectedLayerId) },
      { id: 'cmd-group-layer', command: 'GROUP LAYER', label: 'Group Selected Layer', category: 'Command', shortcut: 'Ctrl+G', run: () => ed.groupSelectedLayer() },
      { id: 'cmd-blur', command: 'APPLY BLUR', label: 'Open Gaussian Blur Studio', category: 'Command', run: () => setFilterStudio({ open: true, tab: 'gaussian-blur' }) },
      { id: 'cmd-sharpen', command: 'APPLY SHARPEN', label: 'Open Unsharp Mask Studio', category: 'Command', run: () => setFilterStudio({ open: true, tab: 'unsharp-mask' }) },
      { id: 'cmd-gallery', command: 'FILTER GALLERY', label: 'Open Artistic Filter Gallery', category: 'Command', run: () => setFilterGalleryOpen(true) },
      { id: 'cmd-auto', command: 'AUTO ENHANCE', label: 'Run One-Click Auto Enhance', category: 'Command', run: () => void ed.runAutoEnhance('balanced') },
      { id: 'cmd-export-png', command: 'EXPORT PNG', label: 'Open Export Dialog', category: 'Command', shortcut: 'Ctrl+E', run: () => ed.setExportModalOpen(true) },
      { id: 'cmd-print', command: 'PRINT PREVIEW', label: 'Open Print & Multi-page Layout', category: 'Command', shortcut: 'Ctrl+P', run: () => ed.openPrintModal() },
      { id: 'cmd-batch', command: 'BATCH PROCESS', label: 'Batch Image Processor', category: 'Command', run: () => ed.openBatchModal() },
      { id: 'cmd-fit', command: 'FIT SCREEN', label: 'Reset Zoom to 100%', category: 'View', shortcut: 'Ctrl+0', run: () => { ed.setZoom(1); ed.setPan({ x: 0, y: 0 }); } },
      { id: 'cmd-zoom-in', command: 'ZOOM IN', label: 'Zoom In Canvas', category: 'View', shortcut: 'Ctrl++', run: () => ed.setZoom(Math.min(8, Number((ed.zoom * 1.25).toFixed(2)))) },
      { id: 'cmd-zoom-out', command: 'ZOOM OUT', label: 'Zoom Out Canvas', category: 'View', shortcut: 'Ctrl+-', run: () => ed.setZoom(Math.max(0.1, Number((ed.zoom / 1.25).toFixed(2)))) },
      { id: 'cmd-grid', command: 'TOGGLE GRID', label: 'Show / Hide Grid', category: 'View', shortcut: "Ctrl+'", run: () => ed.setShowGrid(!ed.showGrid) },
      { id: 'cmd-rulers', command: 'TOGGLE RULERS', label: 'Show / Hide Rulers', category: 'View', shortcut: 'Ctrl+R', run: () => ed.setShowRulers(!ed.showRulers) },
      { id: 'cmd-snap', command: 'TOGGLE SNAP', label: 'Enable / Disable Snap', category: 'View', run: () => ed.setSnapToGuides(!ed.snapToGuides) },
      { id: 'cmd-fs', command: 'FULL SCREEN', label: 'Toggle Full Screen Editing', category: 'View', run: () => toggleFullscreen() },
      { id: 'cmd-model', command: 'MODEL VIEW', label: 'Switch to Model Canvas Tab', category: 'View', run: () => setLayoutViewMode('model') },
      { id: 'cmd-l1', command: 'LAYOUT 01', label: 'Switch to Portrait Print Layout', category: 'View', run: () => setLayoutViewMode('layout-01') },
      { id: 'cmd-l2', command: 'LAYOUT 02', label: 'Switch to Landscape Print Layout', category: 'View', run: () => setLayoutViewMode('layout-02') },
      { id: 'cmd-pres', command: 'PRESENTATION', label: 'Enter Presentation Mode', category: 'View', run: () => setLayoutViewMode('presentation') },
      { id: 'cmd-reset', command: 'RESET LAYOUT', label: 'Reset Default Workspace Layout', category: 'Command', shortcut: 'Alt+Shift+0', run: () => resetDefaultLayout() },
      { id: 'cmd-ws', command: 'CUSTOMIZE WORKSPACE', label: 'Open Workspace Manager', category: 'Command', run: () => setManagerOpen(true) },
    ];
    for (const p of W_PANEL_CATALOG) {
      cmds.push({
        id: `panel-${p.id}`,
        command: `PANEL ${p.label.toUpperCase()}`,
        label: `Toggle ${p.label} Panel`,
        category: 'Panel',
        shortcut: p.shortcut,
        run: () => openOrTogglePanel(p.id),
      });
    }
    for (const id of W_TOOLBAR_ORDER) {
      const meta = W_TOOLBAR_META[id];
      cmds.push({
        id: `tb-${id}`,
        command: `TOOLBAR ${meta.shortLabel.toUpperCase()}`,
        label: `Toggle ${meta.label}`,
        category: 'Toolbar',
        shortcut: meta.shortcut,
        run: () => updateToolbar(id, { visible: !ws.toolbars[id].visible }),
      });
    }
    return cmds;
  }, [ed, activeDoc, openOrTogglePanel, updateToolbar, ws.toolbars, resetDefaultLayout, toggleFullscreen]);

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
      className={`px-2 py-0.5 rounded-xs text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors ${
        openMenu === key
          ? 'bg-sky-500 text-white'
          : 'text-[var(--ws-muted)] hover:text-[var(--ws-text)] hover:bg-[var(--ws-hover)]'
      }`}
    >
      {label}
    </button>
  );

  const isPresentation = layoutViewMode === 'presentation' || ed.screenMode === 'fullscreen';
  const isFullscreenMenus = !isPresentation && ed.screenMode === 'fullscreen-menus';
  const showStartup = !isPresentation && (!activeDoc || ed.showHomeScreen);

  return (
    <MotionConfig reducedMotion="user">
    <div className="h-[100dvh] w-full max-w-[100vw] overflow-hidden flex flex-col bg-[var(--ws-canvas)] text-[var(--ws-text)] select-none">
      {/* 1. TITLE BAR (fit-to-screen; hidden in fullscreen-menus and presentation mode) */}
      {!isPresentation && !isFullscreenMenus && (
        <header className="h-10 px-2 sm:px-3 border-b border-[var(--ws-border)] bg-[var(--ws-header)] flex items-center justify-between gap-2 shrink-0 z-[65] overflow-hidden">
          {/* Left: Brand & Active Document Status */}
          <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 flex-1 overflow-hidden">
            {activeDoc && !ed.showHomeScreen && (
              <button
                type="button"
                aria-label="Open Startup Screen"
                title="Startup Screen (Recent & Templates)"
                onClick={() => ed.setShowHomeScreen(true)}
                className="h-6 w-6 rounded-xs border border-[var(--ws-border)] hover:bg-[var(--ws-hover)] text-[var(--ws-muted)] hover:text-sky-400 flex items-center justify-center shrink-0 transition-colors"
              >
                <Home className="w-3.5 h-3.5" />
              </button>
            )}
            <img
              src={BRAND_EMBLEM_URL}
              alt="Photo Master"
              className="w-6 h-6 rounded-sm object-cover shrink-0"
            />
            <span className="hidden sm:inline font-display text-xs font-semibold tracking-tight whitespace-nowrap shrink-0">
              PHOTO MASTER
            </span>
            <span className="hidden xl:inline text-[10px] text-[var(--ws-muted)] font-mono-nums shrink-0">v1.0</span>
            {activeDoc && !ed.showHomeScreen && (
              <>
                <span aria-hidden="true" className="hidden md:inline text-[var(--ws-border-strong)] shrink-0">|</span>
                <span className="hidden md:inline text-[11px] font-medium truncate min-w-0 max-w-52">{activeDoc.name}</span>
                <span className="hidden lg:inline-flex px-1.5 py-0.5 rounded-xs bg-sky-500/15 text-sky-400 text-[9px] font-semibold font-mono-nums shrink-0">
                  {activeDocFormat}
                </span>
                <span
                  title={activeDoc.isDraft || activeDoc.historyIndex > 0 ? 'Unsaved changes' : 'Saved'}
                  className={`hidden md:inline-flex items-center gap-1 text-[10px] whitespace-nowrap shrink-0 ${
                    activeDoc.isDraft || activeDoc.historyIndex > 0 ? 'text-amber-400' : 'text-emerald-400'
                  }`}
                >
                  <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${activeDoc.isDraft || activeDoc.historyIndex > 0 ? 'bg-amber-400' : 'bg-emerald-400'}`} />
                  <span className="hidden xl:inline">
                    {activeDoc.isDraft || activeDoc.historyIndex > 0 ? 'Unsaved' : 'Saved'}
                  </span>
                </span>
              </>
            )}
          </div>

          {/* Quick Access Toolbar (customizable, localStorage-persisted) */}
          <QuickAccessToolbar
            className="hidden md:flex border-l border-[var(--ws-border)] pl-1.5 mr-1"
            disabledActions={{
              save: !activeDoc,
              'save-as': !activeDoc,
              undo: !ed.canUndo,
              redo: !ed.canRedo,
              export: !activeDoc,
              print: !activeDoc,
              'fit-screen': !activeDoc,
            }}
            onAction={(actionId: QuickAccessActionId) => {
              switch (actionId) {
                case 'new':
                  ed.setNewDocModalOpen(true);
                  break;
                case 'open':
                  openUniversalOpenDialog();
                  break;
                case 'save':
                  if (activeDoc) void ed.saveCurrentProject();
                  break;
                case 'save-as':
                  if (activeDoc) openUniversalSaveDialog('pmd');
                  break;
                case 'undo':
                  ed.undo();
                  break;
                case 'redo':
                  ed.redo();
                  break;
                case 'export':
                  if (activeDoc) ed.setExportModalOpen(true);
                  break;
                case 'print':
                  if (activeDoc) ed.openPrintModal();
                  break;
                case 'command-palette':
                  setCommandBarVisible(true);
                  window.setTimeout(() => commandInputRef.current?.focus(), 0);
                  break;
                case 'fit-screen':
                  if (activeDoc) {
                    ed.setZoom(1);
                    ed.setPan({ x: 0, y: 0 });
                  }
                  break;
                case 'toggle-theme':
                  cycleTheme();
                  break;
              }
            }}
          />

          {/* Right: Workspace Selector, User Profile, Quick Settings, Window Controls, Export */}
          <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
            <SearchableSelect<WWorkspacePresetId>
              ariaLabel="Workspace Preset"
              searchPlaceholder="Filter presets..."
              value={activePreset}
              options={W_WORKSPACE_PRESETS.map((preset) => ({
                value: preset.id,
                label: preset.label,
                description: preset.description,
              }))}
              onChange={(presetId) => handleApplyPreset(presetId)}
              className="hidden sm:block"
              dropdownWidthClass="w-60"
            />
            <button
              type="button"
              aria-label="Developer Profile"
              title="Developer Profile: Mosaddaq"
              onClick={() => ed.setAboutModalOpen(true)}
              className="hidden sm:flex h-6 px-1.5 xl:px-2 rounded-xs border border-[var(--ws-border)] hover:bg-[var(--ws-hover)] text-[10px] text-[var(--ws-muted)] hover:text-[var(--ws-text)] items-center gap-1 whitespace-nowrap shrink-0"
            >
              <User className="w-3 h-3 text-sky-400" />
              <span className="hidden xl:inline">Mosaddaq</span>
            </button>
            <button
              type="button"
              title="Quick Settings & Preferences"
              aria-label="Quick Settings"
              onClick={() => ed.setSettingsModalOpen(true)}
              className="h-6 w-6 rounded-xs border border-[var(--ws-border)] hover:bg-[var(--ws-hover)] text-[var(--ws-muted)] hover:text-[var(--ws-text)] flex items-center justify-center shrink-0"
            >
              <Settings className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              title="Customize Toolbars & Panels"
              aria-label="Customize Workspace"
              onClick={() => setManagerOpen(true)}
              className="h-6 px-1.5 lg:px-2 rounded-xs border border-[var(--ws-border)] hover:bg-[var(--ws-hover)] text-[10px] font-medium flex items-center gap-1 whitespace-nowrap shrink-0"
            >
              <SlidersHorizontal className="w-3 h-3" />
              <span className="hidden lg:inline">Workspace</span>
            </button>
            <button
              type="button"
              aria-label={isFullscreen ? 'Exit Full Screen' : 'Full Screen'}
              title={isFullscreen ? 'Restore Window' : 'Maximize / Full Screen'}
              onClick={toggleFullscreen}
              className="h-6 w-6 rounded-xs border border-[var(--ws-border)] hover:bg-[var(--ws-hover)] text-[var(--ws-muted)] hover:text-[var(--ws-text)] flex items-center justify-center shrink-0"
            >
              {isFullscreen ? <Minimize2 className="w-3 h-3" /> : <Maximize2 className="w-3 h-3" />}
            </button>
            <button
              type="button"
              aria-label="Export"
              title="Export Image (Ctrl+E)"
              disabled={!activeDoc}
              onClick={() => ed.setExportModalOpen(true)}
              className="h-6 px-1.5 md:px-2.5 rounded-xs bg-sky-500 hover:bg-sky-400 text-white text-[11px] font-medium flex items-center gap-1 whitespace-nowrap shrink-0 disabled:opacity-40 transition-colors"
            >
              <Download className="w-3 h-3" />
              <span className="hidden md:inline">Export</span>
            </button>
          </div>
        </header>
      )}

      {/* 2. MAIN MENU BAR (10 PDF Menus — horizontally scrollable inside screen without clipping dropdowns) */}
      {!isPresentation && (
        <nav
          aria-label="Main Menu Bar"
          className="h-7 px-1.5 sm:px-2 border-b border-[var(--ws-border)] bg-[var(--ws-surface)] flex items-center justify-between gap-2 shrink-0 z-[60]"
        >
          <div ref={menuContainerRef} className="relative flex-1 min-w-0">
            <div className="flex items-center gap-0.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {renderMenuButton('file', 'File')}
              {renderMenuButton('edit', 'Edit')}
              {renderMenuButton('image', 'Image')}
              {renderMenuButton('select', 'Select')}
              {renderMenuButton('layer', 'Layer')}
              {renderMenuButton('effects', 'Effects')}
              {renderMenuButton('colors', 'Colors')}
              {renderMenuButton('view', 'View')}
              {renderMenuButton('window', 'Window')}
              {renderMenuButton('help', 'Help')}
            </div>

            <AnimatePresence>
            {openMenu && (
              <motion.div
                key={`top-menu-${openMenu}`}
                role="menu"
                initial={{ opacity: 0, y: -4, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -4, scale: 0.97 }}
                transition={{ type: 'spring', stiffness: 460, damping: 34, mass: 0.65 }}
                style={{ transformOrigin: 'top left' }}
                className="absolute top-full left-0 mt-1 z-[160] w-64 rounded-md border border-[var(--ws-border-strong)] bg-[var(--ws-menu)] text-[var(--ws-text)] shadow-2xl p-1.5 text-xs space-y-0.5"
              >
                {openMenu === 'file' && (
                  <>
                    <button type="button" role="menuitem" onClick={() => { ed.setNewDocModalOpen(true); setOpenMenu(null); }} className="w-full px-2.5 py-1.5 rounded-xs flex items-center justify-between hover:bg-sky-500 hover:text-white">
                      <span>New Document</span><span className="text-[10px] opacity-70 font-mono-nums">Ctrl+N</span>
                    </button>
                    <button type="button" role="menuitem" onClick={() => { openUniversalOpenDialog(); setOpenMenu(null); }} className="w-full px-2.5 py-1.5 rounded-xs flex items-center justify-between hover:bg-sky-500 hover:text-white">
                      <span>Open / Import...</span><span className="text-[10px] opacity-70 font-mono-nums">Ctrl+O</span>
                    </button>
                    <button type="button" role="menuitem" disabled={!activeDoc} onClick={() => { void ed.saveCurrentProject(); setOpenMenu(null); }} className="w-full px-2.5 py-1.5 rounded-xs flex items-center justify-between hover:bg-sky-500 hover:text-white disabled:opacity-35">
                      <span>Save Project</span><span className="text-[10px] opacity-70 font-mono-nums">Ctrl+S</span>
                    </button>
                    <button type="button" role="menuitem" disabled={!activeDoc} onClick={() => { openUniversalSaveDialog('pmd'); setOpenMenu(null); }} className="w-full px-2.5 py-1.5 rounded-xs flex items-center justify-between hover:bg-sky-500 hover:text-white disabled:opacity-35">
                      <span>Save As (.pmd)...</span><span className="text-[10px] opacity-70 font-mono-nums">Ctrl+Shift+S</span>
                    </button>
                    <div className="my-1 border-t border-[var(--ws-border)]" />
                    <button type="button" role="menuitem" onClick={() => { ed.openBatchModal(); setOpenMenu(null); }} className="w-full px-2.5 py-1.5 rounded-xs flex items-center justify-between hover:bg-sky-500 hover:text-white">
                      <span>Batch Process...</span>
                    </button>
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
                    <button type="button" role="menuitem" disabled={!activeDoc} onClick={() => { void ed.cutSelectionToClipboard(); setOpenMenu(null); }} className="w-full px-2.5 py-1.5 rounded-xs flex items-center justify-between hover:bg-sky-500 hover:text-white disabled:opacity-35">
                      <span>Cut</span><span className="text-[10px] opacity-70 font-mono-nums">Ctrl+X</span>
                    </button>
                    <button type="button" role="menuitem" disabled={!activeDoc} onClick={() => { void ed.copySelectionToClipboard(); setOpenMenu(null); }} className="w-full px-2.5 py-1.5 rounded-xs flex items-center justify-between hover:bg-sky-500 hover:text-white disabled:opacity-35">
                      <span>Copy</span><span className="text-[10px] opacity-70 font-mono-nums">Ctrl+C</span>
                    </button>
                    <button type="button" role="menuitem" disabled={!activeDoc} onClick={() => { void ed.pasteClipboard(); setOpenMenu(null); }} className="w-full px-2.5 py-1.5 rounded-xs flex items-center justify-between hover:bg-sky-500 hover:text-white disabled:opacity-35">
                      <span>Paste</span><span className="text-[10px] opacity-70 font-mono-nums">Ctrl+V</span>
                    </button>
                    <div className="my-1 border-t border-[var(--ws-border)]" />
                    <button type="button" role="menuitem" disabled={!activeDoc} onClick={() => { ed.setMeshWarpModalOpen(true); setOpenMenu(null); }} className="w-full px-2.5 py-1.5 rounded-xs flex items-center justify-between hover:bg-sky-500 hover:text-white disabled:opacity-35">
                      <span>Perspective / Warp...</span>
                    </button>
                    <button type="button" role="menuitem" onClick={() => { ed.setSettingsModalOpen(true); setOpenMenu(null); }} className="w-full px-2.5 py-1.5 rounded-xs flex items-center justify-between hover:bg-sky-500 hover:text-white">
                      <span>Preferences...</span>
                    </button>
                  </>
                )}

                {openMenu === 'image' && (
                  <>
                    <button type="button" role="menuitem" disabled={!activeDoc} onClick={() => { ed.setImageSizeModalOpen(true); setOpenMenu(null); }} className="w-full px-2.5 py-1.5 rounded-xs flex items-center justify-between hover:bg-sky-500 hover:text-white disabled:opacity-35">
                      <span>Image Size...</span><span className="text-[10px] opacity-70 font-mono-nums">Alt+Ctrl+I</span>
                    </button>
                    <button type="button" role="menuitem" disabled={!activeDoc} onClick={() => { ed.setCanvasSizeModalOpen(true); setOpenMenu(null); }} className="w-full px-2.5 py-1.5 rounded-xs flex items-center justify-between hover:bg-sky-500 hover:text-white disabled:opacity-35">
                      <span>Canvas Size...</span>
                    </button>
                    <button type="button" role="menuitem" disabled={!activeDoc} onClick={() => { ed.setResolutionModalOpen(true); setOpenMenu(null); }} className="w-full px-2.5 py-1.5 rounded-xs flex items-center justify-between hover:bg-sky-500 hover:text-white disabled:opacity-35">
                      <span>Enhance Resolution...</span>
                    </button>
                    <div className="my-1 border-t border-[var(--ws-border)]" />
                    <button type="button" role="menuitem" disabled={!activeDoc} onClick={() => { ed.updateTransform({ rotation90: (((activeDoc?.transform?.rotation90 ?? 0) + 90) % 360) as 0 | 90 | 180 | 270 }); setOpenMenu(null); }} className="w-full px-2.5 py-1.5 rounded-xs flex items-center justify-between hover:bg-sky-500 hover:text-white disabled:opacity-35">
                      <span>Rotate 90° CW</span>
                    </button>
                    <button type="button" role="menuitem" disabled={!activeDoc} onClick={() => { ed.updateTransform({ rotation90: (((activeDoc?.transform?.rotation90 ?? 0) + 270) % 360) as 0 | 90 | 180 | 270 }); setOpenMenu(null); }} className="w-full px-2.5 py-1.5 rounded-xs flex items-center justify-between hover:bg-sky-500 hover:text-white disabled:opacity-35">
                      <span>Rotate 90° CCW</span>
                    </button>
                    <button type="button" role="menuitem" disabled={!activeDoc} onClick={() => { ed.updateTransform({ flipH: !activeDoc?.transform?.flipH }); setOpenMenu(null); }} className="w-full px-2.5 py-1.5 rounded-xs flex items-center justify-between hover:bg-sky-500 hover:text-white disabled:opacity-35">
                      <span>Flip Horizontal</span>
                    </button>
                    <button type="button" role="menuitem" disabled={!activeDoc} onClick={() => { ed.updateTransform({ flipV: !activeDoc?.transform?.flipV }); setOpenMenu(null); }} className="w-full px-2.5 py-1.5 rounded-xs flex items-center justify-between hover:bg-sky-500 hover:text-white disabled:opacity-35">
                      <span>Flip Vertical</span>
                    </button>
                    <div className="my-1 border-t border-[var(--ws-border)]" />
                    <button type="button" role="menuitem" disabled={!activeDoc} onClick={() => { void ed.runAutoEnhance('balanced'); setOpenMenu(null); }} className="w-full px-2.5 py-1.5 rounded-xs flex items-center justify-between hover:bg-sky-500 hover:text-white disabled:opacity-35">
                      <span>Auto Enhance</span>
                    </button>
                  </>
                )}

                {openMenu === 'select' && (
                  <>
                    <button type="button" role="menuitem" onClick={() => { ed.setActiveTool('marquee'); setOpenMenu(null); }} className="w-full px-2.5 py-1.5 rounded-xs flex items-center justify-between hover:bg-sky-500 hover:text-white">
                      <span>Rectangle Selection</span><span className="text-[10px] opacity-70 font-mono-nums">M</span>
                    </button>
                    <button type="button" role="menuitem" onClick={() => { ed.setActiveTool('lasso'); setOpenMenu(null); }} className="w-full px-2.5 py-1.5 rounded-xs flex items-center justify-between hover:bg-sky-500 hover:text-white">
                      <span>Lasso Selection</span><span className="text-[10px] opacity-70 font-mono-nums">L</span>
                    </button>
                    <button type="button" role="menuitem" disabled={!activeDoc} onClick={() => { ed.invertActiveSelection(); setOpenMenu(null); }} className="w-full px-2.5 py-1.5 rounded-xs flex items-center justify-between hover:bg-sky-500 hover:text-white disabled:opacity-35">
                      <span>Invert Selection</span><span className="text-[10px] opacity-70 font-mono-nums">Ctrl+Shift+I</span>
                    </button>
                    <button type="button" role="menuitem" disabled={!activeDoc} onClick={() => { ed.reselectLastSelection(); setOpenMenu(null); }} className="w-full px-2.5 py-1.5 rounded-xs flex items-center justify-between hover:bg-sky-500 hover:text-white disabled:opacity-35">
                      <span>Reselect</span>
                    </button>
                    <div className="my-1 border-t border-[var(--ws-border)]" />
                    <button type="button" role="menuitem" onClick={() => { setSelectStudio({ open: true, tab: 'modify' }); setOpenMenu(null); }} className="w-full px-2.5 py-1.5 rounded-xs flex items-center justify-between hover:bg-sky-500 hover:text-white">
                      <span>Modify Selection Studio...</span>
                    </button>
                    <button type="button" role="menuitem" onClick={() => { ed.setColorRangeModalOpen(true); setOpenMenu(null); }} className="w-full px-2.5 py-1.5 rounded-xs flex items-center justify-between hover:bg-sky-500 hover:text-white">
                      <span>Color Range...</span>
                    </button>
                    <button type="button" role="menuitem" onClick={() => { ed.setSelectAndMaskModalOpen(true); setOpenMenu(null); }} className="w-full px-2.5 py-1.5 rounded-xs flex items-center justify-between hover:bg-sky-500 hover:text-white">
                      <span>Select and Mask...</span>
                    </button>
                  </>
                )}

                {openMenu === 'layer' && (
                  <>
                    <button type="button" role="menuitem" disabled={!activeDoc} onClick={() => { ed.addLayer('paint'); setOpenMenu(null); }} className="w-full px-2.5 py-1.5 rounded-xs flex items-center justify-between hover:bg-sky-500 hover:text-white disabled:opacity-35">
                      <span>New Raster Layer</span><span className="text-[10px] opacity-70 font-mono-nums">Ctrl+Shift+N</span>
                    </button>
                    <button type="button" role="menuitem" disabled={!activeDoc?.selectedLayerId} onClick={() => { activeDoc?.selectedLayerId && ed.duplicateLayer(activeDoc.selectedLayerId); setOpenMenu(null); }} className="w-full px-2.5 py-1.5 rounded-xs flex items-center justify-between hover:bg-sky-500 hover:text-white disabled:opacity-35">
                      <span>Duplicate Layer</span><span className="text-[10px] opacity-70 font-mono-nums">Ctrl+J</span>
                    </button>
                    <button type="button" role="menuitem" disabled={!activeDoc} onClick={() => { ed.groupSelectedLayer(); setOpenMenu(null); }} className="w-full px-2.5 py-1.5 rounded-xs flex items-center justify-between hover:bg-sky-500 hover:text-white disabled:opacity-35">
                      <span>Group Layer</span><span className="text-[10px] opacity-70 font-mono-nums">Ctrl+G</span>
                    </button>
                    <button type="button" role="menuitem" disabled={!activeDoc?.selectedLayerId} onClick={() => { activeDoc?.selectedLayerId && void ed.mergeDownLayer(activeDoc.selectedLayerId); setOpenMenu(null); }} className="w-full px-2.5 py-1.5 rounded-xs flex items-center justify-between hover:bg-sky-500 hover:text-white disabled:opacity-35">
                      <span>Merge Down</span><span className="text-[10px] opacity-70 font-mono-nums">Ctrl+E</span>
                    </button>
                    <button type="button" role="menuitem" disabled={!activeDoc} onClick={() => { void ed.stampVisibleLayer(); setOpenMenu(null); }} className="w-full px-2.5 py-1.5 rounded-xs flex items-center justify-between hover:bg-sky-500 hover:text-white disabled:opacity-35">
                      <span>Stamp Visible</span>
                    </button>
                    <button type="button" role="menuitem" disabled={!activeDoc} onClick={() => { void ed.flattenAllLayers(); setOpenMenu(null); }} className="w-full px-2.5 py-1.5 rounded-xs flex items-center justify-between hover:bg-sky-500 hover:text-white disabled:opacity-35">
                      <span>Flatten Image</span>
                    </button>
                    <div className="my-1 border-t border-[var(--ws-border)]" />
                    <button type="button" role="menuitem" onClick={() => { setLayerEngine({ open: true, tab: 'styles' }); setOpenMenu(null); }} className="w-full px-2.5 py-1.5 rounded-xs flex items-center justify-between hover:bg-sky-500 hover:text-white">
                      <span>Layer Styles & Engine...</span>
                    </button>
                    <button type="button" role="menuitem" onClick={() => { setLayerEngine({ open: true, tab: 'smart' }); setOpenMenu(null); }} className="w-full px-2.5 py-1.5 rounded-xs flex items-center justify-between hover:bg-sky-500 hover:text-white">
                      <span>Smart Objects...</span>
                    </button>
                  </>
                )}

                {openMenu === 'effects' && (
                  <>
                    <button type="button" role="menuitem" onClick={() => { setFilterGalleryOpen(true); setOpenMenu(null); }} className="w-full px-2.5 py-1.5 rounded-xs flex items-center justify-between hover:bg-sky-500 hover:text-white">
                      <span>Filter Gallery...</span>
                    </button>
                    <button type="button" role="menuitem" onClick={() => { setFilterStudio({ open: true, tab: 'gaussian-blur' }); setOpenMenu(null); }} className="w-full px-2.5 py-1.5 rounded-xs flex items-center justify-between hover:bg-sky-500 hover:text-white">
                      <span>Gaussian Blur...</span>
                    </button>
                    <button type="button" role="menuitem" onClick={() => { setFilterStudio({ open: true, tab: 'unsharp-mask' }); setOpenMenu(null); }} className="w-full px-2.5 py-1.5 rounded-xs flex items-center justify-between hover:bg-sky-500 hover:text-white">
                      <span>Sharpen (Unsharp Mask)...</span>
                    </button>
                    <button type="button" role="menuitem" onClick={() => { setFilterStudio({ open: true, tab: 'noise-reduction' }); setOpenMenu(null); }} className="w-full px-2.5 py-1.5 rounded-xs flex items-center justify-between hover:bg-sky-500 hover:text-white">
                      <span>Noise Reduction...</span>
                    </button>
                    <button type="button" role="menuitem" onClick={() => { ed.setLiquifyModalOpen(true); setOpenMenu(null); }} className="w-full px-2.5 py-1.5 rounded-xs flex items-center justify-between hover:bg-sky-500 hover:text-white">
                      <span>Liquify...</span>
                    </button>
                    <button type="button" role="menuitem" onClick={() => { setDevPipeline({ open: true, tab: 'code' }); setOpenMenu(null); }} className="w-full px-2.5 py-1.5 rounded-xs flex items-center justify-between hover:bg-sky-500 hover:text-white">
                      <span>Dev Pipeline (CSS/SVG/Slices)...</span>
                    </button>
                  </>
                )}

                {openMenu === 'colors' && (
                  <>
                    <button type="button" role="menuitem" onClick={() => { setAdjStudio({ open: true, tab: 'brightness-contrast' }); setOpenMenu(null); }} className="w-full px-2.5 py-1.5 rounded-xs flex items-center justify-between hover:bg-sky-500 hover:text-white">
                      <span>Brightness / Contrast...</span>
                    </button>
                    <button type="button" role="menuitem" onClick={() => { setAdjStudio({ open: true, tab: 'exposure' }); setOpenMenu(null); }} className="w-full px-2.5 py-1.5 rounded-xs flex items-center justify-between hover:bg-sky-500 hover:text-white">
                      <span>Exposure...</span>
                    </button>
                    <button type="button" role="menuitem" onClick={() => { setAdjStudio({ open: true, tab: 'levels' }); setOpenMenu(null); }} className="w-full px-2.5 py-1.5 rounded-xs flex items-center justify-between hover:bg-sky-500 hover:text-white">
                      <span>Levels...</span><span className="text-[10px] opacity-70 font-mono-nums">Ctrl+L</span>
                    </button>
                    <button type="button" role="menuitem" onClick={() => { setAdjStudio({ open: true, tab: 'curves' }); setOpenMenu(null); }} className="w-full px-2.5 py-1.5 rounded-xs flex items-center justify-between hover:bg-sky-500 hover:text-white">
                      <span>Curves...</span><span className="text-[10px] opacity-70 font-mono-nums">Ctrl+M</span>
                    </button>
                    <button type="button" role="menuitem" onClick={() => { setAdjStudio({ open: true, tab: 'hue-sat' }); setOpenMenu(null); }} className="w-full px-2.5 py-1.5 rounded-xs flex items-center justify-between hover:bg-sky-500 hover:text-white">
                      <span>Hue / Saturation...</span><span className="text-[10px] opacity-70 font-mono-nums">Ctrl+U</span>
                    </button>
                    <button type="button" role="menuitem" onClick={() => { setAdjStudio({ open: true, tab: 'color-balance' }); setOpenMenu(null); }} className="w-full px-2.5 py-1.5 rounded-xs flex items-center justify-between hover:bg-sky-500 hover:text-white">
                      <span>Color Balance...</span>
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
                    <button type="button" role="menuitem" onClick={() => { ed.setSnapToGuides(!ed.snapToGuides); setOpenMenu(null); }} className="w-full px-2.5 py-1.5 rounded-xs flex items-center justify-between hover:bg-sky-500 hover:text-white">
                      <span className="flex items-center gap-2">{ed.snapToGuides ? <Check className="w-3 h-3" /> : <span className="w-3" />}Snap to Guides & Grid</span>
                    </button>
                    <button type="button" role="menuitem" disabled={!activeDoc} onClick={() => { ed.setZoom(1); ed.setPan({ x: 0, y: 0 }); setOpenMenu(null); }} className="w-full px-2.5 py-1.5 rounded-xs flex items-center justify-between hover:bg-sky-500 hover:text-white disabled:opacity-35">
                      <span>Fit to Screen (100%)</span><span className="text-[10px] opacity-70 font-mono-nums">Ctrl+0</span>
                    </button>
                    <button type="button" role="menuitem" onClick={() => { toggleFullscreen(); setOpenMenu(null); }} className="w-full px-2.5 py-1.5 rounded-xs flex items-center justify-between hover:bg-sky-500 hover:text-white">
                      <span>Full Screen Editing</span>
                    </button>
                    <div className="my-1 border-t border-[var(--ws-border)]" />
                    <button type="button" role="menuitem" onClick={() => { ed.setThemeMode('dark'); setOpenMenu(null); }} className="w-full px-2.5 py-1.5 rounded-xs flex items-center gap-2 hover:bg-sky-500 hover:text-white">
                      {ed.theme === 'dark' ? <Check className="w-3 h-3" /> : <span className="w-3" />}Dark Professional
                    </button>
                    <button type="button" role="menuitem" onClick={() => { ed.setThemeMode('midnight'); setOpenMenu(null); }} className="w-full px-2.5 py-1.5 rounded-xs flex items-center gap-2 hover:bg-sky-500 hover:text-white">
                      {ed.theme === 'midnight' ? <Check className="w-3 h-3" /> : <span className="w-3" />}Midnight Blue
                    </button>
                    <button type="button" role="menuitem" onClick={() => { ed.setThemeMode('light'); setOpenMenu(null); }} className="w-full px-2.5 py-1.5 rounded-xs flex items-center gap-2 hover:bg-sky-500 hover:text-white">
                      {ed.theme === 'light' ? <Check className="w-3 h-3" /> : <span className="w-3" />}Light Professional
                    </button>
                  </>
                )}

                {openMenu === 'window' && (
                  <>
                    <button type="button" role="menuitem" onClick={() => { setCommandBarVisible((v) => !v); setOpenMenu(null); }} className="w-full px-2.5 py-1 rounded-xs flex items-center justify-between hover:bg-sky-500 hover:text-white">
                      <span className="flex items-center gap-2">{commandBarVisible ? <Check className="w-3 h-3" /> : <span className="w-3" />}Command Bar</span>
                      <span className="text-[10px] opacity-70 font-mono-nums">Ctrl+K</span>
                    </button>
                    <div className="my-1 border-t border-[var(--ws-border)]" />
                    <div className="px-2 py-0.5 text-[10px] text-[var(--ws-muted)] font-semibold uppercase tracking-wide">Toolbars</div>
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
                          className="w-full px-2.5 py-1 rounded-xs flex items-center justify-between hover:bg-sky-500 hover:text-white disabled:opacity-35"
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
                    <div className="px-2 py-0.5 text-[10px] text-[var(--ws-muted)] font-semibold uppercase tracking-wide">Panels</div>
                    <div className="max-h-36 overflow-y-auto space-y-0.5">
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
                    <button type="button" role="menuitem" onClick={() => { handleFloatAllToolbars(); setOpenMenu(null); }} className="w-full px-2.5 py-1 rounded-xs flex items-center gap-2 hover:bg-sky-500 hover:text-white">
                      <Columns2 className="w-3 h-3 text-sky-400" />
                      <span>Float All Toolbars</span>
                    </button>
                    <button type="button" role="menuitem" onClick={() => { handleFloatAllPanels(); setOpenMenu(null); }} className="w-full px-2.5 py-1 rounded-xs flex items-center gap-2 hover:bg-sky-500 hover:text-white">
                      <Layers className="w-3 h-3 text-sky-400" />
                      <span>Float All Panels</span>
                    </button>
                    <button type="button" role="menuitem" onClick={() => { lockAllToolbars(!allToolbarsLocked); setOpenMenu(null); }} className="w-full px-2.5 py-1 rounded-xs flex items-center justify-between hover:bg-sky-500 hover:text-white">
                      <span className="flex items-center gap-2">
                        {allToolbarsLocked ? <Unlock className="w-3 h-3 text-amber-400" /> : <Lock className="w-3 h-3" />}
                        <span>{allToolbarsLocked ? 'Unlock All Toolbars' : 'Lock All Toolbars'}</span>
                      </span>
                    </button>
                    <button type="button" role="menuitem" onClick={() => { setManagerOpen(true); setOpenMenu(null); }} className="w-full px-2.5 py-1 rounded-xs flex items-center gap-2 hover:bg-sky-500 hover:text-white">
                      <SlidersHorizontal className="w-3 h-3" /><span>Workspace Manager...</span>
                    </button>
                    <button type="button" role="menuitem" onClick={() => { setDisplayModalOpen(true); setOpenMenu(null); }} className="w-full px-2.5 py-1 rounded-xs flex items-center gap-2 hover:bg-sky-500 hover:text-white">
                      <Monitor className="w-3 h-3 text-sky-400" /><span>Displays & Window Layout...</span>
                    </button>
                    <button type="button" role="menuitem" onClick={() => { resetDefaultLayout(); setOpenMenu(null); }} className="w-full px-2.5 py-1 rounded-xs flex items-center justify-between hover:bg-sky-500 hover:text-white">
                      <span className="flex items-center gap-2"><RotateCcw className="w-3 h-3" />Reset Default Layout</span>
                      <span className="text-[10px] opacity-70 font-mono-nums">Alt+Shift+0</span>
                    </button>
                  </>
                )}

                {openMenu === 'help' && (
                  <>
                    <button type="button" role="menuitem" onClick={() => { ed.setShortcutsModalOpen(true); setOpenMenu(null); }} className="w-full px-2.5 py-1.5 rounded-xs flex items-center justify-between hover:bg-sky-500 hover:text-white">
                      <span>Keyboard Shortcuts & Docs</span><span className="text-[10px] opacity-70 font-mono-nums">?</span>
                    </button>
                    <button type="button" role="menuitem" onClick={() => { ed.setAboutModalOpen(true); setOpenMenu(null); }} className="w-full px-2.5 py-1.5 rounded-xs flex items-center gap-2 hover:bg-sky-500 hover:text-white">
                      <span>About Photo Master</span>
                    </button>
                  </>
                )}
              </motion.div>
            )}
            </AnimatePresence>
          </div>

          <div className="flex items-center gap-1 text-[10px] text-[var(--ws-muted)] shrink-0">
            <button
              type="button"
              aria-label="Universal Search"
              onClick={() => { setCommandBarVisible(true); setTimeout(() => commandInputRef.current?.focus(), 0); }}
              className="p-1 md:px-1.5 md:py-0.5 rounded-xs hover:bg-[var(--ws-hover)] hover:text-[var(--ws-text)] flex items-center gap-1 font-mono-nums whitespace-nowrap shrink-0"
              title="Universal Search & Commands (Ctrl+K)"
            >
              <Search className="w-3 h-3" />
              <span className="hidden md:inline">Search</span>
              <span className="hidden lg:inline px-1 rounded-xs border border-[var(--ws-border)] text-[9px]">Ctrl+K</span>
            </button>
            <button
              type="button"
              aria-label="Save Layout"
              onClick={handleSaveCustomPreset}
              title="Save current layout as Custom Workspace"
              className="p-1 lg:px-1.5 lg:py-0.5 rounded-xs hover:bg-[var(--ws-hover)] hover:text-[var(--ws-text)] flex items-center gap-1 whitespace-nowrap shrink-0"
            >
              <Save className="w-3 h-3" />
              <span className="hidden lg:inline">Save Layout</span>
            </button>
            <button
              type="button"
              aria-label="Reset Default Layout"
              title="Reset Default Layout (Alt+Shift+0)"
              onClick={resetDefaultLayout}
              className="p-1 rounded-xs hover:bg-[var(--ws-hover)] hover:text-[var(--ws-text)] shrink-0"
            >
              <RotateCcw className="w-3 h-3" />
            </button>
          </div>
        </nav>
      )}

      {/* 3. PROJECT RECOVERY BANNER (shown when OPFS / localStorage holds an unsaved snapshot) */}
      {!isPresentation && ed.crashRecoverySnapshot && (
        <div
          role="region"
          aria-label="Project Recovery"
          className="px-3 py-1.5 bg-amber-500/15 border-b border-amber-500/40 text-[11px] flex flex-wrap items-center justify-between gap-2 shrink-0"
        >
          <div className="flex items-center gap-2 text-amber-200 min-w-0">
            <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <span className="truncate">
              Unsaved recovery snapshot found for{' '}
              <strong className="text-amber-100">{ed.crashRecoverySnapshot.docName}</strong>{' '}
              <span className="opacity-75 font-mono-nums">
                ({new Date(ed.crashRecoverySnapshot.savedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })})
              </span>
            </span>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => ed.restoreCrashRecovery()}
              className="px-2.5 py-0.5 rounded-xs bg-amber-500 hover:bg-amber-400 text-zinc-950 font-semibold transition-colors"
            >
              Recover Session
            </button>
            <button
              type="button"
              onClick={() => ed.dismissCrashRecovery()}
              className="px-2 py-0.5 rounded-xs border border-amber-500/40 text-amber-200 hover:bg-amber-500/20 transition-colors"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* 4. MAIN WORKSPACE AREA — Startup Screen when no doc is open, else locked Canvas + overlay docks */}
      {showStartup ? (
        <StartupScreen onOpenWorkspaceManager={() => setManagerOpen(true)} />
      ) : (
      <div className="flex-1 min-h-0 flex flex-row relative overflow-hidden">
        {/* LEFT COLUMN: Document Tabs + Top Toolbars + [Left Toolbars | Canvas ① + Panel Overlays | Right Toolbars] + Bottom Toolbars */}
        <div className="flex-1 min-w-0 min-h-0 flex flex-col relative overflow-hidden">
          {/* OPEN DOCUMENT TABS (static structural row right above Workspace ①) */}
          {!isPresentation && ed.documents.length > 0 && (
            <div className="h-8 px-2 border-b border-[var(--ws-border)] bg-[var(--ws-header)] flex items-center gap-1 overflow-x-auto shrink-0">
              <AnimatePresence initial={false}>
                {ed.documents.map((doc) => {
                  const isActive = activeDoc?.id === doc.id;
                  return (
                    <motion.div
                      key={doc.id}
                      layout="position"
                      initial={{ opacity: 0, scale: 0.92, x: -6 }}
                      animate={{ opacity: 1, scale: 1, x: 0 }}
                      exit={{ opacity: 0, scale: 0.9, x: -4 }}
                      transition={{ type: 'spring', stiffness: 460, damping: 34, mass: 0.65 }}
                      onClick={() => ed.setActiveDocId(doc.id)}
                      className={`h-6 px-2.5 rounded-xs flex items-center gap-2 text-[11px] font-medium cursor-pointer shrink-0 transition-colors ${
                        isActive
                          ? 'bg-[var(--ws-surface)] text-[var(--ws-text)] border border-[var(--ws-border)] border-b-sky-500/70'
                          : 'text-[var(--ws-muted)] hover:text-[var(--ws-text)] hover:bg-[var(--ws-hover)]'
                      }`}
                    >
                      <span className="max-w-44 truncate">{doc.name}</span>
                      {(doc.isDraft || doc.historyIndex > 0) && (
                        <span
                          aria-label="Unsaved changes"
                          className="w-1.5 h-1.5 rounded-full bg-amber-400 shrink-0"
                        />
                      )}
                      <button
                        type="button"
                        aria-label={`Close ${doc.name}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          if (doc.isDraft || doc.historyIndex > 0) {
                            ed.setActiveDocId(doc.id);
                            setPendingCloseDocId(doc.id);
                          } else {
                            ed.closeDocument(doc.id);
                          }
                        }}
                        className="p-0.5 rounded-xs hover:bg-rose-500/20 hover:text-rose-400"
                      >
                        <X className="w-2.5 h-2.5" />
                      </button>
                    </motion.div>
                  );
                })}
              </AnimatePresence>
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

          {/* TOP DOCKED TOOLBARS */}
          {!isPresentation && (
            <AnimatePresence initial={false}>
              {topTracks.length > 0 && (
                <motion.div
                  key="dock-zone-top"
                  data-toolbar-dock-zone="top"
                  initial={{ opacity: 0, y: -10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  transition={{ type: 'spring', stiffness: 440, damping: 36, mass: 0.68 }}
                  className="px-1 py-1 border-b border-[var(--ws-border)] bg-[var(--ws-surface)] flex flex-col gap-1 shrink-0 relative z-10 max-w-full overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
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
                </motion.div>
              )}
            </AnimatePresence>
          )}

          {/* MIDDLE ROW: LEFT TOOLBARS | UNOBSTRUCTED CANVAS WORKSPACE ① + PANEL OVERLAYS | RIGHT TOOLBARS */}
          <div className="flex-1 min-h-0 flex flex-row relative overflow-hidden">
            {!isPresentation && (
              <AnimatePresence initial={false}>
                {leftTracks.length > 0 && (
                  <motion.div
                    key="dock-zone-left"
                    data-toolbar-dock-zone="left"
                    initial={{ opacity: 0, x: -12 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -12 }}
                    transition={{ type: 'spring', stiffness: 440, damping: 36, mass: 0.68 }}
                    className="p-0.5 gap-0.5 border-r border-[var(--ws-border)] bg-[var(--ws-header)] flex flex-row items-stretch overflow-y-auto shrink-0 relative z-10 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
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
                  </motion.div>
                )}
              </AnimatePresence>
            )}

            {/* WORKSPACE AREA ①: UNOBSTRUCTED MAIN CANVAS STAGE + ZERO-SHIFT PANEL OVERLAY LAYER */}
            <div className="flex-1 min-w-0 min-h-0 relative overflow-hidden flex flex-col">
              <main
                data-ws-canvas-stage="true"
                onMouseMove={(e) => {
                  const rect = e.currentTarget.getBoundingClientRect();
                  const relX = Math.round(e.clientX - rect.left);
                  const relY = Math.round(e.clientY - rect.top);
                  setCursorCoords({ x: relX, y: relY });
                }}
                onMouseLeave={() => setCursorCoords(null)}
                className="flex-1 min-w-0 min-h-0 relative isolate z-0 overflow-hidden bg-[var(--ws-canvas)] flex flex-col"
              >
                {activeDoc && (
                  <CanvasErrorBoundary compact label="Canvas Stage">
                    <CanvasStage
                      isFullScreen={isPresentation}
                      onToggleFullScreen={() => {
                        const entering = !isPresentation;
                        setLayoutViewMode(entering ? 'presentation' : 'model');
                        ed.setScreenMode(entering ? 'fullscreen' : 'standard');
                      }}
                    />
                  </CanvasErrorBoundary>
                )}

                {/* SUBTLE 4-EDGE DOCK GUIDES WHILE DRAGGING A TOOLBAR OR PANEL */}
                <AnimatePresence>
                {(activeToolbarDrag || activePanelDrag) && (
                  <motion.div
                    key="dock-guides"
                    aria-hidden="true"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.14 }}
                    className="pointer-events-none absolute inset-0 z-40"
                  >
                    <div
                      aria-hidden="true"
                      className={`pointer-events-none absolute top-2 left-2 bottom-2 w-10 rounded-md border border-dashed transition-colors ${
                        activeToolbarDrag?.target?.dock === 'left' || activePanelDrag?.target?.zone === 'left'
                          ? 'border-sky-400/80 bg-sky-500/15'
                          : 'border-sky-500/30 bg-sky-500/5'
                      }`}
                    />
                    <div
                      aria-hidden="true"
                      className={`pointer-events-none absolute top-2 right-2 bottom-2 w-10 rounded-md border border-dashed transition-colors ${
                        activeToolbarDrag?.target?.dock === 'right' || activePanelDrag?.target?.zone === 'right'
                          ? 'border-sky-400/80 bg-sky-500/15'
                          : 'border-sky-500/30 bg-sky-500/5'
                      }`}
                    />
                    <div
                      aria-hidden="true"
                      className={`pointer-events-none absolute top-2 left-14 right-14 h-8 rounded-md border border-dashed transition-colors ${
                        activeToolbarDrag?.target?.dock === 'top' || activePanelDrag?.target?.zone === 'top'
                          ? 'border-sky-400/80 bg-sky-500/15'
                          : 'border-sky-500/30 bg-sky-500/5'
                      }`}
                    />
                    <div
                      aria-hidden="true"
                      className={`pointer-events-none absolute bottom-2 left-14 right-14 h-8 rounded-md border border-dashed transition-colors ${
                        activeToolbarDrag?.target?.dock === 'bottom' || activePanelDrag?.target?.zone === 'bottom'
                          ? 'border-sky-400/80 bg-sky-500/15'
                          : 'border-sky-500/30 bg-sky-500/5'
                      }`}
                    />
                  </motion.div>
                )}
                </AnimatePresence>

                {/* SHEET FRAME OVERLAY FOR LAYOUT 01 (A4 PORTRAIT) / LAYOUT 02 (LANDSCAPE) */}
                <AnimatePresence>
                {(layoutViewMode === 'layout-01' || layoutViewMode === 'layout-02') && (
                  <motion.div
                    key={layoutViewMode}
                    aria-hidden="true"
                    initial={{ opacity: 0, scale: 0.97 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.98 }}
                    transition={{ type: 'spring', stiffness: 360, damping: 32, mass: 0.8 }}
                    className="pointer-events-none absolute inset-0 flex items-center justify-center p-10 z-25"
                  >
                    <div
                      className={`border-2 border-dashed border-sky-400/70 bg-white/[0.02] shadow-[0_0_0_9999px_rgba(0,0,0,0.28)] relative ${
                        layoutViewMode === 'layout-01' ? 'h-full aspect-[210/297]' : 'w-full max-w-4xl aspect-[297/210]'
                      }`}
                    >
                      <span className="absolute -top-5 left-0 text-[10px] font-mono-nums text-sky-300 whitespace-nowrap">
                        {layoutViewMode === 'layout-01'
                          ? 'Layout 01 · A4 Portrait (210 × 297 mm · 300 DPI)'
                          : 'Layout 02 · A4 Landscape (297 × 210 mm · 300 DPI)'}
                      </span>
                    </div>
                  </motion.div>
                )}
                </AnimatePresence>

                {/* EXIT PRESENTATION OVERLAY */}
                <AnimatePresence>
                {isPresentation && (
                  <motion.button
                    key="exit-presentation"
                    type="button"
                    initial={{ opacity: 0, y: -8, scale: 0.95 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -8, scale: 0.95 }}
                    whileTap={{ scale: 0.94 }}
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                    onClick={() => {
                      setLayoutViewMode('model');
                      ed.setScreenMode('standard');
                    }}
                    className="fixed top-3 right-3 z-[220] px-3 py-1.5 rounded-md bg-[var(--ws-menu)]/90 border border-[var(--ws-border-strong)] text-xs font-medium text-[var(--ws-text)] shadow-xl hover:bg-sky-500 hover:text-white flex items-center gap-1.5"
                  >
                    <Minimize2 className="w-3.5 h-3.5" />
                    <span>Exit Presentation</span>
                  </motion.button>
                )}
                </AnimatePresence>
              </main>

              {/* ZERO-SHIFT DOCKABLE PANEL DRAWERS (overlay directly over Workspace ① so canvas & rulers never jump) */}
              {!isPresentation && (
                <div className="pointer-events-none absolute inset-0 z-20 flex flex-col overflow-hidden">
                  {/* TOP DOCKABLE PANELS */}
                  <div className="pointer-events-none flex flex-col w-full shrink-0">
                    <DockPanelRegion
                      side="top"
                      dock={ws.topDock}
                      panels={ws.panels}
                      onSelectTab={selectDockTab}
                      onUpdateDock={updateDock}
                      onUpdatePanel={updatePanel}
                      onMovePanel={movePanel}
                      onToggleSplit={toggleSplitDock}
                      onReorderTab={reorderTab}
                      onClosePanel={closePanel}
                      onResetLayout={resetDefaultLayout}
                      onPanelDragStateChange={setActivePanelDrag}
                      onCommitPanelDrag={handleCommitPanelDrag}
                    />
                  </div>

                  <div className="flex-1 min-h-0 flex flex-row relative overflow-hidden">
                    {/* LEFT DOCKABLE PANELS */}
                    <div className="pointer-events-none flex min-h-0 shrink-0">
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
                        onPanelDragStateChange={setActivePanelDrag}
                        onCommitPanelDrag={handleCommitPanelDrag}
                      />
                    </div>

                    {/* Center pass-through spacer keeps canvas clicks & drags unobstructed */}
                    <div className="flex-1 min-w-0 pointer-events-none" />

                    {/* RIGHT DOCKABLE PANELS */}
                    <div className="pointer-events-none flex min-h-0 shrink-0">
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
                        onPanelDragStateChange={setActivePanelDrag}
                        onCommitPanelDrag={handleCommitPanelDrag}
                      />
                    </div>
                  </div>

                  {/* BOTTOM DOCKABLE PANELS */}
                  <div className="pointer-events-none flex flex-col w-full shrink-0">
                    <DockPanelRegion
                      side="bottom"
                      dock={ws.bottomDock}
                      panels={ws.panels}
                      onSelectTab={selectDockTab}
                      onUpdateDock={updateDock}
                      onUpdatePanel={updatePanel}
                      onMovePanel={movePanel}
                      onToggleSplit={toggleSplitDock}
                      onReorderTab={reorderTab}
                      onClosePanel={closePanel}
                      onResetLayout={resetDefaultLayout}
                      onPanelDragStateChange={setActivePanelDrag}
                      onCommitPanelDrag={handleCommitPanelDrag}
                    />
                  </div>
                </div>
              )}
            </div>

            {/* RIGHT DOCKED TOOLBARS */}
            {!isPresentation && (
              <AnimatePresence initial={false}>
                {rightTracks.length > 0 && (
                  <motion.div
                    key="dock-zone-right"
                    data-toolbar-dock-zone="right"
                    initial={{ opacity: 0, x: 12 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: 12 }}
                    transition={{ type: 'spring', stiffness: 440, damping: 36, mass: 0.68 }}
                    className="p-0.5 gap-0.5 border-l border-[var(--ws-border)] bg-[var(--ws-header)] flex flex-row items-stretch overflow-y-auto shrink-0 relative z-10 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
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
                  </motion.div>
                )}
              </AnimatePresence>
            )}
            {/* RIGHT PANEL ICON RAIL (single solid-line grip, floats anywhere with linked expand/collapse) */}
            {!isPresentation && (
              <FloatingPanelRail
                icons={PANEL_RAIL_ICONS}
                visibleRightColumnIds={visibleRightColumnIds}
                onSingleClick={handleRailPanelSingleClick}
                onDoubleClick={handleRailPanelDoubleClick}
                onCollapseAllRightPanels={collapseAllRightPanels}
                onExpandRightPanel={expandRightPanelFromRail}
              />
            )}
          </div>

          {/* BOTTOM DOCKED TOOLBARS */}
          {!isPresentation && (
            <AnimatePresence initial={false}>
              {bottomTracks.length > 0 && (
                <motion.div
                  key="dock-zone-bottom"
                  data-toolbar-dock-zone="bottom"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 10 }}
                  transition={{ type: 'spring', stiffness: 440, damping: 36, mass: 0.68 }}
                  className="px-1 py-1 border-t border-[var(--ws-border)] bg-[var(--ws-surface)] flex flex-col gap-1 shrink-0 relative z-10 max-w-full overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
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
                </motion.div>
              )}
            </AnimatePresence>
          )}
        </div>
      </div>
      )}

      {/* 5. FLOATING TOOLBARS (full-screen movable & dockable to all 4 sides) */}
      {!showStartup && floatingToolbars.map((tb) => (
        <StudioToolbarRenderer
          key={tb.id}
          state={tb}
          zIndex={getFloatingZ(`tb:${tb.id}`)}
          onFocus={() => bringFloatingToFront(`tb:${tb.id}`)}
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

      {/* 6. FLOATING PANELS (full-screen movable & dockable to all 4 sides) */}
      <AnimatePresence>
        {!showStartup && floatingPanels.map((panel) => (
          <FloatingPanelWindow
            key={panel.id}
            panel={panel}
            zIndex={getFloatingZ(`panel:${panel.id}`)}
            onFocus={() => bringFloatingToFront(`panel:${panel.id}`)}
            onUpdatePanel={updatePanel}
            onMovePanel={movePanel}
            onToggleSplit={toggleSplitForFloating}
            onClose={closePanel}
            onResetLayout={resetDefaultLayout}
            onPanelDragStateChange={setActivePanelDrag}
            onCommitPanelDrag={handleCommitPanelDrag}
          />
        ))}
      </AnimatePresence>

      {/* 6B. LIVE PANEL DOCK DROP PREVIEW & CURSOR BADGE */}
      {activePanelDrag && (
        <>
          {activePanelDrag.target && (
            <div
              aria-hidden="true"
              className="pointer-events-none fixed z-[200] rounded-md bg-sky-500/20 shadow-[0_0_16px_rgba(56,189,248,0.5)] border-2 border-dashed border-sky-400/90 transition-all duration-75"
              style={{
                left: `${activePanelDrag.target.rect.x}px`,
                top: `${activePanelDrag.target.rect.y}px`,
                width: `${activePanelDrag.target.rect.width}px`,
                height: `${activePanelDrag.target.rect.height}px`,
              }}
            />
          )}
          <div
            aria-hidden="true"
            className="pointer-events-none fixed z-[210] px-2.5 py-1 rounded-md border border-sky-400/80 bg-[var(--ws-menu)] text-[var(--ws-text)] shadow-2xl text-[11px] font-medium flex items-center gap-1.5 whitespace-nowrap"
            style={{
              left: `${Math.min(activePanelDrag.x + 14, (typeof window !== 'undefined' ? window.innerWidth : 1440) - 240)}px`,
              top: `${Math.max(8, activePanelDrag.y + 14)}px`,
            }}
          >
            <span className="font-semibold text-sky-400">
              {getWPanelLabel(activePanelDrag.sourceId)}
            </span>
            <span className="text-[var(--ws-muted)]">→</span>
            <span>
              {activePanelDrag.target
                ? activePanelDrag.target.label
                : 'Float here'}
            </span>
          </div>
        </>
      )}

      {/* 7. WORKSPACE MANAGER MODAL */}
      <WorkspaceManager
        open={managerOpen}
        onClose={() => setManagerOpen(false)}
        state={ws}
        activePreset={activePreset}
        onApplyPreset={handleApplyPreset}
        onSaveCustomPreset={handleSaveCustomPreset}
        onUpdateToolbar={updateToolbar}
        onMoveToolbarToTrack={handleMoveToolbarToTrack}
        onMoveToolbarWithinTrack={handleMoveToolbarWithinTrack}
        onLockAllToolbars={lockAllToolbars}
        onFloatAllToolbars={handleFloatAllToolbars}
        onUpdatePanel={updatePanel}
        onTogglePanelOpen={togglePanelOpenFromManager}
        onMovePanel={movePanel}
        onFloatAllPanels={handleFloatAllPanels}
        onResetDefaultLayout={resetDefaultLayout}
      />

      {/* 7A. UNSAVED CHANGES CONFIRMATION (in-app dialog — zero window.confirm) */}
      {(() => {
        const pendingDoc = pendingCloseDocId
          ? ed.documents.find((d) => d.id === pendingCloseDocId) ?? null
          : null;
        return (
          <UniversalDialog
            open={Boolean(pendingDoc)}
            onClose={() => setPendingCloseDocId(null)}
            title="Unsaved Changes"
            subtitle={pendingDoc ? pendingDoc.name : undefined}
            icon={<AlertTriangle className="w-4 h-4 text-amber-500" />}
            maxWidthClass="max-w-md"
            testId="unsaved-changes-dialog"
            footer={
              <div className="flex flex-wrap items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setPendingCloseDocId(null)}
                  className="px-3 py-1.5 rounded-lg border border-zinc-300 dark:border-zinc-700 text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200/60 dark:hover:bg-zinc-800"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (pendingDoc) ed.closeDocument(pendingDoc.id);
                    setPendingCloseDocId(null);
                  }}
                  className="px-3 py-1.5 rounded-lg border border-rose-500/50 text-xs font-medium text-rose-500 hover:bg-rose-500/15"
                >
                  Discard Changes
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (pendingDoc) {
                      ed.setActiveDocId(pendingDoc.id);
                      void ed.saveCurrentProject().then(() => {
                        ed.closeDocument(pendingDoc.id);
                        setPendingCloseDocId(null);
                      });
                    }
                  }}
                  className="px-3.5 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold"
                >
                  Save &amp; Close
                </button>
              </div>
            }
          >
            <div className="p-4 text-xs text-zinc-600 dark:text-zinc-300 space-y-2">
              <p>
                <strong>{pendingDoc?.name}</strong> has unsaved edits. Save to Local Vault before closing?
              </p>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                Discarding will permanently remove unsaved changes from this session tab.
              </p>
            </div>
          </UniversalDialog>
        );
      })()}

      {/* 7A-2. DISPLAYS & MULTI-MONITOR WINDOW LAYOUT MANAGER */}
      <UniversalDialog
        open={displayModalOpen}
        onClose={() => setDisplayModalOpen(false)}
        title="Displays & Window Layout"
        subtitle="Viewport metrics, High-DPI scale, and window arrangement"
        icon={<Monitor className="w-4 h-4 text-sky-500" />}
        maxWidthClass="max-w-md"
        testId="display-layout-dialog"
        footer={
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setDisplayModalOpen(false)}
              className="px-3.5 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold"
            >
              Done
            </button>
          </div>
        }
      >
        <div className="p-4 space-y-3 text-xs">
          <div className="grid grid-cols-2 gap-2">
            <div className="p-2.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/60">
              <div className="text-[10px] uppercase tracking-wide text-zinc-500">Viewport</div>
              <div className="font-mono-nums font-semibold text-zinc-900 dark:text-zinc-100 mt-0.5">
                {screenInfo.viewportW} × {screenInfo.viewportH} px
              </div>
            </div>
            <div className="p-2.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/60">
              <div className="text-[10px] uppercase tracking-wide text-zinc-500">Display Area</div>
              <div className="font-mono-nums font-semibold text-zinc-900 dark:text-zinc-100 mt-0.5">
                {screenInfo.availW} × {screenInfo.availH} px
              </div>
            </div>
            <div className="p-2.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/60">
              <div className="text-[10px] uppercase tracking-wide text-zinc-500">DPI Scale</div>
              <div className="font-mono-nums font-semibold text-zinc-900 dark:text-zinc-100 mt-0.5">
                {screenInfo.dpr}× ({Math.round(screenInfo.dpr * 100)}%)
              </div>
            </div>
            <div className="p-2.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/60">
              <div className="text-[10px] uppercase tracking-wide text-zinc-500">Monitors</div>
              <div className="font-semibold text-zinc-900 dark:text-zinc-100 mt-0.5">
                {screenInfo.isExtended ? 'Extended Display' : 'Single / Primary'}
              </div>
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="text-[10px] font-semibold uppercase tracking-wide text-zinc-500">
              Quick Window Actions
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => {
                  handleFloatAllPanels();
                  setDisplayModalOpen(false);
                }}
                className="px-2.5 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-left font-medium"
              >
                Float All Panels
              </button>
              <button
                type="button"
                onClick={() => {
                  resetDefaultLayout();
                  setDisplayModalOpen(false);
                }}
                className="px-2.5 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-left font-medium"
              >
                Dock Default Layout
              </button>
              <button
                type="button"
                onClick={() => {
                  toggleFullscreen();
                  setDisplayModalOpen(false);
                }}
                className="px-2.5 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-left font-medium"
              >
                {isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setCommandBarVisible((v) => !v);
                  setDisplayModalOpen(false);
                }}
                className="px-2.5 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-left font-medium"
              >
                {commandBarVisible ? 'Hide Command Bar' : 'Show Command Bar'}
              </button>
            </div>
          </div>

          <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
            Detached OS windows across multiple monitors are supported natively in the Tauri v2 desktop build. In browser mode, floating panels stay inside this workspace safely.
          </p>
        </div>
      </UniversalDialog>

      {/* 7B. STUDIO MODALS (Filters, Adjustments, Selection, Layers, Dev Pipeline) */}
      <FilterGalleryModal open={filterGalleryOpen} onClose={() => setFilterGalleryOpen(false)} />
      <AdjustmentStudioModal
        open={adjStudio.open}
        initialTab={adjStudio.tab}
        onClose={() => setAdjStudio((s) => ({ ...s, open: false }))}
      />
      <FilterStudioModal
        open={filterStudio.open}
        initialTab={filterStudio.tab}
        onClose={() => setFilterStudio((s) => ({ ...s, open: false }))}
      />
      <SelectStudioModal
        open={selectStudio.open}
        initialTab={selectStudio.tab}
        onClose={() => setSelectStudio((s) => ({ ...s, open: false }))}
      />
      <LayerEngineModal
        open={layerEngine.open}
        initialTab={layerEngine.tab}
        onClose={() => setLayerEngine((s) => ({ ...s, open: false }))}
      />
      <DevPipelineModal
        open={devPipeline.open}
        initialTab={devPipeline.tab}
        onClose={() => setDevPipeline((s) => ({ ...s, open: false }))}
      />

      {/* 8. MODEL & LAYOUT TAB STRIP (PDF Section 11 — single-line, icon-only on small screens) */}
      {!isPresentation && !showStartup && (
        <div
          aria-label="Model and Layout Tabs"
          className="h-6 px-1.5 sm:px-2 border-t border-[var(--ws-border)] bg-[var(--ws-header)] flex items-center gap-0.5 text-[10px] font-medium shrink-0 select-none overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {(
            [
              { id: 'model', label: 'Model', icon: Layout },
              { id: 'layout-01', label: 'Layout 01', icon: Layout },
              { id: 'layout-02', label: 'Layout 02', icon: Layout },
              { id: 'presentation', label: 'Presentation', icon: Eye },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              aria-label={tab.label}
              title={tab.label}
              onClick={() => setLayoutViewMode(tab.id)}
              className={`relative h-5 px-2 sm:px-2.5 rounded-t-xs flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors ${
                layoutViewMode === tab.id
                  ? 'text-sky-400'
                  : 'text-[var(--ws-muted)] hover:text-[var(--ws-text)] hover:bg-[var(--ws-hover)]'
              }`}
            >
              {layoutViewMode === tab.id && (
                <motion.span
                  layoutId="layout-tab-indicator"
                  transition={{ type: 'spring', stiffness: 480, damping: 36, mass: 0.65 }}
                  className="absolute inset-0 rounded-t-xs bg-[var(--ws-surface)] border-x border-t border-[var(--ws-border)]"
                />
              )}
              <tab.icon className="relative z-10 w-3 h-3 sm:w-2.5 sm:h-2.5 shrink-0" />
              <span className="hidden sm:inline relative z-10">{tab.label}</span>
            </button>
          ))}
          <button
            type="button"
            aria-label="Print Preview"
            title="Print Preview"
            disabled={!activeDoc}
            onClick={() => ed.openPrintModal()}
            className="h-5 px-2 sm:px-2.5 rounded-t-xs flex items-center gap-1 whitespace-nowrap shrink-0 text-[var(--ws-muted)] hover:text-[var(--ws-text)] hover:bg-[var(--ws-hover)] disabled:opacity-35 transition-colors"
          >
            <Printer className="w-3 h-3 sm:w-2.5 sm:h-2.5 shrink-0" />
            <span className="hidden sm:inline">Print Preview</span>
          </button>
        </div>
      )}

      {/* 9. COMMAND & UNIVERSAL SEARCH BAR (PDF Section 12) */}
      <CommandBar
        visible={!isPresentation && !showStartup && commandBarVisible}
        commands={commandEntries}
        inputRef={commandInputRef}
      />

      {/* 10. COMPLETE STATUS BAR (PDF Section 13 — fit-to-screen, zero overlap, icon-only controls on small screens) */}
      {!isPresentation && !showStartup && (
        <footer className="h-7 px-2 sm:px-3 border-t border-[var(--ws-border)] bg-[var(--ws-header)] flex items-center justify-between gap-2 text-[10px] text-[var(--ws-muted)] shrink-0 overflow-hidden">
          <div className="flex items-center gap-1.5 sm:gap-2 flex-1 min-w-0 font-mono-nums whitespace-nowrap overflow-hidden">
            <span className="text-[var(--ws-text)] capitalize font-medium truncate">{ed.activeTool.replace(/-/g, ' ')}</span>
            {activeDoc && (
              <>
                <span aria-hidden="true" className="hidden sm:inline">·</span>
                <span className="hidden sm:inline shrink-0">{activeDoc.width}×{activeDoc.height}</span>
              </>
            )}
            <span aria-hidden="true" className="hidden md:inline">·</span>
            <span className="hidden md:inline shrink-0">X:{cursorCoords ? cursorCoords.x : '—'} Y:{cursorCoords ? cursorCoords.y : '—'}</span>
            {activeDoc && (
              <>
                <span aria-hidden="true" className="hidden lg:inline">·</span>
                <span className="hidden lg:inline shrink-0">{activeDoc.dpi ?? 300} DPI</span>
                <span aria-hidden="true" className="hidden lg:inline">·</span>
                <span className="hidden lg:inline shrink-0">RGB/{activeDoc.bitDepth ?? 8}</span>
                <span aria-hidden="true" className="hidden xl:inline">·</span>
                <span className="hidden xl:inline shrink-0">{estDocSizeMb} MB</span>
                <span aria-hidden="true" className="hidden xl:inline">·</span>
                <span className="hidden xl:inline shrink-0">{activeDoc.layers.length} layers</span>
              </>
            )}
          </div>

          <div className="flex items-center gap-1 shrink-0 whitespace-nowrap">
            <button
              type="button"
              aria-label="Toggle Rulers"
              onClick={() => ed.setShowRulers(!ed.showRulers)}
              title="Toggle Rulers (Ctrl+R)"
              className={`p-1 lg:px-1.5 lg:py-0.5 rounded-xs flex items-center gap-1 transition-colors shrink-0 ${
                ed.showRulers ? 'bg-sky-500/20 text-sky-400' : 'hover:bg-[var(--ws-hover)]'
              }`}
            >
              <Ruler className="w-3 h-3" />
              <span className="hidden lg:inline">Rulers</span>
            </button>
            <button
              type="button"
              aria-label="Toggle Grid"
              onClick={() => ed.setShowGrid(!ed.showGrid)}
              title="Toggle Grid (Ctrl+')"
              className={`p-1 lg:px-1.5 lg:py-0.5 rounded-xs flex items-center gap-1 transition-colors shrink-0 ${
                ed.showGrid ? 'bg-sky-500/20 text-sky-400' : 'hover:bg-[var(--ws-hover)]'
              }`}
            >
              <Grid3x3 className="w-3 h-3" />
              <span className="hidden lg:inline">Grid</span>
            </button>
            <button
              type="button"
              aria-label="Toggle Snap"
              onClick={() => ed.setSnapToGuides(!ed.snapToGuides)}
              title="Toggle Snap to Grid & Guides"
              className={`p-1 lg:px-1.5 lg:py-0.5 rounded-xs flex items-center gap-1 transition-colors shrink-0 ${
                ed.snapToGuides ? 'bg-sky-500/20 text-sky-400' : 'hover:bg-[var(--ws-hover)]'
              }`}
            >
              <Magnet className="w-3 h-3" />
              <span className="hidden lg:inline">Snap</span>
            </button>
            <button
              type="button"
              aria-label="Switch Theme"
              onClick={cycleTheme}
              title={`Theme: ${ed.theme} (click to cycle)`}
              className="p-1 lg:px-1.5 lg:py-0.5 rounded-xs flex items-center gap-1 hover:bg-[var(--ws-hover)] capitalize shrink-0"
            >
              {ed.theme === 'light' ? <Sun className="w-3 h-3" /> : <Moon className="w-3 h-3" />}
              <span className="hidden lg:inline">{ed.theme}</span>
            </button>
            <span aria-hidden="true" className="hidden sm:inline text-[var(--ws-border-strong)]">|</span>
            <div className="flex items-center gap-0.5 font-mono-nums shrink-0">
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
                className="w-9 text-center text-[var(--ws-text)] hover:text-sky-400 disabled:opacity-40"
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
      )}
    </div>
    </MotionConfig>
  );
};
