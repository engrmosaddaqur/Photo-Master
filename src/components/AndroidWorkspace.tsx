import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  ArrowLeft,
  Bandage,
  Box,
  Brush,
  Camera,
  Check,
  CheckSquare,
  Code2,
  Compass,
  Crop,
  Download,
  Droplets,
  Eraser,
  FilePlus2,
  Film,
  FolderKanban,
  FolderOpen,
  GitBranch,
  Hand,
  History as HistoryIcon,
  Home,
  Image as ImageIcon,
  Images,
  Lasso,
  Layers,
  LayoutTemplate,
  Magnet,
  Maximize2,
  Monitor,
  Moon,
  MousePointer,
  PaintBucket,
  Palette,
  PenTool,
  Pencil,
  Pipette,
  Plus,
  Printer,
  Redo2,
  Ruler,
  Save,
  Scissors,
  Settings,
  Shapes,
  Share2,
  Sliders,
  SlidersHorizontal,
  Sparkles,
  SplitSquareHorizontal,
  SquareDashed,
  Stamp,
  Star,
  StickyNote,
  Sun,
  Trash2,
  Type,
  Undo2,
  Wand2,
  Waves,
  ZoomIn,
} from 'lucide-react';
import { useEditor } from '../state/EditorContext';
import { BRAND_EMBLEM_URL, SAMPLE_PHOTOS } from '../services/samplePhotos';
import { PRESET_CATEGORIES } from '../presets/library';
import { PWAInstallButton } from './PWAPrompts';
import { DESIGN_TEMPLATES } from '../templates/catalog';
import { translate } from '../i18n/translations';
import { CanvasStage } from './CanvasStage';
import { UniversalRibbon } from './UniversalRibbon';
import { ContextualTaskBar } from './ContextualTaskBar';
import {
  AdjustmentStudioModal,
  AdjustmentStudioTab,
  FilterStudioModal,
  FilterStudioTab,
  GenerativeFillModal,
} from './PhotoshopWorkflowModals';
import { FilterGalleryModal } from './FilterGalleryModal';
import { SelectStudioModal, SelectStudioTab } from './SelectStudioModal';
import { LayerEngineModal, LayerEngineTab } from './LayerEngineModal';
import { DevPipelineModal, DevPipelineTab } from './DevPipelineModal';
import { GuidedTourModal } from './GuidedTourModal';
import { openUniversalOpenDialog, openUniversalSaveDialog } from './UniversalFileDialog';
import { exportDocumentBlob, triggerBlobDownload } from '../export/exporter';
import { AiAssistantPanel } from '../panels/AiAssistantPanel';
import { AdjustmentsPanel } from '../panels/AdjustmentsPanel';
import { LayersPanel } from '../panels/LayersPanel';
import { HistoryPanel } from '../panels/HistoryPanel';
import { TimelinePanel } from '../panels/TimelinePanel';
import { PresetsPanel } from '../panels/PresetsPanel';
import { ColorPanel, NavigatorPanel, PropertiesPanel } from '../panels/PropertiesHistoryColorPanels';
import { ActionsPanel, ChannelsPanel, PathsPanel } from '../panels/StudioToolsPanels';
import { AndroidTabId, PresetCategory, ToolId } from '../types/editor';

