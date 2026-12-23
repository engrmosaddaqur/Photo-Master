import { RightPanelTab } from '../types/editor';

export type WToolbarId = 'standard' | 'tools' | 'modify' | 'annotation' | 'colors';
export type WToolbarDock = 'left' | 'right' | 'top' | 'floating';
export type WToolbarOrientation = 'vertical' | 'horizontal';
export type WToolbarIconSize = 'sm' | 'md' | 'lg';

export interface WToolbarState {
  id: WToolbarId;
  visible: boolean;
  dock: WToolbarDock;
  orientation: WToolbarOrientation;
  locked: boolean;
  iconSize: WToolbarIconSize;
  floatingX: number;
  floatingY: number;
  track: number; // Row index (when dock === 'top') or Column index (when dock === 'left' | 'right')
  order: number; // Position inside the same row or column
}

export interface WToolbarDescriptor {
  id: WToolbarId;
  label: string;
  shortLabel: string;
  shortcut: string;
  shortcutKey: string; // digit used with Alt+<digit>
  description: string;
}

export const W_TOOLBAR_ORDER: WToolbarId[] = [
  'standard',
  'tools',
  'modify',
  'annotation',
  'colors',
];

export const W_TOOLBAR_META: Record<WToolbarId, WToolbarDescriptor> = {
  standard: {
    id: 'standard',
    label: 'Standard Toolbar',
    shortLabel: 'Standard',
    shortcut: 'Alt+1',
    shortcutKey: '1',
    description: 'New, Open, Save, Undo, Redo, Zoom, Rulers, Grid & Export',
  },
  tools: {
    id: 'tools',
    label: 'Tools Palette',
    shortLabel: 'Tools',
    shortcut: 'Alt+2',
    shortcutKey: '2',
    description: 'Move, Selection, Crop, Brush, Retouch, Vector, Type & Zoom tools',
  },
  modify: {
    id: 'modify',
    label: 'Modify & Transform',
    shortLabel: 'Modify',
    shortcut: 'Alt+3',
    shortcutKey: '3',
    description: 'Rotate, Flip, Auto Enhance, Free Transform, Duplicate, Group & Delete',
  },
  annotation: {
    id: 'annotation',
    label: 'Annotation Toolbar',
    shortLabel: 'Markup',
    shortcut: 'Alt+4',
    shortcutKey: '4',
    description: 'Non-destructive Text Note, Arrow, Shape, Callout & Ruler markup',
  },
  colors: {
    id: 'colors',
    label: 'Colors & Mode',
    shortLabel: 'Colors',
    shortcut: 'Alt+5',
    shortcutKey: '5',
    description: 'Foreground/Background swatches, Swap, Default B&W & Quick Mask',
  },
};

export interface WIconMetrics {
  buttonClass: string;
  iconClass: string;
  swatchSize: number;
  gapClass: string;
}

export function getWToolbarIconMetrics(size: WToolbarIconSize): WIconMetrics {
  if (size === 'lg') {
    return {
      buttonClass: 'w-8 h-8',
      iconClass: 'w-4 h-4',
      swatchSize: 20,
      gapClass: 'gap-1',
    };
  }
  if (size === 'md') {
    return {
      buttonClass: 'w-7 h-7',
      iconClass: 'w-3.5 h-3.5',
      swatchSize: 16,
      gapClass: 'gap-0.5',
    };
  }
  return {
    buttonClass: 'w-6 h-6',
    iconClass: 'w-3.5 h-3.5',
    swatchSize: 14,
    gapClass: 'gap-0.5',
  };
}

export type WPanelZone = 'left' | 'right' | 'floating';
export type WPanelGroupSlot = 'primary' | 'secondary';
export type WSplitDirection = 'vertical' | 'horizontal';

export interface WPanelState {
  id: RightPanelTab;
  open: boolean;
  zone: WPanelZone;
  groupSlot: WPanelGroupSlot;
  autoHide: boolean;
  pinned: boolean;
  locked: boolean;
  floatingX: number;
  floatingY: number;
  floatingW: number;
  floatingH: number;
  minimized: boolean;
}

