import React, { useRef, useState } from 'react';
import {
  Brush,
  Crop,
  Download,
  Droplet,
  Eraser,
  FolderOpen,
  Hand,
  HeartHandshake,
  Lasso,
  Layers,
  Maximize2,
  Minus,
  Moon,
  MousePointer2,
  PaintBucket,
  PenTool,
  Pencil,
  Plus,
  Redo2,
  RotateCcw,
  Save,
  Settings,
  Shapes,
  Sliders,
  Smartphone,
  Sparkles,
  SquareDashed,
  Stamp,
  Sun,
  Type,
  Undo2,
  Wand2,
  X,
  ZoomIn,
} from 'lucide-react';
import { useEditor } from '../state/EditorContext';
import { BRAND_EMBLEM_URL, SAMPLE_PHOTOS } from '../services/samplePhotos';
import { DESIGN_TEMPLATES } from '../templates/catalog';
import { CanvasStage } from './CanvasStage';
import { RgbHistogram } from './RgbHistogram';
import { PresetsPanel } from '../panels/PresetsPanel';
import { AiAssistantPanel } from '../panels/AiAssistantPanel';
import { AdjustmentsPanel } from '../panels/AdjustmentsPanel';
import { LayersPanel } from '../panels/LayersPanel';
import { HistoryPanel } from '../panels/HistoryPanel';
import {
  ColorPanel,
  NavigatorPanel,
  PropertiesPanel,
} from '../panels/PropertiesHistoryColorPanels';
import { RightPanelTab, ToolId } from '../types/editor';

const TOOLS: Array<{ id: ToolId; label: string; shortcut: string; icon: React.ReactNode }> = [
  { id: 'move', label: 'Move', shortcut: 'V', icon: <MousePointer2 className="w-4 h-4" /> },
  { id: 'marquee', label: 'Marquee Select', shortcut: 'M', icon: <SquareDashed className="w-4 h-4" /> },
  { id: 'lasso', label: 'Lasso Select', shortcut: 'L', icon: <Lasso className="w-4 h-4" /> },
  { id: 'magic-wand', label: 'Magic Wand', shortcut: 'W', icon: <Wand2 className="w-4 h-4" /> },
  { id: 'crop', label: 'Crop', shortcut: 'C', icon: <Crop className="w-4 h-4" /> },
  { id: 'perspective-crop', label: 'Perspective Crop', shortcut: 'Shift+C', icon: <Crop className="w-4 h-4" /> },
  { id: 'brush', label: 'Brush', shortcut: 'B', icon: <Brush className="w-4 h-4" /> },
  { id: 'pencil', label: 'Pencil', shortcut: 'N', icon: <Pencil className="w-4 h-4" /> },
  { id: 'eraser', label: 'Eraser', shortcut: 'E', icon: <Eraser className="w-4 h-4" /> },
  { id: 'clone-stamp', label: 'Clone Stamp', shortcut: 'S', icon: <Stamp className="w-4 h-4" /> },
  { id: 'healing', label: 'Healing Brush', shortcut: 'J', icon: <HeartHandshake className="w-4 h-4" /> },
  { id: 'retouch', label: 'Retouch Soften', shortcut: 'R', icon: <Droplet className="w-4 h-4" /> },
  { id: 'gradient', label: 'Gradient Fill', shortcut: 'G', icon: <Sliders className="w-4 h-4" /> },
  { id: 'paint-bucket', label: 'Paint Bucket', shortcut: 'K', icon: <PaintBucket className="w-4 h-4" /> },
  { id: 'pen', label: 'Pen Path', shortcut: 'P', icon: <PenTool className="w-4 h-4" /> },
  { id: 'shape', label: 'Shape Tool', shortcut: 'U', icon: <Shapes className="w-4 h-4" /> },
  { id: 'text', label: 'Text Tool', shortcut: 'T', icon: <Type className="w-4 h-4" /> },
  { id: 'hand', label: 'Hand Pan', shortcut: 'H', icon: <Hand className="w-4 h-4" /> },
  { id: 'zoom', label: 'Zoom', shortcut: 'Z', icon: <ZoomIn className="w-4 h-4" /> },
];

type MenuName =
  | 'File'
  | 'Edit'
  | 'Image'
  | 'Presets'
  | 'AI Studio'
  | 'Layer'
  | 'Select'
  | 'Filter'
  | 'View'
  | 'Window'
  | 'Help';

