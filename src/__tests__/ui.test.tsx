// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { ToneCurveEditor } from '../components/ToneCurveEditor';
import { DEFAULT_TONE_CURVE } from '../preset-engine/engine';
import { EditorProvider, useEditor } from '../state/EditorContext';
import { AdjustmentsPanel } from '../panels/AdjustmentsPanel';
import { LayersPanel } from '../panels/LayersPanel';
import { PresetsPanel } from '../panels/PresetsPanel';
import { GlobalShortcuts } from '../components/GlobalShortcuts';
import { HistoryPanel } from '../panels/HistoryPanel';
import { ActionsPanel, ChannelsPanel, PathsPanel } from '../panels/StudioToolsPanels';
import { ColorPanel, PropertiesPanel } from '../panels/PropertiesHistoryColorPanels';
import { LiquifyModal, NewDocumentModal } from '../components/PhotoshopModals';
import { SelectAndMaskModal } from '../components/SelectAndMaskModal';
import { ColorRangeModal, ContentAwareScaleModal, MeshWarpModal } from '../components/ColorRangeWarpModals';
import { SettingsModal } from '../components/SettingsModal';
import { ExportModal } from '../components/ExportModal';
import { MultiPhotoMergeModal } from '../components/MultiPhotoMergeModal';
import { BatchProcessModal } from '../components/BatchProcessModal';
import { ResolutionEnhanceModal } from '../components/ResolutionEnhanceModal';
import { PrintModal } from '../components/PrintModal';
import { AiAssistantPanel } from '../panels/AiAssistantPanel';
import { TimelinePanel } from '../panels/TimelinePanel';
import { AndroidWorkspace } from '../components/AndroidWorkspace';
import { DesktopWorkspace } from '../components/DesktopWorkspace';
import { Mockup3DModal } from '../components/Mockup3DModal';
import { CameraCaptureModal } from '../components/CameraCaptureModal';
import { VideoExtractModal } from '../components/VideoExtractModal';
import { clearCrashRecoverySnapshot, saveCrashRecoverySnapshot } from '../services/opfsStorage';

afterEach(() => {
  cleanup();
});

if (typeof window !== 'undefined' && !window.matchMedia) {
  window.matchMedia = vi.fn().mockImplementation((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  }));
}

const OpenDocHarness: React.FC = () => {
  const {
    openCapturedPhoto,
    activeDoc,
    theme,
    setThemeMode,
    cropAspectRatio,
    setCropAspectRatio,
    setNewDocModalOpen,
    setSettingsModalOpen,
    activeTool,
    setActiveTool,
    isPaintingMask,
    setIsPaintingMask,
    freeTransformActive,
    setFreeTransformActive,
    quickMaskMode,
    setQuickMaskMode,
    screenMode,
    setScreenMode,
    clipboard,
    selection,
    toastMessage,
  } = useEditor();
  return (
    <div>
      <button
        type="button"
        onClick={() => openCapturedPhoto('data:image/png;base64,iVBORw0KGgo=', 800, 600, 'studio-test.jpg')}
      >
        Open Test Doc
      </button>
      <button type="button" onClick={() => setThemeMode('light')}>
        Switch Light Theme
      </button>
      <button type="button" onClick={() => setCropAspectRatio('4:5')}>
        Switch Aspect 4:5
      </button>
      <button type="button" onClick={() => setNewDocModalOpen(true)}>
        Open New Doc Modal
      </button>
      <button type="button" onClick={() => setSettingsModalOpen(true)}>
        Open Settings Modal
      </button>
      <button type="button" onClick={() => setActiveTool('crop')}>
        Arm Crop Tool
      </button>
      <button type="button" onClick={() => setIsPaintingMask(true)}>
        Enable Mask Paint
      </button>
      <button type="button" onClick={() => setFreeTransformActive(true)}>
        Enable Free Transform
      </button>
      <button type="button" onClick={() => setQuickMaskMode(true)}>
        Enable Quick Mask
      </button>
      <button type="button" onClick={() => setScreenMode('fullscreen')}>
        Enable Full Screen Mode
      </button>
      <span data-testid="active-doc-name">{activeDoc?.name ?? 'none'}</span>
      <span data-testid="active-doc-dims">
        {activeDoc ? `${activeDoc.width}x${activeDoc.height}` : 'none'}
      </span>
      <span data-testid="active-doc-unit">
        {activeDoc ? `${activeDoc.displayUnit ?? 'px'}@${activeDoc.dpi ?? 300}` : 'none'}
      </span>
      <span data-testid="doc-rotation">{activeDoc?.transform?.rotation90 ?? 0}</span>
      <span data-testid="doc-flip-h">{String(Boolean(activeDoc?.transform?.flipH))}</span>
      <span data-testid="doc-preset">{activeDoc?.activePresetId ?? 'none'}</span>
      <span data-testid="editor-theme">{theme}</span>
      <span data-testid="editor-aspect">{cropAspectRatio}</span>
      <span data-testid="active-tool">{activeTool}</span>
      <span data-testid="mask-paint-active">{String(isPaintingMask)}</span>
      <span data-testid="free-transform-active">{String(freeTransformActive)}</span>
      <span data-testid="quick-mask-active">{String(quickMaskMode)}</span>
      <span data-testid="screen-mode">{screenMode}</span>
      <span data-testid="layer-count">{activeDoc?.layers.length ?? 0}</span>
      <span data-testid="clipboard-source">{clipboard?.sourceLayerName ?? 'empty'}</span>
      <span data-testid="selection-active">{String(Boolean(selection))}</span>
      <span data-testid="toast-msg">{toastMessage ?? ''}</span>
    </div>
  );
};

