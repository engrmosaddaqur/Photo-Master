import React from 'react';
import {
  Bandage,
  Blend,
  Brush,
  Circle,
  CornerUpRight,
  Crop,
  Crosshair,
  Droplet,
  Eraser,
  EyeOff,
  Fingerprint,
  Flame,
  Frame,
  Grid,
  Hand,
  Hash,
  History,
  Lasso,
  LayoutGrid,
  Magnet,
  MessageSquare,
  Minus,
  MousePointer2,
  Move,
  PaintBucket,
  Paintbrush,
  Pencil,
  PenTool,
  Pipette,
  PlusCircle,
  MinusCircle,
  RotateCw,
  Ruler,
  Scissors,
  Shapes,
  Sparkles,
  Spline,
  Square,
  Stamp,
  Sun,
  Target,
  Triangle,
  Type,
  Wand2,
  Waves,
  Wind,
  ZoomIn,
  Columns2,
  Rows2,
  Replace,
  SlidersHorizontal,
  Scan,
  PenLine,
} from 'lucide-react';
import { ToolId } from '../types/editor';

export type DodgeBurnSubMode = 'dodge' | 'burn' | 'sponge';

export interface PhotoshopToolItem {
  id: string;
  toolId: ToolId;
  label: string;
  shortcut?: string;
  icon: React.FC<{ className?: string }>;
  dodgeBurnMode?: DodgeBurnSubMode;
  description: string;
}

export interface PhotoshopToolSlot {
  slotId: string;
  label: string;
  defaultItemId: string;
  separatorBefore?: boolean;
  items: PhotoshopToolItem[];
}

/**
 * Complete Adobe Photoshop-order universal Tools Palette catalog.
 * Covers all 63 ToolId entries plus Dodge / Burn / Sponge sub-modes with zero omissions.
 */
