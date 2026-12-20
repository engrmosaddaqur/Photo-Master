import React, { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Bandage,
  Blend,
  Box,
  Brush,
  ChevronDown,
  ChevronUp,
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
  FileImage,
  FilePlus2,
  FileSpreadsheet,
  Focus,
  FolderOpen,
  FolderPlus,
  FolderTree,
  Grid3X3,
  ImagePlus,
  Layers,
  LayoutGrid,
  Link2,
  Lock,
  Maximize2,
  MousePointer2,
  Move,
  Palette,
  PenTool,
  Printer,
  Redo2,
  RotateCcw,
  Ruler,
  Save,
  Scissors,
  Settings,
  Sliders,
  SlidersHorizontal,
  Sparkles,
  Square,
  Stamp,
  Sun,
  Type,
  Undo2,
  UserRound,
  Wand2,
  Waves,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useEditor } from '../state/EditorContext';
import { AdjustmentStudioTab, FilterStudioTab } from './PhotoshopWorkflowModals';
import { SelectStudioTab } from './SelectStudioModal';
import { LayerEngineTab } from './LayerEngineModal';
import { DevPipelineTab } from './DevPipelineModal';
import { openUniversalSaveDialog } from './UniversalFileDialog';
import { generateLayerCss, generateLayerSvg } from '../services/devAssetPipeline';

export type RibbonTabId =
  | 'home'
  | 'select'
  | 'adjust'
  | 'retouch'
  | 'layer'
  | 'filter'
  | 'view'
  | 'dev';

interface RibbonActionItem {
  id: string;
  label: string;
  icon: React.ReactNode;
  title?: string;
  active?: boolean;
  disabled?: boolean;
  accent?: boolean;
  onClick: () => void;
}

interface RibbonGroupDef {
  id: string;
  label: string;
  items: RibbonActionItem[];
}

export interface UniversalRibbonProps {
  onOpenFile: () => void;
  onSavePsd: () => void;
  onOpenAdjustment: (tab: AdjustmentStudioTab) => void;
  onOpenFilterStudio: (tab: FilterStudioTab) => void;
  onOpenFilterGallery: () => void;
  onOpenSelectStudio: (tab: SelectStudioTab) => void;
  onOpenLayerEngine: (tab: LayerEngineTab) => void;
  onOpenDevPipeline: (tab: DevPipelineTab) => void;
  onOpenGenFill: (mode: 'fill' | 'expand') => void;
}

const RIBBON_COLLAPSE_KEY = 'photomaster_ribbon_collapsed_v1';

const TAB_DEFS: Array<{ id: RibbonTabId; label: string }> = [
  { id: 'home', label: 'Home' },
  { id: 'select', label: 'Select' },
  { id: 'adjust', label: 'Adjust' },
  { id: 'retouch', label: 'Retouch' },
  { id: 'layer', label: 'Layer' },
  { id: 'filter', label: 'Filter' },
  { id: 'view', label: 'View' },
  { id: 'dev', label: 'Dev & Export' },
];

