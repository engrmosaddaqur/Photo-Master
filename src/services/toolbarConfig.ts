export type ToolbarId =
  | 'tools'
  | 'modify'
  | 'annotation'
  | 'quick-actions'
  | 'colors-mode'
  | 'options'
  | 'standard'
  | 'ribbon'
  | 'filmstrip';

export type ToolbarDock = 'left' | 'right' | 'top' | 'bottom' | 'floating';

export type ToolbarOrientation = 'vertical' | 'horizontal';

export type ToolbarIconSize = 'sm' | 'md' | 'lg';

export interface ToolbarConfig {
  id: ToolbarId;
  visible: boolean;
  dock: ToolbarDock;
  orientation: ToolbarOrientation;
  locked: boolean;
  iconSize: ToolbarIconSize;
  floatingX: number;
  floatingY: number;
}

export type ToolbarConfigMap = Record<ToolbarId, ToolbarConfig>;

export interface ToolbarMetadata {
  id: ToolbarId;
  label: string;
  shortLabel: string;
  shortcut: string;
  defaultDock: ToolbarDock;
  defaultOrientation: ToolbarOrientation;
  defaultIconSize: ToolbarIconSize;
  defaultVisible: boolean;
  supportsTop: boolean;
  supportsBottom: boolean;
  defaultFloatingX: number;
  defaultFloatingY: number;
}

export const TOOLBAR_ORDER: ToolbarId[] = [
  'tools',
  'modify',
  'annotation',
  'quick-actions',
  'colors-mode',
  'options',
  'standard',
  'ribbon',
  'filmstrip',
];

export const TOOLBAR_META: Record<ToolbarId, ToolbarMetadata> = {
  tools: {
    id: 'tools',
    label: 'Tools Bar',
    shortLabel: 'Tools',
    shortcut: 'Alt+Shift+1',
    defaultDock: 'left',
    defaultOrientation: 'vertical',
    defaultIconSize: 'sm',
    defaultVisible: true,
    supportsTop: false,
    supportsBottom: false,
    defaultFloatingX: 72,
    defaultFloatingY: 88,
  },
  modify: {
    id: 'modify',
    label: 'Modify Toolbar',
    shortLabel: 'Modify',
    shortcut: 'Alt+Shift+6',
    defaultDock: 'left',
    defaultOrientation: 'vertical',
    defaultIconSize: 'sm',
    defaultVisible: true,
    supportsTop: false,
    supportsBottom: false,
    defaultFloatingX: 140,
    defaultFloatingY: 120,
  },
  annotation: {
    id: 'annotation',
    label: 'Annotation Toolbar',
    shortLabel: 'Markup',
    shortcut: 'Alt+Shift+7',
    defaultDock: 'left',
    defaultOrientation: 'vertical',
    defaultIconSize: 'sm',
    defaultVisible: true,
    supportsTop: false,
    supportsBottom: false,
    defaultFloatingX: 196,
    defaultFloatingY: 120,
  },
  'quick-actions': {
    id: 'quick-actions',
    label: 'Quick Actions Bar',
    shortLabel: 'Actions',
    shortcut: 'Alt+Shift+2',
    defaultDock: 'left',
    defaultOrientation: 'vertical',
    defaultIconSize: 'sm',
    defaultVisible: true,
    supportsTop: false,
    supportsBottom: false,
    defaultFloatingX: 138,
    defaultFloatingY: 88,
  },
  'colors-mode': {
    id: 'colors-mode',
    label: 'Colors & Mode Bar',
    shortLabel: 'Colors',
    shortcut: 'Alt+Shift+3',
    defaultDock: 'left',
    defaultOrientation: 'vertical',
    defaultIconSize: 'sm',
    defaultVisible: true,
    supportsTop: false,
    supportsBottom: false,
    defaultFloatingX: 204,
    defaultFloatingY: 88,
  },
  options: {
    id: 'options',
    label: 'Tool Options Bar',
    shortLabel: 'Options',
    shortcut: 'Alt+Shift+4',
    defaultDock: 'top',
    defaultOrientation: 'horizontal',
    defaultIconSize: 'md',
    defaultVisible: true,
    supportsTop: true,
    supportsBottom: false,
    defaultFloatingX: 96,
    defaultFloatingY: 64,
  },
  standard: {
    id: 'standard',
    label: 'Standard Toolbar',
    shortLabel: 'Standard',
    shortcut: 'Alt+Shift+8',
    defaultDock: 'top',
    defaultOrientation: 'horizontal',
    defaultIconSize: 'md',
    defaultVisible: true,
    supportsTop: true,
    supportsBottom: false,
    defaultFloatingX: 96,
    defaultFloatingY: 112,
  },
  ribbon: {
    id: 'ribbon',
    label: 'Ribbon Toolbar',
    shortLabel: 'Ribbon',
    shortcut: 'Alt+Shift+9',
    defaultDock: 'top',
    defaultOrientation: 'horizontal',
    defaultIconSize: 'md',
    defaultVisible: true,
    supportsTop: true,
    supportsBottom: false,
    defaultFloatingX: 96,
    defaultFloatingY: 64,
  },
  filmstrip: {
    id: 'filmstrip',
    label: 'Preset Filmstrip',
    shortLabel: 'Presets',
    shortcut: 'Alt+Shift+5',
    defaultDock: 'bottom',
    defaultOrientation: 'horizontal',
    defaultIconSize: 'md',
    defaultVisible: false,
    supportsTop: false,
    supportsBottom: true,
    defaultFloatingX: 96,
    defaultFloatingY: 480,
  },
};

