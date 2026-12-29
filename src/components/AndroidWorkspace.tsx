import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
  X,
  ZoomIn,
} from 'lucide-react';
import { useEditor } from '../state/EditorContext';
import { BRAND_EMBLEM_URL, SAMPLE_PHOTOS } from '../services/samplePhotos';
import { PRESET_CATEGORIES } from '../presets/library';
import { PWAInstallButton } from './PWAPrompts';
import { DESIGN_TEMPLATES } from '../templates/catalog';
import { translate } from '../i18n/translations';
import { CanvasStage } from './CanvasStage';
import { CanvasErrorBoundary } from './CanvasErrorBoundary';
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
import { AdjustmentsPanel } from '../panels/AdjustmentsPanel';
import { LayersPanel } from '../panels/LayersPanel';
import { HistoryPanel } from '../panels/HistoryPanel';
import { PresetsPanel } from '../panels/PresetsPanel';
import { ColorPanel, NavigatorPanel, PropertiesPanel } from '../panels/PropertiesHistoryColorPanels';
import { AndroidTabId, PresetCategory, ToolId } from '../types/editor';

const AiAssistantPanel = lazy(() =>
  import('../panels/AiAssistantPanel').then((m) => ({ default: m.AiAssistantPanel }))
);
const TimelinePanel = lazy(() =>
  import('../panels/TimelinePanel').then((m) => ({ default: m.TimelinePanel }))
);
const ActionsPanel = lazy(() =>
  import('../panels/StudioToolsPanels').then((m) => ({ default: m.ActionsPanel }))
);
const ChannelsPanel = lazy(() =>
  import('../panels/StudioToolsPanels').then((m) => ({ default: m.ChannelsPanel }))
);
const PathsPanel = lazy(() =>
  import('../panels/StudioToolsPanels').then((m) => ({ default: m.PathsPanel }))
);

const MobilePanelFallback: React.FC = () => (
  <div className="flex items-center justify-center py-6 text-xs text-sky-300/80">
    Loading panel…
  </div>
);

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

