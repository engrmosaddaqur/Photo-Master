import React, { useEffect } from 'react';
import { useEditor } from '../state/EditorContext';
import { ToolId } from '../types/editor';

export interface ShortcutDefinition {
  id: string;
  keys: string[];
  action: string;
  description: string;
  category: 'Editing & History' | 'Canvas & Brush' | 'Selection & Crop' | 'Paint, Retouch & Vector';
}

export const KEYBOARD_SHORTCUTS: ShortcutDefinition[] = [
  { id: 'undo', keys: ['Ctrl / Cmd', 'Z'], action: 'Undo', description: 'Step backward one action in session history', category: 'Editing & History' },
  { id: 'redo-shift', keys: ['Ctrl / Cmd', 'Shift', 'Z'], action: 'Redo', description: 'Step forward one action in session history', category: 'Editing & History' },
  { id: 'redo-y', keys: ['Ctrl / Cmd', 'Y'], action: 'Redo (Alt)', description: 'Alternative redo shortcut', category: 'Editing & History' },
  { id: 'save', keys: ['Ctrl / Cmd', 'S'], action: 'Save Project', description: 'Save current document locally with layers & presets', category: 'Editing & History' },
  { id: 'export', keys: ['Ctrl / Cmd', 'E'], action: 'Export Photograph', description: 'Open Export modal (JPG, PNG, WebP, TIFF, BMP, PDF)', category: 'Editing & History' },
  { id: 'split', keys: ['\\'], action: 'Toggle Before/After Split', description: 'Compare original vs. edited photo side by side', category: 'Editing & History' },
  { id: 'escape', keys: ['Esc'], action: 'Deselect / Close Overlay', description: 'Clear active selection or dismiss open modal', category: 'Editing & History' },

  { id: 'shortcuts', keys: ['?'], action: 'Keyboard Shortcuts', description: 'Open this searchable keyboard shortcuts overlay', category: 'Canvas & Brush' },
  { id: 'zoom-in', keys: ['Ctrl / Cmd', '+'], action: 'Zoom In', description: 'Increase canvas zoom by 25%', category: 'Canvas & Brush' },
  { id: 'zoom-out', keys: ['Ctrl / Cmd', '-'], action: 'Zoom Out', description: 'Decrease canvas zoom by 25%', category: 'Canvas & Brush' },
  { id: 'zoom-reset', keys: ['Ctrl / Cmd', '0'], action: 'Fit 100% / Reset Pan', description: 'Reset canvas zoom to 100% and center view', category: 'Canvas & Brush' },
  { id: 'brush-dec', keys: ['['], action: 'Decrease Brush Size', description: 'Reduce active brush or eraser diameter', category: 'Canvas & Brush' },
  { id: 'brush-inc', keys: [']'], action: 'Increase Brush Size', description: 'Increase active brush or eraser diameter', category: 'Canvas & Brush' },

  { id: 'tool-move', keys: ['V'], action: 'Move Tool', description: 'Reposition text and shape layers on canvas', category: 'Selection & Crop' },
  { id: 'tool-marquee', keys: ['M'], action: 'Marquee Select', description: 'Draw rectangular selection region', category: 'Selection & Crop' },
  { id: 'tool-lasso', keys: ['L'], action: 'Lasso Select', description: 'Draw freehand selection path', category: 'Selection & Crop' },
  { id: 'tool-wand', keys: ['W'], action: 'Magic Wand', description: 'Tolerance-based flood selection on click', category: 'Selection & Crop' },
  { id: 'tool-crop', keys: ['C'], action: 'Crop Tool', description: 'Crop frame or run Auto-Crop suggestions', category: 'Selection & Crop' },
  { id: 'tool-pcrop', keys: ['Shift', 'C'], action: 'Perspective Crop', description: 'Aspect-locked perspective crop framing', category: 'Selection & Crop' },

  { id: 'tool-brush', keys: ['B'], action: 'Brush Tool', description: 'Paint smooth strokes onto a Paint layer', category: 'Paint, Retouch & Vector' },
  { id: 'tool-pencil', keys: ['N'], action: 'Pencil Tool', description: 'Draw crisp hard-edged strokes', category: 'Paint, Retouch & Vector' },
  { id: 'tool-eraser', keys: ['E'], action: 'Eraser Tool', description: 'Erase pixels to transparency on active layer', category: 'Paint, Retouch & Vector' },
  { id: 'tool-clone', keys: ['S'], action: 'Clone Stamp', description: 'Alt+Click to sample pixels, drag to clone', category: 'Paint, Retouch & Vector' },
  { id: 'tool-heal', keys: ['J'], action: 'Healing Brush', description: 'Blend local tone to remove blemishes', category: 'Paint, Retouch & Vector' },
  { id: 'tool-retouch', keys: ['R'], action: 'Retouch Soften', description: 'Softly smooth and brighten skin or surfaces', category: 'Paint, Retouch & Vector' },
  { id: 'tool-gradient', keys: ['G'], action: 'Gradient Fill', description: 'Drag directional linear gradient fill', category: 'Paint, Retouch & Vector' },
  { id: 'tool-bucket', keys: ['K'], action: 'Paint Bucket', description: 'Flood fill contiguous color region on click', category: 'Paint, Retouch & Vector' },
  { id: 'tool-pen', keys: ['P'], action: 'Pen Path', description: 'Draw crisp vector anchor stroke layer', category: 'Paint, Retouch & Vector' },
  { id: 'tool-shape', keys: ['U'], action: 'Shape Tool', description: 'Drag rectangle, rounded, circle, or line shape', category: 'Paint, Retouch & Vector' },
  { id: 'tool-text', keys: ['T'], action: 'Text Tool', description: 'Click anywhere on canvas to add editable typography', category: 'Paint, Retouch & Vector' },
  { id: 'tool-hand', keys: ['H'], action: 'Hand Pan', description: 'Drag to pan around zoomed canvas', category: 'Paint, Retouch & Vector' },
  { id: 'tool-zoom', keys: ['Z'], action: 'Zoom Tool', description: 'Click to zoom in, Alt+Click to zoom out', category: 'Paint, Retouch & Vector' },
];

