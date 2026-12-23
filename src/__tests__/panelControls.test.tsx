// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import {
  DEFAULT_PANEL_META,
  PANEL_META_STORAGE_KEY,
  PanelControls,
  getPanelMeta,
  loadPersistedPanelMeta,
  savePersistedPanelMeta,
} from '../components/workspace/PanelControls';
import { getPanelLabel } from '../services/workspaceLayout';

describe('PanelControls (11 panel actions)', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    cleanup();
  });

  const makeProps = (overrides: Partial<React.ComponentProps<typeof PanelControls>> = {}) => ({
    panelId: 'layers' as const,
    zone: 'right-dock' as const,
    meta: { ...DEFAULT_PANEL_META },
    isSplitActive: false,
    onUpdateMeta: vi.fn(),
    onDock: vi.fn(),
    onToggleSplit: vi.fn(),
    onClose: vi.fn(),
    onResetLayout: vi.fn(),
    onResetSize: vi.fn(),
    ...overrides,
  });

  it('renders inline Pin/Unpin, Panel Options trigger, and Close button', () => {
    const props = makeProps();
    const label = getPanelLabel('layers');
    render(<PanelControls {...props} />);

    expect(screen.getByRole('button', { name: `Unpin ${label}` })).toBeTruthy();
    expect(screen.getByRole('button', { name: `${label} Panel Options` })).toBeTruthy();
    expect(screen.getByRole('button', { name: `Close ${label}` })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: `Unpin ${label}` }));
    expect(props.onUpdateMeta).toHaveBeenCalledWith('layers', { pinned: false, autoHide: true });

    fireEvent.click(screen.getByRole('button', { name: `Close ${label}` }));
    expect(props.onClose).toHaveBeenCalledWith('layers');
  });

  it('exposes all 11 panel actions in the options menu and dispatches handlers', () => {
    const props = makeProps();
    const label = getPanelLabel('layers');
    render(<PanelControls {...props} />);

    fireEvent.click(screen.getByRole('button', { name: `${label} Panel Options` }));
    expect(screen.getByRole('menu', { name: `${label} Options Menu` })).toBeTruthy();

    // Verify all 11 menu actions exist
    expect(screen.getByRole('menuitem', { name: 'Auto Hide' })).toBeTruthy();
    expect(screen.getByRole('menuitem', { name: 'Unpin Panel' })).toBeTruthy();
    expect(screen.getByRole('menuitem', { name: 'Dock Left' })).toBeTruthy();
    expect(screen.getByRole('menuitem', { name: 'Dock Right' })).toBeTruthy();
    expect(screen.getByRole('menuitem', { name: 'Float Panel' })).toBeTruthy();
    expect(screen.getByRole('menuitem', { name: /Tab Group/i })).toBeTruthy();
    expect(screen.getByRole('menuitem', { name: 'Split Panel' })).toBeTruthy();
    expect(screen.getByRole('menuitem', { name: 'Lock Position' })).toBeTruthy();
    expect(screen.getByRole('menuitem', { name: 'Reset Panel Size' })).toBeTruthy();
    expect(screen.getByRole('menuitem', { name: 'Reset Default Layout' })).toBeTruthy();
    expect(screen.getByRole('menuitem', { name: 'Close Panel' })).toBeTruthy();

    // Dock Right is disabled because panel is already in right-dock
    expect((screen.getByRole('menuitem', { name: 'Dock Right' }) as HTMLButtonElement).disabled).toBe(true);

    // Dock Left dispatches onDock
    fireEvent.click(screen.getByRole('menuitem', { name: 'Dock Left' }));
    expect(props.onDock).toHaveBeenCalledWith('layers', 'left-dock');

    // Reopen and test Tab Group submenu
    fireEvent.click(screen.getByRole('button', { name: `${label} Panel Options` }));
    fireEvent.click(screen.getByRole('menuitem', { name: /Tab Group/i }));
    const addChannels = screen.getByRole('menuitem', { name: /\+ Channels/i });
    fireEvent.click(addChannels);
    expect(props.onDock).toHaveBeenCalledWith('channels', 'right-dock');

    // Reopen and test Auto Hide, Float, Split, Lock, Reset Size, Reset Default Layout, Close
    fireEvent.click(screen.getByRole('button', { name: `${label} Panel Options` }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Auto Hide' }));
    expect(props.onUpdateMeta).toHaveBeenCalledWith('layers', { autoHide: true, pinned: false });

    fireEvent.click(screen.getByRole('button', { name: `${label} Panel Options` }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Float Panel' }));
    expect(props.onDock).toHaveBeenCalledWith('layers', 'floating');

    fireEvent.click(screen.getByRole('button', { name: `${label} Panel Options` }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Split Panel' }));
    expect(props.onToggleSplit).toHaveBeenCalledWith('layers');

    fireEvent.click(screen.getByRole('button', { name: `${label} Panel Options` }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Lock Position' }));
    expect(props.onUpdateMeta).toHaveBeenCalledWith('layers', { locked: true });

    fireEvent.click(screen.getByRole('button', { name: `${label} Panel Options` }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Reset Panel Size' }));
    expect(props.onResetSize).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: `${label} Panel Options` }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Reset Default Layout' }));
    expect(props.onResetLayout).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: `${label} Panel Options` }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Close Panel' }));
    expect(props.onClose).toHaveBeenCalledWith('layers');
  });

  it('disables Dock, Float, Tab Group, Split, and Resize actions when position is locked', () => {
    const props = makeProps({
      meta: { pinned: true, autoHide: false, locked: true },
    });
    const label = getPanelLabel('layers');
    render(<PanelControls {...props} />);

    // Inline unlock button appears when locked
    const unlockBtn = screen.getByRole('button', { name: `Unlock ${label} Position` });
    fireEvent.click(unlockBtn);
    expect(props.onUpdateMeta).toHaveBeenCalledWith('layers', { locked: false });

    fireEvent.click(screen.getByRole('button', { name: `${label} Panel Options` }));
    expect((screen.getByRole('menuitem', { name: 'Dock Left' }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole('menuitem', { name: 'Dock Right' }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole('menuitem', { name: 'Float Panel' }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole('menuitem', { name: /Tab Group/i }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole('menuitem', { name: 'Split Panel' }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole('menuitem', { name: 'Resize Locked' }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByRole('menuitem', { name: 'Unlock Position' })).toBeTruthy();
  });

  it('persists and reloads panel metadata via localStorage', () => {
    const sample = {
      layers: { pinned: false, autoHide: true, locked: true },
      channels: { pinned: true, autoHide: false, locked: false },
    };
    savePersistedPanelMeta(sample);
    expect(window.localStorage.getItem(PANEL_META_STORAGE_KEY)).toBeTruthy();

    const loaded = loadPersistedPanelMeta();
    expect(getPanelMeta(loaded, 'layers')).toEqual({ pinned: false, autoHide: true, locked: true });
    expect(getPanelMeta(loaded, 'channels')).toEqual({ pinned: true, autoHide: false, locked: false });
    expect(getPanelMeta(loaded, 'history')).toEqual(DEFAULT_PANEL_META);
  });
});
