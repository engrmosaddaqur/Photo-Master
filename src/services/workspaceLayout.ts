import { RightPanelTab } from '../types/editor';
import { ToolbarConfigMap, normalizeToolbarConfigs } from './toolbarConfig';

export type PanelDockZone = 'left-dock' | 'right-dock' | 'right-secondary' | 'floating';

export interface FloatingPanelState {
  id: RightPanelTab;
  x: number;
  y: number;
  width: number;
  height: number;
  minimized?: boolean;
}

export interface WorkspaceLayoutPreset {
  name: string;
  isBuiltin?: boolean;
  rightPanelTab: RightPanelTab;
  secondaryRightPanelTab: RightPanelTab | null;
  leftDockTab: RightPanelTab | null;
  rightDockTabs: RightPanelTab[];
  leftDockTabs: RightPanelTab[];
  rightDockWidth: number;
  leftDockWidth: number;
  rightSplitRatio: number;
  rightPanelCollapsed: boolean;
  showBottomFilmstrip: boolean;
  showLeftToolbar: boolean;
  twoColumnToolbar: boolean;
  floatingPanels: FloatingPanelState[];
  magneticSnapEnabled: boolean;
  toolbars?: ToolbarConfigMap;
}

export const ALL_STUDIO_PANELS: Array<{ id: RightPanelTab; label: string }> = [
  { id: 'layers', label: 'Layers' },
  { id: 'adjustments', label: 'Adjust' },
  { id: 'presets', label: 'Presets' },
  { id: 'properties', label: 'Props' },
  { id: 'brush-settings', label: 'Brushes' },
  { id: 'info', label: 'Info' },
  { id: 'notes', label: 'Notes' },
  { id: 'clone-source', label: 'Clone Source' },
  { id: 'channels', label: 'Channels' },
  { id: 'paths', label: 'Paths' },
  { id: 'actions', label: 'Actions' },
  { id: 'timeline', label: 'Timeline' },
  { id: 'history', label: 'History' },
  { id: 'color', label: 'Color' },
  { id: 'navigator', label: 'Nav' },
  { id: 'ai-assistant', label: 'AI' },
];

export const DEFAULT_RIGHT_DOCK_TABS: RightPanelTab[] = [
  'layers',
  'adjustments',
  'presets',
  'properties',
  'brush-settings',
  'info',
  'notes',
  'clone-source',
  'channels',
  'paths',
  'actions',
  'timeline',
  'history',
  'color',
  'navigator',
  'ai-assistant',
];

export const DEFAULT_LEFT_DOCK_TABS: RightPanelTab[] = [];

export const RIGHT_DOCK_SNAP_STOPS = [272, 320, 384, 448];
export const LEFT_DOCK_SNAP_STOPS = [256, 288, 340, 400];
export const SPLIT_RATIO_SNAP_STOPS = [0.33, 0.5, 0.67];

