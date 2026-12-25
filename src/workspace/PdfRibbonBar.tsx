import React, { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowUpRight,
  Bandage,
  Blend,
  Box,
  Brush,
  ChevronUp,
  Circle,
  ClipboardCopy,
  ClipboardPaste,
  Cloud,
  Code2,
  Columns2,
  Copy,
  Crop,
  Crosshair,
  Download,
  Eraser,
  Expand,
  Eye,
  EyeOff,
  FileImage,
  FilePlus2,
  FlipHorizontal2,
  FlipVertical2,
  FolderOpen,
  FolderPlus,
  Grid3x3,
  Highlighter,
  ImagePlus,
  Layers,
  LayoutGrid,
  Lock,
  Magnet,
  Maximize2,
  MessageSquare,
  Minimize2,
  Move,
  Palette,
  PenTool,
  Plug,
  Printer,
  Redo2,
  RotateCcw,
  RotateCw,
  Ruler,
  Save,
  Scissors,
  Sliders,
  SlidersHorizontal,
  Sparkles,
  Square,
  Stamp,
  Sun,
  Type,
  Undo2,
  Video,
  Wand2,
  Waves,
  ZoomIn,
  ZoomOut,
  Camera,
  Clock,
} from 'lucide-react';
import { useEditor } from '../state/EditorContext';
import { openUniversalOpenDialog, openUniversalSaveDialog } from '../components/UniversalFileDialog';
import { AdjustmentStudioTab, FilterStudioTab } from '../components/PhotoshopWorkflowModals';
import { SelectStudioTab } from '../components/SelectStudioModal';
import { LayerEngineTab } from '../components/LayerEngineModal';
import { DevPipelineTab } from '../components/DevPipelineModal';
import { RightPanelTab } from '../types/editor';

export type PdfRibbonTabId =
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

export interface RibbonStudioCallbacks {
  openFilterGallery: () => void;
  openAdjustmentStudio: (tab: AdjustmentStudioTab) => void;
  openFilterStudio: (tab: FilterStudioTab) => void;
  openSelectStudio: (tab: SelectStudioTab) => void;
  openLayerEngine: (tab: LayerEngineTab) => void;
  openDevPipeline: (tab: DevPipelineTab) => void;
  openWorkspaceManager: () => void;
  openPanel: (id: RightPanelTab) => void;
  toggleFullscreen: () => void;
  isFullscreen: boolean;
}

interface RibbonBtnDef {
  id: string;
  label: string;
  icon: React.FC<{ className?: string }>;
  title?: string;
  active?: boolean;
  disabled?: boolean;
  accent?: boolean;
  onClick: () => void;
}

