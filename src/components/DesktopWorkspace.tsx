import React, { useEffect, useRef, useState } from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowLeftRight,
  Bold,
  Brush,
  Check,
  ChevronsLeftRight,
  CircleDashed,
  Columns2,
  Contrast,
  Crop,
  Download,
  Droplet,
  Eraser,
  FlipHorizontal,
  FolderOpen,
  Hand,
  HeartHandshake,
  History as HistoryIcon,
  Italic,
  Lasso,
  Layers,
  Maximize2,
  Minus,
  Monitor,
  Moon,
  MousePointer2,
  PaintBucket,
  Palette,
  PanelRightClose,
  PanelRightOpen,
  PenTool,
  Pencil,
  Pipette,
  Plus,
  Redo2,
  RotateCcw,
  RotateCw,
  Ruler,
  Save,
  Scissors,
  Settings,
  Shapes,
  Sliders,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  SquareDashed,
  Stamp,
  Sun,
  Triangle,
  Type,
  Underline,
  Undo2,
  Wand2,
  Waves,
  Wind,
  X,
  ZoomIn,
} from 'lucide-react';
import { useEditor } from '../state/EditorContext';
import { DEFAULT_TRANSFORM } from '../preset-engine/engine';
import { BRAND_EMBLEM_URL, SAMPLE_PHOTOS } from '../services/samplePhotos';
import { DESIGN_TEMPLATES } from '../templates/catalog';
import { rgbToHsbCmyk } from '../services/pixelTools';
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
import { ActionsPanel, ChannelsPanel, PathsPanel } from '../panels/StudioToolsPanels';
import {
  AlignLayerMode,
  EyedropperSampleSize,
  ProofProfile,
  RightPanelTab,
  SelectionCombineMode,
  ToolId,
} from '../types/editor';

interface ToolSlotItem {
  id: ToolId;
  label: string;
  shortcut: string;
  icon: React.ReactNode;
}

interface ToolGroupSlot {
  groupId: string;
  items: ToolSlotItem[];
}

