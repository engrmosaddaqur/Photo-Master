import React, { useEffect } from 'react';
import { useEditor } from '../state/EditorContext';
import { DEFAULT_TRANSFORM } from '../preset-engine/engine';
import { isSelectionTool, translateSelectionRect } from '../services/pixelTools';
import { ToolId } from '../types/editor';
import { ToolbarId } from '../services/toolbarConfig';
import { openUniversalOpenDialog } from './UniversalFileDialog';
import { getNextToolInSlot } from '../workspace/photoshopToolCatalog';
import { clampZoomLevel } from './canvas/canvasViewportMath';

export interface ShortcutDefinition {
  id: string;
  keys: string[];
  action: string;
  description: string;
  category:
    | 'Editing & History'
    | 'Transform & Filters'
    | 'Canvas & Brush'
    | 'Selection & Crop'
    | 'Paint, Retouch & Vector'
    | 'Toolbars & Layout';
}

export const QUICK_FILTER_PRESET_IDS = [
  'portrait-natural',
  'cinema-teal-orange',
  'land-nature-vibrance',
  'bw-classic',
  'film-kodak-warm',
];

export const KEYBOARD_SHORTCUTS: ShortcutDefinition[] = [
  { id: 'undo', keys: ['Ctrl / Cmd', 'Z'], action: 'Undo', description: 'Step backward across image and settings history', category: 'Editing & History' },
  { id: 'redo-shift', keys: ['Ctrl / Cmd', 'Shift', 'Z'], action: 'Redo', description: 'Step forward across image and settings history', category: 'Editing & History' },
  { id: 'redo-y', keys: ['Ctrl / Cmd', 'Y'], action: 'Redo (Alt)', description: 'Alternative redo shortcut', category: 'Editing & History' },
  { id: 'copy', keys: ['Ctrl / Cmd', 'C'], action: 'Copy Selection / Layer', description: 'Copy selected region on active layer to clipboard', category: 'Editing & History' },
  { id: 'copy-merged', keys: ['Ctrl / Cmd', 'Shift', 'C'], action: 'Copy Merged', description: 'Copy flattened composite pixels inside selection', category: 'Editing & History' },
  { id: 'cut', keys: ['Ctrl / Cmd', 'X'], action: 'Cut Selection / Layer', description: 'Copy selection to clipboard and clear pixels on active layer', category: 'Editing & History' },
  { id: 'paste', keys: ['Ctrl / Cmd', 'V'], action: 'Paste Layer', description: 'Paste clipboard pixels as a new movable layer', category: 'Editing & History' },
  { id: 'paste-in-place', keys: ['Ctrl / Cmd', 'Shift', 'V'], action: 'Paste in Place', description: 'Paste clipboard pixels at their exact source coordinates', category: 'Editing & History' },
  { id: 'reset-all', keys: ['Shift', 'Backspace'], action: 'Reset All Edits', description: 'Revert all adjustments to original while keeping history', category: 'Editing & History' },
  { id: 'new-doc', keys: ['Ctrl / Cmd', 'N'], action: 'New Blank Document', description: 'Create a new blank multi-layer canvas', category: 'Editing & History' },
  { id: 'open-file', keys: ['Ctrl / Cmd', 'O'], action: 'Open from Device', description: 'Open images, RAW, PSD, SVG, or .pmd projects from device', category: 'Editing & History' },
  { id: 'save', keys: ['Ctrl / Cmd', 'S'], action: 'Save Project', description: 'Save current document locally with layers & presets', category: 'Editing & History' },
  { id: 'save-as-psd', keys: ['Ctrl / Cmd', 'Shift', 'S'], action: 'Save As (.PSD Master)', description: 'Download layered .PSD master file with all layers intact', category: 'Editing & History' },
  { id: 'print', keys: ['Ctrl / Cmd', 'P'], action: 'Print & Prepress Studio', description: 'Configure paper size, contact sheet grid, ICC color & print or export PDF', category: 'Editing & History' },
  { id: 'export', keys: ['Ctrl / Cmd', 'E'], action: 'Export Photograph', description: 'Export JPEG, PNG (transparent), WebP, PSD, SVG, or PDF', category: 'Editing & History' },
  { id: 'export-as-ps', keys: ['Alt', 'Shift', 'Ctrl / Cmd', 'W'], action: 'Export As (Photoshop)', description: 'Open Export As dialog for web and social formats', category: 'Editing & History' },
  { id: 'layers-f7', keys: ['F7'], action: 'Toggle Layers Panel', description: 'Show or focus the Layers panel', category: 'Editing & History' },
  { id: 'actions-alt-f9', keys: ['Alt', 'F9'], action: 'Toggle Actions Panel', description: 'Open recorded Actions & batch automation panel', category: 'Editing & History' },
  { id: 'levels', keys: ['Ctrl / Cmd', 'L'], action: 'Levels Adjustment', description: 'Open Levels histogram and tonal sliders', category: 'Transform & Filters' },
  { id: 'curves', keys: ['Ctrl / Cmd', 'M'], action: 'Curves Adjustment', description: 'Open Curves tone editor', category: 'Transform & Filters' },
  { id: 'hue-sat', keys: ['Ctrl / Cmd', 'U'], action: 'Hue / Saturation', description: 'Open Hue/Saturation & single-channel color mixer', category: 'Transform & Filters' },
  { id: 'camera-raw', keys: ['Shift', 'Ctrl / Cmd', 'A'], action: 'Camera Raw Filter', description: 'Open Lightroom-style Camera Raw sliders', category: 'Transform & Filters' },
  { id: 'filter-gallery', keys: ['Alt', 'Shift', 'F'], action: 'Filter Gallery & Pipeline', description: 'Open searchable 31-filter Gallery with Split Preview and Linear RGB toggle', category: 'Transform & Filters' },
  { id: 'liquify-ps', keys: ['Shift', 'Ctrl / Cmd', 'X'], action: 'Liquify Filter', description: 'Open Liquify Warp Studio', category: 'Transform & Filters' },
  { id: 'split', keys: ['\\'], action: 'Toggle Before/After Split', description: 'Compare original vs. edited photo side by side', category: 'Editing & History' },
  { id: 'escape', keys: ['Esc'], action: 'Cancel Active Command', description: 'Close any open menu, modal, drawer, crop box, stroke, selection, or active tool', category: 'Editing & History' },

  { id: 'free-transform', keys: ['Ctrl / Cmd', 'T'], action: 'Free Transform Layer', description: 'Scale and rotate selected overlay layer interactively', category: 'Transform & Filters' },
  { id: 'rotate-cw', keys: ['Shift', 'R'], action: 'Rotate +90° CW', description: 'Rotate photograph 90 degrees clockwise', category: 'Transform & Filters' },
  { id: 'rotate-ccw', keys: ['Shift', 'L'], action: 'Rotate -90° CCW', description: 'Rotate photograph 90 degrees counter-clockwise', category: 'Transform & Filters' },
  { id: 'flip-h', keys: ['Shift', 'H'], action: 'Flip Horizontal', description: 'Mirror photograph horizontally', category: 'Transform & Filters' },
  { id: 'flip-v', keys: ['Shift', 'V'], action: 'Flip Vertical', description: 'Flip photograph vertically', category: 'Transform & Filters' },
  { id: 'auto-enhance', keys: ['A'], action: 'Smart Auto-Enhance', description: 'Apply balanced one-tap tone & color enhancement', category: 'Transform & Filters' },
  { id: 'filter-next', keys: ['F'], action: 'Next Preset Filter', description: 'Cycle forward through preset filters on canvas', category: 'Transform & Filters' },
  { id: 'filter-prev', keys: ['Shift', 'F'], action: 'Previous Preset Filter', description: 'Cycle backward through preset filters on canvas', category: 'Transform & Filters' },
  { id: 'quick-filters', keys: ['1 – 5'], action: 'Quick Studio Filters', description: 'Apply Portrait, Cinema, Landscape, B&W, or Film look', category: 'Transform & Filters' },
  { id: 'clear-filter', keys: ['0'], action: 'Clear Active Filter', description: 'Remove current preset filter (keep manual edits)', category: 'Transform & Filters' },

  { id: 'shortcuts', keys: ['?'], action: 'Keyboard Shortcuts', description: 'Open this searchable keyboard shortcuts overlay', category: 'Canvas & Brush' },
  { id: 'rulers', keys: ['Ctrl / Cmd', 'R'], action: 'Toggle Rulers & Guides', description: 'Show or hide pixel rulers and draggable alignment guides', category: 'Canvas & Brush' },
  { id: 'screen-mode', keys: ['Shift', 'S'], action: 'Cycle Screen Mode', description: 'Switch between Standard, Menus Fullscreen, and Canvas Fullscreen', category: 'Canvas & Brush' },
  { id: 'zoom-in', keys: ['Ctrl / Cmd', '+'], action: 'Zoom In', description: 'Increase canvas zoom by 25%', category: 'Canvas & Brush' },
  { id: 'zoom-out', keys: ['Ctrl / Cmd', '-'], action: 'Zoom Out', description: 'Decrease canvas zoom by 25%', category: 'Canvas & Brush' },
  { id: 'zoom-reset', keys: ['Ctrl / Cmd', '0'], action: 'Fit 100% / Reset Pan', description: 'Reset canvas zoom to 100% and center view', category: 'Canvas & Brush' },
  { id: 'brush-dec', keys: ['['], action: 'Decrease Brush Size', description: 'Reduce active brush or eraser diameter', category: 'Canvas & Brush' },
  { id: 'brush-inc', keys: [']'], action: 'Increase Brush Size', description: 'Increase active brush or eraser diameter', category: 'Canvas & Brush' },
  { id: 'swap-colors', keys: ['X'], action: 'Swap FG / BG Colors', description: 'Swap foreground and background swatches', category: 'Canvas & Brush' },
  { id: 'reset-colors', keys: ['D'], action: 'Default B&W Swatches', description: 'Reset foreground to Black and background to White', category: 'Canvas & Brush' },
  { id: 'quick-mask', keys: ['Q'], action: 'Quick Mask Mode', description: 'Toggle rubylith selection Quick Mask overlay', category: 'Canvas & Brush' },

  { id: 'select-all', keys: ['Ctrl / Cmd', 'A'], action: 'Select All Canvas', description: 'Create a full-frame marquee selection', category: 'Selection & Crop' },
  { id: 'deselect', keys: ['Ctrl / Cmd', 'D'], action: 'Deselect', description: 'Clear active pixel selection', category: 'Selection & Crop' },
  { id: 'reselect', keys: ['Ctrl / Cmd', 'Shift', 'D'], action: 'Reselect', description: 'Restore the previous cleared selection mask', category: 'Selection & Crop' },
  { id: 'invert-selection', keys: ['Ctrl / Cmd', 'Shift', 'I'], action: 'Inverse Selection', description: 'Invert active selection mask region', category: 'Selection & Crop' },
  { id: 'select-and-mask', keys: ['Alt', 'Ctrl / Cmd', 'R'], action: 'Select & Mask', description: 'Open interactive Select & Mask matte refinement workspace', category: 'Selection & Crop' },
  { id: 'invert-mask', keys: ['Ctrl / Cmd', 'I'], action: 'Invert Layer Mask', description: 'Invert active layer mask reveal/hide areas', category: 'Selection & Crop' },
  { id: 'copy-layer', keys: ['Ctrl / Cmd', 'J'], action: 'Layer via Copy', description: 'Lift active selection into a new image layer', category: 'Selection & Crop' },
  { id: 'cut-layer', keys: ['Ctrl / Cmd', 'Shift', 'J'], action: 'Layer via Cut', description: 'Cut active selection into a new layer and clear source', category: 'Selection & Crop' },
  { id: 'stamp-visible', keys: ['Ctrl / Cmd', 'Alt', 'Shift', 'E'], action: 'Stamp Visible', description: 'Composite all visible layers to a new snapshot layer', category: 'Selection & Crop' },
  { id: 'clear-selection', keys: ['Del / Backspace'], action: 'Clear Selection Pixels', description: 'Delete selected pixels on active layer', category: 'Selection & Crop' },
  { id: 'fill-fg', keys: ['Alt', 'Backspace'], action: 'Fill Foreground Color', description: 'Fill active selection or canvas with foreground color', category: 'Selection & Crop' },
  { id: 'fill-bg', keys: ['Ctrl / Cmd', 'Backspace'], action: 'Fill Background Color', description: 'Fill active selection or canvas with background color', category: 'Selection & Crop' },
  { id: 'tool-move', keys: ['V'], action: 'Move Tool', description: 'Reposition text and shape layers with Smart Guides', category: 'Selection & Crop' },
  { id: 'tool-marquee', keys: ['M'], action: 'Rectangular Marquee', description: 'Draw rectangular selection region', category: 'Selection & Crop' },
  { id: 'tool-elliptical-marquee', keys: ['Shift', 'M'], action: 'Elliptical Marquee', description: 'Draw oval or circular selection region', category: 'Selection & Crop' },
  { id: 'tool-lasso', keys: ['L'], action: 'Lasso Select', description: 'Draw freehand selection path', category: 'Selection & Crop' },
  { id: 'tool-polygonal-lasso', keys: ['Alt', 'L'], action: 'Polygonal Lasso', description: 'Click vertices to trace precise straight-edge selection polygon', category: 'Selection & Crop' },
  { id: 'tool-wand', keys: ['W'], action: 'Magic Wand', description: 'Tolerance-based flood selection on click', category: 'Selection & Crop' },
  { id: 'tool-crop', keys: ['C'], action: 'Crop Tool', description: 'Crop frame or run Auto-Crop suggestions', category: 'Selection & Crop' },
  { id: 'tool-pcrop', keys: ['Shift', 'C'], action: 'Perspective Crop', description: 'Aspect-locked perspective crop framing', category: 'Selection & Crop' },
  { id: 'auto-crop', keys: ['Shift', 'A'], action: 'AI Auto-Crop Suggestions', description: 'Analyze composition and suggest 4:5 / 16:9 crops', category: 'Selection & Crop' },
  { id: 'reset-crop', keys: ['Shift', 'X'], action: 'Reset Crop & Transform', description: 'Restore original framing, rotation, and flip', category: 'Selection & Crop' },

  { id: 'tool-eyedropper', keys: ['I'], action: 'Eyedropper Sample', description: 'Sample canvas color directly into foreground swatch', category: 'Paint, Retouch & Vector' },
  { id: 'tool-ruler', keys: ['Shift', 'I'], action: 'Ruler Measure', description: 'Measure pixel distance ΔX, ΔY, length, and angle on canvas', category: 'Paint, Retouch & Vector' },
  { id: 'tool-brush', keys: ['B'], action: 'Brush Tool', description: 'Paint smooth strokes onto a Paint layer', category: 'Paint, Retouch & Vector' },
  { id: 'tool-pencil', keys: ['N'], action: 'Pencil Tool', description: 'Draw crisp hard-edged strokes', category: 'Paint, Retouch & Vector' },
  { id: 'tool-eraser', keys: ['E'], action: 'Eraser Tool', description: 'Erase pixels to transparency on active layer', category: 'Paint, Retouch & Vector' },
  { id: 'tool-clone', keys: ['S'], action: 'Clone Stamp', description: 'Alt+Click to sample pixels, drag to clone', category: 'Paint, Retouch & Vector' },
  { id: 'tool-heal', keys: ['J'], action: 'Healing Brush', description: 'Blend local tone to remove blemishes', category: 'Paint, Retouch & Vector' },
  { id: 'tool-retouch', keys: ['R'], action: 'Blur / Soften Retouch', description: 'Softly smooth and brighten skin or surfaces', category: 'Paint, Retouch & Vector' },
  { id: 'tool-sharpen', keys: ['Y'], action: 'Sharpen Detail Brush', description: 'Enhance local crispness and edge micro-contrast along strokes', category: 'Paint, Retouch & Vector' },
  { id: 'tool-smudge', keys: ['Shift', 'Y'], action: 'Smudge Push Brush', description: 'Blend and push pixels smoothly along drag direction', category: 'Paint, Retouch & Vector' },
  { id: 'tool-dodge-burn', keys: ['O'], action: 'Dodge / Burn / Sponge', description: 'Selectively lighten, darken, or saturate areas on canvas', category: 'Paint, Retouch & Vector' },
  { id: 'tool-gradient', keys: ['G'], action: 'Gradient Fill', description: 'Drag directional linear gradient fill', category: 'Paint, Retouch & Vector' },
  { id: 'tool-bucket', keys: ['K'], action: 'Paint Bucket', description: 'Flood fill contiguous color region on click', category: 'Paint, Retouch & Vector' },
  { id: 'tool-pen', keys: ['P'], action: 'Pen Path', description: 'Draw crisp vector anchor stroke & save to Paths panel', category: 'Paint, Retouch & Vector' },
  { id: 'tool-shape', keys: ['U'], action: 'Shape Tool', description: 'Drag rectangle, rounded, circle, or line shape', category: 'Paint, Retouch & Vector' },
  { id: 'tool-text', keys: ['T'], action: 'Text Tool', description: 'Click anywhere on canvas to add editable typography', category: 'Paint, Retouch & Vector' },
  { id: 'tool-hand', keys: ['H'], action: 'Hand Pan', description: 'Drag to pan around zoomed canvas', category: 'Paint, Retouch & Vector' },
  { id: 'tool-zoom', keys: ['Z'], action: 'Zoom Tool', description: 'Click to zoom in, Alt+Click to zoom out', category: 'Paint, Retouch & Vector' },

  { id: 'toolbar-tools', keys: ['Alt', 'Shift', '1'], action: 'Toggle Tools Bar', description: 'Show or hide the main Tools Bar', category: 'Toolbars & Layout' },
  { id: 'toolbar-quick', keys: ['Alt', 'Shift', '2'], action: 'Toggle Quick Actions Bar', description: 'Show or hide the Quick Actions Toolbar', category: 'Toolbars & Layout' },
  { id: 'toolbar-colors', keys: ['Alt', 'Shift', '3'], action: 'Toggle Colors & Mode Bar', description: 'Show or hide the Colors & Mode Toolbar', category: 'Toolbars & Layout' },
  { id: 'toolbar-options', keys: ['Alt', 'Shift', '4'], action: 'Toggle Tool Options Bar', description: 'Show or hide the Tool Options Bar', category: 'Toolbars & Layout' },
  { id: 'toolbar-filmstrip', keys: ['Alt', 'Shift', '5'], action: 'Toggle Preset Filmstrip', description: 'Show or hide the Preset Filmstrip Toolbar', category: 'Toolbars & Layout' },
  { id: 'toolbar-modify', keys: ['Alt', 'Shift', '6'], action: 'Toggle Modify Toolbar', description: 'Show or hide the Modify Toolbar', category: 'Toolbars & Layout' },
  { id: 'toolbar-annotation', keys: ['Alt', 'Shift', '7'], action: 'Toggle Annotation Toolbar', description: 'Show or hide the Annotation Markup Toolbar', category: 'Toolbars & Layout' },
  { id: 'toolbar-standard', keys: ['Alt', 'Shift', '8'], action: 'Toggle Standard Toolbar', description: 'Show or hide the Standard Horizontal Toolbar', category: 'Toolbars & Layout' },
  { id: 'command-bar-focus', keys: ['Ctrl / Cmd', 'K'], action: 'Focus Command / Search Bar', description: 'Jump to universal command and tool search bar', category: 'Toolbars & Layout' },
  { id: 'toolbar-lock-all', keys: ['Alt', 'Shift', 'L'], action: 'Lock / Unlock All Toolbars', description: 'Toggle lock state for all toolbars to prevent accidental movement', category: 'Toolbars & Layout' },
  { id: 'toolbar-reset-all', keys: ['Alt', 'Shift', '0'], action: 'Reset All Toolbars', description: 'Restore all toolbars to their default dock, orientation, and icon size', category: 'Toolbars & Layout' },
];

