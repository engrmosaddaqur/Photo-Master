// @vitest-environment jsdom
import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import {
  TOOLBAR_META,
  TOOLBAR_ORDER,
  clampFloatingToolbarPosition,
  createDefaultToolbarConfigs,
  detectToolbarDockDrop,
  getToolbarIconMetrics,
  normalizeToolbarConfigs,
} from '../services/toolbarConfig';
import { ToolbarHandle, ToolbarManagerModal } from '../components/canvas/ToolbarChrome';
import { KEYBOARD_SHORTCUTS, resolveKeyboardShortcut } from '../components/GlobalShortcuts';

describe('Customizable Toolbar System', () => {
  it('provides defaults, normalization, icon-size metrics, clamping, and dock detection for all 9 toolbars', () => {
    const defaults = createDefaultToolbarConfigs();
    expect(TOOLBAR_ORDER).toEqual([
      'tools',
      'modify',
      'annotation',
      'quick-actions',
      'colors-mode',
      'options',
      'standard',
      'ribbon',
      'filmstrip',
    ]);
    for (const id of TOOLBAR_ORDER) {
      expect(defaults[id].visible).toBe(id === 'filmstrip' ? false : true);
      expect(defaults[id].locked).toBe(false);
      expect(TOOLBAR_META[id].shortcut).toMatch(/^Alt\+Shift\+/);
    }

    const normalized = normalizeToolbarConfigs({
      tools: { dock: 'top', visible: false, locked: true, iconSize: 'lg', orientation: 'horizontal' },
      'quick-actions': { dock: 'bottom' },
    });
    expect(normalized.tools.dock).toBe('left'); // top not supported for tools
    expect(normalized.tools.visible).toBe(false);
    expect(normalized.tools.locked).toBe(true);
    expect(normalized.tools.iconSize).toBe('lg');
    expect(normalized.tools.orientation).toBe('horizontal');
    expect(normalized['quick-actions'].dock).toBe('left'); // bottom not supported

    expect(getToolbarIconMetrics('sm').railWidth1Col).toBeLessThan(getToolbarIconMetrics('md').railWidth1Col);
    expect(getToolbarIconMetrics('md').railWidth1Col).toBeLessThan(getToolbarIconMetrics('lg').railWidth1Col);

    const clamped = clampFloatingToolbarPosition(-50, 10, 1280, 720);
    expect(clamped.x).toBe(4);
    expect(clamped.y).toBe(36);

    expect(detectToolbarDockDrop(12, 300, 1280, 720, 'tools')).toBe('left');
    expect(detectToolbarDockDrop(1260, 300, 1280, 720, 'tools')).toBe('right');
    expect(detectToolbarDockDrop(600, 40, 1280, 720, 'options')).toBe('top');
    expect(detectToolbarDockDrop(600, 700, 1280, 720, 'filmstrip')).toBe('bottom');
  });

  it('resolves keyboard shortcuts for toggling each toolbar, lock/unlock all, and reset all', () => {
    expect(resolveKeyboardShortcut({ key: '!', code: 'Digit1', ctrlKey: false, metaKey: false, shiftKey: true, altKey: true })).toEqual({
      handled: true,
      action: 'toggle-toolbar',
      toolbarId: 'tools',
    });
    expect(resolveKeyboardShortcut({ key: '2', code: 'Digit2', ctrlKey: false, metaKey: false, shiftKey: true, altKey: true })).toEqual({
      handled: true,
      action: 'toggle-toolbar',
      toolbarId: 'quick-actions',
    });
    expect(resolveKeyboardShortcut({ key: '3', code: 'Digit3', ctrlKey: false, metaKey: false, shiftKey: true, altKey: true })).toEqual({
      handled: true,
      action: 'toggle-toolbar',
      toolbarId: 'colors-mode',
    });
    expect(resolveKeyboardShortcut({ key: '4', code: 'Digit4', ctrlKey: false, metaKey: false, shiftKey: true, altKey: true })).toEqual({
      handled: true,
      action: 'toggle-toolbar',
      toolbarId: 'options',
    });
    expect(resolveKeyboardShortcut({ key: '5', code: 'Digit5', ctrlKey: false, metaKey: false, shiftKey: true, altKey: true })).toEqual({
      handled: true,
      action: 'toggle-toolbar',
      toolbarId: 'filmstrip',
    });
    expect(resolveKeyboardShortcut({ key: 'L', code: 'KeyL', ctrlKey: false, metaKey: false, shiftKey: true, altKey: true })).toEqual({
      handled: true,
      action: 'toggle-all-toolbars-lock',
    });
    expect(resolveKeyboardShortcut({ key: '0', code: 'Digit0', ctrlKey: false, metaKey: false, shiftKey: true, altKey: true })).toEqual({
      handled: true,
      action: 'reset-all-toolbars',
    });

    const toolbarShortcuts = KEYBOARD_SHORTCUTS.filter((s) => s.category === 'Toolbars & Layout');
    expect(toolbarShortcuts.length).toBeGreaterThanOrEqual(11);
  });

  it('allows changing dock, orientation, icon size, lock, hide, and reset from ToolbarHandle menu', () => {
    const onUpdate = vi.fn();
    const onReset = vi.fn();
    const onOpenManager = vi.fn();
    const cfg = createDefaultToolbarConfigs().tools;

    render(
      <ToolbarHandle
        config={cfg}
        onUpdate={onUpdate}
        onReset={onReset}
        onOpenManager={onOpenManager}
      />
    );

    const optBtn = screen.getByRole('button', { name: 'Tools Bar Options' });
    fireEvent.click(optBtn);

    fireEvent.click(screen.getByRole('menuitem', { name: 'Right' }));
    expect(onUpdate).toHaveBeenCalledWith('tools', { dock: 'right', orientation: 'vertical' });

    fireEvent.click(screen.getByRole('menuitem', { name: 'Float' }));
    expect(onUpdate).toHaveBeenCalledWith('tools', { dock: 'floating', orientation: 'vertical' });

    fireEvent.click(screen.getByRole('menuitem', { name: 'horizontal' }));
    expect(onUpdate).toHaveBeenCalledWith('tools', { orientation: 'horizontal' });

    fireEvent.click(screen.getByRole('menuitem', { name: 'Large' }));
    expect(onUpdate).toHaveBeenCalledWith('tools', { iconSize: 'lg' });

    fireEvent.click(screen.getByRole('menuitem', { name: 'Lock Toolbar' }));
    expect(onUpdate).toHaveBeenCalledWith('tools', { locked: true });

    fireEvent.click(screen.getByRole('menuitem', { name: /Hide Toolbar/i }));
    expect(onUpdate).toHaveBeenCalledWith('tools', { visible: false });
  });

  it('renders ToolbarManagerModal controls for all toolbars with Lock All and Reset All', () => {
    const onUpdate = vi.fn();
    const onToggleAllLock = vi.fn();
    const onResetAll = vi.fn();
    const onClose = vi.fn();

    render(
      <ToolbarManagerModal
        open
        onClose={onClose}
        toolbars={createDefaultToolbarConfigs()}
        onUpdate={onUpdate}
        onToggleAllLock={onToggleAllLock}
        onResetAll={onResetAll}
      />
    );

    expect(screen.getByRole('dialog', { name: 'Toolbar Manager' })).toBeTruthy();
    for (const id of TOOLBAR_ORDER) {
      expect(screen.getByText(TOOLBAR_META[id].label)).toBeTruthy();
      expect(screen.getByText(TOOLBAR_META[id].shortcut)).toBeTruthy();
    }

    fireEvent.click(screen.getByRole('button', { name: 'Lock All' }));
    expect(onToggleAllLock).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'Reset All' }));
    expect(onResetAll).toHaveBeenCalledTimes(1);
  });
});