export const BUILTIN_WORKSPACE_LAYOUTS: WorkspaceLayoutPreset[] = [
  {
    name: 'Essentials',
    isBuiltin: true,
    rightPanelTab: 'layers',
    secondaryRightPanelTab: 'properties',
    leftDockTab: null,
    rightDockTabs: [...DEFAULT_RIGHT_DOCK_TABS],
    leftDockTabs: [],
    rightDockWidth: 320,
    leftDockWidth: 288,
    rightSplitRatio: 0.52,
    rightPanelCollapsed: false,
    showBottomFilmstrip: false,
    showLeftToolbar: true,
    twoColumnToolbar: false,
    floatingPanels: [],
    magneticSnapEnabled: true,
  },
  {
    name: 'Photography',
    isBuiltin: true,
    rightPanelTab: 'adjustments',
    secondaryRightPanelTab: 'presets',
    leftDockTab: null,
    rightDockTabs: ['presets', 'adjustments', 'layers', 'properties', 'history', 'color', 'navigator', 'channels', 'paths', 'actions', 'timeline', 'ai-assistant'],
    leftDockTabs: [],
    rightDockWidth: 320,
    leftDockWidth: 288,
    rightSplitRatio: 0.5,
    rightPanelCollapsed: false,
    showBottomFilmstrip: true,
    showLeftToolbar: true,
    twoColumnToolbar: false,
    floatingPanels: [],
    magneticSnapEnabled: true,
  },
  {
    name: 'Compositing',
    isBuiltin: true,
    rightPanelTab: 'layers',
    secondaryRightPanelTab: 'channels',
    leftDockTab: 'history',
    rightDockTabs: [...DEFAULT_RIGHT_DOCK_TABS],
    leftDockTabs: ['history', 'color', 'navigator'],
    rightDockWidth: 340,
    leftDockWidth: 272,
    rightSplitRatio: 0.55,
    rightPanelCollapsed: false,
    showBottomFilmstrip: false,
    showLeftToolbar: true,
    twoColumnToolbar: false,
    floatingPanels: [],
    magneticSnapEnabled: true,
  },
  {
    name: 'Retouch',
    isBuiltin: true,
    rightPanelTab: 'layers',
    secondaryRightPanelTab: 'history',
    leftDockTab: null,
    rightDockTabs: ['layers', 'history', 'actions', 'adjustments', 'properties', 'presets', 'channels', 'paths', 'timeline', 'color', 'navigator', 'ai-assistant'],
    leftDockTabs: [],
    rightDockWidth: 320,
    leftDockWidth: 288,
    rightSplitRatio: 0.5,
    rightPanelCollapsed: false,
    showBottomFilmstrip: false,
    showLeftToolbar: true,
    twoColumnToolbar: false,
    floatingPanels: [],
    magneticSnapEnabled: true,
  },
  {
    name: 'Color & Prepress',
    isBuiltin: true,
    rightPanelTab: 'channels',
    secondaryRightPanelTab: 'properties',
    leftDockTab: 'color',
    rightDockTabs: ['channels', 'properties', 'adjustments', 'layers', 'presets', 'paths', 'actions', 'timeline', 'history', 'color', 'navigator', 'ai-assistant'],
    leftDockTabs: ['color', 'navigator', 'presets'],
    rightDockWidth: 340,
    leftDockWidth: 272,
    rightSplitRatio: 0.5,
    rightPanelCollapsed: false,
    showBottomFilmstrip: true,
    showLeftToolbar: true,
    twoColumnToolbar: false,
    floatingPanels: [],
    magneticSnapEnabled: true,
  },
  {
    name: 'Graphic Design',
    isBuiltin: true,
    rightPanelTab: 'layers',
    secondaryRightPanelTab: 'color',
    leftDockTab: null,
    rightDockTabs: ['layers', 'properties', 'color', 'paths', 'adjustments', 'presets', 'history', 'channels', 'actions', 'timeline', 'info', 'notes', 'brush-settings', 'clone-source', 'navigator', 'ai-assistant'],
    leftDockTabs: [],
    rightDockWidth: 320,
    leftDockWidth: 288,
    rightSplitRatio: 0.56,
    rightPanelCollapsed: false,
    showBottomFilmstrip: false,
    showLeftToolbar: true,
    twoColumnToolbar: true,
    floatingPanels: [],
    magneticSnapEnabled: true,
  },
  {
    name: 'Photo Retouching',
    isBuiltin: true,
    rightPanelTab: 'layers',
    secondaryRightPanelTab: 'brush-settings',
    leftDockTab: null,
    rightDockTabs: ['layers', 'brush-settings', 'history', 'adjustments', 'properties', 'clone-source', 'actions', 'presets', 'color', 'navigator', 'channels', 'paths', 'info', 'notes', 'timeline', 'ai-assistant'],
    leftDockTabs: [],
    rightDockWidth: 320,
    leftDockWidth: 288,
    rightSplitRatio: 0.54,
    rightPanelCollapsed: false,
    showBottomFilmstrip: false,
    showLeftToolbar: true,
    twoColumnToolbar: false,
    floatingPanels: [],
    magneticSnapEnabled: true,
  },
  {
    name: 'Document Editing',
    isBuiltin: true,
    rightPanelTab: 'properties',
    secondaryRightPanelTab: 'layers',
    leftDockTab: null,
    rightDockTabs: ['properties', 'layers', 'info', 'notes', 'adjustments', 'color', 'history', 'navigator', 'presets', 'channels', 'paths', 'actions', 'brush-settings', 'clone-source', 'timeline', 'ai-assistant'],
    leftDockTabs: [],
    rightDockWidth: 320,
    leftDockWidth: 288,
    rightSplitRatio: 0.5,
    rightPanelCollapsed: false,
    showBottomFilmstrip: false,
    showLeftToolbar: true,
    twoColumnToolbar: false,
    floatingPanels: [],
    magneticSnapEnabled: true,
  },
  {
    name: 'Annotation',
    isBuiltin: true,
    rightPanelTab: 'notes',
    secondaryRightPanelTab: 'layers',
    leftDockTab: null,
    rightDockTabs: ['notes', 'layers', 'info', 'properties', 'history', 'color', 'paths', 'navigator', 'adjustments', 'presets', 'channels', 'actions', 'brush-settings', 'clone-source', 'timeline', 'ai-assistant'],
    leftDockTabs: [],
    rightDockWidth: 320,
    leftDockWidth: 288,
    rightSplitRatio: 0.5,
    rightPanelCollapsed: false,
    showBottomFilmstrip: false,
    showLeftToolbar: true,
    twoColumnToolbar: false,
    floatingPanels: [],
    magneticSnapEnabled: true,
  },
  {
    name: 'Minimal',
    isBuiltin: true,
    rightPanelTab: 'layers',
    secondaryRightPanelTab: null,
    leftDockTab: null,
    rightDockTabs: [...DEFAULT_RIGHT_DOCK_TABS],
    leftDockTabs: [],
    rightDockWidth: 288,
    leftDockWidth: 260,
    rightSplitRatio: 0.5,
    rightPanelCollapsed: true,
    showBottomFilmstrip: false,
    showLeftToolbar: true,
    twoColumnToolbar: false,
    floatingPanels: [],
    magneticSnapEnabled: true,
  },
];