export const AndroidWorkspace: React.FC = () => {
  const {
    resolvedTheme,
    toggleTheme,
    setPlatformMode,
    androidTab,
    setAndroidTab,
    androidEditorOpen,
    setAndroidEditorOpen,
    activeDoc,
    savedProjects,
    openSamplePhoto,
    openProjectRecord,
    deleteSavedProject,
    toggleProjectFavorite,
    importImageFiles,
    allPresets,
    favoritePresetIds,
    presetThumbnails,
    activePreset,
    applyPreset,
    setPresetIntensity,
    toggleFavoritePreset,
    recommendations,
    recommendPresetsForPhoto,
    isRecommending,
    runAutoEnhance,
    runAutoCropAnalysis,
    applyAutoCropSuggestion,
    comparisonMode,
    setComparisonMode,
    undo,
    redo,
    canUndo,
    canRedo,
    saveCurrentProject,
    setExportModalOpen,
    openPrintModal,
    openBatchModal,
    applyTemplateToDocument,
    setWorkflowModalType,
    setAboutModalOpen,
    setSettingsModalOpen,
    setCameraModalOpen,
    setVideoExtractModalOpen,
    activeTool,
    setActiveTool,
    brushSize,
    setBrushSize,
    brushOpacity,
    setBrushOpacity,
    setLiquifyModalOpen,
    setResolutionModalOpen,
    setSelectAndMaskModalOpen,
    setMultiMergeModalOpen,
    setNewDocModalOpen,
    setImageSizeModalOpen,
    setCanvasSizeModalOpen,
    setMockup3dModalOpen,
    snapModes,
    setSnapToGuides,
    language,
    showToast,
  } = useEditor();

  type AndroidDrawerTool =
    | 'none'
    | 'presets'
    | 'adjust'
    | 'layers'
    | 'properties'
    | 'color'
    | 'channels'
    | 'paths'
    | 'actions'
    | 'animate'
    | 'history'
    | 'navigator'
    | 'ai';

  const [mobileCat, setMobileCat] = useState<'Favorites' | PresetCategory>('All');
  const [drawerTool, setDrawerTool] = useState<AndroidDrawerTool>('none');
  const [gallerySelectMode, setGallerySelectMode] = useState(false);
  const [gallerySelectedIds, setGallerySelectedIds] = useState<string[]>([]);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Full Desktop Studio Modals state (100% parity with Windows version)
  const [adjStudioOpen, setAdjStudioOpen] = useState(false);
  const [adjStudioTab, setAdjStudioTab] = useState<AdjustmentStudioTab>('levels');
  const [filterStudioOpen, setFilterStudioOpen] = useState(false);
  const [filterStudioTab, setFilterStudioTab] = useState<FilterStudioTab>('gaussian-blur');
  const [filterGalleryOpen, setFilterGalleryOpen] = useState(false);
  const [selectStudioOpen, setSelectStudioOpen] = useState(false);
  const [selectStudioTab, setSelectStudioTab] = useState<SelectStudioTab>('color-range');
  const [layerEngineOpen, setLayerEngineOpen] = useState(false);
  const [layerEngineTab, setLayerEngineTab] = useState<LayerEngineTab>('styles');
  const [genFillOpen, setGenFillOpen] = useState(false);
  const [genFillMode, setGenFillMode] = useState<'fill' | 'expand'>('fill');
  const [devPipelineOpen, setDevPipelineOpen] = useState(false);
  const [devPipelineTab, setDevPipelineTab] = useState<DevPipelineTab>('code');
  const [guidedTourOpen, setGuidedTourOpen] = useState(false);

  const saveAsLayeredPsd = useCallback(async () => {
    if (!activeDoc) return;
    try {
      const res = await exportDocumentBlob(activeDoc, activePreset, {
        format: 'psd',
        quality: 100,
        targetWidth: activeDoc.width,
        targetHeight: activeDoc.height,
        filenameTemplate: '{name}-master',
        presetName: activePreset?.name,
        transparentBackground: true,
      });
      triggerBlobDownload(res.blob, res.filename);
      showToast(`Saved layered master "${res.filename}"`);
    } catch {
      showToast('Unable to export .PSD file');
    }
  }, [activeDoc, activePreset, showToast]);

  useEffect(() => {
    const onOpenAdj = (e: Event) => {
      const tab = (e as CustomEvent<AdjustmentStudioTab>).detail ?? 'levels';
      setAdjStudioTab(tab);
      setAdjStudioOpen(true);
    };
    const onOpenFilter = (e: Event) => {
      const tab = (e as CustomEvent<FilterStudioTab>).detail ?? 'gaussian-blur';
      setFilterStudioTab(tab);
      setFilterStudioOpen(true);
    };
    const onOpenGenFill = (e: Event) => {
      const mode = (e as CustomEvent<'fill' | 'expand'>).detail ?? 'fill';
      setGenFillMode(mode);
      setGenFillOpen(true);
    };
    const onToggleLayers = () => setDrawerTool((prev) => (prev === 'layers' ? 'none' : 'layers'));
    const onToggleActions = () => setDrawerTool((prev) => (prev === 'actions' ? 'none' : 'actions'));
    const onOpenDevPipeline = (e: Event) => {
      const tab = (e as CustomEvent<DevPipelineTab>).detail ?? 'code';
      setDevPipelineTab(tab);
      setDevPipelineOpen(true);
    };
    const onOpenFilterGallery = () => setFilterGalleryOpen(true);
    const onSavePsd = () => {
      void saveAsLayeredPsd();
    };
    window.addEventListener('photomaster-open-adjustment', onOpenAdj);
    window.addEventListener('photomaster-open-filter', onOpenFilter);
    window.addEventListener('photomaster-open-genfill', onOpenGenFill);
    window.addEventListener('photomaster-toggle-layers', onToggleLayers);
    window.addEventListener('photomaster-toggle-actions', onToggleActions);
    window.addEventListener('photomaster-open-dev-pipeline', onOpenDevPipeline);
    window.addEventListener('photomaster-open-filter-gallery', onOpenFilterGallery);
    window.addEventListener('photomaster-save-psd', onSavePsd);
    return () => {
      window.removeEventListener('photomaster-open-adjustment', onOpenAdj);
      window.removeEventListener('photomaster-open-filter', onOpenFilter);
      window.removeEventListener('photomaster-open-genfill', onOpenGenFill);
      window.removeEventListener('photomaster-toggle-layers', onToggleLayers);
      window.removeEventListener('photomaster-toggle-actions', onToggleActions);
      window.removeEventListener('photomaster-open-dev-pipeline', onOpenDevPipeline);
      window.removeEventListener('photomaster-open-filter-gallery', onOpenFilterGallery);
      window.removeEventListener('photomaster-save-psd', onSavePsd);
    };
  }, [saveAsLayeredPsd]);

  const carouselPresets = useMemo(() => {
    if (mobileCat === 'Favorites') {
      return favoritePresetIds
        .map((id) => allPresets.find((p) => p.id === id))
        .filter((p): p is (typeof allPresets)[number] => Boolean(p));
    }
    if (mobileCat === 'All') return allPresets.slice(0, 36);
    return allPresets.filter((p) => p.category === mobileCat);
  }, [allPresets, favoritePresetIds, mobileCat]);

  const openEditorForSample = async (url: string, name: string) => {
    await openSamplePhoto(url, name);
    setAndroidEditorOpen(true);
  };

  const sharedStudioModals = (
    <>
      <GuidedTourModal open={guidedTourOpen} onClose={() => setGuidedTourOpen(false)} />
      <AdjustmentStudioModal
        open={adjStudioOpen}
        initialTab={adjStudioTab}
        onClose={() => setAdjStudioOpen(false)}
      />
      <FilterStudioModal
        open={filterStudioOpen}
        initialTab={filterStudioTab}
        onClose={() => setFilterStudioOpen(false)}
      />
      <GenerativeFillModal
        open={genFillOpen}
        initialMode={genFillMode}
        onClose={() => setGenFillOpen(false)}
      />
      <DevPipelineModal
        open={devPipelineOpen}
        initialTab={devPipelineTab}
        onClose={() => setDevPipelineOpen(false)}
      />
      <FilterGalleryModal
        open={filterGalleryOpen}
        onClose={() => setFilterGalleryOpen(false)}
      />
      <SelectStudioModal
        open={selectStudioOpen}
        initialTab={selectStudioTab}
        onClose={() => setSelectStudioOpen(false)}
      />
      <LayerEngineModal
        open={layerEngineOpen}
        initialTab={layerEngineTab}
        onClose={() => setLayerEngineOpen(false)}
      />
    </>
  );

  // PHOTO EDITOR VIEW (Full Windows Desktop feature parity in touch layout)
  if (androidEditorOpen && activeDoc) {
    return (
      <div className="min-h-screen flex flex-col bg-zinc-100 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100">
        {/* Compact Mobile Top Bar (52px) */}
        <header className="h-13 px-3 flex items-center justify-between border-b border-zinc-200 dark:border-zinc-800 bg-white/90 dark:bg-zinc-900/90 backdrop-blur-md sticky top-0 z-30">
          <button
            onClick={() => setAndroidEditorOpen(false)}
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl hover:bg-zinc-100 dark:hover:bg-zinc-800"
            aria-label="Back"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>

          <div className="text-center min-w-0 px-2">
            <div className="text-sm font-display font-semibold truncate">{activeDoc.name}</div>
            <div className="text-[11px] text-zinc-500 truncate">
              {activePreset ? `${activePreset.name} · ${activeDoc.presetIntensity}%` : 'Original'}
            </div>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setPlatformMode('desktop')}
              title="Switch to Desktop Studio"
              aria-label="Switch to Desktop Studio"
              className="min-w-[36px] min-h-[40px] flex items-center justify-center rounded-xl text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
            >
              <Monitor className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setSnapToGuides(!snapModes.enabled)}
              aria-label="Toggle Mobile Snap Mode"
              aria-pressed={snapModes.enabled}
              className={`min-w-[36px] min-h-[40px] flex items-center justify-center rounded-xl transition-colors ${
                snapModes.enabled
                  ? 'bg-emerald-500/20 text-emerald-400'
                  : 'text-zinc-400'
              }`}
            >
              <Magnet className="w-4 h-4" />
            </button>
            <button
              onClick={undo}
              disabled={!canUndo}
              className="min-w-[36px] min-h-[40px] flex items-center justify-center rounded-xl disabled:opacity-30"
              aria-label="Undo"
            >
              <Undo2 className="w-4 h-4" />
            </button>
            <button
              onClick={redo}
              disabled={!canRedo}
              className="min-w-[36px] min-h-[40px] flex items-center justify-center rounded-xl disabled:opacity-30"
              aria-label="Redo"
            >
              <Redo2 className="w-4 h-4" />
            </button>
            <button
              onClick={() => openUniversalSaveDialog('pmd')}
              className="min-h-[40px] px-2.5 rounded-xl bg-emerald-600 text-white text-xs font-semibold flex items-center gap-1"
              title="Save .pmd to Device"
            >
              <Save className="w-3.5 h-3.5" /> .pmd
            </button>
            <button
              onClick={() => setExportModalOpen(true)}
              className="min-h-[40px] px-3 rounded-xl bg-amber-500 text-zinc-950 text-xs font-semibold flex items-center gap-1"
            >
              <Download className="w-3.5 h-3.5" /> Export
            </button>
          </div>
        </header>

        {/* Universal Grouped Tool Ribbon (exact same 8 tabs & tool groups as Windows Desktop) */}
        <UniversalRibbon
          onOpenFile={() => openUniversalOpenDialog('document')}
          onSavePsd={() => void saveAsLayeredPsd()}
          onOpenAdjustment={(t) => { setAdjStudioTab(t); setAdjStudioOpen(true); }}
          onOpenFilterStudio={(t) => { setFilterStudioTab(t); setFilterStudioOpen(true); }}
          onOpenFilterGallery={() => setFilterGalleryOpen(true)}
          onOpenSelectStudio={(t) => { setSelectStudioTab(t); setSelectStudioOpen(true); }}
          onOpenLayerEngine={(t) => { setLayerEngineTab(t); setLayerEngineOpen(true); }}
          onOpenDevPipeline={(t) => { setDevPipelineTab(t); setDevPipelineOpen(true); }}
          onOpenGenFill={(m) => { setGenFillMode(m); setGenFillOpen(true); }}
        />

        {/* Large Photo Preview + Contextual Task Bar */}
        <div className="flex-1 flex flex-col min-h-[42vh] relative">
          <CanvasStage compact />
          <div className="absolute bottom-2 inset-x-0 z-20 flex justify-center pointer-events-none px-2">
            <div className="pointer-events-auto max-w-full overflow-x-auto">
              <ContextualTaskBar
                onOpenGenerativeFill={(mode) => {
                  setGenFillMode(mode);
                  setGenFillOpen(true);
                }}
              />
            </div>
          </div>
        </div>

        {/* Bottom Thumb-Zone Controls */}
        <div className="bg-white dark:bg-zinc-900 border-t border-zinc-200 dark:border-zinc-800 p-3 space-y-3 pb-5">
          {/* Touch Studio Tools Strip */}
          <div
            aria-label="Mobile Studio Tools"
            className="flex items-center gap-1.5 overflow-x-auto pb-1 border-b border-zinc-200/80 dark:border-zinc-800/80"
          >
            {([
              ['move', 'Move', <MousePointer className="w-3.5 h-3.5" />],
              ['artboard', 'Artboard', <Shapes className="w-3.5 h-3.5" />],
              ['marquee', 'Marquee', <SquareDashed className="w-3.5 h-3.5" />],
              ['elliptical-marquee', 'Ellipse', <SquareDashed className="w-3.5 h-3.5" />],
              ['lasso', 'Lasso', <Lasso className="w-3.5 h-3.5" />],
              ['polygonal-lasso', 'Poly Lasso', <Lasso className="w-3.5 h-3.5" />],
              ['magnetic-lasso', 'Mag Lasso', <Lasso className="w-3.5 h-3.5" />],
              ['quick-selection', 'Quick Sel', <Wand2 className="w-3.5 h-3.5" />],
              ['object-select', 'Object Sel', <MousePointer className="w-3.5 h-3.5" />],
              ['magic-wand', 'Wand', <Wand2 className="w-3.5 h-3.5" />],
              ['crop', 'Crop', <Crop className="w-3.5 h-3.5" />],
              ['perspective-crop', 'Persp Crop', <Crop className="w-3.5 h-3.5" />],
              ['slice', 'Slice', <Scissors className="w-3.5 h-3.5" />],
              ['frame', 'Frame', <SquareDashed className="w-3.5 h-3.5" />],
              ['brush', 'Brush', <Brush className="w-3.5 h-3.5" />],
              ['adjustment-brush', 'Adj Brush', <Brush className="w-3.5 h-3.5" />],
              ['pencil', 'Pencil', <Pencil className="w-3.5 h-3.5" />],
              ['eraser', 'Eraser', <Eraser className="w-3.5 h-3.5" />],
              ['background-eraser', 'BG Erase', <Eraser className="w-3.5 h-3.5" />],
              ['magic-eraser', 'Mag Erase', <Eraser className="w-3.5 h-3.5" />],
              ['remove-tool', 'Remove', <Bandage className="w-3.5 h-3.5" />],
              ['healing', 'Spot Heal', <Bandage className="w-3.5 h-3.5" />],
              ['healing-brush', 'Heal Brush', <Bandage className="w-3.5 h-3.5" />],
              ['patch', 'Patch', <Bandage className="w-3.5 h-3.5" />],
              ['clone-stamp', 'Clone', <Stamp className="w-3.5 h-3.5" />],
              ['history-brush', 'Hist Brush', <HistoryIcon className="w-3.5 h-3.5" />],
              ['retouch', 'Blur', <Droplets className="w-3.5 h-3.5" />],
              ['sharpen', 'Sharpen', <Droplets className="w-3.5 h-3.5" />],
              ['smudge', 'Smudge', <Droplets className="w-3.5 h-3.5" />],
              ['dodge-burn', 'Dodge/Burn', <Sun className="w-3.5 h-3.5" />],
              ['gradient', 'Gradient', <PaintBucket className="w-3.5 h-3.5" />],
              ['paint-bucket', 'Bucket', <PaintBucket className="w-3.5 h-3.5" />],
              ['pen', 'Pen', <PenTool className="w-3.5 h-3.5" />],
              ['curvature-pen', 'Curve Pen', <PenTool className="w-3.5 h-3.5" />],
              ['text', 'Text', <Type className="w-3.5 h-3.5" />],
              ['shape', 'Shape', <Shapes className="w-3.5 h-3.5" />],
              ['eyedropper', 'Picker', <Pipette className="w-3.5 h-3.5" />],
              ['ruler', 'Ruler', <Ruler className="w-3.5 h-3.5" />],
              ['note', 'Note', <StickyNote className="w-3.5 h-3.5" />],
              ['count', 'Count', <CheckSquare className="w-3.5 h-3.5" />],
              ['hand', 'Hand', <Hand className="w-3.5 h-3.5" />],
              ['zoom', 'Zoom', <ZoomIn className="w-3.5 h-3.5" />],
            ] as Array<[ToolId, string, React.ReactNode]>).map(([id, label, icon]) => (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTool(id)}
                className={`min-h-[38px] px-2.5 rounded-xl text-[11px] font-medium flex items-center gap-1.5 shrink-0 transition-colors ${
                  activeTool === id
                    ? 'bg-sky-500 text-white font-semibold'
                    : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200'
                }`}
              >
                {icon}
                <span>{label}</span>
              </button>
            ))}
          </div>

          {/* Inline Touch Brush Controls */}
          {(activeTool === 'brush' ||
            activeTool === 'adjustment-brush' ||
            activeTool === 'eraser' ||
            activeTool === 'healing' ||
            activeTool === 'healing-brush' ||
            activeTool === 'clone-stamp') && (
            <div className="grid grid-cols-2 gap-3 px-1">
              <div className="flex items-center gap-2">
                <span className="text-[11px] text-zinc-500 shrink-0">Size</span>
                <input
                  type="range"
                  aria-label="Mobile Brush Size"
                  min={2}
                  max={100}
                  value={brushSize}
                  onChange={(e) => setBrushSize(Number(e.target.value))}
                  className="flex-1 studio-slider"
                />
                <span className="font-mono-nums text-[11px] w-6 text-right">{brushSize}</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-[11px] text-zinc-500 shrink-0">Opacity</span>
                <input
                  type="range"
                  aria-label="Mobile Brush Opacity"
                  min={10}
                  max={100}
                  value={brushOpacity}
                  onChange={(e) => setBrushOpacity(Number(e.target.value))}
                  className="flex-1 studio-slider"
                />
                <span className="font-mono-nums text-[11px] w-8 text-right">{brushOpacity}%</span>
              </div>
            </div>
          )}

          {/* Quick Action Strip: Auto Enhance, Recommend 5, Liquify, Select&Mask, Multi-Merge, Compare, Save, Share */}
          <div className="flex items-center gap-2 overflow-x-auto pb-0.5">
            <button
              onClick={() => recommendPresetsForPhoto(false)}
              disabled={isRecommending}
              className="min-h-[40px] px-3 rounded-xl bg-amber-500 text-zinc-950 text-xs font-semibold flex items-center gap-1.5 shrink-0"
            >
              <Sparkles className="w-3.5 h-3.5" />
              {isRecommending ? 'Analyzing...' : 'Recommend 5'}
            </button>
            <button
              onClick={() => runAutoEnhance('balanced')}
              className="min-h-[40px] px-3 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-xs font-medium flex items-center gap-1.5 shrink-0"
            >
              <Wand2 className="w-3.5 h-3.5 text-amber-500" /> Auto Enhance
            </button>
            <button
              onClick={() => setResolutionModalOpen(true)}
              className="min-h-[40px] px-3 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-xs font-medium flex items-center gap-1.5 shrink-0 whitespace-nowrap"
            >
              <Sparkles className="w-3.5 h-3.5 text-amber-500" /> Super-Res
            </button>
            <button
              onClick={() => setLiquifyModalOpen(true)}
              className="min-h-[40px] px-3 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-xs font-medium flex items-center gap-1.5 shrink-0"
            >
              <Waves className="w-3.5 h-3.5 text-sky-500" /> Liquify
            </button>
            <button
              onClick={() => setSelectAndMaskModalOpen(true)}
              className="min-h-[40px] px-3 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-xs font-medium flex items-center gap-1.5 shrink-0"
            >
              <SlidersHorizontal className="w-3.5 h-3.5 text-sky-500" /> Select &amp; Mask
            </button>
            <button
              onClick={() => setMultiMergeModalOpen(true)}
              className="min-h-[40px] px-3 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-xs font-medium flex items-center gap-1.5 shrink-0"
            >
              <Images className="w-3.5 h-3.5 text-amber-500" /> Multi-Merge
            </button>
            <button
              onClick={() => openBatchModal(activeDoc ? [`doc-${activeDoc.id}`] : [])}
              className="min-h-[40px] px-3 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-xs font-medium flex items-center gap-1.5 shrink-0 whitespace-nowrap"
            >
              <Images className="w-3.5 h-3.5 text-sky-500" /> Batch Studio
            </button>
            <button
              onClick={() => setVideoExtractModalOpen(true)}
              className="min-h-[40px] px-3 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-xs font-medium flex items-center gap-1.5 shrink-0 whitespace-nowrap"
            >
              <Film className="w-3.5 h-3.5 text-violet-500" /> Video Extract
            </button>
            <button
              onClick={async () => {
                const sugs = await runAutoCropAnalysis();
                if (sugs[0]) applyAutoCropSuggestion(sugs[0]);
              }}
              className="min-h-[40px] px-3 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-xs font-medium flex items-center gap-1.5 shrink-0"
            >
              <Crop className="w-3.5 h-3.5 text-amber-500" /> Auto-Crop
            </button>
            <button
              onClick={() => setComparisonMode(comparisonMode === 'split' ? 'none' : 'split')}
              className={`min-h-[40px] px-3 rounded-xl text-xs font-medium flex items-center gap-1.5 shrink-0 ${
                comparisonMode === 'split'
                  ? 'bg-amber-500/20 text-amber-500 border border-amber-500/40'
                  : 'bg-zinc-100 dark:bg-zinc-800'
              }`}
            >
              <SplitSquareHorizontal className="w-3.5 h-3.5" /> Compare
            </button>
            <button
              onClick={() => openUniversalOpenDialog('document')}
              className="min-h-[40px] px-3 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-xs font-medium flex items-center gap-1.5 shrink-0 whitespace-nowrap"
            >
              <FolderOpen className="w-3.5 h-3.5 text-sky-500" /> Open
            </button>
            <button
              onClick={() => setNewDocModalOpen(true)}
              className="min-h-[40px] px-3 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-xs font-medium flex items-center gap-1.5 shrink-0 whitespace-nowrap"
            >
              <FilePlus2 className="w-3.5 h-3.5 text-emerald-500" /> New File
            </button>
            <button
              onClick={() => { setAdjStudioTab('levels'); setAdjStudioOpen(true); }}
              className="min-h-[40px] px-3 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-xs font-medium flex items-center gap-1.5 shrink-0 whitespace-nowrap"
            >
              <Sliders className="w-3.5 h-3.5 text-amber-500" /> Adjust Studio
            </button>
            <button
              onClick={() => setFilterGalleryOpen(true)}
              className="min-h-[40px] px-3 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-xs font-medium flex items-center gap-1.5 shrink-0 whitespace-nowrap"
            >
              <Sparkles className="w-3.5 h-3.5 text-violet-500" /> Filter Gallery
            </button>
            <button
              onClick={() => { setSelectStudioTab('color-range'); setSelectStudioOpen(true); }}
              className="min-h-[40px] px-3 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-xs font-medium flex items-center gap-1.5 shrink-0 whitespace-nowrap"
            >
              <Scissors className="w-3.5 h-3.5 text-sky-500" /> Select Studio
            </button>
            <button
              onClick={() => { setLayerEngineTab('styles'); setLayerEngineOpen(true); }}
              className="min-h-[40px] px-3 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-xs font-medium flex items-center gap-1.5 shrink-0 whitespace-nowrap"
            >
              <Layers className="w-3.5 h-3.5 text-emerald-500" /> Layer FX
            </button>
            <button
              onClick={() => { setGenFillMode('fill'); setGenFillOpen(true); }}
              className="min-h-[40px] px-3 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-xs font-medium flex items-center gap-1.5 shrink-0 whitespace-nowrap"
            >
              <Wand2 className="w-3.5 h-3.5 text-fuchsia-500" /> Gen Fill
            </button>
            <button
              onClick={() => setImageSizeModalOpen(true)}
              className="min-h-[40px] px-3 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-xs font-medium flex items-center gap-1.5 shrink-0 whitespace-nowrap"
            >
              <Maximize2 className="w-3.5 h-3.5 text-zinc-400" /> Image Size
            </button>
            <button
              onClick={() => setCanvasSizeModalOpen(true)}
              className="min-h-[40px] px-3 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-xs font-medium flex items-center gap-1.5 shrink-0 whitespace-nowrap"
            >
              <Crop className="w-3.5 h-3.5 text-zinc-400" /> Canvas Size
            </button>
            <button
              onClick={() => setMockup3dModalOpen(true)}
              className="min-h-[40px] px-3 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-xs font-medium flex items-center gap-1.5 shrink-0 whitespace-nowrap"
            >
              <Box className="w-3.5 h-3.5 text-sky-500" /> 3D Mockup
            </button>
            <button
              onClick={() => { setDevPipelineTab('code'); setDevPipelineOpen(true); }}
              className="min-h-[40px] px-3 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-xs font-medium flex items-center gap-1.5 shrink-0 whitespace-nowrap"
            >
              <Code2 className="w-3.5 h-3.5 text-emerald-500" /> Dev Pipeline
            </button>
            <button
              onClick={() => void saveAsLayeredPsd()}
              className="min-h-[40px] px-3 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-xs font-medium flex items-center gap-1.5 shrink-0 whitespace-nowrap"
            >
              <Save className="w-3.5 h-3.5 text-sky-500" /> Save .PSD
            </button>
            <button
              onClick={() => openPrintModal(activeDoc ? [activeDoc.id] : [])}
              className="min-h-[40px] px-3 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-xs font-medium flex items-center gap-1.5 shrink-0 whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5 text-amber-500" /> Print Studio
            </button>
            <button
              onClick={saveCurrentProject}
              className="min-h-[40px] px-3 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-xs font-medium flex items-center gap-1.5 shrink-0"
            >
              <Save className="w-3.5 h-3.5" /> Save
            </button>
            <button
              onClick={async () => {
                if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
                  try {
                    await navigator.share({ title: activeDoc.name, text: `Edited in PHOTO MASTER: ${activeDoc.name}` });
                    return;
                  } catch {
                    showToast('Opening export sheet');
                  }
                }
                setExportModalOpen(true);
              }}
              className="min-h-[40px] px-3 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-xs font-medium flex items-center gap-1.5 shrink-0"
            >
              <Share2 className="w-3.5 h-3.5 text-sky-500" /> Share
            </button>
          </div>

          {/* Recommendations Row if active */}
          {recommendations.length > 0 && (
            <div className="flex items-center gap-2 overflow-x-auto py-1">
              {recommendations.map((rec) => {
                const p = allPresets.find((x) => x.id === rec.presetId);
                if (!p) return null;
                return (
                  <button
                    key={p.id}
                    onClick={() => applyPreset(p.id, rec.suggestedIntensity)}
                    className="px-2.5 py-1.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-left shrink-0"
                  >
                    <div className="text-[11px] font-semibold text-amber-500">{p.name}</div>
                    <div className="text-[10px] text-zinc-500">{rec.suggestedIntensity}% match</div>
                  </button>
                );
              })}
            </div>
          )}

          {/* Intensity Slider */}
          <div className="flex items-center gap-3 px-1">
            <span className="text-xs text-zinc-500 shrink-0">Intensity</span>
            <input
              type="range"
              min={0}
              max={100}
              value={activeDoc.presetIntensity}
              onChange={(e) => setPresetIntensity(Number(e.target.value))}
              disabled={!activePreset}
              className="flex-1 studio-slider disabled:opacity-40"
            />
            <span className="font-mono-nums text-xs font-semibold text-amber-500 w-9 text-right">
              {activeDoc.presetIntensity}%
            </span>
          </div>

          {/* Preset Categories */}
          <div className="flex items-center gap-1.5 overflow-x-auto">
            {(['Favorites', 'All', ...PRESET_CATEGORIES.slice(0, 10)] as Array<'Favorites' | PresetCategory>).map((cat) => (
              <button
                key={cat}
                onClick={() => setMobileCat(cat)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                  mobileCat === cat
                    ? 'bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-950'
                    : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400'
                }`}
              >
                {cat === 'Favorites' ? `Favorites (${favoritePresetIds.length})` : cat}
              </button>
            ))}
          </div>

          {/* Horizontal Preset Thumbnail Carousel */}
          <div className="flex items-center gap-2.5 overflow-x-auto py-1">
            <button
              onClick={() => applyPreset(null, 100)}
              className={`w-16 shrink-0 rounded-xl p-1.5 border text-center ${
                !activePreset
                  ? 'border-amber-500 bg-amber-500/10'
                  : 'border-zinc-200 dark:border-zinc-800'
              }`}
            >
              <img
                src={activeDoc.originalDataUrl}
                alt="Original"
                className="w-full h-12 rounded-lg object-cover mb-1"
              />
              <div className="text-[10px] font-medium truncate">Original</div>
            </button>

            {carouselPresets.map((preset) => {
              const isSel = activeDoc.activePresetId === preset.id;
              return (
                <button
                  key={preset.id}
                  onClick={() => applyPreset(preset.id, 100)}
                  className={`w-20 shrink-0 rounded-xl p-1.5 border text-left transition-colors ${
                    isSel
                      ? 'border-amber-500 bg-amber-500/10'
                      : 'border-zinc-200 dark:border-zinc-800'
                  }`}
                >
                  {presetThumbnails[preset.id] ? (
                    <img
                      src={presetThumbnails[preset.id]}
                      alt={preset.name}
                      className="w-full h-12 rounded-lg object-cover mb-1"
                    />
                  ) : (
                    <div className="w-full h-12 rounded-lg bg-zinc-200 dark:bg-zinc-800 mb-1" />
                  )}
                  <div className="text-[10px] font-medium truncate">{preset.name}</div>
                </button>
              );
            })}
          </div>

          {/* Adaptive Tool Drawer Triggers (All 12 Windows Desktop Panels) */}
          <div className="flex items-center gap-1.5 overflow-x-auto pt-1 border-t border-zinc-200 dark:border-zinc-800 pb-0.5">
            {([
              ['presets', 'Presets', <Sparkles className="w-3.5 h-3.5" />],
              ['adjust', 'Adjust', <Sliders className="w-3.5 h-3.5" />],
              ['layers', 'Layers', <Layers className="w-3.5 h-3.5" />],
              ['properties', 'Props', <SlidersHorizontal className="w-3.5 h-3.5" />],
              ['color', 'Color', <Palette className="w-3.5 h-3.5" />],
              ['channels', 'Channels', <ImageIcon className="w-3.5 h-3.5" />],
              ['paths', 'Paths', <GitBranch className="w-3.5 h-3.5" />],
              ['actions', 'Actions', <Activity className="w-3.5 h-3.5" />],
              ['animate', 'Animate', <Film className="w-3.5 h-3.5" />],
              ['history', 'History', <HistoryIcon className="w-3.5 h-3.5" />],
              ['navigator', 'Navigator', <Compass className="w-3.5 h-3.5" />],
              ['ai', 'AI', <Wand2 className="w-3.5 h-3.5" />],
            ] as Array<[AndroidDrawerTool, string, React.ReactNode]>).map(([id, label, icon]) => (
              <button
                key={id}
                onClick={() => setDrawerTool(drawerTool === id ? 'none' : id)}
                className={`min-h-[42px] px-3 rounded-xl text-[11px] font-medium flex items-center justify-center gap-1.5 shrink-0 transition-colors ${
                  drawerTool === id ? 'bg-amber-500 text-zinc-950 font-semibold' : 'bg-zinc-100 dark:bg-zinc-800'
                }`}
              >
                {icon} {label}
              </button>
            ))}
          </div>
        </div>

        {/* Adaptive Bottom Sheet Drawer */}
        {drawerTool !== 'none' && (
          <div className="ps-panel fixed inset-x-0 bottom-0 z-40 h-[58vh] rounded-t-3xl border-t border-[var(--ps-panel-border)] shadow-2xl flex flex-col studio-sheet-enter">
            <div className="ps-panel-tabbar flex items-center justify-between px-4 py-2.5 border-b rounded-t-3xl">
              <span className="text-xs font-semibold capitalize">{drawerTool} Panel</span>
              <button
                onClick={() => setDrawerTool('none')}
                className="px-3 py-1 rounded-lg bg-[#3a3a3a] hover:bg-[#5c5c5c] text-[#ededed] text-xs font-medium"
              >
                Done
              </button>
            </div>
            <div className="flex-1 overflow-auto">
              {drawerTool === 'presets' && <PresetsPanel />}
              {drawerTool === 'adjust' && <AdjustmentsPanel />}
              {drawerTool === 'layers' && <LayersPanel />}
              {drawerTool === 'properties' && <PropertiesPanel />}
              {drawerTool === 'color' && <ColorPanel />}
              {drawerTool === 'channels' && <ChannelsPanel />}
              {drawerTool === 'paths' && <PathsPanel />}
              {drawerTool === 'actions' && <ActionsPanel />}
              {drawerTool === 'animate' && <TimelinePanel />}
              {drawerTool === 'history' && <HistoryPanel />}
              {drawerTool === 'navigator' && <NavigatorPanel />}
              {drawerTool === 'ai' && <AiAssistantPanel />}
            </div>
          </div>
        )}

        {sharedStudioModals}
      </div>
    );
  }

  // ANDROID HOME SCREEN (6 Primary Sections)
  return (
    <div className="min-h-screen flex flex-col bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 pb-20">
      {/* Sticky Mobile Top App Bar (54px) */}
      <header className="h-14 px-4 flex items-center justify-between border-b border-zinc-200 dark:border-zinc-800 bg-white/90 dark:bg-zinc-900/90 backdrop-blur-md sticky top-0 z-30">
        <button
          onClick={() => setAboutModalOpen(true)}
          className="flex items-center gap-2.5 min-h-[44px]"
        >
          <img src={BRAND_EMBLEM_URL} alt="PHOTO MASTER" className="w-8 h-8 rounded-xl object-cover" />
          <span className="font-display font-bold text-base tracking-tight">PHOTO MASTER</span>
        </button>

        <div className="flex items-center gap-1.5">
          <PWAInstallButton compact />
          <button
            onClick={() => setPlatformMode('desktop')}
            title="Switch to Desktop Studio"
            className="min-w-[44px] min-h-[44px] px-2.5 rounded-xl hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center gap-1 text-xs font-medium"
          >
            <Monitor className="w-4 h-4" />
            <span className="hidden sm:inline">Desktop</span>
          </button>
          <button
            onClick={toggleTheme}
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl hover:bg-zinc-100 dark:hover:bg-zinc-800"
            aria-label="Toggle theme"
          >
            {resolvedTheme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
          <button
            onClick={() => setSettingsModalOpen(true)}
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl hover:bg-zinc-100 dark:hover:bg-zinc-800"
            aria-label="Settings & System Theme"
          >
            <Settings className="w-4 h-4" />
          </button>
          <button
            onClick={() => openUniversalOpenDialog('document')}
            className="min-h-[40px] px-3.5 rounded-xl bg-amber-500 text-zinc-950 text-xs font-semibold flex items-center gap-1"
          >
            <Plus className="w-4 h-4" /> Edit Photo
          </button>
        </div>
      </header>

      {/* Main Content Container (Expands cleanly on tablet/desktop!) */}
      <main className="flex-1 w-full max-w-6xl mx-auto p-4 space-y-6">
        {/* 1. HOME */}
        {androidTab === 'home' && (
          <div className="space-y-6">
            {/* Hero Quick-Start Card */}
            <div className="rounded-3xl p-5 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 grid md:grid-cols-2 gap-4 items-center">
              <div className="space-y-3">
                <h1 className="text-2xl font-display font-bold tracking-tight">
                  One Photo. One Preset. Professional Results.
                </h1>
                <p className="text-sm text-zinc-500">
                  Import a photo, preview {allPresets.length} offline presets, or let PHOTO MASTER recommend the top 5 looks for your shot.
                </p>
                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    onClick={() => openUniversalOpenDialog('document')}
                    className="min-h-[44px] px-5 rounded-xl bg-amber-500 text-zinc-950 text-sm font-semibold"
                  >
                    Start Editing
                  </button>
                  <button
                    onClick={() => setNewDocModalOpen(true)}
                    className="min-h-[44px] px-4 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-sm font-medium flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <FilePlus2 className="w-4 h-4 text-emerald-500" /> New File
                  </button>
                  <button
                    onClick={() => setCameraModalOpen(true)}
                    className="min-h-[44px] px-4 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-sm font-medium flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <Camera className="w-4 h-4 text-sky-500" /> Camera
                  </button>
                  <button
                    onClick={() => openBatchModal(activeDoc ? [`doc-${activeDoc.id}`] : [])}
                    className="min-h-[44px] px-4 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-sm font-medium flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <Images className="w-4 h-4 text-amber-500" /> Batch Studio
                  </button>
                  {activeDoc && (
                    <button
                      onClick={() => setAndroidEditorOpen(true)}
                      className="min-h-[44px] px-4 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-sm font-medium"
                    >
                      Resume Active Photo
                    </button>
                  )}
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={() => setWorkflowModalType('portrait')}
                  className="p-3.5 rounded-2xl bg-zinc-50 dark:bg-zinc-800/70 text-left hover:border-amber-500 border border-transparent"
                >
                  <div className="text-xs font-semibold">Portrait Workflow</div>
                  <div className="text-[11px] text-zinc-500 mt-0.5">Skin-safe presets & enhance</div>
                </button>
                <button
                  onClick={() => setWorkflowModalType('landscape')}
                  className="p-3.5 rounded-2xl bg-zinc-50 dark:bg-zinc-800/70 text-left hover:border-amber-500 border border-transparent"
                >
                  <div className="text-xs font-semibold">Landscape Workflow</div>
                  <div className="text-[11px] text-zinc-500 mt-0.5">Sky & horizon recovery</div>
                </button>
                <button
                  onClick={() => {
                    setAndroidEditorOpen(true);
                    runAutoEnhance('balanced');
                  }}
                  className="p-3.5 rounded-2xl bg-zinc-50 dark:bg-zinc-800/70 text-left hover:border-amber-500 border border-transparent"
                >
                  <div className="text-xs font-semibold flex items-center gap-1">
                    <Wand2 className="w-3.5 h-3.5 text-amber-500" /> Quick Enhance
                  </div>
                  <div className="text-[11px] text-zinc-500 mt-0.5">One-tap smart balance</div>
                </button>
                <button
                  onClick={() => {
                    setAndroidEditorOpen(true);
                    recommendPresetsForPhoto(false);
                  }}
                  className="p-3.5 rounded-2xl bg-zinc-50 dark:bg-zinc-800/70 text-left hover:border-amber-500 border border-transparent"
                >
                  <div className="text-xs font-semibold flex items-center gap-1">
                    <Sparkles className="w-3.5 h-3.5 text-amber-500" /> Recommend 5
                  </div>
                  <div className="text-[11px] text-zinc-500 mt-0.5">Best presets for your photo</div>
                </button>
              </div>
            </div>

            {/* Recent Photos */}
            <div>
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-base font-display font-semibold">Sample & Recent Photos</h2>
                <button onClick={() => setAndroidTab('gallery')} className="text-xs text-amber-500 font-medium">
                  View Gallery
                </button>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3">
                {SAMPLE_PHOTOS.map((photo) => (
                  <button
                    key={photo.id}
                    onClick={() => openEditorForSample(photo.url, photo.name)}
                    className="rounded-2xl overflow-hidden bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-left hover:border-amber-500 transition-colors"
                  >
                    <img src={photo.url} alt={photo.name} className="w-full h-32 object-cover" />
                    <div className="p-2.5">
                      <div className="text-xs font-medium truncate">{photo.name}</div>
                      <div className="text-[11px] text-zinc-500">{photo.category}</div>
                    </div>
                  </button>
                ))}
              </div>
            </div>

            {/* Popular Templates */}
            <div>
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-base font-display font-semibold">Popular Templates</h2>
                <button onClick={() => setAndroidTab('templates')} className="text-xs text-amber-500 font-medium">
                  All Templates
                </button>
              </div>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                {DESIGN_TEMPLATES.slice(0, 4).map((tpl) => (
                  <button
                    key={tpl.id}
                    onClick={async () => {
                      await applyTemplateToDocument(tpl);
                      setAndroidEditorOpen(true);
                    }}
                    className="rounded-2xl p-3 border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-left"
                  >
                    <div
                      className="h-20 rounded-xl p-2.5 flex flex-col justify-end text-white mb-2"
                      style={{ backgroundColor: tpl.backgroundColor }}
                    >
                      <div className="text-xs font-bold leading-tight">{tpl.headline}</div>
                    </div>
                    <div className="text-xs font-semibold truncate">{tpl.name}</div>
                    <div className="text-[11px] text-zinc-500">{tpl.aspectLabel}</div>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* 2. PRESETS */}
        {androidTab === 'presets' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h1 className="text-lg font-display font-semibold">Preset Library ({allPresets.length})</h1>
              <button
                onClick={() => {
                  setAndroidEditorOpen(true);
                  recommendPresetsForPhoto(false);
                }}
                className="px-3 py-1.5 rounded-xl bg-amber-500 text-zinc-950 text-xs font-semibold flex items-center gap-1"
              >
                <Sparkles className="w-3.5 h-3.5" /> Recommend 5
              </button>
            </div>
            <div className="flex items-center gap-2 overflow-x-auto pb-1">
              {(['Favorites', 'All', ...PRESET_CATEGORIES] as Array<'Favorites' | PresetCategory>).map((cat) => (
                <button
                  key={cat}
                  onClick={() => setMobileCat(cat)}
                  className={`min-h-[38px] px-3 rounded-xl text-xs font-medium whitespace-nowrap shrink-0 ${
                    mobileCat === cat
                      ? 'bg-amber-500 text-zinc-950 font-semibold'
                      : 'bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800'
                  }`}
                >
                  {cat === 'Favorites' ? `Favorites (${favoritePresetIds.length})` : cat}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
              {(mobileCat === 'Favorites'
                ? favoritePresetIds
                    .map((id) => allPresets.find((p) => p.id === id))
                    .filter((p): p is (typeof allPresets)[number] => Boolean(p))
                : allPresets.filter((p) => mobileCat === 'All' || p.category === mobileCat)
              ).map((preset) => (
                  <div
                    key={preset.id}
                    onClick={() => {
                      applyPreset(preset.id, 100);
                      setAndroidEditorOpen(true);
                    }}
                    className="rounded-2xl overflow-hidden bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 cursor-pointer"
                  >
                    <div className="relative aspect-[16/10] bg-zinc-200 dark:bg-zinc-800">
                      {presetThumbnails[preset.id] && (
                        <img src={presetThumbnails[preset.id]} alt={preset.name} className="w-full h-full object-cover" />
                      )}
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleFavoritePreset(preset.id);
                        }}
                        className="absolute top-2 right-2 p-1.5 rounded-lg bg-black/50 text-amber-400"
                      >
                        <Star className="w-3.5 h-3.5" fill={favoritePresetIds.includes(preset.id) ? 'currentColor' : 'none'} />
                      </button>
                    </div>
                    <div className="p-2.5">
                      <div className="text-xs font-semibold truncate">{preset.name}</div>
                      <div className="text-[11px] text-zinc-500 truncate">{preset.category}</div>
                    </div>
                  </div>
                ))}
            </div>
          </div>
        )}

        {/* 3. AI STUDIO */}
        {androidTab === 'ai-studio' && (
          <div className="rounded-3xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 overflow-hidden">
            <div className="px-4 py-3 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
              <h1 className="text-base font-display font-semibold">AI Photo Editing Studio</h1>
              {activeDoc && (
                <button
                  onClick={() => setAndroidEditorOpen(true)}
                  className="text-xs text-amber-500 font-medium"
                >
                  Open Photo Preview
                </button>
              )}
            </div>
            <AiAssistantPanel />
          </div>
        )}

        {/* 4. TEMPLATES */}
        {androidTab === 'templates' && (
          <div className="space-y-4">
            <h1 className="text-lg font-display font-semibold">Design Templates</h1>
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
              {DESIGN_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.id}
                  onClick={async () => {
                    await applyTemplateToDocument(tpl);
                    setAndroidEditorOpen(true);
                  }}
                  className="rounded-2xl p-3.5 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-left space-y-2"
                >
                  <div
                    className="aspect-[4/3] rounded-xl p-3 flex flex-col justify-between text-white"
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
                  <div className="text-xs font-semibold">{tpl.name}</div>
                  <div className="text-[11px] text-zinc-500">
                    {tpl.category} · {tpl.aspectLabel}
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* 5. PROJECTS */}
        {androidTab === 'projects' && (
          <div className="space-y-4">
            <h1 className="text-lg font-display font-semibold">Saved & Recent Projects</h1>
            {savedProjects.length === 0 ? (
              <div className="p-8 text-center rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-sm text-zinc-500">
                No saved projects yet. Open any photo to autosave your progress.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                {savedProjects.map((proj) => (
                  <div
                    key={proj.id}
                    className="rounded-2xl overflow-hidden bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 flex items-center gap-3 p-3"
                  >
                    <img
                      src={proj.originalDataUrl}
                      alt={proj.name}
                      className="w-16 h-16 rounded-xl object-cover shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-semibold truncate">{proj.name}</div>
                      <div className="text-[11px] text-zinc-500 font-mono-nums">
                        {proj.width}×{proj.height} · {proj.layers.length} layers
                      </div>
                      <div className="flex items-center gap-2 mt-2">
                        <button
                          onClick={() => {
                            openProjectRecord(proj);
                            setAndroidEditorOpen(true);
                          }}
                          className="px-2.5 py-1 rounded-lg bg-amber-500 text-zinc-950 text-[11px] font-semibold"
                        >
                          Open
                        </button>
                        <button
                          onClick={() => toggleProjectFavorite(proj.id)}
                          className="p-1 text-amber-500"
                        >
                          <Star className="w-3.5 h-3.5" fill={proj.isFavorite ? 'currentColor' : 'none'} />
                        </button>
                        <button
                          onClick={() => deleteSavedProject(proj.id)}
                          className="p-1 text-zinc-400 hover:text-rose-400"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* 6. GALLERY */}
        {androidTab === 'gallery' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div>
                <h1 className="text-lg font-display font-semibold">Photo Gallery</h1>
                <p className="text-xs text-zinc-500">
                  Tap any photo to edit, or select multiple photos to batch-apply a preset or AI enhancement
                </p>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                <button
                  onClick={() => setCameraModalOpen(true)}
                  className="min-h-[40px] px-3.5 rounded-xl bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-950 text-xs font-semibold flex items-center gap-1.5"
                >
                  <Camera className="w-3.5 h-3.5" />
                  Take Photo
                </button>
                <button
                  onClick={() => {
                    if (gallerySelectMode) {
                      setGallerySelectMode(false);
                      setGallerySelectedIds([]);
                    } else {
                      setGallerySelectMode(true);
                    }
                  }}
                  className={`min-h-[40px] px-3.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 border transition-colors ${
                    gallerySelectMode
                      ? 'bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-950 border-transparent'
                      : 'bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-200'
                  }`}
                >
                  <CheckSquare className="w-3.5 h-3.5" />
                  {gallerySelectMode ? 'Done Selecting' : 'Batch Select'}
                </button>
                <button
                  onClick={() => fileInputRef.current?.click()}
                  className="min-h-[40px] px-4 rounded-xl bg-amber-500 text-zinc-950 text-xs font-semibold"
                >
                  Pick From Device
                </button>
              </div>
            </div>

            {gallerySelectMode && (
              <div className="p-3 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-between gap-3 flex-wrap">
                <span className="text-xs font-medium">
                  {gallerySelectedIds.length} photo{gallerySelectedIds.length === 1 ? '' : 's'} selected
                </span>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() =>
                      setGallerySelectedIds([
                        ...savedProjects.map((p) => `proj-${p.id}`),
                        ...SAMPLE_PHOTOS.map((s) => s.id),
                      ])
                    }
                    className="px-3 py-1.5 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-xs font-medium"
                  >
                    Select All
                  </button>
                  <button
                    onClick={() => openBatchModal(gallerySelectedIds)}
                    disabled={gallerySelectedIds.length === 0}
                    className="px-3.5 py-1.5 rounded-lg bg-amber-500 text-zinc-950 text-xs font-semibold flex items-center gap-1.5 disabled:opacity-40"
                  >
                    <Images className="w-3.5 h-3.5" /> Batch Process ({gallerySelectedIds.length})
                  </button>
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
              {!gallerySelectMode && (
                <button
                  onClick={() => setCameraModalOpen(true)}
                  className="rounded-2xl border-2 border-dashed border-amber-500/50 bg-amber-500/5 hover:bg-amber-500/10 flex flex-col items-center justify-center p-4 min-h-[196px] text-center transition-colors"
                >
                  <div className="w-11 h-11 rounded-2xl bg-amber-500 text-zinc-950 flex items-center justify-center mb-2.5 shadow">
                    <Camera className="w-5 h-5" />
                  </div>
                  <div className="text-xs font-semibold">Capture New Photo</div>
                  <div className="text-[11px] text-zinc-500 mt-0.5">
                    Shoot with device camera &amp; edit immediately
                  </div>
                </button>
              )}
              {savedProjects.map((proj) => {
                const selId = `proj-${proj.id}`;
                const checked = gallerySelectedIds.includes(selId);
                return (
                  <button
                    key={selId}
                    onClick={() => {
                      if (gallerySelectMode) {
                        setGallerySelectedIds((prev) =>
                          prev.includes(selId) ? prev.filter((x) => x !== selId) : [...prev, selId]
                        );
                      } else {
                        openProjectRecord(proj);
                        setAndroidEditorOpen(true);
                      }
                    }}
                    className={`rounded-2xl overflow-hidden bg-white dark:bg-zinc-900 border text-left relative transition-colors ${
                      checked ? 'border-amber-500 ring-1 ring-amber-500/40' : 'border-zinc-200 dark:border-zinc-800'
                    }`}
                  >
                    <div className="relative">
                      <img src={proj.originalDataUrl} alt={proj.name} className="w-full h-40 object-cover" />
                      {gallerySelectMode && (
                        <span
                          className={`absolute top-2.5 right-2.5 w-6 h-6 rounded-lg flex items-center justify-center border ${
                            checked
                              ? 'bg-amber-500 border-amber-500 text-zinc-950'
                              : 'bg-black/50 border-white/60 text-transparent'
                          }`}
                        >
                          <Check className="w-3.5 h-3.5 stroke-[3]" />
                        </span>
                      )}
                    </div>
                    <div className="p-2.5">
                      <div className="text-xs font-semibold truncate">{proj.name}</div>
                      <div className="text-[11px] text-zinc-500">{proj.width}×{proj.height} · Saved</div>
                    </div>
                  </button>
                );
              })}
              {SAMPLE_PHOTOS.map((item) => {
                const checked = gallerySelectedIds.includes(item.id);
                return (
                  <button
                    key={item.id}
                    onClick={() => {
                      if (gallerySelectMode) {
                        setGallerySelectedIds((prev) =>
                          prev.includes(item.id) ? prev.filter((x) => x !== item.id) : [...prev, item.id]
                        );
                      } else {
                        openEditorForSample(item.url, item.name);
                      }
                    }}
                    className={`rounded-2xl overflow-hidden bg-white dark:bg-zinc-900 border text-left relative transition-colors ${
                      checked ? 'border-amber-500 ring-1 ring-amber-500/40' : 'border-zinc-200 dark:border-zinc-800'
                    }`}
                  >
                    <div className="relative">
                      <img src={item.url} alt={item.name} className="w-full h-40 object-cover" />
                      {gallerySelectMode && (
                        <span
                          className={`absolute top-2.5 right-2.5 w-6 h-6 rounded-lg flex items-center justify-center border ${
                            checked
                              ? 'bg-amber-500 border-amber-500 text-zinc-950'
                              : 'bg-black/50 border-white/60 text-transparent'
                          }`}
                        >
                          <Check className="w-3.5 h-3.5 stroke-[3]" />
                        </span>
                      )}
                    </div>
                    <div className="p-2.5">
                      <div className="text-xs font-semibold truncate">{item.name}</div>
                      <div className="text-[11px] text-zinc-500">{item.width}×{item.height}</div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </main>

      {/* Fixed Bottom Navigation Bar (6 Sections, 44px+ touch hitboxes) */}
      <nav className="fixed bottom-0 left-0 right-0 z-40 h-16 bg-white/95 dark:bg-zinc-900/95 backdrop-blur-md border-t border-zinc-200 dark:border-zinc-800 grid grid-cols-6 items-center">
        {([
          ['home', translate(language, 'mobile.home'), <Home className="w-5 h-5" />],
          ['presets', translate(language, 'mobile.presets'), <Sliders className="w-5 h-5" />],
          ['ai-studio', translate(language, 'mobile.aiStudio'), <Sparkles className="w-5 h-5" />],
          ['templates', translate(language, 'mobile.templates'), <LayoutTemplate className="w-5 h-5" />],
          ['projects', translate(language, 'mobile.projects'), <FolderKanban className="w-5 h-5" />],
          ['gallery', translate(language, 'mobile.gallery'), <ImageIcon className="w-5 h-5" />],
        ] as Array<[AndroidTabId, string, React.ReactNode]>).map(([id, label, icon]) => {
          const active = androidTab === id;
          return (
            <button
              key={id}
              onClick={() => setAndroidTab(id)}
              className={`min-h-[48px] flex flex-col items-center justify-center gap-0.5 transition-colors ${
                active ? 'text-amber-500 font-semibold' : 'text-zinc-500'
              }`}
            >
              {icon}
              <span className="text-[10px] tracking-tight">{label}</span>
            </button>
          );
        })}
      </nav>

      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept="image/*,.pmd,.pmaster,.psd,.svg,.dng,.cr2,.cr3,.nef,.arw,.raf,.orf,.rw2,.srw,.pef,.pmsync"
        onChange={async (e) => {
          if (e.target.files?.length) {
            await importImageFiles(e.target.files);
            setAndroidEditorOpen(true);
          }
          e.target.value = '';
        }}
        className="hidden"
      />
      {sharedStudioModals}
    </div>
  );
};