export const DesktopWorkspace: React.FC = () => {
  const {
    resolvedTheme,
    toggleTheme,
    setPlatformMode,
    documents,
    activeDoc,
    setActiveDocId,
    closeDocument,
    openSamplePhoto,
    importImageFiles,
    saveCurrentProject,
    allPresets,
    presetThumbnails,
    activePreset,
    applyPreset,
    setPresetIntensity,
    resetAllEdits,
    recommendPresetsForPhoto,
    runAutoEnhance,
    runAutoCropAnalysis,
    isAnalyzingCrop,
    updateManualAdjustment,
    addLayer,
    updateLayerProps,
    duplicateLayer,
    deleteLayer,
    groupSelectedLayer,
    autoBlendLayers,
    flattenAndExportLayer,
    activeTool,
    setActiveTool,
    brushSize,
    setBrushSize,
    brushOpacity,
    setBrushOpacity,
    brushColor,
    setBrushColor,
    shapeKindChoice,
    setShapeKindChoice,
    toolTolerance,
    setToolTolerance,
    cropAspectRatio,
    setCropAspectRatio,
    zoom,
    setZoom,
    setPan,
    comparisonMode,
    setComparisonMode,
    setSelection,
    applyCropRect,
    undo,
    redo,
    canUndo,
    canRedo,
    sampledColor,
    rightPanelTab,
    setRightPanelTab,
    savedLayouts,
    savedWorkspacePreset,
    loadWorkspaceLayout,
    saveWorkspaceLayout,
    showBottomFilmstrip,
    setShowBottomFilmstrip,
    showLeftToolbar,
    setShowLeftToolbar,
    setExportModalOpen,
    openBatchModal,
    setWorkflowModalType,
    setAboutModalOpen,
    setShortcutsModalOpen,
    setSettingsModalOpen,
    setCameraModalOpen,
    applyTemplateToDocument,
    showToast,
  } = useEditor();

  const [openMenu, setOpenMenu] = useState<MenuName | null>(null);
  const [showTemplatesDrawer, setShowTemplatesDrawer] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const selectedLayer = activeDoc?.layers.find((l) => l.id === activeDoc.selectedLayerId) ?? null;

  const toggleFullscreenWindow = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  };

  const renderMenuItems = (menu: MenuName) => {
    const close = () => setOpenMenu(null);
    const items: Array<{ label: string; action: () => void }> = [];

    if (menu === 'File') {
      items.push(
        { label: 'Import Image or .pmaster...', action: () => { fileInputRef.current?.click(); close(); } },
        { label: 'Capture from Camera...', action: () => { setCameraModalOpen(true); close(); } },
        { label: 'Batch Process Photos...', action: () => { openBatchModal(); close(); } },
        { label: 'Browse Templates Studio...', action: () => { setShowTemplatesDrawer(true); close(); } },
        { label: 'Save Project Locally (Ctrl+S)', action: () => { saveCurrentProject(); close(); } },
        { label: 'Export Photograph (Ctrl+E)', action: () => { setExportModalOpen(true); close(); } },
        ...SAMPLE_PHOTOS.slice(0, 3).map((s) => ({
          label: `Open Sample: ${s.name}`,
          action: () => { openSamplePhoto(s.url, s.name); close(); },
        }))
      );
    } else if (menu === 'Edit') {
      items.push(
        { label: 'Undo (Ctrl+Z)', action: () => { undo(); close(); } },
        { label: 'Redo (Ctrl+Y)', action: () => { redo(); close(); } },
        { label: 'Reset All Edits', action: () => { resetAllEdits(); close(); } },
        { label: 'Studio Settings & Theme...', action: () => { setSettingsModalOpen(true); close(); } }
      );
    } else if (menu === 'Image') {
      items.push(
        { label: 'Auto-Crop Composition Suggestions', action: () => { runAutoCropAnalysis(); close(); } },
        { label: 'Auto Enhance (Natural)', action: () => { runAutoEnhance('natural'); close(); } },
        { label: 'Auto Enhance (Balanced)', action: () => { runAutoEnhance('balanced'); close(); } },
        { label: 'Auto Enhance (Vibrant)', action: () => { runAutoEnhance('vibrant'); close(); } },
        { label: 'Guided Portrait Workflow', action: () => { setWorkflowModalType('portrait'); close(); } },
        { label: 'Guided Landscape Workflow', action: () => { setWorkflowModalType('landscape'); close(); } },
        { label: 'Guided Product Workflow', action: () => { setWorkflowModalType('product'); close(); } },
        { label: 'Guided Social Media Workflow', action: () => { setWorkflowModalType('social'); close(); } }
      );
    } else if (menu === 'Presets') {
      items.push(
        { label: 'Recommend a Preset for My Photo', action: () => { setRightPanelTab('presets'); recommendPresetsForPhoto(false); close(); } },
        { label: 'Batch Apply Preset to Gallery...', action: () => { openBatchModal(); close(); } },
        { label: 'Open Presets Panel', action: () => { setRightPanelTab('presets'); close(); } },
        { label: 'Clear Active Preset', action: () => { applyPreset(null, 100); close(); } }
      );
    } else if (menu === 'AI Studio') {
      items.push(
        { label: 'Open AI Studio Panel', action: () => { setRightPanelTab('ai-assistant'); close(); } },
        { label: 'Batch AI Enhance Gallery...', action: () => { openBatchModal(); close(); } },
        { label: 'Recommend 5 Presets (Gemini Vision)', action: () => { setRightPanelTab('presets'); recommendPresetsForPhoto(true); close(); } }
      );
    } else if (menu === 'Layer') {
      items.push(
        { label: 'Open Layers Panel', action: () => { setRightPanelTab('layers'); close(); } },
        { label: 'New Paint Layer', action: () => { addLayer('paint'); setRightPanelTab('layers'); close(); } },
        { label: 'New Text Layer', action: () => { addLayer('text', { textContent: 'PHOTO MASTER', textColor: '#ffffff', fontSize: 48, x: 0.5, y: 0.8 }); close(); } },
        { label: 'New Adjustment Layer', action: () => { addLayer('adjustment', { name: 'Exposure Lift', adjustmentParams: { exposure: 10 } }); close(); } },
        { label: 'Duplicate Active Layer', action: () => { if (activeDoc) duplicateLayer(activeDoc.selectedLayerId); close(); } },
        { label: 'Group Active Layer', action: () => { groupSelectedLayer(); close(); } },
        { label: 'Auto-Blend Stacked Layers', action: () => { autoBlendLayers(); setRightPanelTab('layers'); close(); } },
        { label: 'Flatten and Export Layer (PNG)', action: () => { if (activeDoc) flattenAndExportLayer(activeDoc.selectedLayerId); close(); } },
        { label: 'Delete Active Layer', action: () => { if (activeDoc) deleteLayer(activeDoc.selectedLayerId); close(); } }
      );
    } else if (menu === 'Select') {
      items.push(
        { label: 'Select All Canvas', action: () => { setSelection({ x: 0.05, y: 0.05, width: 0.9, height: 0.9, shape: 'rect' }); close(); } },
        { label: 'Deselect', action: () => { setSelection(null); close(); } }
      );
    } else if (menu === 'Filter') {
      items.push(
        { label: 'Gaussian Blur', action: () => { updateManualAdjustment('creative', { blur: 4, blurType: 'gaussian', glow: 0, halftone: 0, duotone: false, duotoneShadow: '#000', duotoneHighlight: '#fff', posterize: 0, sketch: 0, watercolor: 0, highPass: 0 }); setRightPanelTab('adjustments'); close(); } },
        { label: 'Motion Blur', action: () => { updateManualAdjustment('creative', { blur: 6, blurType: 'motion', glow: 0, halftone: 0, duotone: false, duotoneShadow: '#000', duotoneHighlight: '#fff', posterize: 0, sketch: 0, watercolor: 0, highPass: 0 }); setRightPanelTab('adjustments'); close(); } },
        { label: 'Dreamy Glow', action: () => { applyPreset('cre-dreamy-glow', 85); close(); } },
        { label: 'Pencil Sketch', action: () => { updateManualAdjustment('creative', { blur: 0, blurType: 'gaussian', glow: 0, halftone: 0, duotone: false, duotoneShadow: '#000', duotoneHighlight: '#fff', posterize: 0, sketch: 85, watercolor: 0, highPass: 0 }); setRightPanelTab('adjustments'); close(); } }
      );
    } else if (menu === 'View') {
      items.push(
        { label: 'Zoom In (125%)', action: () => { setZoom(Math.min(4, zoom + 0.25)); close(); } },
        { label: 'Zoom Out (75%)', action: () => { setZoom(Math.max(0.25, zoom - 0.25)); close(); } },
        { label: 'Reset View (100%)', action: () => { setZoom(1); setPan({ x: 0, y: 0 }); close(); } },
        { label: 'Split Before/After', action: () => { setComparisonMode('split'); close(); } },
        { label: 'Side-by-Side Comparison', action: () => { setComparisonMode('side-by-side'); close(); } },
        { label: 'Fullscreen Comparison', action: () => { setComparisonMode('fullscreen'); close(); } }
      );
    } else if (menu === 'Window') {
      items.push(
        { label: `${showLeftToolbar ? 'Hide' : 'Show'} Left Toolbar`, action: () => { setShowLeftToolbar(!showLeftToolbar); close(); } },
        { label: `${showBottomFilmstrip ? 'Hide' : 'Show'} Bottom Preset Strip`, action: () => { setShowBottomFilmstrip(!showBottomFilmstrip); close(); } },
        ...savedLayouts.map((l) => ({
          label: `Layout: ${l.name}`,
          action: () => { loadWorkspaceLayout(l.name); close(); },
        })),
        {
          label: 'Save Current Layout...',
          action: () => {
            const name = window.prompt('Workspace layout name', savedWorkspacePreset);
            if (name) saveWorkspaceLayout(name);
            close();
          },
        }
      );
    } else if (menu === 'Help') {
      items.push(
        { label: 'Studio Settings & Theme...', action: () => { setSettingsModalOpen(true); close(); } },
        { label: 'Keyboard Shortcuts (?)', action: () => { setShortcutsModalOpen(true); close(); } },
        { label: 'Switch to Android Touch Preview', action: () => { setPlatformMode('android'); close(); } },
        { label: 'About PHOTO MASTER 1.0', action: () => { setAboutModalOpen(true); close(); } }
      );
    }

    return (
      <div className="absolute left-0 top-full mt-0.5 w-60 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 shadow-2xl py-1 z-50">
        {items.map((item) => (
          <button
            key={item.label}
            onClick={item.action}
            className="w-full text-left px-3 py-1.5 text-xs text-zinc-700 dark:text-zinc-200 hover:bg-amber-500 hover:text-zinc-950 transition-colors"
          >
            {item.label}
          </button>
        ))}
      </div>
    );
  };

  return (
    <div
      className="h-screen w-screen flex flex-col overflow-hidden bg-zinc-100 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100"
      onClick={() => openMenu && setOpenMenu(null)}
    >
      {/* 1. TITLE BAR */}
      <header className="h-9 px-3 flex items-center justify-between border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111114] shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <img
            src={BRAND_EMBLEM_URL}
            alt="PHOTO MASTER"
            className="w-5 h-5 rounded object-cover"
          />
          <span className="font-display font-bold text-xs tracking-wide whitespace-nowrap">
            PHOTO MASTER
          </span>
          <span className="text-zinc-400 text-xs">·</span>
          <span className="text-xs text-zinc-500 truncate max-w-[260px]">
            {activeDoc ? activeDoc.name : 'No Document Open'}
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            onClick={() => setPlatformMode('android')}
            title="Preview Android Touch UI"
            className="px-2 py-1 rounded text-[11px] text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center gap-1 whitespace-nowrap"
          >
            <Smartphone className="w-3.5 h-3.5" /> Mobile View
          </button>
          <button
            onClick={toggleTheme}
            title="Toggle Light/Dark Theme"
            className="p-1.5 rounded text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800"
          >
            {resolvedTheme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
          </button>
          <button
            onClick={() => setSettingsModalOpen(true)}
            title="Studio Settings & System Theme"
            className="p-1.5 rounded text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800"
          >
            <Settings className="w-3.5 h-3.5" />
          </button>
          {/* Window Controls */}
          <div className="flex items-center ml-2 border-l border-zinc-200 dark:border-zinc-800 pl-2 gap-1">
            <button
              onClick={() => setShowBottomFilmstrip(!showBottomFilmstrip)}
              title="Minimize Panels"
              className="p-1 rounded hover:bg-zinc-200 dark:hover:bg-zinc-800 text-zinc-500"
            >
              <Minus className="w-3 h-3" />
            </button>
            <button
              onClick={toggleFullscreenWindow}
              title="Maximize / Fullscreen"
              className="p-1 rounded hover:bg-zinc-200 dark:hover:bg-zinc-800 text-zinc-500"
            >
              <Maximize2 className="w-3 h-3" />
            </button>
            <button
              onClick={() => activeDoc && closeDocument(activeDoc.id)}
              title="Close Active Document"
              className="p-1 rounded hover:bg-rose-500 hover:text-white text-zinc-500"
            >
              <X className="w-3 h-3" />
            </button>
          </div>
        </div>
      </header>

      {/* 2. MENU BAR */}
      <nav
        onClick={(e) => e.stopPropagation()}
        className="h-7 px-3 flex items-center justify-between border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#141418] text-xs shrink-0"
      >
        <div className="flex items-center gap-1">
          {(
            ['File', 'Edit', 'Image', 'Presets', 'AI Studio', 'Layer', 'Select', 'Filter', 'View', 'Window', 'Help'] as MenuName[]
          ).map((menu) => (
            <div key={menu} className="relative">
              <button
                onClick={() => setOpenMenu(openMenu === menu ? null : menu)}
                className={`px-2 py-0.5 rounded whitespace-nowrap transition-colors ${
                  openMenu === menu
                    ? 'bg-amber-500 text-zinc-950 font-medium'
                    : 'text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-zinc-800'
                }`}
              >
                {menu}
              </button>
              {openMenu === menu && renderMenuItems(menu)}
            </div>
          ))}
        </div>

        <div className="flex items-center gap-3 text-[11px] text-zinc-500">
          <button
            onClick={() => setWorkflowModalType('portrait')}
            className="hover:text-amber-500 whitespace-nowrap"
          >
            Portrait Workflow
          </button>
          <button
            onClick={() => setWorkflowModalType('landscape')}
            className="hover:text-amber-500 whitespace-nowrap"
          >
            Landscape Workflow
          </button>
          <button
            onClick={() => setShowTemplatesDrawer((v) => !v)}
            className="hover:text-amber-500 whitespace-nowrap"
          >
            Design Templates
          </button>
        </div>
      </nav>

      {/* 3. TOP OPTIONS BAR */}
      <div className="h-10 px-3 flex items-center justify-between gap-4 border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shrink-0">
        {/* Context-Sensitive Tool Options */}
        <div className="flex items-center gap-3 text-xs min-w-0">
          <span className="font-semibold text-amber-500 capitalize whitespace-nowrap">
            {activeTool.replace('-', ' ')}
          </span>
          {(activeTool === 'brush' ||
            activeTool === 'pencil' ||
            activeTool === 'eraser' ||
            activeTool === 'healing' ||
            activeTool === 'retouch' ||
            activeTool === 'clone-stamp' ||
            activeTool === 'gradient') && (
            <div className="flex items-center gap-3">
              <label className="flex items-center gap-1.5 text-[11px] text-zinc-500">
                Size
                <input
                  type="range"
                  min={2}
                  max={100}
                  value={brushSize}
                  onChange={(e) => setBrushSize(Number(e.target.value))}
                  className="w-20 studio-slider"
                />
                <span className="font-mono-nums w-6">{brushSize}</span>
              </label>
              <label className="flex items-center gap-1.5 text-[11px] text-zinc-500">
                Opacity
                <input
                  type="range"
                  min={10}
                  max={100}
                  value={brushOpacity}
                  onChange={(e) => setBrushOpacity(Number(e.target.value))}
                  className="w-16 studio-slider"
                />
                <span className="font-mono-nums w-7">{brushOpacity}%</span>
              </label>
              {activeTool !== 'eraser' && activeTool !== 'clone-stamp' && (
                <input
                  type="color"
                  value={brushColor}
                  onChange={(e) => setBrushColor(e.target.value)}
                  title="Stroke Color"
                  className="w-5 h-5 rounded cursor-pointer bg-transparent"
                />
              )}
              {activeTool === 'clone-stamp' && (
                <span className="text-[11px] text-zinc-500 whitespace-nowrap">
                  Alt+Click photo to sample
                </span>
              )}
            </div>
          )}

          {(activeTool === 'magic-wand' || activeTool === 'paint-bucket') && (
            <div className="flex items-center gap-3">
              <label className="flex items-center gap-1.5 text-[11px] text-zinc-500">
                Tolerance
                <input
                  type="range"
                  min={5}
                  max={100}
                  value={toolTolerance}
                  onChange={(e) => setToolTolerance(Number(e.target.value))}
                  className="w-20 studio-slider"
                />
                <span className="font-mono-nums w-6">{toolTolerance}</span>
              </label>
              {activeTool === 'paint-bucket' && (
                <label className="flex items-center gap-1.5 text-[11px] text-zinc-500">
                  Fill
                  <input
                    type="color"
                    value={brushColor}
                    onChange={(e) => setBrushColor(e.target.value)}
                    title="Fill Color"
                    className="w-5 h-5 rounded cursor-pointer bg-transparent"
                  />
                </label>
              )}
            </div>
          )}

          {(activeTool === 'crop' || activeTool === 'perspective-crop') && (
            <div className="flex items-center gap-1.5">
              <span className="text-[11px] text-zinc-500 whitespace-nowrap">Ratio</span>
              {(['free', '1:1', '4:5', '16:9', '3:4'] as const).map((ratio) => (
                <button
                  key={ratio}
                  onClick={() => setCropAspectRatio(ratio)}
                  className={`px-1.5 py-0.5 rounded text-[11px] font-mono-nums transition-colors ${
                    cropAspectRatio === ratio
                      ? 'bg-amber-500 text-zinc-950 font-semibold'
                      : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100'
                  }`}
                >
                  {ratio === 'free' ? 'Free' : ratio}
                </button>
              ))}
              <button
                onClick={() => runAutoCropAnalysis()}
                disabled={isAnalyzingCrop || !activeDoc}
                title="Analyze composition and suggest optimal aspect ratios"
                className="ml-1 px-2 py-0.5 rounded text-[11px] bg-amber-500/15 hover:bg-amber-500/25 text-amber-500 font-semibold flex items-center gap-1 whitespace-nowrap disabled:opacity-40"
              >
                <Sparkles className="w-3 h-3" />
                {isAnalyzingCrop ? 'Analyzing...' : 'Auto-Crop'}
              </button>
              {activeDoc?.crop && (
                <button
                  onClick={() => {
                    applyCropRect(null);
                    showToast('Crop cleared');
                  }}
                  className="px-1.5 py-0.5 rounded text-[11px] bg-zinc-100 dark:bg-zinc-800 text-zinc-500 hover:text-rose-500"
                >
                  Reset
                </button>
              )}
            </div>
          )}

          {activeTool === 'shape' && (
            <div className="flex items-center gap-2">
              {(['rounded', 'rectangle', 'circle', 'line'] as const).map((kind) => (
                <button
                  key={kind}
                  onClick={() => setShapeKindChoice(kind)}
                  className={`px-2 py-0.5 rounded text-[11px] capitalize transition-colors ${
                    shapeKindChoice === kind
                      ? 'bg-amber-500 text-zinc-950 font-semibold'
                      : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100'
                  }`}
                >
                  {kind}
                </button>
              ))}
              <input
                type="color"
                value={brushColor}
                onChange={(e) => setBrushColor(e.target.value)}
                title="Shape Fill Color"
                className="w-5 h-5 rounded cursor-pointer bg-transparent"
              />
            </div>
          )}

          {activeTool === 'text' && (
            <div className="flex items-center gap-2">
              {selectedLayer?.type === 'text' ? (
                <>
                  <input
                    type="text"
                    value={selectedLayer.textContent ?? ''}
                    onChange={(e) => updateLayerProps(selectedLayer.id, { textContent: e.target.value }, false)}
                    placeholder="Edit text..."
                    className="w-36 px-2 py-0.5 rounded text-[11px] bg-zinc-100 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700"
                  />
                  <input
                    type="number"
                    min={12}
                    max={240}
                    value={selectedLayer.fontSize ?? 48}
                    onChange={(e) => updateLayerProps(selectedLayer.id, { fontSize: Number(e.target.value) || 48 }, false)}
                    className="w-14 px-1.5 py-0.5 rounded text-[11px] font-mono-nums bg-zinc-100 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700"
                  />
                  <input
                    type="color"
                    value={selectedLayer.textColor ?? '#ffffff'}
                    onChange={(e) => updateLayerProps(selectedLayer.id, { textColor: e.target.value }, false)}
                    title="Text Color"
                    className="w-5 h-5 rounded cursor-pointer bg-transparent"
                  />
                </>
              ) : (
                <span className="text-[11px] text-zinc-500 whitespace-nowrap">
                  Click anywhere on canvas to place text
                </span>
              )}
            </div>
          )}

          {(activeTool === 'zoom' || activeTool === 'hand') && (
            <div className="flex items-center gap-1.5">
              <button
                onClick={() => setZoom(Math.max(0.25, Number((zoom - 0.25).toFixed(2))))}
                className="px-2 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 text-[11px] font-mono-nums hover:bg-zinc-200 dark:hover:bg-zinc-700"
              >
                -
              </button>
              <button
                onClick={() => {
                  setZoom(1);
                  setPan({ x: 0, y: 0 });
                }}
                className="px-2 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 text-[11px] font-mono-nums hover:bg-zinc-200 dark:hover:bg-zinc-700"
              >
                100%
              </button>
              <button
                onClick={() => setZoom(Math.min(4, Number((zoom + 0.25).toFixed(2))))}
                className="px-2 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 text-[11px] font-mono-nums hover:bg-zinc-200 dark:hover:bg-zinc-700"
              >
                +
              </button>
            </div>
          )}

          {(activeTool === 'move' || activeTool === 'marquee' || activeTool === 'lasso' || activeTool === 'pen') && (
            <span className="text-[11px] text-zinc-500 truncate max-w-[200px]">
              {activeTool === 'move' && 'Drag text or shape layers'}
              {activeTool === 'marquee' && 'Drag to select area'}
              {activeTool === 'lasso' && 'Draw freehand selection'}
              {activeTool === 'pen' && 'Drag vector path stroke'}
            </span>
          )}

          {/* Preset Intensity Bar always accessible */}
          {activeDoc && (
            <div className="flex items-center gap-2 border-l border-zinc-200 dark:border-zinc-800 pl-3">
              <span className="text-[11px] text-zinc-500 whitespace-nowrap">Preset Intensity</span>
              <input
                type="range"
                min={0}
                max={100}
                value={activeDoc.presetIntensity}
                onChange={(e) => setPresetIntensity(Number(e.target.value))}
                disabled={!activePreset}
                className="w-24 studio-slider disabled:opacity-35"
              />
              <span className="font-mono-nums text-[11px] text-amber-500 w-8">
                {activeDoc.presetIntensity}%
              </span>
            </div>
          )}
        </div>

        {/* Comparison, Undo/Redo, Save & Export */}
        <div className="flex items-center gap-1.5 shrink-0">
          <div className="flex items-center p-0.5 rounded-md bg-zinc-100 dark:bg-zinc-800 text-[11px]">
            {([
              ['none', 'Edited'],
              ['split', 'Split'],
              ['side-by-side', 'Side by Side'],
              ['fullscreen', 'Full'],
            ] as const).map(([mode, label]) => (
              <button
                key={mode}
                onClick={() => setComparisonMode(mode)}
                className={`px-2 py-1 rounded transition-colors whitespace-nowrap ${
                  comparisonMode === mode
                    ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 font-medium shadow-sm'
                    : 'text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <button
            onClick={undo}
            disabled={!canUndo}
            title="Undo (Ctrl+Z)"
            className="p-1.5 rounded hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-30"
          >
            <Undo2 className="w-4 h-4" />
          </button>
          <button
            onClick={redo}
            disabled={!canRedo}
            title="Redo (Ctrl+Y)"
            className="p-1.5 rounded hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-30"
          >
            <Redo2 className="w-4 h-4" />
          </button>

          <button
            onClick={() => fileInputRef.current?.click()}
            className="px-2.5 py-1 rounded-md bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-xs font-medium flex items-center gap-1 whitespace-nowrap"
          >
            <FolderOpen className="w-3.5 h-3.5" /> Import
          </button>

          <button
            onClick={saveCurrentProject}
            className="px-2.5 py-1 rounded-md bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-xs font-medium flex items-center gap-1 whitespace-nowrap"
          >
            <Save className="w-3.5 h-3.5" /> Save
          </button>

          <button
            onClick={() => setExportModalOpen(true)}
            className="px-3 py-1 rounded-md bg-amber-500 hover:bg-amber-400 text-zinc-950 text-xs font-semibold flex items-center gap-1 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" /> Export
          </button>
        </div>
      </div>

      {/* 4. MAIN WORKSPACE AREA */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        {/* LEFT TOOLBAR */}
        {showLeftToolbar && (
          <aside className="w-11 border-r border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#141418] py-2 flex flex-col items-center gap-0.5 overflow-y-auto shrink-0">
            {TOOLS.map((tool) => {
              const active = activeTool === tool.id;
              return (
                <button
                  key={tool.id}
                  onClick={() => setActiveTool(tool.id)}
                  title={`${tool.label} (${tool.shortcut})`}
                  className={`w-8 h-8 rounded-md flex items-center justify-center transition-colors shrink-0 ${
                    active
                      ? 'bg-amber-500 text-zinc-950'
                      : 'text-zinc-500 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 hover:text-zinc-900 dark:hover:text-zinc-100'
                  }`}
                >
                  {tool.icon}
                </button>
              );
            })}
          </aside>
        )}

        {/* CENTER DOCUMENT TABS + CANVAS + OPTIONAL TEMPLATE DRAWER */}
        <main className="flex-1 flex flex-col min-w-0 min-h-0 relative">
          {/* Document Tabs */}
          <div className="h-8 px-2 flex items-center gap-1 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#111114] overflow-x-auto shrink-0">
            {documents.map((doc) => {
              const isActive = doc.id === activeDoc?.id;
              return (
                <div
                  key={doc.id}
                  onClick={() => setActiveDocId(doc.id)}
                  className={`h-6 px-2.5 rounded-md flex items-center gap-2 text-xs cursor-pointer shrink-0 ${
                    isActive
                      ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 font-medium border border-zinc-200 dark:border-zinc-700'
                      : 'text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200'
                  }`}
                >
                  <span className="truncate max-w-[140px]">{doc.name}</span>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      closeDocument(doc.id);
                    }}
                    className="hover:text-rose-400"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              );
            })}

            <button
              onClick={() => fileInputRef.current?.click()}
              title="Open New Photo"
              className="h-6 px-2 rounded hover:bg-zinc-200 dark:hover:bg-zinc-800 text-zinc-500 flex items-center gap-1 text-[11px] whitespace-nowrap"
            >
              <Plus className="w-3 h-3" /> Open
            </button>

            <div className="ml-auto flex items-center gap-1.5 pr-1">
              {SAMPLE_PHOTOS.map((s) => (
                <button
                  key={s.id}
                  onClick={() => openSamplePhoto(s.url, s.name)}
                  className="px-2 py-0.5 rounded text-[11px] text-zinc-500 hover:text-amber-500 hover:bg-zinc-200/50 dark:hover:bg-zinc-800 whitespace-nowrap"
                >
                  {s.category}
                </button>
              ))}
            </div>
          </div>

          <CanvasStage />

          {/* Optional Templates Overlay Drawer */}
          {showTemplatesDrawer && (
            <div className="absolute inset-0 z-40 bg-white/95 dark:bg-zinc-950/95 backdrop-blur-md p-6 overflow-y-auto">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h2 className="text-lg font-display font-semibold">Graphic Design & Template Studio</h2>
                  <p className="text-xs text-zinc-500">
                    Select any template to combine your active photograph with editable typography, shapes, and presets.
                  </p>
                </div>
                <button
                  onClick={() => setShowTemplatesDrawer(false)}
                  className="px-3 py-1.5 rounded-lg bg-zinc-200 dark:bg-zinc-800 text-xs font-medium"
                >
                  Close Templates
                </button>
              </div>
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                {DESIGN_TEMPLATES.map((tpl) => (
                  <button
                    key={tpl.id}
                    onClick={async () => {
                      await applyTemplateToDocument(tpl);
                      setShowTemplatesDrawer(false);
                      setRightPanelTab('properties');
                    }}
                    className="group text-left rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 p-4 hover:border-amber-500 transition-colors space-y-2"
                  >
                    <div
                      className="aspect-[4/3] rounded-lg p-3 flex flex-col justify-between text-white"
                      style={{ backgroundColor: tpl.backgroundColor }}
                    >
                      <span
                        className="self-start px-2 py-0.5 rounded text-[10px] font-bold text-zinc-950"
                        style={{ backgroundColor: tpl.accentColor }}
                      >
                        {tpl.badgeText}
                      </span>
                      <div>
                        <div className="font-display font-bold text-sm leading-tight">{tpl.headline}</div>
                        <div className="text-[11px] opacity-75">{tpl.subheadline}</div>
                      </div>
                    </div>
                    <div>
                      <div className="font-semibold text-xs">{tpl.name}</div>
                      <div className="text-[11px] text-zinc-500">
                        {tpl.category} · {tpl.aspectLabel}
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}
        </main>

        {/* RIGHT DOCKABLE PANEL (Default: Presets) */}
        <aside className="w-80 border-l border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#141418] flex flex-col shrink-0">
          {/* Panel Switch Tabs */}
          <div className="flex items-center border-b border-zinc-200 dark:border-zinc-800 px-1.5 pt-1.5 gap-0.5 overflow-x-auto shrink-0">
            {([
              ['presets', 'Presets'],
              ['ai-assistant', 'AI Studio'],
              ['adjustments', 'Adjust'],
              ['layers', 'Layers'],
              ['properties', 'Props'],
              ['history', 'History'],
              ['color', 'Color'],
              ['navigator', 'Nav'],
            ] as Array<[RightPanelTab, string]>).map(([tabId, label]) => (
              <button
                key={tabId}
                onClick={() => setRightPanelTab(tabId)}
                className={`px-2 py-1.5 text-[11px] font-medium rounded-t-md border-b-2 transition-colors whitespace-nowrap ${
                  rightPanelTab === tabId
                    ? 'border-amber-500 text-amber-500 bg-zinc-50 dark:bg-zinc-900'
                    : 'border-transparent text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {/* Real-time RGB Histogram */}
          <RgbHistogram />

          <div className="flex-1 min-h-0 overflow-hidden">
            {rightPanelTab === 'presets' && <PresetsPanel />}
            {rightPanelTab === 'ai-assistant' && <AiAssistantPanel />}
            {rightPanelTab === 'adjustments' && <AdjustmentsPanel />}
            {rightPanelTab === 'layers' && <LayersPanel />}
            {rightPanelTab === 'properties' && <PropertiesPanel />}
            {rightPanelTab === 'history' && <HistoryPanel />}
            {rightPanelTab === 'color' && <ColorPanel />}
            {rightPanelTab === 'navigator' && <NavigatorPanel />}
          </div>

          {activeDoc && (
            <div className="px-3 py-2 border-t border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/60 flex items-center justify-between gap-2 shrink-0">
              <span className="text-[11px] text-zinc-500 truncate">
                {activeDoc.activePresetId ||
                activeDoc.crop ||
                Object.keys(activeDoc.manualAdjustments).length > 0
                  ? 'Non-destructive edits active'
                  : 'Original image state'}
              </span>
              <button
                type="button"
                onClick={resetAllEdits}
                disabled={
                  !activeDoc.activePresetId &&
                  !activeDoc.crop &&
                  Object.keys(activeDoc.manualAdjustments).length === 0
                }
                title="Revert all adjustments, preset, and crop to the original photo without clearing history"
                className="px-2.5 py-1 rounded-lg bg-zinc-200 dark:bg-zinc-800 hover:bg-amber-500 hover:text-zinc-950 text-[11px] font-semibold flex items-center gap-1.5 transition-colors disabled:opacity-40"
              >
                <RotateCcw className="w-3 h-3" />
                Reset All
              </button>
            </div>
          )}
        </aside>
      </div>

      {/* 5. BOTTOM PRESET FILMSTRIP & DOCUMENT INFO BAR */}
      <footer className="border-t border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111114] shrink-0">
        {showBottomFilmstrip && activeDoc && (
          <div className="px-3 py-1.5 flex items-center gap-2 overflow-x-auto border-b border-zinc-200 dark:border-zinc-800/80">
            <button
              onClick={() => applyPreset(null, 100)}
              className={`px-2.5 py-1.5 rounded-lg text-[11px] font-medium shrink-0 border ${
                !activePreset
                  ? 'border-amber-500 bg-amber-500/10 text-amber-500'
                  : 'border-zinc-200 dark:border-zinc-800 text-zinc-500'
              }`}
            >
              Original
            </button>
            {allPresets.slice(0, 20).map((p) => {
              const isSel = activeDoc.activePresetId === p.id;
              return (
                <button
                  key={p.id}
                  onClick={() => applyPreset(p.id, 100)}
                  className={`flex items-center gap-1.5 pr-2.5 pl-1 py-1 rounded-lg border shrink-0 transition-colors ${
                    isSel
                      ? 'border-amber-500 bg-amber-500/10 text-zinc-900 dark:text-zinc-100'
                      : 'border-zinc-200 dark:border-zinc-800 text-zinc-500 hover:border-zinc-400'
                  }`}
                >
                  {presetThumbnails[p.id] && (
                    <img
                      src={presetThumbnails[p.id]}
                      alt={p.name}
                      className="w-7 h-5 rounded object-cover"
                    />
                  )}
                  <span className="text-[11px] whitespace-nowrap">{p.name}</span>
                </button>
              );
            })}
          </div>
        )}

        <div className="h-7 px-3 flex items-center justify-between text-[11px] text-zinc-500">
          <div className="flex items-center gap-2">
            <span>
              {activePreset ? `${activePreset.name} (${activePreset.category})` : 'Original Image'}
            </span>
            <span>·</span>
            <span className="truncate max-w-[260px]">
              {activePreset ? activePreset.description : 'Select a preset to transform your photograph in one tap'}
            </span>
          </div>
          <div className="flex items-center gap-3 font-mono-nums">
            <span>{activeDoc ? `${activeDoc.width} × ${activeDoc.height} px` : '—'}</span>
            <span>·</span>
            <span>{Math.round(zoom * 100)}%</span>
            <span>·</span>
            <span className="flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded-sm border border-zinc-500" style={{ backgroundColor: sampledColor }} />
              {sampledColor.toUpperCase()}
            </span>
          </div>
        </div>
      </footer>

      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept="image/*,.pmaster"
        onChange={(e) => {
          if (e.target.files?.length) importImageFiles(e.target.files);
          e.target.value = '';
        }}
        className="hidden"
      />
    </div>
  );
};