type AndroidEditorDockTab = 'tools' | 'filters' | 'studio' | 'panels';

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

  const [mobileCat, setMobileCat] = useState<'Favorites' | PresetCategory>('All');
  const [drawerTool, setDrawerTool] = useState<AndroidDrawerTool>('none');
  const [editorDockTab, setEditorDockTab] = useState<AndroidEditorDockTab>('tools');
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

  const handlePrimaryCircleAction = () => {
    if (activeDoc) {
      setAndroidEditorOpen(true);
    } else {
      openUniversalOpenDialog('document');
    }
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

  // =====================================================================
  // PHOTO EDITOR VIEW — Icon-Based Touch Studio
  // =====================================================================
  if (androidEditorOpen && activeDoc) {
    const mobileTools: Array<[ToolId, string, React.ReactNode]> = [
      ['move', 'Move', <MousePointer className="w-5 h-5" />],
      ['brush', 'Brush', <Brush className="w-5 h-5" />],
      ['eraser', 'Eraser', <Eraser className="w-5 h-5" />],
      ['crop', 'Crop', <Crop className="w-5 h-5" />],
      ['text', 'Text', <Type className="w-5 h-5" />],
      ['shape', 'Shape', <Shapes className="w-5 h-5" />],
      ['marquee', 'Select', <SquareDashed className="w-5 h-5" />],
      ['elliptical-marquee', 'Ellipse', <SquareDashed className="w-5 h-5" />],
      ['lasso', 'Lasso', <Lasso className="w-5 h-5" />],
      ['polygonal-lasso', 'Poly', <Lasso className="w-5 h-5" />],
      ['magnetic-lasso', 'Mag Lasso', <Lasso className="w-5 h-5" />],
      ['quick-selection', 'Quick Sel', <Wand2 className="w-5 h-5" />],
      ['object-select', 'Object', <MousePointer className="w-5 h-5" />],
      ['magic-wand', 'Wand', <Wand2 className="w-5 h-5" />],
      ['healing', 'Heal', <Bandage className="w-5 h-5" />],
      ['healing-brush', 'Spot Heal', <Bandage className="w-5 h-5" />],
      ['remove-tool', 'Remove', <Bandage className="w-5 h-5" />],
      ['patch', 'Patch', <Bandage className="w-5 h-5" />],
      ['clone-stamp', 'Clone', <Stamp className="w-5 h-5" />],
      ['adjustment-brush', 'Adj Brush', <Brush className="w-5 h-5" />],
      ['pencil', 'Pencil', <Pencil className="w-5 h-5" />],
      ['background-eraser', 'BG Erase', <Eraser className="w-5 h-5" />],
      ['magic-eraser', 'Mag Erase', <Eraser className="w-5 h-5" />],
      ['history-brush', 'History', <HistoryIcon className="w-5 h-5" />],
      ['retouch', 'Blur', <Droplets className="w-5 h-5" />],
      ['sharpen', 'Sharpen', <Droplets className="w-5 h-5" />],
      ['smudge', 'Smudge', <Droplets className="w-5 h-5" />],
      ['dodge-burn', 'Dodge', <Sun className="w-5 h-5" />],
      ['gradient', 'Gradient', <PaintBucket className="w-5 h-5" />],
      ['paint-bucket', 'Fill', <PaintBucket className="w-5 h-5" />],
      ['pen', 'Pen', <PenTool className="w-5 h-5" />],
      ['curvature-pen', 'Curve', <PenTool className="w-5 h-5" />],
      ['perspective-crop', 'Persp', <Crop className="w-5 h-5" />],
      ['slice', 'Slice', <Scissors className="w-5 h-5" />],
      ['frame', 'Frame', <SquareDashed className="w-5 h-5" />],
      ['artboard', 'Board', <Shapes className="w-5 h-5" />],
      ['eyedropper', 'Picker', <Pipette className="w-5 h-5" />],
      ['ruler', 'Ruler', <Ruler className="w-5 h-5" />],
      ['note', 'Note', <StickyNote className="w-5 h-5" />],
      ['count', 'Count', <CheckSquare className="w-5 h-5" />],
      ['hand', 'Hand', <Hand className="w-5 h-5" />],
      ['zoom', 'Zoom', <ZoomIn className="w-5 h-5" />],
    ];

    const studioActions: Array<{
      id: string;
      label: string;
      icon: React.ReactNode;
      active?: boolean;
      accent?: boolean;
      onClick: () => void;
    }> = [
      { id: 'auto', label: 'Enhance', icon: <Wand2 className="w-5 h-5" />, accent: true, onClick: () => runAutoEnhance('balanced') },
      { id: 'rec5', label: 'Top 5', icon: <Sparkles className="w-5 h-5" />, onClick: () => recommendPresetsForPhoto(false) },
      { id: 'adj', label: 'Adjust', icon: <Sliders className="w-5 h-5" />, onClick: () => { setAdjStudioTab('levels'); setAdjStudioOpen(true); } },
      { id: 'gallery', label: 'Filters', icon: <Sparkles className="w-5 h-5" />, onClick: () => setFilterGalleryOpen(true) },
      { id: 'select', label: 'Select', icon: <Scissors className="w-5 h-5" />, onClick: () => { setSelectStudioTab('color-range'); setSelectStudioOpen(true); } },
      { id: 'mask', label: 'Mask', icon: <SlidersHorizontal className="w-5 h-5" />, onClick: () => setSelectAndMaskModalOpen(true) },
      { id: 'liquify', label: 'Liquify', icon: <Waves className="w-5 h-5" />, onClick: () => setLiquifyModalOpen(true) },
      { id: 'genfill', label: 'Gen Fill', icon: <Wand2 className="w-5 h-5" />, onClick: () => { setGenFillMode('fill'); setGenFillOpen(true); } },
      { id: 'fx', label: 'Layer FX', icon: <Layers className="w-5 h-5" />, onClick: () => { setLayerEngineTab('styles'); setLayerEngineOpen(true); } },
      { id: 'res', label: 'Upscale', icon: <Maximize2 className="w-5 h-5" />, onClick: () => setResolutionModalOpen(true) },
      {
        id: 'autocrop',
        label: 'Auto Crop',
        icon: <Crop className="w-5 h-5" />,
        onClick: async () => {
          const sugs = await runAutoCropAnalysis();
          if (sugs[0]) applyAutoCropSuggestion(sugs[0]);
        },
      },
      { id: 'merge', label: 'Merge', icon: <Images className="w-5 h-5" />, onClick: () => setMultiMergeModalOpen(true) },
      { id: 'batch', label: 'Batch', icon: <Images className="w-5 h-5" />, onClick: () => openBatchModal(activeDoc ? [`doc-${activeDoc.id}`] : []) },
      { id: 'video', label: 'Video', icon: <Film className="w-5 h-5" />, onClick: () => setVideoExtractModalOpen(true) },
      { id: 'imgsize', label: 'Img Size', icon: <Maximize2 className="w-5 h-5" />, onClick: () => setImageSizeModalOpen(true) },
      { id: 'cvsize', label: 'Canvas', icon: <Crop className="w-5 h-5" />, onClick: () => setCanvasSizeModalOpen(true) },
      { id: '3d', label: '3D', icon: <Box className="w-5 h-5" />, onClick: () => setMockup3dModalOpen(true) },
      { id: 'dev', label: 'Code', icon: <Code2 className="w-5 h-5" />, onClick: () => { setDevPipelineTab('code'); setDevPipelineOpen(true); } },
      { id: 'print', label: 'Print', icon: <Printer className="w-5 h-5" />, onClick: () => openPrintModal(activeDoc ? [activeDoc.id] : []) },
      { id: 'psd', label: 'PSD', icon: <Save className="w-5 h-5" />, onClick: () => void saveAsLayeredPsd() },
      { id: 'save', label: 'Save', icon: <Save className="w-5 h-5" />, onClick: saveCurrentProject },
      { id: 'open', label: 'Open', icon: <FolderOpen className="w-5 h-5" />, onClick: () => openUniversalOpenDialog('document') },
      { id: 'new', label: 'New', icon: <FilePlus2 className="w-5 h-5" />, onClick: () => setNewDocModalOpen(true) },
      {
        id: 'snap',
        label: 'Snap',
        icon: <Magnet className="w-5 h-5" />,
        active: snapModes.enabled,
        onClick: () => setSnapToGuides(!snapModes.enabled),
      },
      {
        id: 'share',
        label: 'Share',
        icon: <Share2 className="w-5 h-5" />,
        onClick: async () => {
          if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
            try {
              await navigator.share({ title: activeDoc.name, text: `Edited in PHOTO MASTER: ${activeDoc.name}` });
              return;
            } catch {
              showToast('Opening export sheet');
            }
          }
          setExportModalOpen(true);
        },
      },
      { id: 'desktop', label: 'Desktop', icon: <Monitor className="w-5 h-5" />, onClick: () => setPlatformMode('desktop') },
    ];

    const panelTriggers: Array<[AndroidDrawerTool, string, React.ReactNode]> = [
      ['layers', 'Layers', <Layers className="w-5 h-5" />],
      ['properties', 'Props', <SlidersHorizontal className="w-5 h-5" />],
      ['adjust', 'Adjust', <Sliders className="w-5 h-5" />],
      ['presets', 'Presets', <Sparkles className="w-5 h-5" />],
      ['color', 'Color', <Palette className="w-5 h-5" />],
      ['channels', 'Channels', <ImageIcon className="w-5 h-5" />],
      ['paths', 'Paths', <GitBranch className="w-5 h-5" />],
      ['actions', 'Actions', <Activity className="w-5 h-5" />],
      ['animate', 'Animate', <Film className="w-5 h-5" />],
      ['history', 'History', <HistoryIcon className="w-5 h-5" />],
      ['navigator', 'Nav', <Compass className="w-5 h-5" />],
      ['ai', 'AI Lab', <Wand2 className="w-5 h-5" />],
    ];

    const isBrushTool =
      activeTool === 'brush' ||
      activeTool === 'adjustment-brush' ||
      activeTool === 'eraser' ||
      activeTool === 'healing' ||
      activeTool === 'healing-brush' ||
      activeTool === 'clone-stamp';

    return (
      <div data-android-workspace="true" className="min-h-screen flex flex-col bg-zinc-50 dark:bg-[#141416] text-zinc-900 dark:text-zinc-100 select-none">
        {/* Clean Icon-Only Top Bar */}
        <header className="h-14 px-2 flex items-center justify-between border-b border-zinc-200 dark:border-white/[0.08] bg-white/95 dark:bg-[#1a1a1d]/95 backdrop-blur-md sticky top-0 z-30">
          <button
            type="button"
            onClick={() => setAndroidEditorOpen(false)}
            className="w-11 h-11 flex items-center justify-center rounded-xl text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-white/[0.06] shrink-0"
            aria-label="Back"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>

          <div className="text-center min-w-0 px-1.5 flex-1">
            <div className="text-sm font-semibold truncate">{activeDoc.name}</div>
          </div>

          <div className="flex items-center gap-0.5 shrink-0">
            <button
              type="button"
              onClick={undo}
              disabled={!canUndo}
              className="w-10 h-10 flex items-center justify-center rounded-xl text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-white/[0.06] disabled:opacity-30"
              aria-label="Undo"
              title="Undo"
            >
              <Undo2 className="w-[18px] h-[18px]" />
            </button>
            <button
              type="button"
              onClick={redo}
              disabled={!canRedo}
              className="w-10 h-10 flex items-center justify-center rounded-xl text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-white/[0.06] disabled:opacity-30"
              aria-label="Redo"
              title="Redo"
            >
              <Redo2 className="w-[18px] h-[18px]" />
            </button>
            <button
              type="button"
              onClick={() => setComparisonMode(comparisonMode === 'split' ? 'none' : 'split')}
              aria-label="Compare Before/After"
              aria-pressed={comparisonMode === 'split'}
              title="Compare Before/After"
              className={`w-10 h-10 flex items-center justify-center rounded-xl transition-colors ${
                comparisonMode === 'split'
                  ? 'bg-sky-500/20 text-sky-400 border border-sky-500/60'
                  : 'text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-white/[0.06]'
              }`}
            >
              <SplitSquareHorizontal className="w-[18px] h-[18px]" />
            </button>
            <button
              type="button"
              onClick={() => openUniversalSaveDialog('pmd')}
              aria-label="Save .pmd"
              title="Save .pmd"
              className="w-10 h-10 flex items-center justify-center rounded-xl text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-white/[0.06]"
            >
              <Save className="w-[18px] h-[18px]" />
            </button>
            <button
              type="button"
              onClick={() => setExportModalOpen(true)}
              aria-label="Export"
              title="Export"
              className="w-10 h-10 flex items-center justify-center rounded-xl bg-sky-500 hover:bg-sky-400 text-white active:scale-95 transition-all"
            >
              <Download className="w-[18px] h-[18px]" />
            </button>
          </div>
        </header>

        {/* Large Photo Canvas + Contextual Task Bar */}
        <div className="flex-1 flex flex-col min-h-[46vh] relative overflow-hidden">
          <CanvasErrorBoundary compact label="Canvas Stage">
            <CanvasStage compact />
          </CanvasErrorBoundary>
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

        {/* Icon-Based Bottom Thumb Dock */}
        <div className="bg-white dark:bg-[#1a1a1d] border-t border-zinc-200 dark:border-white/[0.08] px-3 pt-2.5 pb-3 space-y-2.5 shrink-0">
          {/* Active Dock Panel Content */}
          {editorDockTab === 'tools' && (
            <div className="space-y-2">
              {isBrushTool && (
                <div className="grid grid-cols-2 gap-3 px-1">
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] text-zinc-500 dark:text-zinc-400 shrink-0">Size</span>
                    <input
                      type="range"
                      aria-label="Mobile Brush Size"
                      min={2}
                      max={100}
                      value={brushSize}
                      onChange={(e) => setBrushSize(Number(e.target.value))}
                      className="flex-1 studio-slider"
                    />
                    <span className="font-mono-nums text-[10px] w-6 text-right">{brushSize}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] text-zinc-500 dark:text-zinc-400 shrink-0">Alpha</span>
                    <input
                      type="range"
                      aria-label="Mobile Brush Opacity"
                      min={10}
                      max={100}
                      value={brushOpacity}
                      onChange={(e) => setBrushOpacity(Number(e.target.value))}
                      className="flex-1 studio-slider"
                    />
                    <span className="font-mono-nums text-[10px] w-7 text-right">{brushOpacity}%</span>
                  </div>
                </div>
              )}

              <div
                aria-label="Mobile Studio Tools"
                className="flex items-center gap-2 overflow-x-auto pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
              >
                {mobileTools.map(([id, label, icon]) => {
                  const active = activeTool === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setActiveTool(id)}
                      aria-label={label}
                      aria-pressed={active}
                      className={`min-w-[58px] h-[58px] px-2 rounded-2xl border flex flex-col items-center justify-center gap-1 shrink-0 active:scale-95 transition-all ${
                        active
                          ? 'bg-sky-50 dark:bg-[#172838] border-sky-500/80 text-sky-600 dark:text-sky-300'
                          : 'bg-zinc-100 dark:bg-[#242428] border-transparent text-zinc-700 dark:text-zinc-200 hover:bg-zinc-200/70 dark:hover:bg-[#2c2c31]'
                      }`}
                    >
                      {icon}
                      <span className="text-[10px] font-medium leading-none truncate max-w-[52px]">{label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {editorDockTab === 'filters' && (
            <div className="space-y-2">
              <div className="flex items-center gap-2.5 px-1">
                <button
                  type="button"
                  onClick={() => recommendPresetsForPhoto(false)}
                  disabled={isRecommending}
                  aria-label="Recommend 5 Presets"
                  title="Recommend 5"
                  className="w-10 h-10 rounded-xl bg-sky-500 hover:bg-sky-400 text-white flex items-center justify-center shrink-0 active:scale-95 transition-all disabled:opacity-50"
                >
                  <Sparkles className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => runAutoEnhance('balanced')}
                  aria-label="Auto Enhance"
                  title="Auto Enhance"
                  className="w-10 h-10 rounded-xl bg-zinc-100 dark:bg-[#242428] border border-zinc-200 dark:border-white/[0.08] flex items-center justify-center shrink-0 active:scale-95 transition-all"
                >
                  <Wand2 className="w-4 h-4 text-sky-400" />
                </button>
                <input
                  type="range"
                  aria-label="Preset Intensity"
                  min={0}
                  max={100}
                  value={activeDoc.presetIntensity}
                  onChange={(e) => setPresetIntensity(Number(e.target.value))}
                  disabled={!activePreset}
                  className="flex-1 studio-slider disabled:opacity-40"
                />
                <span className="font-mono-nums text-xs font-semibold text-sky-400 w-9 text-right">
                  {activeDoc.presetIntensity}%
                </span>
              </div>

              {recommendations.length > 0 && (
                <div className="flex items-center gap-2 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                  {recommendations.map((rec) => {
                    const p = allPresets.find((x) => x.id === rec.presetId);
                    if (!p) return null;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => applyPreset(p.id, rec.suggestedIntensity)}
                        className="px-2.5 py-1.5 rounded-xl bg-sky-500/15 border border-sky-500/40 text-left shrink-0"
                      >
                        <div className="text-[11px] font-semibold text-sky-400 whitespace-nowrap">{p.name}</div>
                        <div className="text-[10px] text-zinc-400 font-mono-nums">{rec.suggestedIntensity}%</div>
                      </button>
                    );
                  })}
                </div>
              )}

              <div className="flex items-center gap-2 overflow-x-auto pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                <button
                  type="button"
                  onClick={() => applyPreset(null, 100)}
                  className={`w-16 shrink-0 rounded-xl p-1 border text-center transition-colors ${
                    !activePreset
                      ? 'border-sky-500 bg-sky-500/15'
                      : 'border-zinc-200 dark:border-white/[0.08] bg-zinc-100 dark:bg-[#242428]'
                  }`}
                >
                  <img
                    src={activeDoc.originalDataUrl}
                    alt="Original"
                    className="w-full h-11 rounded-lg object-cover mb-1"
                  />
                  <div className="text-[10px] font-medium truncate">None</div>
                </button>

                {carouselPresets.map((preset) => {
                  const isSel = activeDoc.activePresetId === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => applyPreset(preset.id, 100)}
                      className={`w-16 shrink-0 rounded-xl p-1 border text-center transition-colors ${
                        isSel
                          ? 'border-sky-500 bg-sky-500/15'
                          : 'border-zinc-200 dark:border-white/[0.08] bg-zinc-100 dark:bg-[#242428]'
                      }`}
                    >
                      {presetThumbnails[preset.id] ? (
                        <img
                          src={presetThumbnails[preset.id]}
                          alt={preset.name}
                          className="w-full h-11 rounded-lg object-cover mb-1"
                        />
                      ) : (
                        <div className="w-full h-11 rounded-lg bg-zinc-200 dark:bg-zinc-800 mb-1" />
                      )}
                      <div className="text-[10px] font-medium truncate">{preset.name}</div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {editorDockTab === 'studio' && (
            <div className="grid grid-cols-4 sm:grid-cols-6 gap-2 max-h-40 overflow-y-auto pb-0.5">
              {studioActions.map((act) => (
                <button
                  key={act.id}
                  type="button"
                  aria-label={act.label}
                  onClick={act.onClick}
                  className={`min-h-[60px] px-1.5 rounded-2xl border flex flex-col items-center justify-center gap-1 active:scale-95 transition-all ${
                    act.accent || act.active
                      ? 'bg-sky-50 dark:bg-[#172838] border-sky-500/80 text-sky-600 dark:text-sky-300'
                      : 'bg-zinc-100 dark:bg-[#242428] border-transparent text-zinc-700 dark:text-zinc-200 hover:bg-zinc-200/70 dark:hover:bg-[#2c2c31]'
                  }`}
                >
                  {act.icon}
                  <span className="text-[10px] font-medium truncate max-w-full">{act.label}</span>
                </button>
              ))}
            </div>
          )}

          {editorDockTab === 'panels' && (
            <div className="grid grid-cols-4 sm:grid-cols-6 gap-2 max-h-40 overflow-y-auto pb-0.5">
              {panelTriggers.map(([id, label, icon]) => {
                const active = drawerTool === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setDrawerTool(active ? 'none' : id)}
                    className={`min-h-[60px] px-1.5 rounded-2xl border flex flex-col items-center justify-center gap-1 active:scale-95 transition-all ${
                      active
                        ? 'bg-sky-50 dark:bg-[#172838] border-sky-500/80 text-sky-600 dark:text-sky-300'
                        : 'bg-zinc-100 dark:bg-[#242428] border-transparent text-zinc-700 dark:text-zinc-200 hover:bg-zinc-200/70 dark:hover:bg-[#2c2c31]'
                    }`}
                  >
                    {icon}
                    <span className="text-[10px] font-medium truncate max-w-full">{label}</span>
                  </button>
                );
              })}
            </div>
          )}

          {/* 4-Icon Primary Editor Mode Switcher */}
          <div className="grid grid-cols-4 gap-2 pt-1.5 border-t border-zinc-200 dark:border-white/[0.06]">
            {([
              ['tools', 'Tools', <PenTool className="w-[18px] h-[18px]" />],
              ['filters', 'Filters', <Sparkles className="w-[18px] h-[18px]" />],
              ['studio', 'Studio', <Wand2 className="w-[18px] h-[18px]" />],
              ['panels', 'Panels', <Layers className="w-[18px] h-[18px]" />],
            ] as Array<[AndroidEditorDockTab, string, React.ReactNode]>).map(([id, label, icon]) => {
              const active = editorDockTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setEditorDockTab(id)}
                  className={`min-h-[46px] rounded-xl flex flex-col items-center justify-center gap-0.5 transition-colors ${
                    active
                      ? 'text-sky-500 dark:text-sky-400 font-semibold'
                      : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200'
                  }`}
                >
                  {icon}
                  <span className="text-[10px] tracking-tight">{label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Adaptive Bottom Sheet Drawer for Panels */}
        {drawerTool !== 'none' && (
          <div className="ps-panel fixed inset-x-0 bottom-0 z-40 h-[58vh] rounded-t-3xl border-t border-zinc-200 dark:border-white/[0.1] bg-white dark:bg-[#1a1a1d] shadow-2xl flex flex-col studio-sheet-enter">
            <div className="flex items-center justify-between px-4 py-2.5 border-b border-zinc-200 dark:border-white/[0.08]">
              <span className="text-xs font-semibold capitalize">{drawerTool}</span>
              <button
                type="button"
                onClick={() => setDrawerTool('none')}
                aria-label="Close panel"
                className="w-9 h-9 rounded-xl bg-zinc-100 dark:bg-[#2a2a2f] flex items-center justify-center hover:bg-zinc-200 dark:hover:bg-[#35353b]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-auto">
              <Suspense fallback={<MobilePanelFallback />}>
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
              </Suspense>
            </div>
          </div>
        )}

        {sharedStudioModals}
      </div>
    );
  }

  // =====================================================================
  // ANDROID HOME & SUB-TABS — Icon-Based UI (SR Master Layout Language)
  // =====================================================================
  const isHomeLaunchpad = androidTab === 'home';

  return (
    <div data-android-workspace="true" className="min-h-screen flex flex-col bg-zinc-50 dark:bg-[#141416] text-zinc-900 dark:text-zinc-100 pb-20">
      {/* Minimal Top App Bar (matches SR Master simplicity) */}
      <header className="h-14 px-4 flex items-center justify-between border-b border-zinc-200 dark:border-white/[0.06] bg-white/95 dark:bg-[#1a1a1d]/95 backdrop-blur-md sticky top-0 z-30">
        <button
          type="button"
          onClick={() => (isHomeLaunchpad ? setAboutModalOpen(true) : setAndroidTab('home'))}
          className="flex items-center gap-2.5 min-h-[44px]"
        >
          {!isHomeLaunchpad && (
            <ArrowLeft className="w-4 h-4 text-zinc-400 mr-0.5" />
          )}
          <img
            src={BRAND_EMBLEM_URL}
            alt="Photo Master"
            className="w-8 h-8 rounded-lg object-cover shrink-0"
          />
          <span className="font-display font-bold text-base tracking-tight whitespace-nowrap">
            Photo Master
          </span>
        </button>

        <div className="flex items-center gap-1">
          <PWAInstallButton compact />
          <button
            type="button"
            onClick={() => setPlatformMode('desktop')}
            aria-label="Switch to Desktop Studio"
            title="Switch to Desktop Studio"
            className="w-10 h-10 rounded-xl flex items-center justify-center text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-white/[0.06]"
          >
            <Monitor className="w-[18px] h-[18px]" />
          </button>
          <button
            type="button"
            onClick={toggleTheme}
            aria-label="Toggle theme"
            title="Toggle theme"
            className="w-10 h-10 rounded-xl flex items-center justify-center text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-white/[0.06]"
          >
            {resolvedTheme === 'dark' ? (
              <Sun className="w-[18px] h-[18px]" />
            ) : (
              <Moon className="w-[18px] h-[18px]" />
            )}
          </button>
        </div>
      </header>

      {/* Main Content Container */}
      <main
        className={`flex-1 w-full mx-auto flex flex-col ${
          isHomeLaunchpad ? 'max-w-lg px-5 py-6 justify-center' : 'max-w-5xl p-4 space-y-5'
        }`}
      >
        {/* 1. HOME — Pure Icon-Based 2×2 Grid + Quick Icons + Concentric Primary Button */}
        {androidTab === 'home' && (
          <div className="flex flex-col items-center justify-center gap-7 my-auto">
            {/* Primary 2×2 Large Icon Tiles */}
            <div className="w-full grid grid-cols-2 gap-3.5">
              <button
                type="button"
                onClick={() => setNewDocModalOpen(true)}
                className="min-h-[132px] p-4 rounded-2xl border border-sky-500/75 bg-sky-50 dark:bg-[#172838] flex flex-col items-center justify-center gap-2 text-center active:scale-[0.97] transition-all"
              >
                <FilePlus2 className="w-8 h-8 text-sky-500 dark:text-zinc-100 stroke-[1.75]" />
                <div>
                  <div className="text-[15px] font-semibold text-zinc-900 dark:text-white leading-tight">
                    New Canvas
                  </div>
                  <div className="text-[12px] text-sky-600 dark:text-sky-400 mt-1">
                    Blank · PSD / PMD
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setCameraModalOpen(true)}
                className="min-h-[132px] p-4 rounded-2xl border border-sky-500/75 bg-sky-50 dark:bg-[#172838] flex flex-col items-center justify-center gap-2 text-center active:scale-[0.97] transition-all"
              >
                <Camera className="w-8 h-8 text-sky-500 dark:text-zinc-100 stroke-[1.75]" />
                <div>
                  <div className="text-[15px] font-semibold text-zinc-900 dark:text-white leading-tight">
                    Camera
                  </div>
                  <div className="text-[12px] text-sky-600 dark:text-sky-400 mt-1">
                    Capture &amp; Edit
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setAndroidTab('presets')}
                className="min-h-[132px] p-4 rounded-2xl border border-zinc-200 dark:border-white/[0.08] bg-white dark:bg-[#232327] flex flex-col items-center justify-center gap-2 text-center hover:border-sky-500/50 active:scale-[0.97] transition-all"
              >
                <Sliders className="w-8 h-8 text-zinc-700 dark:text-zinc-100 stroke-[1.75]" />
                <div>
                  <div className="text-[15px] font-semibold text-zinc-900 dark:text-white leading-tight">
                    Presets
                  </div>
                  <div className="text-[12px] text-zinc-500 dark:text-zinc-400 mt-1">
                    {allPresets.length} Looks
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setAndroidTab('templates')}
                className="min-h-[132px] p-4 rounded-2xl border border-zinc-200 dark:border-white/[0.08] bg-white dark:bg-[#232327] flex flex-col items-center justify-center gap-2 text-center hover:border-sky-500/50 active:scale-[0.97] transition-all"
              >
                <LayoutTemplate className="w-8 h-8 text-zinc-700 dark:text-zinc-100 stroke-[1.75]" />
                <div>
                  <div className="text-[15px] font-semibold text-zinc-900 dark:text-white leading-tight">
                    Templates
                  </div>
                  <div className="text-[12px] text-zinc-500 dark:text-zinc-400 mt-1">
                    {DESIGN_TEMPLATES.length} Ready
                  </div>
                </div>
              </button>
            </div>

            {/* Secondary Compact 4-Icon Row */}
            <div className="w-full grid grid-cols-4 gap-2.5">
              <button
                type="button"
                onClick={() => openBatchModal(activeDoc ? [`doc-${activeDoc.id}`] : [])}
                className="min-h-[68px] rounded-2xl border border-zinc-200 dark:border-white/[0.06] bg-white dark:bg-[#1e1e22] flex flex-col items-center justify-center gap-1.5 hover:border-sky-500/50 active:scale-95 transition-all"
              >
                <Images className="w-5 h-5 text-zinc-700 dark:text-zinc-200" />
                <span className="text-[11px] font-medium text-zinc-600 dark:text-zinc-300">Batch</span>
              </button>
              <button
                type="button"
                onClick={() => setAndroidTab('ai-studio')}
                className="min-h-[68px] rounded-2xl border border-zinc-200 dark:border-white/[0.06] bg-white dark:bg-[#1e1e22] flex flex-col items-center justify-center gap-1.5 hover:border-sky-500/50 active:scale-95 transition-all"
              >
                <Sparkles className="w-5 h-5 text-zinc-700 dark:text-zinc-200" />
                <span className="text-[11px] font-medium text-zinc-600 dark:text-zinc-300">AI Lab</span>
              </button>
              <button
                type="button"
                onClick={() => setMockup3dModalOpen(true)}
                className="min-h-[68px] rounded-2xl border border-zinc-200 dark:border-white/[0.06] bg-white dark:bg-[#1e1e22] flex flex-col items-center justify-center gap-1.5 hover:border-sky-500/50 active:scale-95 transition-all"
              >
                <Box className="w-5 h-5 text-zinc-700 dark:text-zinc-200" />
                <span className="text-[11px] font-medium text-zinc-600 dark:text-zinc-300">3D</span>
              </button>
              <button
                type="button"
                onClick={() => setVideoExtractModalOpen(true)}
                className="min-h-[68px] rounded-2xl border border-zinc-200 dark:border-white/[0.06] bg-white dark:bg-[#1e1e22] flex flex-col items-center justify-center gap-1.5 hover:border-sky-500/50 active:scale-95 transition-all"
              >
                <Film className="w-5 h-5 text-zinc-700 dark:text-zinc-200" />
                <span className="text-[11px] font-medium text-zinc-600 dark:text-zinc-300">Frames</span>
              </button>
            </div>

            {/* Signature Circular Primary Action Button (Concentric Halo Ring) */}
            <div className="flex flex-col items-center gap-3 pt-2">
              <button
                type="button"
                onClick={handlePrimaryCircleAction}
                aria-label={activeDoc ? 'Resume Editing Active Photo' : 'Open Photo to Edit'}
                className="group relative w-36 h-36 rounded-full bg-sky-500/18 dark:bg-sky-500/20 flex items-center justify-center active:scale-95 transition-transform"
              >
                <span className="w-28 h-28 rounded-full bg-sky-500 group-hover:bg-sky-400 text-white shadow-[0_10px_30px_rgba(14,165,233,0.35)] flex flex-col items-center justify-center transition-colors">
                  <span className="text-xl font-display font-bold tracking-wider">
                    {activeDoc ? 'EDIT' : 'OPEN'}
                  </span>
                </span>
              </button>
              <button
                type="button"
                onClick={() => openUniversalOpenDialog('document')}
                className="text-xs text-zinc-500 dark:text-zinc-400 hover:text-sky-400 transition-colors max-w-[260px] truncate"
              >
                {activeDoc ? `${activeDoc.name} · Tap to resume` : 'Open JPG, PNG, PSD, or RAW'}
              </button>
            </div>
          </div>
        )}

        {/* 2. PRESETS */}
        {androidTab === 'presets' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h1 className="text-lg font-display font-semibold">Presets ({allPresets.length})</h1>
              <button
                type="button"
                onClick={() => {
                  setAndroidEditorOpen(true);
                  recommendPresetsForPhoto(false);
                }}
                className="min-h-[40px] px-3 rounded-xl bg-sky-500 text-white text-xs font-semibold flex items-center gap-1.5"
              >
                <Sparkles className="w-3.5 h-3.5" /> Top 5
              </button>
            </div>
            <div className="flex items-center gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {(['Favorites', 'All', ...PRESET_CATEGORIES] as Array<'Favorites' | PresetCategory>).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setMobileCat(cat)}
                  className={`min-h-[38px] px-3 rounded-xl text-xs font-medium whitespace-nowrap shrink-0 border transition-colors ${
                    mobileCat === cat
                      ? 'bg-sky-500 border-sky-500 text-white font-semibold'
                      : 'bg-white dark:bg-[#202024] border-zinc-200 dark:border-white/[0.08]'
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
                  className="rounded-2xl overflow-hidden bg-white dark:bg-[#202024] border border-zinc-200 dark:border-white/[0.08] cursor-pointer active:scale-[0.98] transition-transform"
                >
                  <div className="relative aspect-[16/10] bg-zinc-200 dark:bg-zinc-800">
                    {presetThumbnails[preset.id] && (
                      <img src={presetThumbnails[preset.id]} alt={preset.name} className="w-full h-full object-cover" />
                    )}
                    <button
                      type="button"
                      aria-label={`Favorite ${preset.name}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleFavoritePreset(preset.id);
                      }}
                      className="absolute top-2 right-2 p-1.5 rounded-lg bg-black/55 text-sky-400"
                    >
                      <Star className="w-3.5 h-3.5" fill={favoritePresetIds.includes(preset.id) ? 'currentColor' : 'none'} />
                    </button>
                  </div>
                  <div className="p-2.5">
                    <div className="text-xs font-semibold truncate">{preset.name}</div>
                    <div className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">{preset.category}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* 3. AI STUDIO */}
        {androidTab === 'ai-studio' && (
          <div className="rounded-2xl bg-white dark:bg-[#202024] border border-zinc-200 dark:border-white/[0.08] overflow-hidden">
            <div className="px-4 py-3 border-b border-zinc-200 dark:border-white/[0.08] flex items-center justify-between">
              <h1 className="text-base font-display font-semibold">AI Studio</h1>
              {activeDoc && (
                <button
                  type="button"
                  onClick={() => setAndroidEditorOpen(true)}
                  className="text-xs text-sky-400 font-medium"
                >
                  Open Canvas
                </button>
              )}
            </div>
            <Suspense fallback={<MobilePanelFallback />}>
              <AiAssistantPanel />
            </Suspense>
          </div>
        )}

        {/* 4. TEMPLATES */}
        {androidTab === 'templates' && (
          <div className="space-y-4">
            <h1 className="text-lg font-display font-semibold">Templates</h1>
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
              {DESIGN_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={async () => {
                    await applyTemplateToDocument(tpl);
                    setAndroidEditorOpen(true);
                  }}
                  className="rounded-2xl p-3 bg-white dark:bg-[#202024] border border-zinc-200 dark:border-white/[0.08] text-left space-y-2 hover:border-sky-500/60 active:scale-[0.98] transition-all"
                >
                  <div
                    className="aspect-[4/3] rounded-xl p-3 flex flex-col justify-between text-white"
                    style={{ backgroundColor: tpl.backgroundColor }}
                  >
                    <span className="self-start text-[10px] font-semibold tracking-wide opacity-90">
                      {tpl.badgeText}
                    </span>
                    <div>
                      <div className="font-display font-bold text-sm leading-tight">{tpl.headline}</div>
                      <div className="text-[11px] opacity-75">{tpl.subheadline}</div>
                    </div>
                  </div>
                  <div className="text-xs font-semibold truncate">{tpl.name}</div>
                  <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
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
            <h1 className="text-lg font-display font-semibold">Projects</h1>
            {savedProjects.length === 0 ? (
              <div className="p-8 text-center rounded-2xl bg-white dark:bg-[#202024] border border-zinc-200 dark:border-white/[0.08] text-sm text-zinc-500 dark:text-zinc-400">
                No saved projects yet. Open any photo to autosave your progress.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                {savedProjects.map((proj) => (
                  <div
                    key={proj.id}
                    className="rounded-2xl overflow-hidden bg-white dark:bg-[#202024] border border-zinc-200 dark:border-white/[0.08] flex items-center gap-3 p-3"
                  >
                    <img
                      src={proj.originalDataUrl}
                      alt={proj.name}
                      className="w-16 h-16 rounded-xl object-cover shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-semibold truncate">{proj.name}</div>
                      <div className="text-[11px] text-zinc-500 dark:text-zinc-400 font-mono-nums">
                        {proj.width}×{proj.height} · {proj.layers.length} layers
                      </div>
                      <div className="flex items-center gap-2 mt-2">
                        <button
                          type="button"
                          onClick={() => {
                            openProjectRecord(proj);
                            setAndroidEditorOpen(true);
                          }}
                          className="px-3 py-1 rounded-lg bg-sky-500 text-white text-[11px] font-semibold"
                        >
                          Open
                        </button>
                        <button
                          type="button"
                          aria-label={`Favorite ${proj.name}`}
                          onClick={() => toggleProjectFavorite(proj.id)}
                          className="p-1.5 text-sky-400"
                        >
                          <Star className="w-3.5 h-3.5" fill={proj.isFavorite ? 'currentColor' : 'none'} />
                        </button>
                        <button
                          type="button"
                          aria-label={`Delete ${proj.name}`}
                          onClick={() => deleteSavedProject(proj.id)}
                          className="p-1.5 text-zinc-400 hover:text-rose-400"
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
              <h1 className="text-lg font-display font-semibold">Gallery</h1>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setCameraModalOpen(true)}
                  aria-label="Take Photo"
                  className="w-10 h-10 rounded-xl bg-white dark:bg-[#202024] border border-zinc-200 dark:border-white/[0.08] flex items-center justify-center"
                >
                  <Camera className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (gallerySelectMode) {
                      setGallerySelectMode(false);
                      setGallerySelectedIds([]);
                    } else {
                      setGallerySelectMode(true);
                    }
                  }}
                  aria-label={gallerySelectMode ? 'Done Selecting' : 'Batch Select'}
                  className={`min-h-[40px] px-3 rounded-xl text-xs font-semibold flex items-center gap-1.5 border transition-colors ${
                    gallerySelectMode
                      ? 'bg-sky-500 border-sky-500 text-white'
                      : 'bg-white dark:bg-[#202024] border-zinc-200 dark:border-white/[0.08]'
                  }`}
                >
                  <CheckSquare className="w-3.5 h-3.5" />
                  <span>{gallerySelectMode ? 'Done' : 'Select'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="min-h-[40px] px-3.5 rounded-xl bg-sky-500 text-white text-xs font-semibold flex items-center gap-1"
                >
                  <Plus className="w-4 h-4" /> Import
                </button>
              </div>
            </div>

            {gallerySelectMode && (
              <div className="p-3 rounded-2xl bg-sky-500/10 border border-sky-500/40 flex items-center justify-between gap-3 flex-wrap">
                <span className="text-xs font-medium">
                  {gallerySelectedIds.length} selected
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setGallerySelectedIds([
                        ...savedProjects.map((p) => `proj-${p.id}`),
                        ...SAMPLE_PHOTOS.map((s) => s.id),
                      ])
                    }
                    className="px-3 py-1.5 rounded-lg bg-white dark:bg-[#202024] border border-zinc-200 dark:border-white/[0.1] text-xs font-medium"
                  >
                    All
                  </button>
                  <button
                    type="button"
                    onClick={() => openBatchModal(gallerySelectedIds)}
                    disabled={gallerySelectedIds.length === 0}
                    className="px-3.5 py-1.5 rounded-lg bg-sky-500 text-white text-xs font-semibold flex items-center gap-1.5 disabled:opacity-40"
                  >
                    <Images className="w-3.5 h-3.5" /> Batch ({gallerySelectedIds.length})
                  </button>
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
              {!gallerySelectMode && (
                <button
                  type="button"
                  onClick={() => setCameraModalOpen(true)}
                  className="rounded-2xl border border-dashed border-sky-500/60 bg-sky-500/10 hover:bg-sky-500/15 flex flex-col items-center justify-center p-4 min-h-[180px] text-center transition-colors"
                >
                  <Camera className="w-7 h-7 text-sky-400 mb-2" />
                  <div className="text-xs font-semibold">Camera</div>
                </button>
              )}
              {savedProjects.map((proj) => {
                const selId = `proj-${proj.id}`;
                const checked = gallerySelectedIds.includes(selId);
                return (
                  <button
                    key={selId}
                    type="button"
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
                    className={`rounded-2xl overflow-hidden bg-white dark:bg-[#202024] border text-left relative transition-colors ${
                      checked ? 'border-sky-500 ring-1 ring-sky-500/40' : 'border-zinc-200 dark:border-white/[0.08]'
                    }`}
                  >
                    <div className="relative">
                      <img src={proj.originalDataUrl} alt={proj.name} className="w-full h-36 object-cover" />
                      {gallerySelectMode && (
                        <span
                          className={`absolute top-2 right-2 w-6 h-6 rounded-lg flex items-center justify-center border ${
                            checked
                              ? 'bg-sky-500 border-sky-500 text-white'
                              : 'bg-black/50 border-white/60 text-transparent'
                          }`}
                        >
                          <Check className="w-3.5 h-3.5 stroke-[3]" />
                        </span>
                      )}
                    </div>
                    <div className="p-2.5">
                      <div className="text-xs font-semibold truncate">{proj.name}</div>
                      <div className="text-[11px] text-zinc-500 dark:text-zinc-400 font-mono-nums">
                        {proj.width}×{proj.height}
                      </div>
                    </div>
                  </button>
                );
              })}
              {SAMPLE_PHOTOS.map((item) => {
                const checked = gallerySelectedIds.includes(item.id);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      if (gallerySelectMode) {
                        setGallerySelectedIds((prev) =>
                          prev.includes(item.id) ? prev.filter((x) => x !== item.id) : [...prev, item.id]
                        );
                      } else {
                        openEditorForSample(item.url, item.name);
                      }
                    }}
                    className={`rounded-2xl overflow-hidden bg-white dark:bg-[#202024] border text-left relative transition-colors ${
                      checked ? 'border-sky-500 ring-1 ring-sky-500/40' : 'border-zinc-200 dark:border-white/[0.08]'
                    }`}
                  >
                    <div className="relative">
                      <img src={item.url} alt={item.name} className="w-full h-36 object-cover" />
                      {gallerySelectMode && (
                        <span
                          className={`absolute top-2 right-2 w-6 h-6 rounded-lg flex items-center justify-center border ${
                            checked
                              ? 'bg-sky-500 border-sky-500 text-white'
                              : 'bg-black/50 border-white/60 text-transparent'
                          }`}
                        >
                          <Check className="w-3.5 h-3.5 stroke-[3]" />
                        </span>
                      )}
                    </div>
                    <div className="p-2.5">
                      <div className="text-xs font-semibold truncate">{item.name}</div>
                      <div className="text-[11px] text-zinc-500 dark:text-zinc-400 font-mono-nums">
                        {item.width}×{item.height}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </main>

      {/* Clean Icon-Based Bottom Navigation Bar (matches SR Master calm footer) */}
      <nav
        aria-label="Mobile Navigation"
        className="fixed bottom-0 left-0 right-0 z-40 h-16 bg-white/95 dark:bg-[#1a1a1d]/95 backdrop-blur-md border-t border-zinc-200 dark:border-white/[0.08] grid grid-cols-5 items-center"
      >
        {([
          ['home', translate(language, 'mobile.home'), <Home className="w-5 h-5" />],
          ['gallery', translate(language, 'mobile.gallery'), <ImageIcon className="w-5 h-5" />],
          ['presets', translate(language, 'mobile.presets'), <Sliders className="w-5 h-5" />],
          ['projects', translate(language, 'mobile.projects'), <FolderKanban className="w-5 h-5" />],
        ] as Array<[AndroidTabId, string, React.ReactNode]>).map(([id, label, icon]) => {
          const active = androidTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setAndroidTab(id)}
              className={`min-h-[48px] flex flex-col items-center justify-center gap-1 transition-colors ${
                active
                  ? 'text-sky-500 dark:text-sky-400 font-semibold'
                  : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200'
              }`}
            >
              {icon}
              <span className="text-[10px] tracking-tight whitespace-nowrap">{label}</span>
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => setSettingsModalOpen(true)}
          className="min-h-[48px] flex flex-col items-center justify-center gap-1 text-zinc-500 dark:text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200 transition-colors"
        >
          <Settings className="w-5 h-5" />
          <span className="text-[10px] tracking-tight whitespace-nowrap">Settings</span>
        </button>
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