const TOOL_GROUPS: ToolGroupSlot[] = [
  {
    groupId: 'move',
    items: [{ id: 'move', label: 'Move', shortcut: 'V', icon: <MousePointer2 className="w-4 h-4" /> }],
  },
  {
    groupId: 'select',
    items: [
      { id: 'marquee', label: 'Rectangular Marquee', shortcut: 'M', icon: <SquareDashed className="w-4 h-4" /> },
      { id: 'elliptical-marquee', label: 'Elliptical Marquee', shortcut: 'Shift+M', icon: <CircleDashed className="w-4 h-4" /> },
      { id: 'lasso', label: 'Lasso Select', shortcut: 'L', icon: <Lasso className="w-4 h-4" /> },
      { id: 'polygonal-lasso', label: 'Polygonal Lasso', shortcut: 'Alt+L', icon: <Lasso className="w-4 h-4" /> },
      { id: 'magic-wand', label: 'Magic Wand', shortcut: 'W', icon: <Wand2 className="w-4 h-4" /> },
    ],
  },
  {
    groupId: 'crop',
    items: [
      { id: 'crop', label: 'Crop Tool', shortcut: 'C', icon: <Crop className="w-4 h-4" /> },
      { id: 'perspective-crop', label: 'Perspective Crop', shortcut: 'Shift+C', icon: <Crop className="w-4 h-4" /> },
    ],
  },
  {
    groupId: 'inspect',
    items: [
      { id: 'eyedropper', label: 'Eyedropper Sample', shortcut: 'I', icon: <Pipette className="w-4 h-4" /> },
      { id: 'ruler', label: 'Ruler Measure', shortcut: 'Shift+I', icon: <Ruler className="w-4 h-4" /> },
    ],
  },
  {
    groupId: 'retouch',
    items: [
      { id: 'healing', label: 'Spot Healing Brush', shortcut: 'J', icon: <HeartHandshake className="w-4 h-4" /> },
      { id: 'retouch', label: 'Blur / Soften Retouch', shortcut: 'R', icon: <Droplet className="w-4 h-4" /> },
      { id: 'sharpen', label: 'Sharpen Detail Brush', shortcut: 'Y', icon: <Triangle className="w-4 h-4" /> },
      { id: 'smudge', label: 'Smudge Push Brush', shortcut: 'Shift+Y', icon: <Wind className="w-4 h-4" /> },
      { id: 'dodge-burn', label: 'Dodge / Burn / Sponge', shortcut: 'O', icon: <Contrast className="w-4 h-4" /> },
    ],
  },
  {
    groupId: 'paint',
    items: [
      { id: 'brush', label: 'Brush Tool', shortcut: 'B', icon: <Brush className="w-4 h-4" /> },
      { id: 'pencil', label: 'Pencil Tool', shortcut: 'N', icon: <Pencil className="w-4 h-4" /> },
    ],
  },
  {
    groupId: 'clone',
    items: [{ id: 'clone-stamp', label: 'Clone Stamp', shortcut: 'S', icon: <Stamp className="w-4 h-4" /> }],
  },
  {
    groupId: 'erase',
    items: [{ id: 'eraser', label: 'Eraser Tool', shortcut: 'E', icon: <Eraser className="w-4 h-4" /> }],
  },
  {
    groupId: 'fill',
    items: [
      { id: 'paint-bucket', label: 'Paint Bucket', shortcut: 'K', icon: <PaintBucket className="w-4 h-4" /> },
      { id: 'gradient', label: 'Gradient Tool', shortcut: 'G', icon: <Sliders className="w-4 h-4" /> },
    ],
  },
  {
    groupId: 'vector',
    items: [
      { id: 'pen', label: 'Pen Path', shortcut: 'P', icon: <PenTool className="w-4 h-4" /> },
      { id: 'shape', label: 'Vector Shape', shortcut: 'U', icon: <Shapes className="w-4 h-4" /> },
    ],
  },
  {
    groupId: 'type',
    items: [{ id: 'text', label: 'Horizontal Type Tool', shortcut: 'T', icon: <Type className="w-4 h-4" /> }],
  },
  {
    groupId: 'nav',
    items: [
      { id: 'hand', label: 'Hand Pan', shortcut: 'H', icon: <Hand className="w-4 h-4" /> },
      { id: 'zoom', label: 'Zoom Tool', shortcut: 'Z', icon: <ZoomIn className="w-4 h-4" /> },
    ],
  },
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
    importImagesAsLayers,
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
    alignSelectedLayers,
    updateLayerProps,
    duplicateLayer,
    deleteLayer,
    groupSelectedLayer,
    toggleClippingMask,
    convertLayerToSmartObject,
    invertLayerMask,
    mergeDownLayer,
    flattenAllLayers,
    autoBlendLayers,
    flattenAndExportLayer,
    activeTool,
    setActiveTool,
    brushSize,
    setBrushSize,
    brushOpacity,
    setBrushOpacity,
    brushHardness,
    setBrushHardness,
    brushFlow,
    setBrushFlow,
    brushSpacing,
    setBrushSpacing,
    brushSmoothing,
    setBrushSmoothing,
    eyedropperSampleSize,
    setEyedropperSampleSize,
    cloneSampleAllLayers,
    setCloneSampleAllLayers,
    cloneAligned,
    setCloneAligned,
    penToolMode,
    setPenToolMode,
    autoSelectLayer,
    setAutoSelectLayer,
    proofProfile,
    setProofProfile,
    dodgeBurnMode,
    setDodgeBurnMode,
    brushColor,
    setBrushColor,
    backgroundColor,
    setBackgroundColor,
    swapFgBgColors,
    resetFgBgColors,
    quickMaskMode,
    setQuickMaskMode,
    shapeKindChoice,
    setShapeKindChoice,
    toolTolerance,
    setToolTolerance,
    wandContiguous,
    setWandContiguous,
    gradientType,
    setGradientType,
    clonePickMode,
    setClonePickMode,
    selectionMode,
    setSelectionMode,
    selectionFeather,
    setSelectionFeather,
    cropAspectRatio,
    setCropAspectRatio,
    zoom,
    setZoom,
    setPan,
    comparisonMode,
    setComparisonMode,
    selection,
    setSelection,
    invertActiveSelection,
    modifyActiveSelection,
    saveActiveSelectionChannel,
    copySelectionToLayer,
    cutSelectionToLayer,
    applyCropRect,
    updateTransform,
    freeTransformActive,
    setFreeTransformActive,
    isProcessingAi,
    performObjectRemoval,
    performBackgroundRemoval,
    showRulers,
    setShowRulers,
    showGrid,
    setShowGrid,
    snapToGuides,
    setSnapToGuides,
    clearCanvasGuides,
    channelVisibility,
    setChannelVisibility,
    screenMode,
    setScreenMode,
    workspaceArrangement,
    setWorkspaceArrangement,
    undo,
    redo,
    canUndo,
    canRedo,
    sampledColor,
    rightPanelTab,
    setRightPanelTab,
    secondaryRightPanelTab,
    setSecondaryRightPanelTab,
    rightPanelCollapsed,
    setRightPanelCollapsed,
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
    setNewDocModalOpen,
    setImageSizeModalOpen,
    setCanvasSizeModalOpen,
    setLiquifyModalOpen,
    setSelectAndMaskModalOpen,
    applyTemplateToDocument,
    showToast,
  } = useEditor();

  const [openMenu, setOpenMenu] = useState<MenuName | null>(null);
  const [menuAnchor, setMenuAnchor] = useState<{ left: number; top: number } | null>(null);
  const [openFlyout, setOpenFlyout] = useState<{ groupId: string; top: number } | null>(null);
  const [dynamicsAnchor, setDynamicsAnchor] = useState<{ left: number; top: number } | null>(null);
  const [brushDynamicsOpen, setBrushDynamicsOpen] = useState(false);
  const [lastToolPerGroup, setLastToolPerGroup] = useState<Record<string, ToolId>>({});
  const [twoColumnToolbar, setTwoColumnToolbar] = useState(false);
  const [activeWorkspaceName, setActiveWorkspaceName] = useState<'Essentials' | 'Photography' | 'Compositing' | 'Retouch'>('Essentials');
  const [showTemplatesDrawer, setShowTemplatesDrawer] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const placeLayerInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const handleCancelCommand = (e: Event) => {
      const detail = (e as CustomEvent<{ cancelled?: string[] }>).detail;
      if (openMenu) {
        setOpenMenu(null);
        setMenuAnchor(null);
        detail?.cancelled?.push('Menu');
      }
      if (openFlyout) {
        setOpenFlyout(null);
        detail?.cancelled?.push('Tool Flyout');
      }
      if (brushDynamicsOpen) {
        setBrushDynamicsOpen(false);
        detail?.cancelled?.push('Brush Dynamics');
      }
      if (showTemplatesDrawer) {
        setShowTemplatesDrawer(false);
        detail?.cancelled?.push('Templates');
      }
    };
    window.addEventListener('photomaster-cancel-command', handleCancelCommand);
    return () => window.removeEventListener('photomaster-cancel-command', handleCancelCommand);
  }, [brushDynamicsOpen, openFlyout, openMenu, showTemplatesDrawer]);

  useEffect(() => {
    if (!openMenu && !openFlyout && !brushDynamicsOpen && !showTemplatesDrawer) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpenMenu(null);
        setMenuAnchor(null);
        setOpenFlyout(null);
        setBrushDynamicsOpen(false);
        setShowTemplatesDrawer(false);
      }
    };
    const handleWindowClick = () => {
      setOpenMenu(null);
      setMenuAnchor(null);
      setBrushDynamicsOpen(false);
    };
    window.addEventListener('keydown', handleKey);
    window.addEventListener('click', handleWindowClick);
    return () => {
      window.removeEventListener('keydown', handleKey);
      window.removeEventListener('click', handleWindowClick);
    };
  }, [brushDynamicsOpen, openFlyout, openMenu, showTemplatesDrawer]);

  const openMenuAtButton = (menu: MenuName, btnEl: HTMLButtonElement) => {
    const rect = btnEl.getBoundingClientRect();
    const hasRect = rect.width > 0 || rect.height > 0;
    const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
    setMenuAnchor({
      left: hasRect ? Math.max(6, Math.min(rect.left, vw - 284)) : 12,
      top: hasRect ? rect.bottom + 2 : 34,
    });
    setOpenMenu(menu);
  };

  const openFlyoutForButton = (groupId: string, btnEl: HTMLButtonElement) => {
    if (openFlyout?.groupId === groupId) {
      setOpenFlyout(null);
      return;
    }
    const rect = btnEl.getBoundingClientRect();
    const hasRect = rect.width > 0 || rect.height > 0;
    const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
    const clampedTop = hasRect ? Math.max(44, Math.min(rect.top, vh - 220)) : 120;
    setOpenFlyout({ groupId, top: clampedTop });
  };

  const selectedLayer = activeDoc?.layers.find((l) => l.id === activeDoc.selectedLayerId) ?? null;

  const applyStudioWorkspacePreset = (preset: 'Essentials' | 'Photography' | 'Compositing' | 'Retouch') => {
    setActiveWorkspaceName(preset);
    setRightPanelCollapsed(false);
    setShowLeftToolbar(true);
    if (preset === 'Essentials') {
      setRightPanelTab('layers');
      setSecondaryRightPanelTab('properties');
      setShowBottomFilmstrip(false);
    } else if (preset === 'Photography') {
      setRightPanelTab('adjustments');
      setSecondaryRightPanelTab('presets');
      setShowBottomFilmstrip(true);
    } else if (preset === 'Compositing') {
      setRightPanelTab('layers');
      setSecondaryRightPanelTab('channels');
      setShowBottomFilmstrip(false);
    } else if (preset === 'Retouch') {
      setRightPanelTab('layers');
      setSecondaryRightPanelTab('history');
      setShowBottomFilmstrip(false);
      setActiveTool('healing');
    }
    showToast(`Workspace: ${preset}`);
  };

  const toggleFullscreenWindow = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  };

  const renderMenuItems = (menu: MenuName) => {
    const close = () => setOpenMenu(null);
    interface StructuredMenuItem {
      label: string;
      shortcut?: string;
      checked?: boolean;
      dividerBefore?: boolean;
      action: () => void;
    }
    const items: StructuredMenuItem[] = [];

    if (menu === 'File') {
      items.push(
        { label: 'New Blank Canvas...', shortcut: 'Ctrl+N', action: () => { setNewDocModalOpen(true); close(); } },
        { label: 'Open Image or .pmaster...', shortcut: 'Ctrl+O', action: () => { fileInputRef.current?.click(); close(); } },
        { label: 'Place Embedded / Stack Images...', action: () => { placeLayerInputRef.current?.click(); close(); } },
        { label: 'Capture from Camera...', action: () => { setCameraModalOpen(true); close(); } },
        { label: 'Batch Process Photos...', dividerBefore: true, action: () => { openBatchModal(); close(); } },
        { label: 'Browse Templates Studio...', action: () => { setShowTemplatesDrawer(true); close(); } },
        { label: 'Save Project Locally', shortcut: 'Ctrl+S', dividerBefore: true, action: () => { saveCurrentProject(); close(); } },
        { label: 'Export Photograph...', shortcut: 'Ctrl+E', action: () => { setExportModalOpen(true); close(); } },
        ...SAMPLE_PHOTOS.slice(0, 3).map((s, idx) => ({
          label: `Open Sample: ${s.name}`,
          dividerBefore: idx === 0,
          action: () => { openSamplePhoto(s.url, s.name); close(); },
        }))
      );
    } else if (menu === 'Edit') {
      items.push(
        { label: 'Undo', shortcut: 'Ctrl+Z', action: () => { undo(); close(); } },
        { label: 'Redo', shortcut: 'Ctrl+Y', action: () => { redo(); close(); } },
        { label: 'Free Transform Layer', shortcut: 'Ctrl+T', dividerBefore: true, checked: freeTransformActive, action: () => { setFreeTransformActive(!freeTransformActive); close(); } },
        { label: 'Copy Selection to Layer', shortcut: 'Ctrl+J', action: () => { copySelectionToLayer(); close(); } },
        { label: 'Cut Selection to Layer', action: () => { cutSelectionToLayer(); close(); } },
        { label: 'Swap Foreground / Background', shortcut: 'X', dividerBefore: true, action: () => { swapFgBgColors(); close(); } },
        { label: 'Reset All Edits', action: () => { resetAllEdits(); close(); } },
        { label: 'Studio Settings & Theme...', dividerBefore: true, action: () => { setSettingsModalOpen(true); close(); } }
      );
    } else if (menu === 'Image') {
      items.push(
        { label: 'Image Size...', shortcut: 'Alt+Ctrl+I', action: () => { setImageSizeModalOpen(true); close(); } },
        { label: 'Canvas Size...', shortcut: 'Alt+Ctrl+C', action: () => { setCanvasSizeModalOpen(true); close(); } },
        { label: 'Auto-Crop Composition Suggestions', dividerBefore: true, action: () => { runAutoCropAnalysis(); close(); } },
        { label: 'Auto Enhance (Natural)', action: () => { runAutoEnhance('natural'); close(); } },
        { label: 'Auto Enhance (Balanced)', action: () => { runAutoEnhance('balanced'); close(); } },
        { label: 'Auto Enhance (Vibrant)', action: () => { runAutoEnhance('vibrant'); close(); } },
        { label: 'Guided Portrait Workflow', dividerBefore: true, action: () => { setWorkflowModalType('portrait'); close(); } },
        { label: 'Guided Landscape Workflow', action: () => { setWorkflowModalType('landscape'); close(); } },
        { label: 'Guided Product Workflow', action: () => { setWorkflowModalType('product'); close(); } },
        { label: 'Guided Social Media Workflow', action: () => { setWorkflowModalType('social'); close(); } }
      );
    } else if (menu === 'Presets') {
      items.push(
        { label: 'Recommend a Preset for My Photo', action: () => { setRightPanelTab('presets'); recommendPresetsForPhoto(false); close(); } },
        { label: 'Batch Apply Preset to Gallery...', action: () => { openBatchModal(); close(); } },
        { label: 'Open Presets Panel', dividerBefore: true, action: () => { setRightPanelTab('presets'); close(); } },
        { label: 'Clear Active Preset', action: () => { applyPreset(null, 100); close(); } }
      );
    } else if (menu === 'AI Studio') {
      items.push(
        { label: 'Open AI Studio Panel', action: () => { setRightPanelTab('ai-assistant'); close(); } },
        { label: 'Batch AI Enhance Gallery...', action: () => { openBatchModal(); close(); } },
        { label: 'Recommend 5 Presets (Gemini Vision)', dividerBefore: true, action: () => { setRightPanelTab('presets'); recommendPresetsForPhoto(true); close(); } }
      );
    } else if (menu === 'Layer') {
      items.push(
        { label: 'Open Layers Panel', shortcut: 'F7', action: () => { setRightPanelCollapsed(false); setRightPanelTab('layers'); close(); } },
        { label: 'Place & Stack Images...', dividerBefore: true, action: () => { placeLayerInputRef.current?.click(); close(); } },
        { label: 'New Paint Layer', action: () => { addLayer('paint'); setRightPanelTab('layers'); close(); } },
        { label: 'New Text Layer', action: () => { addLayer('text', { textContent: 'PHOTO MASTER', textColor: '#ffffff', fontSize: 48, x: 0.5, y: 0.8 }); close(); } },
        { label: 'New Adjustment Layer', action: () => { addLayer('adjustment', { name: 'Exposure Lift', adjustmentParams: { exposure: 10 } }); close(); } },
        { label: 'Duplicate Active Layer', shortcut: 'Ctrl+J', dividerBefore: true, action: () => { if (activeDoc) duplicateLayer(activeDoc.selectedLayerId); close(); } },
        { label: 'Convert to Smart Object', action: () => { if (activeDoc) convertLayerToSmartObject(activeDoc.selectedLayerId); close(); } },
        { label: 'Create / Release Clipping Mask', action: () => { if (activeDoc) toggleClippingMask(activeDoc.selectedLayerId); close(); } },
        { label: 'Invert Layer Mask', shortcut: 'Ctrl+I', action: () => { invertLayerMask(); close(); } },
        { label: 'Group Active Layer', shortcut: 'Ctrl+G', action: () => { groupSelectedLayer(); close(); } },
        { label: 'Merge Down', shortcut: 'Ctrl+E', dividerBefore: true, action: () => { if (activeDoc) mergeDownLayer(activeDoc.selectedLayerId); close(); } },
        { label: 'Flatten Image', action: () => { flattenAllLayers(); close(); } },
        { label: 'Auto-Blend Stacked Layers', action: () => { autoBlendLayers(); setRightPanelTab('layers'); close(); } },
        { label: 'Flatten and Export Layer (PNG)', action: () => { if (activeDoc) flattenAndExportLayer(activeDoc.selectedLayerId); close(); } },
        { label: 'Delete Active Layer', dividerBefore: true, action: () => { if (activeDoc) deleteLayer(activeDoc.selectedLayerId); close(); } }
      );
    } else if (menu === 'Select') {
      items.push(
        { label: 'All Canvas', shortcut: 'Ctrl+A', action: () => { setSelection({ x: 0, y: 0, width: 1, height: 1, shape: 'rect' }); close(); } },
        { label: 'Deselect', shortcut: 'Ctrl+D', action: () => { setSelection(null); close(); } },
        { label: 'Inverse Selection', shortcut: 'Ctrl+Shift+I', action: () => { invertActiveSelection(); close(); } },
        { label: 'Select & Mask...', shortcut: 'Alt+Ctrl+R', dividerBefore: true, action: () => { setSelectAndMaskModalOpen(true); close(); } },
        { label: 'Modify: Expand +8px', dividerBefore: true, action: () => { modifyActiveSelection(8); close(); } },
        { label: 'Modify: Contract -8px', action: () => { modifyActiveSelection(-8); close(); } },
        { label: 'Save Selection to Alpha Channel...', dividerBefore: true, action: () => { saveActiveSelectionChannel(); setRightPanelTab('channels'); close(); } },
        { label: 'Quick Mask Mode', shortcut: 'Q', checked: quickMaskMode, action: () => { setQuickMaskMode(!quickMaskMode); close(); } }
      );
    } else if (menu === 'Filter') {
      items.push(
        { label: 'Liquify Warp Studio...', shortcut: 'Shift+Ctrl+X', action: () => { setLiquifyModalOpen(true); close(); } },
        { label: 'High Pass Detail (18)', dividerBefore: true, action: () => { updateManualAdjustment('creative', { blur: 0, blurType: 'gaussian', glow: 0, halftone: 0, duotone: false, duotoneShadow: '#000', duotoneHighlight: '#fff', posterize: 0, sketch: 0, watercolor: 0, highPass: 18 }); setRightPanelTab('adjustments'); close(); } },
        { label: 'Gaussian Blur', action: () => { updateManualAdjustment('creative', { blur: 4, blurType: 'gaussian', glow: 0, halftone: 0, duotone: false, duotoneShadow: '#000', duotoneHighlight: '#fff', posterize: 0, sketch: 0, watercolor: 0, highPass: 0 }); setRightPanelTab('adjustments'); close(); } },
        { label: 'Motion Blur', action: () => { updateManualAdjustment('creative', { blur: 6, blurType: 'motion', glow: 0, halftone: 0, duotone: false, duotoneShadow: '#000', duotoneHighlight: '#fff', posterize: 0, sketch: 0, watercolor: 0, highPass: 0 }); setRightPanelTab('adjustments'); close(); } },
        { label: 'Lens Blur (Bokeh)', action: () => { updateManualAdjustment('creative', { blur: 5, blurType: 'lens', glow: 0, halftone: 0, duotone: false, duotoneShadow: '#000', duotoneHighlight: '#fff', posterize: 0, sketch: 0, watercolor: 0, highPass: 0 }); setRightPanelTab('adjustments'); close(); } },
        { label: 'Dreamy Glow', dividerBefore: true, action: () => { applyPreset('cre-dreamy-glow', 85); close(); } },
        { label: 'Pencil Sketch', action: () => { updateManualAdjustment('creative', { blur: 0, blurType: 'gaussian', glow: 0, halftone: 0, duotone: false, duotoneShadow: '#000', duotoneHighlight: '#fff', posterize: 0, sketch: 85, watercolor: 0, highPass: 0 }); setRightPanelTab('adjustments'); close(); } }
      );
    } else if (menu === 'View') {
      items.push(
        { label: 'Zoom In', shortcut: 'Ctrl++', action: () => { setZoom(Math.min(4, zoom + 0.25)); close(); } },
        { label: 'Zoom Out', shortcut: 'Ctrl+-', action: () => { setZoom(Math.max(0.25, zoom - 0.25)); close(); } },
        { label: 'Fit / 100% Actual Pixels', shortcut: 'Ctrl+0', action: () => { setZoom(1); setPan({ x: 0, y: 0 }); close(); } },
        { label: 'Rulers & Guides', shortcut: 'Ctrl+R', dividerBefore: true, checked: showRulers, action: () => { setShowRulers(!showRulers); close(); } },
        { label: 'Pixel / Layout Grid', checked: showGrid, action: () => { setShowGrid(!showGrid); close(); } },
        { label: 'Smart Guides Snapping', checked: snapToGuides, action: () => { setSnapToGuides(!snapToGuides); close(); } },
        { label: 'Clear All Canvas Guides', action: () => { clearCanvasGuides(); close(); } },
        { label: 'Soft Proof: sRGB (Web Standard)', dividerBefore: true, checked: proofProfile === 'srgb', action: () => { setProofProfile('srgb'); close(); } },
        { label: 'Soft Proof: Display P3', checked: proofProfile === 'display-p3', action: () => { setProofProfile('display-p3'); close(); } },
        { label: 'Soft Proof: CMYK Press Sim', checked: proofProfile === 'cmyk-sim', action: () => { setProofProfile('cmyk-sim'); close(); } },
        { label: 'Channels: Show All RGB', dividerBefore: true, action: () => { setChannelVisibility({ r: true, g: true, b: true }); close(); } },
        { label: 'Channels: Solo Red / Green / Blue', action: () => { setChannelVisibility({ r: !channelVisibility.r || (channelVisibility.r && channelVisibility.g), g: false, b: false }); setRightPanelTab('channels'); close(); } },
        { label: '2-Up Vertical Canvas Split', dividerBefore: true, checked: workspaceArrangement === 'split-vertical', action: () => { setWorkspaceArrangement(workspaceArrangement === 'single' ? 'split-vertical' : 'single'); close(); } },
        { label: `Cycle Screen Mode (${screenMode})`, shortcut: 'Shift+S', action: () => { setScreenMode(screenMode === 'standard' ? 'fullscreen-menus' : screenMode === 'fullscreen-menus' ? 'fullscreen' : 'standard'); close(); } },
        { label: 'Split Before/After', dividerBefore: true, checked: comparisonMode === 'split', action: () => { setComparisonMode('split'); close(); } },
        { label: 'Side-by-Side Comparison', checked: comparisonMode === 'side-by-side', action: () => { setComparisonMode('side-by-side'); close(); } }
      );
    } else if (menu === 'Window') {
      items.push(
        { label: 'Tools Dock', checked: showLeftToolbar, action: () => { setShowLeftToolbar(!showLeftToolbar); close(); } },
        { label: 'Preset Filmstrip', checked: showBottomFilmstrip, action: () => { setShowBottomFilmstrip(!showBottomFilmstrip); close(); } },
        { label: 'Right Studio Dock', checked: !rightPanelCollapsed, action: () => { setRightPanelCollapsed(!rightPanelCollapsed); close(); } },
        { label: 'Split Dock Pane', checked: Boolean(secondaryRightPanelTab), action: () => { setSecondaryRightPanelTab(secondaryRightPanelTab ? null : 'channels'); close(); } },
        { label: 'Layers', dividerBefore: true, checked: rightPanelTab === 'layers', action: () => { setRightPanelCollapsed(false); setRightPanelTab('layers'); close(); } },
        { label: 'Adjustments', checked: rightPanelTab === 'adjustments', action: () => { setRightPanelCollapsed(false); setRightPanelTab('adjustments'); close(); } },
        { label: 'Channels', checked: rightPanelTab === 'channels', action: () => { setRightPanelCollapsed(false); setRightPanelTab('channels'); close(); } },
        { label: 'Paths', checked: rightPanelTab === 'paths', action: () => { setRightPanelCollapsed(false); setRightPanelTab('paths'); close(); } },
        { label: 'Actions', checked: rightPanelTab === 'actions', action: () => { setRightPanelCollapsed(false); setRightPanelTab('actions'); close(); } },
        ...savedLayouts.map((l, idx) => ({
          label: `Workspace: ${l.name}`,
          dividerBefore: idx === 0,
          action: () => { loadWorkspaceLayout(l.name); close(); },
        })),
        {
          label: 'Save Current Layout...',
          dividerBefore: true,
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
        { label: 'Keyboard Shortcuts', shortcut: '?', action: () => { setShortcutsModalOpen(true); close(); } },
        { label: 'Switch to Android Touch Preview', dividerBefore: true, action: () => { setPlatformMode('android'); close(); } },
        { label: 'About PHOTO MASTER 1.0', action: () => { setAboutModalOpen(true); close(); } }
      );
    }

    return (
      <div
        role="menu"
        aria-label={`${menu} menu`}
        style={
          menuAnchor
            ? { left: `${menuAnchor.left}px`, top: `${menuAnchor.top}px` }
            : { left: '12px', top: '34px' }
        }
        onClick={(e) => e.stopPropagation()}
        className="fixed w-[272px] rounded-sm bg-white dark:bg-[#232326] border border-zinc-200 dark:border-[#3d3d43] shadow-2xl py-1 z-[120] max-h-[78vh] overflow-y-auto"
      >
        {items.map((item) => (
          <React.Fragment key={item.label}>
            {item.dividerBefore && (
              <div className="my-1 border-t border-zinc-200 dark:border-[#36363c]" />
            )}
            <button
              role="menuitem"
              type="button"
              onClick={item.action}
              className="w-full text-left px-2.5 py-1.5 text-[11px] text-zinc-700 dark:text-zinc-200 hover:bg-sky-500 hover:text-white transition-colors flex items-center justify-between gap-3"
            >
              <span className="flex items-center gap-1.5 min-w-0">
                <span className="w-3.5 shrink-0 flex items-center justify-center">
                  {item.checked && <Check className="w-3 h-3" />}
                </span>
                <span className="truncate">{item.label}</span>
              </span>
              {item.shortcut && (
                <span className="font-mono-nums text-[10px] opacity-65 shrink-0">
                  {item.shortcut}
                </span>
              )}
            </button>
          </React.Fragment>
        ))}
      </div>
    );
  };

  return (
    <div
      className="h-screen w-screen flex flex-col overflow-hidden bg-zinc-200 dark:bg-[#19191b] text-zinc-900 dark:text-zinc-100"
      onClick={() => {
        if (openMenu) {
          setOpenMenu(null);
          setMenuAnchor(null);
        }
        if (openFlyout) setOpenFlyout(null);
        if (brushDynamicsOpen) setBrushDynamicsOpen(false);
      }}
    >
      {/* 1. UNIFIED PHOTOSHOP APPLICATION & MENU BAR */}
      <nav
        onClick={(e) => e.stopPropagation()}
        className="h-8 px-2.5 flex items-center justify-between border-b border-zinc-300 dark:border-[#35353a] bg-white dark:bg-[#232326] text-xs shrink-0 select-none relative z-50"
      >
        <div className="flex items-center gap-1.5 min-w-0">
          <div className="flex items-center gap-1.5 pr-2 mr-1 border-r border-zinc-300 dark:border-[#3b3b40] shrink-0">
            <img
              src={BRAND_EMBLEM_URL}
              alt="PHOTO MASTER"
              className="w-4 h-4 rounded-xs object-cover"
            />
            <span className="font-display font-bold text-[11px] tracking-wider hidden sm:inline whitespace-nowrap">
              Ps
            </span>
          </div>

          <div className="flex items-center gap-0.5 overflow-x-auto">
            {(
              ['File', 'Edit', 'Image', 'Layer', 'Select', 'Filter', 'Presets', 'AI Studio', 'View', 'Window', 'Help'] as MenuName[]
            ).map((menu) => (
              <button
                key={menu}
                type="button"
                aria-expanded={openMenu === menu}
                onClick={(e) => {
                  e.stopPropagation();
                  if (openMenu === menu) {
                    setOpenMenu(null);
                    setMenuAnchor(null);
                  } else {
                    openMenuAtButton(menu, e.currentTarget);
                  }
                }}
                onMouseEnter={(e) => {
                  if (openMenu && openMenu !== menu) {
                    openMenuAtButton(menu, e.currentTarget);
                  }
                }}
                className={`px-2 py-1 rounded-xs text-[11px] whitespace-nowrap transition-colors shrink-0 ${
                  openMenu === menu
                    ? 'bg-sky-500 text-white font-medium'
                    : 'text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-[#343439]'
                }`}
              >
                {menu}
              </button>
            ))}
          </div>
          {openMenu && renderMenuItems(openMenu)}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <div className="hidden lg:flex items-center gap-2 pr-2 border-r border-zinc-300 dark:border-[#3b3b40] text-[11px] text-zinc-500 dark:text-zinc-400">
            <button
              onClick={() => setShowTemplatesDrawer((v) => !v)}
              className="hover:text-sky-500 whitespace-nowrap"
            >
              Templates
            </button>
            <button
              onClick={() => setWorkflowModalType('portrait')}
              className="hover:text-sky-500 whitespace-nowrap"
            >
              Workflows
            </button>
          </div>

          {/* Photoshop Workspace Switcher */}
          <select
            aria-label="Workspace Preset"
            value={activeWorkspaceName}
            onChange={(e) =>
              applyStudioWorkspacePreset(
                e.target.value as 'Essentials' | 'Photography' | 'Compositing' | 'Retouch'
              )
            }
            title="Switch Photoshop Workspace Layout"
            className="px-1.5 py-0.5 rounded-xs bg-zinc-100 dark:bg-[#19191b] border border-zinc-300 dark:border-[#3d3d43] text-[11px] font-medium text-zinc-700 dark:text-zinc-200 focus:outline-none"
          >
            <option value="Essentials">Workspace: Essentials</option>
            <option value="Photography">Workspace: Photography</option>
            <option value="Compositing">Workspace: Compositing</option>
            <option value="Retouch">Workspace: Retouch</option>
          </select>

          <button
            onClick={() => setPlatformMode('android')}
            title="Preview Android Touch UI"
            className="p-1 rounded-xs text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-200 dark:hover:bg-[#343439]"
          >
            <Smartphone className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={toggleTheme}
            title="Toggle Light/Dark Theme"
            className="p-1 rounded-xs text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-200 dark:hover:bg-[#343439]"
          >
            {resolvedTheme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
          </button>
          <button
            onClick={() => setSettingsModalOpen(true)}
            title="Studio Settings & System Theme"
            className="p-1 rounded-xs text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-200 dark:hover:bg-[#343439]"
          >
            <Settings className="w-3.5 h-3.5" />
          </button>
          <div className="flex items-center pl-1 border-l border-zinc-300 dark:border-[#3b3b40] gap-0.5">
            <button
              onClick={() => setShowBottomFilmstrip(!showBottomFilmstrip)}
              title="Toggle Preset Filmstrip"
              className="p-1 rounded-xs hover:bg-zinc-200 dark:hover:bg-[#343439] text-zinc-500"
            >
              <Minus className="w-3 h-3" />
            </button>
            <button
              onClick={toggleFullscreenWindow}
              title="Maximize / Fullscreen"
              className="p-1 rounded-xs hover:bg-zinc-200 dark:hover:bg-[#343439] text-zinc-500"
            >
              <Maximize2 className="w-3 h-3" />
            </button>
            <button
              onClick={() => activeDoc && closeDocument(activeDoc.id)}
              title="Close Active Document"
              className="p-1 rounded-xs hover:bg-rose-500 hover:text-white text-zinc-500"
            >
              <X className="w-3 h-3" />
            </button>
          </div>
        </div>
      </nav>

      {/* 2. PHOTOSHOP TOOL OPTIONS BAR */}
      {screenMode !== 'fullscreen' && (
        <div className="h-9 px-3 flex items-center justify-between gap-3 border-b border-zinc-300 dark:border-[#35353a] bg-zinc-50 dark:bg-[#2a2a2e] shrink-0 overflow-x-auto select-none">
          {/* Context-Sensitive Tool Options */}
          <div className="flex items-center gap-2.5 text-xs min-w-0">
            <span className="px-2 py-0.5 rounded-xs bg-zinc-200/80 dark:bg-[#19191b] border border-zinc-300 dark:border-[#3c3c42] font-semibold text-sky-600 dark:text-sky-400 text-[11px] capitalize whitespace-nowrap">
              {freeTransformActive ? 'Free Transform' : activeTool.replace('-', ' ')}
            </span>

            {freeTransformActive && selectedLayer && (
              <div className="flex items-center gap-2 bg-amber-500/10 border border-amber-500/30 rounded-md px-2 py-0.5">
                <label className="flex items-center gap-1 text-[11px]">
                  Rot°
                  <input
                    type="number"
                    min={-180}
                    max={180}
                    value={Math.round(selectedLayer.rotation ?? 0)}
                    onChange={(e) =>
                      updateLayerProps(selectedLayer.id, { rotation: Number(e.target.value) || 0 }, false)
                    }
                    className="w-12 px-1 py-0.5 rounded bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 font-mono-nums text-[11px]"
                  />
                </label>
                <button
                  type="button"
                  onClick={() => setFreeTransformActive(false)}
                  className="px-2 py-0.5 rounded bg-amber-500 text-zinc-950 font-semibold text-[11px]"
                >
                  Apply
                </button>
              </div>
            )}

            {(activeTool === 'brush' ||
              activeTool === 'pencil' ||
              activeTool === 'eraser' ||
              activeTool === 'healing' ||
              activeTool === 'retouch' ||
              activeTool === 'sharpen' ||
              activeTool === 'smudge' ||
              activeTool === 'dodge-burn' ||
              activeTool === 'clone-stamp' ||
              activeTool === 'gradient' ||
              activeTool === 'pen') && (
              <div className="flex items-center gap-2.5">
                {activeTool !== 'gradient' && (
                  <label className="flex items-center gap-1.5 text-[11px] text-zinc-500">
                    Size
                    <input
                      type="range"
                      min={2}
                      max={100}
                      value={brushSize}
                      onChange={(e) => setBrushSize(Number(e.target.value))}
                      className="w-16 studio-slider"
                    />
                    <span className="font-mono-nums w-5">{brushSize}</span>
                  </label>
                )}
                <label className="flex items-center gap-1.5 text-[11px] text-zinc-500">
                  Opacity
                  <input
                    type="range"
                    min={10}
                    max={100}
                    value={brushOpacity}
                    onChange={(e) => setBrushOpacity(Number(e.target.value))}
                    className="w-14 studio-slider"
                  />
                  <span className="font-mono-nums w-7">{brushOpacity}%</span>
                </label>
                {(activeTool === 'brush' || activeTool === 'eraser') && (
                  <>
                    <label className="flex items-center gap-1 text-[11px] text-zinc-500 hidden xl:flex">
                      Hard
                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={brushHardness}
                        onChange={(e) => setBrushHardness(Number(e.target.value))}
                        className="w-12 studio-slider"
                      />
                      <span className="font-mono-nums w-7">{brushHardness}%</span>
                    </label>
                    <label className="flex items-center gap-1 text-[11px] text-zinc-500 hidden 2xl:flex">
                      Flow
                      <input
                        type="range"
                        min={10}
                        max={100}
                        value={brushFlow}
                        onChange={(e) => setBrushFlow(Number(e.target.value))}
                        className="w-12 studio-slider"
                      />
                      <span className="font-mono-nums w-7">{brushFlow}%</span>
                    </label>
                  </>
                )}
                {activeTool !== 'gradient' && activeTool !== 'pen' && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      const rect = e.currentTarget.getBoundingClientRect();
                      const hasRect = rect.width > 0 || rect.height > 0;
                      const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
                      setDynamicsAnchor({
                        left: hasRect ? Math.max(8, Math.min(rect.left, vw - 250)) : 220,
                        top: hasRect ? rect.bottom + 4 : 68,
                      });
                      setBrushDynamicsOpen((v) => !v);
                    }}
                    title="Brush Hardness, Flow, Spacing & Smoothing Dynamics"
                    className={`px-2 py-0.5 rounded text-[11px] font-medium flex items-center gap-1 whitespace-nowrap ${
                      brushDynamicsOpen
                        ? 'bg-sky-500 text-white'
                        : 'bg-zinc-200/80 dark:bg-[#323237] hover:bg-zinc-300 dark:hover:bg-[#3d3d44] text-zinc-700 dark:text-zinc-200'
                    }`}
                  >
                    <SlidersHorizontal className="w-3 h-3" /> Dynamics
                  </button>
                )}
                {activeTool === 'pen' && (
                  <div className="flex items-center gap-1">
                    {(['path', 'shape'] as const).map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setPenToolMode(m)}
                        className={`px-2 py-0.5 rounded text-[11px] capitalize ${
                          penToolMode === m
                            ? 'bg-amber-500 text-zinc-950 font-semibold'
                            : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-500'
                        }`}
                      >
                        {m}
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => window.dispatchEvent(new CustomEvent('photomaster-commit-pen'))}
                      className="px-2 py-0.5 rounded bg-sky-500/20 hover:bg-sky-500 hover:text-white text-sky-600 dark:text-sky-400 text-[11px] font-medium whitespace-nowrap"
                    >
                      Commit Path
                    </button>
                  </div>
                )}
                {activeTool === 'dodge-burn' && (
                  <div className="flex items-center gap-1">
                    {(['dodge', 'burn', 'sponge'] as const).map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setDodgeBurnMode(m)}
                        className={`px-2 py-0.5 rounded text-[11px] capitalize ${
                          dodgeBurnMode === m
                            ? 'bg-amber-500 text-zinc-950 font-semibold'
                            : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-500'
                        }`}
                      >
                        {m}
                      </button>
                    ))}
                  </div>
                )}
                {activeTool !== 'eraser' &&
                  activeTool !== 'clone-stamp' &&
                  activeTool !== 'healing' &&
                  activeTool !== 'retouch' &&
                  activeTool !== 'sharpen' &&
                  activeTool !== 'smudge' &&
                  activeTool !== 'dodge-burn' && (
                    <input
                      type="color"
                      value={brushColor}
                      onChange={(e) => setBrushColor(e.target.value)}
                      title="Stroke Color"
                      className="w-5 h-5 rounded cursor-pointer bg-transparent"
                    />
                  )}
                {activeTool === 'gradient' && (
                  <div className="flex items-center gap-1">
                    {(['linear', 'radial'] as const).map((gKind) => (
                      <button
                        key={gKind}
                        type="button"
                        onClick={() => setGradientType(gKind)}
                        className={`px-2 py-0.5 rounded text-[11px] capitalize ${
                          gradientType === gKind
                            ? 'bg-amber-500 text-zinc-950 font-semibold'
                            : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-500'
                        }`}
                      >
                        {gKind}
                      </button>
                    ))}
                  </div>
                )}
                {(activeTool === 'clone-stamp' || activeTool === 'healing') && (
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setClonePickMode(!clonePickMode)}
                      title="Click canvas to pick source pixel (or hold Alt+Click)"
                      className={`px-2 py-0.5 rounded text-[11px] font-medium whitespace-nowrap ${
                        clonePickMode
                          ? 'bg-amber-500 text-zinc-950 font-semibold'
                          : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100'
                      }`}
                    >
                      {clonePickMode ? 'Click Source...' : 'Set Source (Alt+Click)'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setCloneAligned(!cloneAligned)}
                      title="Maintain relative sampling offset across strokes"
                      className={`px-2 py-0.5 rounded text-[11px] font-medium whitespace-nowrap ${
                        cloneAligned
                          ? 'bg-sky-500 text-white font-semibold'
                          : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-500'
                      }`}
                    >
                      Aligned
                    </button>
                    <button
                      type="button"
                      onClick={() => setCloneSampleAllLayers(!cloneSampleAllLayers)}
                      title="Sample pixels from composite vs active layer"
                      className="px-2 py-0.5 rounded bg-zinc-200/80 dark:bg-[#323237] text-[11px] font-medium whitespace-nowrap"
                    >
                      Sample: {cloneSampleAllLayers ? 'All Layers' : 'Current'}
                    </button>
                  </div>
                )}
              </div>
            )}

            {(activeTool === 'marquee' ||
              activeTool === 'elliptical-marquee' ||
              activeTool === 'lasso' ||
              activeTool === 'polygonal-lasso' ||
              activeTool === 'magic-wand') && (
              <div className="flex items-center gap-2">
                <div className="flex items-center gap-0.5 bg-zinc-100 dark:bg-zinc-800 p-0.5 rounded">
                  {([
                    ['new', 'New'],
                    ['add', 'Add'],
                    ['subtract', 'Sub'],
                    ['intersect', 'Int'],
                  ] as Array<[SelectionCombineMode, string]>).map(([m, label]) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setSelectionMode(m)}
                      className={`px-1.5 py-0.5 rounded text-[10px] font-medium ${
                        selectionMode === m
                          ? 'bg-amber-500 text-zinc-950 font-semibold'
                          : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <label className="flex items-center gap-1 text-[11px] text-zinc-500">
                  Feather
                  <input
                    type="range"
                    min={0}
                    max={40}
                    value={selectionFeather}
                    onChange={(e) => setSelectionFeather(Number(e.target.value))}
                    className="w-12 studio-slider"
                  />
                  <span className="font-mono-nums w-6">{selectionFeather}px</span>
                </label>
                {activeTool === 'polygonal-lasso' && (
                  <button
                    type="button"
                    onClick={() => window.dispatchEvent(new CustomEvent('photomaster-commit-polygon'))}
                    className="px-1.5 py-0.5 rounded bg-sky-500/20 hover:bg-sky-500 hover:text-white text-sky-600 dark:text-sky-400 text-[10px] font-medium whitespace-nowrap"
                  >
                    Close Polygon
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setSelectAndMaskModalOpen(true)}
                  className="px-2 py-0.5 rounded bg-zinc-200/80 dark:bg-[#323237] hover:bg-sky-500 hover:text-white text-[10px] font-medium whitespace-nowrap"
                >
                  Select & Mask...
                </button>
                <button
                  type="button"
                  onClick={() => setSelection({ x: 0, y: 0, width: 1, height: 1, shape: 'rect' })}
                  className="px-1.5 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-[10px] font-medium whitespace-nowrap"
                >
                  All
                </button>
                {selection && (
                  <>
                    <button
                      type="button"
                      onClick={() => invertActiveSelection()}
                      className="px-1.5 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-[10px] font-medium whitespace-nowrap"
                    >
                      Inverse
                    </button>
                    <button
                      type="button"
                      onClick={() => copySelectionToLayer()}
                      className="px-1.5 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 hover:bg-sky-500 hover:text-white text-[10px] font-medium whitespace-nowrap"
                    >
                      To Layer
                    </button>
                    <button
                      type="button"
                      onClick={() => performObjectRemoval()}
                      className="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-500 hover:bg-amber-500 hover:text-zinc-950 text-[10px] font-medium whitespace-nowrap"
                    >
                      Remove Obj
                    </button>
                    <button
                      type="button"
                      onClick={() => saveActiveSelectionChannel()}
                      className="px-2 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 hover:bg-amber-500 hover:text-zinc-950 text-[10px] font-medium whitespace-nowrap"
                    >
                      Save Channel
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelection(null)}
                      className="px-1.5 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 hover:bg-rose-500 hover:text-white text-[10px] font-medium whitespace-nowrap"
                    >
                      Deselect
                    </button>
                  </>
                )}
              </div>
            )}

            {(activeTool === 'magic-wand' || activeTool === 'paint-bucket') && (
              <div className="flex items-center gap-2">
                <label className="flex items-center gap-1.5 text-[11px] text-zinc-500">
                  Tolerance
                  <input
                    type="range"
                    min={5}
                    max={100}
                    value={toolTolerance}
                    onChange={(e) => setToolTolerance(Number(e.target.value))}
                    className="w-16 studio-slider"
                  />
                  <span className="font-mono-nums w-6">{toolTolerance}</span>
                </label>
                <button
                  type="button"
                  onClick={() => setWandContiguous(!wandContiguous)}
                  className={`px-2 py-0.5 rounded text-[11px] font-medium whitespace-nowrap ${
                    wandContiguous
                      ? 'bg-amber-500 text-zinc-950 font-semibold'
                      : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-500'
                  }`}
                >
                  {wandContiguous ? 'Contiguous' : 'All Color'}
                </button>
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
              <div className="flex items-center gap-1.5">
                {(['rounded', 'rectangle', 'circle', 'badge', 'line'] as const).map((kind) => (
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
              <div className="flex items-center gap-1.5">
                {selectedLayer?.type === 'text' ? (
                  <>
                    <input
                      type="text"
                      value={selectedLayer.textContent ?? ''}
                      onChange={(e) => updateLayerProps(selectedLayer.id, { textContent: e.target.value }, false)}
                      placeholder="Edit text..."
                      className="w-24 px-2 py-0.5 rounded text-[11px] bg-zinc-100 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700"
                    />
                    <select
                      value={selectedLayer.fontFamily ?? 'Plus Jakarta Sans'}
                      onChange={(e) => updateLayerProps(selectedLayer.id, { fontFamily: e.target.value }, true)}
                      className="px-1.5 py-0.5 rounded text-[11px] bg-zinc-100 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700"
                    >
                      <option value="Plus Jakarta Sans">Plus Jakarta Sans</option>
                      <option value="DM Sans">DM Sans</option>
                      <option value="Outfit">Outfit</option>
                      <option value="Bricolage Grotesque">Bricolage</option>
                      <option value="Georgia">Georgia Serif</option>
                      <option value="Courier New">Courier Mono</option>
                      <option value="Impact">Impact</option>
                      <option value="JetBrains Mono">JetBrains Mono</option>
                    </select>
                    <input
                      type="number"
                      min={12}
                      max={240}
                      value={selectedLayer.fontSize ?? 48}
                      onChange={(e) => updateLayerProps(selectedLayer.id, { fontSize: Number(e.target.value) || 48 }, false)}
                      title="Font Size"
                      className="w-11 px-1 py-0.5 rounded text-[11px] font-mono-nums bg-zinc-100 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        updateLayerProps(
                          selectedLayer.id,
                          { fontWeight: selectedLayer.fontWeight === 'normal' ? 'bold' : 'normal' },
                          true
                        )
                      }
                      title="Toggle Bold"
                      className={`p-1 rounded ${
                        selectedLayer.fontWeight !== 'normal'
                          ? 'bg-amber-500 text-zinc-950'
                          : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-500'
                      }`}
                    >
                      <Bold className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        updateLayerProps(
                          selectedLayer.id,
                          { fontStyle: selectedLayer.fontStyle === 'italic' ? 'normal' : 'italic' },
                          true
                        )
                      }
                      title="Toggle Italic"
                      className={`p-1 rounded ${
                        selectedLayer.fontStyle === 'italic'
                          ? 'bg-amber-500 text-zinc-950'
                          : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-500'
                      }`}
                    >
                      <Italic className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        updateLayerProps(
                          selectedLayer.id,
                          { textDecoration: selectedLayer.textDecoration === 'underline' ? 'none' : 'underline' },
                          true
                        )
                      }
                      title="Toggle Underline"
                      className={`p-1 rounded ${
                        selectedLayer.textDecoration === 'underline'
                          ? 'bg-amber-500 text-zinc-950'
                          : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-500'
                      }`}
                    >
                      <Underline className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        updateLayerProps(
                          selectedLayer.id,
                          { textTransform: selectedLayer.textTransform === 'uppercase' ? 'none' : 'uppercase' },
                          true
                        )
                      }
                      title="All Caps"
                      className={`px-1 py-0.5 rounded text-[10px] font-bold ${
                        selectedLayer.textTransform === 'uppercase'
                          ? 'bg-amber-500 text-zinc-950'
                          : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-500'
                      }`}
                    >
                      TT
                    </button>
                    <label className="hidden xl:flex items-center gap-1 text-[10px] text-zinc-500" title="Tracking">
                      Track
                      <input
                        type="number"
                        min={-10}
                        max={40}
                        value={selectedLayer.letterSpacing ?? 0}
                        onChange={(e) => updateLayerProps(selectedLayer.id, { letterSpacing: Number(e.target.value) || 0 }, false)}
                        className="w-10 px-1 py-0.5 rounded font-mono-nums bg-zinc-100 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700"
                      />
                    </label>
                    {(['left', 'center', 'right'] as const).map((align) => (
                      <button
                        key={align}
                        type="button"
                        onClick={() => updateLayerProps(selectedLayer.id, { textAlign: align }, true)}
                        title={`Align ${align}`}
                        className={`p-1 rounded ${
                          (selectedLayer.textAlign ?? 'center') === align
                            ? 'bg-amber-500 text-zinc-950'
                            : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-500'
                        }`}
                      >
                        {align === 'left' ? (
                          <AlignLeft className="w-3 h-3" />
                        ) : align === 'center' ? (
                          <AlignCenter className="w-3 h-3" />
                        ) : (
                          <AlignRight className="w-3 h-3" />
                        )}
                      </button>
                    ))}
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
                    Click canvas to place text · Double-click text layer to edit inline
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

            {activeTool === 'move' && (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setAutoSelectLayer(!autoSelectLayer)}
                  title="Auto-Select clicked layer on canvas"
                  className={`px-2 py-0.5 rounded text-[11px] font-medium whitespace-nowrap ${
                    autoSelectLayer
                      ? 'bg-amber-500 text-zinc-950 font-semibold'
                      : 'bg-zinc-200/80 dark:bg-[#323237] text-zinc-600 dark:text-zinc-300'
                  }`}
                >
                  Auto-Select
                </button>
                <button
                  type="button"
                  onClick={() => setFreeTransformActive(!freeTransformActive)}
                  className={`px-2 py-0.5 rounded text-[11px] font-medium whitespace-nowrap ${
                    freeTransformActive
                      ? 'bg-sky-500 text-white font-semibold'
                      : 'bg-zinc-200/80 dark:bg-[#323237] hover:bg-zinc-300 dark:hover:bg-[#3d3d44] text-zinc-700 dark:text-zinc-200'
                  }`}
                >
                  Free Transform
                </button>
                <div className="flex items-center gap-0.5 pl-1 border-l border-zinc-300 dark:border-[#3e3e44]">
                  {([
                    ['left', 'L', 'Align Left Edges'],
                    ['center-h', 'CH', 'Align Horizontal Centers'],
                    ['right', 'R', 'Align Right Edges'],
                    ['top', 'T', 'Align Top Edges'],
                    ['center-v', 'CV', 'Align Vertical Centers'],
                    ['bottom', 'B', 'Align Bottom Edges'],
                    ['dist-h', 'DH', 'Distribute Horizontally'],
                    ['dist-v', 'DV', 'Distribute Vertically'],
                  ] as Array<[AlignLayerMode, string, string]>).map(([mode, shortLabel, tip]) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => alignSelectedLayers(mode)}
                      aria-label={tip}
                      title={tip}
                      className="px-1.5 py-0.5 rounded-xs bg-zinc-200/80 dark:bg-[#323237] hover:bg-sky-500 hover:text-white text-[10px] font-mono-nums font-semibold"
                    >
                      {shortLabel}
                    </button>
                  ))}
                </div>
                {selectedLayer && (
                  <>
                    <div className="hidden 2xl:flex items-center gap-1 pl-1 border-l border-zinc-300 dark:border-[#3e3e44] text-[10px] font-mono-nums text-zinc-500">
                      <span>X</span>
                      <input
                        type="number"
                        aria-label="Layer X Percent"
                        value={Math.round((selectedLayer.x ?? 0.5) * 100)}
                        onChange={(e) => updateLayerProps(selectedLayer.id, { x: (Number(e.target.value) || 0) / 100 }, false)}
                        className="w-10 px-1 py-0.5 rounded bg-white dark:bg-zinc-800 border border-zinc-300 dark:border-zinc-700 text-zinc-800 dark:text-zinc-100"
                      />
                      <span>Y</span>
                      <input
                        type="number"
                        aria-label="Layer Y Percent"
                        value={Math.round((selectedLayer.y ?? 0.5) * 100)}
                        onChange={(e) => updateLayerProps(selectedLayer.id, { y: (Number(e.target.value) || 0) / 100 }, false)}
                        className="w-10 px-1 py-0.5 rounded bg-white dark:bg-zinc-800 border border-zinc-300 dark:border-zinc-700 text-zinc-800 dark:text-zinc-100"
                      />
                      {selectedLayer.type !== 'text' && (
                        <>
                          <span>W</span>
                          <input
                            type="number"
                            aria-label="Layer Width Percent"
                            value={Math.round((selectedLayer.width ?? 0.3) * 100)}
                            onChange={(e) => updateLayerProps(selectedLayer.id, { width: Math.max(0.04, (Number(e.target.value) || 10) / 100) }, false)}
                            className="w-10 px-1 py-0.5 rounded bg-white dark:bg-zinc-800 border border-zinc-300 dark:border-zinc-700 text-zinc-800 dark:text-zinc-100"
                          />
                          <span>H</span>
                          <input
                            type="number"
                            aria-label="Layer Height Percent"
                            value={Math.round((selectedLayer.height ?? 0.3) * 100)}
                            onChange={(e) => updateLayerProps(selectedLayer.id, { height: Math.max(0.04, (Number(e.target.value) || 10) / 100) }, false)}
                            className="w-10 px-1 py-0.5 rounded bg-white dark:bg-zinc-800 border border-zinc-300 dark:border-zinc-700 text-zinc-800 dark:text-zinc-100"
                          />
                        </>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => duplicateLayer(selectedLayer.id)}
                      className="px-2 py-0.5 rounded bg-zinc-200/80 dark:bg-[#323237] hover:bg-zinc-300 dark:hover:bg-[#3d3d44] text-[11px] whitespace-nowrap"
                    >
                      Duplicate
                    </button>
                  </>
                )}
              </div>
            )}

            {activeTool === 'eyedropper' && (
              <div className="flex items-center gap-1.5">
                <span
                  className="w-4 h-4 rounded-xs border border-zinc-400 shrink-0"
                  style={{ backgroundColor: sampledColor || brushColor }}
                />
                <span className="font-mono-nums text-[11px] uppercase">{sampledColor || brushColor}</span>
                <div className="flex items-center gap-0.5 bg-zinc-200/70 dark:bg-[#19191b] p-0.5 rounded">
                  {([
                    ['point', 'Point'],
                    ['3x3', '3×3'],
                    ['5x5', '5×5'],
                  ] as Array<[EyedropperSampleSize, string]>).map(([sz, label]) => (
                    <button
                      key={sz}
                      type="button"
                      onClick={() => setEyedropperSampleSize(sz)}
                      className={`px-1.5 py-0.5 rounded text-[10px] font-mono-nums ${
                        eyedropperSampleSize === sz
                          ? 'bg-amber-500 text-zinc-950 font-semibold'
                          : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => setBrushColor(sampledColor || brushColor)}
                  className="px-2 py-0.5 rounded bg-zinc-200/80 dark:bg-[#323237] hover:bg-sky-500 hover:text-white text-[11px] whitespace-nowrap"
                >
                  Set FG
                </button>
                <button
                  type="button"
                  onClick={() => setBackgroundColor(sampledColor || brushColor)}
                  className="px-2 py-0.5 rounded bg-zinc-200/80 dark:bg-[#323237] hover:bg-sky-500 hover:text-white text-[11px] whitespace-nowrap"
                >
                  Set BG
                </button>
              </div>
            )}

            {activeTool === 'ruler' && (
              <div className="flex items-center gap-1.5">
                <span className="text-[11px] text-zinc-500 whitespace-nowrap hidden md:inline">
                  Drag across canvas to measure
                </span>
                <button
                  type="button"
                  onClick={() => window.dispatchEvent(new CustomEvent('photomaster-straighten-from-ruler'))}
                  className="px-2 py-0.5 rounded bg-sky-500/20 hover:bg-sky-500 hover:text-white text-sky-600 dark:text-sky-400 text-[11px] font-medium whitespace-nowrap"
                >
                  Straighten Layer
                </button>
                <button
                  type="button"
                  onClick={() => window.dispatchEvent(new CustomEvent('photomaster-clear-ruler'))}
                  className="px-2 py-0.5 rounded bg-zinc-200/80 dark:bg-[#323237] hover:bg-zinc-300 dark:hover:bg-[#3d3d44] text-[11px] whitespace-nowrap"
                >
                  Clear Ruler
                </button>
              </div>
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
                  className="w-20 studio-slider disabled:opacity-35"
                />
                <span className="font-mono-nums text-[11px] text-amber-500 w-8">
                  {activeDoc.presetIntensity}%
                </span>
              </div>
            )}
          </div>

          {/* Anchored Brush Dynamics Popover */}
          {brushDynamicsOpen && (
            <div
              role="dialog"
              aria-label="Brush Dynamics"
              onClick={(e) => e.stopPropagation()}
              style={
                dynamicsAnchor
                  ? { left: `${dynamicsAnchor.left}px`, top: `${dynamicsAnchor.top}px` }
                  : { left: '220px', top: '68px' }
              }
              className="fixed w-60 rounded-sm bg-white dark:bg-[#232326] border border-zinc-200 dark:border-[#3d3d43] shadow-2xl p-3 z-[110] space-y-2.5 text-xs"
            >
              <div className="flex items-center justify-between border-b border-zinc-200 dark:border-zinc-700 pb-1.5">
                <span className="font-semibold text-[11px]">Brush Dynamics</span>
                <button
                  type="button"
                  onClick={() => setBrushDynamicsOpen(false)}
                  className="text-zinc-400 hover:text-zinc-200 text-[10px]"
                >
                  Done
                </button>
              </div>
              <label className="block space-y-1">
                <div className="flex justify-between text-[11px] text-zinc-500">
                  <span>Hardness</span>
                  <span className="font-mono-nums">{brushHardness}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={brushHardness}
                  onChange={(e) => setBrushHardness(Number(e.target.value))}
                  className="w-full studio-slider"
                />
              </label>
              <label className="block space-y-1">
                <div className="flex justify-between text-[11px] text-zinc-500">
                  <span>Flow</span>
                  <span className="font-mono-nums">{brushFlow}%</span>
                </div>
                <input
                  type="range"
                  min={10}
                  max={100}
                  value={brushFlow}
                  onChange={(e) => setBrushFlow(Number(e.target.value))}
                  className="w-full studio-slider"
                />
              </label>
              <label className="block space-y-1">
                <div className="flex justify-between text-[11px] text-zinc-500">
                  <span>Spacing</span>
                  <span className="font-mono-nums">{brushSpacing}%</span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={100}
                  value={brushSpacing}
                  onChange={(e) => setBrushSpacing(Number(e.target.value))}
                  className="w-full studio-slider"
                />
              </label>
              <label className="block space-y-1">
                <div className="flex justify-between text-[11px] text-zinc-500">
                  <span>Smoothing</span>
                  <span className="font-mono-nums">{brushSmoothing}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={brushSmoothing}
                  onChange={(e) => setBrushSmoothing(Number(e.target.value))}
                  className="w-full studio-slider"
                />
              </label>
            </div>
          )}

        {/* Comparison, Undo/Redo, Import, Save & Export */}
        <div className="flex items-center gap-1 shrink-0">

          <div className="flex items-center p-0.5 rounded-sm bg-zinc-200/80 dark:bg-[#19191b] border border-zinc-300 dark:border-[#3c3c42] text-[11px]">
            {([
              ['none', 'Edited'],
              ['split', 'Split'],
              ['side-by-side', 'Side by Side'],
              ['fullscreen', 'Full'],
            ] as const).map(([mode, label]) => (
              <button
                key={mode}
                onClick={() => setComparisonMode(mode)}
                className={`px-2 py-0.5 rounded-xs transition-colors whitespace-nowrap ${
                  comparisonMode === mode
                    ? 'bg-white dark:bg-[#38383d] text-zinc-900 dark:text-zinc-100 font-medium shadow-2xs'
                    : 'text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="h-4 w-px bg-zinc-300 dark:bg-[#3e3e44] mx-0.5" />

          <button
            onClick={undo}
            disabled={!canUndo}
            title="Undo (Ctrl+Z)"
            className="p-1 rounded-xs hover:bg-zinc-200 dark:hover:bg-[#38383d] disabled:opacity-30"
          >
            <Undo2 className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={redo}
            disabled={!canRedo}
            title="Redo (Ctrl+Y)"
            className="p-1 rounded-xs hover:bg-zinc-200 dark:hover:bg-[#38383d] disabled:opacity-30"
          >
            <Redo2 className="w-3.5 h-3.5" />
          </button>

          <button
            onClick={() => fileInputRef.current?.click()}
            className="px-2 py-1 rounded-xs bg-white dark:bg-[#323237] hover:bg-zinc-200 dark:hover:bg-[#3d3d44] border border-zinc-300 dark:border-[#424249] text-[11px] font-medium flex items-center gap-1 whitespace-nowrap"
          >
            <FolderOpen className="w-3 h-3" /> Import
          </button>

          <button
            onClick={saveCurrentProject}
            className="px-2 py-1 rounded-xs bg-white dark:bg-[#323237] hover:bg-zinc-200 dark:hover:bg-[#3d3d44] border border-zinc-300 dark:border-[#424249] text-[11px] font-medium flex items-center gap-1 whitespace-nowrap"
          >
            <Save className="w-3 h-3" /> Save
          </button>

          <button
            onClick={() => setExportModalOpen(true)}
            className="px-2.5 py-1 rounded-xs bg-sky-500 hover:bg-sky-400 text-white text-[11px] font-semibold flex items-center gap-1 whitespace-nowrap"
          >
            <Download className="w-3 h-3" /> Export
          </button>
        </div>
      </div>
      )}

      {/* 3. MAIN WORKSPACE AREA */}
      <div className="flex-1 flex min-h-0 overflow-hidden relative">
        {screenMode === 'fullscreen' && (
          <button
            type="button"
            onClick={() => setScreenMode('standard')}
            className="absolute top-3 right-3 z-50 px-3 py-1 rounded-sm bg-zinc-900/90 text-white border border-zinc-700 text-xs shadow-xl hover:bg-sky-500"
          >
            Exit Full Screen (Shift+S)
          </button>
        )}

        {/* LEFT PHOTOSHOP TOOLBAR (1-Column / 2-Column Toggleable + Flyouts + FG/BG + QM) */}
        {showLeftToolbar && screenMode !== 'fullscreen' && (
          <aside
            onClick={(e) => e.stopPropagation()}
            className={`${
              twoColumnToolbar ? 'w-[74px]' : 'w-11'
            } border-r border-zinc-300 dark:border-[#35353a] bg-zinc-50 dark:bg-[#26262a] pb-2 flex flex-col items-center shrink-0 relative z-30 select-none transition-[width] duration-150`}
          >
            {/* Classic Photoshop Top >>/<< 1-col / 2-col Strip */}
            <div className="w-full h-5 border-b border-zinc-200 dark:border-[#333338] flex items-center justify-end px-1 mb-1">
              <button
                type="button"
                onClick={() => setTwoColumnToolbar((v) => !v)}
                title={twoColumnToolbar ? 'Switch to 1-Column Toolbar' : 'Switch to 2-Column Toolbar'}
                className="text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 p-0.5 rounded-xs"
              >
                <ChevronsLeftRight className="w-3 h-3" />
              </button>
            </div>

            <div
              className={`flex-1 overflow-y-auto overflow-x-visible w-full px-1 ${
                twoColumnToolbar
                  ? 'grid grid-cols-2 auto-rows-min gap-0.5 place-items-center'
                  : 'flex flex-col items-center gap-0.5'
              }`}
            >
              {TOOL_GROUPS.map((group) => {
                const activeInGroup = group.items.find((t) => t.id === activeTool);
                const preferredId = lastToolPerGroup[group.groupId];
                const displayItem =
                  activeInGroup ??
                  group.items.find((t) => t.id === preferredId) ??
                  group.items[0];
                const isGroupActive = Boolean(activeInGroup);
                const hasSubtools = group.items.length > 1;
                const isFlyoutOpen = openFlyout?.groupId === group.groupId;

                return (
                  <div key={group.groupId} className="relative flex items-center justify-center w-full">
                    <button
                      type="button"
                      onClick={(e) => {
                        if (isGroupActive && hasSubtools) {
                          openFlyoutForButton(group.groupId, e.currentTarget);
                        } else {
                          setActiveTool(displayItem.id);
                          setLastToolPerGroup((prev) => ({ ...prev, [group.groupId]: displayItem.id }));
                          setOpenFlyout(null);
                        }
                      }}
                      onContextMenu={(e) => {
                        if (hasSubtools) {
                          e.preventDefault();
                          openFlyoutForButton(group.groupId, e.currentTarget);
                        }
                      }}
                      title={`${displayItem.label} (${displayItem.shortcut})${hasSubtools ? ' · Click again or right-click for sub-tools' : ''}`}
                      className={`relative w-8 h-7 rounded-xs flex items-center justify-center transition-colors shrink-0 border ${
                        isGroupActive
                          ? 'bg-zinc-200 dark:bg-[#141416] border-sky-500 text-sky-600 dark:text-sky-400 shadow-inner'
                          : 'border-transparent text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200/80 dark:hover:bg-[#34343a]'
                      }`}
                    >
                      {displayItem.icon}
                      {hasSubtools && (
                        <span
                          className={`absolute bottom-0.5 right-0.5 w-0 h-0 border-l-[4px] border-l-transparent border-b-[4px] ${
                            isGroupActive ? 'border-b-sky-400' : 'border-b-zinc-400'
                          }`}
                        />
                      )}
                    </button>

                    {hasSubtools && isFlyoutOpen && openFlyout && (
                      <div
                        style={{ top: `${openFlyout.top}px` }}
                        className={`fixed ${
                          twoColumnToolbar ? 'left-[74px]' : 'left-11'
                        } ml-1 w-52 rounded-sm bg-white dark:bg-[#232326] border border-zinc-200 dark:border-[#3d3d43] shadow-2xl py-1 z-50`}
                      >
                        {group.items.map((sub) => (
                          <button
                            key={sub.id}
                            type="button"
                            onClick={() => {
                              setActiveTool(sub.id);
                              setLastToolPerGroup((prev) => ({ ...prev, [group.groupId]: sub.id }));
                              setOpenFlyout(null);
                            }}
                            className={`w-full px-3 py-1.5 text-left text-xs flex items-center justify-between gap-2 transition-colors ${
                              activeTool === sub.id
                                ? 'bg-sky-500 text-white font-semibold'
                                : 'text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-[#323238]'
                            }`}
                          >
                            <span className="flex items-center gap-2">
                              {sub.icon}
                              <span>{sub.label}</span>
                            </span>
                            <span className="text-[10px] opacity-65 font-mono-nums">{sub.shortcut}</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Quick Commands Strip directly inside Left Toolbar */}
            <div
              className={`pt-1.5 mt-1 border-t border-zinc-200 dark:border-[#35353a] w-full px-1 ${
                twoColumnToolbar
                  ? 'grid grid-cols-2 gap-0.5 place-items-center'
                  : 'flex flex-col items-center gap-0.5'
              }`}
            >
              <button
                type="button"
                onClick={() => runAutoEnhance('balanced')}
                disabled={!activeDoc}
                title="Auto-Enhance (A)"
                aria-label="Quick Auto-Enhance"
                className="w-8 h-6 rounded-xs flex items-center justify-center text-amber-500 hover:bg-zinc-200/80 dark:hover:bg-[#34343a] disabled:opacity-35"
              >
                <Sparkles className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  const tr = { ...DEFAULT_TRANSFORM, ...(activeDoc?.transform ?? {}) };
                  updateTransform(
                    { rotation90: ((tr.rotation90 + 90) % 360) as 0 | 90 | 180 | 270 },
                    'Rotate +90°'
                  );
                }}
                disabled={!activeDoc}
                title="Rotate +90° CW (Shift+R)"
                aria-label="Quick Rotate +90°"
                className="w-8 h-6 rounded-xs flex items-center justify-center text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200/80 dark:hover:bg-[#34343a] disabled:opacity-35"
              >
                <RotateCw className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  const tr = { ...DEFAULT_TRANSFORM, ...(activeDoc?.transform ?? {}) };
                  updateTransform({ flipH: !tr.flipH }, 'Flip Horizontal');
                }}
                disabled={!activeDoc}
                title="Flip Horizontal (Shift+H)"
                aria-label="Quick Flip Horizontal"
                className="w-8 h-6 rounded-xs flex items-center justify-center text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200/80 dark:hover:bg-[#34343a] disabled:opacity-35"
              >
                <FlipHorizontal className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => performBackgroundRemoval()}
                disabled={!activeDoc || isProcessingAi}
                title="Remove Background / Subject Cutout"
                aria-label="Quick Remove Background"
                className="w-8 h-6 rounded-xs flex items-center justify-center text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200/80 dark:hover:bg-[#34343a] disabled:opacity-35"
              >
                <Scissors className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => copySelectionToLayer()}
                disabled={!activeDoc}
                title="Copy Selection / Visible to New Layer (Ctrl+J)"
                aria-label="Quick Copy to Layer"
                className="w-8 h-6 rounded-xs flex items-center justify-center text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200/80 dark:hover:bg-[#34343a] disabled:opacity-35"
              >
                <Layers className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setLiquifyModalOpen(true)}
                disabled={!activeDoc}
                title="Open Liquify Warp Studio"
                aria-label="Quick Liquify Studio"
                className="w-8 h-6 rounded-xs flex items-center justify-center text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200/80 dark:hover:bg-[#34343a] disabled:opacity-35"
              >
                <Waves className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Foreground / Background Overlapping Swatches + Quick Mask + Screen Mode */}
            <div className="pt-2 mt-1 border-t border-zinc-200 dark:border-[#35353a] flex flex-col items-center gap-1.5 w-full">
              <div className="relative w-8 h-8">
                <input
                  type="color"
                  value={backgroundColor}
                  onChange={(e) => setBackgroundColor(e.target.value)}
                  title="Background Color"
                  className="absolute bottom-0 right-0 w-5 h-5 rounded-xs border border-zinc-400 dark:border-zinc-500 cursor-pointer p-0"
                  style={{ backgroundColor }}
                />
                <input
                  type="color"
                  value={brushColor}
                  onChange={(e) => setBrushColor(e.target.value)}
                  title="Foreground Color"
                  className="absolute top-0 left-0 w-5 h-5 rounded-xs border border-white dark:border-zinc-900 shadow cursor-pointer p-0 z-10"
                  style={{ backgroundColor: brushColor }}
                />
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={swapFgBgColors}
                  title="Swap Foreground / Background (X)"
                  className="p-0.5 rounded-xs text-zinc-500 hover:text-sky-500"
                >
                  <ArrowLeftRight className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  onClick={resetFgBgColors}
                  title="Default Black & White (D)"
                  className="px-1 rounded-xs text-[9px] font-mono-nums text-zinc-500 hover:text-sky-500"
                >
                  B/W
                </button>
              </div>
              <button
                type="button"
                onClick={() => setQuickMaskMode(!quickMaskMode)}
                title="Toggle Quick Mask Rubylith Overlay (Q)"
                className={`w-8 h-5 rounded-xs text-[10px] font-semibold border transition-colors ${
                  quickMaskMode
                    ? 'bg-rose-500 border-rose-500 text-white'
                    : 'bg-zinc-100 dark:bg-[#19191b] border-zinc-300 dark:border-[#3d3d43] text-zinc-500'
                }`}
              >
                QM
              </button>
              <button
                type="button"
                onClick={() =>
                  setScreenMode(
                    screenMode === 'standard'
                      ? 'fullscreen-menus'
                      : screenMode === 'fullscreen-menus'
                        ? 'fullscreen'
                        : 'standard'
                  )
                }
                title={`Cycle Screen Mode (Shift+S) · Current: ${screenMode}`}
                className="w-8 h-5 rounded-xs text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-200 dark:hover:bg-[#34343a] flex items-center justify-center"
              >
                <Monitor className="w-3 h-3" />
              </button>
            </div>
          </aside>
        )}

        {/* CENTER DOCUMENT TABS + CANVAS + OPTIONAL TEMPLATE DRAWER */}
        <main className="flex-1 flex flex-col min-w-0 min-h-0 relative bg-zinc-200 dark:bg-[#1c1c1e]">
          {/* Photoshop Document Tab Bar */}
          <div className="h-7 px-1.5 flex items-center gap-0.5 border-b border-zinc-300 dark:border-[#35353a] bg-zinc-100 dark:bg-[#1e1e21] overflow-x-auto shrink-0 select-none">
            {documents.map((doc) => {
              const isActive = doc.id === activeDoc?.id;
              return (
                <div
                  key={doc.id}
                  onClick={() => setActiveDocId(doc.id)}
                  className={`h-6 px-2.5 rounded-t-xs flex items-center gap-1.5 text-[11px] cursor-pointer shrink-0 border-t border-x ${
                    isActive
                      ? 'bg-zinc-200 dark:bg-[#2a2a2e] text-zinc-900 dark:text-zinc-100 font-medium border-zinc-300 dark:border-[#3c3c42]'
                      : 'border-transparent text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200 hover:bg-zinc-200/50 dark:hover:bg-[#26262a]'
                  }`}
                >
                  <span className="truncate max-w-[140px]">{doc.name}</span>
                  <span className="text-[10px] text-zinc-400 font-mono-nums hidden sm:inline">
                    @ {isActive ? `${Math.round(zoom * 100)}%` : '100%'} (RGB/8)
                  </span>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      closeDocument(doc.id);
                    }}
                    className="hover:text-rose-400 ml-0.5"
                    title="Close Tab"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              );
            })}

            <button
              onClick={() => fileInputRef.current?.click()}
              title="Open New Photo"
              className="h-5 px-2 rounded-xs hover:bg-zinc-200 dark:hover:bg-[#323238] text-zinc-500 flex items-center gap-1 text-[11px] whitespace-nowrap"
            >
              <Plus className="w-3 h-3" /> Open
            </button>

            <div className="ml-auto flex items-center gap-1 pr-1">
              {SAMPLE_PHOTOS.map((s) => (
                <button
                  key={s.id}
                  onClick={() => openSamplePhoto(s.url, s.name)}
                  className="px-2 py-0.5 rounded-xs text-[10px] text-zinc-500 hover:text-sky-500 hover:bg-zinc-200/60 dark:hover:bg-[#2c2c31] whitespace-nowrap"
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

        {/* RIGHT DOCKABLE PHOTOSHOP STUDIO PANELS + VERTICAL PANEL ICON RAIL */}
        {screenMode !== 'fullscreen' && (
          <div className="flex shrink-0">
            {!rightPanelCollapsed && (
              <aside className="w-80 border-l border-zinc-300 dark:border-[#35353a] bg-white dark:bg-[#232326] flex flex-col shrink-0">
                {/* Panel Switch Tabs + Dock Controls */}
                <div className="flex items-center border-b border-zinc-200 dark:border-[#35353a] bg-zinc-50 dark:bg-[#1e1e21] px-1 pt-1 gap-0.5 shrink-0">
                  <div className="flex-1 flex items-center gap-0.5 overflow-x-auto">
                    {([
                      ['layers', 'Layers'],
                      ['adjustments', 'Adjust'],
                      ['presets', 'Presets'],
                      ['properties', 'Props'],
                      ['channels', 'Channels'],
                      ['paths', 'Paths'],
                      ['actions', 'Actions'],
                      ['history', 'History'],
                      ['color', 'Color'],
                      ['navigator', 'Nav'],
                      ['ai-assistant', 'AI'],
                    ] as Array<[RightPanelTab, string]>).map(([tabId, label]) => (
                      <button
                        key={tabId}
                        onClick={() => setRightPanelTab(tabId)}
                        className={`px-2 py-1 text-[11px] font-medium rounded-t-xs border-b-2 transition-colors whitespace-nowrap ${
                          rightPanelTab === tabId
                            ? 'border-sky-500 text-zinc-900 dark:text-white bg-white dark:bg-[#232326]'
                            : 'border-transparent text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => setSecondaryRightPanelTab(secondaryRightPanelTab ? null : 'channels')}
                    title={secondaryRightPanelTab ? 'Close Split Pane' : 'Split Vertical Dock Pane'}
                    className={`p-1 rounded-xs mb-0.5 shrink-0 ${
                      secondaryRightPanelTab
                        ? 'text-sky-500 bg-sky-500/10'
                        : 'text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200'
                    }`}
                  >
                    <Columns2 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setRightPanelCollapsed(true)}
                    title="Collapse Studio Dock to Icon Rail"
                    className="p-1 rounded-xs mb-0.5 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 shrink-0"
                  >
                    <PanelRightClose className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* Real-time RGB Histogram */}
                <RgbHistogram />

                <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
                  <div className={`${secondaryRightPanelTab ? 'h-1/2 border-b border-zinc-200 dark:border-[#383838]' : 'flex-1'} min-h-0 overflow-hidden`}>
                    {rightPanelTab === 'presets' && <PresetsPanel />}
                    {rightPanelTab === 'ai-assistant' && <AiAssistantPanel />}
                    {rightPanelTab === 'adjustments' && <AdjustmentsPanel />}
                    {rightPanelTab === 'layers' && <LayersPanel />}
                    {rightPanelTab === 'channels' && <ChannelsPanel />}
                    {rightPanelTab === 'paths' && <PathsPanel />}
                    {rightPanelTab === 'actions' && <ActionsPanel />}
                    {rightPanelTab === 'properties' && <PropertiesPanel />}
                    {rightPanelTab === 'history' && <HistoryPanel />}
                    {rightPanelTab === 'color' && <ColorPanel />}
                    {rightPanelTab === 'navigator' && <NavigatorPanel />}
                  </div>

                  {secondaryRightPanelTab && (
                    <div className="h-1/2 min-h-0 flex flex-col overflow-hidden bg-zinc-50/40 dark:bg-[#1e1e21]">
                      <div className="px-2 py-1 border-b border-zinc-200 dark:border-[#35353a] flex items-center justify-between text-[10px] shrink-0">
                        <select
                          value={secondaryRightPanelTab}
                          onChange={(e) => setSecondaryRightPanelTab(e.target.value as RightPanelTab)}
                          className="px-1.5 py-0.5 rounded-xs bg-zinc-100 dark:bg-[#2a2a2e] border border-zinc-200 dark:border-[#3d3d43] text-[10px] font-semibold"
                        >
                          <option value="properties">Properties</option>
                          <option value="channels">Channels</option>
                          <option value="paths">Paths</option>
                          <option value="actions">Actions</option>
                          <option value="layers">Layers</option>
                          <option value="presets">Presets</option>
                          <option value="history">History</option>
                          <option value="navigator">Navigator</option>
                        </select>
                        <button
                          type="button"
                          onClick={() => setSecondaryRightPanelTab(null)}
                          className="text-zinc-400 hover:text-rose-500"
                        >
                          Close Split
                        </button>
                      </div>
                      <div className="flex-1 min-h-0 overflow-hidden">
                        {secondaryRightPanelTab === 'presets' && <PresetsPanel />}
                        {secondaryRightPanelTab === 'ai-assistant' && <AiAssistantPanel />}
                        {secondaryRightPanelTab === 'adjustments' && <AdjustmentsPanel />}
                        {secondaryRightPanelTab === 'layers' && <LayersPanel />}
                        {secondaryRightPanelTab === 'channels' && <ChannelsPanel />}
                        {secondaryRightPanelTab === 'paths' && <PathsPanel />}
                        {secondaryRightPanelTab === 'actions' && <ActionsPanel />}
                        {secondaryRightPanelTab === 'properties' && <PropertiesPanel />}
                        {secondaryRightPanelTab === 'history' && <HistoryPanel />}
                        {secondaryRightPanelTab === 'color' && <ColorPanel />}
                        {secondaryRightPanelTab === 'navigator' && <NavigatorPanel />}
                      </div>
                    </div>
                  )}
                </div>

                {activeDoc && (
                  <div className="px-2.5 py-1.5 border-t border-zinc-200 dark:border-[#35353a] bg-zinc-50 dark:bg-[#1e1e21] flex items-center justify-between gap-2 shrink-0">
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
                      className="px-2 py-1 rounded-xs bg-zinc-200 dark:bg-[#323237] hover:bg-amber-500 hover:text-zinc-950 text-[11px] font-semibold flex items-center gap-1 transition-colors disabled:opacity-40 whitespace-nowrap"
                    >
                      <RotateCcw className="w-3 h-3" />
                      Reset All
                    </button>
                  </div>
                )}
              </aside>
            )}

            {/* Slim Photoshop Right Vertical Panel Icon Rail */}
            <aside className="w-9 border-l border-zinc-300 dark:border-[#35353a] bg-zinc-100 dark:bg-[#26262a] py-1.5 flex flex-col items-center gap-1 shrink-0 select-none">
              <button
                type="button"
                onClick={() => setRightPanelCollapsed(!rightPanelCollapsed)}
                title={rightPanelCollapsed ? 'Expand Panels' : 'Collapse Panels'}
                className="w-7 h-6 rounded-xs hover:bg-zinc-200 dark:hover:bg-[#34343a] text-zinc-500 flex items-center justify-center mb-1"
              >
                {rightPanelCollapsed ? (
                  <PanelRightOpen className="w-3.5 h-3.5" />
                ) : (
                  <PanelRightClose className="w-3.5 h-3.5" />
                )}
              </button>
              {(
                [
                  { id: 'layers', label: 'Layers (F7)', icon: <Layers className="w-3.5 h-3.5" /> },
                  { id: 'adjustments', label: 'Adjustments', icon: <Sliders className="w-3.5 h-3.5" /> },
                  { id: 'presets', label: 'Presets Library', icon: <Sparkles className="w-3.5 h-3.5" /> },
                  { id: 'properties', label: 'Properties', icon: <Contrast className="w-3.5 h-3.5" /> },
                  { id: 'history', label: 'History', icon: <HistoryIcon className="w-3.5 h-3.5" /> },
                  { id: 'color', label: 'Color & Swatches', icon: <Palette className="w-3.5 h-3.5" /> },
                  { id: 'channels', label: 'Channels', icon: <Columns2 className="w-3.5 h-3.5" /> },
                  { id: 'paths', label: 'Work Paths', icon: <PenTool className="w-3.5 h-3.5" /> },
                ] as Array<{ id: RightPanelTab; label: string; icon: React.ReactNode }>
              ).map((item) => {
                const isActive = !rightPanelCollapsed && rightPanelTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    title={item.label}
                    onClick={() => {
                      if (!rightPanelCollapsed && rightPanelTab === item.id) {
                        setRightPanelCollapsed(true);
                      } else {
                        setRightPanelTab(item.id);
                        setRightPanelCollapsed(false);
                      }
                    }}
                    className={`w-7 h-7 rounded-xs flex items-center justify-center transition-colors ${
                      isActive
                        ? 'bg-sky-500 text-white'
                        : 'text-zinc-500 dark:text-zinc-400 hover:bg-zinc-200 dark:hover:bg-[#34343a]'
                    }`}
                  >
                    {item.icon}
                  </button>
                );
              })}
            </aside>
          </div>
        )}
      </div>

      {/* 4. BOTTOM PRESET FILMSTRIP & PHOTOSHOP CANVAS STATUS BAR */}
      <footer className="border-t border-zinc-300 dark:border-[#35353a] bg-zinc-50 dark:bg-[#1e1e21] shrink-0 select-none">
        {showBottomFilmstrip && activeDoc && (
          <div className="px-3 py-1.5 flex items-center gap-2 overflow-x-auto border-b border-zinc-200 dark:border-[#35353a]">
            <button
              onClick={() => applyPreset(null, 100)}
              className={`px-2.5 py-1 rounded-xs text-[11px] font-medium shrink-0 border ${
                !activePreset
                  ? 'border-sky-500 bg-sky-500/10 text-sky-500'
                  : 'border-zinc-200 dark:border-[#3d3d43] text-zinc-500'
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
                  className={`flex items-center gap-1.5 pr-2.5 pl-1 py-1 rounded-xs border shrink-0 transition-colors ${
                    isSel
                      ? 'border-sky-500 bg-sky-500/10 text-zinc-900 dark:text-zinc-100'
                      : 'border-zinc-200 dark:border-[#3d3d43] text-zinc-500 hover:border-zinc-400'
                  }`}
                >
                  {presetThumbnails[p.id] && (
                    <img
                      src={presetThumbnails[p.id]}
                      alt={p.name}
                      className="w-7 h-5 rounded-xs object-cover"
                    />
                  )}
                  <span className="text-[11px] whitespace-nowrap">{p.name}</span>
                </button>
              );
            })}
          </div>
        )}

        <div className="h-6 px-2.5 flex items-center justify-between text-[11px] text-zinc-600 dark:text-zinc-400">
          <div className="flex items-center gap-2.5 min-w-0">
            <select
              aria-label="Canvas Zoom Percentage"
              value={String(Math.round(zoom * 100))}
              onChange={(e) => setZoom(Number(e.target.value) / 100)}
              className="px-1.5 py-0.5 rounded-xs bg-white dark:bg-[#2a2a2e] border border-zinc-300 dark:border-[#3d3d43] font-mono-nums text-[10px] text-zinc-800 dark:text-zinc-200"
            >
              {[25, 50, 75, 100, 125, 150, 200, 300, 400].includes(Math.round(zoom * 100)) ? null : (
                <option value={String(Math.round(zoom * 100))}>{Math.round(zoom * 100)}%</option>
              )}
              <option value="25">25%</option>
              <option value="50">50%</option>
              <option value="75">75%</option>
              <option value="100">100%</option>
              <option value="125">125%</option>
              <option value="150">150%</option>
              <option value="200">200%</option>
              <option value="300">300%</option>
              <option value="400">400%</option>
            </select>
            <span className="font-mono-nums whitespace-nowrap">
              {activeDoc ? `Doc: ${activeDoc.width} × ${activeDoc.height} px` : 'No Document'}
            </span>
            <span className="text-zinc-400">·</span>
            <span className="font-mono-nums whitespace-nowrap">
              {activeDoc ? `${activeDoc.layers.length} layer${activeDoc.layers.length === 1 ? '' : 's'}` : '0 layers'}
            </span>
            <span className="hidden md:inline text-zinc-400">·</span>
            <span className="hidden md:inline truncate max-w-[260px]">
              {activePreset ? `${activePreset.name} (${activePreset.category})` : 'Original Image'}
            </span>
          </div>
          <div className="flex items-center gap-2.5 font-mono-nums shrink-0">
            <button
              type="button"
              onClick={() => {
                const order: ProofProfile[] = ['srgb', 'display-p3', 'cmyk-sim'];
                const next = order[(order.indexOf(proofProfile) + 1) % order.length];
                setProofProfile(next);
              }}
              title="Click to cycle Soft Proof Color Profile"
              className={`px-1.5 py-0.5 rounded-xs text-[10px] font-sans font-semibold transition-colors ${
                proofProfile === 'cmyk-sim'
                  ? 'bg-amber-500/20 text-amber-500 border border-amber-500/40'
                  : proofProfile === 'display-p3'
                    ? 'bg-sky-500/20 text-sky-400 border border-sky-500/40'
                    : 'text-zinc-500 hover:text-sky-500'
              }`}
            >
              {proofProfile === 'cmyk-sim' ? 'Proof: CMYK' : proofProfile === 'display-p3' ? 'Proof: P3' : 'sRGB'}
            </button>
            <span className="text-zinc-400">·</span>
            <button
              type="button"
              onClick={() => {
                setZoom(1);
                setPan({ x: 0, y: 0 });
              }}
              className="hover:text-sky-500 text-[10px]"
              title="Reset Canvas Zoom & Center"
            >
              Fit 100%
            </button>
            <span className="text-zinc-400">·</span>
            {(() => {
              const info = rgbToHsbCmyk(sampledColor || '#000000');
              return (
                <span className="flex items-center gap-1.5 text-[10px]">
                  <span className="w-2.5 h-2.5 rounded-xs border border-zinc-500" style={{ backgroundColor: sampledColor }} />
                  <span>{sampledColor.toUpperCase()}</span>
                  <span className="hidden lg:inline text-zinc-400">
                    RGB({info.r},{info.g},{info.b}) · CMYK({info.c},{info.m},{info.y},{info.k})
                  </span>
                </span>
              );
            })()}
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
      <input
        ref={placeLayerInputRef}
        type="file"
        multiple
        accept="image/*"
        onChange={(e) => {
          if (e.target.files?.length) {
            importImagesAsLayers(e.target.files);
          }
          e.target.value = '';
        }}
        className="hidden"
      />
    </div>
  );
};
