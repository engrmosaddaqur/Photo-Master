// @vitest-environment jsdom
import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { resolveThemeMode } from '../services/theme';
import { BUILTIN_WORKSPACE_LAYOUTS } from '../services/workspaceLayout';
import { TOOLBAR_ORDER, createDefaultToolbarConfigs } from '../services/toolbarConfig';
import { ModelLayoutTabs } from '../components/workspace/ModelLayoutTabs';
import { MasterRibbon, RIBBON_TABS } from '../components/workspace/MasterRibbon';
import { StandardToolbar } from '../components/workspace/StandardToolbar';
import { MasterTitleBar } from '../components/workspace/MasterTitleBar';
import { CommandBar } from '../components/workspace/CommandBar';
import { EditorProvider } from '../state/EditorContext';

const renderWithEditor = (ui: React.ReactElement) =>
  render(<EditorProvider>{ui}</EditorProvider>);

describe('Photo Master PDF Architecture', () => {
  it('supports Midnight Blue theme resolving to dark mode styling', () => {
    expect(resolveThemeMode('midnight', false)).toBe('dark');
    expect(resolveThemeMode('midnight', true)).toBe('dark');
    expect(resolveThemeMode('dark', false)).toBe('dark');
    expect(resolveThemeMode('light', true)).toBe('light');
  });

  it('includes all PDF custom workspace presets alongside legacy presets', () => {
    const names = BUILTIN_WORKSPACE_LAYOUTS.map((l) => l.name);
    for (const expected of [
      'Essentials',
      'Compositing',
      'Photography',
      'Graphic Design',
      'Photo Retouching',
      'Document Editing',
      'Annotation',
      'Minimal',
    ]) {
      expect(names).toContain(expected);
    }
  });

  it('registers all 9 independent customizable toolbars', () => {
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
    const defaults = createDefaultToolbarConfigs();
    expect(defaults.modify.visible).toBe(true);
    expect(defaults.annotation.visible).toBe(true);
    expect(defaults.standard.visible).toBe(true);
    expect(defaults.ribbon.visible).toBe(true);
    expect(defaults.filmstrip.visible).toBe(false);
  });

  it('renders MasterTitleBar with branding, profile, and workspace switcher', () => {
    const onSelectWorkspace = vi.fn();
    renderWithEditor(
      <MasterTitleBar
        workspaceName="Essentials"
        savedLayouts={BUILTIN_WORKSPACE_LAYOUTS}
        onSelectWorkspace={onSelectWorkspace}
      />
    );
    expect(screen.getByText('PHOTO MASTER')).toBeTruthy();
    expect(screen.getByText('Mosaddaq')).toBeTruthy();
    const select = screen.getByLabelText('Title Bar Workspace Switcher') as HTMLSelectElement;
    fireEvent.change(select, { target: { value: 'Graphic Design' } });
    expect(onSelectWorkspace).toHaveBeenCalledWith('Graphic Design');
  });

  it('renders all 11 Ribbon tabs and switches active command bar content', () => {
    expect(RIBBON_TABS.length).toBe(11);
    const configs = createDefaultToolbarConfigs();
    renderWithEditor(
      <MasterRibbon
        config={configs.ribbon}
        onUpdate={vi.fn()}
        onReset={vi.fn()}
        onOpenManager={vi.fn()}
        onDragDockPreview={vi.fn()}
        onOpenAdjustment={vi.fn()}
        onOpenFilterGallery={vi.fn()}
        onOpenLiquify={vi.fn()}
        onAddAnnotation={vi.fn()}
        showGrid={false}
        onToggleGrid={vi.fn()}
        showGuides={true}
        onToggleGuides={vi.fn()}
      />
    );
    expect(screen.getByRole('tab', { name: 'Home' })).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Plugins' })).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: 'Adjustments' }));
    expect(screen.getByRole('button', { name: 'Curves' })).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: 'Annotation' }));
    expect(screen.getByRole('button', { name: 'Callout' })).toBeTruthy();
  });

  it('renders StandardToolbar with New, Open, Save, Undo, Redo, Export', () => {
    const configs = createDefaultToolbarConfigs();
    renderWithEditor(
      <StandardToolbar
        config={configs.standard}
        onUpdate={vi.fn()}
        onReset={vi.fn()}
        onOpenManager={vi.fn()}
        onDragDockPreview={vi.fn()}
      />
    );
    expect(screen.getByLabelText('Standard New')).toBeTruthy();
    expect(screen.getByLabelText('Standard Open')).toBeTruthy();
    expect(screen.getByLabelText('Standard Export')).toBeTruthy();
  });

  it('switches Model & Layout tabs and opens Print Preview studio', () => {
    const onChangeMode = vi.fn();
    const onOpenPrintStudio = vi.fn();
    render(
      <ModelLayoutTabs
        mode="model"
        onChangeMode={onChangeMode}
        onOpenPrintStudio={onOpenPrintStudio}
      />
    );
    fireEvent.click(screen.getByRole('tab', { name: 'Layout 01' }));
    expect(onChangeMode).toHaveBeenCalledWith('layout-01');
    fireEvent.click(screen.getByRole('tab', { name: 'Print Preview' }));
    expect(onOpenPrintStudio).toHaveBeenCalledTimes(1);
  });

  it('filters universal suggestions in CommandBar', () => {
    renderWithEditor(
      <CommandBar
        onOpenFilterGallery={vi.fn()}
        onOpenToolbarManager={vi.fn()}
        onToggleGrid={vi.fn()}
      />
    );
    const input = screen.getByLabelText('Universal Command and Search Bar');
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: 'RESIZE' } });
    expect(screen.getByRole('option', { name: /RESIZE IMAGE/i })).toBeTruthy();
  });
});
