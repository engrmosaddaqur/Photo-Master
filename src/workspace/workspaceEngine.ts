import { RightPanelTab } from '../types/editor';

export type WToolbarId =
  | 'standard'
  | 'options'
  | 'tools'
  | 'modify'
  | 'selection'
  | 'layers'
  | 'type-vector'
  | 'annotation'
  | 'colors';
export type WToolbarDock = 'left' | 'right' | 'top' | 'bottom' | 'floating';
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
  track: number; // Row index (when dock === 'top' | 'bottom') or Column index (when dock === 'left' | 'right')
  order: number; // Position inside the same row or column
}

export type WToolbarDockedZone = Exclude<WToolbarDock, 'floating'>;

export interface ToolbarDropTarget {
  dock: WToolbarDockedZone;
  track: number;
  insertIndex: number;
  createNewTrack?: boolean;
  rect: { x: number; y: number; width: number; height: number };
  label: string;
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
  'options',
  'selection',
  'layers',
  'type-vector',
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
    description: 'All 63 Photoshop tools organized into flyout groups with 1/2-column toggle',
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
  options: {
    id: 'options',
    label: 'Tool Options Bar',
    shortLabel: 'Options',
    shortcut: 'Alt+6',
    shortcutKey: '6',
    description: 'Dynamic Photoshop options bar adapting live to the active tool',
  },
  selection: {
    id: 'selection',
    label: 'Selection & Mask',
    shortLabel: 'Selection',
    shortcut: 'Alt+7',
    shortcutKey: '7',
    description: 'Select All, Subject, Color Range, Select & Mask, Expand/Contract, Fill & Stroke',
  },
  layers: {
    id: 'layers',
    label: 'Layers & Blending',
    shortLabel: 'Layers',
    shortcut: 'Alt+8',
    shortcutKey: '8',
    description: 'New/Group/Mask/Clipping, Blend Mode, Opacity, Merge, Stamp Visible & Flatten',
  },
  'type-vector': {
    id: 'type-vector',
    label: 'Type & Vector',
    shortLabel: 'Type/Vec',
    shortcut: 'Alt+9',
    shortcutKey: '9',
    description: 'Horizontal/Vertical/Mask Type, Pen, Anchors, Path Select & Shape primitives',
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

export type WPanelZone = 'left' | 'right' | 'top' | 'bottom' | 'floating';
export type WPanelDockedZone = Exclude<WPanelZone, 'floating'>;
export type WPanelGroupSlot = 'primary' | 'secondary';
export type WSplitDirection = 'vertical' | 'horizontal';

export interface PanelDropTarget {
  zone: WPanelDockedZone;
  rect: { x: number; y: number; width: number; height: number };
  label: string;
}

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
  height?: number;
  splitActive: boolean;
  splitDirection: WSplitDirection;
  splitRatio: number; // 0.2 .. 0.8
  activePrimary: RightPanelTab | null;
  activeSecondary: RightPanelTab | null;
  primaryOrder: RightPanelTab[];
  secondaryOrder: RightPanelTab[];
  stackedPanels?: RightPanelTab[]; // Optional vertical multi-panel stack in exact rail icon order
}

export interface WorkspaceEngineState {
  toolbars: Record<WToolbarId, WToolbarState>;
  panels: Record<RightPanelTab, WPanelState>;
  leftDock: WDockConfig;
  rightDock: WDockConfig;
  topDock: WDockConfig;
  bottomDock: WDockConfig;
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

/** Full-screen clamp for floating panels so users can drag freely over the entire viewport. */
export function clampFullScreenPanelRect(
  x: number,
  y: number,
  width: number,
  height: number,
  viewportW = typeof window !== 'undefined' ? window.innerWidth : 1440,
  viewportH = typeof window !== 'undefined' ? window.innerHeight : 900
): { x: number; y: number; width: number; height: number } {
  const safeW = clampNumber(width, 180, Math.max(220, viewportW - 8));
  const safeH = clampNumber(height, 110, Math.max(150, viewportH - 8));
  // Keep at least 64px horizontally and 32px title bar vertically reachable on screen
  const safeX = clampNumber(x, Math.min(0, -(safeW - 80)), Math.max(0, viewportW - 64));
  const safeY = clampNumber(y, 0, Math.max(0, viewportH - 36));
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

/** Full-screen clamp for floating toolbars so users can drag freely over the entire viewport. */
export function clampFullScreenToolbarPos(
  x: number,
  y: number,
  viewportW = typeof window !== 'undefined' ? window.innerWidth : 1440,
  viewportH = typeof window !== 'undefined' ? window.innerHeight : 900
): { x: number; y: number } {
  return {
    x: Math.round(clampNumber(x, 0, Math.max(0, viewportW - 44))),
    y: Math.round(clampNumber(y, 0, Math.max(0, viewportH - 36))),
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
    options: {
      id: 'options',
      visible: true,
      dock: 'top',
      orientation: 'horizontal',
      locked: false,
      iconSize: 'sm',
      floatingX: 120,
      floatingY: 108,
      track: 1,
      order: 0,
    },
    selection: {
      id: 'selection',
      visible: false,
      dock: 'top',
      orientation: 'horizontal',
      locked: false,
      iconSize: 'sm',
      floatingX: 140,
      floatingY: 152,
      track: 2,
      order: 0,
    },
    layers: {
      id: 'layers',
      visible: false,
      dock: 'right',
      orientation: 'vertical',
      locked: false,
      iconSize: 'sm',
      floatingX: 980,
      floatingY: 112,
      track: 0,
      order: 0,
    },
    'type-vector': {
      id: 'type-vector',
      visible: false,
      dock: 'left',
      orientation: 'vertical',
      locked: false,
      iconSize: 'sm',
      floatingX: 312,
      floatingY: 96,
      track: 1,
      order: 3,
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
    topDock: {
      width: 320,
      height: 220,
      splitActive: false,
      splitDirection: 'horizontal',
      splitRatio: 0.5,
      activePrimary: null,
      activeSecondary: null,
      primaryOrder: [],
      secondaryOrder: [],
    },
    bottomDock: {
      width: 320,
      height: 220,
      splitActive: false,
      splitDirection: 'horizontal',
      splitRatio: 0.5,
      activePrimary: null,
      activeSecondary: null,
      primaryOrder: [],
      secondaryOrder: [],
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
            saved.dock === 'left' ||
            saved.dock === 'right' ||
            saved.dock === 'top' ||
            saved.dock === 'bottom' ||
            saved.dock === 'floating'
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
            saved.zone === 'left' ||
            saved.zone === 'right' ||
            saved.zone === 'top' ||
            saved.zone === 'bottom' ||
            saved.zone === 'floating'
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
      const cleanedStacked = Array.isArray(saved.stackedPanels)
        ? saved.stackedPanels.filter(
            (x): x is RightPanelTab => typeof x === 'string' && validIds.has(x as RightPanelTab)
          )
        : undefined;
      return {
        width: typeof saved.width === 'number' ? clampNumber(saved.width, 220, 560) : base.width,
        height: typeof saved.height === 'number' ? clampNumber(saved.height, 140, 420) : base.height,
        splitActive: typeof saved.splitActive === 'boolean' ? saved.splitActive : base.splitActive,
        splitDirection: saved.splitDirection === 'horizontal' ? 'horizontal' : 'vertical',
        splitRatio: typeof saved.splitRatio === 'number' ? clampNumber(saved.splitRatio, 0.2, 0.8) : base.splitRatio,
        activePrimary: saved.activePrimary && validIds.has(saved.activePrimary) ? saved.activePrimary : base.activePrimary,
        activeSecondary: saved.activeSecondary && validIds.has(saved.activeSecondary) ? saved.activeSecondary : base.activeSecondary,
        primaryOrder: cleanOrder(saved.primaryOrder, base.primaryOrder),
        secondaryOrder: cleanOrder(saved.secondaryOrder, base.secondaryOrder),
        ...(cleanedStacked && cleanedStacked.length > 0 ? { stackedPanels: cleanedStacked } : {}),
      };
    };

    return {
      toolbars,
      panels,
      leftDock: mergeDock(parsed.leftDock, fallback.leftDock),
      rightDock: mergeDock(parsed.rightDock, fallback.rightDock),
      topDock: mergeDock(parsed.topDock, fallback.topDock),
      bottomDock: mergeDock(parsed.bottomDock, fallback.bottomDock),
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

function getDockKey(side: WPanelDockedZone): 'leftDock' | 'rightDock' | 'topDock' | 'bottomDock' {
  if (side === 'left') return 'leftDock';
  if (side === 'right') return 'rightDock';
  if (side === 'top') return 'topDock';
  return 'bottomDock';
}

function stripPanelFromDock(dock: WDockConfig, panelId: RightPanelTab): WDockConfig {
  const primaryOrder = removeFromOrder(dock.primaryOrder, panelId);
  const secondaryOrder = removeFromOrder(dock.secondaryOrder, panelId);
  const stackedPanels = dock.stackedPanels ? removeFromOrder(dock.stackedPanels, panelId) : undefined;
  return {
    ...dock,
    primaryOrder,
    secondaryOrder,
    activePrimary: normalizeActive(primaryOrder, dock.activePrimary),
    activeSecondary: normalizeActive(secondaryOrder, dock.activeSecondary),
    splitActive: secondaryOrder.length > 0 ? dock.splitActive : false,
    stackedPanels: stackedPanels && stackedPanels.length > 0 ? stackedPanels : undefined,
  };
}

export function movePanelToZone(
  state: WorkspaceEngineState,
  panelId: RightPanelTab,
  targetZone: WPanelZone,
  targetSlot: WPanelGroupSlot = 'primary',
  allowLocked = false,
  floatPos?: { x: number; y: number }
): WorkspaceEngineState {
  const panel = state.panels[panelId];
  if (!panel || (panel.locked && !allowLocked)) return state;

  let leftDock = stripPanelFromDock(state.leftDock, panelId);
  let rightDock = stripPanelFromDock(state.rightDock, panelId);
  let topDock = stripPanelFromDock(state.topDock, panelId);
  let bottomDock = stripPanelFromDock(state.bottomDock, panelId);

  const assignToDock = (dock: WDockConfig): WDockConfig => {
    if (targetSlot === 'secondary') {
      return {
        ...dock,
        secondaryOrder: [...dock.secondaryOrder, panelId],
        activeSecondary: panelId,
        splitActive: true,
      };
    }
    return {
      ...dock,
      primaryOrder: [...dock.primaryOrder, panelId],
      activePrimary: panelId,
    };
  };

  if (targetZone === 'left') leftDock = assignToDock(leftDock);
  else if (targetZone === 'right') rightDock = assignToDock(rightDock);
  else if (targetZone === 'top') topDock = assignToDock(topDock);
  else if (targetZone === 'bottom') bottomDock = assignToDock(bottomDock);

  const floatingCount = Object.values(state.panels).filter((p) => p.open && p.zone === 'floating').length;
  const desiredX = floatPos
    ? floatPos.x
    : panel.zone === 'floating'
      ? panel.floatingX
      : 180 + (floatingCount % 5) * 28;
  const desiredY = floatPos
    ? floatPos.y
    : panel.zone === 'floating'
      ? panel.floatingY
      : 100 + (floatingCount % 5) * 26;
  const rect = floatPos
    ? clampFullScreenPanelRect(desiredX, desiredY, panel.floatingW, panel.floatingH)
    : clampFloatingRect(desiredX, desiredY, panel.floatingW, panel.floatingH);

  return {
    ...state,
    leftDock,
    rightDock,
    topDock,
    bottomDock,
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

  return {
    ...state,
    panels: {
      ...state.panels,
      [panelId]: { ...panel, open: false },
    },
    leftDock: stripPanelFromDock(state.leftDock, panelId),
    rightDock: stripPanelFromDock(state.rightDock, panelId),
    topDock: stripPanelFromDock(state.topDock, panelId),
    bottomDock: stripPanelFromDock(state.bottomDock, panelId),
  };
}

/** Float every unlocked open panel across the workspace so all panels are freely movable. */
export function floatAllOpenPanels(state: WorkspaceEngineState): WorkspaceEngineState {
  let next = state;
  const openIds = W_PANEL_CATALOG.map((p) => p.id).filter((id) => state.panels[id]?.open && !state.panels[id]?.locked);
  openIds.forEach((id, idx) => {
    const col = idx % 3;
    const row = Math.floor(idx / 3);
    next = movePanelToZone(next, id, 'floating', 'primary', false, {
      x: 120 + col * 326,
      y: 96 + row * 48,
    });
  });
  return next;
}

/** Float every unlocked visible toolbar across the workspace so all toolbars are freely movable. */
export function floatAllVisibleToolbars(state: WorkspaceEngineState): WorkspaceEngineState {
  const nextToolbars = { ...state.toolbars };
  const visibleIds = W_TOOLBAR_ORDER.filter((id) => nextToolbars[id]?.visible && !nextToolbars[id]?.locked);
  visibleIds.forEach((id, idx) => {
    const pos = clampFullScreenToolbarPos(24 + idx * 62, 112);
    nextToolbars[id] = {
      ...nextToolbars[id],
      dock: 'floating',
      floatingX: pos.x,
      floatingY: pos.y,
    };
  });
  let compacted = nextToolbars;
  (['left', 'right', 'top', 'bottom'] as WToolbarDockedZone[]).forEach((dock) => {
    compacted = compactToolbarDockTracks(compacted, dock);
  });
  return { ...state, toolbars: compacted };
}

/**
 * Returns the currently expanded panel IDs in the right dock column,
 * in top-to-bottom visual order.
 */
export function getVisibleRightColumnPanels(state: WorkspaceEngineState): RightPanelTab[] {
  const dock = state.rightDock;
  if (dock.stackedPanels && dock.stackedPanels.length > 0) {
    return dock.stackedPanels.filter((id) => state.panels[id]?.open && state.panels[id]?.zone === 'right');
  }
  const result: RightPanelTab[] = [];
  const primaryOpen = dock.primaryOrder.filter((id) => state.panels[id]?.open && state.panels[id]?.zone === 'right');
  const activeP = dock.activePrimary && primaryOpen.includes(dock.activePrimary) ? dock.activePrimary : primaryOpen[0];
  if (activeP) result.push(activeP);
  if (dock.splitActive) {
    const secondaryOpen = dock.secondaryOrder.filter((id) => state.panels[id]?.open && state.panels[id]?.zone === 'right');
    const activeS =
      dock.activeSecondary && secondaryOpen.includes(dock.activeSecondary)
        ? dock.activeSecondary
        : secondaryOpen[0];
    if (activeS && !result.includes(activeS)) result.push(activeS);
  }
  return result;
}

/**
 * Single-click on the right panel icon rail:
 * - Always expands strictly ONE panel in the right column (collapsing all other right-dock panels).
 * - If that panel is already the sole expanded right-dock panel, toggles it closed.
 */
export function expandSinglePanelFromRail(
  state: WorkspaceEngineState,
  panelId: RightPanelTab
): WorkspaceEngineState {
  const panel = state.panels[panelId];
  if (!panel) return state;

  const visibleRight = getVisibleRightColumnPanels(state);
  if (visibleRight.length === 1 && visibleRight[0] === panelId && !panel.minimized) {
    return closePanelInState(state, panelId);
  }

  // If the clicked panel is locked inside another zone (left / floating), just un-minimize/leave it safe
  if (panel.locked && panel.zone !== 'right') {
    return openPanelInState(state, panelId);
  }

  const nextPanels: Record<RightPanelTab, WPanelState> = { ...state.panels };
  for (const entry of W_PANEL_CATALOG) {
    const p = nextPanels[entry.id];
    if (!p) continue;
    if (entry.id === panelId) {
      nextPanels[entry.id] = {
        ...p,
        open: true,
        zone: 'right',
        groupSlot: 'primary',
        minimized: false,
        autoHide: false,
        pinned: true,
      };
    } else if (p.zone === 'right' && p.open) {
      nextPanels[entry.id] = { ...p, open: false };
    }
  }

  const leftDock = stripPanelFromDock(state.leftDock, panelId);
  const topDock = stripPanelFromDock(state.topDock, panelId);
  const bottomDock = stripPanelFromDock(state.bottomDock, panelId);

  return {
    ...state,
    panels: nextPanels,
    leftDock,
    topDock,
    bottomDock,
    rightDock: {
      ...state.rightDock,
      primaryOrder: [panelId],
      secondaryOrder: [],
      activePrimary: panelId,
      activeSecondary: null,
      splitActive: false,
      splitDirection: 'vertical',
      stackedPanels: [panelId],
    },
  };
}

/**
 * Double-click on the right panel icon rail:
 * - If another panel is already expanded in the right column, stacks `panelId` in the SAME column,
 *   automatically placed above or below according to `railOrder` (the exact vertical icon order).
 * - If `panelId` is already stacked in the right column, removes/collapses it while keeping others open.
 * - If no panel is open in the right column, expands `panelId` alone.
 */
export function toggleStackPanelInRail(
  state: WorkspaceEngineState,
  panelId: RightPanelTab,
  railOrder: RightPanelTab[]
): WorkspaceEngineState {
  const panel = state.panels[panelId];
  if (!panel) return state;

  const current = getVisibleRightColumnPanels(state);
  const rank = (id: RightPanelTab) => {
    const idx = railOrder.indexOf(id);
    return idx === -1 ? 999 : idx;
  };

  let nextStack: RightPanelTab[];
  if (current.includes(panelId)) {
    nextStack = current.filter((id) => id !== panelId);
  } else {
    if (panel.locked && panel.zone !== 'right') {
      return openPanelInState(state, panelId);
    }
    nextStack = [...current, panelId].sort((a, b) => rank(a) - rank(b));
  }

  const nextPanels: Record<RightPanelTab, WPanelState> = { ...state.panels };
  for (const entry of W_PANEL_CATALOG) {
    const p = nextPanels[entry.id];
    if (!p) continue;
    if (nextStack.includes(entry.id)) {
      const slot: WPanelGroupSlot = entry.id === nextStack[0] ? 'primary' : 'secondary';
      nextPanels[entry.id] = {
        ...p,
        open: true,
        zone: 'right',
        groupSlot: slot,
        minimized: false,
        autoHide: false,
        pinned: true,
      };
    } else if (p.zone === 'right' && p.open) {
      nextPanels[entry.id] = { ...p, open: false };
    }
  }

  const leftDock = stripPanelFromDock(state.leftDock, panelId);
  const topDock = stripPanelFromDock(state.topDock, panelId);
  const bottomDock = stripPanelFromDock(state.bottomDock, panelId);

  const primaryList = nextStack.length > 0 ? [nextStack[0]] : [];
  const secondaryList = nextStack.length > 1 ? nextStack.slice(1) : [];

  return {
    ...state,
    panels: nextPanels,
    leftDock,
    topDock,
    bottomDock,
    rightDock: {
      ...state.rightDock,
      primaryOrder: primaryList,
      secondaryOrder: secondaryList,
      activePrimary: primaryList[0] ?? null,
      activeSecondary: secondaryList[0] ?? null,
      splitActive: secondaryList.length > 0,
      splitDirection: 'vertical',
      stackedPanels: nextStack.length > 0 ? nextStack : undefined,
    },
  };
}

export function openPanelInState(state: WorkspaceEngineState, panelId: RightPanelTab): WorkspaceEngineState {
  const panel = state.panels[panelId];
  if (!panel) return state;
  if (panel.open) {
    if (panel.zone !== 'floating') {
      const dockKey = getDockKey(panel.zone);
      return {
        ...state,
        [dockKey]: {
          ...state[dockKey],
          activePrimary: panel.groupSlot === 'primary' ? panelId : state[dockKey].activePrimary,
          activeSecondary: panel.groupSlot === 'secondary' ? panelId : state[dockKey].activeSecondary,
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
  side: WPanelDockedZone,
  panelToPlace?: RightPanelTab
): WorkspaceEngineState {
  const dockKey = getDockKey(side);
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
  side: WPanelDockedZone,
  slot: WPanelGroupSlot,
  fromId: RightPanelTab,
  toId: RightPanelTab
): WorkspaceEngineState {
  if (fromId === toId) return state;
  if (state.panels[fromId]?.locked || state.panels[toId]?.locked) return state;
  const dockKey = getDockKey(side);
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

export function isHorizontalDock(dock: WToolbarDock): boolean {
  return dock === 'top' || dock === 'bottom';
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

/**
 * Normalizes visible/hidden docked toolbars in a dock so track indices are dense (0..N-1)
 * and `order` indices within each track are dense (0..M-1).
 */
export function compactToolbarDockTracks(
  toolbars: Record<WToolbarId, WToolbarState>,
  dock: WToolbarDockedZone
): Record<WToolbarId, WToolbarState> {
  const next = { ...toolbars };
  const inDock = W_TOOLBAR_ORDER.map((id) => next[id]).filter((tb) => tb.dock === dock);
  // Group visible toolbars first so visible rows/cols always stay numbered cleanly 0..N-1
  const visibleTrackNums = Array.from(
    new Set(
      inDock
        .filter((tb) => tb.visible)
        .map((tb) => Math.max(0, Math.floor(tb.track ?? 0)))
    )
  ).sort((a, b) => a - b);

  const trackRemap = new Map<number, number>();
  visibleTrackNums.forEach((oldIdx, newIdx) => trackRemap.set(oldIdx, newIdx));

  // Any hidden toolbar keeps its mapped track if it matches, else gets appended safely
  let extraTrack = visibleTrackNums.length;
  for (const tb of inDock) {
    const rawTrack = Math.max(0, Math.floor(tb.track ?? 0));
    if (!trackRemap.has(rawTrack)) {
      if (tb.visible) {
        trackRemap.set(rawTrack, extraTrack++);
      } else {
        trackRemap.set(rawTrack, Math.min(rawTrack, Math.max(0, visibleTrackNums.length - 1)));
      }
    }
  }

  const byNewTrack = new Map<number, WToolbarState[]>();
  for (const tb of inDock) {
    const mapped = trackRemap.get(Math.max(0, Math.floor(tb.track ?? 0))) ?? 0;
    const list = byNewTrack.get(mapped) ?? [];
    list.push({ ...tb, track: mapped });
    byNewTrack.set(mapped, list);
  }

  for (const [trackIdx, list] of byNewTrack.entries()) {
    const sorted = [...list].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
    sorted.forEach((tb, orderIdx) => {
      next[tb.id] = { ...tb, track: trackIdx, order: orderIdx };
    });
  }

  return next;
}

export function applyToolbarDropTarget(
  state: WorkspaceEngineState,
  sourceId: WToolbarId,
  target: Pick<ToolbarDropTarget, 'dock' | 'track' | 'insertIndex' | 'createNewTrack'>
): WorkspaceEngineState {
  const source = state.toolbars[sourceId];
  if (!source || source.locked) return state;

  const oldDock = source.dock;
  let nextToolbars: Record<WToolbarId, WToolbarState> = { ...state.toolbars };

  // Build ordered list of visible tracks in target dock WITHOUT the source toolbar
  const targetVisibleTracks = groupToolbarsIntoTracks(
    W_TOOLBAR_ORDER.map((id) => nextToolbars[id]).filter(
      (tb) => tb.id !== sourceId && tb.visible && tb.dock === target.dock
    )
  ).map((list) => list.map((tb) => tb.id));

  const updatedSource: WToolbarState = {
    ...source,
    visible: true,
    dock: target.dock,
    orientation: isHorizontalDock(target.dock) ? 'horizontal' : 'vertical',
  };

  if (target.createNewTrack) {
    const clampedTrack = clampNumber(target.track, 0, targetVisibleTracks.length);
    targetVisibleTracks.splice(clampedTrack, 0, [sourceId]);
  } else if (targetVisibleTracks.length === 0) {
    targetVisibleTracks.push([sourceId]);
  } else {
    const clampedTrack = clampNumber(target.track, 0, targetVisibleTracks.length - 1);
    const trackList = targetVisibleTracks[clampedTrack];
    const clampedIdx = clampNumber(target.insertIndex, 0, trackList.length);
    trackList.splice(clampedIdx, 0, sourceId);
  }

  // Write back exact track and order indices for all visible toolbars in target dock
  nextToolbars[sourceId] = updatedSource;
  targetVisibleTracks.forEach((ids, trackIdx) => {
    ids.forEach((id, orderIdx) => {
      nextToolbars[id] = {
        ...nextToolbars[id],
        dock: target.dock,
        track: trackIdx,
        order: orderIdx,
      };
    });
  });

  // Compact the old dock if moved across docks
  if (oldDock !== 'floating' && oldDock !== target.dock) {
    nextToolbars = compactToolbarDockTracks(nextToolbars, oldDock);
  }

  return {
    ...state,
    toolbars: nextToolbars,
  };
}

export function moveToolbarToDockTrack(
  state: WorkspaceEngineState,
  sourceId: WToolbarId,
  dock: WToolbarDockedZone,
  track: number,
  createNewTrack = false
): WorkspaceEngineState {
  const source = state.toolbars[sourceId];
  if (!source || source.locked) return state;

  const existingTracks = groupToolbarsIntoTracks(
    W_TOOLBAR_ORDER.map((id) => state.toolbars[id]).filter(
      (tb) => tb.id !== sourceId && tb.visible && tb.dock === dock
    )
  );
  const safeTrack = Math.max(0, Math.floor(track));
  const shouldCreate = createNewTrack || safeTrack >= existingTracks.length;
  const insertIndex = shouldCreate ? 0 : (existingTracks[safeTrack]?.length ?? 0);

  return applyToolbarDropTarget(state, sourceId, {
    dock,
    track: shouldCreate ? existingTracks.length : safeTrack,
    insertIndex,
    createNewTrack: shouldCreate,
  });
}

export function moveToolbarWithinTrack(
  state: WorkspaceEngineState,
  sourceId: WToolbarId,
  delta: -1 | 1
): WorkspaceEngineState {
  const source = state.toolbars[sourceId];
  if (!source || source.locked || source.dock === 'floating') return state;

  const dock = source.dock;
  const tracks = groupToolbarsIntoTracks(
    W_TOOLBAR_ORDER.map((id) => state.toolbars[id]).filter((tb) => tb.visible && tb.dock === dock)
  );
  const trackIdx = tracks.findIndex((list) => list.some((tb) => tb.id === sourceId));
  if (trackIdx === -1) return state;

  const list = tracks[trackIdx].map((tb) => tb.id);
  const currentIdx = list.indexOf(sourceId);
  const targetIdx = currentIdx + delta;
  if (targetIdx < 0 || targetIdx >= list.length) return state;

  const [moved] = list.splice(currentIdx, 1);
  list.splice(targetIdx, 0, moved);

  const nextToolbars = { ...state.toolbars };
  list.forEach((id, orderIdx) => {
    nextToolbars[id] = { ...nextToolbars[id], track: trackIdx, order: orderIdx };
  });

  return { ...state, toolbars: nextToolbars };
}

export function getToolbarTrackNeighbors(
  toolbars: Record<WToolbarId, WToolbarState>,
  id: WToolbarId
): { index: number; count: number; trackIndex: number; trackCount: number } {
  const tb = toolbars[id];
  if (!tb || tb.dock === 'floating') return { index: 0, count: 0, trackIndex: 0, trackCount: 0 };
  const tracks = groupToolbarsIntoTracks(
    W_TOOLBAR_ORDER.map((tid) => toolbars[tid]).filter((item) => item.visible && item.dock === tb.dock)
  );
  const trackIndex = tracks.findIndex((list) => list.some((item) => item.id === id));
  if (trackIndex === -1) return { index: 0, count: 0, trackIndex: 0, trackCount: tracks.length };
  const index = tracks[trackIndex].findIndex((item) => item.id === id);
  return { index, count: tracks[trackIndex].length, trackIndex, trackCount: tracks.length };
}

export type WWorkspacePresetId =
  | 'photography'
  | 'graphic-design'
  | 'retouching'
  | 'document-editing'
  | 'annotation'
  | 'minimal'
  | 'custom';

export interface WWorkspacePresetMeta {
  id: WWorkspacePresetId;
  label: string;
  description: string;
}

export const W_WORKSPACE_PRESETS: WWorkspacePresetMeta[] = [
  { id: 'photography', label: 'Photography', description: 'Adjustments, Presets, History & Layers focused' },
  { id: 'graphic-design', label: 'Graphic Design', description: 'Tools, Modify, Layers, Properties & Paths' },
  { id: 'retouching', label: 'Photo Retouching', description: 'Brushes, Layers, History, Clone Source & Navigator' },
  { id: 'document-editing', label: 'Document Editing', description: 'Standard, Tools, Properties & Info focused' },
  { id: 'annotation', label: 'Annotation', description: 'Markup Toolbar, Notes, Layers & Properties' },
  { id: 'minimal', label: 'Minimal', description: 'Maximum canvas space with slim Tools palette only' },
  { id: 'custom', label: 'Custom', description: 'Your saved toolbar & panel layout configuration' },
];

export const CUSTOM_WORKSPACE_PRESET_KEY = 'photomaster_custom_workspace_preset_v1';

export function saveCustomWorkspacePreset(state: WorkspaceEngineState): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(CUSTOM_WORKSPACE_PRESET_KEY, JSON.stringify(state));
  } catch {
    // ignore quota errors
  }
}

export function loadCustomWorkspacePreset(): WorkspaceEngineState | null {
  if (typeof window === 'undefined' || !window.localStorage) return null;
  try {
    const raw = window.localStorage.getItem(CUSTOM_WORKSPACE_PRESET_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as WorkspaceEngineState;
    if (!parsed || !parsed.toolbars || !parsed.panels) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function applyWorkspacePreset(
  presetId: WWorkspacePresetId,
  currentState?: WorkspaceEngineState
): WorkspaceEngineState {
  if (presetId === 'custom') {
    const custom = loadCustomWorkspacePreset();
    return custom ?? currentState ?? createDefaultWorkspaceState();
  }

  const base = createDefaultWorkspaceState();

  const setRight = (primary: RightPanelTab[], secondary: RightPanelTab[] = [], split = secondary.length > 0) => {
    for (const p of W_PANEL_CATALOG) {
      const inP = primary.includes(p.id);
      const inS = secondary.includes(p.id);
      base.panels[p.id] = {
        ...base.panels[p.id],
        open: inP || inS,
        zone: 'right',
        groupSlot: inS ? 'secondary' : 'primary',
        autoHide: false,
        pinned: true,
        minimized: false,
      };
    }
    base.leftDock = {
      ...base.leftDock,
      primaryOrder: [],
      secondaryOrder: [],
      activePrimary: null,
      activeSecondary: null,
      splitActive: false,
    };
    base.topDock = {
      ...base.topDock,
      primaryOrder: [],
      secondaryOrder: [],
      activePrimary: null,
      activeSecondary: null,
      splitActive: false,
    };
    base.bottomDock = {
      ...base.bottomDock,
      primaryOrder: [],
      secondaryOrder: [],
      activePrimary: null,
      activeSecondary: null,
      splitActive: false,
    };
    base.rightDock = {
      ...base.rightDock,
      primaryOrder: primary,
      secondaryOrder: secondary,
      activePrimary: primary[0] ?? null,
      activeSecondary: secondary[0] ?? null,
      splitActive: split,
    };
  };

  if (presetId === 'photography') {
    base.toolbars.standard.visible = true;
    base.toolbars.options.visible = true;
    base.toolbars.tools.visible = true;
    base.toolbars.modify.visible = false;
    base.toolbars.selection.visible = true;
    base.toolbars.layers.visible = false;
    base.toolbars['type-vector'].visible = false;
    base.toolbars.annotation.visible = false;
    base.toolbars.colors.visible = true;
    setRight(['adjustments', 'presets', 'layers', 'history'], ['navigator', 'info'], true);
  } else if (presetId === 'graphic-design') {
    base.toolbars.standard.visible = true;
    base.toolbars.options.visible = true;
    base.toolbars.tools.visible = true;
    base.toolbars.modify.visible = true;
    base.toolbars.selection.visible = false;
    base.toolbars.layers.visible = true;
    base.toolbars['type-vector'].visible = true;
    base.toolbars.annotation.visible = false;
    base.toolbars.colors.visible = true;
    setRight(['layers', 'color', 'paths', 'actions'], ['properties'], true);
  } else if (presetId === 'retouching') {
    base.toolbars.standard.visible = true;
    base.toolbars.options.visible = true;
    base.toolbars.tools.visible = true;
    base.toolbars.modify.visible = true;
    base.toolbars.selection.visible = true;
    base.toolbars.layers.visible = false;
    base.toolbars['type-vector'].visible = false;
    base.toolbars.annotation.visible = false;
    base.toolbars.colors.visible = true;
    setRight(['layers', 'brush-settings', 'clone-source', 'history'], ['navigator'], true);
  } else if (presetId === 'document-editing') {
    base.toolbars.standard.visible = true;
    base.toolbars.options.visible = true;
    base.toolbars.tools.visible = true;
    base.toolbars.modify.visible = true;
    base.toolbars.selection.visible = false;
    base.toolbars.layers.visible = false;
    base.toolbars['type-vector'].visible = false;
    base.toolbars.annotation.visible = false;
    base.toolbars.colors.visible = true;
    setRight(['properties', 'layers', 'info', 'actions'], [], false);
  } else if (presetId === 'annotation') {
    base.toolbars.standard.visible = true;
    base.toolbars.options.visible = true;
    base.toolbars.tools.visible = true;
    base.toolbars.modify.visible = false;
    base.toolbars.selection.visible = false;
    base.toolbars.layers.visible = false;
    base.toolbars['type-vector'].visible = false;
    base.toolbars.annotation.visible = true;
    base.toolbars.annotation.track = 1;
    base.toolbars.annotation.order = 0;
    base.toolbars.colors.visible = true;
    setRight(['notes', 'layers', 'properties'], [], false);
  } else if (presetId === 'minimal') {
    base.toolbars.standard.visible = false;
    base.toolbars.options.visible = false;
    base.toolbars.tools.visible = true;
    base.toolbars.modify.visible = false;
    base.toolbars.selection.visible = false;
    base.toolbars.layers.visible = false;
    base.toolbars['type-vector'].visible = false;
    base.toolbars.annotation.visible = false;
    base.toolbars.colors.visible = false;
    setRight([], [], false);
  }

  return base;
}

