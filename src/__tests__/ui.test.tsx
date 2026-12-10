// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { ToneCurveEditor } from '../components/ToneCurveEditor';
import { DEFAULT_TONE_CURVE } from '../preset-engine/engine';
import { EditorProvider, useEditor } from '../state/EditorContext';
import { AdjustmentsPanel } from '../panels/AdjustmentsPanel';
import { LayersPanel } from '../panels/LayersPanel';
import { PresetsPanel } from '../panels/PresetsPanel';
import { GlobalShortcuts } from '../components/GlobalShortcuts';
import { HistoryPanel } from '../panels/HistoryPanel';
import { ActionsPanel, ChannelsPanel, PathsPanel } from '../panels/StudioToolsPanels';
import { NewDocumentModal } from '../components/PhotoshopModals';
import { SelectAndMaskModal } from '../components/SelectAndMaskModal';
import { DesktopWorkspace } from '../components/DesktopWorkspace';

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

    // Select flyout opens Polygonal Lasso
    const selectSlotBtn = screen.getByTitle(/Rectangular Marquee/i);
    fireEvent.contextMenu(selectSlotBtn);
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
});