export function getPanelLabel(panelId: RightPanelTab): string {
  return ALL_STUDIO_PANELS.find((p) => p.id === panelId)?.label ?? panelId;
}

/**
 * Normalizes a partial/legacy saved workspace layout (including v1 entries) into a full preset object.
 */
export function normalizeWorkspaceLayout(
  raw: Partial<WorkspaceLayoutPreset> & { name: string }
): WorkspaceLayoutPreset {
  const validTabSet = new Set(ALL_STUDIO_PANELS.map((p) => p.id));
  const cleanTab = (t: unknown, fallback: RightPanelTab): RightPanelTab =>
    typeof t === 'string' && validTabSet.has(t as RightPanelTab) ? (t as RightPanelTab) : fallback;

  const rightDockTabs = Array.isArray(raw.rightDockTabs)
    ? Array.from(
        new Set(
          raw.rightDockTabs.filter((t): t is RightPanelTab => validTabSet.has(t))
        )
      )
    : [...DEFAULT_RIGHT_DOCK_TABS];
  // Ensure every tab exists in rightDockTabs if leftDockTabs doesn't own it
  const leftDockTabs = Array.isArray(raw.leftDockTabs)
    ? Array.from(
        new Set(raw.leftDockTabs.filter((t): t is RightPanelTab => validTabSet.has(t)))
      )
    : [];
  const floatingPanels: FloatingPanelState[] = Array.isArray(raw.floatingPanels)
    ? raw.floatingPanels
        .filter((fp) => fp && validTabSet.has(fp.id))
        .map((fp) => ({
          id: fp.id,
          x: Math.max(8, Math.round(fp.x ?? 80)),
          y: Math.max(48, Math.round(fp.y ?? 96)),
          width: Math.max(240, Math.min(520, Math.round(fp.width ?? 300))),
          height: Math.max(220, Math.min(760, Math.round(fp.height ?? 380))),
          minimized: Boolean(fp.minimized),
        }))
    : [];

  return {
    name: raw.name.trim() || 'Custom Workspace',
    isBuiltin: Boolean(raw.isBuiltin),
    rightPanelTab: cleanTab(raw.rightPanelTab, 'layers'),
    secondaryRightPanelTab:
      raw.secondaryRightPanelTab && validTabSet.has(raw.secondaryRightPanelTab)
        ? raw.secondaryRightPanelTab
        : null,
    leftDockTab:
      raw.leftDockTab && validTabSet.has(raw.leftDockTab)
        ? raw.leftDockTab
        : leftDockTabs[0] ?? null,
    rightDockTabs: rightDockTabs.length > 0 ? rightDockTabs : [...DEFAULT_RIGHT_DOCK_TABS],
    leftDockTabs,
    rightDockWidth: Math.max(256, Math.min(520, Math.round(raw.rightDockWidth ?? 320))),
    leftDockWidth: Math.max(240, Math.min(460, Math.round(raw.leftDockWidth ?? 288))),
    rightSplitRatio: Math.max(0.24, Math.min(0.76, Number(raw.rightSplitRatio ?? 0.5))),
    rightPanelCollapsed: Boolean(raw.rightPanelCollapsed),
    showBottomFilmstrip: raw.showBottomFilmstrip ?? true,
    showLeftToolbar: raw.showLeftToolbar ?? true,
    twoColumnToolbar: Boolean(raw.twoColumnToolbar),
    floatingPanels,
    magneticSnapEnabled: raw.magneticSnapEnabled ?? true,
    ...(raw.toolbars
      ? {
          toolbars: normalizeToolbarConfigs(raw.toolbars, {
            showLeftToolbar: raw.showLeftToolbar,
            showBottomFilmstrip: raw.showBottomFilmstrip,
          }),
        }
      : {}),
  };
}

