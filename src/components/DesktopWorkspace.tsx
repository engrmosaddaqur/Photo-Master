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
  Magnet,
  Maximize2,
  Minimize2,
  Printer,
  User,
  Layout,
  Save,
  Eye,
} from 'lucide-react';
import { MotionConfig } from 'motion/react';
import { useEditor } from '../state/EditorContext';
import { RightPanelTab } from '../types/editor';
import { CanvasStage } from './CanvasStage';
import { openUniversalOpenDialog, openUniversalSaveDialog } from './UniversalFileDialog';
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
  WWorkspacePresetId,
  W_PANEL_CATALOG,
  W_TOOLBAR_META,
  W_TOOLBAR_ORDER,
  W_WORKSPACE_PRESETS,
  WorkspaceEngineState,
  applyToolbarDropTarget,
  applyWorkspacePreset,
  clampToolbarFloatPos,
  closePanelInState,
  compactToolbarDockTracks,
  createDefaultWorkspaceState,
  expandSinglePanelFromRail,
  getVisibleRightColumnPanels,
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
import { DockPanelRegion, FloatingPanelWindow } from '../workspace/PanelSystem';
import { WorkspaceManager } from '../workspace/WorkspaceManager';
import { PdfRibbonBar, RibbonStudioCallbacks } from '../workspace/PdfRibbonBar';
import { CommandBar, WorkspaceCommandEntry } from '../workspace/CommandBar';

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
const RIBBON_PREFS_KEY = 'photomaster_ribbon_prefs_v1';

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
  const [activePreset, setActivePreset] = useState<WWorkspacePresetId>(() => {
    try {
      const saved = window.localStorage.getItem(ACTIVE_PRESET_KEY) as WWorkspacePresetId | null;
      return saved && W_WORKSPACE_PRESETS.some((p) => p.id === saved) ? saved : 'graphic-design';
    } catch {
      return 'graphic-design';
    }
  });
  const [ribbonVisible, setRibbonVisible] = useState<boolean>(() => {
    try {
      const raw = window.localStorage.getItem(RIBBON_PREFS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as { visible?: boolean };
        if (typeof parsed.visible === 'boolean') return parsed.visible;
      }
    } catch {
      // ignore
    }
    return true;
  });
  const [ribbonCollapsed, setRibbonCollapsed] = useState<boolean>(() => {
    try {
      const raw = window.localStorage.getItem(RIBBON_PREFS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as { collapsed?: boolean };
        if (typeof parsed.collapsed === 'boolean') return parsed.collapsed;
      }
    } catch {
      // ignore
    }
    return false;
  });
  const [commandBarVisible, setCommandBarVisible] = useState<boolean>(() => {
    try {
      const raw = window.localStorage.getItem(RIBBON_PREFS_KEY);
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

  const menuContainerRef = useRef<HTMLDivElement | null>(null);
  const commandInputRef = useRef<HTMLInputElement | null>(null);
  const railClickTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (railClickTimerRef.current !== null) {
        window.clearTimeout(railClickTimerRef.current);
      }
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
        RIBBON_PREFS_KEY,
        JSON.stringify({ visible: ribbonVisible, collapsed: ribbonCollapsed, commandBar: commandBarVisible })
      );
    } catch {
      // ignore
    }
  }, [ribbonVisible, ribbonCollapsed, commandBarVisible]);

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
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

  const handleRailPanelSingleClick = useCallback((id: RightPanelTab) => {
    setWs((prev) => expandSinglePanelFromRail(prev, id));
  }, []);

  const handleRailPanelDoubleClick = useCallback((id: RightPanelTab) => {
    if (railClickTimerRef.current !== null) {
      window.clearTimeout(railClickTimerRef.current);
      railClickTimerRef.current = null;
    }
    setWs((prev) => toggleStackPanelInRail(prev, id, PANEL_RAIL_ORDER));
  }, []);

  const visibleRightColumnIds = useMemo(() => getVisibleRightColumnPanels(ws), [ws]);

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
    setActivePreset('graphic-design');
    setRibbonVisible(true);
    setRibbonCollapsed(false);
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

  const ribbonCallbacks = useMemo<RibbonStudioCallbacks>(
    () => ({
      openFilterGallery: () => setFilterGalleryOpen(true),
      openAdjustmentStudio: (tab) => setAdjStudio({ open: true, tab }),
      openFilterStudio: (tab) => setFilterStudio({ open: true, tab }),
      openSelectStudio: (tab) => setSelectStudio({ open: true, tab }),
      openLayerEngine: (tab) => setLayerEngine({ open: true, tab }),
      openDevPipeline: (tab) => setDevPipeline({ open: true, tab }),
      openWorkspaceManager: () => setManagerOpen(true),
      openPanel: (id) => openOrTogglePanel(id),
      toggleFullscreen,
      isFullscreen,
    }),
    [openOrTogglePanel, toggleFullscreen, isFullscreen]
  );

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
      { id: 'cmd-ribbon', command: 'TOGGLE RIBBON', label: 'Show / Hide Ribbon Bar', category: 'View', run: () => setRibbonVisible((v) => !v) },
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

  const isPresentation = layoutViewMode === 'presentation';

  return (
    <MotionConfig reducedMotion="user">
    <div className="h-screen w-screen overflow-hidden flex flex-col bg-[var(--ws-canvas)] text-[var(--ws-text)] select-none">
      {/* 1. TITLE BAR (Logo, Name, Doc Name + Format, Save Indicator, Preset Selector, Profile, Quick Settings, Fullscreen, Export) */}
      {!isPresentation && (
        <header className="h-10 px-3 border-b border-[var(--ws-border)] bg-[var(--ws-header)] flex items-center justify-between gap-3 shrink-0 z-40">
          {/* Left: Brand & Active Document Status */}
          <div className="flex items-center gap-2 min-w-0">
            <img
              src={BRAND_EMBLEM_URL}
              alt="Photo Master"
              className="w-6 h-6 rounded-sm object-cover shrink-0"
            />
            <span className="font-display text-xs font-semibold tracking-tight whitespace-nowrap shrink-0">
              PHOTO MASTER
            </span>
            <span className="text-[10px] text-[var(--ws-muted)] font-mono-nums shrink-0">v1.0</span>
            {activeDoc && (
              <>
                <span aria-hidden="true" className="text-[var(--ws-border-strong)] shrink-0">|</span>
                <span className="text-[11px] font-medium truncate max-w-52">{activeDoc.name}</span>
                <span className="px-1.5 py-0.5 rounded-xs bg-sky-500/15 text-sky-400 text-[9px] font-semibold font-mono-nums shrink-0">
                  {activeDocFormat}
                </span>
                <span
                  title={activeDoc.isDraft || activeDoc.historyIndex > 0 ? 'Unsaved changes' : 'Saved'}
                  className={`flex items-center gap-1 text-[10px] whitespace-nowrap shrink-0 ${
                    activeDoc.isDraft || activeDoc.historyIndex > 0 ? 'text-amber-400' : 'text-emerald-400'
                  }`}
                >
                  <span className={`w-1.5 h-1.5 rounded-full ${activeDoc.isDraft || activeDoc.historyIndex > 0 ? 'bg-amber-400' : 'bg-emerald-400'}`} />
                  {activeDoc.isDraft || activeDoc.historyIndex > 0 ? 'Unsaved' : 'Saved'}
                </span>
              </>
            )}
          </div>

          {/* Right: Workspace Selector, User Profile, Quick Settings, Window Controls, Export */}
          <div className="flex items-center gap-1.5 shrink-0">
            <select
              aria-label="Workspace Preset"
              value={activePreset}
              onChange={(e) => handleApplyPreset(e.target.value as WWorkspacePresetId)}
              className="h-6 px-2 rounded-xs border border-[var(--ws-border)] bg-[var(--ws-surface)] text-[11px] text-[var(--ws-text)] outline-none hover:border-sky-500/60"
            >
              {W_WORKSPACE_PRESETS.map((preset) => (
                <option key={preset.id} value={preset.id}>
                  {preset.label}
                </option>
              ))}
            </select>
            <button
              type="button"
              title="Developer Profile: Mosaddaq"
              onClick={() => ed.setAboutModalOpen(true)}
              className="h-6 px-2 rounded-xs border border-[var(--ws-border)] hover:bg-[var(--ws-hover)] text-[10px] text-[var(--ws-muted)] hover:text-[var(--ws-text)] flex items-center gap-1 whitespace-nowrap shrink-0"
            >
              <User className="w-3 h-3 text-sky-400" />
              <span>Mosaddaq</span>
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
              className="h-6 px-2 rounded-xs border border-[var(--ws-border)] hover:bg-[var(--ws-hover)] text-[10px] font-medium flex items-center gap-1 whitespace-nowrap shrink-0"
            >
              <SlidersHorizontal className="w-3 h-3" />
              <span>Workspace</span>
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
              disabled={!activeDoc}
              onClick={() => ed.setExportModalOpen(true)}
              className="h-6 px-2.5 rounded-xs bg-sky-500 hover:bg-sky-400 text-white text-[11px] font-medium flex items-center gap-1 whitespace-nowrap shrink-0 disabled:opacity-40 transition-colors"
            >
              <Download className="w-3 h-3" />
              <span>Export</span>
            </button>
          </div>
        </header>
      )}

      {/* 2. MAIN MENU BAR (10 PDF Menus: File, Edit, Image, Select, Layer, Effects, Colors, View, Window, Help) */}
      {!isPresentation && (
        <nav
          aria-label="Main Menu Bar"
          className="h-7 px-2 border-b border-[var(--ws-border)] bg-[var(--ws-surface)] flex items-center justify-between gap-2 shrink-0 z-30"
        >
          <div ref={menuContainerRef} className="relative flex items-center gap-0.5 min-w-0">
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

            {openMenu && (
              <div
                role="menu"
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
                    <button type="button" role="menuitem" onClick={() => { setRibbonVisible((v) => !v); setOpenMenu(null); }} className="w-full px-2.5 py-1 rounded-xs flex items-center gap-2 hover:bg-sky-500 hover:text-white">
                      {ribbonVisible ? <Check className="w-3 h-3" /> : <span className="w-3" />}Ribbon Toolbar
                    </button>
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
                    <button type="button" role="menuitem" onClick={() => { lockAllToolbars(!allToolbarsLocked); setOpenMenu(null); }} className="w-full px-2.5 py-1 rounded-xs flex items-center justify-between hover:bg-sky-500 hover:text-white">
                      <span className="flex items-center gap-2">
                        {allToolbarsLocked ? <Unlock className="w-3 h-3 text-amber-400" /> : <Lock className="w-3 h-3" />}
                        <span>{allToolbarsLocked ? 'Unlock All Toolbars' : 'Lock All Toolbars'}</span>
                      </span>
                    </button>
                    <button type="button" role="menuitem" onClick={() => { setManagerOpen(true); setOpenMenu(null); }} className="w-full px-2.5 py-1 rounded-xs flex items-center gap-2 hover:bg-sky-500 hover:text-white">
                      <SlidersHorizontal className="w-3 h-3" /><span>Workspace Manager...</span>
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
              </div>
            )}
          </div>

          <div className="flex items-center gap-1.5 text-[10px] text-[var(--ws-muted)] shrink-0">
            <button
              type="button"
              onClick={() => { setCommandBarVisible(true); setTimeout(() => commandInputRef.current?.focus(), 0); }}
              className="px-1.5 py-0.5 rounded-xs hover:bg-[var(--ws-hover)] hover:text-[var(--ws-text)] flex items-center gap-1 font-mono-nums"
              title="Universal Search & Commands (Ctrl+K)"
            >
              <span>Search</span>
              <span className="px-1 rounded-xs border border-[var(--ws-border)] text-[9px]">Ctrl+K</span>
            </button>
            <button
              type="button"
              onClick={handleSaveCustomPreset}
              title="Save current layout as Custom Workspace"
              className="px-1.5 py-0.5 rounded-xs hover:bg-[var(--ws-hover)] hover:text-[var(--ws-text)] flex items-center gap-1"
            >
              <Save className="w-3 h-3" />
              <span>Save Layout</span>
            </button>
            <button
              type="button"
              aria-label="Reset Default Layout"
              title="Reset Default Layout (Alt+Shift+0)"
              onClick={resetDefaultLayout}
              className="p-1 rounded-xs hover:bg-[var(--ws-hover)] hover:text-[var(--ws-text)]"
            >
              <RotateCcw className="w-3 h-3" />
            </button>
          </div>
        </nav>
      )}

      {/* 3. CATEGORY-BASED RIBBON TAB & RIBBON TOOLBAR (11 PDF Tabs) */}
      <PdfRibbonBar
        callbacks={ribbonCallbacks}
        visible={!isPresentation && ribbonVisible}
        collapsed={ribbonCollapsed}
        onToggleCollapsed={() => setRibbonCollapsed((c) => !c)}
      />

      {/* 4. STANDARD / TOP DOCKED TOOLBARS (share any row side-by-side) */}
      {!isPresentation && topTracks.length > 0 && (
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

      {/* 5. OPEN DOCUMENT TABS */}
      {!isPresentation && ed.documents.length > 0 && (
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

      {/* 6. MAIN WORKSPACE AREA */}
      <div className="flex-1 min-h-0 flex relative overflow-hidden">
        {/* LEFT DOCKED TOOLBARS (share any column top-to-bottom) */}
        {!isPresentation && leftTracks.length > 0 && (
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
        {!isPresentation && (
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
        )}

        {/* CENTER CANVAS VIEWPORT */}
        <main
          data-ws-canvas-stage="true"
          onMouseMove={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            const relX = Math.round(e.clientX - rect.left);
            const relY = Math.round(e.clientY - rect.top);
            setCursorCoords({ x: relX, y: relY });
          }}
          onMouseLeave={() => setCursorCoords(null)}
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
          {/* SHEET FRAME OVERLAY FOR LAYOUT 01 (A4 PORTRAIT) / LAYOUT 02 (LANDSCAPE) */}
          {(layoutViewMode === 'layout-01' || layoutViewMode === 'layout-02') && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 flex items-center justify-center p-8 z-20"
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
            </div>
          )}

          {/* EXIT PRESENTATION OVERLAY */}
          {isPresentation && (
            <button
              type="button"
              onClick={() => setLayoutViewMode('model')}
              className="fixed top-3 right-3 z-[220] px-3 py-1.5 rounded-md bg-[var(--ws-menu)]/90 border border-[var(--ws-border-strong)] text-xs font-medium text-[var(--ws-text)] shadow-xl hover:bg-sky-500 hover:text-white flex items-center gap-1.5"
            >
              <Minimize2 className="w-3.5 h-3.5" />
              <span>Exit Presentation</span>
            </button>
          )}
        </main>

        {/* RIGHT DOCKABLE PANELS */}
        {!isPresentation && (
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
        )}

        {/* RIGHT DOCKED TOOLBARS (share any column top-to-bottom) */}
        {!isPresentation && rightTracks.length > 0 && (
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
        {!isPresentation && (
          <aside
            aria-label="Panel Quick Access Rail"
            className="w-9 border-l border-[var(--ws-border)] bg-[var(--ws-header)] py-1.5 flex flex-col items-center gap-0.5 overflow-y-auto shrink-0"
          >
            {PANEL_RAIL_ICONS.map(({ id, label, icon: Icon }) => {
              const isExpandedInColumn = visibleRightColumnIds.includes(id);
              const isStackedMulti = isExpandedInColumn && visibleRightColumnIds.length > 1;
              return (
                <button
                  key={id}
                  type="button"
                  aria-label={`Toggle ${label}`}
                  aria-pressed={isExpandedInColumn}
                  title={`${label} — Click: expand single · Double-click: stack in column`}
                  onClick={(e) => {
                    if (railClickTimerRef.current !== null) {
                      window.clearTimeout(railClickTimerRef.current);
                      railClickTimerRef.current = null;
                    }
                    // Keyboard activation (Enter/Space) fires with detail === 0 -> run immediately
                    if (e.detail === 0) {
                      handleRailPanelSingleClick(id);
                      return;
                    }
                    // Ignore second click of a double-click sequence
                    if (e.detail >= 2) return;
                    railClickTimerRef.current = window.setTimeout(() => {
                      railClickTimerRef.current = null;
                      handleRailPanelSingleClick(id);
                    }, 220);
                  }}
                  onDoubleClick={(e) => {
                    e.preventDefault();
                    handleRailPanelDoubleClick(id);
                  }}
                  className={`relative w-7 h-7 rounded-xs flex items-center justify-center shrink-0 transition-colors ${
                    isExpandedInColumn
                      ? 'bg-sky-500/20 text-sky-400'
                      : 'text-[var(--ws-muted)] hover:text-[var(--ws-text)] hover:bg-[var(--ws-hover)]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {isStackedMulti && (
                    <span
                      aria-hidden="true"
                      className="absolute top-0.5 right-0.5 w-1.5 h-1.5 rounded-full bg-sky-400"
                    />
                  )}
                </button>
              );
            })}
          </aside>
        )}
      </div>

      {/* 6B. BOTTOM DOCKED TOOLBARS (share any row side-by-side) */}
      {!isPresentation && bottomTracks.length > 0 && (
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
        activePreset={activePreset}
        onApplyPreset={handleApplyPreset}
        onSaveCustomPreset={handleSaveCustomPreset}
        onUpdateToolbar={updateToolbar}
        onMoveToolbarToTrack={handleMoveToolbarToTrack}
        onMoveToolbarWithinTrack={handleMoveToolbarWithinTrack}
        onLockAllToolbars={lockAllToolbars}
        onUpdatePanel={updatePanel}
        onTogglePanelOpen={togglePanelOpenFromManager}
        onMovePanel={movePanel}
        onResetDefaultLayout={resetDefaultLayout}
      />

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

      {/* 8. MODEL & LAYOUT TAB STRIP (PDF Section 11) */}
      {!isPresentation && (
        <div
          aria-label="Model and Layout Tabs"
          className="h-6 px-2 border-t border-[var(--ws-border)] bg-[var(--ws-header)] flex items-center gap-0.5 text-[10px] font-medium shrink-0 select-none"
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
              onClick={() => setLayoutViewMode(tab.id)}
              className={`h-5 px-2.5 rounded-t-xs flex items-center gap-1 transition-colors ${
                layoutViewMode === tab.id
                  ? 'bg-[var(--ws-surface)] text-sky-400 border-x border-t border-[var(--ws-border)]'
                  : 'text-[var(--ws-muted)] hover:text-[var(--ws-text)] hover:bg-[var(--ws-hover)]'
              }`}
            >
              <tab.icon className="w-2.5 h-2.5" />
              <span>{tab.label}</span>
            </button>
          ))}
          <button
            type="button"
            disabled={!activeDoc}
            onClick={() => ed.openPrintModal()}
            className="h-5 px-2.5 rounded-t-xs flex items-center gap-1 text-[var(--ws-muted)] hover:text-[var(--ws-text)] hover:bg-[var(--ws-hover)] disabled:opacity-35 transition-colors"
          >
            <Printer className="w-2.5 h-2.5" />
            <span>Print Preview</span>
          </button>
        </div>
      )}

      {/* 9. COMMAND & UNIVERSAL SEARCH BAR (PDF Section 12) */}
      <CommandBar
        visible={!isPresentation && commandBarVisible}
        commands={commandEntries}
        inputRef={commandInputRef}
      />

      {/* 10. COMPLETE STATUS BAR (PDF Section 13) */}
      {!isPresentation && (
        <footer className="h-7 px-3 border-t border-[var(--ws-border)] bg-[var(--ws-header)] flex items-center justify-between gap-3 text-[10px] text-[var(--ws-muted)] shrink-0 overflow-x-auto">
          <div className="flex items-center gap-2.5 min-w-0 font-mono-nums whitespace-nowrap">
            <span className="text-[var(--ws-text)] capitalize font-medium">{ed.activeTool.replace(/-/g, ' ')}</span>
            <span aria-hidden="true">·</span>
            <span>X: {cursorCoords ? cursorCoords.x : '—'} Y: {cursorCoords ? cursorCoords.y : '—'}</span>
            {activeDoc && (
              <>
                <span aria-hidden="true">·</span>
                <span>{activeDoc.width} × {activeDoc.height} px</span>
                <span aria-hidden="true">·</span>
                <span>{activeDoc.dpi ?? 300} DPI</span>
                <span aria-hidden="true">·</span>
                <span>RGB/{activeDoc.bitDepth ?? 8}</span>
                <span aria-hidden="true">·</span>
                <span>{estDocSizeMb} MB</span>
                <span aria-hidden="true">·</span>
                <span>{activeDoc.layers.length} layers</span>
              </>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0 whitespace-nowrap">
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
              onClick={() => ed.setSnapToGuides(!ed.snapToGuides)}
              title="Toggle Snap to Grid & Guides"
              className={`px-1.5 py-0.5 rounded-xs flex items-center gap-1 transition-colors ${
                ed.snapToGuides ? 'bg-sky-500/20 text-sky-400' : 'hover:bg-[var(--ws-hover)]'
              }`}
            >
              <Magnet className="w-3 h-3" />
              <span>Snap</span>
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
                className="w-10 text-center text-[var(--ws-text)] hover:text-sky-400 disabled:opacity-40"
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
