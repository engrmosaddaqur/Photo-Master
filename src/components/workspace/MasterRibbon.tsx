import React, { useState } from 'react';
import {
  ArrowRight,
  Bookmark,
  ChevronDown,
  ChevronUp,
  Circle,
  ClipboardPaste,
  Copy,
  Crop,
  Download,
  Eraser,
  Eye,
  EyeOff,
  FilePlus2,
  FlipHorizontal,
  FlipVertical,
  FolderOpen,
  FolderPlus,
  Grid3x3,
  Highlighter,
  Layers,
  Lock,
  Magnet,
  Maximize2,
  MessageSquare,
  Minus,
  Move,
  Palette,
  PenTool,
  Plug,
  Redo2,
  RotateCcw,
  RotateCw,
  Ruler,
  Save,
  Scaling,
  Scissors,
  Shapes,
  Sliders,
  Sparkles,
  Square,
  Star,
  Sun,
  Type,
  Undo2,
  Wand2,
  Wrench,
  ZoomIn,
} from 'lucide-react';
import { useEditor } from '../../state/EditorContext';
import { DEFAULT_TRANSFORM } from '../../preset-engine/engine';
import { ToolbarConfig, ToolbarDock, ToolbarId, getToolbarIconMetrics } from '../../services/toolbarConfig';
import { ToolbarHandle } from '../canvas/ToolbarChrome';
import { openUniversalOpenDialog, openUniversalSaveDialog } from '../UniversalFileDialog';

export type RibbonTabId =
  | 'home'
  | 'image'
  | 'edit'
  | 'selection'
  | 'layers'
  | 'adjustments'
  | 'effects'
  | 'text-graphics'
  | 'annotation'
  | 'view'
  | 'plugins';

export const RIBBON_TABS: Array<{ id: RibbonTabId; label: string }> = [
  { id: 'home', label: 'Home' },
  { id: 'image', label: 'Image' },
  { id: 'edit', label: 'Edit' },
  { id: 'selection', label: 'Selection' },
  { id: 'layers', label: 'Layers' },
  { id: 'adjustments', label: 'Adjustments' },
  { id: 'effects', label: 'Effects' },
  { id: 'text-graphics', label: 'Text & Graphics' },
  { id: 'annotation', label: 'Annotation' },
  { id: 'view', label: 'View' },
  { id: 'plugins', label: 'Plugins' },
];

export interface MasterRibbonProps {
  config: ToolbarConfig;
  onUpdate: (id: ToolbarId, patch: Partial<ToolbarConfig>) => void;
  onReset: (id: ToolbarId) => void;
  onOpenManager: () => void;
  onDragDockPreview: (zone: ToolbarDock | null) => void;
  onOpenAdjustment: (tab: 'levels' | 'curves' | 'hue-sat' | 'color-balance' | 'brightness-contrast') => void;
  onOpenFilterGallery: () => void;
  onOpenFilterStudio?: () => void;
  onOpenDevPipeline?: () => void;
  onOpenLiquify: () => void;
  onAddAnnotation: (kind: string) => void;
  showGrid: boolean;
  onToggleGrid: () => void;
  showGuides: boolean;
  onToggleGuides: () => void;
}