export const TOOL_SHORTCUT_MAP: Record<string, ToolId> = {
  v: 'move',
  m: 'marquee',
  l: 'lasso',
  w: 'magic-wand',
  c: 'crop',
  i: 'eyedropper',
  b: 'brush',
  n: 'pencil',
  e: 'eraser',
  s: 'clone-stamp',
  j: 'healing',
  r: 'retouch',
  y: 'sharpen',
  o: 'dodge-burn',
  g: 'gradient',
  k: 'paint-bucket',
  p: 'pen',
  u: 'shape',
  t: 'text',
  h: 'hand',
  z: 'zoom',
};

export interface ShortcutMatchResult {
  handled: boolean;
  action?:
    | 'undo'
    | 'redo'
    | 'copy'
    | 'copy-merged'
    | 'cut'
    | 'paste'
    | 'paste-in-place'
    | 'clear-selection-pixels'
    | 'fill-foreground'
    | 'fill-background'
    | 'open-file'
    | 'export'
    | 'print'
    | 'save'
    | 'save-as-psd'
    | 'toggle-layers-panel'
    | 'toggle-actions-panel'
    | 'open-levels'
    | 'open-curves'
    | 'open-hue-sat'
    | 'open-camera-raw'
    | 'open-filter-gallery'
    | 'open-liquify'
    | 'new-document'
    | 'free-transform'
    | 'select-all'
    | 'deselect'
    | 'reselect'
    | 'invert-selection'
    | 'invert-mask'
    | 'select-and-mask'
    | 'copy-selection-layer'
    | 'cut-selection-layer'
    | 'stamp-visible'
    | 'arrange-forward'
    | 'arrange-backward'
    | 'toggle-rulers'
    | 'swap-colors'
    | 'reset-colors'
    | 'toggle-quick-mask'
    | 'cycle-screen-mode'
    | 'zoom-in'
    | 'zoom-out'
    | 'zoom-reset'
    | 'toggle-split'
    | 'escape'
    | 'brush-smaller'
    | 'brush-larger'
    | 'shortcuts-help'
    | 'rotate-cw'
    | 'rotate-ccw'
    | 'flip-h'
    | 'flip-v'
    | 'auto-crop'
    | 'reset-crop-transform'
    | 'auto-enhance'
    | 'filter-next'
    | 'filter-prev'
    | 'quick-filter'
    | 'clear-filter'
    | 'reset-all'
    | 'apply-crop'
    | 'nudge-layer'
    | 'toggle-toolbar'
    | 'toggle-all-toolbars-lock'
    | 'reset-all-toolbars'
    | 'cycle-tool-slot'
    | 'tool';
  tool?: ToolId;
  cycleSlotId?: string;
  toolbarId?: ToolbarId;
  quickPresetIndex?: number;
  nudgeDelta?: { dx: number; dy: number };
}