describe('UI Components Integration', () => {
  it('renders ToneCurveEditor channels and invokes reset callback cleanly', () => {
    const handleChange = vi.fn();
    const handleCommit = vi.fn();

    render(
      <ToneCurveEditor
        value={{
          ...DEFAULT_TONE_CURVE,
          r: [
            { x: 0, y: 0 },
            { x: 0.5, y: 0.7 },
            { x: 1, y: 1 },
          ],
        }}
        onChange={handleChange}
        onCommit={handleCommit}
      />
    );

    fireEvent.click(screen.getByText('Red'));
    expect(screen.getByRole('img', { name: 'Red Tone Curve' })).toBeTruthy();

    fireEvent.click(screen.getByText('Reset'));
    expect(handleChange).toHaveBeenCalledTimes(1);
    expect(handleCommit).toHaveBeenCalledWith('Reset Red Curve');
  });

  it('mounts AdjustmentsPanel, LayersPanel, and PresetsPanel with HSL, Local Masks, Paint Mask, and .cube LUT actions', async () => {
    render(
      <EditorProvider>
        <OpenDocHarness />
        <AdjustmentsPanel />
        <LayersPanel />
        <PresetsPanel />
      </EditorProvider>
    );

    fireEvent.click(screen.getByRole('button', { name: 'Open Test Doc' }));
    await screen.findByText('studio-test.jpg');

    // HSL bands
    expect(screen.getByText('HSL Color Mixer')).toBeTruthy();
    fireEvent.click(screen.getByTitle('Blue'));
    expect(screen.getByLabelText('HSL blues Hue')).toBeTruthy();

    // Local Radial & Linear masks
    fireEvent.click(screen.getByRole('button', { name: /Radial/i }));
    expect(await screen.findByText('Radial Mask 1')).toBeTruthy();
    expect(screen.getByLabelText('Mask Exposure')).toBeTruthy();

    // Paint Layer Mask toggle & Reveal/Hide mode
    const paintMaskBtn = screen.getByRole('button', { name: /Paint Mask/i });
    fireEvent.click(paintMaskBtn);
    expect(screen.getByRole('button', { name: 'Reveal' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Hide' })).toBeTruthy();

    // 3D LUT (.cube) Import/Export controls
    expect(screen.getByRole('button', { name: /Import \.cube LUT/i })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Export \.cube LUT/i })).toBeTruthy();
  });

  it('executes workspace rotate/filter shortcuts and global undo/redo across images and settings', async () => {
    render(
      <EditorProvider>
        <GlobalShortcuts />
        <OpenDocHarness />
        <HistoryPanel />
      </EditorProvider>
    );

    fireEvent.click(screen.getByRole('button', { name: 'Open Test Doc' }));
    await screen.findByText('studio-test.jpg');

    // Rotate +90 via Shift+R
    fireEvent.keyDown(window, { key: 'R', shiftKey: true });
    expect(screen.getByTestId('doc-rotation').textContent).toBe('90');

    // Apply Quick Filter 2 via '2'
    fireEvent.keyDown(window, { key: '2' });
    expect(screen.getByTestId('doc-preset').textContent).toBe('cinema-teal-orange');

    // Change Settings (Theme -> light, Crop Aspect -> 4:5)
    fireEvent.click(screen.getByRole('button', { name: 'Switch Light Theme' }));
    fireEvent.click(screen.getByRole('button', { name: 'Switch Aspect 4:5' }));
    expect(screen.getByTestId('editor-theme').textContent).toBe('light');
    expect(screen.getByTestId('editor-aspect').textContent).toBe('4:5');

    // Global HistoryPanel shows both image and settings entries
    expect(screen.getByText('Settings: Crop Aspect (4:5)')).toBeTruthy();
    expect(screen.getByText('Rotate +90°')).toBeTruthy();

    // Undo Aspect Setting -> Undo Light Theme -> Undo Filter -> Undo Rotate
    fireEvent.keyDown(window, { key: 'z', ctrlKey: true });
    expect(screen.getByTestId('editor-aspect').textContent).toBe('free');

    fireEvent.keyDown(window, { key: 'z', ctrlKey: true });
    expect(screen.getByTestId('editor-theme').textContent).toBe('dark');

    fireEvent.keyDown(window, { key: 'z', ctrlKey: true });
    expect(screen.getByTestId('doc-preset').textContent).toBe('none');

    fireEvent.keyDown(window, { key: 'z', ctrlKey: true });
    expect(screen.getByTestId('doc-rotation').textContent).toBe('0');

    // Redo back forward via Ctrl+Shift+Z restores rotation and filter cleanly
    fireEvent.keyDown(window, { key: 'Z', ctrlKey: true, shiftKey: true });
    expect(screen.getByTestId('doc-rotation').textContent).toBe('90');

    fireEvent.keyDown(window, { key: 'Z', ctrlKey: true, shiftKey: true });
    expect(screen.getByTestId('doc-preset').textContent).toBe('cinema-teal-orange');
  });

  it('renders Photoshop Layers fx/Fill/Clip, Channels, Paths, Actions, NewDocumentModal & DesktopWorkspace', async () => {
    render(
      <EditorProvider>
        <OpenDocHarness />
        <LayersPanel />
        <ChannelsPanel />
        <PathsPanel />
        <ActionsPanel />
        <NewDocumentModal />
        <DesktopWorkspace />
      </EditorProvider>
    );

    fireEvent.click(screen.getByRole('button', { name: 'Open Test Doc' }));
    await screen.findAllByText('studio-test.jpg');

    // Layers Fill %, Clip Mask, fx Drawer, Merge Down, Flatten Image
    expect(screen.getByLabelText('Layer Fill Opacity')).toBeTruthy();
    expect(screen.getAllByRole('button', { name: /Clip Mask/i }).length).toBeGreaterThanOrEqual(1);
    const fxBtn = screen.getAllByRole('button', { name: /^fx$/i })[0];
    fireEvent.click(fxBtn);
    expect(screen.getByText('Layer Styles (fx)')).toBeTruthy();
    expect(screen.getByText('Drop Shadow')).toBeTruthy();
    expect(screen.getAllByRole('button', { name: /Merge Down/i }).length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByRole('button', { name: /Flatten Image/i }).length).toBeGreaterThanOrEqual(1);

    // Channels, Paths, and Actions panels
    expect(screen.getAllByText('Color Channels').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('Saved Alpha Selections').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('Vector Work Paths').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('Editorial Polish + Crisp Web').length).toBeGreaterThanOrEqual(1);

    // New Document Modal creates blank layered document
    fireEvent.click(screen.getByRole('button', { name: 'Open New Doc Modal' }));
    expect(screen.getByText('New Blank Document')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Create Document/i }));
    expect(screen.getByTestId('active-doc-name').textContent).toBe('Untitled Artwork');

    // Photoshop top menu bar & left dockable swatches
    expect(screen.getByRole('button', { name: 'Select' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Filter' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Window' })).toBeTruthy();
    expect(screen.getByTitle('Swap Foreground / Background (X)')).toBeTruthy();
    expect(screen.getByTitle('Toggle Quick Mask Rubylith Overlay (Q)')).toBeTruthy();
    expect(screen.getByLabelText('Workspace Preset')).toBeTruthy();
    expect(screen.getByLabelText('Canvas Zoom Percentage')).toBeTruthy();
    expect(screen.getByTitle('Switch to 2-Column Toolbar')).toBeTruthy();
  });

  it('supports layer stacking, visibility toggle, opacity adjustment, drag-drop reorder, and Photoshop workspace presets', async () => {
    render(
      <EditorProvider>
        <OpenDocHarness />
        <DesktopWorkspace />
      </EditorProvider>
    );

    fireEvent.click(screen.getByRole('button', { name: 'Open Test Doc' }));
    await screen.findAllByText('studio-test.jpg');

    // Switch workspace to Compositing (opens Layers + Channels split)
    const wsSelect = screen.getByLabelText('Workspace Preset') as HTMLSelectElement;
    fireEvent.change(wsSelect, { target: { value: 'Compositing' } });
    expect(wsSelect.value).toBe('Compositing');
    expect(screen.getByRole('button', { name: /Stack Images/i })).toBeTruthy();

    // Add a new Blank Paint Layer and a Text Overlay layer, then toggle visibility & adjust opacity
    fireEvent.click(screen.getByRole('button', { name: /New Layer/i }));
    await screen.findByText('Blank Paint Layer');

    const opacitySlider = screen.getByLabelText('Layer Opacity') as HTMLInputElement;
    fireEvent.change(opacitySlider, { target: { value: '62' } });
    expect(opacitySlider.value).toBe('62');

    // Toggle visibility of Blank Paint Layer
    const hideBtn = screen.getByLabelText('Hide Blank Paint Layer');
    fireEvent.click(hideBtn);
    expect(screen.getByLabelText('Show Blank Paint Layer')).toBeTruthy();

    // Toggle 2-Column Toolbar
    const twoColBtn = screen.getByTitle('Switch to 2-Column Toolbar');
    fireEvent.click(twoColBtn);
    expect(screen.getByTitle('Switch to 1-Column Toolbar')).toBeTruthy();

    // Menu bar dropdown opens on click, switches cleanly, and closes on Escape
    fireEvent.click(screen.getByRole('button', { name: 'File' }));
    expect(screen.getByRole('menu', { name: 'File menu' })).toBeTruthy();
    expect(screen.getByRole('menuitem', { name: /New Blank Canvas/i })).toBeTruthy();

    fireEvent.mouseEnter(screen.getByRole('button', { name: 'Layer' }));
    expect(screen.getByRole('menu', { name: 'Layer menu' })).toBeTruthy();
    expect(screen.getByRole('menuitem', { name: /Flatten Image/i })).toBeTruthy();

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('closes any active modal, flyout, mask mode, transform, fullscreen, or tool on ESC and executes toolbar quick commands', async () => {
    render(
      <EditorProvider>
        <GlobalShortcuts />
        <OpenDocHarness />
        <DesktopWorkspace />
      </EditorProvider>
    );

    fireEvent.click(screen.getByRole('button', { name: 'Open Test Doc' }));
    await screen.findAllByText('studio-test.jpg');

    // Execute new toolbar quick commands: Rotate +90° CW & Flip Horizontal
    fireEvent.click(screen.getByRole('button', { name: 'Quick Rotate +90°' }));
    expect(screen.getByTestId('doc-rotation').textContent).toBe('90');

    fireEvent.click(screen.getByRole('button', { name: 'Quick Flip Horizontal' }));
    expect(screen.getByTestId('doc-flip-h').textContent).toBe('true');

    // Open Select flyout via right-click and pick Elliptical Marquee
    const marqueeBtn = screen.getByTitle(/Rectangular Marquee/i);
    fireEvent.contextMenu(marqueeBtn);
    fireEvent.click(screen.getByRole('button', { name: /Elliptical Marquee/i }));
    expect(screen.getByTestId('active-tool').textContent).toBe('elliptical-marquee');

    // ESC closes active overlays/modes (Settings, Mask Paint, Free Transform, Quick Mask, Fullscreen)
    fireEvent.click(screen.getByRole('button', { name: 'Open Settings Modal' }));
    fireEvent.click(screen.getByRole('button', { name: 'Enable Mask Paint' }));
    fireEvent.click(screen.getByRole('button', { name: 'Enable Free Transform' }));
    fireEvent.click(screen.getByRole('button', { name: 'Enable Quick Mask' }));
    fireEvent.click(screen.getByRole('button', { name: 'Enable Full Screen Mode' }));

    expect(screen.getByTestId('mask-paint-active').textContent).toBe('true');
    expect(screen.getByTestId('free-transform-active').textContent).toBe('true');
    expect(screen.getByTestId('quick-mask-active').textContent).toBe('true');
    expect(screen.getByTestId('screen-mode').textContent).toBe('fullscreen');

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.getByTestId('mask-paint-active').textContent).toBe('false');
    expect(screen.getByTestId('free-transform-active').textContent).toBe('false');
    expect(screen.getByTestId('quick-mask-active').textContent).toBe('false');
    expect(screen.getByTestId('screen-mode').textContent).toBe('standard');

    // Pressing Escape when idle on non-Move tool exits tool cleanly back to Move
    fireEvent.click(screen.getByRole('button', { name: 'Arm Crop Tool' }));
    expect(screen.getByTestId('active-tool').textContent).toBe('crop');
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.getByTestId('active-tool').textContent).toBe('move');
  });

  it('supports Polygonal Lasso flyout, Brush Dynamics popover, Scope switcher, Smart Object badge & Select & Mask modal', async () => {
    render(
      <EditorProvider>
        <GlobalShortcuts />
        <OpenDocHarness />
        <SelectAndMaskModal />
        <DesktopWorkspace />
      </EditorProvider>
    );

    fireEvent.click(screen.getByRole('button', { name: 'Open Test Doc' }));
    await screen.findAllByText('studio-test.jpg');

    // Histogram Scope mode tabs (Hist -> Wave -> Parade)
    fireEvent.click(screen.getByRole('button', { name: 'Wave' }));
    expect(screen.getByText('Luma Waveform')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Parade' }));
    expect(screen.getByText('RGB Parade')).toBeTruthy();

    // Move tool alignment bar is mounted when activeTool === 'move'
    expect(screen.getByTitle('Align Left Edges')).toBeTruthy();
    expect(screen.getByTitle('Distribute Horizontally')).toBeTruthy();

    // Lasso flyout opens Polygonal Lasso
    const lassoSlotBtn = screen.getByTitle(/Lasso Tool/i);
    fireEvent.contextMenu(lassoSlotBtn);
    fireEvent.click(screen.getByRole('button', { name: /Polygonal Lasso/i }));
    expect(screen.getByTestId('active-tool').textContent).toBe('polygonal-lasso');

    // Brush tool reveals Dynamics popover (Spacing & Smoothing)
    fireEvent.keyDown(window, { key: 'b' });
    expect(screen.getByTestId('active-tool').textContent).toBe('brush');
    fireEvent.click(screen.getByRole('button', { name: /Dynamics/i }));
    const dynamicsDialog = screen.getByRole('dialog', { name: 'Brush Dynamics' });
    expect(within(dynamicsDialog).getByText(/Spacing/i)).toBeTruthy();
    expect(within(dynamicsDialog).getByText(/Smoothing/i)).toBeTruthy();

    // Switch to Compositing workspace to inspect LayersPanel -> convert layer to Smart Object
    const wsSelect = screen.getByLabelText('Workspace Preset') as HTMLSelectElement;
    fireEvent.change(wsSelect, { target: { value: 'Compositing' } });
    const layerRow = screen.getByText('Original Photo');
    fireEvent.contextMenu(layerRow);
    fireEvent.click(screen.getByRole('button', { name: /Convert to Smart Object/i }));
    expect(screen.getByText('SO')).toBeTruthy();

    // Open Select & Mask modal via Alt+Ctrl+R and verify it renders
    fireEvent.keyDown(window, { key: 'r', ctrlKey: true, altKey: true });
    expect(screen.getByRole('dialog', { name: 'Select and Mask Workspace' })).toBeTruthy();
    expect(screen.getByText('Select & Mask Edge Refinement')).toBeTruthy();
  });

  it('exposes universal tool options: 5-mode Gradient, Brush blend/pressure, Bucket Sample All Layers, Perspective Crop & Paths Edit Nodes', async () => {
    render(
      <EditorProvider>
        <GlobalShortcuts />
        <OpenDocHarness />
        <DesktopWorkspace />
      </EditorProvider>
    );

    fireEvent.click(screen.getByRole('button', { name: 'Open Test Doc' }));
    await screen.findAllByText('studio-test.jpg');

    // Brush tool -> Blend Mode select + Pressure toggle
    fireEvent.keyDown(window, { key: 'b' });
    const blendSelect = screen.getByLabelText('Brush Blend Mode') as HTMLSelectElement;
    fireEvent.change(blendSelect, { target: { value: 'multiply' } });
    expect(blendSelect.value).toBe('multiply');
    const pressureBtn = screen.getByRole('button', { name: 'Pressure' });
    fireEvent.click(pressureBtn);

    // Gradient tool -> all 5 modes + 3 color modes
    fireEvent.keyDown(window, { key: 'g' });
    expect(screen.getByRole('button', { name: 'linear' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'radial' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'angle' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'reflected' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'diamond' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'FG→Trans' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'FG→BG' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'B&W' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'diamond' }));

    // Paint Bucket -> Sample All Layers toggle
    fireEvent.keyDown(window, { key: 'k' });
    const sampleBtn = screen.getByRole('button', { name: /Sample: All Layers/i });
    fireEvent.click(sampleBtn);
    expect(screen.getByRole('button', { name: /Sample: Current/i })).toBeTruthy();

    // Perspective Crop -> Apply Perspective & Reset Pins buttons
    fireEvent.keyDown(window, { key: 'C', shiftKey: true });
    expect(screen.getByTestId('active-tool').textContent).toBe('perspective-crop');
    expect(screen.getAllByRole('button', { name: 'Apply Perspective' }).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByRole('button', { name: 'Reset Pins' })).toBeTruthy();
  });

  it('supports Edit Nodes button inside PathsPanel for interactive Pen path editing', () => {
    const PathHarness: React.FC = () => {
      const { activeDoc, savePenPath, editingPathId, activeTool, createNewDocument } = useEditor();
      const firstPathId = activeDoc?.savedPaths?.[0]?.id ?? null;
      return (
        <div>
          <button
            type="button"
            onClick={() => createNewDocument('path-doc.jpg', 800, 600, 'white')}
          >
            Init Path Doc
          </button>
          <button
            type="button"
            onClick={() =>
              savePenPath(
                [
                  { x: 0.2, y: 0.2 },
                  { x: 0.8, y: 0.2 },
                  { x: 0.5, y: 0.8 },
                ],
                true,
                'Hero Cutout'
              )
            }
          >
            Add Saved Path
          </button>
          <div data-testid="editing-path-id">{editingPathId ?? 'none'}</div>
          <div data-testid="first-path-id">{firstPathId ?? 'none'}</div>
          <div data-testid="path-active-tool">{activeTool}</div>
          <div data-testid="path-count">{activeDoc?.savedPaths?.length ?? 0}</div>
        </div>
      );
    };

    render(
      <EditorProvider>
        <PathHarness />
        <PathsPanel />
      </EditorProvider>
    );

    fireEvent.click(screen.getByRole('button', { name: 'Init Path Doc' }));
    fireEvent.click(screen.getByRole('button', { name: 'Add Saved Path' }));
    expect(screen.getByTestId('path-count').textContent).toBe('1');
    const savedId = screen.getByTestId('first-path-id').textContent;

    const editBtn = screen.getByRole('button', { name: /Edit Nodes/i });
    fireEvent.click(editBtn);
    expect(screen.getByTestId('editing-path-id').textContent).toBe(savedId);
    expect(screen.getByTestId('path-active-tool').textContent).toBe('pen');
    expect(screen.getByText('Editing')).toBeTruthy();
  });

  it('launches into Home Screen (UI1) when no file is opened, switches to left-docked UI2 on open, and supports smooth mouse-wheel zoom', async () => {
    render(
      <EditorProvider>
        <OpenDocHarness />
        <DesktopWorkspace />
      </EditorProvider>
    );

    // UI1: No file opened -> HomeScreen renders, Docked Tools Bar is absent
    expect(screen.getByRole('button', { name: 'New file' })).toBeTruthy();
    expect(screen.getByText('Hands-on tutorials')).toBeTruthy();
    expect(screen.queryByLabelText('Docked Tools Bar')).toBeNull();

    // Opening a document transitions into UI2 with left-docked Tools Bar and Home button
    fireEvent.click(screen.getByRole('button', { name: 'Open Test Doc' }));
    await screen.findAllByText('studio-test.jpg');
    expect(screen.getByLabelText('Docked Tools Bar')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Home Screen' })).toBeTruthy();

    // Smooth mouse-wheel zoom in & out over canvas viewport updates zoom percentage
    const viewport = screen.getByTestId('canvas-stage-viewport');
    const zoomSelect = screen.getByLabelText('Canvas Zoom Percentage') as HTMLSelectElement;
    expect(zoomSelect.value).toBe('100');

    fireEvent.wheel(viewport, { deltaY: -120 });
    expect(Number(zoomSelect.value)).toBeGreaterThan(100);

    fireEvent.wheel(viewport, { deltaY: 120 });
    fireEvent.wheel(viewport, { deltaY: 120 });
    fireEvent.wheel(viewport, { deltaY: 120 });
    expect(Number(zoomSelect.value)).toBeLessThan(100);

    // Home icon opens UI1 Home Screen while allowing return to the open document
    fireEvent.click(screen.getByRole('button', { name: 'Home Screen' }));
    expect(screen.getByText('Hands-on tutorials')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Back to studio-test\.jpg/i }));
    expect(screen.getByLabelText('Docked Tools Bar')).toBeTruthy();

    // Closing the last open document automatically returns to UI1 Home Screen
    fireEvent.click(screen.getByTitle('Close Active Document'));
    expect(screen.getByRole('button', { name: 'New file' })).toBeTruthy();
    expect(screen.queryByLabelText('Docked Tools Bar')).toBeNull();
  });

  it('supports Rulers On/Off toggle, two-finger touch pinch-to-zoom, line-mode wheel zoom, and left-docked tool interaction', async () => {
    render(
      <EditorProvider>
        <GlobalShortcuts />
        <OpenDocHarness />
        <DesktopWorkspace />
      </EditorProvider>
    );

    fireEvent.click(screen.getByRole('button', { name: 'Open Test Doc' }));
    await screen.findAllByText('studio-test.jpg');

    const viewport = screen.getByTestId('canvas-stage-viewport');
    expect(viewport.style.touchAction).toBe('none');

    // Rulers default ON and can be toggled OFF & ON via the Options Bar Rulers button
    expect(screen.getByRole('button', { name: 'Horizontal Canvas Ruler' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Vertical Canvas Ruler' })).toBeTruthy();

    const rulersBtn = screen.getByRole('button', { name: 'Toggle Rulers' });
    fireEvent.click(rulersBtn);
    expect(screen.queryByRole('button', { name: 'Horizontal Canvas Ruler' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Vertical Canvas Ruler' })).toBeNull();

    fireEvent.click(rulersBtn);
    expect(screen.getByRole('button', { name: 'Horizontal Canvas Ruler' })).toBeTruthy();

    // Line-mode mouse wheel (deltaMode: 1) zooms smoothly in and out
    const zoomSelect = screen.getByLabelText('Canvas Zoom Percentage') as HTMLSelectElement;
    expect(zoomSelect.value).toBe('100');
    fireEvent.wheel(viewport, { deltaY: -3, deltaMode: 1 });
    expect(Number(zoomSelect.value)).toBeGreaterThan(100);
    fireEvent.wheel(viewport, { deltaY: 3, deltaMode: 1 });
    fireEvent.wheel(viewport, { deltaY: 3, deltaMode: 1 });
    fireEvent.wheel(viewport, { deltaY: 3, deltaMode: 1 });
    expect(Number(zoomSelect.value)).toBeLessThan(100);

    // Reset zoom and verify two-finger touch pinch-to-zoom
    fireEvent.click(screen.getByRole('button', { name: 'Fit 100%' }));
    expect(zoomSelect.value).toBe('100');

    fireEvent.pointerDown(viewport, { pointerId: 1, clientX: 200, clientY: 200, pointerType: 'touch' });
    fireEvent.pointerDown(viewport, { pointerId: 2, clientX: 260, clientY: 200, pointerType: 'touch' });
    fireEvent.pointerMove(viewport, { pointerId: 1, clientX: 160, clientY: 200, pointerType: 'touch' });
    fireEvent.pointerMove(viewport, { pointerId: 2, clientX: 300, clientY: 200, pointerType: 'touch' });
    expect(Number(zoomSelect.value)).toBeGreaterThan(180);

    fireEvent.pointerMove(viewport, { pointerId: 2, clientX: 220, clientY: 200, pointerType: 'touch' });
    fireEvent.pointerMove(viewport, { pointerId: 1, clientX: 195, clientY: 200, pointerType: 'touch' });
    expect(Number(zoomSelect.value)).toBeLessThan(100);

    fireEvent.pointerUp(viewport, { pointerId: 1, pointerType: 'touch' });
    fireEvent.pointerUp(viewport, { pointerId: 2, pointerType: 'touch' });

    // Left-docked Zoom tool works on pasteboard click & Move/Crop/Brush arm cleanly
    fireEvent.click(screen.getByRole('button', { name: 'Fit 100%' }));
    const toolsBar = screen.getByLabelText('Docked Tools Bar');
    fireEvent.click(within(toolsBar).getByTitle(/Zoom Tool/i));
    expect(screen.getByTestId('active-tool').textContent).toBe('zoom');
    fireEvent.pointerDown(viewport, { pointerId: 3, clientX: 240, clientY: 240 });
    fireEvent.pointerUp(viewport, { pointerId: 3, clientX: 240, clientY: 240 });
    expect(Number(zoomSelect.value)).toBeGreaterThan(100);

    fireEvent.click(within(toolsBar).getByTitle(/Crop Tool/i));
    expect(screen.getByTestId('active-tool').textContent).toBe('crop');
    expect(screen.getByRole('button', { name: /Apply Crop/i })).toBeTruthy();

    fireEvent.click(within(toolsBar).getByTitle(/Move \(V\)/i));
    expect(screen.getByTestId('active-tool').textContent).toBe('move');
  });

  it('provides right-click canvas context menu and keyboard shortcuts (Copy, Cut, Paste, Layer via Copy/Cut, Fill, Clear) after selecting any canvas area or layer', async () => {
    render(
      <EditorProvider>
        <GlobalShortcuts />
        <OpenDocHarness />
        <DesktopWorkspace />
      </EditorProvider>
    );

    fireEvent.click(screen.getByRole('button', { name: 'Open Test Doc' }));
    await screen.findAllByText('studio-test.jpg');

    const viewport = screen.getByTestId('canvas-stage-viewport');

    // Select all canvas via Ctrl+A, then right-click canvas to inspect selection context menu
    fireEvent.keyDown(window, { key: 'a', ctrlKey: true });
    await waitFor(() => expect(screen.getByRole('button', { name: /Select & Mask/i })).toBeTruthy());

    fireEvent.contextMenu(viewport, { clientX: 280, clientY: 220 });
    const ctxMenu = await waitFor(() => screen.getByRole('menu', { name: 'Canvas Context Menu' }));
    expect(within(ctxMenu).getByText('Copy Merged')).toBeTruthy();
    expect(within(ctxMenu).getByText('Layer via Copy')).toBeTruthy();
    expect(within(ctxMenu).getByText('Layer via Cut')).toBeTruthy();
    expect(within(ctxMenu).getByText('Fill with Foreground')).toBeTruthy();
    expect(within(ctxMenu).getByText('Stroke Selection')).toBeTruthy();
    expect(within(ctxMenu).getByText('Clear Selected Pixels')).toBeTruthy();

    // Escape closes the right-click Context Menu FIRST without wiping out the active selection
    fireEvent.keyDown(window, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('menu', { name: 'Canvas Context Menu' })).toBeNull());
    expect(screen.getByRole('button', { name: /Select & Mask/i })).toBeTruthy();

    // Re-open right-click menu and trigger Copy -> creates clipboard, then Paste via Ctrl+V
    fireEvent.contextMenu(viewport, { clientX: 280, clientY: 220 });
    const ctxMenu2 = await waitFor(() => screen.getByRole('menu', { name: 'Canvas Context Menu' }));
    fireEvent.click(within(ctxMenu2).getByText('Copy').closest('button')!);
    await waitFor(() => expect(screen.getByTestId('toast-msg').textContent).toMatch(/Copied selection/i));
    expect(screen.getByTestId('clipboard-source').textContent).not.toBe('empty');

    const beforePasteLayers = Number(screen.getByTestId('layer-count').textContent);
    fireEvent.keyDown(window, { key: 'v', ctrlKey: true });
    await waitFor(() => expect(Number(screen.getByTestId('layer-count').textContent)).toBe(beforePasteLayers + 1));
    expect(screen.getByTestId('toast-msg').textContent).toMatch(/Pasted as new layer/i);

    // Test Ctrl+Shift+C (Copy Merged) -> Ctrl+Shift+V (Paste in Place) on the pasted layer
    fireEvent.keyDown(window, { key: 'c', ctrlKey: true, shiftKey: true });
    await waitFor(() => expect(screen.getByTestId('clipboard-source').textContent).toBe('Merged Canvas'));
    fireEvent.keyDown(window, { key: 'v', ctrlKey: true, shiftKey: true });
    await waitFor(() => expect(Number(screen.getByTestId('layer-count').textContent)).toBe(beforePasteLayers + 2));
    expect(screen.getByTestId('toast-msg').textContent).toMatch(/Pasted in place/i);

    // Test Layer via Copy (Ctrl+J) and Layer via Cut (Ctrl+Shift+J)
    fireEvent.keyDown(window, { key: 'j', ctrlKey: true });
    await waitFor(() => expect(Number(screen.getByTestId('layer-count').textContent)).toBe(beforePasteLayers + 3));
    fireEvent.keyDown(window, { key: 'j', ctrlKey: true, shiftKey: true });
    await waitFor(() => expect(Number(screen.getByTestId('layer-count').textContent)).toBe(beforePasteLayers + 4));
    expect(screen.getByTestId('selection-active').textContent).toBe('false');

    // Test Cut (Ctrl+X) clears active selection and copies to clipboard
    fireEvent.keyDown(window, { key: 'a', ctrlKey: true });
    expect(screen.getByTestId('selection-active').textContent).toBe('true');
    fireEvent.keyDown(window, { key: 'x', ctrlKey: true });
    await waitFor(() => expect(screen.getByTestId('selection-active').textContent).toBe('false'));
    expect(screen.getByTestId('toast-msg').textContent).toMatch(/Cut selection/i);

    // Test Delete clears selected region after selection
    fireEvent.keyDown(window, { key: 'a', ctrlKey: true });
    await waitFor(() => expect(screen.getByRole('button', { name: /Select & Mask/i })).toBeTruthy());
    fireEvent.keyDown(window, { key: 'Delete' });
    await waitFor(() => expect(screen.getByTestId('toast-msg').textContent).toMatch(/Cleared selection/i));
  });

  it('renders all 20 Photoshop left-toolbar groups, flyout sub-tools, and executes canvas actions', async () => {
    render(
      <EditorProvider>
        <GlobalShortcuts />
        <OpenDocHarness />
        <DesktopWorkspace />
      </EditorProvider>
    );

    fireEvent.click(screen.getByRole('button', { name: 'Open Test Doc' }));
    await screen.findAllByText('studio-test.jpg');

    const toolsBar = screen.getByLabelText('Docked Tools Bar');
    // Verify all 20 top-level Photoshop toolbar slots exist in order
    const expectedSlots = [
      /^Move \(V\)/i,
      /^Rectangular Marquee Tool/i,
      /^Lasso Tool/i,
      /^Quick Selection Tool/i,
      /^Crop Tool/i,
      /^Eyedropper Tool/i,
      /^Spot Healing Brush Tool/i,
      /^Brush Tool/i,
      /^Clone Stamp Tool/i,
      /^History Brush Tool/i,
      /^Eraser Tool/i,
      /^Gradient Tool/i,
      /^Blur Tool/i,
      /^Dodge Tool/i,
      /^Pen Tool/i,
      /^Horizontal Type Tool/i,
      /^Path Selection Tool/i,
      /^Rectangle Tool/i,
      /^Hand Tool/i,
      /^Zoom Tool/i,
    ];
    for (const pattern of expectedSlots) {
      expect(within(toolsBar).getByTitle(pattern)).toBeTruthy();
    }

    // 1. Dodge/Burn/Sponge flyout -> Burn Tool
    fireEvent.contextMenu(within(toolsBar).getByTitle(/^Dodge Tool/i));
    fireEvent.click(screen.getByRole('button', { name: /Burn Tool/i }));
    expect(screen.getByTestId('active-tool').textContent).toBe('dodge-burn');

    // 2. Shape flyout -> Polygon Tool
    fireEvent.contextMenu(within(toolsBar).getByTitle(/^Rectangle Tool/i));
    fireEvent.click(screen.getByRole('button', { name: /Polygon Tool/i }));
    expect(screen.getByTestId('active-tool').textContent).toBe('shape');
    expect(screen.getByRole('button', { name: 'polygon' })).toBeTruthy();

    // 3. Marquee flyout -> Single Row Marquee executes a 1-row selection on canvas click
    fireEvent.contextMenu(within(toolsBar).getByTitle(/Rectangular Marquee Tool/i));
    fireEvent.click(screen.getByRole('button', { name: /Single Row Marquee Tool/i }));
    expect(screen.getByTestId('active-tool').textContent).toBe('single-row-marquee');

    const viewport = screen.getByTestId('canvas-stage-viewport');
    const stage = viewport.querySelector('canvas') ?? viewport;
    fireEvent.pointerDown(stage, { clientX: 200, clientY: 160, pointerId: 1 });
    fireEvent.pointerUp(stage, { clientX: 200, clientY: 160, pointerId: 1 });
    expect(screen.getByTestId('selection-active').textContent).toBe('true');

    // 4. Eyedropper flyout -> Count Tool drops numbered badge on canvas
    fireEvent.contextMenu(within(toolsBar).getByTitle(/Eyedropper Tool/i));
    fireEvent.click(screen.getByRole('button', { name: /Count Tool/i }));
    expect(screen.getByTestId('active-tool').textContent).toBe('count');
    fireEvent.pointerDown(stage, { clientX: 210, clientY: 180, pointerId: 1 });
    fireEvent.pointerUp(stage, { clientX: 210, clientY: 180, pointerId: 1 });
    expect(screen.getByTestId('count-marker-pin').textContent).toBe('1');

    // 5. Note Tool drops annotation note pin on canvas
    fireEvent.contextMenu(within(toolsBar).getByTitle(/Count Tool/i));
    fireEvent.click(screen.getByRole('button', { name: /Note Tool/i }));
    expect(screen.getByTestId('active-tool').textContent).toBe('note');
    fireEvent.pointerDown(stage, { clientX: 240, clientY: 190, pointerId: 1 });
    fireEvent.pointerUp(stage, { clientX: 240, clientY: 190, pointerId: 1 });
    expect(screen.getByTestId('canvas-note-pin')).toBeTruthy();

    // 6. Hand flyout -> Rotate View Tool activates and shows Rotate options
    fireEvent.contextMenu(within(toolsBar).getByTitle(/Hand Tool/i));
    fireEvent.click(screen.getByRole('button', { name: /Rotate View Tool/i }));
    expect(screen.getByTestId('active-tool').textContent).toBe('rotate-view');
    expect(screen.getByRole('button', { name: /Reset View/i })).toBeTruthy();

    // 7. Clone Stamp flyout -> Pattern Stamp shows Pattern Preset & Scale controls
    fireEvent.contextMenu(within(toolsBar).getByTitle(/^Clone Stamp Tool/i));
    fireEvent.click(screen.getByRole('button', { name: /Pattern Stamp Tool/i }));
    expect(screen.getByTestId('active-tool').textContent).toBe('pattern-stamp');
    const patternSelect = screen.getByLabelText('Pattern Preset') as HTMLSelectElement;
    fireEvent.change(patternSelect, { target: { value: 'carbon' } });
    expect(patternSelect.value).toBe('carbon');

    // 8. Brush flyout -> Color Replacement & Mixer Brush expose dedicated Tolerance & Wetness controls
    fireEvent.contextMenu(within(toolsBar).getByTitle(/^Brush Tool/i));
    fireEvent.click(screen.getByRole('button', { name: /Color Replacement Tool/i }));
    expect(screen.getByLabelText('Color Replacement Tolerance')).toBeTruthy();
    fireEvent.contextMenu(within(toolsBar).getByTitle(/Color Replacement Tool/i));
    fireEvent.click(screen.getByRole('button', { name: /Mixer Brush Tool/i }));
    expect(screen.getByLabelText('Mixer Brush Wetness')).toBeTruthy();

    // 9. Crop flyout -> Slice Tool shows Export Slices button
    fireEvent.contextMenu(within(toolsBar).getByTitle(/^Crop Tool/i));
    fireEvent.click(screen.getByRole('button', { name: /^Slice Tool/i }));
    expect(screen.getByTestId('active-tool').textContent).toBe('slice');
    expect(screen.getByRole('button', { name: /Export Slices/i })).toBeTruthy();
  });

  it('supports Language/GPU/Stylus/Sync in SettingsModal, PSD/SVG/Print Prep in ExportModal, Vector Booleans, Multi-Photo Merge, and Android Touch Tools', async () => {
    const ProHarness: React.FC = () => {
      const {
        setExportModalOpen,
        setMultiMergeModalOpen,
        savePenPath,
        language,
        setPlatformMode,
        setAndroidEditorOpen,
      } = useEditor();
      return (
        <div>
          <button type="button" onClick={() => setExportModalOpen(true)}>
            Open Export Modal
          </button>
          <button type="button" onClick={() => setMultiMergeModalOpen(true)}>
            Open Multi Merge Modal
          </button>
          <button
            type="button"
            onClick={() => {
              savePenPath(
                [
                  { x: 0.1, y: 0.2 },
                  { x: 0.5, y: 0.2 },
                  { x: 0.5, y: 0.6 },
                  { x: 0.1, y: 0.6 },
                ],
                true,
                'Path Alpha'
              );
              savePenPath(
                [
                  { x: 0.3, y: 0.2 },
                  { x: 0.8, y: 0.2 },
                  { x: 0.8, y: 0.6 },
                  { x: 0.3, y: 0.6 },
                ],
                true,
                'Path Beta'
              );
            }}
          >
            Seed Two Paths
          </button>
          <button
            type="button"
            onClick={() => {
              setPlatformMode('android');
              setAndroidEditorOpen(true);
            }}
          >
            Enter Mobile Editor
          </button>
          <span data-testid="ui-lang">{language}</span>
        </div>
      );
    };

    render(
      <EditorProvider>
        <OpenDocHarness />
        <ProHarness />
        <SettingsModal />
        <ExportModal />
        <MultiPhotoMergeModal />
        <PathsPanel />
      </EditorProvider>
    );

    fireEvent.click(screen.getByRole('button', { name: 'Open Test Doc' }));
    await screen.findByText('studio-test.jpg');

    // Settings Modal: GPU toggle, Language switch (Arabic RTL), Stylus curve, Workspace Sync
    fireEvent.click(screen.getByRole('button', { name: 'Open Settings Modal' }));
    expect(screen.getByLabelText('WebGL2 GPU Shader Pipeline')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /العربية/i }));
    expect(screen.getByTestId('ui-lang').textContent).toBe('ar');
    fireEvent.click(screen.getByRole('button', { name: /English/i }));
    fireEvent.click(screen.getByRole('button', { name: /Soft \(Light\)/i }));
    expect(screen.getByRole('button', { name: /Export \.pmsync/i })).toBeTruthy();
    fireEvent.click(screen.getByLabelText('Close settings'));

    // Export Modal: PSD & SVG formats + ICC Profile + Bleed + Crop Marks
    fireEvent.click(screen.getByRole('button', { name: 'Open Export Modal' }));
    expect(screen.getByRole('button', { name: /^PSD$/i })).toBeTruthy();
    expect(screen.getByRole('button', { name: /^SVG$/i })).toBeTruthy();
    expect(screen.getByText('Print & Color Space Prep')).toBeTruthy();
    expect(screen.getByLabelText('Include Trim & Crop Marks')).toBeTruthy();
    fireEvent.click(screen.getByLabelText('Close export'));

    // Vector Pathfinder Booleans in PathsPanel
    fireEvent.click(screen.getByRole('button', { name: 'Seed Two Paths' }));
    expect(screen.getByText('Pathfinder Booleans')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /^Unite$/i }));
    expect((await screen.findAllByText(/UNITE Path/i)).length).toBeGreaterThan(0);

    // Multi-Photo Merge Modal
    fireEvent.click(screen.getByRole('button', { name: 'Open Multi Merge Modal' }));
    expect(screen.getByText('Multi-Photo Computational Merge Studio')).toBeTruthy();
    expect(screen.getByRole('button', { name: /^Panorama$/i })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Focus Stack/i })).toBeTruthy();
    fireEvent.click(screen.getByLabelText('Close Multi-Photo Merge'));

    cleanup();

    // AndroidWorkspace Touch Tools Strip
    render(
      <EditorProvider>
        <OpenDocHarness />
        <ProHarness />
        <AndroidWorkspace />
      </EditorProvider>
    );
    fireEvent.click(screen.getByRole('button', { name: 'Open Test Doc' }));
    await screen.findAllByText('studio-test.jpg');
    fireEvent.click(screen.getByRole('button', { name: 'Enter Mobile Editor' }));
    const mobileTools = await screen.findByLabelText('Mobile Studio Tools');
    expect(within(mobileTools).getByRole('button', { name: 'Brush' })).toBeTruthy();
    fireEvent.click(within(mobileTools).getByRole('button', { name: 'Brush' }));
    expect(screen.getByLabelText('Mobile Brush Size')).toBeTruthy();
    expect(screen.getByRole('button', { name: /Liquify/i })).toBeTruthy();
  });

  it('launches Universal Batch Photo Studio from Desktop Home & Mobile and supports presets, recipes, framing, and 8 export formats', async () => {
    render(
      <EditorProvider>
        <OpenDocHarness />
        <DesktopWorkspace />
        <BatchProcessModal />
      </EditorProvider>
    );

    // Home Screen exposes Batch Studio entry point directly
    fireEvent.click(screen.getByRole('button', { name: 'Batch Studio' }));
    expect(await screen.findByText('Universal Batch Photo Studio')).toBeTruthy();

    // Quick Recipe selection applies 4:5 crop & framing automatically
    const recipeSelect = screen.getByLabelText('Batch Recipe') as HTMLSelectElement;
    fireEvent.change(recipeSelect, { target: { value: 'recipe-social-45' } });
    expect(screen.getByText(/4:5 crop/i)).toBeTruthy();

    // Preset & Color tab: Action Macro + Custom Grade modes & manual Exposure slider
    fireEvent.click(screen.getByRole('button', { name: 'Action Macro' }));
    expect(screen.getByLabelText('Select Action Macro')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Custom Grade' }));
    const exposureSlider = screen.getByLabelText('Exposure') as HTMLInputElement;
    fireEvent.change(exposureSlider, { target: { value: '24' } });
    expect(exposureSlider.value).toBe('24');

    // Size & Framing tab: Aspect crop, Max Edge, Rotate 90°, Watermark
    fireEvent.click(screen.getByRole('button', { name: 'Size & Framing' }));
    fireEvent.click(screen.getByRole('button', { name: '16:9' }));
    fireEvent.click(screen.getByRole('button', { name: 'Max Edge' }));
    fireEvent.click(screen.getByRole('button', { name: '90°' }));
    fireEvent.click(screen.getByLabelText('Batch Watermark Signature'));
    expect(screen.getByLabelText('Watermark text')).toBeTruthy();

    // Export & Metadata tab: 8 formats (TIFF/PSD), ICC profile, Trim marks, Rename
    fireEvent.click(screen.getByRole('button', { name: 'Export & Metadata' }));
    fireEvent.click(screen.getByRole('button', { name: 'TIFF' }));
    expect(screen.getByLabelText('ICC Color Profile')).toBeTruthy();
    expect(screen.getByLabelText('Include Print Trim & Crop Marks')).toBeTruthy();
    fireEvent.click(screen.getByLabelText('Batch Rename Output Files'));
    expect(screen.getByText(/\.tiff/i)).toBeTruthy();

    // Close Batch Studio, open active document, re-open Batch Studio, and Sync Active Photo
    fireEvent.click(screen.getByLabelText('Close batch processor'));
    fireEvent.click(screen.getByRole('button', { name: 'Open Test Doc' }));
    await screen.findAllByText('studio-test.jpg');
    fireEvent.click(screen.getByRole('button', { name: 'Home Screen' }));
    fireEvent.click(screen.getByRole('button', { name: 'Batch Studio' }));
    const syncBtn = await screen.findByRole('button', { name: /Sync Active Photo/i });
    fireEvent.click(syncBtn);
    expect(screen.getByTestId('toast-msg').textContent).toMatch(/Synced look & tone/i);
    fireEvent.click(screen.getByLabelText('Close batch processor'));

    cleanup();

    // AndroidWorkspace exposes Batch Studio button on Home tab
    render(
      <EditorProvider>
        <OpenDocHarness />
        <AndroidWorkspace />
        <BatchProcessModal />
      </EditorProvider>
    );
    fireEvent.click(screen.getByRole('button', { name: 'Batch Studio' }));
    expect(await screen.findByText('Universal Batch Photo Studio')).toBeTruthy();
  });

  it('opens AI Resolution & Clarity Studio from Desktop Image menu, AI Panel, and Android Super-Res strip and integrates into Batch Studio', async () => {
    render(
      <EditorProvider>
        <OpenDocHarness />
        <DesktopWorkspace />
        <AiAssistantPanel />
        <ResolutionEnhanceModal />
        <BatchProcessModal />
      </EditorProvider>
    );

    fireEvent.click(screen.getByRole('button', { name: 'Open Test Doc' }));
    await screen.findAllByText('studio-test.jpg');

    // Open from Desktop Image -> AI Resolution Enhancer...
    fireEvent.click(screen.getByRole('button', { name: 'Image' }));
    fireEvent.click(screen.getByRole('menuitem', { name: /AI Resolution Enhancer/i }));
    const resDialog = await screen.findByRole('dialog', { name: 'AI Resolution & Clarity Studio' });

    // Switch scale factor to 4x and verify 3200 x 2400 target dimensions
    fireEvent.click(within(resDialog).getByRole('button', { name: /4× Super/i }));
    expect(within(resDialog).getAllByText(/3200 × 2400/).length).toBeGreaterThan(0);

    // Switch preset to Portrait HD Recover and test sliders
    fireEvent.click(within(resDialog).getByRole('button', { name: /Portrait HD Recover/i }));
    const detailSlider = within(resDialog).getByLabelText('Detail Synthesis') as HTMLInputElement;
    expect(detailSlider.value).toBe('48');

    // Run AI Analyze & Auto-Tune (falls back cleanly to local engine without API key)
    fireEvent.click(within(resDialog).getByRole('button', { name: /AI Analyze & Auto-Tune/i }));
    expect(await within(resDialog).findByText(/Acuity Score:/i)).toBeTruthy();
    expect(within(resDialog).getByText(/Local Acuity Engine/i)).toBeTruthy();

    // Close modal and re-open via AiAssistantPanel button
    fireEvent.click(within(resDialog).getByLabelText('Close resolution enhancer'));
    fireEvent.click(screen.getByRole('button', { name: /AI Resolution Studio/i }));
    expect(await screen.findByRole('dialog', { name: 'AI Resolution & Clarity Studio' })).toBeTruthy();
    fireEvent.click(screen.getByLabelText('Close resolution enhancer'));

    // Verify Batch Studio Size & Framing tab includes AI Resolution Boost
    fireEvent.click(screen.getByRole('button', { name: 'Home Screen' }));
    fireEvent.click(screen.getByRole('button', { name: 'Batch Studio' }));
    fireEvent.click(screen.getByRole('button', { name: 'Size & Framing' }));
    const boostHeading = screen.getByText('AI Resolution Boost (Super-Res)');
    const boostCard = boostHeading.parentElement!.parentElement!.parentElement!;
    fireEvent.click(within(boostCard).getByRole('button', { name: '2× HD' }));
    expect(within(boostCard).getByLabelText('Batch Resolution Preset')).toBeTruthy();
    fireEvent.click(screen.getByLabelText('Close batch processor'));

    cleanup();

    // AndroidWorkspace Mobile Editor exposes Super-Res launcher
    const MobileResHarness: React.FC = () => {
      const { openCapturedPhoto, setPlatformMode, setAndroidEditorOpen } = useEditor();
      return (
        <button
          type="button"
          onClick={async () => {
            await openCapturedPhoto('data:image/png;base64,iVBORw0KGgo=', 800, 600, 'mobile-res.jpg');
            setPlatformMode('android');
            setAndroidEditorOpen(true);
          }}
        >
          Boot Mobile Editor
        </button>
      );
    };

    render(
      <EditorProvider>
        <MobileResHarness />
        <AndroidWorkspace />
        <ResolutionEnhanceModal />
      </EditorProvider>
    );
    fireEvent.click(screen.getByRole('button', { name: 'Boot Mobile Editor' }));
    const superResBtn = await screen.findByRole('button', { name: /Super-Res/i });
    fireEvent.click(superResBtn);
    expect(await screen.findByText('AI Resolution & Clarity Studio')).toBeTruthy();
  });

  it('opens Universal Print & Prepress Studio via Ctrl+P and File menu, switches ISO/Photo/units/contact grid, bridges to Super-Res, and exposes Mobile Print', async () => {
    const printSpy = vi.fn();
    const originalPrint = window.print;
    window.print = printSpy;

    try {
      render(
        <EditorProvider>
          <OpenDocHarness />
          <GlobalShortcuts />
          <DesktopWorkspace />
          <PrintModal />
          <ResolutionEnhanceModal />
        </EditorProvider>
      );

      fireEvent.click(screen.getByRole('button', { name: 'Open Test Doc' }));
      await screen.findAllByText('studio-test.jpg');

      // Launch via Ctrl+P
      fireEvent.keyDown(window, { key: 'p', ctrlKey: true });
      const printDialog = await screen.findByRole('dialog', { name: 'Universal Print Studio' });

      // Switch unit from mm to in and choose Photo 4x6 standard
      fireEvent.click(within(printDialog).getByRole('button', { name: /^in$/i }));
      fireEvent.click(within(printDialog).getByRole('button', { name: /^Photo$/i }));
      expect(within(printDialog).getByText(/4\.00 in × 6\.00 in/i)).toBeTruthy();

      // Switch to 12x18 large print so 800x600 doc triggers Low PPI & shows Enhance Resolution button
      const paperSelect = within(printDialog).getByLabelText('Paper Size Preset') as HTMLSelectElement;
      fireEvent.change(paperSelect, { target: { value: 'photo-12x18' } });
      expect(within(printDialog).getByText(/Low Resolution/i)).toBeTruthy();

      // Select 4-Up Grid contact sheet
      fireEvent.click(within(printDialog).getByRole('button', { name: /4-Up Grid/i }));

      // Color & Prepress controls
      fireEvent.click(within(printDialog).getByRole('button', { name: /Color & Prepress/i }));
      expect(within(printDialog).getByLabelText('ICC Color Profile')).toBeTruthy();
      fireEvent.click(within(printDialog).getByLabelText('Increase Copies'));
      expect(within(printDialog).getByRole('button', { name: /Print Now \(2 copies\)/i })).toBeTruthy();

      // Trigger System Print Dialog without throwing or using window.open
      fireEvent.click(within(printDialog).getByRole('button', { name: /Print Now/i }));
      await waitFor(() => {
        expect(printSpy).toHaveBeenCalledTimes(1);
      });

      // Bridge directly from Print Studio low-PPI warning to AI Resolution Enhancer
      fireEvent.click(within(printDialog).getByRole('button', { name: /Enhance Resolution/i }));
      expect(await screen.findByRole('dialog', { name: 'AI Resolution & Clarity Studio' })).toBeTruthy();
      fireEvent.click(screen.getByLabelText('Close resolution enhancer'));

      // Re-open via File -> Print & Prepress Studio...
      fireEvent.click(screen.getByRole('button', { name: 'File' }));
      fireEvent.click(screen.getByRole('menuitem', { name: /Print & Prepress Studio/i }));
      expect(await screen.findByRole('dialog', { name: 'Universal Print Studio' })).toBeTruthy();

      cleanup();

      // Mobile Editor Print button
      const MobilePrintHarness: React.FC = () => {
        const { openCapturedPhoto, setPlatformMode, setAndroidEditorOpen } = useEditor();
        return (
          <button
            type="button"
            onClick={async () => {
              await openCapturedPhoto('data:image/png;base64,iVBORw0KGgo=', 1200, 900, 'mobile-print.jpg');
              setPlatformMode('android');
              setAndroidEditorOpen(true);
            }}
          >
            Boot Mobile Print
          </button>
        );
      };

      render(
        <EditorProvider>
          <MobilePrintHarness />
          <AndroidWorkspace />
          <PrintModal />
        </EditorProvider>
      );
      fireEvent.click(screen.getByRole('button', { name: 'Boot Mobile Print' }));
      const mobilePrintBtn = await screen.findByRole('button', { name: /^Print$/i });
      fireEvent.click(mobilePrintBtn);
      expect(await screen.findByRole('dialog', { name: 'Universal Print Studio' })).toBeTruthy();
    } finally {
      window.print = originalPrint;
    }
  });

  it('displays Neon Lens brand logo in HomeScreen and wires Split Toning, High Pass, Watercolor, Duotone colors, and EXIF export toggle', async () => {
    render(
      <EditorProvider>
        <GlobalShortcuts />
        <OpenDocHarness />
        <DesktopWorkspace />
        <ExportModal />
      </EditorProvider>
    );

    // HomeScreen sidebar displays uploaded Neon Lens brand emblem
    const brandImgs = screen.getAllByAltText('PHOTO MASTER') as HTMLImageElement[];
    expect(brandImgs.length).toBeGreaterThanOrEqual(1);
    expect(brandImgs[0].getAttribute('src')).toBe(
      '/assets/aistudio/Photo_Master_Neon_Lens_Icon_eea1fce2.png'
    );

    // Open document and switch right panel to Adjustments
    fireEvent.click(screen.getByRole('button', { name: 'Open Test Doc' }));
    await screen.findAllByText('studio-test.jpg');
    fireEvent.click(screen.getByRole('button', { name: /Adjustments/i }));

    // Split Toning controls
    expect(screen.getByText('Split Toning')).toBeTruthy();
    const shadowHue = screen.getByLabelText('Split Toning Shadow Hue') as HTMLInputElement;
    fireEvent.change(shadowHue, { target: { value: '195' } });
    expect(shadowHue.value).toBe('195');

    // High Pass & Watercolor sliders
    const hpSlider = screen.getByLabelText('High Pass Detail') as HTMLInputElement;
    fireEvent.change(hpSlider, { target: { value: '24' } });
    expect(hpSlider.value).toBe('24');

    const wcSlider = screen.getByLabelText('Watercolor Paint') as HTMLInputElement;
    fireEvent.change(wcSlider, { target: { value: '55' } });
    expect(wcSlider.value).toBe('55');

    // Enabling Duotone reveals Shadow & Highlight color pickers
    const duotoneCheckbox = screen.getByLabelText('Duotone Split Effect') as HTMLInputElement;
    fireEvent.click(duotoneCheckbox);
    expect(screen.getByLabelText('Duotone Shadow Color')).toBeTruthy();
    expect(screen.getByLabelText('Duotone Highlight Color')).toBeTruthy();

    // Open Export Modal -> JPEG format reveals Preserve Camera EXIF Metadata checkbox
    fireEvent.keyDown(window, { key: 'e', ctrlKey: true });
    const exifCheckbox = (await screen.findByLabelText('Preserve Camera EXIF Metadata')) as HTMLInputElement;
    expect(exifCheckbox.checked).toBe(true);
    fireEvent.click(exifCheckbox);
    expect(exifCheckbox.checked).toBe(false);
  });

  it('creates universal ISO/ANSI paper and 20,000x20,000 px documents across px/pt/mm/in units and toggles CAD Snap Mode & Reference Lines', async () => {
    render(
      <EditorProvider>
        <GlobalShortcuts />
        <OpenDocHarness />
        <NewDocumentModal />
        <DesktopWorkspace />
      </EditorProvider>
    );

    // Open New Document Modal -> test ISO A0-A6 category, unit switching (mm -> pt -> px), and 20,000x20,000px creation
    fireEvent.click(screen.getByRole('button', { name: 'Open New Doc Modal' }));
    expect(screen.getByRole('button', { name: 'ISO A0–A6' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'ISO A0–A6' }));
    fireEvent.click(screen.getByRole('button', { name: /^A0/i }));

    const unitSelect = screen.getByLabelText('Document Unit') as HTMLSelectElement;
    expect(unitSelect.value).toBe('mm');
    // A0 = 841 x 1189 mm @ 300 DPI = 9,933 x 14,043 px
    expect(screen.getByTestId('new-doc-pixel-summary').textContent).toMatch(/9,933 × 14,043 px/);

    // Switch unit to Points (pt) and verify numeric width updates cleanly
    fireEvent.change(unitSelect, { target: { value: 'pt' } });
    const widthInput = screen.getByLabelText('New Document Width') as HTMLInputElement;
    expect(Number(widthInput.value)).toBeGreaterThan(2380);

    // Switch to Pixels and enter max 20,000 x 20,000 capacity
    fireEvent.change(unitSelect, { target: { value: 'px' } });
    fireEvent.change(widthInput, { target: { value: '20000' } });
    const heightInput = screen.getByLabelText('New Document Height') as HTMLInputElement;
    fireEvent.change(heightInput, { target: { value: '20000' } });
    expect(screen.getByTestId('new-doc-pixel-summary').textContent).toMatch(/20,000 × 20,000 px/);

    fireEvent.click(screen.getByRole('button', { name: /Create Document/i }));
    expect(screen.getByTestId('active-doc-dims').textContent).toBe('20000x20000');

    // Reference lines overlay renders on canvas and Snap & Reference popover exposes Endpoint/Midpoint/Intersect/Perpendic toggles
    expect(screen.getByTestId('reference-lines-overlay')).toBeTruthy();

    const snapBtn = screen.getByRole('button', { name: 'Toggle Snap Mode' });
    expect(snapBtn.getAttribute('aria-pressed')).toBe('true');

    fireEvent.click(screen.getByRole('button', { name: 'Snap & Reference Settings' }));
    const snapDialog = await screen.findByRole('dialog', { name: 'Snap Mode & Reference Lines Settings' });
    expect(within(snapDialog).getByRole('button', { name: /Endpoint/i })).toBeTruthy();
    expect(within(snapDialog).getByRole('button', { name: /Midpoint/i })).toBeTruthy();
    expect(within(snapDialog).getByRole('button', { name: /Intersect/i })).toBeTruthy();
    expect(within(snapDialog).getByRole('button', { name: /Perpendic/i })).toBeTruthy();

    // Add Horizontal & Vertical reference lines via popover and toggle Rule of Thirds
    fireEvent.click(within(snapDialog).getByRole('button', { name: '+ H Ref' }));
    fireEvent.click(within(snapDialog).getByRole('button', { name: '+ V Ref' }));
    fireEvent.click(within(snapDialog).getByRole('button', { name: /Thirds Grid/i }));

    // Toggle ruler unit corner button (px -> pt -> mm)
    const unitCycleBtn = screen.getByRole('button', { name: 'Cycle Document Measurement Unit' });
    fireEvent.click(unitCycleBtn);
    expect(screen.getByTestId('active-doc-unit').textContent).toBe('pt@300');
    fireEvent.click(unitCycleBtn);
    expect(screen.getByTestId('active-doc-unit').textContent).toBe('mm@300');

    // Expanded CAD Snap Popover controls (Tangent, Quadrant, Polar Ray, Spacing, Polar Step)
    expect(within(snapDialog).getByRole('button', { name: /Tangent/i })).toBeTruthy();
    expect(within(snapDialog).getByRole('button', { name: /Quadrant/i })).toBeTruthy();
    expect(within(snapDialog).getByRole('button', { name: /Polar Ray/i })).toBeTruthy();
    expect(within(snapDialog).getByRole('button', { name: /Spacing/i })).toBeTruthy();
    const step15Btn = within(snapDialog).getByRole('button', { name: '15°' });
    fireEvent.click(step15Btn);
    expect(step15Btn.className).toContain('bg-cyan-500');
  });

  it('shows Live CAD Numeric Dimension HUD on Shape/Crop tools, exposes DXF export button, and wires AI Vision Subject Mask button', async () => {
    render(
      <EditorProvider>
        <GlobalShortcuts />
        <OpenDocHarness />
        <DesktopWorkspace />
        <ExportModal />
      </EditorProvider>
    );

    fireEvent.click(screen.getByRole('button', { name: 'Open Test Doc' }));
    await screen.findAllByText('studio-test.jpg');

    // Selecting Shape tool activates CAD Numeric Dimension HUD
    const toolsBar = screen.getByLabelText('Docked Tools Bar');
    fireEvent.click(within(toolsBar).getByTitle(/^Rectangle Tool/i));
    expect(screen.getByTestId('active-tool').textContent).toBe('shape');
    const cadHud = await screen.findByTestId('cad-dimension-hud');
    expect(within(cadHud).getByLabelText('CAD Width or Length')).toBeTruthy();
    expect(within(cadHud).getByLabelText('CAD Height')).toBeTruthy();
    expect(within(cadHud).getByLabelText('CAD Angle')).toBeTruthy();

    // Open Export Modal -> AutoCAD DXF option is present
    fireEvent.keyDown(window, { key: 'e', ctrlKey: true });
    expect(await screen.findByText('DXF')).toBeTruthy();
    fireEvent.click(screen.getByLabelText('Close export'));

    // AI Assistant Panel exposes AI Vision Subject Mask button
    fireEvent.click(screen.getByRole('button', { name: 'AI' }));
    expect(await screen.findByTestId('ai-vision-subject-mask-btn')).toBeTruthy();
  });

  it('wires 27 blend modes, Blend If & Smart Filters in LayersPanel, Brush Symmetry/Dual Tip, Image Bit Depth, Color Range Studio & Mesh/Puppet Warp Studio', async () => {
    render(
      <EditorProvider>
        <GlobalShortcuts />
        <OpenDocHarness />
        <DesktopWorkspace />
        <LayersPanel />
        <ColorRangeModal />
        <MeshWarpModal />
      </EditorProvider>
    );

    fireEvent.click(screen.getByRole('button', { name: 'Open Test Doc' }));
    await screen.findAllByText('studio-test.jpg');

    // 1. Brush Symmetry + Dual Tip + 27-mode Brush Blend select
    fireEvent.keyDown(window, { key: 'b' });
    const brushBlendSelect = screen.getByLabelText('Brush Blend Mode') as HTMLSelectElement;
    expect(brushBlendSelect.querySelectorAll('option').length).toBe(27);
    fireEvent.change(brushBlendSelect, { target: { value: 'vivid-light' } });
    expect(brushBlendSelect.value).toBe('vivid-light');

    const symSelect = screen.getByLabelText('Brush Symmetry') as HTMLSelectElement;
    fireEvent.change(symSelect, { target: { value: '6' } });
    expect(symSelect.value).toBe('6');
    const dualTipBtn = screen.getByRole('button', { name: 'Dual Tip' });
    fireEvent.click(dualTipBtn);
    expect(dualTipBtn.className).toContain('bg-sky-500');

    // 2. LayersPanel: 27 blend modes, Blend If & Smart Filters inside fx drawer
    const layerBlendSelect = screen.getByLabelText('Layer Blend Mode') as HTMLSelectElement;
    expect(layerBlendSelect.querySelectorAll('option').length).toBe(27);
    fireEvent.change(layerBlendSelect, { target: { value: 'linear-burn' } });
    expect(layerBlendSelect.value).toBe('linear-burn');

    const fxBtn = screen.getByTitle(/Layer Styles, Blend If & Smart Filters/i);
    fireEvent.click(fxBtn);
    expect(screen.getByLabelText('Blend If This Layer Min')).toBeTruthy();

    const addSfSelect = screen.getByLabelText('Add Smart Filter') as HTMLSelectElement;
    fireEvent.change(addSfSelect, { target: { value: 'unsharp-mask' } });
    expect(screen.getByLabelText('Unsharp Mask Amount')).toBeTruthy();

    // 3. Image -> Mode: 16-bit / Channel
    fireEvent.click(screen.getByRole('button', { name: 'Image' }));
    fireEvent.click(screen.getByRole('menuitem', { name: /Mode: 16-bit \/ Channel/i }));
    expect(screen.getByTestId('toast-msg').textContent).toMatch(/16-bit\/Channel/i);

    // 4. Select -> Color Range (CIELAB)...
    fireEvent.click(screen.getByRole('button', { name: 'Select' }));
    fireEvent.click(screen.getByRole('menuitem', { name: /Color Range \(CIELAB\)/i }));
    const colorRangeDialog = await screen.findByRole('dialog', { name: 'Color Range Studio' });
    expect(within(colorRangeDialog).getByLabelText('Color Range Fuzziness')).toBeTruthy();
    fireEvent.click(within(colorRangeDialog).getByRole('button', { name: /Create Selection/i }));
    expect(screen.queryByRole('dialog', { name: 'Color Range Studio' })).toBeNull();

    // 5. Edit -> Mesh & Puppet Warp Studio...
    fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
    fireEvent.click(screen.getByRole('menuitem', { name: /Mesh & Puppet Warp Studio/i }));
    const warpDialog = await screen.findByRole('dialog', { name: 'Mesh and Puppet Warp Studio' });
    fireEvent.click(within(warpDialog).getByRole('button', { name: /Puppet Pins/i }));
    expect(within(warpDialog).getByLabelText('Puppet Mesh Rigidity')).toBeTruthy();
    fireEvent.click(within(warpDialog).getByLabelText('Close Warp Studio'));
  });

  it('supports Nested Smart Object Editor, Layer Comps, Adjustment Layer Presets, Tile Cache readout, Bezier Exclude, Face-Aware Liquify, Content-Aware Scale & HDR/SWOP Export', async () => {
    const NextTierHarness: React.FC = () => {
      const { setLiquifyModalOpen, setExportModalOpen, savePenPath } = useEditor();
      return (
        <div>
          <button type="button" onClick={() => setLiquifyModalOpen(true)}>
            Open Liquify Modal
          </button>
          <button type="button" onClick={() => setExportModalOpen(true)}>
            Open HDR Export
          </button>
          <button
            type="button"
            onClick={() => {
              savePenPath(
                [
                  { x: 0.1, y: 0.1 },
                  { x: 0.6, y: 0.1 },
                  { x: 0.6, y: 0.6 },
                ],
                true,
                'Shape A'
              );
              savePenPath(
                [
                  { x: 0.3, y: 0.1 },
                  { x: 0.8, y: 0.1 },
                  { x: 0.8, y: 0.6 },
                ],
                true,
                'Shape B'
              );
            }}
          >
            Seed Exclude Paths
          </button>
        </div>
      );
    };

    render(
      <EditorProvider>
        <GlobalShortcuts />
        <OpenDocHarness />
        <NextTierHarness />
        <DesktopWorkspace />
        <LayersPanel />
        <PropertiesPanel />
        <PathsPanel />
        <LiquifyModal />
        <ContentAwareScaleModal />
        <ExportModal />
      </EditorProvider>
    );

    fireEvent.click(screen.getByRole('button', { name: 'Open Test Doc' }));
    await screen.findAllByText('studio-test.jpg');

    // 1. PropertiesPanel shows Virtual Tile Cache geometry readout
    expect(screen.getAllByText('Tile Cache').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText(/256px ·/).length).toBeGreaterThanOrEqual(1);

    // 2. Smart Object: Convert -> Edit Contents -> Nested Banner -> Save & Return
    const layerRow = screen.getAllByText('Original Photo')[0];
    fireEvent.contextMenu(layerRow);
    fireEvent.click(screen.getByRole('button', { name: /Convert to Smart Object/i }));
    const editContentsBtn = await screen.findByRole('button', { name: 'Edit Contents' });
    fireEvent.click(editContentsBtn);
    expect(await screen.findByText(/Editing Smart Object Contents:/i)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Save & Return/i }));
    await waitFor(() => expect(screen.queryByText(/Editing Smart Object Contents:/i)).toBeNull());

    // 3. Layer Comps: Open drawer -> Capture Comp -> Apply -> Delete
    fireEvent.click(screen.getAllByRole('button', { name: /Layer Comps/i })[0]);
    const compInput = screen.getByPlaceholderText('Comp name...');
    fireEvent.change(compInput, { target: { value: 'Hero Daylight' } });
    fireEvent.click(screen.getByRole('button', { name: /\+ Capture Comp/i }));
    expect(await screen.findByText('Hero Daylight')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Apply' }));
    fireEvent.click(screen.getByLabelText('Delete comp Hero Daylight'));
    expect(screen.queryByText('Hero Daylight')).toBeNull();

    // 4. Adjustment Layer Preset Picker -> adds Curves Adjustment & exposes live Exposure slider
    fireEvent.click(screen.getAllByTitle(/Create New Fill or Adjustment Layer/i)[0]);
    fireEvent.click(screen.getByRole('button', { name: 'Curves' }));
    expect(await screen.findByLabelText('Adjustment Layer Exposure')).toBeTruthy();

    // 5. PathsPanel exposes Exclude boolean button and executes XOR path combine
    fireEvent.click(screen.getByRole('button', { name: 'Seed Exclude Paths' }));
    fireEvent.click(screen.getAllByRole('button', { name: /^exclude$/i })[0]);
    expect((await screen.findAllByText(/EXCLUDE Path/i)).length).toBeGreaterThan(0);

    // 6. Content-Aware Scale Modal opens from Edit menu
    fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
    fireEvent.click(screen.getByRole('menuitem', { name: /Content-Aware Scale/i }));
    const casDialog = await screen.findByRole('dialog', { name: 'Content-Aware Scale' });
    expect(within(casDialog).getByLabelText('Content-Aware Target Width')).toBeTruthy();
    fireEvent.click(within(casDialog).getByLabelText('Close Content-Aware Scale'));

    // 7. LiquifyModal exposes Reconstruct brush & Face-Aware sliders
    fireEvent.click(screen.getByRole('button', { name: 'Open Liquify Modal' }));
    expect(await screen.findByRole('button', { name: 'Reconstruct' })).toBeTruthy();
    expect(screen.getByLabelText('Face Eye Size')).toBeTruthy();
    expect(screen.getByLabelText('Face Smile')).toBeTruthy();
    expect(screen.getByLabelText('Face Jawline')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));

    // 8. ExportModal exposes HDR format + ProPhoto RGB & US SWOP v2 CMYK ICC options
    fireEvent.click(screen.getByRole('button', { name: 'Open HDR Export' }));
    expect(await screen.findByRole('button', { name: /^HDR$/i })).toBeTruthy();
    const iccSelect = screen.getByLabelText('ICC Color Profile') as HTMLSelectElement;
    expect(within(iccSelect).getByText(/ProPhoto RGB/i)).toBeTruthy();
    expect(within(iccSelect).getByText(/SWOP.*v2/i)).toBeTruthy();
    fireEvent.click(screen.getByLabelText('Close export'));
  });

  it('wires Motion Timeline, Neural Portrait/Restoration, TAC 300%, Variable Fonts, and EXR/TIFF16/PDFX1A/GIF ExportModal', async () => {
    const { TimelinePanel } = await import('../panels/TimelinePanel');

    const NextLevelHarness: React.FC = () => {
      const { setExportModalOpen, addLayer } = useEditor();
      return (
        <div>
          <button type="button" onClick={() => setExportModalOpen(true)}>
            Open NextLevel Export
          </button>
          <button
            type="button"
            onClick={() =>
              addLayer('text', {
                textContent: 'Studio Variable Type',
                fontWeight: 650,
                fontWidth: 115,
              })
            }
          >
            Seed Variable Text Layer
          </button>
        </div>
      );
    };

    render(
      <EditorProvider>
        <OpenDocHarness />
        <NextLevelHarness />
        <TimelinePanel />
        <AiAssistantPanel />
        <PropertiesPanel />
        <ExportModal />
      </EditorProvider>
    );

    fireEvent.click(screen.getByRole('button', { name: 'Open Test Doc' }));
    await screen.findAllByText('studio-test.jpg');

    // Timeline Panel: + Keyframe & Export GIF controls
    const addKfBtn = screen.getByRole('button', { name: /\+ Keyframe/i });
    fireEvent.click(addKfBtn);
    expect(await screen.findByText(/1 keys/i)).toBeTruthy();
    expect(screen.getByRole('button', { name: /Export GIF/i })).toBeTruthy();

    // AiAssistantPanel: Neural Portrait Retouch, Restore Old Photo & Expand Canvas +15%
    expect(screen.getByRole('button', { name: /Portrait Retouch/i })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Restore Old Photo/i })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Expand Canvas \+15%/i })).toBeTruthy();

    // PropertiesPanel: TAC 300% Ink-Limit Heatmap toggle & Variable Font sliders
    const tacCheckbox = screen.getByLabelText(/TAC 300% Ink-Limit Heatmap/i) as HTMLInputElement;
    fireEvent.click(tacCheckbox);
    expect(tacCheckbox.checked).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: 'Seed Variable Text Layer' }));
    expect(await screen.findByLabelText('Variable Font Weight')).toBeTruthy();
    expect(screen.getByLabelText('Variable Font Width')).toBeTruthy();
    expect(screen.getByLabelText('Variable Font Slant')).toBeTruthy();

    // ExportModal: EXR, TIFF 16, PDF/X-1a, GIF buttons + GIF settings
    fireEvent.click(screen.getByRole('button', { name: 'Open NextLevel Export' }));
    expect(await screen.findByRole('button', { name: /^EXR$/i })).toBeTruthy();
    expect(screen.getByRole('button', { name: /^TIFF 16$/i })).toBeTruthy();
    expect(screen.getByRole('button', { name: /^PDF\/X-1a$/i })).toBeTruthy();
    const gifBtn = screen.getByRole('button', { name: /^GIF$/i });
    fireEvent.click(gifBtn);
    expect(await screen.findByLabelText('GIF Export FPS')).toBeTruthy();
    expect(screen.getByLabelText('GIF Export Frames')).toBeTruthy();
    expect(screen.getByLabelText('Loop GIF Forever')).toBeTruthy();
    fireEvent.click(screen.getByLabelText('Close export'));

    // Timeline Motion Presets & Step controls
    fireEvent.click(screen.getByRole('button', { name: 'Next Frame' }));
    expect(screen.getByLabelText('Keyframe Easing')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Ken Burns' }));
    expect(await screen.findByText(/2 keys/i)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Pause Animation/i }));

    cleanup();

    // Android Animate drawer renders TimelinePanel cleanly
    const MobileAnimHarness: React.FC = () => {
      const { openCapturedPhoto, setPlatformMode, setAndroidEditorOpen } = useEditor();
      return (
        <button
          type="button"
          onClick={async () => {
            await openCapturedPhoto('data:image/png;base64,iVBORw0KGgo=', 800, 600, 'mobile-anim.jpg');
            setPlatformMode('android');
            setAndroidEditorOpen(true);
          }}
        >
          Boot Mobile Anim
        </button>
      );
    };

    render(
      <EditorProvider>
        <MobileAnimHarness />
        <AndroidWorkspace />
      </EditorProvider>
    );
    fireEvent.click(screen.getByRole('button', { name: 'Boot Mobile Anim' }));
    const animDrawerBtn = await screen.findByRole('button', { name: /^Animate$/i });
    fireEvent.click(animDrawerBtn);
    expect(await screen.findByText('Motion Timeline')).toBeTruthy();
  });

  it('supports WebGPU toggle, Cubic-Bezier animation curves & APNG/WebM/MP4 export, CMYK plates + LPI halftone, and Filter Script Sandbox', async () => {
    const ProStudioHarness: React.FC = () => {
      const { setSettingsModalOpen, setExportModalOpen } = useEditor();
      return (
        <div>
          <button type="button" onClick={() => setSettingsModalOpen(true)}>
            Open Pro Settings
          </button>
          <button type="button" onClick={() => setExportModalOpen(true)}>
            Open Pro Export
          </button>
        </div>
      );
    };

    render(
      <EditorProvider>
        <OpenDocHarness />
        <ProStudioHarness />
        <SettingsModal />
        <TimelinePanel />
        <ChannelsPanel />
        <ActionsPanel />
        <ExportModal />
      </EditorProvider>
    );

    fireEvent.click(screen.getByRole('button', { name: 'Open Test Doc' }));
    await screen.findAllByText('studio-test.jpg');

    // SettingsModal: WebGPU Compute Shaders checkbox
    fireEvent.click(screen.getByRole('button', { name: 'Open Pro Settings' }));
    const webGpuCheckbox = (await screen.findByLabelText('WebGPU Compute Shaders')) as HTMLInputElement;
    expect(webGpuCheckbox.checked).toBe(true);
    fireEvent.click(webGpuCheckbox);
    expect(webGpuCheckbox.checked).toBe(false);
    fireEvent.click(screen.getByLabelText('Close settings'));

    // TimelinePanel: Bezier easing curve SVG + Blur (px) control + APNG / Video button
    fireEvent.click(screen.getByRole('button', { name: /\+ Keyframe/i }));
    const easingSelect = (await screen.findByLabelText('Keyframe Easing')) as HTMLSelectElement;
    fireEvent.change(easingSelect, { target: { value: 'bezier' } });
    expect(await screen.findByText('Cubic-Bezier Speed Curve')).toBeTruthy();
    expect(screen.getByLabelText('Keyframe Blur')).toBeTruthy();
    expect(screen.getByRole('button', { name: /APNG \/ Video/i })).toBeTruthy();

    // ChannelsPanel: CMYK ink plates + Halftone LPI slider
    fireEvent.click(screen.getByRole('button', { name: 'Isolate C Plate' }));
    expect(await screen.findByRole('button', { name: 'Reset CMYK' })).toBeTruthy();
    const lpiSlider = screen.getByLabelText('Halftone Screen LPI') as HTMLInputElement;
    fireEvent.change(lpiSlider, { target: { value: '85' } });
    expect(lpiSlider.value).toBe('85');

    // ActionsPanel: Filter Script Sandbox syntax validation + code editing
    const scriptArea = screen.getByLabelText('Filter Script Code') as HTMLTextAreaElement;
    expect(screen.getByRole('button', { name: /Run Pixel Script/i })).toBeTruthy();
    fireEvent.change(scriptArea, { target: { value: 'r = window.alert(1);' } });
    expect(await screen.findByText('Syntax Error')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Cyanotype Darkroom/i }));
    expect(screen.queryByText('Syntax Error')).toBeNull();

    // ExportModal: APNG, WEBM, MP4 format options
    fireEvent.click(screen.getByRole('button', { name: 'Open Pro Export' }));
    expect(await screen.findByRole('button', { name: /^APNG$/i })).toBeTruthy();
    expect(screen.getByRole('button', { name: /^WEBM$/i })).toBeTruthy();
    expect(screen.getByRole('button', { name: /^MP4$/i })).toBeTruthy();
  });

  it('supports panel docking left/right/floating, magnetic snap toggle, custom workspace presets, and drag-and-drop studio actions', async () => {
    const TwoDocHarness: React.FC = () => {
      const { openCapturedPhoto, documents, setShowHomeScreen } = useEditor();
      return (
        <div>
          <button
            type="button"
            onClick={async () => {
              await openCapturedPhoto('data:image/png;base64,iVBORw0KGgo=', 640, 480, 'first-doc.jpg');
              await openCapturedPhoto('data:image/png;base64,iVBORw0KGgo=', 640, 480, 'second-doc.jpg');
              setShowHomeScreen(false);
            }}
          >
            Open Two Docs
          </button>
          <span data-testid="doc-order">{documents.map((d) => d.name).join('|')}</span>
        </div>
      );
    };

    render(
      <EditorProvider>
        <TwoDocHarness />
        <DesktopWorkspace />
      </EditorProvider>
    );

    fireEvent.click(screen.getByRole('button', { name: 'Open Two Docs' }));
    await screen.findByText('first-doc.jpg');
    await screen.findByText('second-doc.jpg');
    expect(screen.getByTestId('doc-order').textContent).toBe('first-doc.jpg|second-doc.jpg');

    // Drag second-doc tab onto first-doc tab to reorder
    const docStore: Record<string, string> = {};
    const docDt = {
      dataTransfer: {
        types: ['application/x-pm-doc'],
        effectAllowed: 'move',
        setData: (k: string, v: string) => {
          docStore[k] = v;
        },
        getData: (k: string) => docStore[k] || '',
      },
    };
    const tab2 = screen.getByText('second-doc.jpg').closest('[draggable="true"]')!;
    const tab1 = screen.getByText('first-doc.jpg').closest('[draggable="true"]')!;
    fireEvent.dragStart(tab2, docDt);
    fireEvent.dragOver(tab1, docDt);
    fireEvent.drop(tab1, docDt);
    expect(screen.getByTestId('doc-order').textContent).toBe('second-doc.jpg|first-doc.jpg');

    // Switch to Essentials (puts Layers active) then Float active Layers panel, then dock Left
    fireEvent.change(screen.getByLabelText('Workspace Preset'), { target: { value: 'Essentials' } });
    fireEvent.click(screen.getByLabelText('Float Active Panel'));
    expect(await screen.findByLabelText('Floating Layers Panel')).toBeTruthy();

    fireEvent.click(screen.getByLabelText('Dock Layers Left'));
    expect(await screen.findByLabelText('Left Studio Dock')).toBeTruthy();
    expect(screen.queryByLabelText('Floating Layers Panel')).toBeNull();

    // Save custom workspace preset & toggle magnetic snap via inline manager (no window.prompt)
    fireEvent.click(screen.getByLabelText('Manage Workspace Presets'));
    const mgrDialog = await screen.findByRole('dialog', { name: 'Workspace Presets Manager' });
    const snapBtn = within(mgrDialog).getByRole('button', { name: /Magnetic Snap/i });
    expect(snapBtn.getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(snapBtn);
    expect(snapBtn.getAttribute('aria-pressed')).toBe('false');

    const nameInput = within(mgrDialog).getByLabelText('Workspace preset name');
    fireEvent.change(nameInput, { target: { value: 'Studio Left Layers' } });
    fireEvent.submit(nameInput.closest('form')!);

    const wsSelect = screen.getByLabelText('Workspace Preset') as HTMLSelectElement;
    expect(wsSelect.value).toBe('Studio Left Layers');

    // Switch back to Essentials (closes Left Studio Dock), then restore custom preset
    fireEvent.change(wsSelect, { target: { value: 'Essentials' } });
    expect(screen.queryByLabelText('Left Studio Dock')).toBeNull();
    fireEvent.change(wsSelect, { target: { value: 'Studio Left Layers' } });
    expect(await screen.findByLabelText('Left Studio Dock')).toBeTruthy();

    // Delete custom workspace preset
    fireEvent.click(screen.getByLabelText('Delete workspace Studio Left Layers'));
    expect(wsSelect.value).toBe('Essentials');

    // Drag a color swatch from ColorPanel onto CanvasStage and drag a preset onto CanvasStage
    cleanup();
    const DragDropHarness: React.FC = () => {
      const { brushColor, activeDoc } = useEditor();
      return (
        <div>
          <span data-testid="fg-hex">{brushColor}</span>
          <span data-testid="active-preset">{activeDoc?.activePresetId ?? 'none'}</span>
          <span data-testid="dd-layer-count">{activeDoc?.layers.length ?? 0}</span>
        </div>
      );
    };
    render(
      <EditorProvider>
        <OpenDocHarness />
        <DragDropHarness />
        <DesktopWorkspace />
        <ColorPanel />
      </EditorProvider>
    );

    fireEvent.click(screen.getByRole('button', { name: 'Open Test Doc' }));
    await screen.findAllByText('studio-test.jpg');

    const swatchBtn = screen.getByLabelText('Color Swatch #10b981');
    const canvasViewport = screen.getByTestId('canvas-stage-viewport');
    const swatchStore: Record<string, string> = {};
    const swatchDt = {
      dataTransfer: {
        types: ['application/x-pm-color'],
        effectAllowed: 'copy',
        setData: (k: string, v: string) => {
          swatchStore[k] = v;
        },
        getData: (k: string) => swatchStore[k] || '',
      },
    };
    fireEvent.dragStart(swatchBtn, swatchDt);
    fireEvent.drop(canvasViewport, swatchDt);
    expect(screen.getByTestId('fg-hex').textContent?.toLowerCase()).toBe('#10b981');

    // Drag a preset card from PresetsPanel onto CanvasStage
    const tealMatches = await screen.findAllByText('Teal & Orange');
    const cinemaCard = tealMatches[0].closest('[draggable="true"]')!;
    const presetStore: Record<string, string> = {};
    const presetDt = {
      dataTransfer: {
        types: ['application/x-pm-preset'],
        effectAllowed: 'copy',
        setData: (k: string, v: string) => {
          presetStore[k] = v;
        },
        getData: (k: string) => presetStore[k] || '',
      },
    };
    fireEvent.dragStart(cinemaCard, presetDt);
    fireEvent.drop(canvasViewport, presetDt);
    expect(screen.getByTestId('active-preset').textContent).not.toBe('none');

    // Switch to Essentials so LayersPanel is open, add a layer, and drop it onto Trash icon to delete
    fireEvent.change(screen.getByLabelText('Workspace Preset'), { target: { value: 'Essentials' } });
    fireEvent.click(screen.getByRole('button', { name: /New Layer/i }));
    const blankLayerTitle = await screen.findByText('Blank Paint Layer');
    expect(screen.getByTestId('dd-layer-count').textContent).toBe('2');

    const layerRow = blankLayerTitle.closest('[draggable="true"]')!;
    const trashBtn = screen.getByLabelText('Delete Selected Layer');
    const layerStore: Record<string, string> = {};
    const layerDt = {
      dataTransfer: {
        types: ['text/plain'],
        effectAllowed: 'move',
        setData: (k: string, v: string) => {
          layerStore[k] = v;
        },
        getData: (k: string) => layerStore[k] || '',
      },
    };
    fireEvent.dragStart(layerRow, layerDt);
    fireEvent.dragOver(trashBtn, layerDt);
    fireEvent.drop(trashBtn, layerDt);
    expect(screen.getByTestId('dd-layer-count').textContent).toBe('1');
  });

  it('supports 3D Product Mockup Studio modal, Vector Gradient & OpenType properties, Layers folder nesting + fx drag-copy, and Crash Recovery banner', async () => {
    // 1. Seed a Crash Recovery Snapshot before mounting DesktopWorkspace
    await saveCrashRecoverySnapshot({
      id: 'recovered-doc-99',
      name: 'recovered-session.pmaster',
      originalDataUrl: 'data:image/png;base64,iVBORw0KGgo=',
      width: 1000,
      height: 750,
      activePresetId: null,
      presetIntensity: 100,
      manualAdjustments: {},
      layers: [
        {
          id: 'rec-l1',
          name: 'Base',
          type: 'image',
          visible: true,
          locked: false,
          opacity: 100,
          blendMode: 'source-over',
        },
      ],
      selectedLayerId: 'rec-l1',
      crop: null,
      history: [],
      historyIndex: 0,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    });

    const PillarHarness: React.FC = () => {
      const {
        activeDoc,
        addLayer,
        setMockup3dModalOpen,
        mockup3dModalOpen,
        updateLayerProps,
      } = useEditor();
      return (
        <div>
          <button type="button" onClick={() => addLayer('group', { name: 'UI Group' })}>
            Add Test Group
          </button>
          <button
            type="button"
            onClick={() =>
              addLayer('shape', {
                name: 'Vector Badge',
                shapeKind: 'rounded',
                fillColor: '#38bdf8',
                effects: {
                  dropShadow: {
                    enabled: true,
                    offsetX: 4,
                    offsetY: 6,
                    blur: 14,
                    color: '#000000',
                    opacity: 65,
                  },
                },
              })
            }
          >
            Add Vector Badge
          </button>
          <button
            type="button"
            onClick={() =>
              addLayer('text', {
                name: 'Editorial Type',
                textContent: 'fi fl Craft',
                openTypeLigatures: true,
              })
            }
          >
            Add Editorial Type
          </button>
          <button
            type="button"
            onClick={() => {
              const target = activeDoc?.layers.find((l) => l.name === 'Original Photo');
              if (target) updateLayerProps(target.id, { effects: undefined }, false);
              setMockup3dModalOpen(true);
            }}
          >
            Open 3D Mockup
          </button>
          <span data-testid="layer-summary">
            {activeDoc?.layers.map((l) => `${l.name}:${l.parentId ?? 'root'}:${Boolean(l.effects?.dropShadow?.enabled)}`).join('|') ?? ''}
          </span>
          <Mockup3DModal open={mockup3dModalOpen} onClose={() => setMockup3dModalOpen(false)} />
        </div>
      );
    };

    render(
      <EditorProvider>
        <OpenDocHarness />
        <PillarHarness />
        <DesktopWorkspace />
        <PropertiesPanel />
        <ColorPanel />
      </EditorProvider>
    );

    // Crash Recovery Banner appears & restores snapshot cleanly
    const restoreBtn = await screen.findByRole('button', { name: /Restore Unsaved Session/i });
    fireEvent.click(restoreBtn);
    await waitFor(() => expect(screen.getByTestId('active-doc-name').textContent).toBe('recovered-session.pmaster'));
    await clearCrashRecoverySnapshot();

    // Open standard test doc & switch to Compositing workspace
    fireEvent.click(screen.getByRole('button', { name: 'Open Test Doc' }));
    await screen.findAllByText('studio-test.jpg');
    fireEvent.change(screen.getByLabelText('Workspace Preset'), { target: { value: 'Compositing' } });

    // Add Group Folder + Vector Shape (with fx) + Text layer
    fireEvent.click(screen.getByRole('button', { name: 'Add Test Group' }));
    fireEvent.click(screen.getByRole('button', { name: 'Add Vector Badge' }));

    // Vector Shape Gradient Fill + Stroke Profile + Boolean Mode controls in PropertiesPanel
    expect(await screen.findByText('Vector Fill Gradient')).toBeTruthy();
    expect(screen.getByLabelText('Shape Stroke Profile')).toBeTruthy();
    expect(screen.getByLabelText('Compound Boolean Operation')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /^linear$/i }));

    // Drag a ColorPanel swatch onto Gradient Stop #0
    const gradSwatch = screen.getByLabelText('Color Swatch #10b981');
    const stopDropTarget = await screen.findByLabelText('Gradient Stop 1 Color');
    const gradStore: Record<string, string> = {};
    const gradDt = {
      dataTransfer: {
        types: ['application/x-pm-color'],
        effectAllowed: 'copy',
        setData: (k: string, v: string) => {
          gradStore[k] = v;
        },
        getData: (k: string) => gradStore[k] || '',
      },
    };
    fireEvent.dragStart(gradSwatch, gradDt);
    fireEvent.drop(stopDropTarget, gradDt);

    // ColorPanel image palette dropzone is rendered
    expect(screen.getByText(/Drop image here or browse for 8-color palette/i)).toBeTruthy();

    // OpenType Controls & Glyphs Grid on Text layer
    fireEvent.click(screen.getByRole('button', { name: 'Add Editorial Type' }));
    expect(await screen.findByLabelText('OpenType Ligatures')).toBeTruthy();
    expect(screen.getByLabelText('Stylistic Set')).toBeTruthy();
    const glyphBtn = screen.getByTitle('Insert glyph —');
    fireEvent.click(glyphBtn);

    // Drag Editorial Type layer onto UI Group folder to nest, then click Un-nest
    const textRow = screen.getByText('Editorial Type').closest('[draggable="true"]')!;
    const groupRow = screen.getByText('UI Group').closest('[draggable="true"]')!;
    const nestStore: Record<string, string> = {};
    const nestDt = {
      altKey: false,
      dataTransfer: {
        types: ['text/plain'],
        effectAllowed: 'move',
        setData: (k: string, v: string) => {
          nestStore[k] = v;
        },
        getData: (k: string) => nestStore[k] || '',
      },
    };
    fireEvent.dragStart(textRow, nestDt);
    fireEvent.dragOver(groupRow, nestDt);
    fireEvent.drop(groupRow, nestDt);
    expect(screen.getByTestId('toast-msg').textContent).toMatch(/Nested layer into group/i);

    const unnestBtn = await screen.findByRole('button', { name: /Un-nest/i });
    fireEvent.click(unnestBtn);
    expect(screen.getByTestId('toast-msg').textContent).toMatch(/Moved layer out of group/i);

    // Drag fx badge from Vector Badge onto Original Photo to copy layer effects
    const badgeRow = screen.getByText('Vector Badge').closest('div[draggable="true"]') as HTMLElement;
    const fxDragChip = within(badgeRow).getByTitle(/Drag fx badge onto another layer to copy styles/i);
    const origRow = screen.getByText('Original Photo').closest('[draggable="true"]')!;
    const fxStore: Record<string, string> = {};
    const fxDt = {
      dataTransfer: {
        types: ['application/x-pm-fx'],
        effectAllowed: 'copy',
        setData: (k: string, v: string) => {
          fxStore[k] = v;
        },
        getData: (k: string) => fxStore[k] || '',
      },
    };
    fireEvent.dragStart(fxDragChip, fxDt);
    fireEvent.dragOver(origRow, fxDt);
    fireEvent.drop(origRow, fxDt);
    expect(screen.getByTestId('toast-msg').textContent).toMatch(/Copied layer styles \(fx\)/i);

    // Soft-Proof Rendering Intent & BPC controls
    expect(screen.getByLabelText('Soft-Proof Rendering Intent')).toBeTruthy();
    expect(screen.getByLabelText('Black Point Compensation')).toBeTruthy();

    // 3D Product Mockup Modal opens cleanly in jsdom & allows switching 3D model + finish
    fireEvent.click(screen.getByRole('button', { name: 'Open 3D Mockup' }));
    const mockupDialog = await screen.findByRole('dialog', { name: '3D Product Mockup & Extrusion Studio' });
    expect(within(mockupDialog).getByText('3D Product Mockup & Extrusion Studio')).toBeTruthy();
    fireEvent.click(within(mockupDialog).getByRole('button', { name: /Ceramic Mug/i }));
    fireEvent.change(within(mockupDialog).getByLabelText('Surface Finish'), { target: { value: 'gloss-ceramic' } });
    fireEvent.click(within(mockupDialog).getByLabelText('Close 3D Studio'));
  });

  it('supports interactive vertex editing, reorderable Smart Filters, Brush Dynamics, Ghost Overlay, Local Vault, Viewfinder & Video Extractor', async () => {
    const NextStageHarness: React.FC = () => {
      const {
        addLayer,
        saveCurrentProject,
        setCameraModalOpen,
        setVideoExtractModalOpen,
        setActiveTool,
        setShowHomeScreen,
      } = useEditor();
      return (
        <div>
          <button
            type="button"
            onClick={() =>
              addLayer('shape', {
                name: 'Editable Crest',
                shapeKind: 'rounded',
                x: 0.25,
                y: 0.25,
                width: 0.4,
                height: 0.3,
              })
            }
          >
            Add Editable Crest
          </button>
          <button type="button" onClick={() => void saveCurrentProject()}>
            Save Vault Copy
          </button>
          <button type="button" onClick={() => setShowHomeScreen(true)}>
            Go Home Vault
          </button>
          <button type="button" onClick={() => setCameraModalOpen(true)}>
            Open Camera Modal
          </button>
          <button type="button" onClick={() => setVideoExtractModalOpen(true)}>
            Open Video Modal
          </button>
          <button type="button" onClick={() => setActiveTool('clone-stamp')}>
            Arm Clone Tool
          </button>
        </div>
      );
    };

    render(
      <EditorProvider>
        <GlobalShortcuts />
        <OpenDocHarness />
        <NextStageHarness />
        <CameraCaptureModal />
        <VideoExtractModal />
        <DesktopWorkspace />
      </EditorProvider>
    );

    fireEvent.click(screen.getByRole('button', { name: 'Open Test Doc' }));
    await screen.findAllByText('studio-test.jpg');

    // 1. Add shape layer -> switch to Properties & click Edit Vertices -> VertexPathEditor overlay mounts
    fireEvent.change(screen.getByLabelText('Workspace Preset'), { target: { value: 'Compositing' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add Editable Crest' }));

    const propTabs = screen.getAllByRole('button', { name: /Properties/i });
    fireEvent.click(propTabs[0]);
    const editVertBtn = await screen.findByRole('button', { name: /Edit Vertices/i });
    fireEvent.click(editVertBtn);

    const vertexOverlay = await screen.findByTestId('vertex-path-editor-overlay');
    expect(within(vertexOverlay).getByText(/Editable Crest/i)).toBeTruthy();
    expect(within(vertexOverlay).getByText('(8 pts)')).toBeTruthy();

    // Insert a vertex directly on canvas bar
    fireEvent.click(within(vertexOverlay).getByRole('button', { name: '+ Vertex' }));
    expect(within(vertexOverlay).getByText('(9 pts)')).toBeTruthy();
    fireEvent.click(within(vertexOverlay).getByRole('button', { name: 'Done' }));
    expect(screen.queryByTestId('vertex-path-editor-overlay')).toBeNull();

    // 2. Brush Dynamics new sliders & Clone Ghost Overlay button
    fireEvent.keyDown(window, { key: 'b' });
    fireEvent.click(screen.getByRole('button', { name: /Dynamics/i }));
    expect(screen.getByLabelText('Brush Scatter Jitter')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Arm Clone Tool' }));
    expect(screen.getByRole('button', { name: /Ghost Overlay/i })).toBeTruthy();

    // 3. Convert Original Photo to Smart Object, add two filters, invert filter mask, reorder
    const layersTabs = screen.getAllByRole('button', { name: /^Layers$/i });
    fireEvent.click(layersTabs[0]);
    const origRow = screen.getByText('Original Photo');
    fireEvent.contextMenu(origRow);
    fireEvent.click(screen.getByRole('button', { name: /Convert to Smart Object/i }));
    const fxBtns = screen.getAllByRole('button', { name: /^fx$/i });
    fireEvent.click(fxBtns[0]);
    const addFilterSelect = await screen.findByLabelText('Add Smart Filter');
    fireEvent.change(addFilterSelect, { target: { value: 'unsharp-mask' } });
    fireEvent.click(screen.getByLabelText('Invert Filter Mask'));
    expect(screen.getByLabelText('Move Unsharp Mask Up')).toBeTruthy();

    // 4. Studio Viewfinder toggles (Zebra, Focus Peaking, Aspect Guide, HDR Bracket button)
    fireEvent.click(screen.getByRole('button', { name: 'Open Camera Modal' }));
    expect(await screen.findByText('Studio Viewfinder')).toBeTruthy();
    fireEvent.click(screen.getByLabelText('Toggle Zebra Exposure Warning'));
    fireEvent.click(screen.getByLabelText('Toggle Focus Peaking'));
    fireEvent.change(screen.getByLabelText('Viewfinder Aspect Guide'), { target: { value: '4:5' } });
    expect(screen.getByLabelText('Capture 3-Shot HDR Bracket')).toBeTruthy();
    fireEvent.click(screen.getByLabelText('Close camera'));

    // 5. Video-to-Layers & Cinemagraph Extractor Modal
    fireEvent.click(screen.getByRole('button', { name: 'Open Video Modal' }));
    expect(await screen.findByText('Video-to-Layers & Cinemagraph Extractor')).toBeTruthy();
    fireEvent.click(screen.getByLabelText('Close Video Extractor'));

    // 6. Save project to Local Project Vault & verify HomeScreen Vault Search / Rename / Duplicate
    fireEvent.click(screen.getByRole('button', { name: 'Save Vault Copy' }));
    await waitFor(() => expect(screen.getByTestId('toast-msg').textContent).toMatch(/Project saved locally/i));
    fireEvent.click(screen.getByRole('button', { name: 'Go Home Vault' }));
    fireEvent.click(await screen.findByRole('button', { name: /Your files/i }));
    expect(await screen.findByText('Local Project Vault')).toBeTruthy();
    expect(await screen.findByLabelText('Search vault projects')).toBeTruthy();
    expect(screen.getByLabelText('Sort vault projects')).toBeTruthy();
    const renameStartBtn = await screen.findByLabelText(/Start rename studio-test\.jpg/i);
    fireEvent.click(renameStartBtn);
    const renameInput = screen.getByLabelText('Rename studio-test.jpg') as HTMLInputElement;
    fireEvent.change(renameInput, { target: { value: 'vault-renamed.pmaster' } });
    fireEvent.click(screen.getByLabelText('Save project name'));
    expect((await screen.findAllByText('vault-renamed.pmaster')).length).toBeGreaterThanOrEqual(2);
  });
});