export const MasterRibbon: React.FC<MasterRibbonProps> = ({
  config,
  onUpdate,
  onReset,
  onOpenManager,
  onDragDockPreview,
  onOpenAdjustment,
  onOpenFilterGallery,
  onOpenFilterStudio,
  onOpenDevPipeline,
  onOpenLiquify,
  onAddAnnotation,
  showGrid,
  onToggleGrid,
  showGuides,
  onToggleGuides,
}) => {
  const [activeTab, setActiveTab] = useState<RibbonTabId>('home');
  const [collapsed, setCollapsed] = useState(false);
  const {
    activeDoc,
    canUndo,
    canRedo,
    undo,
    redo,
    saveCurrentProject,
    setNewDocModalOpen,
    setExportModalOpen,
    setImageSizeModalOpen,
    setCanvasSizeModalOpen,
    setResolutionModalOpen,
    setActiveTool,
    updateTransform,
    copySelectionToClipboard,
    cutSelectionToClipboard,
    pasteClipboard,
    freeTransformActive,
    setFreeTransformActive,
    setMeshWarpModalOpen,
    selection,
    setSelection,
    invertActiveSelection,
    performAiVisionSubjectMask,
    addLayer,
    duplicateLayer,
    groupSelectedLayer,
    stampVisibleLayer,
    updateLayerProps,
    toggleLayerMask,
    showRulers,
    setShowRulers,
    snapModes,
    setSnapToGuides,
    screenMode,
    setScreenMode,
    setZoom,
    zoom,
    setSettingsModalOpen,
    showToast,
    setRightPanelTab,
    setRightPanelCollapsed,
  } = useEditor();

  if (!config.visible) return null;

  const metrics = getToolbarIconMetrics(config.iconSize);
  const isHoriz = config.orientation === 'horizontal';
  const selectedLayer = activeDoc?.layers.find((l) => l.id === activeDoc.selectedLayerId) ?? null;

  const btn = (label: string, icon: React.ReactNode, onClick: () => void, title?: string, disabled?: boolean, active?: boolean) => (
    <button
      key={label}
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={title ?? label}
      className={`px-2 py-1 rounded-xs border text-[10px] font-medium flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors disabled:opacity-35 ${
        active
          ? 'bg-sky-500/20 border-sky-500/70 text-sky-300'
          : 'border-transparent text-[var(--ps-panel-text)] hover:bg-white/10 hover:border-[var(--ps-panel-border)]'
      }`}
    >
      <span className={metrics.optionIconClass + ' flex items-center justify-center [&>svg]:w-full [&>svg]:h-full'}>
        {icon}
      </span>
      <span>{label}</span>
    </button>
  );

  const renderTabItems = () => {
    const tr = { ...DEFAULT_TRANSFORM, ...(activeDoc?.transform ?? {}) };
    switch (activeTab) {
      case 'home':
        return (
          <>
            {btn('New', <FilePlus2 />, () => setNewDocModalOpen(true), 'New Document (Ctrl+N)')}
            {btn('Open', <FolderOpen />, () => openUniversalOpenDialog('document'), 'Open Image / PSD / PMD (Ctrl+O)')}
            {btn('Save', <Save />, saveCurrentProject, 'Save Project (Ctrl+S)', !activeDoc)}
            {btn('Save As', <Save />, () => openUniversalSaveDialog('pmd'), 'Save As .pmd / .psd / PNG', !activeDoc)}
            {btn('Import', <Download />, () => openUniversalOpenDialog('layer'), 'Import Layer from Device', !activeDoc)}
            {btn('Export', <Download />, () => setExportModalOpen(true), 'Export Image (Ctrl+E)', !activeDoc)}
            <div className="h-4 w-px bg-[var(--ps-panel-border)] mx-0.5 shrink-0" />
            {btn('Undo', <Undo2 />, undo, 'Undo (Ctrl+Z)', !canUndo)}
            {btn('Redo', <Redo2 />, redo, 'Redo (Ctrl+Y)', !canRedo)}
            {btn('Copy', <Copy />, () => void copySelectionToClipboard(false), 'Copy (Ctrl+C)', !activeDoc)}
            {btn('Paste', <ClipboardPaste />, () => void pasteClipboard({ inPlace: false }), 'Paste (Ctrl+V)', !activeDoc)}
          </>
        );
      case 'image':
        return (
          <>
            {btn('Resize', <Scaling />, () => setImageSizeModalOpen(true), 'Image Size / Resize', !activeDoc)}
            {btn('Crop', <Crop />, () => setActiveTool('crop'), 'Crop Tool (C)', !activeDoc)}
            {btn('Rotate +90°', <RotateCw />, () => updateTransform({ rotation90: ((tr.rotation90 + 90) % 360) as 0 | 90 | 180 | 270 }, 'Rotate +90°'), 'Rotate 90° CW (Shift+R)', !activeDoc)}
            {btn('Rotate -90°', <RotateCcw />, () => updateTransform({ rotation90: ((tr.rotation90 + 270) % 360) as 0 | 90 | 180 | 270 }, 'Rotate -90°'), 'Rotate 90° CCW (Shift+L)', !activeDoc)}
            {btn('Flip H', <FlipHorizontal />, () => updateTransform({ flipH: !tr.flipH }, 'Flip Horizontal'), 'Flip Horizontal (Shift+H)', !activeDoc)}
            {btn('Flip V', <FlipVertical />, () => updateTransform({ flipV: !tr.flipV }, 'Flip Vertical'), 'Flip Vertical (Shift+V)', !activeDoc)}
            {btn('Canvas Size', <Square />, () => setCanvasSizeModalOpen(true), 'Canvas Adjustment', !activeDoc)}
            {btn('Resolution', <Sparkles />, () => setResolutionModalOpen(true), 'Image Resolution & Super-Res', !activeDoc)}
          </>
        );
      case 'edit':
        return (
          <>
            {btn('Cut', <Scissors />, () => void cutSelectionToClipboard(), 'Cut (Ctrl+X)', !activeDoc)}
            {btn('Copy', <Copy />, () => void copySelectionToClipboard(false), 'Copy (Ctrl+C)', !activeDoc)}
            {btn('Paste', <ClipboardPaste />, () => void pasteClipboard({ inPlace: false }), 'Paste (Ctrl+V)', !activeDoc)}
            {btn('Transform', <Move />, () => setActiveTool('move'), 'Move / Transform (V)', !activeDoc)}
            {btn('Free Transform', <Maximize2 />, () => setFreeTransformActive(!freeTransformActive), 'Free Transform (Ctrl+T)', !activeDoc, freeTransformActive)}
            {btn('Perspective', <Crop />, () => setActiveTool('perspective-crop'), 'Perspective Crop (Shift+C)', !activeDoc)}
            {btn('Warp', <Sliders />, () => setMeshWarpModalOpen(true), 'Mesh & Puppet Warp Studio', !activeDoc)}
          </>
        );
      case 'selection':
        return (
          <>
            {btn('Rectangle', <Square />, () => setActiveTool('marquee'), 'Rectangular Marquee (M)', !activeDoc)}
            {btn('Ellipse', <Circle />, () => setActiveTool('elliptical-marquee'), 'Elliptical Marquee (Shift+M)', !activeDoc)}
            {btn('Free Select', <PenTool />, () => setActiveTool('lasso'), 'Lasso Selection (L)', !activeDoc)}
            {btn('Magic Select', <Wand2 />, () => setActiveTool('magic-wand'), 'Magic Wand (W)', !activeDoc)}
            {btn('Select Subject', <Sparkles />, () => void performAiVisionSubjectMask(), 'Subject Selection', !activeDoc)}
            {btn('Invert', <RotateCcw />, () => invertActiveSelection(), 'Invert Selection (Ctrl+Shift+I)', !activeDoc || !selection)}
            {btn('Deselect', <Eraser />, () => setSelection(null), 'Deselect (Ctrl+D)', !selection)}
          </>
        );
      case 'layers':
        return (
          <>
            {btn('New Layer', <Layers />, () => addLayer('paint'), 'Add Blank Layer', !activeDoc)}
            {btn('Duplicate', <Copy />, () => selectedLayer && duplicateLayer(selectedLayer.id), 'Duplicate Layer', !selectedLayer)}
            {btn('Group', <FolderPlus />, () => groupSelectedLayer(), 'Group Layers', !activeDoc)}
            {btn('Merge', <Layers />, () => void stampVisibleLayer(), 'Merge Visible Layers', !activeDoc)}
            {btn('Lock', <Lock />, () => selectedLayer && updateLayerProps(selectedLayer.id, { locked: !selectedLayer.locked }), 'Toggle Layer Lock', !selectedLayer, Boolean(selectedLayer?.locked))}
            {btn('Visibility', selectedLayer?.visible === false ? <EyeOff /> : <Eye />, () => selectedLayer && updateLayerProps(selectedLayer.id, { visible: !selectedLayer.visible }), 'Toggle Layer Visibility', !selectedLayer)}
            {btn('Layer Mask', <Square />, () => selectedLayer && toggleLayerMask(selectedLayer.id), 'Toggle Layer Mask', !selectedLayer)}
          </>
        );
      case 'adjustments':
        return (
          <>
            {btn('Brightness', <Sun />, () => onOpenAdjustment('brightness-contrast'), 'Brightness / Contrast', !activeDoc)}
            {btn('Contrast', <Sliders />, () => onOpenAdjustment('brightness-contrast'), 'Contrast Adjustment', !activeDoc)}
            {btn('Exposure', <Sun />, () => { setRightPanelCollapsed(false); setRightPanelTab('adjustments'); }, 'Exposure Adjustment', !activeDoc)}
            {btn('Levels', <Sliders />, () => onOpenAdjustment('levels'), 'Levels (Ctrl+L)', !activeDoc)}
            {btn('Curves', <Sliders />, () => onOpenAdjustment('curves'), 'Curves (Ctrl+M)', !activeDoc)}
            {btn('Color Balance', <Palette />, () => onOpenAdjustment('color-balance'), 'Color Balance', !activeDoc)}
            {btn('Hue / Sat', <Palette />, () => onOpenAdjustment('hue-sat'), 'Hue / Saturation (Ctrl+U)', !activeDoc)}
          </>
        );
      case 'effects':
        return (
          <>
            {btn('Blur', <Sparkles />, onOpenFilterGallery, 'Blur & Filter Gallery', !activeDoc)}
            {btn('Sharpen', <Sparkles />, onOpenFilterGallery, 'Sharpen & Detail', !activeDoc)}
            {btn('Noise Reduce', <Sparkles />, onOpenFilterGallery, 'Noise Reduction', !activeDoc)}
            {btn('Artistic', <Palette />, onOpenFilterGallery, 'Artistic Effects (Alt+Shift+F)', !activeDoc)}
            {btn('Liquify', <Wand2 />, onOpenLiquify, 'Liquify Warp (Ctrl+Shift+X)', !activeDoc)}
            {btn('Shadow / Glow', <Star />, () => { setRightPanelCollapsed(false); setRightPanelTab('layers'); showToast('Select layer fx to toggle Drop Shadow / Glow'); }, 'Layer Shadow & Glow Effects', !activeDoc)}
          </>
        );
      case 'text-graphics':
        return (
          <>
            {btn('Text', <Type />, () => setActiveTool('text'), 'Text Tool (T)', !activeDoc)}
            {btn('Shapes', <Shapes />, () => setActiveTool('shape'), 'Shape Tool (U)', !activeDoc)}
            {btn('Lines', <Minus />, () => setActiveTool('pen'), 'Line / Pen Tool (P)', !activeDoc)}
            {btn('Icons', <Star />, () => onAddAnnotation('symbol'), 'Insert Graphic Icon Symbol', !activeDoc)}
            {btn('Typography', <Type />, () => { setRightPanelCollapsed(false); setRightPanelTab('properties'); }, 'Typography Properties', !activeDoc)}
            {btn('Elements', <Bookmark />, () => { setRightPanelCollapsed(false); setRightPanelTab('presets'); }, 'Graphic Elements & Presets', !activeDoc)}
          </>
        );
      case 'annotation':
        return (
          <>
            {btn('Pen', <PenTool />, () => setActiveTool('pen'), 'Annotation Pen (P)', !activeDoc)}
            {btn('Arrow', <ArrowRight />, () => onAddAnnotation('arrow'), 'Add Arrow Markup', !activeDoc)}
            {btn('Callout', <MessageSquare />, () => onAddAnnotation('callout'), 'Add Callout Note', !activeDoc)}
            {btn('Measurement', <Ruler />, () => setActiveTool('ruler'), 'Ruler Measure (Shift+I)', !activeDoc)}
            {btn('Dimension', <Ruler />, () => onAddAnnotation('dimension'), 'Add Dimension Line', !activeDoc)}
            {btn('Highlight', <Highlighter />, () => onAddAnnotation('highlight'), 'Add Highlight Box', !activeDoc)}
            {btn('Text Note', <Type />, () => onAddAnnotation('text'), 'Add Text Annotation', !activeDoc)}
          </>
        );
      case 'view':
        return (
          <>
            {btn('Zoom In', <ZoomIn />, () => setZoom(Math.min(8, Number((zoom * 1.25).toFixed(2)))), 'Zoom In (Ctrl++)', !activeDoc)}
            {btn('Grid', <Grid3x3 />, onToggleGrid, 'Toggle Canvas Grid', !activeDoc, showGrid)}
            {btn('Rulers', <Ruler />, () => setShowRulers(!showRulers), 'Toggle Rulers (Ctrl+R)', !activeDoc, showRulers)}
            {btn('Guides', <Minus />, onToggleGuides, 'Toggle Guides', !activeDoc, showGuides)}
            {btn('Snap', <Magnet />, () => setSnapToGuides(!snapModes.enabled), 'Toggle Snap Mode', !activeDoc, snapModes.enabled)}
            {btn('Full Screen', <Maximize2 />, () => setScreenMode(screenMode === 'fullscreen' ? 'standard' : 'fullscreen'), 'Full Screen (Shift+S)', false, screenMode === 'fullscreen')}
          </>
        );
      case 'plugins':
        return (
          <>
            {btn('Plugin Manager', <Plug />, () => setSettingsModalOpen(true), 'Manage Plugins & Engine Settings')}
            {btn('Extensions', <Wrench />, () => { if (onOpenDevPipeline) onOpenDevPipeline(); else showToast('Extensions Pipeline ready'); }, 'Developer & UI Extensions')}
            {btn('External Tools', <Wrench />, () => { if (onOpenFilterStudio) onOpenFilterStudio(); else onOpenFilterGallery(); }, 'External Filters & Tools')}
            {btn('AI Tools', <Sparkles />, () => { setRightPanelCollapsed(false); setRightPanelTab('ai-assistant'); }, 'Offline Studio Tools')}
          </>
        );
    }
  };

  return (
    <section
      aria-label="Ribbon Toolbar"
      data-toolbar-id="ribbon"
      data-dock={config.dock}
      data-orientation={config.orientation}
      data-locked={String(config.locked)}
      data-icon-size={config.iconSize}
      style={
        config.dock === 'floating'
          ? { left: `${config.floatingX}px`, top: `${config.floatingY}px` }
          : undefined
      }
      className={`ps-panel-tabbar border-b border-[var(--ps-panel-border)] select-none shrink-0 ${
        config.dock === 'floating'
          ? 'fixed z-[45] rounded-md border shadow-2xl max-w-[92vw]'
          : config.dock === 'left'
            ? 'fixed left-0 top-14 bottom-7 z-[39] border-r shadow-xl max-w-[46vw] overflow-y-auto'
            : config.dock === 'right'
              ? 'fixed right-9 top-14 bottom-7 z-[39] border-l shadow-xl max-w-[46vw] overflow-y-auto'
              : 'w-full'
      }`}
    >
      {/* Ribbon Tab Strip */}
      <div className="h-7 px-1.5 flex items-center justify-between gap-2 border-b border-[var(--ps-panel-border)] overflow-x-auto">
        <div className="flex items-center gap-0.5 min-w-0">
          <ToolbarHandle
            config={config}
            onUpdate={onUpdate}
            onReset={onReset}
            onOpenManager={onOpenManager}
            onDragDockPreview={onDragDockPreview}
            compact
          />
          {RIBBON_TABS.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  setActiveTab(tab.id);
                  if (collapsed) setCollapsed(false);
                }}
                className={`px-2 py-0.5 rounded-t-xs text-[10px] font-medium whitespace-nowrap transition-colors ${
                  active
                    ? 'bg-[var(--ps-panel-surface)] text-sky-400 border-b-2 border-sky-400'
                    : 'text-[var(--ps-panel-muted)] hover:text-white hover:bg-white/5'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
        <button
          type="button"
          onClick={() => setCollapsed((v) => !v)}
          title={collapsed ? 'Expand Ribbon Toolbar' : 'Collapse Ribbon Toolbar'}
          aria-label={collapsed ? 'Expand Ribbon' : 'Collapse Ribbon'}
          className="p-0.5 rounded-xs text-[var(--ps-panel-muted)] hover:text-white hover:bg-white/10 shrink-0"
        >
          {collapsed ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
        </button>
      </div>

      {/* Ribbon Commands Row */}
      {!collapsed && (
        <div
          className={`px-2 py-1 flex ${
            isHoriz ? 'flex-row items-center overflow-x-auto' : 'flex-col items-stretch'
          } gap-1 bg-[var(--ps-panel-surface)]`}
        >
          {renderTabItems()}
        </div>
      )}
    </section>
  );
};