export function resolveKeyboardShortcut(params: {
  key: string;
  code?: string;
  ctrlKey: boolean;
  metaKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
}): ShortcutMatchResult {
  const { key, code, ctrlKey, metaKey, shiftKey, altKey } = params;
  const mod = ctrlKey || metaKey;
  const lower = key.toLowerCase();

  if (mod && shiftKey && lower === 'c') {
    return { handled: true, action: 'copy-merged' };
  }
  if (mod && !shiftKey && lower === 'c') {
    return { handled: true, action: 'copy' };
  }
  if (mod && !shiftKey && lower === 'x') {
    return { handled: true, action: 'cut' };
  }
  if (mod && shiftKey && lower === 'v') {
    return { handled: true, action: 'paste-in-place' };
  }
  if (mod && !shiftKey && lower === 'v') {
    return { handled: true, action: 'paste' };
  }
  if (mod && lower === 'z') {
    return { handled: true, action: shiftKey ? 'redo' : 'undo' };
  }
  if (mod && lower === 'y') {
    return { handled: true, action: 'redo' };
  }
  if (mod && altKey && shiftKey && lower === 'e') {
    return { handled: true, action: 'stamp-visible' };
  }
  if (mod && !shiftKey && !altKey && lower === 'o') {
    return { handled: true, action: 'open-file' };
  }
  if (mod && !shiftKey && !altKey && lower === 'e') {
    return { handled: true, action: 'export' };
  }
  if (mod && !shiftKey && lower === 'p') {
    return { handled: true, action: 'print' };
  }
  if (mod && altKey && shiftKey && lower === 'w') {
    return { handled: true, action: 'export' };
  }
  if (mod && shiftKey && lower === 's') {
    return { handled: true, action: 'save-as-psd' };
  }
  if (mod && !shiftKey && lower === 's') {
    return { handled: true, action: 'save' };
  }
  if (mod && !shiftKey && lower === 'l') {
    return { handled: true, action: 'open-levels' };
  }
  if (mod && !shiftKey && lower === 'm') {
    return { handled: true, action: 'open-curves' };
  }
  if (mod && !shiftKey && lower === 'u') {
    return { handled: true, action: 'open-hue-sat' };
  }
  if (mod && shiftKey && lower === 'a') {
    return { handled: true, action: 'open-camera-raw' };
  }
  if (mod && shiftKey && lower === 'x') {
    return { handled: true, action: 'open-liquify' };
  }
  if (!mod && !altKey && !shiftKey && key === 'F7') {
    return { handled: true, action: 'toggle-layers-panel' };
  }
  if (!mod && altKey && !shiftKey && key === 'F9') {
    return { handled: true, action: 'toggle-actions-panel' };
  }
  if (mod && lower === 'n') {
    return { handled: true, action: 'new-document' };
  }
  if (mod && lower === 't') {
    return { handled: true, action: 'free-transform' };
  }
  if (mod && !shiftKey && lower === 'a') {
    return { handled: true, action: 'select-all' };
  }
  if (mod && shiftKey && lower === 'd') {
    return { handled: true, action: 'reselect' };
  }
  if (mod && !shiftKey && lower === 'd') {
    return { handled: true, action: 'deselect' };
  }
  if (mod && shiftKey && lower === 'i') {
    return { handled: true, action: 'invert-selection' };
  }
  if (mod && !shiftKey && lower === 'i') {
    return { handled: true, action: 'invert-mask' };
  }
  if (mod && shiftKey && lower === 'j') {
    return { handled: true, action: 'cut-selection-layer' };
  }
  if (mod && !shiftKey && lower === 'j') {
    return { handled: true, action: 'copy-selection-layer' };
  }
  if (mod && !shiftKey && key === ']') {
    return { handled: true, action: 'arrange-forward' };
  }
  if (mod && !shiftKey && key === '[') {
    return { handled: true, action: 'arrange-backward' };
  }
  if (mod && altKey && !shiftKey && lower === 'r') {
    return { handled: true, action: 'select-and-mask' };
  }
  if (mod && lower === 'r') {
    return { handled: true, action: 'toggle-rulers' };
  }
  if (mod && (key === '=' || key === '+')) {
    return { handled: true, action: 'zoom-in' };
  }
  if (mod && key === '-') {
    return { handled: true, action: 'zoom-out' };
  }
  if (mod && key === '0') {
    return { handled: true, action: 'zoom-reset' };
  }
  if (mod && key === 'Backspace') {
    return { handled: true, action: 'fill-background' };
  }

  if (!mod && altKey && key === 'Backspace') {
    return { handled: true, action: 'fill-foreground' };
  }
  if (!mod && altKey && !shiftKey && lower === 'l') {
    return { handled: true, action: 'tool', tool: 'polygonal-lasso' };
  }
  if (!mod && altKey && shiftKey && lower === 'f') {
    return { handled: true, action: 'open-filter-gallery' };
  }
  if (!mod && altKey && shiftKey) {
    if (code === 'Digit1' || key === '1' || key === '!') {
      return { handled: true, action: 'toggle-toolbar', toolbarId: 'tools' };
    }
    if (code === 'Digit2' || key === '2' || key === '@') {
      return { handled: true, action: 'toggle-toolbar', toolbarId: 'quick-actions' };
    }
    if (code === 'Digit3' || key === '3' || key === '#') {
      return { handled: true, action: 'toggle-toolbar', toolbarId: 'colors-mode' };
    }
    if (code === 'Digit4' || key === '4' || key === '$') {
      return { handled: true, action: 'toggle-toolbar', toolbarId: 'options' };
    }
    if (code === 'Digit5' || key === '5' || key === '%') {
      return { handled: true, action: 'toggle-toolbar', toolbarId: 'filmstrip' };
    }
    if (code === 'Digit6' || key === '6' || key === '^') {
      return { handled: true, action: 'toggle-toolbar', toolbarId: 'modify' };
    }
    if (code === 'Digit7' || key === '7' || key === '&') {
      return { handled: true, action: 'toggle-toolbar', toolbarId: 'annotation' };
    }
    if (code === 'Digit8' || key === '8' || key === '*') {
      return { handled: true, action: 'toggle-toolbar', toolbarId: 'standard' };
    }
    if (code === 'Digit9' || key === '9' || key === '(') {
      return { handled: true, action: 'toggle-toolbar', toolbarId: 'ribbon' };
    }
    if (code === 'Digit0' || key === '0' || key === ')') {
      return { handled: true, action: 'reset-all-toolbars' };
    }
    if (code === 'KeyL' || lower === 'l') {
      return { handled: true, action: 'toggle-all-toolbars-lock' };
    }
  }

  if (!mod && !altKey) {
    if (!shiftKey && (key === 'Delete' || key === 'Backspace')) {
      return { handled: true, action: 'clear-selection-pixels' };
    }
    if (key === '?' || (shiftKey && key === '/')) {
      return { handled: true, action: 'shortcuts-help' };
    }
    if (key === '\\') {
      return { handled: true, action: 'toggle-split' };
    }
    if (key === 'Escape') {
      return { handled: true, action: 'escape' };
    }
    if (key === '[') {
      return { handled: true, action: 'brush-smaller' };
    }
    if (key === ']') {
      return { handled: true, action: 'brush-larger' };
    }
    if (shiftKey && key === 'Backspace') {
      return { handled: true, action: 'reset-all' };
    }

    // Shift + Letter transform, crop, measure & filter actions
    if (shiftKey && lower === 'm') {
      return { handled: true, action: 'tool', tool: 'elliptical-marquee' };
    }
    if (shiftKey && lower === 'y') {
      return { handled: true, action: 'tool', tool: 'smudge' };
    }
    if (shiftKey && lower === 'c') {
      return { handled: true, action: 'tool', tool: 'perspective-crop' };
    }
    if (shiftKey && lower === 'i') {
      return { handled: true, action: 'tool', tool: 'ruler' };
    }
    if (shiftKey && lower === 'r') {
      return { handled: true, action: 'rotate-cw' };
    }
    if (shiftKey && lower === 'l') {
      return { handled: true, action: 'rotate-ccw' };
    }
    if (shiftKey && lower === 'h') {
      return { handled: true, action: 'flip-h' };
    }
    if (shiftKey && lower === 'v') {
      return { handled: true, action: 'flip-v' };
    }
    if (shiftKey && lower === 'a') {
      return { handled: true, action: 'auto-crop' };
    }
    if (shiftKey && lower === 'x') {
      return { handled: true, action: 'reset-crop-transform' };
    }
    if (shiftKey && lower === 'f') {
      return { handled: true, action: 'filter-prev' };
    }
    if (shiftKey && lower === 's') {
      return { handled: true, action: 'cycle-screen-mode' };
    }
    if (shiftKey && lower === 'b') {
      return { handled: true, action: 'cycle-tool-slot', cycleSlotId: 'brush' };
    }
    if (shiftKey && lower === 'o') {
      return { handled: true, action: 'cycle-tool-slot', cycleSlotId: 'dodge-burn' };
    }
    if (shiftKey && lower === 'e') {
      return { handled: true, action: 'cycle-tool-slot', cycleSlotId: 'eraser' };
    }
    if (shiftKey && lower === 'g') {
      return { handled: true, action: 'cycle-tool-slot', cycleSlotId: 'fill' };
    }
    if (shiftKey && lower === 'w') {
      return { handled: true, action: 'cycle-tool-slot', cycleSlotId: 'smart-select' };
    }
    if (shiftKey && lower === 'j') {
      return { handled: true, action: 'cycle-tool-slot', cycleSlotId: 'healing' };
    }
    if (shiftKey && lower === 'p') {
      return { handled: true, action: 'cycle-tool-slot', cycleSlotId: 'pen' };
    }
    if (shiftKey && lower === 't') {
      return { handled: true, action: 'cycle-tool-slot', cycleSlotId: 'type' };
    }

    // Single-key swatches, quick mask, filters & tools
    if (!shiftKey && lower === 'x') {
      return { handled: true, action: 'swap-colors' };
    }
    if (!shiftKey && lower === 'd') {
      return { handled: true, action: 'reset-colors' };
    }
    if (!shiftKey && lower === 'q') {
      return { handled: true, action: 'toggle-quick-mask' };
    }
    if (!shiftKey && lower === 'a') {
      return { handled: true, action: 'auto-enhance' };
    }
    if (!shiftKey && lower === 'f') {
      return { handled: true, action: 'filter-next' };
    }
    if (!shiftKey && key >= '1' && key <= '5') {
      return { handled: true, action: 'quick-filter', quickPresetIndex: Number(key) - 1 };
    }
    if (!shiftKey && key === '0') {
      return { handled: true, action: 'clear-filter' };
    }
    if (!shiftKey && TOOL_SHORTCUT_MAP[lower]) {
      return { handled: true, action: 'tool', tool: TOOL_SHORTCUT_MAP[lower] };
    }
    if (key === 'Enter') {
      return { handled: true, action: 'apply-crop' };
    }
    if (key === 'ArrowLeft' || key === 'ArrowRight' || key === 'ArrowUp' || key === 'ArrowDown') {
      const step = shiftKey ? 0.025 : 0.008;
      return {
        handled: true,
        action: 'nudge-layer',
        nudgeDelta: {
          dx: key === 'ArrowLeft' ? -step : key === 'ArrowRight' ? step : 0,
          dy: key === 'ArrowUp' ? -step : key === 'ArrowDown' ? step : 0,
        },
      };
    }
  }

  return { handled: false };
}