export interface WPanelDescriptor {
  id: RightPanelTab;
  label: string;
  shortcut?: string;
  description: string;
}

export const W_PANEL_CATALOG: WPanelDescriptor[] = [
  { id: 'layers', label: 'Layers', shortcut: 'F7', description: 'Manage layers, masks, opacity & blending' },
  { id: 'properties', label: 'Properties', description: 'Inspector for selected layer, text or shape' },
  { id: 'adjustments', label: 'Adjustments', description: 'Tone, light, exposure & color sliders' },
  { id: 'presets', label: 'Presets', description: 'Color grading looks & custom LUT presets' },
  { id: 'color', label: 'Color', description: 'Color picker, swatches & harmonies' },
  { id: 'history', label: 'History', description: 'Editing timeline & snapshots' },
  { id: 'navigator', label: 'Navigator', description: 'Zoom preview & quick canvas panning' },
  { id: 'channels', label: 'Channels', description: 'RGB & alpha selection channels' },
  { id: 'paths', label: 'Paths', description: 'Vector paths & anchor management' },
  { id: 'brush-settings', label: 'Brushes', description: 'Brush tip size, flow, scatter & dynamics' },
  { id: 'actions', label: 'Actions', shortcut: 'Alt+F9', description: 'Recorded editing macros & batch playback' },
  { id: 'info', label: 'Info', description: 'Cursor coordinates, color readouts & document stats' },
  { id: 'notes', label: 'Notes', description: 'Canvas notes & review annotations' },
  { id: 'clone-source', label: 'Clone Source', description: 'Clone stamp offset, scale & overlay controls' },
  { id: 'timeline', label: 'Timeline', description: 'Frame & keyframe motion timeline' },
  { id: 'ai-assistant', label: 'Smart Tools', description: 'Offline analysis & local quick utilities' },
];

export const W_PANEL_LABEL_MAP: Record<RightPanelTab, string> = W_PANEL_CATALOG.reduce(
  (acc, item) => {
    acc[item.id] = item.label;
    return acc;
  },
  {} as Record<RightPanelTab, string>
);

export function getWPanelLabel(id: RightPanelTab): string {
  return W_PANEL_LABEL_MAP[id] ?? id;
}

export interface WDockConfig {
  width: number;
  splitActive: boolean;
  splitDirection: WSplitDirection;
  splitRatio: number; // 0.2 .. 0.8
  activePrimary: RightPanelTab | null;
  activeSecondary: RightPanelTab | null;
  primaryOrder: RightPanelTab[];
  secondaryOrder: RightPanelTab[];
}

export interface WorkspaceEngineState {
  toolbars: Record<WToolbarId, WToolbarState>;
  panels: Record<RightPanelTab, WPanelState>;
  leftDock: WDockConfig;
  rightDock: WDockConfig;
}

export const WORKSPACE_STORAGE_KEY = 'photomaster_workspace_engine_v1';

