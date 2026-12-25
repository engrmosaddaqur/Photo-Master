// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import {
  CUSTOM_WORKSPACE_PRESET_KEY,
  WORKSPACE_STORAGE_KEY,
  W_PANEL_CATALOG,
  W_TOOLBAR_META,
  W_TOOLBAR_ORDER,
  W_WORKSPACE_PRESETS,
  applyToolbarDropTarget,
  applyWorkspacePreset,
  clampFloatingRect,
  clampFullScreenPanelRect,
  clampFullScreenToolbarPos,
  clampToolbarFloatPos,
  closePanelInState,
  createDefaultWorkspaceState,
  expandSinglePanelFromRail,
  floatAllOpenPanels,
  floatAllVisibleToolbars,
  getVisibleRightColumnPanels,
  groupToolbarsIntoTracks,
  loadCustomWorkspacePreset,
  loadWorkspaceState,
  movePanelToZone,
  moveToolbarToDockTrack,
  moveToolbarWithinTrack,
  openPanelInState,
  reorderPanelTabOrder,
  saveCustomWorkspacePreset,
  saveWorkspaceState,
  toggleSplitForDock,
  toggleStackPanelInRail,
} from '../workspace/workspaceEngine';
import { ToolbarFrame } from '../workspace/ToolbarSystem';
import { PanelHeaderControls } from '../workspace/PanelSystem';
import { CommandBar } from '../workspace/CommandBar';
import { Brush, Move } from 'lucide-react';