export const GlobalShortcuts: React.FC = () => {
  const {
    activeDoc,
    allPresets,
    applyPreset,
    runAutoEnhance,
    runAutoCropAnalysis,
    applyCropRect,
    updateTransform,
    resetAllEdits,
    undo,
    redo,
    canUndo,
    canRedo,
    saveCurrentProject,
    exportModalOpen,
    setExportModalOpen,
    printModalOpen,
    setPrintModalOpen,
    batchModalOpen,
    setBatchModalOpen,
    newDocModalOpen,
    setNewDocModalOpen,
    imageSizeModalOpen,
    setImageSizeModalOpen,
    resolutionModalOpen,
    setResolutionModalOpen,
    canvasSizeModalOpen,
    setCanvasSizeModalOpen,
    liquifyModalOpen,
    setLiquifyModalOpen,
    selectAndMaskModalOpen,
    setSelectAndMaskModalOpen,
    settingsModalOpen,
    setSettingsModalOpen,
    cameraModalOpen,
    setCameraModalOpen,
    freeTransformActive,
    setFreeTransformActive,
    isPaintingMask,
    setIsPaintingMask,
    clonePickMode,
    setClonePickMode,
    invertActiveSelection,
    invertLayerMask,
    copySelectionToClipboard,
    cutSelectionToClipboard,
    pasteClipboard,
    clearSelectionPixels,
    copySelectionToLayer,
    cutSelectionToLayer,
    fillSelectionArea,
    brushColor,
    backgroundColor,
    showRulers,
    setShowRulers,
    swapFgBgColors,
    resetFgBgColors,
    quickMaskMode,
    setQuickMaskMode,
    screenMode,
    setScreenMode,
    zoom,
    setZoom,
    setPan,
    comparisonMode,
    setComparisonMode,
    selection,
    setSelection,
    reselectLastSelection,
    stampVisibleLayer,
    arrangeActiveLayer,
    workflowModalType,
    setWorkflowModalType,
    aboutModalOpen,
    setAboutModalOpen,
    shortcutsModalOpen,
    setShortcutsModalOpen,
    brushSize,
    setBrushSize,
    activeTool,
    setActiveTool,
    dodgeBurnMode,
    setDodgeBurnMode,
    selectedLayerIds,
    updateLayerProps,
    toggleToolbarVisibility,
    toggleAllToolbarsLock,
    resetAllToolbars,
    showToast,
  } = useEditor();

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      const isInput = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || Boolean(target?.isContentEditable);

      // Allow Escape even inside search inputs (e.g. closing ShortcutsModal)
      if (isInput && e.key !== 'Escape') {
        return;
      }

      const match = resolveKeyboardShortcut({
        key: e.key,
        code: e.code,
        ctrlKey: e.ctrlKey,
        metaKey: e.metaKey,
        shiftKey: e.shiftKey,
        altKey: e.altKey,
      });

      if (!match.handled) return;
      if (match.action === 'apply-crop' && activeTool !== 'crop' && activeTool !== 'perspective-crop') {
        return;
      }
      if (
        match.action === 'nudge-layer' &&
        activeTool !== 'move' &&
        !(isSelectionTool(activeTool) && selection)
      ) {
        return;
      }
      if (match.action === 'clear-selection-pixels' && !selection && (!activeDoc || activeDoc.layers.length <= 1)) {
        return;
      }
      if (tag === 'BUTTON' && match.action === 'apply-crop') {
        return;
      }
      e.preventDefault();

      const tr = { ...DEFAULT_TRANSFORM, ...(activeDoc?.transform ?? {}) };

      switch (match.action) {
        case 'undo':
          if (canUndo) {
            undo();
          }
          break;
        case 'redo':
          if (canRedo) {
            redo();
          }
          break;
        case 'copy':
          void copySelectionToClipboard(false);
          break;
        case 'copy-merged':
          void copySelectionToClipboard(true);
          break;
        case 'cut':
          void cutSelectionToClipboard();
          break;
        case 'paste':
          void pasteClipboard({ inPlace: false });
          break;
        case 'paste-in-place':
          void pasteClipboard({ inPlace: true });
          break;
        case 'clear-selection-pixels':
          void clearSelectionPixels();
          break;
        case 'fill-foreground':
          void fillSelectionArea(brushColor);
          break;
        case 'fill-background':
          void fillSelectionArea(backgroundColor);
          break;
        case 'reset-all':
          if (activeDoc) {
            resetAllEdits();
          }
          break;
        case 'open-file':
          openUniversalOpenDialog('document');
          break;
        case 'export':
          setExportModalOpen(true);
          break;
        case 'print':
          setPrintModalOpen(true);
          break;
        case 'save':
          saveCurrentProject();
          break;
        case 'save-as-psd':
          window.dispatchEvent(new CustomEvent('photomaster-save-psd'));
          break;
        case 'toggle-layers-panel':
          window.dispatchEvent(new CustomEvent('photomaster-toggle-layers'));
          break;
        case 'toggle-actions-panel':
          window.dispatchEvent(new CustomEvent('photomaster-toggle-actions'));
          break;
        case 'open-levels':
          window.dispatchEvent(new CustomEvent('photomaster-open-adjustment', { detail: 'levels' }));
          break;
        case 'open-curves':
          window.dispatchEvent(new CustomEvent('photomaster-open-adjustment', { detail: 'curves' }));
          break;
        case 'open-hue-sat':
          window.dispatchEvent(new CustomEvent('photomaster-open-adjustment', { detail: 'hue-sat' }));
          break;
        case 'open-camera-raw':
          window.dispatchEvent(new CustomEvent('photomaster-open-filter', { detail: 'camera-raw' }));
          break;
        case 'open-filter-gallery':
          window.dispatchEvent(new CustomEvent('photomaster-open-filter-gallery'));
          break;
        case 'open-liquify':
          setLiquifyModalOpen(true);
          break;
        case 'new-document':
          setNewDocModalOpen(true);
          break;
        case 'free-transform':
          setFreeTransformActive(!freeTransformActive);
          showToast(!freeTransformActive ? 'Free Transform enabled' : 'Free Transform exited');
          break;
        case 'select-all':
          setSelection({ x: 0, y: 0, width: 1, height: 1, shape: 'rect' });
          showToast('Selected entire canvas');
          break;
        case 'deselect':
          setSelection(null);
          break;
        case 'reselect':
          reselectLastSelection();
          break;
        case 'invert-selection':
          invertActiveSelection();
          break;
        case 'invert-mask':
          invertLayerMask();
          break;
        case 'select-and-mask':
          setSelectAndMaskModalOpen(true);
          break;
        case 'copy-selection-layer':
          void copySelectionToLayer();
          break;
        case 'stamp-visible':
          void stampVisibleLayer();
          break;
        case 'arrange-forward':
          arrangeActiveLayer('forward');
          break;
        case 'arrange-backward':
          arrangeActiveLayer('backward');
          break;
        case 'cut-selection-layer':
          void cutSelectionToLayer();
          break;
        case 'toggle-rulers':
          setShowRulers(!showRulers);
          break;
        case 'swap-colors':
          swapFgBgColors();
          break;
        case 'reset-colors':
          resetFgBgColors();
          break;
        case 'toggle-quick-mask':
          setQuickMaskMode(!quickMaskMode);
          showToast(!quickMaskMode ? 'Quick Mask enabled' : 'Quick Mask exited');
          break;
        case 'cycle-screen-mode': {
          const nextMode =
            screenMode === 'standard'
              ? 'fullscreen-menus'
              : screenMode === 'fullscreen-menus'
                ? 'fullscreen'
                : 'standard';
          setScreenMode(nextMode);
          showToast(`Screen Mode: ${nextMode}`);
          break;
        }
        case 'zoom-in':
          setZoom(clampZoomLevel(zoom * 1.2));
          break;
        case 'zoom-out':
          setZoom(clampZoomLevel(zoom / 1.2));
          break;
        case 'zoom-reset':
          setZoom(1);
          setPan({ x: 0, y: 0 });
          break;
        case 'toggle-split':
          setComparisonMode(comparisonMode === 'split' ? 'none' : 'split');
          break;
        case 'shortcuts-help':
          setShortcutsModalOpen(!shortcutsModalOpen);
          break;
        case 'escape': {
          const cancelEvt = new CustomEvent<{ cancelled: string[] }>('photomaster-cancel-command', {
            detail: { cancelled: [] },
          });
          window.dispatchEvent(cancelEvt);
          const cancelled = [...cancelEvt.detail.cancelled];

          if (exportModalOpen) { setExportModalOpen(false); cancelled.push('Export'); }
          if (printModalOpen) { setPrintModalOpen(false); cancelled.push('Print Studio'); }
          if (batchModalOpen) { setBatchModalOpen(false); cancelled.push('Batch'); }
          if (newDocModalOpen) { setNewDocModalOpen(false); cancelled.push('New Doc'); }
          if (imageSizeModalOpen) { setImageSizeModalOpen(false); cancelled.push('Image Size'); }
          if (resolutionModalOpen) { setResolutionModalOpen(false); cancelled.push('Resolution Studio'); }
          if (canvasSizeModalOpen) { setCanvasSizeModalOpen(false); cancelled.push('Canvas Size'); }
          if (liquifyModalOpen) { setLiquifyModalOpen(false); cancelled.push('Liquify'); }
          if (selectAndMaskModalOpen) { setSelectAndMaskModalOpen(false); cancelled.push('Select & Mask'); }
          if (settingsModalOpen) { setSettingsModalOpen(false); cancelled.push('Settings'); }
          if (cameraModalOpen) { setCameraModalOpen(false); cancelled.push('Camera'); }
          if (workflowModalType) { setWorkflowModalType(null); cancelled.push('Workflow'); }
          if (aboutModalOpen) { setAboutModalOpen(false); cancelled.push('About'); }
          if (shortcutsModalOpen) { setShortcutsModalOpen(false); cancelled.push('Shortcuts'); }

          if (isPaintingMask) { setIsPaintingMask(false); cancelled.push('Mask Paint'); }
          if (clonePickMode) { setClonePickMode(false); cancelled.push('Clone Source'); }
          if (freeTransformActive) { setFreeTransformActive(false); cancelled.push('Free Transform'); }
          if (quickMaskMode) { setQuickMaskMode(false); cancelled.push('Quick Mask'); }
          const closedTransientOverlay =
            cancelled.includes('Context Menu') ||
            cancelled.includes('Active Stroke') ||
            cancelled.includes('Polygonal Lasso') ||
            cancelled.includes('Pen Path');
          if (selection && !closedTransientOverlay) { setSelection(null); cancelled.push('Selection'); }
          if (comparisonMode === 'fullscreen') { setComparisonMode('none'); cancelled.push('Fullscreen Compare'); }
          if (screenMode === 'fullscreen') { setScreenMode('standard'); cancelled.push('Full Screen'); }

          if (cancelled.length > 0) {
            showToast(`Closed: ${cancelled.slice(0, 3).join(', ')}`);
          } else if (activeTool !== 'move') {
            setActiveTool('move');
            showToast('Exited tool — Move Tool (V)');
          }
          break;
        }
        case 'brush-smaller':
          setBrushSize(Math.max(2, brushSize - 4));
          break;
        case 'brush-larger':
          setBrushSize(Math.min(100, brushSize + 4));
          break;
        case 'rotate-cw': {
          const nextRot = ((tr.rotation90 + 90) % 360) as 0 | 90 | 180 | 270;
          updateTransform({ rotation90: nextRot }, 'Rotate +90°');
          showToast(`Rotated +90° (${nextRot}°)`);
          break;
        }
        case 'rotate-ccw': {
          const nextRot = ((tr.rotation90 + 270) % 360) as 0 | 90 | 180 | 270;
          updateTransform({ rotation90: nextRot }, 'Rotate -90°');
          showToast(`Rotated -90° (${nextRot}°)`);
          break;
        }
        case 'flip-h':
          updateTransform({ flipH: !tr.flipH }, 'Flip Horizontal');
          showToast(!tr.flipH ? 'Flipped Horizontal' : 'Restored Horizontal Orientation');
          break;
        case 'flip-v':
          updateTransform({ flipV: !tr.flipV }, 'Flip Vertical');
          showToast(!tr.flipV ? 'Flipped Vertical' : 'Restored Vertical Orientation');
          break;
        case 'auto-crop':
          runAutoCropAnalysis().then((suggestions) => {
            if (suggestions.length > 0) {
              showToast(`Auto-Crop ready: ${suggestions[0].aspectRatio} (${suggestions[0].platformHint})`);
            }
          });
          break;
        case 'reset-crop-transform':
          applyCropRect(null);
          updateTransform({ ...DEFAULT_TRANSFORM }, 'Reset Crop & Transform');
          showToast('Reset Crop & Transform');
          break;
        case 'auto-enhance':
          runAutoEnhance('balanced');
          break;
        case 'filter-next':
        case 'filter-prev': {
          if (allPresets.length === 0) break;
          const currentIdx = activeDoc?.activePresetId
            ? allPresets.findIndex((p) => p.id === activeDoc.activePresetId)
            : -1;
          const delta = match.action === 'filter-next' ? 1 : -1;
          const nextIdx =
            currentIdx === -1
              ? match.action === 'filter-next'
                ? 0
                : allPresets.length - 1
              : (currentIdx + delta + allPresets.length) % allPresets.length;
          const nextPreset = allPresets[nextIdx];
          if (nextPreset) {
            applyPreset(nextPreset.id, 100);
            showToast(`Filter: ${nextPreset.name}`);
          }
          break;
        }
        case 'quick-filter': {
          const idx = match.quickPresetIndex ?? 0;
          const preferredId = QUICK_FILTER_PRESET_IDS[idx];
          const picked =
            allPresets.find((p) => p.id === preferredId) ?? allPresets[idx % Math.max(1, allPresets.length)];
          if (picked) {
            applyPreset(picked.id, 100);
            showToast(`Quick Filter ${idx + 1}: ${picked.name}`);
          }
          break;
        }
        case 'clear-filter':
          applyPreset(null);
          showToast('Filter cleared');
          break;
        case 'tool':
          if (match.tool) setActiveTool(match.tool);
          break;
        case 'cycle-tool-slot': {
          if (!match.cycleSlotId) break;
          const next = getNextToolInSlot(match.cycleSlotId, activeTool, dodgeBurnMode);
          if (next) {
            if (next.dodgeBurnMode) setDodgeBurnMode(next.dodgeBurnMode);
            setActiveTool(next.toolId);
            showToast(next.label);
          }
          break;
        }
        case 'toggle-toolbar':
          if (match.toolbarId) toggleToolbarVisibility(match.toolbarId);
          break;
        case 'toggle-all-toolbars-lock':
          toggleAllToolbarsLock();
          break;
        case 'reset-all-toolbars':
          resetAllToolbars();
          break;
        case 'apply-crop':
          if (activeTool === 'crop' || activeTool === 'perspective-crop') {
            window.dispatchEvent(new CustomEvent('photomaster-apply-crop'));
          }
          break;
        case 'nudge-layer':
          if (activeDoc && isSelectionTool(activeTool) && selection && match.nudgeDelta) {
            setSelection(translateSelectionRect(selection, match.nudgeDelta.dx, match.nudgeDelta.dy));
            break;
          }
          if (activeDoc && activeTool === 'move' && match.nudgeDelta) {
            const ids = selectedLayerIds.length > 0 ? selectedLayerIds : [activeDoc.selectedLayerId];
            for (const lid of ids) {
              const sel = activeDoc.layers.find((l) => l.id === lid);
              if (
                sel &&
                !sel.locked &&
                !sel.lockFlags?.all &&
                !sel.lockFlags?.position &&
                (sel.type === 'text' ||
                  sel.type === 'shape' ||
                  sel.type === 'image' ||
                  sel.type === 'paint')
              ) {
                const defaultOrigin = sel.type === 'image' || sel.type === 'paint' ? 0 : 0.5;
                updateLayerProps(
                  sel.id,
                  {
                    x: Math.max(-0.5, Math.min(0.98, (sel.x ?? defaultOrigin) + match.nudgeDelta.dx)),
                    y: Math.max(-0.5, Math.min(0.98, (sel.y ?? defaultOrigin) + match.nudgeDelta.dy)),
                  },
                  true
                );
              }
            }
          }
          break;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    aboutModalOpen,
    activeDoc,
    activeTool,
    allPresets,
    applyCropRect,
    applyPreset,
    backgroundColor,
    batchModalOpen,
    brushColor,
    brushSize,
    cameraModalOpen,
    canRedo,
    canUndo,
    canvasSizeModalOpen,
    clearSelectionPixels,
    clonePickMode,
    comparisonMode,
    copySelectionToClipboard,
    copySelectionToLayer,
    cutSelectionToClipboard,
    cutSelectionToLayer,
    exportModalOpen,
    fillSelectionArea,
    freeTransformActive,
    imageSizeModalOpen,
    invertActiveSelection,
    invertLayerMask,
    isPaintingMask,
    liquifyModalOpen,
    newDocModalOpen,
    pasteClipboard,
    printModalOpen,
    quickMaskMode,
    redo,
    arrangeActiveLayer,
    reselectLastSelection,
    stampVisibleLayer,
    resetAllEdits,
    resetFgBgColors,
    resolutionModalOpen,
    runAutoCropAnalysis,
    runAutoEnhance,
    saveCurrentProject,
    screenMode,
    selectAndMaskModalOpen,
    selectedLayerIds,
    selection,
    setAboutModalOpen,
    setActiveTool,
    dodgeBurnMode,
    setDodgeBurnMode,
    setBatchModalOpen,
    setBrushSize,
    setCameraModalOpen,
    setCanvasSizeModalOpen,
    setClonePickMode,
    setComparisonMode,
    setExportModalOpen,
    setPrintModalOpen,
    setFreeTransformActive,
    setImageSizeModalOpen,
    setResolutionModalOpen,
    setIsPaintingMask,
    setLiquifyModalOpen,
    setNewDocModalOpen,
    setPan,
    setQuickMaskMode,
    setScreenMode,
    setSelectAndMaskModalOpen,
    setSelection,
    setSettingsModalOpen,
    setShortcutsModalOpen,
    setShowRulers,
    setWorkflowModalType,
    setZoom,
    settingsModalOpen,
    shortcutsModalOpen,
    showRulers,
    showToast,
    swapFgBgColors,
    toggleAllToolbarsLock,
    toggleToolbarVisibility,
    resetAllToolbars,
    undo,
    updateLayerProps,
    updateTransform,
    workflowModalType,
    zoom,
  ]);

  return null;
};