export const TOOL_SHORTCUT_MAP: Record<string, ToolId> = {
  v: 'move',
  m: 'marquee',
  l: 'lasso',
  w: 'magic-wand',
  c: 'crop',
  b: 'brush',
  n: 'pencil',
  e: 'eraser',
  s: 'clone-stamp',
  j: 'healing',
  r: 'retouch',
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
    | 'export'
    | 'save'
    | 'zoom-in'
    | 'zoom-out'
    | 'zoom-reset'
    | 'toggle-split'
    | 'escape'
    | 'brush-smaller'
    | 'brush-larger'
    | 'shortcuts-help'
    | 'tool';
  tool?: ToolId;
}

export function resolveKeyboardShortcut(params: {
  key: string;
  ctrlKey: boolean;
  metaKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
}): ShortcutMatchResult {
  const { key, ctrlKey, metaKey, shiftKey, altKey } = params;
  const mod = ctrlKey || metaKey;
  const lower = key.toLowerCase();

  if (mod && lower === 'z') {
    return { handled: true, action: shiftKey ? 'redo' : 'undo' };
  }
  if (mod && lower === 'y') {
    return { handled: true, action: 'redo' };
  }
  if (mod && lower === 'e') {
    return { handled: true, action: 'export' };
  }
  if (mod && lower === 's') {
    return { handled: true, action: 'save' };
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

  if (!mod && !altKey) {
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
    if (shiftKey && lower === 'c') {
      return { handled: true, action: 'tool', tool: 'perspective-crop' };
    }
    if (!shiftKey && TOOL_SHORTCUT_MAP[lower]) {
      return { handled: true, action: 'tool', tool: TOOL_SHORTCUT_MAP[lower] };
    }
  }

  return { handled: false };
}

export const GlobalShortcuts: React.FC = () => {
  const {
    undo,
    redo,
    canUndo,
    canRedo,
    saveCurrentProject,
    setExportModalOpen,
    zoom,
    setZoom,
    setPan,
    comparisonMode,
    setComparisonMode,
    setSelection,
    setWorkflowModalType,
    setAboutModalOpen,
    shortcutsModalOpen,
    setShortcutsModalOpen,
    brushSize,
    setBrushSize,
    setActiveTool,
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
        ctrlKey: e.ctrlKey,
        metaKey: e.metaKey,
        shiftKey: e.shiftKey,
        altKey: e.altKey,
      });

      if (!match.handled) return;
      e.preventDefault();

      switch (match.action) {
        case 'undo':
          if (canUndo) {
            undo();
            showToast('Undo');
          }
          break;
        case 'redo':
          if (canRedo) {
            redo();
            showToast('Redo');
          }
          break;
        case 'export':
          setExportModalOpen(true);
          break;
        case 'save':
          saveCurrentProject();
          break;
        case 'zoom-in':
          setZoom(Math.min(4, Number((zoom + 0.25).toFixed(2))));
          break;
        case 'zoom-out':
          setZoom(Math.max(0.25, Number((zoom - 0.25).toFixed(2))));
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
        case 'escape':
          setSelection(null);
          setExportModalOpen(false);
          setWorkflowModalType(null);
          setAboutModalOpen(false);
          setShortcutsModalOpen(false);
          if (comparisonMode === 'fullscreen') setComparisonMode('none');
          break;
        case 'brush-smaller':
          setBrushSize(Math.max(2, brushSize - 4));
          break;
        case 'brush-larger':
          setBrushSize(Math.min(100, brushSize + 4));
          break;
        case 'tool':
          if (match.tool) setActiveTool(match.tool);
          break;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    brushSize,
    canRedo,
    canUndo,
    comparisonMode,
    redo,
    saveCurrentProject,
    setAboutModalOpen,
    setActiveTool,
    setBrushSize,
    setComparisonMode,
    setExportModalOpen,
    setPan,
    setSelection,
    setShortcutsModalOpen,
    setWorkflowModalType,
    setZoom,
    shortcutsModalOpen,
    showToast,
    undo,
    zoom,
  ]);

  return null;
};