export function clampNumber(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function clampFloatingRect(
  x: number,
  y: number,
  width: number,
  height: number,
  viewportW = typeof window !== 'undefined' ? window.innerWidth : 1440,
  viewportH = typeof window !== 'undefined' ? window.innerHeight : 900
): { x: number; y: number; width: number; height: number } {
  const safeW = clampNumber(width, 180, Math.max(220, viewportW - 24));
  const safeH = clampNumber(height, 120, Math.max(180, viewportH - 80));
  const safeX = clampNumber(x, 8, Math.max(8, viewportW - safeW - 8));
  const safeY = clampNumber(y, 44, Math.max(44, viewportH - 44));
  return { x: Math.round(safeX), y: Math.round(safeY), width: Math.round(safeW), height: Math.round(safeH) };
}

export function clampToolbarFloatPos(
  x: number,
  y: number,
  viewportW = typeof window !== 'undefined' ? window.innerWidth : 1440,
  viewportH = typeof window !== 'undefined' ? window.innerHeight : 900
): { x: number; y: number } {
  return {
    x: Math.round(clampNumber(x, 8, Math.max(8, viewportW - 72))),
    y: Math.round(clampNumber(y, 44, Math.max(44, viewportH - 72))),
  };
}

export function createDefaultWorkspaceState(): WorkspaceEngineState {
  const toolbars: Record<WToolbarId, WToolbarState> = {
    standard: {
      id: 'standard',
      visible: true,
      dock: 'top',
      orientation: 'horizontal',
      locked: false,
      iconSize: 'sm',
      floatingX: 120,
      floatingY: 64,
      track: 0,
      order: 0,
    },
    tools: {
      id: 'tools',
      visible: true,
      dock: 'left',
      orientation: 'vertical',
      locked: false,
      iconSize: 'md',
      floatingX: 72,
      floatingY: 96,
      track: 0,
      order: 0,
    },
    modify: {
      id: 'modify',
      visible: true,
      dock: 'left',
      orientation: 'vertical',
      locked: false,
      iconSize: 'sm',
      floatingX: 132,
      floatingY: 96,
      track: 1,
      order: 0,
    },
    annotation: {
      id: 'annotation',
      visible: false,
      dock: 'left',
      orientation: 'vertical',
      locked: false,
      iconSize: 'sm',
      floatingX: 192,
      floatingY: 96,
      track: 1,
      order: 2,
    },
    colors: {
      id: 'colors',
      visible: true,
      dock: 'left',
      orientation: 'vertical',
      locked: false,
      iconSize: 'sm',
      floatingX: 252,
      floatingY: 96,
      track: 1,
      order: 1,
    },
  };

  const defaultRightPrimary: RightPanelTab[] = ['layers', 'adjustments', 'presets', 'color', 'history'];
  const defaultRightSecondary: RightPanelTab[] = ['properties'];

  const panels = {} as Record<RightPanelTab, WPanelState>;
  W_PANEL_CATALOG.forEach((entry, idx) => {
    const inPrimary = defaultRightPrimary.includes(entry.id);
    const inSecondary = defaultRightSecondary.includes(entry.id);
    panels[entry.id] = {
      id: entry.id,
      open: inPrimary || inSecondary,
      zone: 'right',
      groupSlot: inSecondary ? 'secondary' : 'primary',
      autoHide: false,
      pinned: true,
      locked: false,
      floatingX: 180 + (idx % 4) * 32,
      floatingY: 110 + (idx % 4) * 28,
      floatingW: 310,
      floatingH: 390,
      minimized: false,
    };
  });

  return {
    toolbars,
    panels,
    leftDock: {
      width: 280,
      splitActive: false,
      splitDirection: 'vertical',
      splitRatio: 0.55,
      activePrimary: null,
      activeSecondary: null,
      primaryOrder: [],
      secondaryOrder: [],
    },
    rightDock: {
      width: 320,
      splitActive: true,
      splitDirection: 'vertical',
      splitRatio: 0.56,
      activePrimary: 'layers',
      activeSecondary: 'properties',
      primaryOrder: defaultRightPrimary,
      secondaryOrder: defaultRightSecondary,
    },
  };
}

export function loadWorkspaceState(): WorkspaceEngineState {
  const fallback = createDefaultWorkspaceState();
  if (typeof window === 'undefined' || !window.localStorage) return fallback;
  try {
    const raw = window.localStorage.getItem(WORKSPACE_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<WorkspaceEngineState>;
    if (!parsed || typeof parsed !== 'object') return fallback;

    const toolbars = { ...fallback.toolbars };
    if (parsed.toolbars) {
      for (const id of W_TOOLBAR_ORDER) {
        const saved = parsed.toolbars[id];
        if (!saved) continue;
        toolbars[id] = {
          ...fallback.toolbars[id],
          ...saved,
          id,
          dock:
            saved.dock === 'left' || saved.dock === 'right' || saved.dock === 'top' || saved.dock === 'floating'
              ? saved.dock
              : fallback.toolbars[id].dock,
          orientation: saved.orientation === 'horizontal' || saved.orientation === 'vertical'
            ? saved.orientation
            : fallback.toolbars[id].orientation,
          iconSize: saved.iconSize === 'sm' || saved.iconSize === 'md' || saved.iconSize === 'lg'
            ? saved.iconSize
            : fallback.toolbars[id].iconSize,
          track: typeof saved.track === 'number' && Number.isFinite(saved.track)
            ? Math.max(0, Math.floor(saved.track))
            : fallback.toolbars[id].track,
          order: typeof saved.order === 'number' && Number.isFinite(saved.order)
            ? saved.order
            : fallback.toolbars[id].order,
        };
      }
    }

    const panels = { ...fallback.panels };
    if (parsed.panels) {
      for (const entry of W_PANEL_CATALOG) {
        const saved = parsed.panels[entry.id];
        if (!saved) continue;
        const pinned = typeof saved.pinned === 'boolean' ? saved.pinned : true;
        panels[entry.id] = {
          ...fallback.panels[entry.id],
          ...saved,
          id: entry.id,
          pinned,
          autoHide: typeof saved.autoHide === 'boolean' ? saved.autoHide : !pinned,
          locked: Boolean(saved.locked),
          zone:
            saved.zone === 'left' || saved.zone === 'right' || saved.zone === 'floating'
              ? saved.zone
              : fallback.panels[entry.id].zone,
          groupSlot: saved.groupSlot === 'secondary' ? 'secondary' : 'primary',
        };
      }
    }

    const mergeDock = (saved: Partial<WDockConfig> | undefined, base: WDockConfig): WDockConfig => {
      if (!saved) return base;
      const validIds = new Set(W_PANEL_CATALOG.map((p) => p.id));
      const cleanOrder = (list: unknown, def: RightPanelTab[]) =>
        Array.isArray(list) ? list.filter((x): x is RightPanelTab => typeof x === 'string' && validIds.has(x as RightPanelTab)) : def;
      return {
        width: typeof saved.width === 'number' ? clampNumber(saved.width, 220, 560) : base.width,
        splitActive: typeof saved.splitActive === 'boolean' ? saved.splitActive : base.splitActive,
        splitDirection: saved.splitDirection === 'horizontal' ? 'horizontal' : 'vertical',
        splitRatio: typeof saved.splitRatio === 'number' ? clampNumber(saved.splitRatio, 0.2, 0.8) : base.splitRatio,
        activePrimary: saved.activePrimary && validIds.has(saved.activePrimary) ? saved.activePrimary : base.activePrimary,
        activeSecondary: saved.activeSecondary && validIds.has(saved.activeSecondary) ? saved.activeSecondary : base.activeSecondary,
        primaryOrder: cleanOrder(saved.primaryOrder, base.primaryOrder),
        secondaryOrder: cleanOrder(saved.secondaryOrder, base.secondaryOrder),
      };
    };

    return {
      toolbars,
      panels,
      leftDock: mergeDock(parsed.leftDock, fallback.leftDock),
      rightDock: mergeDock(parsed.rightDock, fallback.rightDock),
    };
  } catch {
    return fallback;
  }
}

export function saveWorkspaceState(state: WorkspaceEngineState): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(WORKSPACE_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore quota errors
  }
}

function removeFromOrder(order: RightPanelTab[], id: RightPanelTab): RightPanelTab[] {
  return order.filter((item) => item !== id);
}

function normalizeActive(order: RightPanelTab[], current: RightPanelTab | null): RightPanelTab | null {
  if (current && order.includes(current)) return current;
  return order[0] ?? null;
}

export function movePanelToZone(
  state: WorkspaceEngineState,
  panelId: RightPanelTab,
  targetZone: WPanelZone,
  targetSlot: WPanelGroupSlot = 'primary',
  allowLocked = false
): WorkspaceEngineState {
  const panel = state.panels[panelId];
  if (!panel || (panel.locked && !allowLocked)) return state;

  let leftDock = {
    ...state.leftDock,
    primaryOrder: removeFromOrder(state.leftDock.primaryOrder, panelId),
    secondaryOrder: removeFromOrder(state.leftDock.secondaryOrder, panelId),
  };
  let rightDock = {
    ...state.rightDock,
    primaryOrder: removeFromOrder(state.rightDock.primaryOrder, panelId),
    secondaryOrder: removeFromOrder(state.rightDock.secondaryOrder, panelId),
  };

  if (targetZone === 'left') {
    if (targetSlot === 'secondary') {
      leftDock.secondaryOrder = [...leftDock.secondaryOrder, panelId];
      leftDock.activeSecondary = panelId;
      leftDock.splitActive = true;
    } else {
      leftDock.primaryOrder = [...leftDock.primaryOrder, panelId];
      leftDock.activePrimary = panelId;
    }
  } else if (targetZone === 'right') {
    if (targetSlot === 'secondary') {
      rightDock.secondaryOrder = [...rightDock.secondaryOrder, panelId];
      rightDock.activeSecondary = panelId;
      rightDock.splitActive = true;
    } else {
      rightDock.primaryOrder = [...rightDock.primaryOrder, panelId];
      rightDock.activePrimary = panelId;
    }
  }

  leftDock.activePrimary = normalizeActive(leftDock.primaryOrder, leftDock.activePrimary);
  leftDock.activeSecondary = normalizeActive(leftDock.secondaryOrder, leftDock.activeSecondary);
  if (leftDock.secondaryOrder.length === 0) leftDock.splitActive = false;

  rightDock.activePrimary = normalizeActive(rightDock.primaryOrder, rightDock.activePrimary);
  rightDock.activeSecondary = normalizeActive(rightDock.secondaryOrder, rightDock.activeSecondary);
  if (rightDock.secondaryOrder.length === 0) rightDock.splitActive = false;

  const floatingCount = Object.values(state.panels).filter((p) => p.open && p.zone === 'floating').length;
  const rect = clampFloatingRect(
    panel.zone === 'floating' ? panel.floatingX : 180 + (floatingCount % 5) * 28,
    panel.zone === 'floating' ? panel.floatingY : 100 + (floatingCount % 5) * 26,
    panel.floatingW,
    panel.floatingH
  );

  return {
    ...state,
    leftDock,
    rightDock,
    panels: {
      ...state.panels,
      [panelId]: {
        ...panel,
        open: true,
        zone: targetZone,
        groupSlot: targetZone === 'floating' ? 'primary' : targetSlot,
        minimized: false,
        floatingX: rect.x,
        floatingY: rect.y,
        floatingW: rect.width,
        floatingH: rect.height,
      },
    },
  };
}

export function closePanelInState(state: WorkspaceEngineState, panelId: RightPanelTab): WorkspaceEngineState {
  const panel = state.panels[panelId];
  if (!panel) return state;

  const leftPrimary = removeFromOrder(state.leftDock.primaryOrder, panelId);
  const leftSecondary = removeFromOrder(state.leftDock.secondaryOrder, panelId);
  const rightPrimary = removeFromOrder(state.rightDock.primaryOrder, panelId);
  const rightSecondary = removeFromOrder(state.rightDock.secondaryOrder, panelId);

  return {
    ...state,
    panels: {
      ...state.panels,
      [panelId]: { ...panel, open: false },
    },
    leftDock: {
      ...state.leftDock,
      primaryOrder: leftPrimary,
      secondaryOrder: leftSecondary,
      activePrimary: normalizeActive(leftPrimary, state.leftDock.activePrimary),
      activeSecondary: normalizeActive(leftSecondary, state.leftDock.activeSecondary),
      splitActive: leftSecondary.length > 0 ? state.leftDock.splitActive : false,
    },
    rightDock: {
      ...state.rightDock,
      primaryOrder: rightPrimary,
      secondaryOrder: rightSecondary,
      activePrimary: normalizeActive(rightPrimary, state.rightDock.activePrimary),
      activeSecondary: normalizeActive(rightSecondary, state.rightDock.activeSecondary),
      splitActive: rightSecondary.length > 0 ? state.rightDock.splitActive : false,
    },
  };
}

export function openPanelInState(state: WorkspaceEngineState, panelId: RightPanelTab): WorkspaceEngineState {
  const panel = state.panels[panelId];
  if (!panel) return state;
  if (panel.open) {
    // Focus it inside its dock
    if (panel.zone === 'left') {
      return {
        ...state,
        leftDock: {
          ...state.leftDock,
          activePrimary: panel.groupSlot === 'primary' ? panelId : state.leftDock.activePrimary,
          activeSecondary: panel.groupSlot === 'secondary' ? panelId : state.leftDock.activeSecondary,
        },
        panels: {
          ...state.panels,
          [panelId]: { ...panel, minimized: false },
        },
      };
    }
    if (panel.zone === 'right') {
      return {
        ...state,
        rightDock: {
          ...state.rightDock,
          activePrimary: panel.groupSlot === 'primary' ? panelId : state.rightDock.activePrimary,
          activeSecondary: panel.groupSlot === 'secondary' ? panelId : state.rightDock.activeSecondary,
        },
        panels: {
          ...state.panels,
          [panelId]: { ...panel, minimized: false },
        },
      };
    }
    return {
      ...state,
      panels: {
        ...state.panels,
        [panelId]: { ...panel, minimized: false },
      },
    };
  }

  return movePanelToZone(state, panelId, panel.zone, panel.groupSlot, true);
}

export function toggleSplitForDock(
  state: WorkspaceEngineState,
  side: 'left' | 'right',
  panelToPlace?: RightPanelTab
): WorkspaceEngineState {
  const dockKey = side === 'left' ? 'leftDock' : 'rightDock';
  const dock = state[dockKey];

  if (dock.splitActive && !panelToPlace) {
    // Merge secondary tabs back into primary
    const mergedPrimary = [...dock.primaryOrder, ...dock.secondaryOrder.filter((id) => !dock.primaryOrder.includes(id))];
    const updatedPanels = { ...state.panels };
    for (const id of dock.secondaryOrder) {
      updatedPanels[id] = { ...updatedPanels[id], groupSlot: 'primary' };
    }
    return {
      ...state,
      panels: updatedPanels,
      [dockKey]: {
        ...dock,
        splitActive: false,
        primaryOrder: mergedPrimary,
        secondaryOrder: [],
        activePrimary: normalizeActive(mergedPrimary, dock.activePrimary),
        activeSecondary: null,
      },
    };
  }

  // Enable split using specified panel, or pick a sensible partner
  const candidate =
    panelToPlace ??
    dock.secondaryOrder[0] ??
    dock.primaryOrder.find((id) => id !== dock.activePrimary) ??
    (side === 'right' ? 'properties' : 'info');

  if (state.panels[candidate]?.locked) return state;

  return movePanelToZone(state, candidate, side, 'secondary');
}

export function reorderPanelTabOrder(
  state: WorkspaceEngineState,
  side: 'left' | 'right',
  slot: WPanelGroupSlot,
  fromId: RightPanelTab,
  toId: RightPanelTab
): WorkspaceEngineState {
  if (fromId === toId) return state;
  if (state.panels[fromId]?.locked || state.panels[toId]?.locked) return state;
  const dockKey = side === 'left' ? 'leftDock' : 'rightDock';
  const orderKey = slot === 'primary' ? 'primaryOrder' : 'secondaryOrder';
  const order = [...state[dockKey][orderKey]];
  const fromIdx = order.indexOf(fromId);
  const toIdx = order.indexOf(toId);
  if (fromIdx === -1 || toIdx === -1) return state;
  const [moved] = order.splice(fromIdx, 1);
  order.splice(toIdx, 0, moved);
  return {
    ...state,
    [dockKey]: {
      ...state[dockKey],
      [orderKey]: order,
    },
  };
}

export function groupToolbarsIntoTracks(toolbars: WToolbarState[]): WToolbarState[][] {
  const byTrack = new Map<number, WToolbarState[]>();
  for (const tb of toolbars) {
    const t = Math.max(0, Math.floor(tb.track ?? 0));
    const list = byTrack.get(t);
    if (list) list.push(tb);
    else byTrack.set(t, [tb]);
  }
  return Array.from(byTrack.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([, list]) => [...list].sort((a, b) => (a.order ?? 0) - (b.order ?? 0)));
}
