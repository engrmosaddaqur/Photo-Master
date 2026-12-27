// @vitest-environment jsdom
import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import {
  DEFAULT_QAT_ORDER,
  QAT_STORAGE_KEY,
  QuickAccessToolbar,
  loadQuickAccessConfig,
} from '../workspace/QuickAccessToolbar';
import { SearchableSelect } from '../components/SearchableSelect';
import { NumericStepperInput } from '../components/NumericStepperInput';
import { Layers, Settings } from 'lucide-react';
import { CMD_HISTORY_KEY, CommandBar, WorkspaceCommandEntry } from '../workspace/CommandBar';
import {
  FloatingPanelRail,
  PANEL_RAIL_STORAGE_KEY,
  clampFloatingRailPosition,
  shouldSnapRailToRightEdge,
} from '../workspace/FloatingPanelRail';
import { UniversalDialog } from '../components/UniversalDialog';
import {
  VFS_ROOT_ID,
  VIRTUAL_FS_STORAGE_KEY,
  checkVirtualFileExists,
  createDefaultVirtualFs,
  createVirtualFolder,
  deleteVirtualFolder,
  getFolderBreadcrumbs,
  listFolderEntries,
  matchesOpenExtensionFilter,
  upsertVirtualFile,
} from '../services/universalFileSystem';

beforeEach(() => {
  cleanup();
  window.localStorage.clear();
});