describe('Fresh Workspace Engine (7 Toolbar + 11 Panel Features)', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    cleanup();
  });

  it('creates balanced defaults and persists round-trip via localStorage', () => {
    const def = createDefaultWorkspaceState();
    expect(W_TOOLBAR_ORDER).toEqual([
      'standard',
      'tools',
      'modify',
      'annotation',
      'colors',
      'options',
      'selection',
      'layers',
      'type-vector',
    ]);
    expect(def.toolbars.standard.dock).toBe('top');
    expect(def.toolbars.standard.orientation).toBe('horizontal');
    expect(def.toolbars.tools.dock).toBe('left');
    expect(def.toolbars.tools.orientation).toBe('vertical');
    expect(def.toolbars.annotation.visible).toBe(false);
    expect(def.rightDock.primaryOrder).toContain('layers');
    expect(def.rightDock.splitActive).toBe(true);
    expect(def.rightDock.secondaryOrder).toContain('properties');

    def.toolbars.tools.iconSize = 'lg';
    def.toolbars.tools.locked = true;
    def.panels.layers.autoHide = true;
    def.panels.layers.pinned = false;
    saveWorkspaceState(def);

    expect(window.localStorage.getItem(WORKSPACE_STORAGE_KEY)).toBeTruthy();
    const loaded = loadWorkspaceState();
    expect(loaded.toolbars.tools.iconSize).toBe('lg');
    expect(loaded.toolbars.tools.locked).toBe(true);
    expect(loaded.panels.layers.autoHide).toBe(true);
    expect(loaded.panels.layers.pinned).toBe(false);
  });

  it('clamps floating toolbar & panel coordinates safely inside viewport', () => {
    const tbPos = clampToolbarFloatPos(-200, -50, 1280, 720);
    expect(tbPos.x).toBe(8);
    expect(tbPos.y).toBe(44);

    const rect = clampFloatingRect(2000, 1500, 900, 900, 1280, 720);
    expect(rect.x + rect.width).toBeLessThanOrEqual(1280 - 8);
    expect(rect.y).toBeLessThanOrEqual(720 - 44);
  });

  it('moves panels across Left Dock, Right Dock, Split, Floating, and respects lock guards', () => {
    let state = createDefaultWorkspaceState();
    // Dock Layers to Left
    state = movePanelToZone(state, 'layers', 'left', 'primary');
    expect(state.panels.layers.zone).toBe('left');
    expect(state.leftDock.primaryOrder).toContain('layers');
    expect(state.rightDock.primaryOrder).not.toContain('layers');

    // Float Layers
    state = movePanelToZone(state, 'layers', 'floating');
    expect(state.panels.layers.zone).toBe('floating');
    expect(state.panels.layers.open).toBe(true);

    // Lock Layers — move must be ignored!
    state = { ...state, panels: { ...state.panels, layers: { ...state.panels.layers, locked: true } } };
    const lockedAttempt = movePanelToZone(state, 'layers', 'right', 'primary');
    expect(lockedAttempt.panels.layers.zone).toBe('floating');

    // Close and Reopen
    state = closePanelInState(state, 'layers');
    expect(state.panels.layers.open).toBe(false);
    state = openPanelInState(state, 'layers');
    expect(state.panels.layers.open).toBe(true);

    // Split dock toggle & Tab reordering
    state = toggleSplitForDock(state, 'right');
    expect(state.rightDock.splitActive).toBe(false);
    state = toggleSplitForDock(state, 'right', 'history');
    expect(state.rightDock.splitActive).toBe(true);
    expect(state.rightDock.secondaryOrder).toContain('history');

    const beforeOrder = [...state.rightDock.primaryOrder];
    const reordered = reorderPanelTabOrder(state, 'right', 'primary', beforeOrder[0], beforeOrder[1]);
    expect(reordered.rightDock.primaryOrder[0]).toBe(beforeOrder[1]);
    expect(reordered.rightDock.primaryOrder[1]).toBe(beforeOrder[0]);
  });

  it('renders ToolbarFrame with all 7 toolbar features, tooltips, and shortcuts', () => {
    const def = createDefaultWorkspaceState().toolbars.tools;
    const onUpdate = vi.fn();
    const onReset = vi.fn();
    render(
      <ToolbarFrame
        state={def}
        onUpdate={onUpdate}
        onResetToolbar={onReset}
        items={[
          { id: 'move', label: 'Move Tool', shortcut: 'V', icon: Move, active: true, onClick: vi.fn() },
          { id: 'brush', label: 'Brush Tool', shortcut: 'B', icon: Brush, onClick: vi.fn() },
        ]}
      />
    );

    const meta = W_TOOLBAR_META.tools;
    expect(screen.getByRole('toolbar', { name: `${meta.label} (${meta.shortcut})` })).toBeTruthy();

    // Tooltip & shortcut attributes
    const moveBtn = screen.getByRole('button', { name: 'Move Tool' });
    expect(moveBtn.getAttribute('title')).toBe('Move Tool (V)');
    expect(moveBtn.getAttribute('aria-keyshortcuts')).toBe('V');

    // Open toolbar options popover
    fireEvent.click(screen.getByRole('button', { name: `${meta.label} Options` }));
    expect(screen.getByRole('menu', { name: `${meta.label} Settings` })).toBeTruthy();

    // Dock Right
    fireEvent.click(screen.getByRole('menuitem', { name: 'Right' }));
    expect(onUpdate).toHaveBeenCalledWith('tools', { dock: 'right', orientation: 'vertical' });

    // Switch Orientation to Horizontal
    fireEvent.click(screen.getByRole('button', { name: `${meta.label} Options` }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Horizontal' }));
    expect(onUpdate).toHaveBeenCalledWith('tools', { orientation: 'horizontal' });

    // Change Icon Size to Large
    fireEvent.click(screen.getByRole('button', { name: `${meta.label} Options` }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Large' }));
    expect(onUpdate).toHaveBeenCalledWith('tools', { iconSize: 'lg' });

    // Float
    fireEvent.click(screen.getByRole('menuitem', { name: 'Float' }));
    expect(onUpdate).toHaveBeenCalledWith('tools', expect.objectContaining({ dock: 'floating' }));

    // Lock
    fireEvent.click(screen.getByRole('button', { name: `${meta.label} Options` }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Lock Toolbar' }));
    expect(onUpdate).toHaveBeenCalledWith('tools', { locked: true });

    // Hide via Options menu
    fireEvent.click(screen.getByRole('button', { name: `${meta.label} Options` }));
    fireEvent.click(screen.getByRole('menuitem', { name: /Hide Toolbar/i }));
    expect(onUpdate).toHaveBeenCalledWith('tools', { visible: false });
  });

  it('disables Toolbar dock, orientation, and hide when locked', () => {
    const lockedTb = { ...createDefaultWorkspaceState().toolbars.tools, locked: true };
    const meta = W_TOOLBAR_META.tools;
    render(
      <ToolbarFrame
        state={lockedTb}
        onUpdate={vi.fn()}
        onResetToolbar={vi.fn()}
        items={[{ id: 'move', label: 'Move Tool', shortcut: 'V', icon: Move, onClick: vi.fn() }]}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: `${meta.label} Options` }));
    expect((screen.getByRole('menuitem', { name: /Hide Toolbar/i }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole('menuitem', { name: 'Right' }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole('menuitem', { name: 'Horizontal' }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole('menuitem', { name: 'Float' }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByRole('menuitem', { name: 'Unlock Toolbar' })).toBeTruthy();
  });

  it('renders PanelHeaderControls with all 11 panel features and lock guards', () => {
    const basePanel = createDefaultWorkspaceState().panels.layers;
    const onUpdatePanel = vi.fn();
    const onMovePanel = vi.fn();
    const onAddToTabGroup = vi.fn();
    const onToggleSplit = vi.fn();
    const onClose = vi.fn();
    const onResetSize = vi.fn();
    const onResetLayout = vi.fn();

    render(
      <PanelHeaderControls
        panel={basePanel}
        isSplitActive={false}
        onUpdatePanel={onUpdatePanel}
        onMovePanel={onMovePanel}
        onAddToTabGroup={onAddToTabGroup}
        onToggleSplit={onToggleSplit}
        onClose={onClose}
        onResetSize={onResetSize}
        onResetLayout={onResetLayout}
      />
    );

    // Inline Pin & Close buttons
    fireEvent.click(screen.getByRole('button', { name: 'Unpin Layers' }));
    expect(onUpdatePanel).toHaveBeenCalledWith('layers', { pinned: false, autoHide: true });

    // Options menu exposes all 11 actions
    fireEvent.click(screen.getByRole('button', { name: 'Layers Panel Options' }));
    expect(screen.getByRole('menuitem', { name: 'Auto Hide' })).toBeTruthy();
    expect(screen.getByRole('menuitem', { name: 'Unpin Panel' })).toBeTruthy();
    expect(screen.getByRole('menuitem', { name: 'Dock Left' })).toBeTruthy();
    expect(screen.getByRole('menuitem', { name: 'Dock Right' })).toBeTruthy();
    expect(screen.getByRole('menuitem', { name: 'Dock Top' })).toBeTruthy();
    expect(screen.getByRole('menuitem', { name: 'Dock Bottom' })).toBeTruthy();
    expect(screen.getByRole('menuitem', { name: 'Float Panel' })).toBeTruthy();
    expect(screen.getByRole('menuitem', { name: /Tab Group/i })).toBeTruthy();
    expect(screen.getByRole('menuitem', { name: 'Split Panel' })).toBeTruthy();
    expect(screen.getByRole('menuitem', { name: 'Lock Position' })).toBeTruthy();
    expect(screen.getByRole('menuitem', { name: 'Reset Panel Size' })).toBeTruthy();
    expect(screen.getByRole('menuitem', { name: 'Reset Default Layout' })).toBeTruthy();
    expect(screen.getByRole('menuitem', { name: 'Close Panel' })).toBeTruthy();

    // Tab Group submenu adds another studio panel
    fireEvent.click(screen.getByRole('menuitem', { name: /Tab Group/i }));
    fireEvent.click(screen.getByRole('menuitem', { name: /\+ Channels/i }));
    expect(onAddToTabGroup).toHaveBeenCalledWith('channels', 'right', 'primary');

    // Reset Default Layout
    fireEvent.click(screen.getByRole('button', { name: 'Layers Panel Options' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Reset Default Layout' }));
    expect(onResetLayout).toHaveBeenCalledTimes(1);

    expect(W_PANEL_CATALOG.length).toBeGreaterThanOrEqual(16);
  });

  it('groups docked toolbars into shared rows or columns sorted by order', () => {
    const def = createDefaultWorkspaceState();
    const leftTracks = groupToolbarsIntoTracks(
      [def.toolbars.tools, def.toolbars.modify, def.toolbars.colors]
    );
    expect(leftTracks).toHaveLength(2);
    expect(leftTracks[0].map((t) => t.id)).toEqual(['tools']);
    expect(leftTracks[1].map((t) => t.id)).toEqual(['modify', 'colors']);

    const topTracks = groupToolbarsIntoTracks([
      { ...def.toolbars.standard, dock: 'top', track: 0, order: 0 },
      { ...def.toolbars.colors, dock: 'top', track: 0, order: 1 },
      { ...def.toolbars.modify, dock: 'top', track: 1, order: 0 },
    ]);
    expect(topTracks).toHaveLength(2);
    expect(topTracks[0].map((t) => t.id)).toEqual(['standard', 'colors']);
    expect(topTracks[1].map((t) => t.id)).toEqual(['modify']);
  });

  it('docks any toolbar into any row, column, before/after position, new track, or bottom dock', () => {
    let state = createDefaultWorkspaceState();

    // Move 'colors' from Left Col 2 into Top Row 1 right before 'standard'
    state = applyToolbarDropTarget(state, 'colors', {
      dock: 'top',
      track: 0,
      insertIndex: 0,
      createNewTrack: false,
    });
    expect(state.toolbars.colors.dock).toBe('top');
    expect(state.toolbars.colors.orientation).toBe('horizontal');
    expect(state.toolbars.colors.track).toBe(0);
    expect(state.toolbars.colors.order).toBe(0);
    expect(state.toolbars.standard.order).toBe(1);

    // Swap order within Top Row 1 using moveToolbarWithinTrack
    state = moveToolbarWithinTrack(state, 'colors', 1);
    expect(state.toolbars.standard.order).toBe(0);
    expect(state.toolbars.colors.order).toBe(1);

    // Insert 'modify' as a brand-new Bottom Row 1
    state = moveToolbarToDockTrack(state, 'modify', 'bottom', 0, true);
    expect(state.toolbars.modify.dock).toBe('bottom');
    expect(state.toolbars.modify.orientation).toBe('horizontal');
    expect(state.toolbars.modify.track).toBe(0);

    // Persist bottom dock cleanly
    saveWorkspaceState(state);
    const reloaded = loadWorkspaceState();
    expect(reloaded.toolbars.modify.dock).toBe('bottom');

    // Insert 'tools' into a NEW row above Top Row 1 (shifts previous Top Row 0 -> Row 1)
    state = applyToolbarDropTarget(state, 'tools', {
      dock: 'top',
      track: 0,
      insertIndex: 0,
      createNewTrack: true,
    });
    expect(state.toolbars.tools.dock).toBe('top');
    expect(state.toolbars.tools.track).toBe(0);
    expect(state.toolbars.standard.track).toBe(1);
    expect(state.toolbars.colors.track).toBe(1);

    // Lock guard prevents moving locked toolbar
    state = {
      ...state,
      toolbars: { ...state.toolbars, tools: { ...state.toolbars.tools, locked: true } },
    };
    const lockedAttempt = moveToolbarToDockTrack(state, 'tools', 'right', 0, true);
    expect(lockedAttempt.toolbars.tools.dock).toBe('top');
  });

  it('supports all 7 PDF workspace presets and Custom preset persistence', () => {
    expect(W_WORKSPACE_PRESETS.map((p) => p.id)).toEqual([
      'photography',
      'graphic-design',
      'retouching',
      'document-editing',
      'annotation',
      'minimal',
      'custom',
    ]);

    const photo = applyWorkspacePreset('photography');
    expect(photo.rightDock.primaryOrder).toContain('adjustments');
    expect(photo.toolbars.modify.visible).toBe(false);

    const anno = applyWorkspacePreset('annotation');
    expect(anno.toolbars.annotation.visible).toBe(true);
    expect(anno.rightDock.primaryOrder).toContain('notes');

    const minimal = applyWorkspacePreset('minimal');
    expect(minimal.toolbars.standard.visible).toBe(false);
    expect(minimal.toolbars.tools.visible).toBe(true);
    expect(minimal.rightDock.primaryOrder).toHaveLength(0);

    // Save custom layout & restore via applyWorkspacePreset('custom')
    const customState = createDefaultWorkspaceState();
    customState.toolbars.colors.dock = 'bottom';
    customState.toolbars.colors.orientation = 'horizontal';
    saveCustomWorkspacePreset(customState);
    expect(window.localStorage.getItem(CUSTOM_WORKSPACE_PRESET_KEY)).toBeTruthy();

    const loadedCustom = loadCustomWorkspacePreset();
    expect(loadedCustom?.toolbars.colors.dock).toBe('bottom');
    expect(applyWorkspacePreset('custom').toolbars.colors.dock).toBe('bottom');
  });

  it('filters and executes commands via CommandBar with Enter and saves history', () => {
    const runBlur = vi.fn();
    const runExport = vi.fn();
    const inputRef = React.createRef<HTMLInputElement>();
    render(
      <CommandBar
        visible={true}
        inputRef={inputRef}
        commands={[
          { id: '1', command: 'APPLY BLUR', label: 'Gaussian Blur Studio', category: 'Command', run: runBlur },
          { id: '2', command: 'EXPORT PNG', label: 'Export Dialog', category: 'Command', run: runExport },
        ]}
      />
    );

    const input = screen.getByRole('textbox');
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: 'blur' } });
    fireEvent.keyDown(input, { key: 'Enter' });

    expect(runBlur).toHaveBeenCalledTimes(1);
    expect(runExport).not.toHaveBeenCalled();
    expect(window.localStorage.getItem('photomaster_command_history_v1')).toContain('APPLY BLUR');
  });

  it('expands strictly one panel on rail click and stacks panels by rail icon order on double-click', () => {
    const railOrder = [
      'layers',
      'properties',
      'adjustments',
      'presets',
      'color',
      'history',
      'navigator',
      'channels',
      'paths',
      'brush-settings',
      'actions',
      'clone-source',
      'timeline',
      'info',
      'notes',
      'ai-assistant',
    ] as const;

    let state = createDefaultWorkspaceState();

    // Single click on Color -> ONLY Color is expanded in right column (Layers & Properties closed)
    state = expandSinglePanelFromRail(state, 'color');
    expect(getVisibleRightColumnPanels(state)).toEqual(['color']);
    expect(state.panels.layers.open).toBe(false);
    expect(state.panels.properties.open).toBe(false);
    expect(state.panels.color.open).toBe(true);

    // Single click on History -> replaces Color with ONLY History
    state = expandSinglePanelFromRail(state, 'history');
    expect(getVisibleRightColumnPanels(state)).toEqual(['history']);
    expect(state.panels.color.open).toBe(false);

    // Double-click Layers (index 0, above History index 5) -> placed ABOVE History
    state = toggleStackPanelInRail(state, 'layers', [...railOrder]);
    expect(getVisibleRightColumnPanels(state)).toEqual(['layers', 'history']);

    // Double-click Properties (index 1, between Layers and History) -> placed BETWEEN them
    state = toggleStackPanelInRail(state, 'properties', [...railOrder]);
    expect(getVisibleRightColumnPanels(state)).toEqual(['layers', 'properties', 'history']);

    // Double-click Info (index 13, below History) -> placed at BOTTOM
    state = toggleStackPanelInRail(state, 'info', [...railOrder]);
    expect(getVisibleRightColumnPanels(state)).toEqual(['layers', 'properties', 'history', 'info']);

    // Persists stacked order cleanly across reload
    saveWorkspaceState(state);
    const reloaded = loadWorkspaceState();
    expect(reloaded.rightDock.stackedPanels).toEqual(['layers', 'properties', 'history', 'info']);

    // Double-clicking an already stacked panel collapses just that one
    state = toggleStackPanelInRail(state, 'properties', [...railOrder]);
    expect(getVisibleRightColumnPanels(state)).toEqual(['layers', 'history', 'info']);

    // Closing one stacked panel leaves the others open
    state = closePanelInState(state, 'history');
    expect(getVisibleRightColumnPanels(state)).toEqual(['layers', 'info']);

    // Single-clicking another panel collapses the whole stack back to strictly 1 panel
    state = expandSinglePanelFromRail(state, 'presets');
    expect(getVisibleRightColumnPanels(state)).toEqual(['presets']);

    // Single-clicking the sole expanded panel toggles it closed
    state = expandSinglePanelFromRail(state, 'presets');
    expect(getVisibleRightColumnPanels(state)).toEqual([]);
  });

  it('supports 4-side panel docking (top, bottom, left, right), full-screen floating bounds, and Float All', () => {
    // Full-screen clamps allow dragging to y=0 over the entire viewport
    const fsTb = clampFullScreenToolbarPos(0, 0, 1280, 720);
    expect(fsTb.x).toBe(0);
    expect(fsTb.y).toBe(0);

    const fsPanel = clampFullScreenPanelRect(10, 0, 320, 400, 1280, 720);
    expect(fsPanel.y).toBe(0);

    let state = createDefaultWorkspaceState();
    state = movePanelToZone(state, 'layers', 'top', 'primary');
    expect(state.panels.layers.zone).toBe('top');
    expect(state.topDock.primaryOrder).toContain('layers');

    state = movePanelToZone(state, 'history', 'bottom', 'primary');
    expect(state.panels.history.zone).toBe('bottom');
    expect(state.bottomDock.primaryOrder).toContain('history');

    saveWorkspaceState(state);
    const reloaded = loadWorkspaceState();
    expect(reloaded.topDock.primaryOrder).toContain('layers');
    expect(reloaded.bottomDock.primaryOrder).toContain('history');

    // Float All open panels & visible toolbars
    state = floatAllOpenPanels(state);
    expect(state.panels.layers.zone).toBe('floating');
    expect(state.panels.history.zone).toBe('floating');
    expect(state.topDock.primaryOrder).toHaveLength(0);
    expect(state.bottomDock.primaryOrder).toHaveLength(0);

    state = floatAllVisibleToolbars(state);
    for (const id of W_TOOLBAR_ORDER) {
      if (state.toolbars[id].visible) {
        expect(state.toolbars[id].dock).toBe('floating');
      }
    }
  });
});