const PDF_RIBBON_TABS: Array<{ id: PdfRibbonTabId; label: string }> = [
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

export const PdfRibbonBar: React.FC<{
  callbacks: RibbonStudioCallbacks;
  visible: boolean;
  collapsed: boolean;
  onToggleCollapsed: () => void;
}> = ({ callbacks, visible, collapsed, onToggleCollapsed }) => {
  const ed = useEditor();
  const [activeTab, setActiveTab] = useState<PdfRibbonTabId>('home');

  if (!visible) return null;

  const doc = ed.activeDoc;
  const selectedLayer = doc?.layers.find((l) => l.id === doc.selectedLayerId);
  const t = doc?.transform;

  const ensureAnnotationGroup = () => {
    if (!doc) return undefined;
    const found = doc.layers.find((l) => l.name === 'Annotations' && l.type === 'group');
    if (found) return found.id;
    ed.addLayer('group', { name: 'Annotations' });
    return undefined;
  };

  const tabItems: Record<PdfRibbonTabId, RibbonBtnDef[]> = {
    home: [
      { id: 'new', label: 'New', icon: FilePlus2, title: 'New Image (Ctrl+N)', onClick: () => ed.setNewDocModalOpen(true) },
      { id: 'open', label: 'Open', icon: FolderOpen, title: 'Open Image / PSD / PSB / RAW (Ctrl+O)', onClick: () => openUniversalOpenDialog() },
      { id: 'save', label: 'Save', icon: Save, disabled: !doc, title: 'Save Project (Ctrl+S)', onClick: () => void ed.saveCurrentProject() },
      { id: 'import', label: 'Import', icon: ImagePlus, title: 'Import Image or Layer', onClick: () => openUniversalOpenDialog() },
      { id: 'export', label: 'Export', icon: Download, disabled: !doc, accent: true, title: 'Export Image (Ctrl+E)', onClick: () => ed.setExportModalOpen(true) },
      { id: 'print', label: 'Print', icon: Printer, disabled: !doc, title: 'Print Preview (Ctrl+P)', onClick: () => ed.openPrintModal() },
      { id: 'undo', label: 'Undo', icon: Undo2, disabled: !ed.canUndo, title: 'Undo (Ctrl+Z)', onClick: () => ed.undo() },
      { id: 'redo', label: 'Redo', icon: Redo2, disabled: !ed.canRedo, title: 'Redo (Ctrl+Shift+Z)', onClick: () => ed.redo() },
      { id: 'copy', label: 'Copy', icon: ClipboardCopy, disabled: !doc, title: 'Copy Selection (Ctrl+C)', onClick: () => void ed.copySelectionToClipboard() },
      { id: 'paste', label: 'Paste', icon: ClipboardPaste, disabled: !doc, title: 'Paste Clipboard (Ctrl+V)', onClick: () => void ed.pasteClipboard() },
      { id: 'batch', label: 'Batch', icon: LayoutGrid, title: 'Batch Processing', onClick: () => ed.openBatchModal() },
    ],
    image: [
      { id: 'resize', label: 'Resize', icon: Maximize2, disabled: !doc, title: 'Image Size', onClick: () => ed.setImageSizeModalOpen(true) },
      { id: 'canvas', label: 'Canvas Size', icon: Square, disabled: !doc, title: 'Canvas Adjustment', onClick: () => ed.setCanvasSizeModalOpen(true) },
      { id: 'crop', label: 'Crop', icon: Crop, active: ed.activeTool === 'crop', title: 'Crop Tool (C)', onClick: () => ed.setActiveTool('crop') },
      {
        id: 'rot-cw',
        label: 'Rotate +90°',
        icon: RotateCw,
        disabled: !doc,
        onClick: () => ed.updateTransform({ rotation90: ((((t?.rotation90 ?? 0) + 90) % 360) as 0 | 90 | 180 | 270) }, 'Rotate +90°'),
      },
      {
        id: 'rot-ccw',
        label: 'Rotate -90°',
        icon: RotateCcw,
        disabled: !doc,
        onClick: () => ed.updateTransform({ rotation90: ((((t?.rotation90 ?? 0) - 90 + 360) % 360) as 0 | 90 | 180 | 270) }, 'Rotate -90°'),
      },
      { id: 'flip-h', label: 'Flip H', icon: FlipHorizontal2, disabled: !doc, onClick: () => ed.updateTransform({ flipH: !t?.flipH }, 'Flip Horizontal') },
      { id: 'flip-v', label: 'Flip V', icon: FlipVertical2, disabled: !doc, onClick: () => ed.updateTransform({ flipV: !t?.flipV }, 'Flip Vertical') },
      { id: 'res', label: 'Resolution', icon: Sparkles, disabled: !doc, title: 'Resolution Enhance Studio', onClick: () => ed.setResolutionModalOpen(true) },
      { id: 'auto', label: 'Auto Tone', icon: Wand2, disabled: !doc, accent: true, onClick: () => void ed.runAutoEnhance('balanced') },
    ],
    edit: [
      { id: 'cut', label: 'Cut', icon: Scissors, disabled: !doc, onClick: () => void ed.cutSelectionToClipboard() },
      { id: 'copy', label: 'Copy', icon: ClipboardCopy, disabled: !doc, onClick: () => void ed.copySelectionToClipboard() },
      { id: 'paste', label: 'Paste', icon: ClipboardPaste, disabled: !doc, onClick: () => void ed.pasteClipboard() },
      { id: 'ft', label: 'Free Transform', icon: Move, active: ed.freeTransformActive, disabled: !doc, onClick: () => ed.setFreeTransformActive(!ed.freeTransformActive) },
      { id: 'persp', label: 'Perspective / Warp', icon: Grid3x3, disabled: !doc, onClick: () => ed.setMeshWarpModalOpen(true) },
      { id: 'cas', label: 'Content Scale', icon: Expand, disabled: !doc, onClick: () => ed.setContentAwareScaleModalOpen(true) },
      { id: 'reset', label: 'Reset Edits', icon: RotateCcw, disabled: !doc, onClick: () => ed.resetAllEdits() },
    ],
    selection: [
      { id: 'rect', label: 'Rectangle', icon: Square, active: ed.activeTool === 'marquee', onClick: () => ed.setActiveTool('marquee') },
      { id: 'ellipse', label: 'Ellipse', icon: Circle, active: ed.activeTool === 'elliptical-marquee', onClick: () => ed.setActiveTool('elliptical-marquee') },
      { id: 'lasso', label: 'Free Select', icon: PenTool, active: ed.activeTool === 'lasso', onClick: () => ed.setActiveTool('lasso') },
      { id: 'magic', label: 'Magic Select', icon: Wand2, active: ed.activeTool === 'magic-wand', onClick: () => ed.setActiveTool('magic-wand') },
      { id: 'obj', label: 'Object Select', icon: Crosshair, active: ed.activeTool === 'object-select', onClick: () => ed.setActiveTool('object-select') },
      { id: 'subj', label: 'Select Subject', icon: Cloud, disabled: !doc, accent: true, onClick: () => callbacks.openSelectStudio('subject-sky') },
      { id: 'color-rng', label: 'Color Range', icon: Palette, disabled: !doc, onClick: () => ed.setColorRangeModalOpen(true) },
      { id: 'inv', label: 'Invert', icon: Blend, disabled: !doc, onClick: () => ed.invertActiveSelection() },
      { id: 'mask', label: 'Select & Mask', icon: Scissors, disabled: !doc, onClick: () => ed.setSelectAndMaskModalOpen(true) },
      { id: 'qm', label: 'Quick Mask', icon: Eye, active: ed.quickMaskMode, onClick: () => ed.setQuickMaskMode(!ed.quickMaskMode) },
      { id: 'desel', label: 'Deselect', icon: Eraser, disabled: !doc, onClick: () => ed.setSelection(null) },
    ],
    layers: [
      { id: 'new', label: 'New Layer', icon: FilePlus2, disabled: !doc, onClick: () => { ed.addLayer('paint'); callbacks.openPanel('layers'); } },
      { id: 'dup', label: 'Duplicate', icon: Copy, disabled: !selectedLayer, onClick: () => selectedLayer && ed.duplicateLayer(selectedLayer.id) },
      { id: 'grp', label: 'Group', icon: FolderPlus, disabled: !doc, onClick: () => ed.groupSelectedLayer() },
      { id: 'merge', label: 'Merge Down', icon: Layers, disabled: !selectedLayer, onClick: () => selectedLayer && void ed.mergeDownLayer(selectedLayer.id) },
      { id: 'stamp', label: 'Stamp Visible', icon: Stamp, disabled: !doc, onClick: () => void ed.stampVisibleLayer() },
      { id: 'flat', label: 'Flatten', icon: FileImage, disabled: !doc, onClick: () => void ed.flattenAllLayers() },
      { id: 'lock', label: 'Lock', icon: Lock, disabled: !selectedLayer, onClick: () => selectedLayer && ed.toggleLayerLock(selectedLayer.id) },
      { id: 'vis', label: 'Visibility', icon: selectedLayer?.visible === false ? EyeOff : Eye, disabled: !selectedLayer, onClick: () => selectedLayer && ed.toggleLayerVisibility(selectedLayer.id) },
      { id: 'mask', label: 'Layer Mask', icon: Scissors, disabled: !doc, onClick: () => void ed.createMaskFromTransparency() },
      { id: 'clip', label: 'Clip Mask', icon: Layers, disabled: !selectedLayer, onClick: () => selectedLayer && ed.toggleClippingMask(selectedLayer.id) },
      { id: 'fx', label: 'Layer FX', icon: Sparkles, disabled: !doc, accent: true, onClick: () => callbacks.openLayerEngine('styles') },
      { id: 'smart', label: 'Smart Obj', icon: Box, disabled: !doc, onClick: () => callbacks.openLayerEngine('smart') },
    ],
    adjustments: [
      { id: 'bright', label: 'Brightness', icon: Sun, disabled: !doc, onClick: () => callbacks.openAdjustmentStudio('exposure') },
      { id: 'exposure', label: 'Exposure', icon: Sun, disabled: !doc, onClick: () => callbacks.openAdjustmentStudio('exposure') },
      { id: 'levels', label: 'Levels', icon: Sliders, disabled: !doc, onClick: () => callbacks.openAdjustmentStudio('levels') },
      { id: 'curves', label: 'Curves', icon: Waves, disabled: !doc, onClick: () => callbacks.openAdjustmentStudio('curves') },
      { id: 'balance', label: 'Color Balance', icon: Blend, disabled: !doc, onClick: () => callbacks.openAdjustmentStudio('color-balance') },
      { id: 'hsl', label: 'Hue / Sat', icon: Palette, disabled: !doc, onClick: () => callbacks.openAdjustmentStudio('hue-sat') },
      { id: 'vib', label: 'Vibrance', icon: Sparkles, disabled: !doc, onClick: () => callbacks.openAdjustmentStudio('vibrance') },
      { id: 'add-crv', label: '+ Curves Layer', icon: Layers, disabled: !doc, accent: true, onClick: () => { ed.addAdjustmentLayerPreset('curves'); callbacks.openPanel('properties'); } },
      { id: 'add-bw', label: '+ B&W Layer', icon: Layers, disabled: !doc, onClick: () => { ed.addAdjustmentLayerPreset('bw'); callbacks.openPanel('properties'); } },
    ],
    effects: [
      { id: 'gallery', label: 'Filter Gallery', icon: Sparkles, disabled: !doc, accent: true, onClick: () => callbacks.openFilterGallery() },
      { id: 'blur', label: 'Blur', icon: Waves, disabled: !doc, onClick: () => callbacks.openFilterStudio('gaussian-blur') },
      { id: 'sharpen', label: 'Sharpen', icon: Sliders, disabled: !doc, onClick: () => callbacks.openFilterStudio('unsharp-mask') },
      { id: 'noise', label: 'Denoise', icon: Wand2, disabled: !doc, onClick: () => callbacks.openFilterStudio('noise-reduction') },
      { id: 'art', label: 'Camera Raw', icon: SlidersHorizontal, disabled: !doc, onClick: () => callbacks.openFilterStudio('camera-raw') },
      { id: 'shadow', label: 'Shadow / Glow', icon: Sparkles, disabled: !doc, onClick: () => callbacks.openLayerEngine('styles') },
      { id: 'liq', label: 'Liquify', icon: Waves, disabled: !doc, onClick: () => ed.setLiquifyModalOpen(true) },
      { id: '3d', label: '3D Mockup', icon: Box, disabled: !doc, onClick: () => ed.setMockup3dModalOpen(true) },
      { id: 'hdr', label: 'HDR Merge', icon: ImagePlus, onClick: () => ed.setMultiMergeModalOpen(true) },
    ],
    'text-graphics': [
      { id: 'text', label: 'Text', icon: Type, active: ed.activeTool === 'text', onClick: () => ed.setActiveTool('text') },
      { id: 'vtext', label: 'Vertical Text', icon: Type, active: ed.activeTool === 'vertical-text', onClick: () => ed.setActiveTool('vertical-text') },
      { id: 'rect', label: 'Rectangle', icon: Square, disabled: !doc, onClick: () => ed.addLayer('shape', { name: 'Rectangle', shapeKind: 'rectangle', width: 0.24, height: 0.16, fillColor: '#38bdf8' }) },
      { id: 'circle', label: 'Circle', icon: Circle, disabled: !doc, onClick: () => ed.addLayer('shape', { name: 'Circle', shapeKind: 'circle', width: 0.18, height: 0.18, fillColor: '#0ea5e9' }) },
      { id: 'line', label: 'Line', icon: ArrowUpRight, disabled: !doc, onClick: () => ed.addLayer('shape', { name: 'Line', shapeKind: 'rectangle', width: 0.26, height: 0.015, fillColor: '#f8fafc' }) },
      { id: 'fill', label: 'Fill Layer', icon: Palette, disabled: !doc, onClick: () => callbacks.openLayerEngine('fill') },
      { id: 'typo', label: 'Typography', icon: Sliders, onClick: () => callbacks.openPanel('properties') },
      { id: 'ab', label: 'Artboard', icon: LayoutGrid, disabled: !doc, onClick: () => ed.addArtboard() },
      { id: 'dev', label: 'CSS / Assets', icon: Code2, disabled: !doc, onClick: () => callbacks.openDevPipeline('code') },
    ],
    annotation: [
      { id: 'pen', label: 'Pen Mark', icon: PenTool, active: ed.activeTool === 'freeform-pen', onClick: () => ed.setActiveTool('freeform-pen') },
      { id: 'arrow', label: 'Arrow', icon: ArrowUpRight, disabled: !doc, onClick: () => { const p = ensureAnnotationGroup(); ed.addLayer('shape', { name: 'Arrow', parentId: p, shapeKind: 'rectangle', width: 0.18, height: 0.025, fillColor: '#38bdf8' }); } },
      { id: 'callout', label: 'Callout', icon: MessageSquare, active: ed.activeTool === 'note', onClick: () => ed.setActiveTool('note') },
      { id: 'text', label: 'Text Note', icon: Type, disabled: !doc, onClick: () => { const p = ensureAnnotationGroup(); ed.addLayer('text', { name: 'Note', parentId: p, textContent: 'Annotation', textColor: '#38bdf8' }); } },
      { id: 'hi', label: 'Highlight', icon: Highlighter, disabled: !doc, onClick: () => { const p = ensureAnnotationGroup(); ed.addLayer('shape', { name: 'Highlight', parentId: p, shapeKind: 'rectangle', width: 0.28, height: 0.045, fillColor: '#facc15', opacity: 0.45 }); } },
      { id: 'measure', label: 'Measurement', icon: Ruler, active: ed.activeTool === 'ruler', onClick: () => ed.setActiveTool('ruler') },
      { id: 'dim', label: 'Dimension', icon: Maximize2, disabled: !doc, onClick: () => { const p = ensureAnnotationGroup(); ed.addLayer('text', { name: 'Dimension', parentId: p, textContent: `${doc?.width ?? 0} × ${doc?.height ?? 0} px`, textColor: '#f59e0b' }); } },
    ],
    view: [
      { id: 'zin', label: 'Zoom In', icon: ZoomIn, disabled: !doc, onClick: () => ed.setZoom(Math.min(8, Number((ed.zoom * 1.25).toFixed(2)))) },
      { id: 'zout', label: 'Zoom Out', icon: ZoomOut, disabled: !doc, onClick: () => ed.setZoom(Math.max(0.1, Number((ed.zoom / 1.25).toFixed(2)))) },
      { id: 'fit', label: 'Fit 100%', icon: Maximize2, disabled: !doc, onClick: () => { ed.setZoom(1); ed.setPan({ x: 0, y: 0 }); } },
      { id: 'grid', label: 'Grid', icon: Grid3x3, active: ed.showGrid, onClick: () => ed.setShowGrid(!ed.showGrid) },
      { id: 'rulers', label: 'Rulers', icon: Ruler, active: ed.showRulers, onClick: () => ed.setShowRulers(!ed.showRulers) },
      { id: 'guides', label: 'Add Guide', icon: Columns2, disabled: !doc, onClick: () => callbacks.openDevPipeline('guides') },
      { id: 'snap', label: 'Snap', icon: Magnet, active: ed.snapToGuides, onClick: () => ed.setSnapToGuides(!ed.snapToGuides) },
      { id: 'split', label: 'Split View', icon: Columns2, active: ed.comparisonMode === 'split', disabled: !doc, onClick: () => ed.setComparisonMode(ed.comparisonMode === 'split' ? 'none' : 'split') },
      { id: 'fs', label: callbacks.isFullscreen ? 'Exit Full' : 'Full Screen', icon: callbacks.isFullscreen ? Minimize2 : Maximize2, active: callbacks.isFullscreen, onClick: callbacks.toggleFullscreen },
    ],
    plugins: [
      { id: 'ws', label: 'Workspace Mgr', icon: SlidersHorizontal, accent: true, onClick: callbacks.openWorkspaceManager },
      { id: 'raw', label: 'RAW Develop', icon: Camera, onClick: () => ed.setRawDevelopModalOpen(true) },
      { id: 'batch', label: 'Batch Studio', icon: LayoutGrid, onClick: () => ed.openBatchModal() },
      { id: 'video', label: 'Video Frames', icon: Video, onClick: () => ed.setVideoExtractModalOpen(true) },
      { id: 'actions', label: 'Actions / Macros', icon: Clock, onClick: () => callbacks.openPanel('actions') },
      { id: 'save-pmd', label: 'Save .pmd', icon: Save, disabled: !doc, onClick: () => openUniversalSaveDialog('pmd') },
      { id: 'smart', label: 'Smart Tools', icon: Plug, onClick: () => callbacks.openPanel('ai-assistant') },
      { id: 'heal', label: 'Spot Heal', icon: Bandage, active: ed.activeTool === 'healing', onClick: () => ed.setActiveTool('healing') },
      { id: 'brush', label: 'Brush Engine', icon: Brush, onClick: () => callbacks.openPanel('brush-settings') },
    ],
  };

  const items = tabItems[activeTab];
  const activeTabLabel = PDF_RIBBON_TABS.find((t) => t.id === activeTab)?.label ?? '';

  return (
    <section
      aria-label="Photo Master Ribbon"
      className="relative z-30 shrink-0 select-none border-b border-[var(--ws-border)] bg-[var(--ws-header)]"
    >
      {/* 11-Category Ribbon Tab Strip (fixed height so workspace never shifts) */}
      <div className="h-7 px-2 flex items-center justify-between gap-2">
        <div role="tablist" aria-label="Ribbon Categories" className="flex-1 min-w-0 flex items-center gap-0.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {PDF_RIBBON_TABS.map((tab) => {
            const isActive = tab.id === activeTab && !collapsed;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => {
                  setActiveTab(tab.id);
                  if (collapsed) onToggleCollapsed();
                }}
                className={`relative px-2 h-7 text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors ${
                  isActive
                    ? 'text-sky-400 bg-[var(--ws-surface)]'
                    : 'text-[var(--ws-muted)] hover:text-[var(--ws-text)] hover:bg-[var(--ws-hover)]'
                }`}
              >
                {tab.label}
                {isActive && (
                  <motion.span
                    layoutId="ribbon-active-indicator"
                    transition={{ type: 'spring', stiffness: 520, damping: 38, mass: 0.6 }}
                    className="absolute bottom-0 left-0 right-0 h-0.5 bg-sky-500"
                  />
                )}
              </button>
            );
          })}
        </div>

        <motion.button
          type="button"
          whileTap={{ scale: 0.88 }}
          aria-label={collapsed ? 'Expand Ribbon' : 'Collapse Ribbon'}
          title={collapsed ? 'Expand Ribbon' : 'Collapse Ribbon'}
          onClick={onToggleCollapsed}
          className="p-1 rounded-xs text-[var(--ws-muted)] hover:text-[var(--ws-text)] hover:bg-[var(--ws-hover)] shrink-0"
        >
          <motion.span
            animate={{ rotate: collapsed ? 180 : 0 }}
            transition={{ type: 'spring', stiffness: 460, damping: 32 }}
            className="flex items-center justify-center"
          >
            <ChevronUp className="w-3.5 h-3.5" />
          </motion.span>
        </motion.button>
      </div>

      {/* Single-Row Command Strip (smoothly expands/collapses without overlapping document tabs or rulers) */}
      <AnimatePresence initial={false}>
        {!collapsed && (
          <motion.div
            key="ribbon-strip"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 36, opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 460, damping: 38, mass: 0.65 }}
            className="relative z-30 overflow-hidden bg-[var(--ws-surface)] border-t border-[var(--ws-border)]"
          >
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={activeTab}
                role="tabpanel"
                aria-label={`${activeTabLabel} Commands`}
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -3 }}
                transition={{ duration: 0.14, ease: [0.2, 0.8, 0.2, 1] }}
                className="h-9 px-2 flex items-center gap-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
              >
                {items.map((item) => {
                  const Icon = item.icon;
                  return (
                    <motion.button
                      key={item.id}
                      type="button"
                      whileTap={item.disabled ? undefined : { scale: 0.94 }}
                      disabled={item.disabled}
                      aria-label={item.label}
                      title={item.title ?? item.label}
                      onClick={item.onClick}
                      className={`px-1.5 lg:px-2 py-1 rounded-xs flex items-center gap-1.5 text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors disabled:opacity-35 disabled:pointer-events-none ${
                        item.active
                          ? 'bg-sky-500/20 text-sky-400 ring-1 ring-sky-500/50'
                          : item.accent
                            ? 'bg-sky-500 hover:bg-sky-400 text-white'
                            : 'text-[var(--ws-text)] hover:bg-[var(--ws-hover)]'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5 shrink-0" />
                      <span className="hidden lg:inline">{item.label}</span>
                    </motion.button>
                  );
                })}
              </motion.div>
            </AnimatePresence>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
};