/**
 * Reorders panel tabs in a dock list cleanly when dragging one tab onto another.
 */
export function reorderPanelTabList(
  list: RightPanelTab[],
  sourceTab: RightPanelTab,
  targetTab: RightPanelTab
): RightPanelTab[] {
  if (sourceTab === targetTab) return list;
  const from = list.indexOf(sourceTab);
  const to = list.indexOf(targetTab);
  if (from === -1 || to === -1) return list;
  const next = [...list];
  const [moved] = next.splice(from, 1);
  next.splice(to, 0, moved);
  return next;
}

/**
 * Snaps a dock width or split ratio against magnetic stops with configurable threshold.
 */
export function snapDockDimension(
  rawValue: number,
  min: number,
  max: number,
  snapStops: number[],
  threshold = 12,
  magneticEnabled = true
): { value: number; snappedStop: number | null } {
  const clamped = Math.max(min, Math.min(max, rawValue));
  if (!magneticEnabled) {
    return { value: clamped, snappedStop: null };
  }
  let bestStop: number | null = null;
  let bestDist = Infinity;
  for (const stop of snapStops) {
    const dist = Math.abs(clamped - stop);
    if (dist <= threshold && dist < bestDist) {
      bestDist = dist;
      bestStop = stop;
    }
  }
  if (bestStop !== null) {
    return { value: Math.max(min, Math.min(max, bestStop)), snappedStop: bestStop };
  }
  return { value: clamped, snappedStop: null };
}

export interface SnapResult {
  x: number;
  y: number;
  snappedXGuide: number | null;
  snappedYGuide: number | null;
}

/**
 * Magnetically snaps a floating panel's position against viewport margins, dock edges,
 * adjacent floating panel edges (panel-to-panel docking), and an optional alignment grid.
 */