export const PHOTOSHOP_TOOL_SLOTS: PhotoshopToolSlot[] = [
  {
    slotId: 'move',
    label: 'Move & Artboard',
    defaultItemId: 'move',
    items: [
      { id: 'move', toolId: 'move', label: 'Move Tool', shortcut: 'V', icon: Move, description: 'Move layers, selections & guides' },
      { id: 'artboard', toolId: 'artboard', label: 'Artboard Tool', shortcut: 'V', icon: LayoutGrid, description: 'Create & manage multi-artboard canvases' },
    ],
  },
  {
    slotId: 'marquee',
    label: 'Marquee Selection',
    defaultItemId: 'marquee',
    items: [
      { id: 'marquee', toolId: 'marquee', label: 'Rectangular Marquee Tool', shortcut: 'M', icon: Square, description: 'Draw rectangular selections' },
      { id: 'elliptical-marquee', toolId: 'elliptical-marquee', label: 'Elliptical Marquee Tool', shortcut: 'Shift+M', icon: Circle, description: 'Draw elliptical & circular selections' },
      { id: 'single-row-marquee', toolId: 'single-row-marquee', label: 'Single Row Marquee Tool', icon: Rows2, description: 'Select a 1px horizontal row' },
      { id: 'single-column-marquee', toolId: 'single-column-marquee', label: 'Single Column Marquee Tool', icon: Columns2, description: 'Select a 1px vertical column' },
    ],
  },
  {
    slotId: 'lasso',
    label: 'Lasso Selection',
    defaultItemId: 'lasso',
    items: [
      { id: 'lasso', toolId: 'lasso', label: 'Lasso Tool', shortcut: 'L', icon: Lasso, description: 'Draw freehand selections' },
      { id: 'polygonal-lasso', toolId: 'polygonal-lasso', label: 'Polygonal Lasso Tool', shortcut: 'Shift+L', icon: PenLine, description: 'Draw straight-edged polygon selections' },
      { id: 'magnetic-lasso', toolId: 'magnetic-lasso', label: 'Magnetic Lasso Tool', shortcut: 'Shift+L', icon: Magnet, description: 'Snap selection edges to contrast' },
    ],
  },
  {
    slotId: 'smart-select',
    label: 'Smart Selection',
    defaultItemId: 'object-select',
    items: [
      { id: 'object-select', toolId: 'object-select', label: 'Object Selection Tool', shortcut: 'W', icon: Crosshair, description: 'Auto-select an object inside a box' },
      { id: 'quick-selection', toolId: 'quick-selection', label: 'Quick Selection Tool', shortcut: 'W', icon: Scan, description: 'Paint to expand selection to edges' },
      { id: 'magic-wand', toolId: 'magic-wand', label: 'Magic Wand Tool', shortcut: 'Shift+W', icon: Wand2, description: 'Select pixels by similar color tolerance' },
    ],
  },
  {
    slotId: 'crop-slice',
    label: 'Crop, Slice & Frame',
    defaultItemId: 'crop',
    items: [
      { id: 'crop', toolId: 'crop', label: 'Crop Tool', shortcut: 'C', icon: Crop, description: 'Crop & straighten the canvas' },
      { id: 'perspective-crop', toolId: 'perspective-crop', label: 'Perspective Crop Tool', shortcut: 'Shift+C', icon: Grid, description: 'Crop while correcting perspective' },
      { id: 'slice', toolId: 'slice', label: 'Slice Tool', icon: Scissors, description: 'Create web/export slices' },
      { id: 'slice-select', toolId: 'slice-select', label: 'Slice Select Tool', icon: MousePointer2, description: 'Select & adjust slices' },
      { id: 'frame', toolId: 'frame', label: 'Frame Tool', shortcut: 'K', icon: Frame, description: 'Create placeholder clipping frames' },
    ],
  },
  {
    slotId: 'measure',
    label: 'Eyedropper & Measure',
    defaultItemId: 'eyedropper',
    items: [
      { id: 'eyedropper', toolId: 'eyedropper', label: 'Eyedropper Tool', shortcut: 'I', icon: Pipette, description: 'Sample foreground color from canvas' },
      { id: 'color-sampler', toolId: 'color-sampler', label: 'Color Sampler Tool', icon: Target, description: 'Place persistent color readout probes' },
      { id: 'ruler', toolId: 'ruler', label: 'Ruler Tool', icon: Ruler, description: 'Measure distances & angles' },
      { id: 'note', toolId: 'note', label: 'Note Tool', icon: MessageSquare, description: 'Attach review notes to canvas' },
      { id: 'count', toolId: 'count', label: 'Count Tool', icon: Hash, description: 'Place numbered count markers' },
    ],
  },
  {
    slotId: 'healing',
    label: 'Healing & Remove',
    defaultItemId: 'healing',
    separatorBefore: true,
    items: [
      { id: 'healing', toolId: 'healing', label: 'Spot Healing Brush Tool', shortcut: 'J', icon: Bandage, description: 'One-stroke blemish & spot removal' },
      { id: 'remove-tool', toolId: 'remove-tool', label: 'Remove Tool', shortcut: 'Shift+J', icon: Sparkles, description: 'Paint over objects to erase & fill' },
      { id: 'healing-brush', toolId: 'healing-brush', label: 'Healing Brush Tool', icon: PlusCircle, description: 'Sample & blend texture seamlessly' },
      { id: 'patch', toolId: 'patch', label: 'Patch Tool', icon: Replace, description: 'Replace selected area with clean texture' },
      { id: 'content-aware-move', toolId: 'content-aware-move', label: 'Content-Aware Move Tool', icon: Move, description: 'Move objects and heal origin gap' },
      { id: 'red-eye', toolId: 'red-eye', label: 'Red Eye Tool', icon: EyeOff, description: 'Remove flash red-eye artifacts' },
    ],
  },
  {
    slotId: 'brush',
    label: 'Brush & Paint',
    defaultItemId: 'brush',
    items: [
      { id: 'brush', toolId: 'brush', label: 'Brush Tool', shortcut: 'B', icon: Brush, description: 'Soft or hard textured painting' },
      { id: 'pencil', toolId: 'pencil', label: 'Pencil Tool', shortcut: 'Shift+B', icon: Pencil, description: 'Crisp hard-edged pixel drawing' },
      { id: 'color-replacement', toolId: 'color-replacement', label: 'Color Replacement Tool', icon: Paintbrush, description: 'Replace hue while keeping luminosity' },
      { id: 'mixer-brush', toolId: 'mixer-brush', label: 'Mixer Brush Tool', icon: Waves, description: 'Blend wet paint strokes on canvas' },
      { id: 'adjustment-brush', toolId: 'adjustment-brush', label: 'Adjustment Brush Tool', icon: SlidersHorizontal, description: 'Paint local tone & color adjustments' },
    ],
  },
  {
    slotId: 'stamp',
    label: 'Clone & Pattern Stamp',
    defaultItemId: 'clone-stamp',
    items: [
      { id: 'clone-stamp', toolId: 'clone-stamp', label: 'Clone Stamp Tool', shortcut: 'S', icon: Stamp, description: 'Clone pixels from a sampled source (Alt+Click)' },
      { id: 'pattern-stamp', toolId: 'pattern-stamp', label: 'Pattern Stamp Tool', shortcut: 'Shift+S', icon: LayoutGrid, description: 'Paint using repeatable tile patterns' },
    ],
  },
  {
    slotId: 'history-brush',
    label: 'History Brush',
    defaultItemId: 'history-brush',
    items: [
      { id: 'history-brush', toolId: 'history-brush', label: 'History Brush Tool', shortcut: 'Y', icon: History, description: 'Paint back original pixels from snapshot' },
      { id: 'art-history-brush', toolId: 'art-history-brush', label: 'Art History Brush Tool', shortcut: 'Shift+Y', icon: Wind, description: 'Paint stylized strokes from history' },
    ],
  },
  {
    slotId: 'eraser',
    label: 'Eraser',
    defaultItemId: 'eraser',
    items: [
      { id: 'eraser', toolId: 'eraser', label: 'Eraser Tool', shortcut: 'E', icon: Eraser, description: 'Erase pixels to transparency or background' },
      { id: 'background-eraser', toolId: 'background-eraser', label: 'Background Eraser Tool', shortcut: 'Shift+E', icon: Scissors, description: 'Erase sampled background colors cleanly' },
      { id: 'magic-eraser', toolId: 'magic-eraser', label: 'Magic Eraser Tool', icon: Wand2, description: 'One-click erase matching color regions' },
    ],
  },
  {
    slotId: 'fill',
    label: 'Gradient & Fill',
    defaultItemId: 'gradient',
    items: [
      { id: 'gradient', toolId: 'gradient', label: 'Gradient Tool', shortcut: 'G', icon: Blend, description: 'Drag smooth linear, radial & angle gradients' },
      { id: 'paint-bucket', toolId: 'paint-bucket', label: 'Paint Bucket Tool', shortcut: 'Shift+G', icon: PaintBucket, description: 'Flood-fill matching regions with FG color' },
      { id: 'pattern-drop', toolId: 'pattern-drop', label: 'Pattern Drop Tool', icon: Grid, description: 'Fill selected region with active pattern' },
    ],
  },
  {
    slotId: 'blur-smudge',
    label: 'Blur, Sharpen & Smudge',
    defaultItemId: 'retouch',
    items: [
      { id: 'retouch', toolId: 'retouch', label: 'Blur Tool', icon: Droplet, description: 'Soften hard edges & details locally' },
      { id: 'sharpen', toolId: 'sharpen', label: 'Sharpen Tool', icon: Triangle, description: 'Increase local edge contrast & crispness' },
      { id: 'smudge', toolId: 'smudge', label: 'Smudge Tool', icon: Fingerprint, description: 'Push & blend pixels along your stroke' },
    ],
  },
  {
    slotId: 'dodge-burn',
    label: 'Dodge, Burn & Sponge',
    defaultItemId: 'dodge',
    items: [
      { id: 'dodge', toolId: 'dodge-burn', dodgeBurnMode: 'dodge', label: 'Dodge Tool', shortcut: 'O', icon: Sun, description: 'Lighten areas selectively' },
      { id: 'burn', toolId: 'dodge-burn', dodgeBurnMode: 'burn', label: 'Burn Tool', shortcut: 'Shift+O', icon: Flame, description: 'Darken areas selectively' },
      { id: 'sponge', toolId: 'dodge-burn', dodgeBurnMode: 'sponge', label: 'Sponge Tool', icon: Droplet, description: 'Saturate or desaturate locally' },
    ],
  },
  {
    slotId: 'pen',
    label: 'Pen & Anchors',
    defaultItemId: 'pen',
    separatorBefore: true,
    items: [
      { id: 'pen', toolId: 'pen', label: 'Pen Tool', shortcut: 'P', icon: PenTool, description: 'Draw precision Bezier vector paths' },
      { id: 'freeform-pen', toolId: 'freeform-pen', label: 'Freeform Pen Tool', icon: Spline, description: 'Sketch vector paths freehand' },
      { id: 'curvature-pen', toolId: 'curvature-pen', label: 'Curvature Pen Tool', icon: Circle, description: 'Click to build smooth curves automatically' },
      { id: 'add-anchor', toolId: 'add-anchor', label: 'Add Anchor Point Tool', icon: PlusCircle, description: 'Insert anchor point onto a path' },
      { id: 'delete-anchor', toolId: 'delete-anchor', label: 'Delete Anchor Point Tool', icon: MinusCircle, description: 'Remove anchor point from a path' },
      { id: 'convert-point', toolId: 'convert-point', label: 'Convert Point Tool', icon: CornerUpRight, description: 'Toggle corner & smooth Bezier handles' },
    ],
  },
  {
    slotId: 'type',
    label: 'Type',
    defaultItemId: 'text',
    items: [
      { id: 'text', toolId: 'text', label: 'Horizontal Type Tool', shortcut: 'T', icon: Type, description: 'Add editable horizontal text layers' },
      { id: 'vertical-text', toolId: 'vertical-text', label: 'Vertical Type Tool', icon: Columns2, description: 'Add vertical text layers' },
      { id: 'text-mask', toolId: 'text-mask', label: 'Horizontal Type Mask Tool', icon: Minus, description: 'Create selection shaped like horizontal text' },
      { id: 'vertical-text-mask', toolId: 'vertical-text-mask', label: 'Vertical Type Mask Tool', icon: Rows2, description: 'Create selection shaped like vertical text' },
    ],
  },
  {
    slotId: 'path-select',
    label: 'Path & Direct Selection',
    defaultItemId: 'path-select',
    items: [
      { id: 'path-select', toolId: 'path-select', label: 'Path Selection Tool', shortcut: 'A', icon: MousePointer2, description: 'Select & move whole vector paths' },
      { id: 'direct-select', toolId: 'direct-select', label: 'Direct Selection Tool', shortcut: 'Shift+A', icon: Crosshair, description: 'Select & drag individual anchor points' },
    ],
  },
  {
    slotId: 'shape',
    label: 'Shapes',
    defaultItemId: 'shape',
    items: [
      { id: 'shape', toolId: 'shape', label: 'Shape Tool', shortcut: 'U', icon: Shapes, description: 'Rectangle, Rounded, Circle, Triangle, Line, Polygon & Badge' },
    ],
  },
  {
    slotId: 'hand',
    label: 'Hand & Rotate View',
    defaultItemId: 'hand',
    separatorBefore: true,
    items: [
      { id: 'hand', toolId: 'hand', label: 'Hand Tool', shortcut: 'H', icon: Hand, description: 'Pan across the canvas' },
      { id: 'rotate-view', toolId: 'rotate-view', label: 'Rotate View Tool', shortcut: 'R', icon: RotateCw, description: 'Rotate canvas preview angle' },
    ],
  },
  {
    slotId: 'zoom',
    label: 'Zoom',
    defaultItemId: 'zoom',
    items: [
      { id: 'zoom', toolId: 'zoom', label: 'Zoom Tool', shortcut: 'Z', icon: ZoomIn, description: 'Click to zoom in, Alt+Click to zoom out' },
    ],
  },
];