export const UniversalRibbon: React.FC<UniversalRibbonProps> = ({
  onOpenFile,
  onSavePsd,
  onOpenAdjustment,
  onOpenFilterStudio,
  onOpenFilterGallery,
  onOpenSelectStudio,
  onOpenLayerEngine,
  onOpenDevPipeline,
  onOpenGenFill,
}) => {
  const {
    activeDoc,
    activeTool,
    setActiveTool,
    undo,
    redo,
    canUndo,
    canRedo,
    resetAllEdits,
    setNewDocModalOpen,
    setExportModalOpen,
    openPrintModal,
    openBatchModal,
    setSettingsModalOpen,
    setLiquifyModalOpen,
    setMockup3dModalOpen,
    setMultiMergeModalOpen,
    setRightPanelTab,
    rightPanelCollapsed,
    setRightPanelCollapsed,
    comparisonMode,
    setComparisonMode,
    showRulers,
    setShowRulers,
    showGrid,
    setShowGrid,
    zoom,
    setZoom,
    setPan,
    setSelection,
    reselectLastSelection,
    invertActiveSelection,
    quickMaskMode,
    setQuickMaskMode,
    performBackgroundRemoval,
    runAutoEnhance,
    runAutoCropAnalysis,
    runFrequencySeparation,
    addAdjustmentLayerPreset,
    addLayer,
    addArtboard,
    groupSelectedLayer,
    duplicateLayer,
    toggleClippingMask,
    convertLayerToSmartObject,
    createMaskFromTransparency,
    arrangeActiveLayer,
    mergeDownLayer,
    stampVisibleLayer,
    flattenAllLayers,
    showToast,
  } = useEditor();

  const [activeTab, setActiveTab] = useState<RibbonTabId>('home');
  const [collapsed, setCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem(RIBBON_COLLAPSE_KEY) === '1';
    } catch {
      return false;
    }
  });

  if (!activeDoc) return null;

  const toggleCollapse = () => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(RIBBON_COLLAPSE_KEY, next ? '1' : '0');
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  const selectedLayer = activeDoc.layers.find((l) => l.id === activeDoc.selectedLayerId);

  const copyCss = () => {
    if (!selectedLayer) return;
    const css = generateLayerCss(selectedLayer, activeDoc.width, activeDoc.height);
    navigator.clipboard?.writeText(css).catch(() => {});
    showToast(`Copied CSS for "${selectedLayer.name}"`);
  };

  const copySvg = () => {
    if (!selectedLayer) return;
    const svg = generateLayerSvg(selectedLayer, activeDoc.width, activeDoc.height);
    navigator.clipboard?.writeText(svg).catch(() => {});
    showToast(`Copied SVG for "${selectedLayer.name}"`);
  };

  const groupsByTab: Record<RibbonTabId, RibbonGroupDef[]> = {
    home: [
      {
        id: 'doc',
        label: 'Document',
        items: [
          { id: 'new', label: 'New', icon: <FilePlus2 className="w-3.5 h-3.5" />, title: 'New Document (Ctrl+N)', onClick: () => setNewDocModalOpen(true) },
          { id: 'open', label: 'Open', icon: <FolderOpen className="w-3.5 h-3.5" />, title: 'Open Image / RAW / PSD / .pmd (Ctrl+O)', onClick: onOpenFile },
          { id: 'save-pmd', label: 'Save .pmd', icon: <Save className="w-3.5 h-3.5" />, title: 'Save Project to Device (.pmd)', onClick: () => openUniversalSaveDialog('pmd') },
          { id: 'save-psd', label: 'Save .PSD', icon: <Save className="w-3.5 h-3.5" />, title: 'Save Master .PSD (Shift+Ctrl+S)', onClick: onSavePsd },
          { id: 'export', label: 'Export', icon: <Download className="w-3.5 h-3.5" />, title: 'Export As (Alt+Shift+Ctrl+W)', accent: true, onClick: () => setExportModalOpen(true) },
          { id: 'print', label: 'Print', icon: <Printer className="w-3.5 h-3.5" />, title: 'Print & Prepress (Ctrl+P)', onClick: () => openPrintModal() },
          { id: 'batch', label: 'Batch', icon: <LayoutGrid className="w-3.5 h-3.5" />, title: 'Batch Process Studio', onClick: () => openBatchModal() },
        ],
      },
      {
        id: 'history',
        label: 'History',
        items: [
          { id: 'undo', label: 'Undo', icon: <Undo2 className="w-3.5 h-3.5" />, title: 'Undo (Ctrl+Z)', disabled: !canUndo, onClick: undo },
          { id: 'redo', label: 'Redo', icon: <Redo2 className="w-3.5 h-3.5" />, title: 'Redo (Ctrl+Y)', disabled: !canRedo, onClick: redo },
          { id: 'reset', label: 'Reset', icon: <RotateCcw className="w-3.5 h-3.5" />, title: 'Reset All Edits', onClick: resetAllEdits },
        ],
      },
      {
        id: 'quick',
        label: 'Quick Studios',
        items: [
          { id: 'q-gallery', label: '31 Filters', icon: <Sparkles className="w-3.5 h-3.5" />, title: 'Filter Gallery (Alt+Shift+F)', onClick: onOpenFilterGallery },
          { id: 'q-camraw', label: 'Camera Raw', icon: <SlidersHorizontal className="w-3.5 h-3.5" />, title: 'Camera Raw Filter (Shift+Ctrl+A)', onClick: () => onOpenFilterStudio('camera-raw') },
          { id: 'q-layers', label: 'Layers', icon: <Layers className="w-3.5 h-3.5" />, title: 'Toggle Layers Panel (F7)', onClick: () => { setRightPanelCollapsed(false); setRightPanelTab('layers'); } },
          { id: 'q-split', label: 'Compare', icon: <Columns2 className="w-3.5 h-3.5" />, active: comparisonMode === 'split', onClick: () => setComparisonMode(comparisonMode === 'split' ? 'none' : 'split') },
        ],
      },
    ],
    select: [
      {
        id: 'sel-tools',
        label: 'Selection Tools',
        items: [
          { id: 't-move', label: 'Move', icon: <Move className="w-3.5 h-3.5" />, active: activeTool === 'move', title: 'Move Tool (V)', onClick: () => setActiveTool('move') },
          { id: 't-marq', label: 'Marquee', icon: <Square className="w-3.5 h-3.5" />, active: activeTool === 'marquee', title: 'Marquee (M)', onClick: () => setActiveTool('marquee') },
          { id: 't-lasso', label: 'Lasso', icon: <PenTool className="w-3.5 h-3.5" />, active: activeTool === 'lasso', title: 'Lasso (L)', onClick: () => setActiveTool('lasso') },
          { id: 't-obj', label: 'Object', icon: <Crosshair className="w-3.5 h-3.5" />, active: activeTool === 'object-select', title: 'Object Selection (W)', onClick: () => setActiveTool('object-select') },
          { id: 't-wand', label: 'Wand', icon: <Wand2 className="w-3.5 h-3.5" />, active: activeTool === 'magic-wand', title: 'Magic Wand (W)', onClick: () => setActiveTool('magic-wand') },
        ],
      },
      {
        id: 'sel-ops',
        label: 'Mask Algebra',
        items: [
          { id: 's-all', label: 'All', icon: <Maximize2 className="w-3.5 h-3.5" />, title: 'Select All (Ctrl+A)', onClick: () => setSelection({ x: 0, y: 0, width: 1, height: 1, shape: 'rect' }) },
          { id: 's-desel', label: 'Deselect', icon: <MousePointer2 className="w-3.5 h-3.5" />, title: 'Deselect (Ctrl+D)', onClick: () => setSelection(null) },
          { id: 's-resel', label: 'Reselect', icon: <RotateCcw className="w-3.5 h-3.5" />, title: 'Reselect (Ctrl+Shift+D)', onClick: reselectLastSelection },
          { id: 's-inv', label: 'Inverse', icon: <Blend className="w-3.5 h-3.5" />, title: 'Inverse (Ctrl+Shift+I)', onClick: invertActiveSelection },
          { id: 's-qm', label: 'Quick Mask', icon: <Eye className="w-3.5 h-3.5" />, active: quickMaskMode, title: 'Quick Mask Mode (Q)', onClick: () => setQuickMaskMode(!quickMaskMode) },
        ],
      },
      {
        id: 'sel-studios',
        label: 'Refine & Segmentation',
        items: [
          { id: 's-subj', label: 'Subject', icon: <UserRound className="w-3.5 h-3.5" />, onClick: () => onOpenSelectStudio('subject-sky') },
          { id: 's-sky', label: 'Sky', icon: <Cloud className="w-3.5 h-3.5" />, onClick: () => onOpenSelectStudio('subject-sky') },
          { id: 's-focus', label: 'Focus', icon: <Focus className="w-3.5 h-3.5" />, onClick: () => onOpenSelectStudio('focus-area') },
          { id: 's-color', label: 'Color Range', icon: <Palette className="w-3.5 h-3.5" />, onClick: () => onOpenSelectStudio('color-range') },
          { id: 's-mod', label: 'Modify', icon: <Sliders className="w-3.5 h-3.5" />, title: 'Feather / Border / Smooth / Expand / Contract', onClick: () => onOpenSelectStudio('modify') },
          { id: 's-tf', label: 'Transform', icon: <Move className="w-3.5 h-3.5" />, onClick: () => onOpenSelectStudio('transform') },
          { id: 's-mat', label: 'Matting', icon: <Scissors className="w-3.5 h-3.5" />, title: '3-Stage Trimap & Color Decontamination', accent: true, onClick: () => onOpenSelectStudio('matting') },
        ],
      },
    ],
    adjust: [
      {
        id: 'adj-tone',
        label: 'Color & Tone',
        items: [
          { id: 'a-lvl', label: 'Levels', icon: <Sliders className="w-3.5 h-3.5" />, title: 'Levels (Ctrl+L)', onClick: () => onOpenAdjustment('levels') },
          { id: 'a-crv', label: 'Curves', icon: <Waves className="w-3.5 h-3.5" />, title: 'Curves (Ctrl+M)', onClick: () => onOpenAdjustment('curves') },
          { id: 'a-hsl', label: 'Hue / Sat', icon: <Palette className="w-3.5 h-3.5" />, title: 'Hue/Saturation (Ctrl+U)', onClick: () => onOpenAdjustment('hue-sat') },
          { id: 'a-vib', label: 'Vibrance', icon: <Sparkles className="w-3.5 h-3.5" />, onClick: () => onOpenAdjustment('vibrance') },
          { id: 'a-cb', label: 'Balance', icon: <Blend className="w-3.5 h-3.5" />, onClick: () => onOpenAdjustment('color-balance') },
          { id: 'a-exp', label: 'Exposure', icon: <Sun className="w-3.5 h-3.5" />, onClick: () => onOpenAdjustment('exposure') },
        ],
      },
      {
        id: 'adj-auto',
        label: 'Auto Fix',
        items: [
          { id: 'a-enh', label: 'Auto Tone', icon: <Sparkles className="w-3.5 h-3.5" />, accent: true, onClick: () => runAutoEnhance('balanced') },
          { id: 'a-crop', label: 'Auto Crop', icon: <Crop className="w-3.5 h-3.5" />, onClick: () => runAutoCropAnalysis() },
        ],
      },
      {
        id: 'adj-layers',
        label: 'Non-Destructive Layers',
        items: [
          { id: 'al-crv', label: '+ Curves', icon: <Layers className="w-3.5 h-3.5" />, onClick: () => { addAdjustmentLayerPreset('curves'); setRightPanelTab('properties'); } },
          { id: 'al-lvl', label: '+ Levels', icon: <Layers className="w-3.5 h-3.5" />, onClick: () => { addAdjustmentLayerPreset('levels'); setRightPanelTab('properties'); } },
          { id: 'al-hsl', label: '+ Hue/Sat', icon: <Layers className="w-3.5 h-3.5" />, onClick: () => { addAdjustmentLayerPreset('hue-sat'); setRightPanelTab('properties'); } },
          { id: 'al-bw', label: '+ B&W', icon: <Layers className="w-3.5 h-3.5" />, onClick: () => { addAdjustmentLayerPreset('bw'); setRightPanelTab('properties'); } },
        ],
      },
    ],
    retouch: [
      {
        id: 'ret-cleanup',
        label: 'Cleanup',
        items: [
          { id: 'r-rem', label: 'Remove', icon: <Eraser className="w-3.5 h-3.5" />, active: activeTool === 'remove-tool', title: 'Remove Tool (J)', onClick: () => setActiveTool('remove-tool') },
          { id: 'r-heal', label: 'Spot Heal', icon: <Bandage className="w-3.5 h-3.5" />, active: activeTool === 'healing', title: 'Spot Healing (J)', onClick: () => setActiveTool('healing') },
          { id: 'r-patch', label: 'Patch', icon: <Scissors className="w-3.5 h-3.5" />, active: activeTool === 'patch', title: 'Patch Tool (J)', onClick: () => setActiveTool('patch') },
          { id: 'r-clone', label: 'Clone', icon: <Stamp className="w-3.5 h-3.5" />, active: activeTool === 'clone-stamp', title: 'Clone Stamp (S)', onClick: () => setActiveTool('clone-stamp') },
        ],
      },
      {
        id: 'ret-paint',
        label: 'Brush & Tone',
        items: [
          { id: 'r-brush', label: 'Brush', icon: <Brush className="w-3.5 h-3.5" />, active: activeTool === 'brush', title: 'Brush (B)', onClick: () => setActiveTool('brush') },
          { id: 'r-eraser', label: 'Eraser', icon: <Eraser className="w-3.5 h-3.5" />, active: activeTool === 'eraser', title: 'Eraser (E)', onClick: () => setActiveTool('eraser') },
          { id: 'r-dodge', label: 'Dodge/Burn', icon: <Sun className="w-3.5 h-3.5" />, active: activeTool === 'dodge-burn', title: 'Dodge / Burn (O)', onClick: () => setActiveTool('dodge-burn') },
          { id: 'r-crop', label: 'Crop', icon: <Crop className="w-3.5 h-3.5" />, active: activeTool === 'crop', title: 'Crop Tool (C)', onClick: () => setActiveTool('crop') },
        ],
      },
      {
        id: 'ret-smart',
        label: 'Smart Offline Tools',
        items: [
          { id: 'r-gf', label: 'Gen Fill', icon: <Wand2 className="w-3.5 h-3.5" />, accent: true, onClick: () => onOpenGenFill('fill') },
          { id: 'r-ge', label: 'Gen Expand', icon: <Expand className="w-3.5 h-3.5" />, onClick: () => onOpenGenFill('expand') },
          { id: 'r-bg', label: 'Remove BG', icon: <Scissors className="w-3.5 h-3.5" />, onClick: () => void performBackgroundRemoval() },
          { id: 'r-fs', label: 'Freq. Sep.', icon: <Layers className="w-3.5 h-3.5" />, onClick: () => { void runFrequencySeparation(); setRightPanelTab('layers'); } },
        ],
      },
    ],
    layer: [
      {
        id: 'l-create',
        label: 'Create',
        items: [
          { id: 'l-paint', label: 'Paint', icon: <Brush className="w-3.5 h-3.5" />, onClick: () => { addLayer('paint'); setRightPanelTab('layers'); } },
          { id: 'l-text', label: 'Text', icon: <Type className="w-3.5 h-3.5" />, onClick: () => addLayer('text', { textContent: 'PHOTO MASTER', textColor: '#ffffff', fontSize: 48, x: 0.5, y: 0.8 }) },
          { id: 'l-fill', label: 'Fill Layer', icon: <Palette className="w-3.5 h-3.5" />, onClick: () => onOpenLayerEngine('fill') },
          { id: 'l-grp', label: 'Group', icon: <FolderPlus className="w-3.5 h-3.5" />, title: 'Group Active Layer (Ctrl+G)', onClick: groupSelectedLayer },
          { id: 'l-ab', label: 'Artboard', icon: <LayoutGrid className="w-3.5 h-3.5" />, onClick: () => addArtboard() },
        ],
      },
      {
        id: 'l-fx',
        label: 'Styles & Masking',
        items: [
          { id: 'l-style', label: 'Layer FX', icon: <Sparkles className="w-3.5 h-3.5" />, accent: true, title: 'Layer Styles & Opacity vs Fill', onClick: () => onOpenLayerEngine('styles') },
          { id: 'l-mask', label: 'Alpha Mask', icon: <Scissors className="w-3.5 h-3.5" />, title: 'Create Mask from Transparency', onClick: () => void createMaskFromTransparency() },
          { id: 'l-clip', label: 'Clip Mask', icon: <Layers className="w-3.5 h-3.5" />, onClick: () => selectedLayer && toggleClippingMask(selectedLayer.id) },
          { id: 'l-lock', label: 'Locks', icon: <Lock className="w-3.5 h-3.5" />, title: 'Vector Mask, Group Isolation & Locks', onClick: () => onOpenLayerEngine('masks-locks') },
          { id: 'l-so', label: 'Smart Obj', icon: <Box className="w-3.5 h-3.5" />, onClick: () => onOpenLayerEngine('smart') },
        ],
      },
      {
        id: 'l-arr',
        label: 'Arrange & Composite',
        items: [
          { id: 'l-up', label: 'Forward', icon: <ArrowUp className="w-3.5 h-3.5" />, title: 'Bring Forward (Ctrl+])', onClick: () => arrangeActiveLayer('forward') },
          { id: 'l-dn', label: 'Backward', icon: <ArrowDown className="w-3.5 h-3.5" />, title: 'Send Backward (Ctrl+[)', onClick: () => arrangeActiveLayer('backward') },
          { id: 'l-dup', label: 'Duplicate', icon: <Copy className="w-3.5 h-3.5" />, title: 'Duplicate (Ctrl+J)', onClick: () => selectedLayer && duplicateLayer(selectedLayer.id) },
          { id: 'l-mrg', label: 'Merge', icon: <Layers className="w-3.5 h-3.5" />, onClick: () => selectedLayer && void mergeDownLayer(selectedLayer.id) },
          { id: 'l-stp', label: 'Stamp Vis', icon: <Stamp className="w-3.5 h-3.5" />, title: 'Stamp Visible (Ctrl+Alt+Shift+E)', onClick: () => void stampVisibleLayer() },
          { id: 'l-flt', label: 'Flatten', icon: <FileImage className="w-3.5 h-3.5" />, onClick: () => void flattenAllLayers() },
          { id: 'l-tree', label: 'Scene Tree', icon: <FolderTree className="w-3.5 h-3.5" />, onClick: () => onOpenLayerEngine('tree') },
        ],
      },
    ],
    filter: [
      {
        id: 'f-gal',
        label: 'Pipeline',
        items: [
          { id: 'f-all', label: 'Filter Gallery', icon: <Sparkles className="w-3.5 h-3.5" />, accent: true, title: '31 Linear-RGB Filters (Alt+Shift+F)', onClick: onOpenFilterGallery },
          { id: 'f-cr', label: 'Camera Raw', icon: <SlidersHorizontal className="w-3.5 h-3.5" />, title: 'Camera Raw (Shift+Ctrl+A)', onClick: () => onOpenFilterStudio('camera-raw') },
        ],
      },
      {
        id: 'f-core',
        label: 'Core Filters',
        items: [
          { id: 'f-blur', label: 'Gaussian', icon: <Waves className="w-3.5 h-3.5" />, onClick: () => onOpenFilterStudio('gaussian-blur') },
          { id: 'f-hp', label: 'High Pass', icon: <Focus className="w-3.5 h-3.5" />, onClick: () => onOpenFilterStudio('high-pass') },
          { id: 'f-usm', label: 'Unsharp', icon: <Sliders className="w-3.5 h-3.5" />, onClick: () => onOpenFilterStudio('unsharp-mask') },
          { id: 'f-dn', label: 'Denoise', icon: <Wand2 className="w-3.5 h-3.5" />, onClick: () => onOpenFilterStudio('noise-reduction') },
          { id: 'f-ns', label: 'Add Noise', icon: <Grid3X3 className="w-3.5 h-3.5" />, onClick: () => onOpenFilterStudio('add-noise') },
          { id: 'f-lc', label: 'Lens Fix', icon: <Maximize2 className="w-3.5 h-3.5" />, onClick: () => onOpenFilterStudio('lens-correction') },
        ],
      },
      {
        id: 'f-adv',
        label: 'Warp & 3D',
        items: [
          { id: 'f-liq', label: 'Liquify', icon: <Waves className="w-3.5 h-3.5" />, title: 'Liquify Warp (Shift+Ctrl+X)', onClick: () => setLiquifyModalOpen(true) },
          { id: 'f-3d', label: '3D Mockup', icon: <Box className="w-3.5 h-3.5" />, onClick: () => setMockup3dModalOpen(true) },
          { id: 'f-hdr', label: 'HDR Merge', icon: <ImagePlus className="w-3.5 h-3.5" />, onClick: () => setMultiMergeModalOpen(true) },
        ],
      },
    ],
    view: [
      {
        id: 'v-zoom',
        label: 'Zoom',
        items: [
          { id: 'v-zin', label: 'Zoom In', icon: <ZoomIn className="w-3.5 h-3.5" />, onClick: () => setZoom(Math.min(8, Number((zoom * 1.25).toFixed(2)))) },
          { id: 'v-zout', label: 'Zoom Out', icon: <ZoomOut className="w-3.5 h-3.5" />, onClick: () => setZoom(Math.max(0.15, Number((zoom / 1.25).toFixed(2)))) },
          { id: 'v-fit', label: '100% / Fit', icon: <Maximize2 className="w-3.5 h-3.5" />, onClick: () => { setZoom(1); setPan({ x: 0, y: 0 }); } },
        ],
      },
      {
        id: 'v-guides',
        label: 'Guides & Grids',
        items: [
          { id: 'v-rul', label: 'Rulers', icon: <Ruler className="w-3.5 h-3.5" />, active: showRulers, title: 'Toggle Rulers (Ctrl+R)', onClick: () => setShowRulers(!showRulers) },
          { id: 'v-grd', label: 'Grid', icon: <Grid3X3 className="w-3.5 h-3.5" />, active: showGrid, onClick: () => setShowGrid(!showGrid) },
          { id: 'v-lay', label: 'Layout', icon: <LayoutGrid className="w-3.5 h-3.5" />, onClick: () => onOpenDevPipeline('guides') },
        ],
      },
      {
        id: 'v-disp',
        label: 'Compare & Panels',
        items: [
          { id: 'v-spl', label: 'Split View', icon: <Columns2 className="w-3.5 h-3.5" />, active: comparisonMode === 'split', onClick: () => setComparisonMode(comparisonMode === 'split' ? 'none' : 'split') },
          { id: 'v-prf', label: 'Color Proof', icon: <Palette className="w-3.5 h-3.5" />, onClick: () => onOpenDevPipeline('color') },
          { id: 'v-pnl', label: rightPanelCollapsed ? 'Show Panels' : 'Hide Panels', icon: <Layers className="w-3.5 h-3.5" />, onClick: () => setRightPanelCollapsed(!rightPanelCollapsed) },
        ],
      },
    ],
    dev: [
      {
        id: 'd-code',
        label: 'Code & Assets',
        items: [
          { id: 'd-css', label: 'Copy CSS', icon: <Code2 className="w-3.5 h-3.5" />, onClick: copyCss },
          { id: 'd-svg', label: 'Copy SVG', icon: <Code2 className="w-3.5 h-3.5" />, onClick: copySvg },
          { id: 'd-gen', label: 'Assets @2x', icon: <FileImage className="w-3.5 h-3.5" />, onClick: () => onOpenDevPipeline('assets') },
          { id: 'd-csv', label: 'Variables', icon: <FileSpreadsheet className="w-3.5 h-3.5" />, onClick: () => onOpenDevPipeline('variables') },
          { id: 'd-lnk', label: 'Linked', icon: <Link2 className="w-3.5 h-3.5" />, onClick: () => onOpenDevPipeline('linked') },
          { id: 'd-ab', label: 'Artboards', icon: <LayoutGrid className="w-3.5 h-3.5" />, onClick: () => onOpenDevPipeline('artboards') },
          { id: 'd-slc', label: 'Slices', icon: <Scissors className="w-3.5 h-3.5" />, onClick: () => onOpenDevPipeline('slices') },
        ],
      },
      {
        id: 'd-out',
        label: 'Output & System',
        items: [
          { id: 'd-psd', label: 'Save .PSD', icon: <Save className="w-3.5 h-3.5" />, onClick: onSavePsd },
          { id: 'd-exp', label: 'Export As', icon: <Download className="w-3.5 h-3.5" />, accent: true, onClick: () => setExportModalOpen(true) },
          { id: 'd-prt', label: 'Print', icon: <Printer className="w-3.5 h-3.5" />, onClick: () => openPrintModal() },
          { id: 'd-act', label: 'Actions', icon: <Sliders className="w-3.5 h-3.5" />, title: 'Actions Panel (Alt+F9)', onClick: () => { setRightPanelCollapsed(false); setRightPanelTab('actions'); } },
          { id: 'd-set', label: 'Settings', icon: <Settings className="w-3.5 h-3.5" />, onClick: () => setSettingsModalOpen(true) },
        ],
      },
    ],
  };

  const currentGroups = groupsByTab[activeTab];

  return (
    <div
      data-testid="universal-ribbon"
      aria-label="Universal Tool Ribbon"
      className="shrink-0 select-none border-b border-zinc-300 dark:border-[#35353a] bg-zinc-100 dark:bg-[#202024]"
    >
      {/* Tab Strip */}
      <div className="h-7 px-2 flex items-center justify-between border-b border-zinc-200/80 dark:border-[#2e2e33] gap-2">
        <div className="flex items-center gap-0.5 overflow-x-auto" role="tablist" aria-label="Ribbon Categories">
          {TAB_DEFS.map((t) => {
            const isActive = activeTab === t.id && !collapsed;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => {
                  if (activeTab === t.id && collapsed) {
                    toggleCollapse();
                  } else {
                    setActiveTab(t.id);
                    if (collapsed) toggleCollapse();
                  }
                }}
                className={`px-2.5 h-7 text-[11px] font-medium whitespace-nowrap transition-colors border-b-2 ${
                  isActive
                    ? 'border-sky-500 text-sky-600 dark:text-sky-400 bg-white dark:bg-[#28282c]'
                    : 'border-transparent text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-200/60 dark:hover:bg-[#2a2a2f]'
                }`}
              >
                {t.label}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={toggleCollapse}
          aria-label={collapsed ? 'Expand Ribbon' : 'Collapse Ribbon'}
          title={collapsed ? 'Expand Universal Ribbon' : 'Collapse Universal Ribbon'}
          className="p-1 rounded-xs text-zinc-500 dark:text-zinc-400 hover:bg-zinc-200 dark:hover:bg-[#323237] hover:text-zinc-900 dark:hover:text-zinc-100 shrink-0"
        >
          {collapsed ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
        </button>
      </div>

      {/* Grouped Command Deck */}
      {!collapsed && (
        <div
          role="tabpanel"
          aria-label={`${TAB_DEFS.find((t) => t.id === activeTab)?.label ?? ''} Ribbon Tools`}
          className="h-[54px] px-2 flex items-stretch gap-1 overflow-x-auto bg-white dark:bg-[#26262a]"
        >
          {currentGroups.map((group, gi) => (
            <div
              key={group.id}
              className={`flex flex-col justify-between px-2 py-1 shrink-0 ${
                gi > 0 ? 'border-l border-zinc-200 dark:border-[#343439]' : ''
              }`}
            >
              <div className="flex items-center gap-0.5">
                {group.items.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    disabled={item.disabled}
                    onClick={item.onClick}
                    title={item.title ?? item.label}
                    className={`flex items-center gap-1 px-2 py-1 rounded-xs text-[11px] font-medium whitespace-nowrap transition-colors disabled:opacity-35 disabled:pointer-events-none ${
                      item.active
                        ? 'bg-sky-500/20 text-sky-700 dark:text-sky-300 ring-1 ring-sky-500/50'
                        : item.accent
                          ? 'bg-sky-600 hover:bg-sky-500 text-white'
                          : 'text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-[#34343a]'
                    }`}
                  >
                    {item.icon}
                    <span>{item.label}</span>
                  </button>
                ))}
              </div>
              <div className="text-[9px] leading-none uppercase tracking-wider text-center text-zinc-400 dark:text-zinc-500">
                {group.label}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
