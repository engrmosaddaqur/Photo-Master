// @vitest-environment jsdom
import React, { useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { EditorProvider, useEditor } from '../state/EditorContext';
import { ToolId } from '../types/editor';
import { ToolOptionsBarBody } from '../workspace/ToolOptionsToolbar';
import { CanvasErrorBoundary } from '../components/CanvasErrorBoundary';
import {
  CUSTOM_SHORTCUTS_STORAGE_KEY,
  findShortcutConflict,
  formatComboFromKeyboardEvent,
  loadCustomShortcuts,
  resetAllCustomShortcuts,
  resetCustomShortcut,
  saveCustomShortcut,
} from '../services/shortcutCustomizer';
import {
  computeParagraphMetrics,
  computeTextOnPathLayout,
  detectTextScript,
  isRtlScript,
  splitGraphemes,
} from '../services/typographyEngine';
import {
  getLocalInferenceStatus,
  registerExternalMattingBackend,
  tryRegisterOnnxRuntimeSession,
} from '../services/localNeuralModels';
import { CanvasStage } from '../components/CanvasStage';
import {
  applyRedEyeCorrectionRgba,
  computeNormalizedFloodSelection,
  cycleActiveToolInSlot,
  getAllCatalogToolIds,
  getUniversalToolCursor,
  getUniversalToolCursorStyle,
  installGlobalMiddlePanCursor,
  PAN_CURSOR_GRABBING,
  PAN_CURSOR_OPEN,
  shouldShowBrushCursorRing,
} from '../workspace/universalToolSystem';

const ALL_63_TOOL_IDS: ToolId[] = [
  'move',
  'artboard',
  'marquee',
  'elliptical-marquee',
  'single-row-marquee',
  'single-column-marquee',
  'lasso',
  'polygonal-lasso',
  'magnetic-lasso',
  'quick-selection',
  'object-select',
  'magic-wand',
  'crop',
  'perspective-crop',
  'slice',
  'slice-select',
  'frame',
  'eyedropper',
  'color-sampler',
  'ruler',
  'note',
  'count',
  'remove-tool',
  'healing',
  'healing-brush',
  'patch',
  'content-aware-move',
  'red-eye',
  'brush',
  'pencil',
  'color-replacement',
  'mixer-brush',
  'adjustment-brush',
  'clone-stamp',
  'pattern-stamp',
  'history-brush',
  'art-history-brush',
  'eraser',
  'background-eraser',
  'magic-eraser',
  'gradient',
  'paint-bucket',
  'pattern-drop',
  'dodge-burn',
  'retouch',
  'sharpen',
  'smudge',
  'pen',
  'freeform-pen',
  'curvature-pen',
  'add-anchor',
  'delete-anchor',
  'convert-point',
  'text',
  'vertical-text',
  'text-mask',
  'vertical-text-mask',
  'path-select',
  'direct-select',
  'shape',
  'hand',
  'rotate-view',
  'zoom',
];

const ToolSwitcherHarness: React.FC = () => {
  const { setActiveTool, activeTool } = useEditor();
  return (
    <div>
      <span data-testid="harness-active-tool">{activeTool}</span>
      <div data-testid="tool-options-container">
        <ToolOptionsBarBody />
      </div>
      {ALL_63_TOOL_IDS.map((id) => (
        <button key={id} type="button" data-testid={`select-${id}`} onClick={() => setActiveTool(id)}>
          {id}
        </button>
      ))}
    </div>
  );
};

const CanvasStageHarness: React.FC = () => {
  const { activeDoc, createNewDocument } = useEditor();
  React.useEffect(() => {
    if (!activeDoc) {
      createNewDocument('Test.pmd', 320, 240, 'white');
    }
  }, [activeDoc, createNewDocument]);
  if (!activeDoc) return null;
  return <CanvasStage />;
};

describe('Universal Dynamic Tools, Error Recovery & Pro Engines', () => {
  beforeEach(() => {
    localStorage.clear();
    registerExternalMattingBackend(null);
    HTMLCanvasElement.prototype.toDataURL = vi.fn(
      () => 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII='
    );
    // Minimal 2D canvas stub for JSDOM
    HTMLCanvasElement.prototype.getContext = vi.fn(() => ({
      save: vi.fn(),
      restore: vi.fn(),
      scale: vi.fn(),
      translate: vi.fn(),
      rotate: vi.fn(),
      clearRect: vi.fn(),
      fillRect: vi.fn(),
      strokeRect: vi.fn(),
      beginPath: vi.fn(),
      moveTo: vi.fn(),
      lineTo: vi.fn(),
      closePath: vi.fn(),
      stroke: vi.fn(),
      fill: vi.fn(),
      drawImage: vi.fn(),
      setTransform: vi.fn(),
      getImageData: vi.fn(() => ({ data: new Uint8ClampedArray(16), width: 2, height: 2 })),
      putImageData: vi.fn(),
      createLinearGradient: vi.fn(() => ({ addColorStop: vi.fn() })),
      createRadialGradient: vi.fn(() => ({ addColorStop: vi.fn() })),
      measureText: vi.fn(() => ({ width: 24 })),
      fillText: vi.fn(),
      strokeText: vi.fn(),
      arc: vi.fn(),
      rect: vi.fn(),
      clip: vi.fn(),
      setLineDash: vi.fn(),
      canvas: { width: 320, height: 240 },
    })) as unknown as typeof HTMLCanvasElement.prototype.getContext;
  });

  it('renders ToolOptionsBarBody cleanly for all 63 ToolIds with dedicated dynamic controls', () => {
    render(
      <EditorProvider>
        <ToolSwitcherHarness />
      </EditorProvider>
    );

    const container = screen.getByTestId('tool-options-container');
    expect(ALL_63_TOOL_IDS).toHaveLength(63);

    for (const toolId of ALL_63_TOOL_IDS) {
      fireEvent.click(screen.getByTestId(`select-${toolId}`));
      expect(screen.getByTestId('harness-active-tool').textContent).toBe(toolId);
      expect(container.textContent?.trim().length).toBeGreaterThan(0);
    }

    // Verify dedicated dynamic options for newly expanded Photoshop tool groups
    fireEvent.click(screen.getByTestId('select-slice'));
    expect(container.textContent).toMatch(/Grid|Export Slices/i);

    fireEvent.click(screen.getByTestId('select-frame'));
    expect(container.textContent).toMatch(/Add Frame|Frame/i);

    fireEvent.click(screen.getByTestId('select-ruler'));
    expect(container.textContent).toMatch(/Rulers|Snap|Unit/i);

    fireEvent.click(screen.getByTestId('select-note'));
    expect(container.textContent).toMatch(/Notes/i);

    fireEvent.click(screen.getByTestId('select-patch'));
    expect(container.textContent).toMatch(/Size|Opacity|Hardness/i);

    fireEvent.click(screen.getByTestId('select-red-eye'));
    expect(container.textContent).toMatch(/Size|Opacity/i);

    fireEvent.click(screen.getByTestId('select-content-aware-move'));
    expect(container.textContent).toMatch(/Size|Opacity/i);

    fireEvent.click(screen.getByTestId('select-rotate-view'));
    expect(container.textContent).toMatch(/-90°|\+90°|Reset/i);

    fireEvent.click(screen.getByTestId('select-hand'));
    expect(container.textContent).toMatch(/mouse wheel|Pan/i);
  });

  it('activates temporary Pan indicator when pressing mouse wheel (button === 1) on canvas stage', () => {
    render(
      <EditorProvider>
        <CanvasStageHarness />
      </EditorProvider>
    );

    const viewport = screen.getByTestId('canvas-stage-viewport');
    expect(screen.queryByTestId('middle-pan-indicator')).toBeNull();

    // PointerEvent polyfill check in jsdom: mouseDown/pointerDown with button: 1
    fireEvent.pointerDown(viewport, { button: 1, clientX: 100, clientY: 100, pointerId: 1 });
    expect(screen.getByTestId('middle-pan-indicator').textContent).toMatch(/Pan Active/i);

    fireEvent.pointerMove(window, { clientX: 150, clientY: 130, pointerId: 1 });
    fireEvent.pointerUp(window, { button: 1, clientX: 150, clientY: 130, pointerId: 1 });
    expect(screen.queryByTestId('middle-pan-indicator')).toBeNull();
  });

  it('catches child runtime error in CanvasErrorBoundary and recovers view cleanly', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});

    const FlakyChild: React.FC<{ shouldThrow: boolean }> = ({ shouldThrow }) => {
      if (shouldThrow) {
        throw new Error('Simulated WebGL context lost');
      }
      return <div data-testid="healthy-child">Canvas healthy</div>;
    };

    const RecoverableWrapper: React.FC = () => {
      const [broken, setBroken] = useState(true);
      return (
        <CanvasErrorBoundary label="Canvas Stage" compact onRecover={() => setBroken(false)}>
          <FlakyChild shouldThrow={broken} />
        </CanvasErrorBoundary>
      );
    };

    render(<RecoverableWrapper />);
    expect(screen.getByTestId('canvas-error-boundary')).toBeTruthy();
    expect(screen.getByText(/Simulated WebGL context lost/i)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Recover View/i }));
    expect(screen.getByTestId('healthy-child').textContent).toBe('Canvas healthy');
    spy.mockRestore();
  });

  it('persists custom shortcuts, detects conflicts, formats key combos, and resets cleanly', () => {
    expect(loadCustomShortcuts()).toEqual({});

    saveCustomShortcut('tool-brush', ['Ctrl / Cmd', 'Shift', 'B']);
    expect(JSON.parse(localStorage.getItem(CUSTOM_SHORTCUTS_STORAGE_KEY) || '{}')).toEqual({
      'tool-brush': ['Ctrl / Cmd', 'Shift', 'B'],
    });

    const base = [
      { id: 'tool-brush', action: 'Brush Tool', keys: ['B'] },
      { id: 'tool-eraser', action: 'Eraser Tool', keys: ['E'] },
    ];
    const conflict = findShortcutConflict('tool-eraser', ['Ctrl', 'Shift', 'B'], base);
    expect(conflict?.id).toBe('tool-brush');
    expect(findShortcutConflict('tool-eraser', ['Alt', 'E'], base)).toBeNull();

    expect(formatComboFromKeyboardEvent({ key: 'Control', ctrlKey: true })).toBeNull();
    expect(formatComboFromKeyboardEvent({ key: 'k', ctrlKey: true, shiftKey: true })).toEqual([
      'Ctrl / Cmd',
      'Shift',
      'K',
    ]);

    resetCustomShortcut('tool-brush');
    expect(loadCustomShortcuts()).toEqual({});

    saveCustomShortcut('tool-eraser', ['Shift', 'E']);
    resetAllCustomShortcuts();
    expect(loadCustomShortcuts()).toEqual({});
  });

  it('detects Latin/Bangla/Arabic/CJK/Mixed scripts, computes arc text-on-path, and paragraph metrics', () => {
    expect(detectTextScript('Photo Master')).toBe('latin');
    expect(detectTextScript('বাংলা ফটো')).toBe('bangla');
    expect(detectTextScript('تصميم احترافي')).toBe('arabic');
    expect(detectTextScript('写真')).toBe('cjk');
    expect(detectTextScript('Photo বাংলা')).toBe('mixed');

    expect(isRtlScript('تصميم احترافي')).toBe(true);
    expect(isRtlScript('বাংলা ফটো')).toBe(false);
    expect(isRtlScript('Photo Master')).toBe(false);

    expect(splitGraphemes('বাংলা').length).toBeGreaterThanOrEqual(2);

    const arc = computeTextOnPathLayout('ABCD', {
      radius: 100,
      startAngleDeg: -90,
      arcSpanDeg: 180,
    });
    expect(arc).toHaveLength(4);
    expect(arc[0].x).toBeCloseTo(0, 2);
    expect(arc[0].y).toBeCloseTo(-100, 2);
    expect(arc[3].x).toBeCloseTo(0, 2);
    expect(arc[3].y).toBeCloseTo(100, 2);

    const metrics = computeParagraphMetrics('Line 1\nLine 2\nবাংলা', 20, 1.4, 2);
    expect(metrics.lineCount).toBe(3);
    expect(metrics.lineHeightPx).toBeCloseTo(28, 2);
    expect(metrics.totalHeightPx).toBeCloseTo(84, 2);
    expect(metrics.script).toBe('mixed');
    expect(metrics.direction).toBe('ltr');
  });

  it('reports guided-filter fallback cleanly and supports optional ONNX Runtime Web session hook', async () => {
    const initial = getLocalInferenceStatus();
    expect(initial.mode).toBe('guided-filter-fallback');
    expect(initial.hasExternalMattingBackend).toBe(false);

    const missingOrt = await tryRegisterOnnxRuntimeSession(
      'portrait-hair-matting-q8',
      null,
      new Uint8Array()
    );
    expect(missingOrt.ok).toBe(false);
    expect(missingOrt.status.mode).toBe('guided-filter-fallback');

    const fakeOrt = {
      InferenceSession: {
        create: vi.fn(async () => ({
          inputNames: ['input'],
          outputNames: ['alpha'],
          run: vi.fn(async () => ({
            alpha: { data: new Float32Array([0.5, 1, 0, 0.25]) },
          })),
        })),
      },
      Tensor: class {
        constructor(public type: string, public data: Float32Array | Uint8Array, public dims: number[]) {}
      },
    };

    const registered = await tryRegisterOnnxRuntimeSession(
      'portrait-hair-matting-q8',
      fakeOrt,
      new Uint8Array([1, 2, 3]),
      { executionProviders: ['webgpu', 'wasm'] }
    );
    expect(registered.ok).toBe(true);
    expect(registered.status.mode).toBe('onnx-runtime');
    expect(registered.status.activeModelId).toBe('portrait-hair-matting-q8');
    expect(registered.status.provider).toBe('webgpu');

    registerExternalMattingBackend(null);
    expect(getLocalInferenceStatus().mode).toBe('guided-filter-fallback');
  });

  it('provides accurate universal cursors, adjustment-brush ring, and Shift-cycle slot helpers for all 63 tools', () => {
    const ids = getAllCatalogToolIds();
    expect(ids).toHaveLength(63);
    for (const id of ids) {
      const cursor = getUniversalToolCursor(id);
      expect(cursor.length).toBeGreaterThan(0);
    }
    expect(getUniversalToolCursor('rotate-view')).toBe('grab');
    expect(getUniversalToolCursor('rotate-view', { isDraggingRotate: true })).toBe('grabbing');
    expect(getUniversalToolCursor('zoom', { isAltHeld: true })).toBe('zoom-out');
    expect(getUniversalToolCursor('text')).toBe('text');
    expect(getUniversalToolCursor('marquee', { isHoveringSelection: true })).toBe('move');
    expect(shouldShowBrushCursorRing('adjustment-brush', false)).toBe(true);
    expect(shouldShowBrushCursorRing('move', true)).toBe(true);
    expect(shouldShowBrushCursorRing('move', false)).toBe(false);

    expect(cycleActiveToolInSlot('dodge-burn', 'dodge')?.dodgeBurnMode).toBe('burn');
    expect(cycleActiveToolInSlot('dodge-burn', 'burn')?.dodgeBurnMode).toBe('sponge');
    expect(cycleActiveToolInSlot('dodge-burn', 'sponge')?.dodgeBurnMode).toBe('dodge');
    expect(cycleActiveToolInSlot('marquee', 'dodge')?.toolId).toBe('elliptical-marquee');
    expect(cycleActiveToolInSlot('zoom', 'dodge')).toBeNull();

    // Distinct custom SVG cursors across major tool categories
    const distinctCursors = new Set([
      getUniversalToolCursorStyle('move'),
      getUniversalToolCursorStyle('brush'),
      getUniversalToolCursorStyle('pencil'),
      getUniversalToolCursorStyle('eraser'),
      getUniversalToolCursorStyle('magic-eraser'),
      getUniversalToolCursorStyle('eyedropper'),
      getUniversalToolCursorStyle('paint-bucket'),
      getUniversalToolCursorStyle('gradient'),
      getUniversalToolCursorStyle('crop'),
      getUniversalToolCursorStyle('pen'),
      getUniversalToolCursorStyle('add-anchor'),
      getUniversalToolCursorStyle('delete-anchor'),
      getUniversalToolCursorStyle('path-select'),
      getUniversalToolCursorStyle('direct-select'),
      getUniversalToolCursorStyle('magic-wand'),
      getUniversalToolCursorStyle('clone-stamp'),
      getUniversalToolCursorStyle('healing'),
      getUniversalToolCursorStyle('retouch'),
      getUniversalToolCursorStyle('sharpen'),
      getUniversalToolCursorStyle('smudge'),
      getUniversalToolCursorStyle('dodge-burn'),
      getUniversalToolCursorStyle('zoom'),
      getUniversalToolCursorStyle('zoom', { isAltHeld: true }),
      getUniversalToolCursorStyle('rotate-view'),
      getUniversalToolCursorStyle('hand'),
      getUniversalToolCursorStyle('note'),
      getUniversalToolCursorStyle('ruler'),
    ]);
    expect(distinctCursors.size).toBe(27);

    // Open hand / grabbing hand pan cursors + global middle-mouse wheel listener
    expect(getUniversalToolCursorStyle('hand')).toBe(PAN_CURSOR_OPEN);
    expect(getUniversalToolCursorStyle('brush', { isSpacePanHeld: true })).toBe(PAN_CURSOR_OPEN);
    expect(getUniversalToolCursorStyle('brush', { isMiddlePanning: true })).toBe(PAN_CURSOR_GRABBING);

    const cleanup = installGlobalMiddlePanCursor();
    window.dispatchEvent(new MouseEvent('mousedown', { button: 1, bubbles: true }));
    expect(document.documentElement.classList.contains('pm-pan-grabbing')).toBe(true);
    window.dispatchEvent(new MouseEvent('mouseup', { button: 1, bubbles: true }));
    expect(document.documentElement.classList.contains('pm-pan-grabbing')).toBe(false);
    cleanup();
  });

  it('runs real flood selection bounds and red-eye pixel neutralization accurately', () => {
    // 10x10 image: top half blue sky, bottom half green grass
    const w = 10;
    const h = 10;
    const buf = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        if (y < 5) {
          buf[i] = 40;
          buf[i + 1] = 120;
          buf[i + 2] = 240;
        } else {
          buf[i] = 40;
          buf[i + 1] = 180;
          buf[i + 2] = 50;
        }
        buf[i + 3] = 255;
      }
    }
    const { selection, pixelCount } = computeNormalizedFloodSelection(buf, w, h, 0.5, 0.2, 18, true, 'wand');
    expect(pixelCount).toBe(50);
    expect(selection.shape).toBe('wand');
    expect(selection.wandMask?.mask.length).toBe(100);
    expect(selection.y).toBeCloseTo(0, 2);
    expect(selection.height).toBeCloseTo(0.5, 2);

    // 12x12 image with bright flash-red pupil at center and neutral white catchlight pixel
    const ew = 12;
    const eh = 12;
    const eye = new Uint8ClampedArray(ew * eh * 4);
    for (let y = 0; y < eh; y++) {
      for (let x = 0; x < ew; x++) {
        const i = (y * ew + x) * 4;
        const isPupil = Math.hypot(x - 6, y - 6) <= 2.2;
        if (x === 6 && y === 5) {
          // specular white catchlight should remain untouched
          eye[i] = 250;
          eye[i + 1] = 250;
          eye[i + 2] = 250;
        } else if (isPupil) {
          eye[i] = 225;
          eye[i + 1] = 30;
          eye[i + 2] = 30;
        } else {
          eye[i] = 120;
          eye[i + 1] = 110;
          eye[i + 2] = 100;
        }
        eye[i + 3] = 255;
      }
    }
    const fixed = applyRedEyeCorrectionRgba(eye, ew, eh, 6, 6, 4.5, 0.6);
    expect(fixed.correctedCount).toBeGreaterThan(5);
    const centerIdx = (6 * ew + 6) * 4;
    expect(fixed.data[centerIdx]).toBeLessThan(eye[centerIdx]);
    const catchlightIdx = (5 * ew + 6) * 4;
    expect(fixed.data[catchlightIdx]).toBe(250);
  });
});