export const ALL_PHOTOSHOP_TOOL_ITEMS: PhotoshopToolItem[] = PHOTOSHOP_TOOL_SLOTS.flatMap((s) => s.items);

export function findToolSlotMatch(
  activeTool: ToolId,
  dodgeBurnMode: DodgeBurnSubMode
): { slot: PhotoshopToolSlot; item: PhotoshopToolItem } | null {
  for (const slot of PHOTOSHOP_TOOL_SLOTS) {
    for (const item of slot.items) {
      if (item.toolId === activeTool) {
        if (activeTool === 'dodge-burn' && item.dodgeBurnMode !== dodgeBurnMode) continue;
        return { slot, item };
      }
    }
  }
  return null;
}

export function getDefaultSlotSelections(): Record<string, string> {
  const map: Record<string, string> = {};
  for (const slot of PHOTOSHOP_TOOL_SLOTS) {
    map[slot.slotId] = slot.defaultItemId;
  }
  return map;
}

export const TOOL_SLOT_SELECTIONS_KEY = 'photomaster_tool_slot_selections_v1';
export const TOOL_HIDDEN_SLOTS_KEY = 'photomaster_hidden_tool_slots_v1';

export function loadPersistedSlotSelections(): Record<string, string> {
  const defaults = getDefaultSlotSelections();
  if (typeof window === 'undefined') return defaults;
  try {
    const raw = window.localStorage.getItem(TOOL_SLOT_SELECTIONS_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    for (const slot of PHOTOSHOP_TOOL_SLOTS) {
      const candidate = parsed[slot.slotId];
      if (typeof candidate === 'string' && slot.items.some((i) => i.id === candidate)) {
        defaults[slot.slotId] = candidate;
      }
    }
    return defaults;
  } catch {
    return defaults;
  }
}

export function savePersistedSlotSelections(selections: Record<string, string>): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(TOOL_SLOT_SELECTIONS_KEY, JSON.stringify(selections));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadHiddenToolSlots(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(TOOL_HIDDEN_SLOTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const validIds = new Set(PHOTOSHOP_TOOL_SLOTS.map((s) => s.slotId));
    return parsed.filter((id): id is string => typeof id === 'string' && validIds.has(id));
  } catch {
    return [];
  }
}

export function saveHiddenToolSlots(hiddenSlotIds: string[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(TOOL_HIDDEN_SLOTS_KEY, JSON.stringify(hiddenSlotIds));
  } catch {
    // Ignore storage quota errors
  }
}

export function getNextToolInSlot(
  slotId: string,
  activeTool: ToolId,
  dodgeBurnMode: DodgeBurnSubMode
): PhotoshopToolItem | null {
  const slot = PHOTOSHOP_TOOL_SLOTS.find((s) => s.slotId === slotId);
  if (!slot || slot.items.length === 0) return null;
  const idx = slot.items.findIndex(
    (item) =>
      item.toolId === activeTool &&
      (activeTool !== 'dodge-burn' || item.dodgeBurnMode === dodgeBurnMode)
  );
  if (idx === -1) return slot.items[0];
  return slot.items[(idx + 1) % slot.items.length];
}

