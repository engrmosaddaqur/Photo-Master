import React from 'react';
import {
  ClipboardPaste,
  Copy,
  Download,
  Eye,
  FilePlus2,
  FolderOpen,
  Maximize2,
  Redo2,
  Save,
  Scan,
  SlidersHorizontal,
  Undo2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useEditor } from '../../state/EditorContext';
import { ToolbarConfig, ToolbarDock, ToolbarId, getToolbarIconMetrics } from '../../services/toolbarConfig';
import { ToolbarHandle } from '../canvas/ToolbarChrome';
import { openUniversalOpenDialog, openUniversalSaveDialog } from '../UniversalFileDialog';

export interface StandardToolbarProps {
  config: ToolbarConfig;
  onUpdate: (id: ToolbarId, patch: Partial<ToolbarConfig>) => void;
  onReset: (id: ToolbarId) => void;
  onOpenManager: () => void;
  onDragDockPreview: (zone: ToolbarDock | null) => void;
}

export const StandardToolbar: React.FC<StandardToolbarProps> = ({
  config,
  onUpdate,
  onReset,
  onOpenManager,
  onDragDockPreview,
}) => {
  const {
    activeDoc,
    canUndo,
    canRedo,
    undo,
    redo,
    saveCurrentProject,
    setNewDocModalOpen,
    setExportModalOpen,
    copySelectionToClipboard,
    pasteClipboard,
    zoom,
    setZoom,
    setPan,
    comparisonMode,
    setComparisonMode,
  } = useEditor();

  if (!config.visible) return null;

  const metrics = getToolbarIconMetrics(config.iconSize);
  const isHoriz = config.orientation === 'horizontal';

  const items: Array<{
    label: string;
    shortcut: string;
    icon: React.ReactNode;
    onClick: () => void;
    disabled?: boolean;
    active?: boolean;
  }> = [
    { label: 'New', shortcut: 'Ctrl+N', icon: <FilePlus2 />, onClick: () => setNewDocModalOpen(true) },
    { label: 'Open', shortcut: 'Ctrl+O', icon: <FolderOpen />, onClick: () => openUniversalOpenDialog('document') },
    { label: 'Save', shortcut: 'Ctrl+S', icon: <Save />, onClick: saveCurrentProject, disabled: !activeDoc },
    { label: 'Save As', shortcut: 'Shift+Ctrl+S', icon: <Save />, onClick: () => openUniversalSaveDialog('pmd'), disabled: !activeDoc },
    { label: 'Undo', shortcut: 'Ctrl+Z', icon: <Undo2 />, onClick: undo, disabled: !canUndo },
    { label: 'Redo', shortcut: 'Ctrl+Y', icon: <Redo2 />, onClick: redo, disabled: !canRedo },
    { label: 'Copy', shortcut: 'Ctrl+C', icon: <Copy />, onClick: () => void copySelectionToClipboard(false), disabled: !activeDoc },
    { label: 'Paste', shortcut: 'Ctrl+V', icon: <ClipboardPaste />, onClick: () => void pasteClipboard({ inPlace: false }), disabled: !activeDoc },
    { label: 'Zoom In', shortcut: 'Ctrl++', icon: <ZoomIn />, onClick: () => setZoom(Math.min(8, Number((zoom * 1.25).toFixed(2)))), disabled: !activeDoc },
    { label: 'Zoom Out', shortcut: 'Ctrl+-', icon: <ZoomOut />, onClick: () => setZoom(Math.max(0.15, Number((zoom / 1.25).toFixed(2)))), disabled: !activeDoc },
    { label: 'Fit to Screen', shortcut: 'Ctrl+0', icon: <Maximize2 />, onClick: () => { setZoom(1); setPan({ x: 0, y: 0 }); }, disabled: !activeDoc },
    { label: 'Actual Size', shortcut: '100%', icon: <Scan />, onClick: () => setZoom(1), disabled: !activeDoc },
    { label: 'Preview', shortcut: '\\', icon: <Eye />, onClick: () => setComparisonMode(comparisonMode === 'split' ? 'none' : 'split'), disabled: !activeDoc, active: comparisonMode === 'split' },
    { label: 'Export', shortcut: 'Ctrl+E', icon: <Download />, onClick: () => setExportModalOpen(true), disabled: !activeDoc },
  ];

  const posStyle: React.CSSProperties | undefined =
    config.dock === 'floating'
      ? { left: `${config.floatingX}px`, top: `${config.floatingY}px` }
      : undefined;

  return (
    <div
      aria-label="Standard Toolbar"
      data-toolbar-id="standard"
      data-dock={config.dock}
      data-orientation={config.orientation}
      data-locked={String(config.locked)}
      data-icon-size={config.iconSize}
      style={posStyle}
      className={`ps-panel-tabbar border-b border-[var(--ps-panel-border)] select-none shrink-0 flex ${
        isHoriz ? 'flex-row items-center overflow-x-auto px-1.5 py-0.5' : 'flex-col items-center p-1 overflow-y-auto'
      } gap-0.5 ${
        config.dock === 'floating'
          ? 'fixed z-[45] rounded-md border shadow-2xl max-w-[90vw]'
          : config.dock === 'left'
            ? 'fixed left-0 top-14 bottom-7 z-[38] border-r shadow-xl'
            : config.dock === 'right'
              ? 'fixed right-9 top-14 bottom-7 z-[38] border-l shadow-xl'
              : 'w-full'
      }`}
    >
      <ToolbarHandle
        config={config}
        onUpdate={onUpdate}
        onReset={onReset}
        onOpenManager={onOpenManager}
        onDragDockPreview={onDragDockPreview}
        compact
      />

      {items.map((item) => (
        <button
          key={item.label}
          type="button"
          onClick={item.onClick}
          disabled={item.disabled}
          title={`${item.label} (${item.shortcut})`}
          aria-label={`Standard ${item.label}`}
          className={`px-1.5 py-1 rounded-xs flex items-center justify-center gap-1 transition-colors disabled:opacity-35 shrink-0 border ${
            item.active
              ? 'bg-sky-500/20 border-sky-500/60 text-sky-400'
              : 'border-transparent text-[var(--ps-panel-text)] hover:bg-white/10'
          }`}
        >
          <span className={`${metrics.optionIconClass} flex items-center justify-center [&>svg]:w-full [&>svg]:h-full`}>
            {item.icon}
          </span>
        </button>
      ))}

      <button
        type="button"
        onClick={onOpenManager}
        title="Customize Standard & All Toolbars"
        aria-label="Customize Toolbars"
        className={`ml-auto px-1.5 py-0.5 rounded-xs text-[10px] text-[var(--ps-panel-muted)] hover:text-white hover:bg-white/10 flex items-center gap-1 shrink-0 ${
          isHoriz ? '' : 'mt-1 ml-0'
        }`}
      >
        <SlidersHorizontal className="w-3 h-3" />
        {isHoriz && <span className="hidden md:inline">Customize</span>}
      </button>
    </div>
  );
};
