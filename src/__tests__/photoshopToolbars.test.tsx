// @vitest-environment jsdom
import React from 'react';
import { describe, expect, it, beforeEach } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { EditorProvider, useEditor } from '../state/EditorContext';
import { ToolId } from '../types/editor';
import {
  ALL_PHOTOSHOP_TOOL_ITEMS,
  PHOTOSHOP_TOOL_SLOTS,
  TOOL_HIDDEN_SLOTS_KEY,
  TOOL_SLOT_SELECTIONS_KEY,
  findToolSlotMatch,
  getNextToolInSlot,
} from '../workspace/photoshopToolCatalog';
import { resolveKeyboardShortcut } from '../components/GlobalShortcuts';
import {
  W_TOOLBAR_META,
  W_TOOLBAR_ORDER,
  applyWorkspacePreset,
  createDefaultWorkspaceState,
  floatAllVisibleToolbars,
  loadWorkspaceState,
  moveToolbarToDockTrack,
  saveWorkspaceState,
} from '../workspace/workspaceEngine';
import { StudioToolbarRenderer } from '../workspace/ToolbarSystem';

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

const TestToolbarsHarness: React.FC = () => {
  const ed = useEditor();
  const ws = createDefaultWorkspaceState();
  return (
    <div>
      <span data-testid="active-tool">{ed.activeTool}</span>
      <span data-testid="dodge-burn-mode">{ed.dodgeBurnMode}</span>
      <span data-testid="two-col">{String(ed.twoColumnToolbar)}</span>
      <span data-testid="fg-color">{ed.brushColor}</span>
      <span data-testid="bg-color">{ed.backgroundColor}</span>
      <span data-testid="quick-mask">{String(ed.quickMaskMode)}</span>
      <span data-testid="screen-mode">{ed.screenMode}</span>
      <StudioToolbarRenderer
        state={{ ...ws.toolbars.tools, visible: true }}
        onUpdate={() => {}}
        onResetToolbar={() => {}}
      />
      <StudioToolbarRenderer
        state={{ ...ws.toolbars.options, visible: true }}
        onUpdate={() => {}}
        onResetToolbar={() => {}}
      />
      <StudioToolbarRenderer
        state={{ ...ws.toolbars.selection, visible: true }}
        onUpdate={() => {}}
        onResetToolbar={() => {}}
      />
      <StudioToolbarRenderer
        state={{ ...ws.toolbars.layers, visible: true }}
        onUpdate={() => {}}
        onResetToolbar={() => {}}
      />
      <StudioToolbarRenderer
        state={{ ...ws.toolbars['type-vector'], visible: true }}
        onUpdate={() => {}}
        onResetToolbar={() => {}}
      />
    </div>
  );
};