describe('Enterprise UI/UX Architecture Modules', () => {
  it('QuickAccessToolbar executes commands, toggles visibility, persists, and resets', () => {
    const onAction = vi.fn();
    render(
      <QuickAccessToolbar
        onAction={onAction}
        disabledActions={{ redo: true }}
      />
    );

    expect(loadQuickAccessConfig()).toEqual(DEFAULT_QAT_ORDER);
    fireEvent.click(screen.getByRole('button', { name: 'New Document' }));
    expect(onAction).toHaveBeenCalledWith('new');

    const redoBtn = screen.getByRole('button', { name: 'Redo' });
    expect((redoBtn as HTMLButtonElement).disabled).toBe(true);

    // Open customize menu & hide Undo, enable Print
    fireEvent.click(screen.getByRole('button', { name: 'Customize Quick Access Toolbar' }));
    fireEvent.click(screen.getByRole('menuitemcheckbox', { name: 'Undo' }));
    fireEvent.click(screen.getByRole('menuitemcheckbox', { name: 'Print' }));

    const persisted = JSON.parse(window.localStorage.getItem(QAT_STORAGE_KEY) ?? '[]');
    expect(persisted).not.toContain('undo');
    expect(persisted).toContain('print');

    // Reset defaults
    fireEvent.click(screen.getByRole('menuitem', { name: 'Reset to Default Toolbar' }));
    expect(loadQuickAccessConfig()).toEqual(DEFAULT_QAT_ORDER);
  });

  it('SearchableSelect filters options and selects with keyboard navigation', () => {
    const onChange = vi.fn();
    render(
      <SearchableSelect
        ariaLabel="Workspace Preset"
        value="graphic-design"
        onChange={onChange}
        options={[
          { value: 'graphic-design', label: 'Graphic Design', description: 'Balanced layout' },
          { value: 'photography', label: 'Photography', description: 'Color grading panels' },
          { value: 'retouching', label: 'Retouching', description: 'Clone and healing' },
        ]}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: 'Workspace Preset' }));
    const filterInput = screen.getByLabelText('Workspace Preset filter');
    fireEvent.change(filterInput, { target: { value: 'grading' } });
    expect(screen.getByRole('option', { name: /Photography/i })).toBeTruthy();
    expect(screen.queryByRole('option', { name: /Retouching/i })).toBeNull();

    fireEvent.keyDown(filterInput, { key: 'Enter' });
    expect(onChange).toHaveBeenCalledWith('photography');
  });

  it('CommandBar executes commands, records history popover, recalls with ArrowUp, and clears history', () => {
    const ran: string[] = [];
    const commands: WorkspaceCommandEntry[] = [
      { id: 'c1', command: 'RESIZE IMAGE', label: 'Resize Canvas', category: 'Command', run: () => ran.push('resize') },
      { id: 'c2', command: 'EXPORT PNG', label: 'Export as PNG', category: 'Command', run: () => ran.push('export') },
    ];
    const ref = React.createRef<HTMLInputElement>();

    render(<CommandBar visible commands={commands} inputRef={ref} />);
    const input = screen.getByLabelText('Command input') as HTMLInputElement;

    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: 'resize' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(ran).toEqual(['resize']);

    // Recall previous command with ArrowUp when input is empty
    fireEvent.focus(input);
    fireEvent.keyDown(input, { key: 'ArrowUp' });
    expect(input.value).toBe('RESIZE IMAGE');

    // Open Command History popover and clear
    fireEvent.click(screen.getByRole('button', { name: 'Command History' }));
    expect(screen.getByRole('dialog', { name: 'Command History' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Clear Command History' }));
    expect(JSON.parse(window.localStorage.getItem(CMD_HISTORY_KEY) ?? '[]')).toEqual([]);
  });

  it('Virtual file system supports breadcrumbs, folder creation, overwrite checks, deletion, and extension filtering', () => {
    let vfs = createDefaultVirtualFs();
    expect(window.localStorage.getItem(VIRTUAL_FS_STORAGE_KEY)).toBeNull();

    const created = createVirtualFolder(vfs, 'folder-projects', 'Client Campaigns');
    expect(created.error).toBeUndefined();
    expect(created.folder).not.toBeNull();
    vfs = created.nextState;

    const duplicate = createVirtualFolder(vfs, 'folder-projects', 'client campaigns');
    expect(duplicate.error).toMatch(/already exists/i);

    const crumbs = getFolderBreadcrumbs(vfs, created.folder!.id).map((f) => f.name);
    expect(crumbs).toEqual(['Workspace', 'Projects', 'Client Campaigns']);

    vfs = upsertVirtualFile(vfs, created.folder!.id, 'hero-banner.pmd', 2048, 'doc-1');
    vfs = upsertVirtualFile(vfs, created.folder!.id, 'hero-banner.png', 4096);
    expect(checkVirtualFileExists(vfs, created.folder!.id, 'HERO-BANNER.pmd')).toBeTruthy();
    expect(listFolderEntries(vfs, created.folder!.id).files).toHaveLength(2);

    expect(matchesOpenExtensionFilter('hero-banner.pmd', 'projects')).toBe(true);
    expect(matchesOpenExtensionFilter('hero-banner.pmd', 'images')).toBe(false);
    expect(matchesOpenExtensionFilter('hero-banner.png', 'images')).toBe(true);
    expect(matchesOpenExtensionFilter('logo.svg', 'vector')).toBe(true);

    const deleted = deleteVirtualFolder(vfs, created.folder!.id);
    expect(deleted.folders.some((f) => f.id === created.folder!.id)).toBe(false);
    expect(deleted.files).toHaveLength(0);
    // Root cannot be deleted
    expect(deleteVirtualFolder(deleted, VFS_ROOT_ID).folders.some((f) => f.id === VFS_ROOT_ID)).toBe(true);
  });

  it('NumericStepperInput supports ▲/▼ buttons, Shift 10x step, wheel scrub, direct typing clamp, and Escape', () => {
    let current = 50;
    const onChange = vi.fn((v: number) => {
      current = v;
    });
    const { rerender } = render(
      <NumericStepperInput
        ariaLabel="Layer Opacity"
        value={current}
        min={0}
        max={100}
        step={1}
        unit="%"
        onChange={onChange}
      />
    );

    const input = screen.getByRole('spinbutton', { name: 'Layer Opacity' }) as HTMLInputElement;
    expect(input.value).toBe('50%');

    fireEvent.click(screen.getByRole('button', { name: 'Increase Layer Opacity' }));
    expect(onChange).toHaveBeenLastCalledWith(51);

    fireEvent.click(screen.getByRole('button', { name: 'Decrease Layer Opacity' }), { shiftKey: true });
    expect(onChange).toHaveBeenLastCalledWith(40);

    fireEvent.wheel(input, { deltaY: -100 });
    expect(onChange).toHaveBeenLastCalledWith(51);

    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: '180' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(onChange).toHaveBeenLastCalledWith(100);

    rerender(
      <NumericStepperInput
        ariaLabel="Layer Opacity"
        value={current}
        min={0}
        max={100}
        step={1}
        unit="%"
        onChange={onChange}
      />
    );
    expect(input.value).toBe('100%');
  });

  it('UniversalDialog renders a single solid-line drag grip without multi-dot grip icons', () => {
    render(
      <UniversalDialog open onClose={vi.fn()} title="Test Dialog">
        <div>Body</div>
      </UniversalDialog>
    );
    const gripLines = document.querySelectorAll('[data-grip-line="true"]');
    expect(gripLines.length).toBe(1);
    expect(document.querySelector('.lucide-grip-horizontal')).toBeNull();
    expect(document.querySelector('.lucide-grip-vertical')).toBeNull();
  });

  it('FloatingPanelRail supports single solid-line grip, floating drag, linked expand/collapse, and snap-dock', async () => {
    const onSingleClick = vi.fn();
    const onDoubleClick = vi.fn();
    const onCollapseAllRightPanels = vi.fn();
    const onExpandRightPanel = vi.fn();
    const icons = [
      { id: 'layers' as const, label: 'Layers (F7)', icon: Layers },
      { id: 'properties' as const, label: 'Properties', icon: Settings },
    ];

    expect(shouldSnapRailToRightEdge(1260, 1280)).toBe(true);
    expect(shouldSnapRailToRightEdge(900, 1280)).toBe(false);
    expect(clampFloatingRailPosition(-20, 5000, 1280, 800)).toEqual({ x: 8, y: 660 });

    const { rerender } = render(
      <FloatingPanelRail
        icons={icons}
        visibleRightColumnIds={['layers']}
        onSingleClick={onSingleClick}
        onDoubleClick={onDoubleClick}
        onCollapseAllRightPanels={onCollapseAllRightPanels}
        onExpandRightPanel={onExpandRightPanel}
        renderPanelBody={(panelId) => <div data-testid={`body-${panelId}`}>Live {panelId}</div>}
      />
    );

    const rail = screen.getByLabelText('Panel Quick Access Rail');
    expect(rail.getAttribute('data-floating')).toBe('false');
    expect(rail.querySelector('[data-grip-line="true"]')).toBeTruthy();

    // Docked collapse -> calls onCollapseAllRightPanels; expand when empty -> restores last panel
    fireEvent.click(screen.getByRole('button', { name: 'Collapse Linked Panels' }));
    expect(onCollapseAllRightPanels).toHaveBeenCalledTimes(1);

    rerender(
      <FloatingPanelRail
        icons={icons}
        visibleRightColumnIds={[]}
        onSingleClick={onSingleClick}
        onDoubleClick={onDoubleClick}
        onCollapseAllRightPanels={onCollapseAllRightPanels}
        onExpandRightPanel={onExpandRightPanel}
        renderPanelBody={(panelId) => <div data-testid={`body-${panelId}`}>Live {panelId}</div>}
      />
    );
    fireEvent.click(screen.getByRole('button', { name: 'Expand Linked Panels' }));
    expect(onExpandRightPanel).toHaveBeenCalledWith('layers');

    // Drag grip across viewport to detach into floating mode
    const grip = screen.getByRole('button', { name: 'Drag Panel Strip' });
    fireEvent.pointerDown(grip, { button: 0, clientX: 1200, clientY: 100 });
    fireEvent.pointerMove(window, { clientX: 300, clientY: 180 });
    fireEvent.pointerUp(window, { clientX: 300, clientY: 180 });

    const floatingRail = screen.getByLabelText('Panel Quick Access Rail');
    expect(floatingRail.getAttribute('data-floating')).toBe('true');
    const saved = JSON.parse(window.localStorage.getItem(PANEL_RAIL_STORAGE_KEY) ?? '{}');
    expect(saved.floating).toBe(true);

    // Clicking an icon while floating expands its linked panel beside the strip
    fireEvent.click(screen.getByRole('button', { name: 'Toggle Properties' }));
    expect(screen.getByTestId('body-properties')).toBeTruthy();
    expect(screen.getByRole('region', { name: 'Linked Properties Panel' })).toBeTruthy();

    // Clicking the same icon again collapses the linked panel
    fireEvent.click(screen.getByRole('button', { name: 'Toggle Properties' }));
    expect(
      screen.getByRole('button', { name: 'Expand Linked Panels' }).getAttribute('aria-expanded')
    ).toBe('false');
    await waitFor(() => {
      expect(screen.queryByTestId('body-properties')).toBeNull();
    });

    // Expand toggle re-opens the linked panel
    fireEvent.click(screen.getByRole('button', { name: 'Expand Linked Panels' }));
    expect(screen.getByTestId('body-properties')).toBeTruthy();

    // Double-clicking the grip docks the strip back to the right edge
    fireEvent.doubleClick(screen.getByRole('button', { name: 'Drag Panel Strip' }));
    expect(screen.getByLabelText('Panel Quick Access Rail').getAttribute('data-floating')).toBe('false');
  });
});