export function snapFloatingPanelPosition(
  panel: { id?: RightPanelTab; x: number; y: number; width: number; height: number },
  viewport: {
    width: number;
    height: number;
    leftInset?: number;
    rightInset?: number;
    topInset?: number;
    bottomInset?: number;
  },
  otherPanels: FloatingPanelState[] = [],
  magneticEnabled = true,
  thresholdPx = 14
): SnapResult {
  const minX = viewport.leftInset ?? 8;
  const maxX = Math.max(minX, viewport.width - (viewport.rightInset ?? 8) - panel.width);
  const minY = viewport.topInset ?? 44;
  const maxY = Math.max(minY, viewport.height - (viewport.bottomInset ?? 28) - panel.height);

  let nx = Math.max(minX, Math.min(maxX, Math.round(panel.x)));
  let ny = Math.max(minY, Math.min(maxY, Math.round(panel.y)));
  let snappedXGuide: number | null = null;
  let snappedYGuide: number | null = null;

  if (!magneticEnabled) {
    return { x: nx, y: ny, snappedXGuide, snappedYGuide };
  }

  // Viewport edge & inset anchors
  const xCandidates: Array<{ targetX: number; guideX: number }> = [
    { targetX: minX, guideX: minX },
    { targetX: maxX, guideX: viewport.width - (viewport.rightInset ?? 8) },
    { targetX: Math.round((viewport.width - panel.width) / 2), guideX: Math.round(viewport.width / 2) },
  ];
  const yCandidates: Array<{ targetY: number; guideY: number }> = [
    { targetY: minY, guideY: minY },
    { targetY: maxY, guideY: viewport.height - (viewport.bottomInset ?? 28) },
  ];

  // Neighbor floating panels edge-to-edge & aligned top/left magnetic snaps
  for (const peer of otherPanels) {
    if (peer.id === panel.id) continue;
    const peerH = peer.minimized ? 36 : peer.height;
    xCandidates.push(
      { targetX: peer.x, guideX: peer.x }, // left-align
      { targetX: peer.x + peer.width + 4, guideX: peer.x + peer.width }, // dock right of peer
      { targetX: peer.x - panel.width - 4, guideX: peer.x } // dock left of peer
    );
    yCandidates.push(
      { targetY: peer.y, guideY: peer.y }, // top-align
      { targetY: peer.y + peerH + 4, guideY: peer.y + peerH }, // stack below peer
      { targetY: peer.y - panel.height - 4, guideY: peer.y } // stack above peer
    );
  }

  let bestDx = thresholdPx + 1;
  for (const cand of xCandidates) {
    const dist = Math.abs(nx - cand.targetX);
    if (dist < bestDx) {
      bestDx = dist;
      nx = Math.max(minX, Math.min(maxX, cand.targetX));
      snappedXGuide = cand.guideX;
    }
  }

  let bestDy = thresholdPx + 1;
  for (const cand of yCandidates) {
    const dist = Math.abs(ny - cand.targetY);
    if (dist < bestDy) {
      bestDy = dist;
      ny = Math.max(minY, Math.min(maxY, cand.targetY));
      snappedYGuide = cand.guideY;
    }
  }

  return { x: nx, y: ny, snappedXGuide, snappedYGuide };
}

/**
 * Determines if pointer coordinates hover inside a sidebar dock drop target zone.
 */
export function computeDockDropZone(
  pointerX: number,
  pointerY: number,
  bounds: {
    viewportWidth: number;
    viewportHeight: number;
    leftDockEdgeX: number;
    rightDockStartX: number;
    topBarBottomY: number;
    footerTopY: number;
  }
): Exclude<PanelDockZone, 'floating'> | null {
  if (pointerY < bounds.topBarBottomY || pointerY > bounds.footerTopY) {
    return null;
  }
  if (pointerX <= Math.max(120, bounds.leftDockEdgeX + 72)) {
    return 'left-dock';
  }
  if (pointerX >= Math.min(bounds.viewportWidth - 120, bounds.rightDockStartX - 56)) {
    const midY = (bounds.topBarBottomY + bounds.footerTopY) / 2;
    return pointerY >= midY ? 'right-secondary' : 'right-dock';
  }
  return null;
}

export function serializeWorkspacePresetPackage(preset: WorkspaceLayoutPreset): string {
  return JSON.stringify(
    {
      format: 'photomaster-workspace',
      version: 1,
      preset,
    },
    null,
    2
  );
}

export function parseWorkspacePresetPackage(raw: string): WorkspaceLayoutPreset {
  if (raw.length > 65536) {
    throw new Error('Workspace preset file exceeds size limit.');
  }
  const parsed = JSON.parse(raw) as { format?: string; version?: number; preset?: Partial<WorkspaceLayoutPreset> & { name?: string } };
  if (!parsed || parsed.format !== 'photomaster-workspace' || parsed.version !== 1 || !parsed.preset?.name) {
    throw new Error('Invalid .pmworkspace studio layout file.');
  }
  return normalizeWorkspaceLayout({ ...parsed.preset, name: parsed.preset.name, isBuiltin: false });
}