export function createDefaultToolbarConfig(id: ToolbarId): ToolbarConfig {
  const m = TOOLBAR_META[id];
  return {
    id,
    visible: m.defaultVisible,
    dock: m.defaultDock,
    orientation: m.defaultOrientation,
    locked: false,
    iconSize: m.defaultIconSize,
    floatingX: m.defaultFloatingX,
    floatingY: m.defaultFloatingY,
  };
}

export function createDefaultToolbarConfigs(): ToolbarConfigMap {
  return {
    tools: createDefaultToolbarConfig('tools'),
    modify: createDefaultToolbarConfig('modify'),
    annotation: createDefaultToolbarConfig('annotation'),
    'quick-actions': createDefaultToolbarConfig('quick-actions'),
    'colors-mode': createDefaultToolbarConfig('colors-mode'),
    options: createDefaultToolbarConfig('options'),
    standard: createDefaultToolbarConfig('standard'),
    ribbon: createDefaultToolbarConfig('ribbon'),
    filmstrip: createDefaultToolbarConfig('filmstrip'),
  };
}

const VALID_DOCKS = new Set<ToolbarDock>(['left', 'right', 'top', 'bottom', 'floating']);
const VALID_ORIENTATIONS = new Set<ToolbarOrientation>(['vertical', 'horizontal']);
const VALID_ICON_SIZES = new Set<ToolbarIconSize>(['sm', 'md', 'lg']);

export function normalizeToolbarConfigs(
  raw?: Partial<Record<ToolbarId, Partial<ToolbarConfig>>> | null,
  legacy?: { showLeftToolbar?: boolean; showBottomFilmstrip?: boolean }
): ToolbarConfigMap {
  const defaults = createDefaultToolbarConfigs();
  const out = {} as ToolbarConfigMap;

  for (const id of TOOLBAR_ORDER) {
    const meta = TOOLBAR_META[id];
    const entry = raw?.[id];
    const def = defaults[id];
    let dock: ToolbarDock =
      entry?.dock && VALID_DOCKS.has(entry.dock) ? entry.dock : def.dock;
    if (dock === 'top' && !meta.supportsTop) dock = meta.defaultDock === 'top' ? 'left' : def.dock;
    if (dock === 'bottom' && !meta.supportsBottom) dock = 'left';

    const orientation: ToolbarOrientation =
      entry?.orientation && VALID_ORIENTATIONS.has(entry.orientation)
        ? entry.orientation
        : def.orientation;

    const iconSize: ToolbarIconSize =
      entry?.iconSize && VALID_ICON_SIZES.has(entry.iconSize)
        ? entry.iconSize
        : def.iconSize;

    let visible = typeof entry?.visible === 'boolean' ? entry.visible : def.visible;
    if (raw == null && id === 'tools' && typeof legacy?.showLeftToolbar === 'boolean') {
      visible = legacy.showLeftToolbar;
    }
    if (raw == null && id === 'filmstrip' && typeof legacy?.showBottomFilmstrip === 'boolean') {
      visible = legacy.showBottomFilmstrip;
    }

    out[id] = {
      id,
      visible,
      dock,
      orientation,
      locked: Boolean(entry?.locked),
      iconSize,
      floatingX: Number.isFinite(entry?.floatingX) ? Math.max(4, Math.round(entry!.floatingX!)) : def.floatingX,
      floatingY: Number.isFinite(entry?.floatingY) ? Math.max(36, Math.round(entry!.floatingY!)) : def.floatingY,
    };
  }

  return out;
}