describe('Universal Adobe Photoshop Toolbars & 63-Tool Flyout Palette', () => {
  beforeEach(() => {
    cleanup();
    window.localStorage.clear();
  });

  it('includes EVERY single one of the 63 ToolId entries inside PHOTOSHOP_TOOL_SLOTS', () => {
    const present = new Set(ALL_PHOTOSHOP_TOOL_ITEMS.map((i) => i.toolId));
    const missing = ALL_63_TOOL_IDS.filter((id) => !present.has(id));
    expect(missing).toEqual([]);
    expect(PHOTOSHOP_TOOL_SLOTS.length).toBe(20);
  });

  it('maps Dodge, Burn, and Sponge properly to dodge-burn with distinct modes', () => {
    const dodge = findToolSlotMatch('dodge-burn', 'dodge');
    const burn = findToolSlotMatch('dodge-burn', 'burn');
    const sponge = findToolSlotMatch('dodge-burn', 'sponge');
    expect(dodge?.item.label).toBe('Dodge Tool');
    expect(burn?.item.label).toBe('Burn Tool');
    expect(sponge?.item.label).toBe('Sponge Tool');
  });

  it('registers all 9 universal toolbars with unique Alt+1..9 shortcuts and full persistence', () => {
    expect(W_TOOLBAR_ORDER).toHaveLength(9);
    const keys = new Set(W_TOOLBAR_ORDER.map((id) => W_TOOLBAR_META[id].shortcutKey));
    expect(keys.size).toBe(9);

    let state = createDefaultWorkspaceState();
    expect(state.toolbars.options.visible).toBe(true);
    expect(state.toolbars.options.dock).toBe('top');
    expect(state.toolbars.options.track).toBe(1);

    state = moveToolbarToDockTrack(state, 'selection', 'bottom', 0, true);
    state.toolbars.selection.visible = true;
    state.toolbars.layers.visible = true;
    state.toolbars['type-vector'].visible = true;
    saveWorkspaceState(state);

    const reloaded = loadWorkspaceState();
    expect(reloaded.toolbars.selection.visible).toBe(true);
    expect(reloaded.toolbars.selection.dock).toBe('bottom');
    expect(reloaded.toolbars.layers.visible).toBe(true);
    expect(reloaded.toolbars['type-vector'].visible).toBe(true);

    const floated = floatAllVisibleToolbars(reloaded);
    expect(floated.toolbars.options.dock).toBe('floating');
    expect(floated.toolbars.selection.dock).toBe('floating');

    const gd = applyWorkspacePreset('graphic-design');
    expect(gd.toolbars.layers.visible).toBe(true);
    expect(gd.toolbars['type-vector'].visible).toBe(true);
  });

  it('opens flyout menu, switches to Burn Tool cleanly, toggles 2-column layout, and updates dynamic Tool Options Bar', () => {
    render(
      <EditorProvider>
        <TestToolbarsHarness />
      </EditorProvider>
    );

    // All 5 new/upgraded toolbars render properly
    expect(screen.getByRole('toolbar', { name: /Tool Options Bar/i })).toBeTruthy();
    expect(screen.getByRole('toolbar', { name: /Selection & Mask/i })).toBeTruthy();
    expect(screen.getByRole('toolbar', { name: /Layers & Blending/i })).toBeTruthy();
    expect(screen.getByRole('toolbar', { name: /Type & Vector/i })).toBeTruthy();

    // Open Dodge, Burn & Sponge flyout via its corner triangle and select Burn Tool
    fireEvent.click(screen.getByRole('button', { name: 'Dodge, Burn & Sponge Flyout' }));
    const burnItem = screen.getByRole('menuitem', { name: /Burn Tool/i });
    fireEvent.click(burnItem);
    expect(screen.getByTestId('active-tool').textContent).toBe('dodge-burn');
    expect(screen.getByTestId('dodge-burn-mode').textContent).toBe('burn');

    // Dynamic Tool Options Bar now shows Dodge/Burn/Sponge controls + Exposure/Size sliders
    expect(screen.getByRole('button', { name: 'Sponge' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Sponge' }));
    expect(screen.getByTestId('dodge-burn-mode').textContent).toBe('sponge');

    // Switch to Brush via Tools Palette and verify Blend Mode + Symmetry controls appear in Options Bar
    fireEvent.click(screen.getByRole('button', { name: 'Brush Tool' }));
    expect(screen.getByTestId('active-tool').textContent).toBe('brush');
    expect(screen.getByLabelText('Brush Blend Mode')).toBeTruthy();
    expect(screen.getByLabelText('Brush Symmetry')).toBeTruthy();

    // Toggle 2-column Photoshop Tools Palette
    fireEvent.click(screen.getByRole('button', { name: /Switch to Two-Column Tools/i }));
    expect(screen.getByTestId('two-col').textContent).toBe('true');

    // Switch to Vertical Type Tool from Type & Vector toolbar
    fireEvent.click(screen.getByRole('button', { name: 'Vertical Type Tool' }));
    expect(screen.getByTestId('active-tool').textContent).toBe('vertical-text');
  });

  it('supports Photoshop bottom wells (FG/BG swatches, Default/Swap, Quick Mask, Screen Mode), Edit Toolbar persistence, and Shift+key group cycling', () => {
    // Sub-tool cycling helper & shortcuts
    expect(getNextToolInSlot('dodge-burn', 'dodge-burn', 'dodge')?.dodgeBurnMode).toBe('burn');
    expect(getNextToolInSlot('dodge-burn', 'dodge-burn', 'burn')?.dodgeBurnMode).toBe('sponge');
    expect(getNextToolInSlot('dodge-burn', 'dodge-burn', 'sponge')?.dodgeBurnMode).toBe('dodge');
    expect(
      resolveKeyboardShortcut({ key: 'O', ctrlKey: false, metaKey: false, shiftKey: true, altKey: false })
    ).toEqual({ handled: true, action: 'cycle-tool-slot', cycleSlotId: 'dodge-burn' });
    expect(
      resolveKeyboardShortcut({ key: 'B', ctrlKey: false, metaKey: false, shiftKey: true, altKey: false })
    ).toEqual({ handled: true, action: 'cycle-tool-slot', cycleSlotId: 'brush' });

    render(
      <EditorProvider>
        <TestToolbarsHarness />
      </EditorProvider>
    );

    // Persisted slot selection updates when choosing Burn Tool via flyout
    fireEvent.click(screen.getByRole('button', { name: 'Dodge, Burn & Sponge Flyout' }));
    fireEvent.click(screen.getByRole('menuitem', { name: /Burn Tool/i }));
    const savedSelections = JSON.parse(window.localStorage.getItem(TOOL_SLOT_SELECTIONS_KEY) ?? '{}');
    expect(savedSelections['dodge-burn']).toBe('burn');

    // Foreground/Background Default (D) and Swap (X) controls
    fireEvent.click(screen.getByRole('button', { name: 'Default Foreground and Background Colors (D)' }));
    const defaultFg = screen.getByTestId('fg-color').textContent;
    const defaultBg = screen.getByTestId('bg-color').textContent;
    expect(defaultFg).not.toBe(defaultBg);
    fireEvent.click(screen.getByRole('button', { name: 'Switch Foreground and Background Colors (X)' }));
    expect(screen.getByTestId('fg-color').textContent).toBe(defaultBg);
    expect(screen.getByTestId('bg-color').textContent).toBe(defaultFg);

    // Quick Mask Mode toggle (Q)
    fireEvent.click(screen.getByRole('button', { name: 'Edit in Quick Mask Mode (Q)' }));
    expect(screen.getByTestId('quick-mask').textContent).toBe('true');

    // Screen Mode cycle (Standard -> Fullscreen w/ Menus -> Fullscreen -> Standard)
    const screenBtn = screen.getByRole('button', { name: 'Change Screen Mode' });
    expect(screen.getByTestId('screen-mode').textContent).toBe('standard');
    fireEvent.click(screenBtn);
    expect(screen.getByTestId('screen-mode').textContent).toBe('fullscreen-menus');
    fireEvent.click(screenBtn);
    expect(screen.getByTestId('screen-mode').textContent).toBe('fullscreen');
    fireEvent.click(screenBtn);
    expect(screen.getByTestId('screen-mode').textContent).toBe('standard');

    // Edit Toolbar customization dialog: hide a tool slot, persist, then reset
    fireEvent.click(screen.getByRole('button', { name: 'Edit Toolbar' }));
    const dialog = screen.getByRole('dialog', { name: 'Edit Toolbar' });
    expect(dialog).toBeTruthy();
    const checkboxes = dialog.querySelectorAll('input[type="checkbox"]');
    expect(checkboxes.length).toBe(20);
    fireEvent.click(checkboxes[0]); // hide Move & Artboard slot
    const hiddenSaved = JSON.parse(window.localStorage.getItem(TOOL_HIDDEN_SLOTS_KEY) ?? '[]');
    expect(hiddenSaved).toContain('move');
    expect(document.querySelector('[data-tool-slot="move"]')).toBeNull();

    // Reset restores all slots
    fireEvent.click(screen.getByRole('button', { name: 'Reset' }));
    expect(document.querySelector('[data-tool-slot="move"]')).toBeTruthy();
  });
});