export function getToolbarIconMetrics(size: ToolbarIconSize) {
  if (size === 'lg') {
    return {
      label: 'Large',
      shortLabel: 'L',
      toolBtnClass: 'w-9 h-9 [&>svg]:w-5 [&>svg]:h-5',
      toolBtn2ColClass: 'w-9 h-9 [&>svg]:w-[18px] [&>svg]:h-[18px]',
      actionBtnClass: 'w-9 h-8 [&>svg]:w-[18px] [&>svg]:h-[18px]',
      railWidth1Col: 48,
      railWidth2Col: 88,
      iconClass: 'w-5 h-5',
      smallIconClass: 'w-4 h-4',
      swatchOuter: 'w-10 h-10',
      swatchSquare: 'w-6 h-6',
      thumbClass: 'w-10 h-7',
      optionIconClass: 'w-4 h-4',
      optionBtnClass: 'px-2.5 py-1.5 text-xs',
      textClass: 'text-xs',
    };
  }
  if (size === 'md') {
    return {
      label: 'Medium',
      shortLabel: 'M',
      toolBtnClass: 'w-8 h-7 [&>svg]:w-4 [&>svg]:h-4',
      toolBtn2ColClass: 'w-8 h-7 [&>svg]:w-4 [&>svg]:h-4',
      actionBtnClass: 'w-8 h-7 [&>svg]:w-4 [&>svg]:h-4',
      railWidth1Col: 44,
      railWidth2Col: 76,
      iconClass: 'w-4 h-4',
      smallIconClass: 'w-3.5 h-3.5',
      swatchOuter: 'w-9 h-9',
      swatchSquare: 'w-5.5 h-5.5',
      thumbClass: 'w-8 h-6',
      optionIconClass: 'w-3.5 h-3.5',
      optionBtnClass: 'px-2 py-1 text-[11px]',
      textClass: 'text-[11px]',
    };
  }
  return {
    label: 'Small',
    shortLabel: 'S',
    toolBtnClass: 'w-8 h-[22px] [&>svg]:w-3.5 [&>svg]:h-3.5',
    toolBtn2ColClass: 'w-7 h-[22px] [&>svg]:w-3.5 [&>svg]:h-3.5',
    actionBtnClass: 'w-8 h-6 [&>svg]:w-3.5 [&>svg]:h-3.5',
    railWidth1Col: 40,
    railWidth2Col: 70,
    iconClass: 'w-3.5 h-3.5',
    smallIconClass: 'w-3 h-3',
    swatchOuter: 'w-8 h-8',
    swatchSquare: 'w-5 h-5',
    thumbClass: 'w-6 h-4',
    optionIconClass: 'w-3 h-3',
    optionBtnClass: 'px-1.5 py-0.5 text-[10px]',
    textClass: 'text-[10px]',
  };
}

export function clampFloatingToolbarPosition(
  x: number,
  y: number,
  viewportW: number,
  viewportH: number,
  approxW = 56,
  approxH = 120
): { x: number; y: number } {
  const minX = 4;
  const maxX = Math.max(minX, viewportW - Math.min(approxW, Math.max(48, viewportW - 8)));
  const minY = 36;
  const maxY = Math.max(minY, viewportH - Math.min(approxH, Math.max(48, viewportH - 64)));
  return {
    x: Math.round(Math.max(minX, Math.min(maxX, x))),
    y: Math.round(Math.max(minY, Math.min(maxY, y))),
  };
}

export function detectToolbarDockDrop(
  clientX: number,
  clientY: number,
  viewportW: number,
  viewportH: number,
  id: ToolbarId
): ToolbarDock | null {
  const meta = TOOLBAR_META[id];
  if (meta.supportsTop && clientY < 68) return 'top';
  if (meta.supportsBottom && clientY > viewportH - 64) return 'bottom';
  if (clientX < 76) return 'left';
  if (clientX > viewportW - 92) return 'right';
  return null;
}

export const TOOLBAR_STORAGE_KEY = 'photomaster_toolbars_v3';

export function loadPersistedToolbarConfigs(
  legacy?: { showLeftToolbar?: boolean; showBottomFilmstrip?: boolean }
): ToolbarConfigMap {
  if (typeof window === 'undefined' || !window.localStorage) {
    return normalizeToolbarConfigs(null, legacy);
  }
  try {
    const raw = window.localStorage.getItem(TOOLBAR_STORAGE_KEY);
    if (!raw) return normalizeToolbarConfigs(null, legacy);
    const parsed = JSON.parse(raw) as Partial<Record<ToolbarId, Partial<ToolbarConfig>>>;
    return normalizeToolbarConfigs(parsed, legacy);
  } catch {
    return normalizeToolbarConfigs(null, legacy);
  }
}

export function savePersistedToolbarConfigs(configs: ToolbarConfigMap): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(TOOLBAR_STORAGE_KEY, JSON.stringify(configs));
  } catch {
    // Ignore storage quota errors
  }
}
