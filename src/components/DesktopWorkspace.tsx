import React, { useEffect, useRef, useState } from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowLeftRight,
  ArrowUpDown,
  Bandage,
  Blend,
  Bold,
  Brush,
  Check,
  ChevronsLeftRight,
  Circle,
  CircleDashed,
  Columns2,
  Compass,
  Contrast,
  Crop,
  Crosshair,
  Download,
  Droplet,
  Droplets,
  Eraser,
  Eye,
  Feather,
  Film,
  Flame,
  FlipHorizontal,
  FolderOpen,
  Grid,
  Hand,
  Hash,
  HeartHandshake,
  Hexagon,
  History as HistoryIcon,
  Home,
  Italic,
  Lasso,
  Layers,
  Magnet,
  Maximize2,
  Minus,
  Monitor,
  Moon,
  MousePointer,
  MousePointer2,
  PaintBucket,
  PaintRoller,
  Palette,
  PanelRightClose,
  PanelRightOpen,
  PenTool,
  Pencil,
  Pipette,
  Plus,
  Printer,
  RectangleHorizontal,
  Redo2,
  RotateCcw,
  RotateCw,
  Ruler,
  Save,
  Scissors,
  Settings,
  Shapes,
  Slice,
  Sliders,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  Spline,
  Square,
  SquareDashed,
  Stamp,
  StickyNote,
  Sun,
  SunMedium,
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
import { PWAInstallButton } from './PWAPrompts';
import { DESIGN_TEMPLATES } from '../templates/catalog';
import { rgbToHsbCmyk } from '../services/pixelTools';
import { CanvasStage } from './CanvasStage';
import { HomeScreen } from './HomeScreen';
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
import { TimelinePanel } from '../panels/TimelinePanel';
import { translate, TranslationKey } from '../i18n/translations';
import {
  AlignLayerMode,
  BlendMode,
  ColorBitDepth,
  EyedropperSampleSize,
  GradientColorMode,
  GradientType,
  LayerItem,
  PatternStampPreset,
  PressureCurveMode,
  ProofProfile,
  RightPanelTab,
  SelectionCombineMode,
  TextWarpMode,
  ToolId,
} from '../types/editor';
import { PHOTOSHOP_BLEND_MODES } from '../services/blendEngine';

const BRUSH_BLEND_GROUPS = Array.from(new Set(PHOTOSHOP_BLEND_MODES.map((m) => m.group)));

interface ToolSlotItem {
  key: string;
  id: ToolId;
  label: string;
  shortcut: string;
  icon: React.ReactNode;
  dodgeMode?: 'dodge' | 'burn' | 'sponge';
  shapeKind?: NonNullable<LayerItem['shapeKind']>;
}

interface ToolGroupSlot {
  groupId: string;
  dividerAfter?: boolean;
  items: ToolSlotItem[];
}

const TOOL_GROUPS: ToolGroupSlot[] = [
  {
    groupId: 'move',
    items: [{ key: 'move', id: 'move', label: 'Move', shortcut: 'V', icon: <MousePointer2 className="w-3.5 h-3.5" /> }],
  },
  {
    groupId: 'marquee',
    items: [
      { key: 'marquee', id: 'marquee', label: 'Rectangular Marquee Tool', shortcut: 'M', icon: <SquareDashed className="w-3.5 h-3.5" /> },
      { key: 'elliptical-marquee', id: 'elliptical-marquee', label: 'Elliptical Marquee Tool', shortcut: 'Shift+M', icon: <CircleDashed className="w-3.5 h-3.5" /> },
      { key: 'single-row-marquee', id: 'single-row-marquee', label: 'Single Row Marquee Tool', shortcut: 'M', icon: <Minus className="w-3.5 h-3.5" /> },
      { key: 'single-column-marquee', id: 'single-column-marquee', label: 'Single Column Marquee Tool', shortcut: 'M', icon: <ArrowUpDown className="w-3.5 h-3.5" /> },
    ],
  },
  {
    groupId: 'lasso',
    items: [
      { key: 'lasso', id: 'lasso', label: 'Lasso Tool', shortcut: 'L', icon: <Lasso className="w-3.5 h-3.5" /> },
      { key: 'polygonal-lasso', id: 'polygonal-lasso', label: 'Polygonal Lasso Tool', shortcut: 'Alt+L', icon: <Lasso className="w-3.5 h-3.5" /> },
      { key: 'magnetic-lasso', id: 'magnetic-lasso', label: 'Magnetic Lasso Tool', shortcut: 'L', icon: <Magnet className="w-3.5 h-3.5" /> },
    ],
  },
  {
    groupId: 'quick-select',
    items: [
      { key: 'quick-selection', id: 'quick-selection', label: 'Quick Selection Tool', shortcut: 'W', icon: <Sparkles className="w-3.5 h-3.5" /> },
      { key: 'magic-wand', id: 'magic-wand', label: 'Magic Wand Tool', shortcut: 'W', icon: <Wand2 className="w-3.5 h-3.5" /> },
    ],
  },
  {
    groupId: 'crop',
    items: [
      { key: 'crop', id: 'crop', label: 'Crop Tool', shortcut: 'C', icon: <Crop className="w-3.5 h-3.5" /> },
      { key: 'perspective-crop', id: 'perspective-crop', label: 'Perspective Crop Tool', shortcut: 'Shift+C', icon: <Grid className="w-3.5 h-3.5" /> },
      { key: 'slice', id: 'slice', label: 'Slice Tool', shortcut: 'C', icon: <Slice className="w-3.5 h-3.5" /> },
      { key: 'slice-select', id: 'slice-select', label: 'Slice Select Tool', shortcut: 'C', icon: <Scissors className="w-3.5 h-3.5" /> },
    ],
  },
  {
    groupId: 'eyedropper',
    dividerAfter: true,
    items: [
      { key: 'eyedropper', id: 'eyedropper', label: 'Eyedropper Tool', shortcut: 'I', icon: <Pipette className="w-3.5 h-3.5" /> },
      { key: 'color-sampler', id: 'color-sampler', label: 'Color Sampler Tool', shortcut: 'I', icon: <Crosshair className="w-3.5 h-3.5" /> },
      { key: 'ruler', id: 'ruler', label: 'Ruler Tool', shortcut: 'Shift+I', icon: <Ruler className="w-3.5 h-3.5" /> },
      { key: 'note', id: 'note', label: 'Note Tool', shortcut: 'I', icon: <StickyNote className="w-3.5 h-3.5" /> },
      { key: 'count', id: 'count', label: 'Count Tool', shortcut: 'I', icon: <Hash className="w-3.5 h-3.5" /> },
    ],
  },
  {
    groupId: 'healing',
    items: [
      { key: 'healing', id: 'healing', label: 'Spot Healing Brush Tool', shortcut: 'J', icon: <Bandage className="w-3.5 h-3.5" /> },
      { key: 'healing-brush', id: 'healing-brush', label: 'Healing Brush Tool', shortcut: 'J', icon: <HeartHandshake className="w-3.5 h-3.5" /> },
      { key: 'patch', id: 'patch', label: 'Patch Tool', shortcut: 'J', icon: <SquareDashed className="w-3.5 h-3.5" /> },
      { key: 'content-aware-move', id: 'content-aware-move', label: 'Content-Aware Move Tool', shortcut: 'J', icon: <ArrowLeftRight className="w-3.5 h-3.5" /> },
      { key: 'red-eye', id: 'red-eye', label: 'Red Eye Tool', shortcut: 'J', icon: <Eye className="w-3.5 h-3.5" /> },
    ],
  },
  {
    groupId: 'brush',
    items: [
      { key: 'brush', id: 'brush', label: 'Brush Tool', shortcut: 'B', icon: <Brush className="w-3.5 h-3.5" /> },
      { key: 'pencil', id: 'pencil', label: 'Pencil Tool', shortcut: 'N', icon: <Pencil className="w-3.5 h-3.5" /> },
      { key: 'color-replacement', id: 'color-replacement', label: 'Color Replacement Tool', shortcut: 'B', icon: <Palette className="w-3.5 h-3.5" /> },
      { key: 'mixer-brush', id: 'mixer-brush', label: 'Mixer Brush Tool', shortcut: 'B', icon: <Blend className="w-3.5 h-3.5" /> },
    ],
  },
  {
    groupId: 'clone',
    items: [
      { key: 'clone-stamp', id: 'clone-stamp', label: 'Clone Stamp Tool', shortcut: 'S', icon: <Stamp className="w-3.5 h-3.5" /> },
      { key: 'pattern-stamp', id: 'pattern-stamp', label: 'Pattern Stamp Tool', shortcut: 'S', icon: <Grid className="w-3.5 h-3.5" /> },
    ],
  },
  {
    groupId: 'history-brush',
    items: [
      { key: 'history-brush', id: 'history-brush', label: 'History Brush Tool', shortcut: 'Y', icon: <HistoryIcon className="w-3.5 h-3.5" /> },
      { key: 'art-history-brush', id: 'art-history-brush', label: 'Art History Brush Tool', shortcut: 'Y', icon: <Feather className="w-3.5 h-3.5" /> },
    ],
  },
  {
    groupId: 'eraser',
    items: [
      { key: 'eraser', id: 'eraser', label: 'Eraser Tool', shortcut: 'E', icon: <Eraser className="w-3.5 h-3.5" /> },
      { key: 'background-eraser', id: 'background-eraser', label: 'Background Eraser Tool', shortcut: 'E', icon: <Scissors className="w-3.5 h-3.5" /> },
      { key: 'magic-eraser', id: 'magic-eraser', label: 'Magic Eraser Tool', shortcut: 'E', icon: <Wand2 className="w-3.5 h-3.5" /> },
    ],
  },
  {
    groupId: 'fill',
    items: [
      { key: 'gradient', id: 'gradient', label: 'Gradient Tool', shortcut: 'G', icon: <Sliders className="w-3.5 h-3.5" /> },
      { key: 'paint-bucket', id: 'paint-bucket', label: 'Paint Bucket Tool', shortcut: 'K', icon: <PaintBucket className="w-3.5 h-3.5" /> },
      { key: 'pattern-drop', id: 'pattern-drop', label: 'Pattern Drop Tool', shortcut: 'G', icon: <PaintRoller className="w-3.5 h-3.5" /> },
    ],
  },
  {
    groupId: 'focus',
    items: [
      { key: 'retouch', id: 'retouch', label: 'Blur Tool', shortcut: 'R', icon: <Droplet className="w-3.5 h-3.5" /> },
      { key: 'sharpen', id: 'sharpen', label: 'Sharpen Tool', shortcut: 'Y', icon: <Triangle className="w-3.5 h-3.5" /> },
      { key: 'smudge', id: 'smudge', label: 'Smudge Tool', shortcut: 'Shift+Y', icon: <Wind className="w-3.5 h-3.5" /> },
    ],
  },
  {
    groupId: 'dodge-burn',
    dividerAfter: true,
    items: [
      { key: 'dodge', id: 'dodge-burn', dodgeMode: 'dodge', label: 'Dodge Tool', shortcut: 'O', icon: <SunMedium className="w-3.5 h-3.5" /> },
      { key: 'burn', id: 'dodge-burn', dodgeMode: 'burn', label: 'Burn Tool', shortcut: 'O', icon: <Flame className="w-3.5 h-3.5" /> },
      { key: 'sponge', id: 'dodge-burn', dodgeMode: 'sponge', label: 'Sponge Tool', shortcut: 'O', icon: <Droplets className="w-3.5 h-3.5" /> },
    ],
  },
  {
    groupId: 'pen',
    items: [
      { key: 'pen', id: 'pen', label: 'Pen Tool', shortcut: 'P', icon: <PenTool className="w-3.5 h-3.5" /> },
      { key: 'freeform-pen', id: 'freeform-pen', label: 'Freeform Pen Tool', shortcut: 'P', icon: <Spline className="w-3.5 h-3.5" /> },
      { key: 'add-anchor', id: 'add-anchor', label: 'Add Anchor Point Tool', shortcut: 'P', icon: <Plus className="w-3.5 h-3.5" /> },
      { key: 'delete-anchor', id: 'delete-anchor', label: 'Delete Anchor Point Tool', shortcut: 'P', icon: <Minus className="w-3.5 h-3.5" /> },
      { key: 'convert-point', id: 'convert-point', label: 'Convert Point Tool', shortcut: 'P', icon: <Triangle className="w-3.5 h-3.5" /> },
    ],
  },
  {
    groupId: 'type',
    items: [
      { key: 'text', id: 'text', label: 'Horizontal Type Tool', shortcut: 'T', icon: <Type className="w-3.5 h-3.5" /> },
      { key: 'vertical-text', id: 'vertical-text', label: 'Vertical Type Tool', shortcut: 'T', icon: <ArrowUpDown className="w-3.5 h-3.5" /> },
      { key: 'text-mask', id: 'text-mask', label: 'Horizontal Type Mask Tool', shortcut: 'T', icon: <Type className="w-3.5 h-3.5" /> },
      { key: 'vertical-text-mask', id: 'vertical-text-mask', label: 'Vertical Type Mask Tool', shortcut: 'T', icon: <ArrowUpDown className="w-3.5 h-3.5" /> },
    ],
  },
  {
    groupId: 'path-select',
    items: [
      { key: 'path-select', id: 'path-select', label: 'Path Selection Tool', shortcut: 'A', icon: <MousePointer className="w-3.5 h-3.5" /> },
      { key: 'direct-select', id: 'direct-select', label: 'Direct Selection Tool', shortcut: 'A', icon: <MousePointer2 className="w-3.5 h-3.5" /> },
    ],
  },
  {
    groupId: 'shape',
    dividerAfter: true,
    items: [
      { key: 'shape-rect', id: 'shape', shapeKind: 'rectangle', label: 'Rectangle Tool', shortcut: 'U', icon: <Square className="w-3.5 h-3.5" /> },
      { key: 'shape-rounded', id: 'shape', shapeKind: 'rounded', label: 'Rounded Rectangle Tool', shortcut: 'U', icon: <RectangleHorizontal className="w-3.5 h-3.5" /> },
      { key: 'shape-circle', id: 'shape', shapeKind: 'circle', label: 'Ellipse Tool', shortcut: 'U', icon: <Circle className="w-3.5 h-3.5" /> },
      { key: 'shape-polygon', id: 'shape', shapeKind: 'polygon', label: 'Polygon Tool', shortcut: 'U', icon: <Hexagon className="w-3.5 h-3.5" /> },
      { key: 'shape-line', id: 'shape', shapeKind: 'line', label: 'Line Tool', shortcut: 'U', icon: <Minus className="w-3.5 h-3.5" /> },
      { key: 'shape-badge', id: 'shape', shapeKind: 'badge', label: 'Custom Shape Tool', shortcut: 'U', icon: <Shapes className="w-3.5 h-3.5" /> },
    ],
  },
  {
    groupId: 'hand',
    items: [
      { key: 'hand', id: 'hand', label: 'Hand Tool', shortcut: 'H', icon: <Hand className="w-3.5 h-3.5" /> },
      { key: 'rotate-view', id: 'rotate-view', label: 'Rotate View Tool', shortcut: 'R', icon: <Compass className="w-3.5 h-3.5" /> },
    ],
  },
  {
    groupId: 'zoom',
    items: [{ key: 'zoom', id: 'zoom', label: 'Zoom Tool', shortcut: 'Z', icon: <ZoomIn className="w-3.5 h-3.5" /> }],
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

const MENU_LABEL_KEYS: Record<MenuName, TranslationKey> = {
  File: 'menu.file',
  Edit: 'menu.edit',
  Image: 'menu.image',
  Presets: 'menu.presets',
  'AI Studio': 'menu.aiStudio',
  Layer: 'menu.layer',
  Select: 'menu.select',
  Filter: 'menu.filter',
  View: 'menu.view',
  Window: 'menu.window',
  Help: 'menu.help',
};

export const DesktopWorkspace: React.FC = () => {
  const {
    resolvedTheme,
    toggleTheme,
    setPlatformMode,
    documents,
    activeDoc,
    setActiveDocId,
    closeDocument,
    showHomeScreen,
    setShowHomeScreen,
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
    brushBlendMode,
    setBrushBlendMode,
    brushSymmetryCount,
    setBrushSymmetryCount,
    brushDualTip,
    setBrushDualTip,
    language,
    pressureSensitivity,
    setPressureSensitivity,
    pressureCurve,
    setPressureCurve,
    brushPresets,
    activeBrushPresetId,
    applyBrushPreset,
    importAbrOrBrushFile,
    importPatPatternFile,
    eyedropperSampleSize,
    setEyedropperSampleSize,
    cloneSampleAllLayers,
    setCloneSampleAllLayers,
    cloneAligned,
    setCloneAligned,
    penToolMode,
    setPenToolMode,
    editingPathId,
    setEditingPathId,
    autoSelectLayer,
    setAutoSelectLayer,
    proofProfile,
    setProofProfile,
    showGamutWarning,
    setShowGamutWarning,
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
    bucketSampleAllLayers,
    setBucketSampleAllLayers,
    gradientType,
    setGradientType,
    gradientColorMode,
    setGradientColorMode,
    patternPreset,
    setPatternPreset,
    patternScale,
    setPatternScale,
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
    clipboard,
    copySelectionToClipboard,
    cutSelectionToClipboard,
    pasteClipboard,
    clearSelectionPixels,
    copySelectionToLayer,
    cutSelectionToLayer,
    fillSelectionArea,
    strokeSelectionBorder,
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
    snapModes,
    toggleSnapModeFlag,
    setSnapPolarStepDeg,
    addCanvasGuide,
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
    openPrintModal,
    openBatchModal,
    setWorkflowModalType,
    setAboutModalOpen,
    setShortcutsModalOpen,
    setSettingsModalOpen,
    setCameraModalOpen,
    setNewDocModalOpen,
    setImageSizeModalOpen,
    setResolutionModalOpen,
    setCanvasSizeModalOpen,
    setLiquifyModalOpen,
    setSelectAndMaskModalOpen,
    setColorRangeModalOpen,
    setMeshWarpModalOpen,
    setContentAwareScaleModalOpen,
    setDocumentBitDepth,
    setMultiMergeModalOpen,
    smartObjectSession,
    saveAndCloseSmartObjectSession,
    cancelSmartObjectSession,
    addAdjustmentLayerPreset,
    addArtboard,
    selectArtboard,
    deleteArtboard,
    runFrequencySeparation,
    applyTemplateToDocument,
    showToast,
  } = useEditor();

  const [openMenu, setOpenMenu] = useState<MenuName | null>(null);
  const [menuAnchor, setMenuAnchor] = useState<{ left: number; top: number } | null>(null);
  const [openFlyout, setOpenFlyout] = useState<{ groupId: string; top: number } | null>(null);
  const [dynamicsAnchor, setDynamicsAnchor] = useState<{ left: number; top: number } | null>(null);
  const [brushDynamicsOpen, setBrushDynamicsOpen] = useState(false);
  const [lastToolPerGroup, setLastToolPerGroup] = useState<Record<string, string>>({});
  const [twoColumnToolbar, setTwoColumnToolbar] = useState(false);
  const [activeWorkspaceName, setActiveWorkspaceName] = useState<'Essentials' | 'Photography' | 'Compositing' | 'Retouch'>('Essentials');
  const [showTemplatesDrawer, setShowTemplatesDrawer] = useState(false);
  const [snapPopoverOpen, setSnapPopoverOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const placeLayerInputRef = useRef<HTMLInputElement | null>(null);
  const abrInputRef = useRef<HTMLInputElement | null>(null);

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
      if (snapPopoverOpen) {
        setSnapPopoverOpen(false);
        detail?.cancelled?.push('Snap Options');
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
    const clampedTop = hasRect ? Math.max(44, Math.min(rect.top, vh - 260)) : 120;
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
        { label: 'Open Image, RAW, PSD, SVG or .pmaster...', shortcut: 'Ctrl+O', action: () => { fileInputRef.current?.click(); close(); } },
        { label: 'Place Embedded / Stack Images...', action: () => { placeLayerInputRef.current?.click(); close(); } },
        { label: 'Multi-Photo Merge (HDR / Pano / Focus)...', action: () => { setMultiMergeModalOpen(true); close(); } },
        { label: 'Capture from Camera...', action: () => { setCameraModalOpen(true); close(); } },
        { label: 'Batch Process Photos...', dividerBefore: true, action: () => { openBatchModal(); close(); } },
        { label: 'Browse Templates Studio...', action: () => { setShowTemplatesDrawer(true); close(); } },
        { label: 'Save Project Locally', shortcut: 'Ctrl+S', dividerBefore: true, action: () => { saveCurrentProject(); close(); } },
        { label: 'Print & Prepress Studio...', shortcut: 'Ctrl+P', action: () => { openPrintModal(); close(); } },
        { label: 'Export Photograph / PSD / SVG / PDF...', shortcut: 'Ctrl+E', action: () => { setExportModalOpen(true); close(); } },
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
        { label: 'Cut', shortcut: 'Ctrl+X', dividerBefore: true, action: () => { void cutSelectionToClipboard(); close(); } },
        { label: 'Copy', shortcut: 'Ctrl+C', action: () => { void copySelectionToClipboard(false); close(); } },
        { label: 'Copy Merged', shortcut: 'Ctrl+Shift+C', action: () => { void copySelectionToClipboard(true); close(); } },
        { label: 'Paste', shortcut: 'Ctrl+V', action: () => { void pasteClipboard({ inPlace: false }); close(); } },
        { label: 'Paste in Place', shortcut: 'Ctrl+Shift+V', action: () => { void pasteClipboard({ inPlace: true }); close(); } },
        ...(clipboard && selection
          ? [{ label: 'Paste Into Selection', action: () => { void pasteClipboard({ intoSelection: true }); close(); } }]
          : []),
        { label: 'Clear Selection Pixels', shortcut: 'Del', action: () => { void clearSelectionPixels().then((ok) => { if (ok && selection) setSelection(null); }); close(); } },
        { label: 'Free Transform Layer', shortcut: 'Ctrl+T', dividerBefore: true, checked: freeTransformActive, action: () => { setFreeTransformActive(!freeTransformActive); close(); } },
        { label: 'Content-Aware Scale...', shortcut: 'Alt+Shift+Ctrl+C', action: () => { setContentAwareScaleModalOpen(true); close(); } },
        { label: 'Mesh & Puppet Warp Studio...', shortcut: 'Ctrl+Alt+W', action: () => { setMeshWarpModalOpen(true); close(); } },
        { label: 'Layer via Copy', shortcut: 'Ctrl+J', action: () => { void copySelectionToLayer(); close(); } },
        { label: 'Layer via Cut', shortcut: 'Ctrl+Shift+J', action: () => { void cutSelectionToLayer(); close(); } },
        { label: 'Fill with Foreground', shortcut: 'Alt+Bksp', dividerBefore: true, action: () => { void fillSelectionArea(brushColor); close(); } },
        { label: 'Fill with Background', shortcut: 'Ctrl+Bksp', action: () => { void fillSelectionArea(backgroundColor); close(); } },
        { label: 'Stroke Selection', action: () => { void strokeSelectionBorder(); close(); } },
        { label: 'Swap Foreground / Background', shortcut: 'X', dividerBefore: true, action: () => { swapFgBgColors(); close(); } },
        { label: 'Reset All Edits', action: () => { resetAllEdits(); close(); } },
        { label: 'Studio Settings & Theme...', dividerBefore: true, action: () => { setSettingsModalOpen(true); close(); } }
      );
    } else if (menu === 'Image') {
      const currentDepth: ColorBitDepth = activeDoc?.bitDepth ?? 8;
      items.push(
        { label: 'Image Size...', shortcut: 'Alt+Ctrl+I', action: () => { setImageSizeModalOpen(true); close(); } },
        { label: 'AI Resolution Enhancer...', shortcut: 'Alt+Ctrl+U', action: () => { setResolutionModalOpen(true); close(); } },
        { label: 'Canvas Size...', shortcut: 'Alt+Ctrl+C', action: () => { setCanvasSizeModalOpen(true); close(); } },
        { label: 'Mode: 8-bit / Channel', dividerBefore: true, checked: currentDepth === 8, action: () => { setDocumentBitDepth(8); close(); } },
        { label: 'Mode: 16-bit / Channel', checked: currentDepth === 16, action: () => { setDocumentBitDepth(16); close(); } },
        { label: 'Mode: 32-bit HDR / Channel', checked: currentDepth === 32, action: () => { setDocumentBitDepth(32); close(); } },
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
        { label: 'AI Resolution & Clarity Studio...', action: () => { setResolutionModalOpen(true); close(); } },
        { label: 'Batch AI Enhance Gallery...', action: () => { openBatchModal(); close(); } },
        { label: 'Recommend 5 Presets (Gemini Vision)', dividerBefore: true, action: () => { setRightPanelTab('presets'); recommendPresetsForPhoto(true); close(); } }
      );
    } else if (menu === 'Layer') {
      items.push(
        { label: 'Open Layers Panel', shortcut: 'F7', action: () => { setRightPanelCollapsed(false); setRightPanelTab('layers'); close(); } },
        { label: 'Place & Stack Images...', dividerBefore: true, action: () => { placeLayerInputRef.current?.click(); close(); } },
        { label: 'New Paint Layer', action: () => { addLayer('paint'); setRightPanelTab('layers'); close(); } },
        { label: 'New Text Layer', action: () => { addLayer('text', { textContent: 'PHOTO MASTER', textColor: '#ffffff', fontSize: 48, x: 0.5, y: 0.8 }); close(); } },
        { label: 'New Adjustment Layer: Curves', action: () => { addAdjustmentLayerPreset('curves'); setRightPanelTab('properties'); close(); } },
        { label: 'New Adjustment Layer: Levels', action: () => { addAdjustmentLayerPreset('levels'); setRightPanelTab('properties'); close(); } },
        { label: 'New Adjustment Layer: Hue/Saturation', action: () => { addAdjustmentLayerPreset('hue-sat'); setRightPanelTab('properties'); close(); } },
        { label: 'New Adjustment Layer: Black & White', action: () => { addAdjustmentLayerPreset('bw'); setRightPanelTab('properties'); close(); } },
        { label: 'Duplicate Active Layer', shortcut: 'Ctrl+J', dividerBefore: true, action: () => { if (activeDoc) duplicateLayer(activeDoc.selectedLayerId); close(); } },
        { label: 'Convert to Smart Object', action: () => { if (activeDoc) convertLayerToSmartObject(activeDoc.selectedLayerId); close(); } },
        { label: 'Create / Release Clipping Mask', action: () => { if (activeDoc) toggleClippingMask(activeDoc.selectedLayerId); close(); } },
        { label: 'Invert Layer Mask', shortcut: 'Ctrl+I', action: () => { invertLayerMask(); close(); } },
        { label: 'Group Active Layer', shortcut: 'Ctrl+G', action: () => { groupSelectedLayer(); close(); } },
        { label: 'Merge Down', shortcut: 'Ctrl+E', dividerBefore: true, action: () => { if (activeDoc) mergeDownLayer(activeDoc.selectedLayerId); close(); } },
        { label: 'Flatten Image', action: () => { flattenAllLayers(); close(); } },
        { label: 'Auto-Blend Stacked Layers', action: () => { autoBlendLayers(); setRightPanelTab('layers'); close(); } },
        { label: 'Frequency Separation (Tone + Texture)', action: () => { void runFrequencySeparation(); setRightPanelTab('layers'); close(); } },
        { label: 'New Artboard', action: () => { addArtboard(); close(); } },
        { label: 'Flatten and Export Layer (PNG)', action: () => { if (activeDoc) flattenAndExportLayer(activeDoc.selectedLayerId); close(); } },
        { label: 'Delete Active Layer', dividerBefore: true, action: () => { if (activeDoc) deleteLayer(activeDoc.selectedLayerId); close(); } }
      );
    } else if (menu === 'Select') {
      items.push(
        { label: 'All Canvas', shortcut: 'Ctrl+A', action: () => { setSelection({ x: 0, y: 0, width: 1, height: 1, shape: 'rect' }); close(); } },
        { label: 'Deselect', shortcut: 'Ctrl+D', action: () => { setSelection(null); close(); } },
        { label: 'Inverse Selection', shortcut: 'Ctrl+Shift+I', action: () => { invertActiveSelection(); close(); } },
        { label: 'Color Range (CIELAB)...', dividerBefore: true, action: () => { setColorRangeModalOpen(true); close(); } },
        { label: 'Select & Mask...', shortcut: 'Alt+Ctrl+R', action: () => { setSelectAndMaskModalOpen(true); close(); } },
        { label: 'Modify: Expand +8px', dividerBefore: true, action: () => { modifyActiveSelection(8); close(); } },
        { label: 'Modify: Contract -8px', action: () => { modifyActiveSelection(-8); close(); } },
        { label: 'Save Selection to Alpha Channel...', dividerBefore: true, action: () => { saveActiveSelectionChannel(); setRightPanelTab('channels'); close(); } },
        { label: 'Quick Mask Mode', shortcut: 'Q', checked: quickMaskMode, action: () => { setQuickMaskMode(!quickMaskMode); close(); } }
      );
    } else if (menu === 'Filter') {
      items.push(
        { label: 'Liquify Warp Studio...', shortcut: 'Shift+Ctrl+X', action: () => { setLiquifyModalOpen(true); close(); } },
        { label: 'Frequency Separation Retouch', action: () => { void runFrequencySeparation(); setRightPanelTab('layers'); close(); } },
        { label: 'Multi-Photo Merge (HDR / Pano)...', action: () => { setMultiMergeModalOpen(true); close(); } },
        { label: 'High Pass Detail (18)', dividerBefore: true, action: () => { updateManualAdjustment('creative', { blur: 0, blurType: 'gaussian', glow: 0, halftone: 0, duotone: false, duotoneShadow: '#000', duotoneHighlight: '#fff', posterize: 0, sketch: 0, watercolor: 0, highPass: 18 }); setRightPanelTab('adjustments'); close(); } },
        { label: 'Gaussian Blur', action: () => { updateManualAdjustment('creative', { blur: 4, blurType: 'gaussian', glow: 0, halftone: 0, duotone: false, duotoneShadow: '#000', duotoneHighlight: '#fff', posterize: 0, sketch: 0, watercolor: 0, highPass: 0 }); setRightPanelTab('adjustments'); close(); } },
        { label: 'Motion Blur', action: () => { updateManualAdjustment('creative', { blur: 6, blurType: 'motion', glow: 0, halftone: 0, duotone: false, duotoneShadow: '#000', duotoneHighlight: '#fff', posterize: 0, sketch: 0, watercolor: 0, highPass: 0 }); setRightPanelTab('adjustments'); close(); } },
        { label: 'Lens Blur (Bokeh)', action: () => { updateManualAdjustment('creative', { blur: 5, blurType: 'lens', glow: 0, halftone: 0, duotone: false, duotoneShadow: '#000', duotoneHighlight: '#fff', posterize: 0, sketch: 0, watercolor: 0, highPass: 0 }); setRightPanelTab('adjustments'); close(); } },
        { label: 'Dreamy Glow', dividerBefore: true, action: () => { applyPreset('cre-dreamy-glow', 85); close(); } },
        { label: 'Pencil Sketch', action: () => { updateManualAdjustment('creative', { blur: 0, blurType: 'gaussian', glow: 0, halftone: 0, duotone: false, duotoneShadow: '#000', duotoneHighlight: '#fff', posterize: 0, sketch: 85, watercolor: 0, highPass: 0 }); setRightPanelTab('adjustments'); close(); } },
        { label: 'Watercolor Paint', action: () => { updateManualAdjustment('creative', { blur: 0, blurType: 'gaussian', glow: 0, halftone: 0, duotone: false, duotoneShadow: '#000', duotoneHighlight: '#fff', posterize: 0, sketch: 0, watercolor: 65, highPass: 0 }); setRightPanelTab('adjustments'); close(); } }
      );
    } else if (menu === 'View') {
      items.push(
        { label: 'Zoom In', shortcut: 'Ctrl++', action: () => { setZoom(Math.min(8, Number((zoom * 1.25).toFixed(2)))); close(); } },
        { label: 'Zoom Out', shortcut: 'Ctrl+-', action: () => { setZoom(Math.max(0.15, Number((zoom / 1.25).toFixed(2)))); close(); } },
        { label: 'Fit / 100% Actual Pixels', shortcut: 'Ctrl+0', action: () => { setZoom(1); setPan({ x: 0, y: 0 }); close(); } },
        { label: 'Rulers & Guides', shortcut: 'Ctrl+R', dividerBefore: true, checked: showRulers, action: () => { setShowRulers(!showRulers); close(); } },
        { label: 'Reference Lines Display', checked: snapModes.showReferenceLines, action: () => { toggleSnapModeFlag('showReferenceLines'); close(); } },
        { label: 'Pixel / Layout Grid', checked: showGrid, action: () => { setShowGrid(!showGrid); close(); } },
        { label: 'Snap Mode (CAD + Guides)', checked: snapToGuides, action: () => { setSnapToGuides(!snapToGuides); close(); } },
        { label: 'Snap: Endpoint', checked: snapModes.endpoint, action: () => { toggleSnapModeFlag('endpoint'); close(); } },
        { label: 'Snap: Midpoint', checked: snapModes.midpoint, action: () => { toggleSnapModeFlag('midpoint'); close(); } },
        { label: 'Snap: Intersection', checked: snapModes.intersection, action: () => { toggleSnapModeFlag('intersection'); close(); } },
        { label: 'Snap: Perpendicular', checked: snapModes.perpendicular, action: () => { toggleSnapModeFlag('perpendicular'); close(); } },
        { label: 'Snap: Tangent', checked: snapModes.tangent, action: () => { toggleSnapModeFlag('tangent'); close(); } },
        { label: 'Snap: Quadrant', checked: snapModes.quadrant, action: () => { toggleSnapModeFlag('quadrant'); close(); } },
        { label: 'Snap: Polar Tracking', checked: snapModes.polar, action: () => { toggleSnapModeFlag('polar'); close(); } },
        { label: 'Snap: Smart Spacing', checked: snapModes.smartSpacing, action: () => { toggleSnapModeFlag('smartSpacing'); close(); } },
        { label: 'Add Horizontal Reference (50%)', dividerBefore: true, action: () => { addCanvasGuide('h', 0.5); close(); } },
        { label: 'Add Vertical Reference (50%)', action: () => { addCanvasGuide('v', 0.5); close(); } },
        { label: 'Clear All Reference Guides', action: () => { clearCanvasGuides(); close(); } },
        { label: 'Soft Proof: sRGB (Web Standard)', dividerBefore: true, checked: proofProfile === 'srgb', action: () => { setProofProfile('srgb'); close(); } },
        { label: 'Soft Proof: Display P3', checked: proofProfile === 'display-p3', action: () => { setProofProfile('display-p3'); close(); } },
        { label: 'Soft Proof: Adobe RGB', checked: proofProfile === 'adobe-rgb', action: () => { setProofProfile('adobe-rgb'); close(); } },
        { label: 'Soft Proof: ProPhoto RGB (ROMM)', checked: proofProfile === 'prophoto-rgb', action: () => { setProofProfile('prophoto-rgb'); close(); } },
        { label: 'Soft Proof: CMYK Press Sim', checked: proofProfile === 'cmyk-sim', action: () => { setProofProfile('cmyk-sim'); close(); } },
        { label: 'Soft Proof: US SWOP v2 CMYK', checked: proofProfile === 'cmyk-swop', action: () => { setProofProfile('cmyk-swop'); close(); } },
        { label: 'CMYK Gamut Warning', checked: showGamutWarning, action: () => { setShowGamutWarning(!showGamutWarning); close(); } },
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
        { label: 'Timeline (Motion)', checked: rightPanelTab === 'timeline', action: () => { setRightPanelCollapsed(false); setRightPanelTab('timeline'); close(); } },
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
                {translate(language, MENU_LABEL_KEYS[menu])}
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

          <PWAInstallButton compact />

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

      {/* 2. PHOTOSHOP TOOL OPTIONS BAR (UI2 Editor Mode) */}
      {activeDoc && !showHomeScreen && screenMode !== 'fullscreen' && (
        <div className="h-9 px-2.5 flex items-center justify-between gap-3 border-b border-zinc-300 dark:border-[#35353a] bg-zinc-50 dark:bg-[#2a2a2e] shrink-0 overflow-x-auto select-none">
          {/* Context-Sensitive Tool Options */}
          <div className="flex items-center gap-2 text-xs min-w-0">
            <button
              type="button"
              onClick={() => setShowHomeScreen(true)}
              title="Home Screen"
              aria-label="Home Screen"
              className="p-1 rounded-xs text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-[#38383d] shrink-0"
            >
              <Home className="w-3.5 h-3.5" />
            </button>
            <div className="h-4 w-px bg-zinc-300 dark:bg-[#3e3e44]" />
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
              activeTool === 'color-replacement' ||
              activeTool === 'mixer-brush' ||
              activeTool === 'eraser' ||
              activeTool === 'background-eraser' ||
              activeTool === 'healing' ||
              activeTool === 'healing-brush' ||
              activeTool === 'red-eye' ||
              activeTool === 'retouch' ||
              activeTool === 'sharpen' ||
              activeTool === 'smudge' ||
              activeTool === 'dodge-burn' ||
              activeTool === 'clone-stamp' ||
              activeTool === 'pattern-stamp' ||
              activeTool === 'history-brush' ||
              activeTool === 'art-history-brush' ||
              activeTool === 'gradient' ||
              activeTool === 'pen' ||
              activeTool === 'freeform-pen') && (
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
                {(activeTool === 'brush' ||
                  activeTool === 'eraser' ||
                  activeTool === 'background-eraser' ||
                  activeTool === 'color-replacement' ||
                  activeTool === 'mixer-brush') && (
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
                {(activeTool === 'brush' ||
                  activeTool === 'pencil' ||
                  activeTool === 'color-replacement' ||
                  activeTool === 'mixer-brush' ||
                  activeTool === 'pattern-stamp') && (
                  <>
                    <select
                      aria-label="Brush Blend Mode"
                      value={brushBlendMode}
                      onChange={(e) => setBrushBlendMode(e.target.value as BlendMode)}
                      title="Stroke Blend Mode"
                      className="px-1.5 py-0.5 rounded text-[11px] bg-zinc-100 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700"
                    >
                      {BRUSH_BLEND_GROUPS.map((groupName) => (
                        <optgroup key={groupName} label={groupName}>
                          {PHOTOSHOP_BLEND_MODES.filter((m) => m.group === groupName).map((m) => (
                            <option key={m.value} value={m.value}>
                              {m.label}
                            </option>
                          ))}
                        </optgroup>
                      ))}
                    </select>
                    {(activeTool === 'brush' || activeTool === 'pencil') && (
                      <>
                        <select
                          aria-label="Brush Symmetry"
                          value={brushSymmetryCount}
                          onChange={(e) => setBrushSymmetryCount(Number(e.target.value))}
                          title="Radial Mandala Symmetry Axes"
                          className="px-1.5 py-0.5 rounded text-[11px] bg-zinc-100 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700"
                        >
                          <option value={1}>Sym: Off</option>
                          <option value={2}>Sym: 2×</option>
                          <option value={4}>Sym: 4×</option>
                          <option value={6}>Sym: 6×</option>
                          <option value={8}>Sym: 8×</option>
                          <option value={12}>Sym: 12×</option>
                        </select>
                        <button
                          type="button"
                          onClick={() => setBrushDualTip(!brushDualTip)}
                          title="Dual-Tip Bristle Scatter Dynamics"
                          className={`px-2 py-0.5 rounded text-[11px] font-medium whitespace-nowrap ${
                            brushDualTip
                              ? 'bg-sky-500 text-white'
                              : 'bg-zinc-200/80 dark:bg-[#323237] hover:bg-zinc-300 dark:hover:bg-[#3d3d44] text-zinc-700 dark:text-zinc-200'
                          }`}
                        >
                          Dual Tip
                        </button>
                      </>
                    )}
                  </>
                )}
                {activeTool !== 'gradient' &&
                  activeTool !== 'pen' &&
                  activeTool !== 'freeform-pen' && (
                  <>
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
                    <button
                      type="button"
                      onClick={() => setPressureSensitivity(!pressureSensitivity)}
                      title="Modulate stroke size and opacity with stylus/pen pressure"
                      className={`px-2 py-0.5 rounded text-[11px] font-medium whitespace-nowrap ${
                        pressureSensitivity
                          ? 'bg-amber-500 text-zinc-950 font-semibold'
                          : 'bg-zinc-200/80 dark:bg-[#323237] text-zinc-600 dark:text-zinc-300'
                      }`}
                    >
                      Pressure
                    </button>
                  </>
                )}
                {(activeTool === 'pen' || activeTool === 'freeform-pen') && (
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
                    {activeTool === 'pen' && (
                      <button
                        type="button"
                        onClick={() => window.dispatchEvent(new CustomEvent('photomaster-commit-pen'))}
                        className="px-2 py-0.5 rounded bg-sky-500/20 hover:bg-sky-500 hover:text-white text-sky-600 dark:text-sky-400 text-[11px] font-medium whitespace-nowrap"
                      >
                        {editingPathId ? 'Save Node Edits' : 'Commit Path'}
                      </button>
                    )}
                    {editingPathId && (
                      <button
                        type="button"
                        onClick={() => setEditingPathId(null)}
                        title="Exit saved path node editing"
                        className="px-2 py-0.5 rounded bg-amber-500/20 text-amber-600 dark:text-amber-400 text-[11px] font-medium whitespace-nowrap"
                      >
                        Editing Nodes ×
                      </button>
                    )}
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
                {(activeTool === 'brush' ||
                  activeTool === 'pencil' ||
                  activeTool === 'color-replacement' ||
                  activeTool === 'mixer-brush' ||
                  activeTool === 'pattern-stamp' ||
                  activeTool === 'gradient' ||
                  activeTool === 'pen' ||
                  activeTool === 'freeform-pen') && (
                    <input
                      type="color"
                      value={brushColor}
                      onChange={(e) => setBrushColor(e.target.value)}
                      title="Stroke Color"
                      className="w-5 h-5 rounded cursor-pointer bg-transparent"
                    />
                  )}
                {activeTool === 'color-replacement' && (
                  <label className="flex items-center gap-1.5 text-[11px] text-zinc-500">
                    Tolerance
                    <input
                      type="range"
                      aria-label="Color Replacement Tolerance"
                      min={5}
                      max={100}
                      value={toolTolerance}
                      onChange={(e) => setToolTolerance(Number(e.target.value))}
                      className="w-16 studio-slider"
                    />
                    <span className="font-mono-nums w-6">{toolTolerance}</span>
                  </label>
                )}
                {activeTool === 'mixer-brush' && (
                  <label className="flex items-center gap-1.5 text-[11px] text-zinc-500">
                    Wetness
                    <input
                      type="range"
                      aria-label="Mixer Brush Wetness"
                      min={5}
                      max={100}
                      value={brushFlow}
                      onChange={(e) => setBrushFlow(Number(e.target.value))}
                      className="w-16 studio-slider"
                    />
                    <span className="font-mono-nums w-7">{brushFlow}%</span>
                  </label>
                )}
                {activeTool === 'pattern-stamp' && (
                  <div className="flex items-center gap-1.5">
                    <select
                      aria-label="Pattern Preset"
                      value={patternPreset}
                      onChange={(e) => setPatternPreset(e.target.value as PatternStampPreset)}
                      className="px-1.5 py-0.5 rounded text-[11px] bg-zinc-100 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700"
                    >
                      <option value="crosshatch">Crosshatch</option>
                      <option value="checker">Checker</option>
                      <option value="stripes">Stripes</option>
                      <option value="dots">Dots</option>
                      <option value="grid">Grid</option>
                      <option value="carbon">Carbon</option>
                    </select>
                    <label className="flex items-center gap-1 text-[11px] text-zinc-500">
                      Scale
                      <input
                        type="range"
                        aria-label="Pattern Scale"
                        min={8}
                        max={48}
                        value={patternScale}
                        onChange={(e) => setPatternScale(Number(e.target.value))}
                        className="w-12 studio-slider"
                      />
                      <span className="font-mono-nums w-7">{patternScale}px</span>
                    </label>
                    <label className="px-1.5 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 hover:bg-amber-500 hover:text-zinc-950 text-[10px] font-medium cursor-pointer border border-zinc-200 dark:border-zinc-700 whitespace-nowrap">
                      + .PAT
                      <input
                        type="file"
                        accept=".pat"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) void importPatPatternFile(f);
                          e.target.value = '';
                        }}
                      />
                    </label>
                  </div>
                )}
                {activeTool === 'gradient' && (
                  <div className="flex items-center gap-1.5">
                    <div className="flex items-center gap-0.5 bg-zinc-200/70 dark:bg-[#19191b] p-0.5 rounded">
                      {(['linear', 'radial', 'angle', 'reflected', 'diamond'] as GradientType[]).map((gKind) => (
                        <button
                          key={gKind}
                          type="button"
                          onClick={() => setGradientType(gKind)}
                          className={`px-1.5 py-0.5 rounded text-[11px] capitalize ${
                            gradientType === gKind
                              ? 'bg-amber-500 text-zinc-950 font-semibold'
                              : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100'
                          }`}
                        >
                          {gKind}
                        </button>
                      ))}
                    </div>
                    <div className="flex items-center gap-0.5 bg-zinc-200/70 dark:bg-[#19191b] p-0.5 rounded">
                      {([
                        ['fg-transparent', 'FG→Trans'],
                        ['fg-bg', 'FG→BG'],
                        ['bw', 'B&W'],
                      ] as Array<[GradientColorMode, string]>).map(([mode, label]) => (
                        <button
                          key={mode}
                          type="button"
                          onClick={() => setGradientColorMode(mode)}
                          className={`px-1.5 py-0.5 rounded text-[10px] font-medium ${
                            gradientColorMode === mode
                              ? 'bg-sky-500 text-white font-semibold'
                              : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100'
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                {(activeTool === 'clone-stamp' ||
                  activeTool === 'healing' ||
                  activeTool === 'healing-brush') && (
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
              activeTool === 'single-row-marquee' ||
              activeTool === 'single-column-marquee' ||
              activeTool === 'lasso' ||
              activeTool === 'polygonal-lasso' ||
              activeTool === 'magnetic-lasso' ||
              activeTool === 'quick-selection' ||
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

            {(activeTool === 'magic-wand' ||
              activeTool === 'quick-selection' ||
              activeTool === 'paint-bucket' ||
              activeTool === 'pattern-drop' ||
              activeTool === 'magic-eraser' ||
              activeTool === 'background-eraser') && (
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
                {activeTool !== 'background-eraser' && (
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
                )}
                {(activeTool === 'paint-bucket' || activeTool === 'pattern-drop') && (
                  <>
                    <button
                      type="button"
                      onClick={() => setBucketSampleAllLayers(!bucketSampleAllLayers)}
                      title="Sample composite of all layers vs current layer only"
                      className={`px-2 py-0.5 rounded text-[11px] font-medium whitespace-nowrap ${
                        bucketSampleAllLayers
                          ? 'bg-sky-500 text-white font-semibold'
                          : 'bg-zinc-200/80 dark:bg-[#323237] text-zinc-600 dark:text-zinc-300'
                      }`}
                    >
                      Sample: {bucketSampleAllLayers ? 'All Layers' : 'Current'}
                    </button>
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
                    {activeTool === 'pattern-drop' && (
                      <>
                        <select
                          aria-label="Pattern Drop Preset"
                          value={patternPreset}
                          onChange={(e) => setPatternPreset(e.target.value as PatternStampPreset)}
                          className="px-1.5 py-0.5 rounded text-[11px] bg-zinc-100 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700"
                        >
                          <option value="crosshatch">Crosshatch</option>
                          <option value="checker">Checker</option>
                          <option value="stripes">Stripes</option>
                          <option value="dots">Dots</option>
                          <option value="grid">Grid</option>
                          <option value="carbon">Carbon</option>
                        </select>
                        <label className="flex items-center gap-1 text-[11px] text-zinc-500">
                          Scale
                          <input
                            type="range"
                            aria-label="Pattern Drop Scale"
                            min={8}
                            max={48}
                            value={patternScale}
                            onChange={(e) => setPatternScale(Number(e.target.value))}
                            className="w-12 studio-slider"
                          />
                          <span className="font-mono-nums w-7">{patternScale}px</span>
                        </label>
                      </>
                    )}
                  </>
                )}
              </div>
            )}

            {(activeTool === 'crop' || activeTool === 'perspective-crop') && (
              <div className="flex items-center gap-1.5">
                {activeTool === 'crop' && (
                  <>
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
                  </>
                )}
                {activeTool === 'perspective-crop' && (
                  <>
                    <span className="text-[11px] text-zinc-500 hidden xl:inline whitespace-nowrap">
                      Drag 4 corner pins to rectify
                    </span>
                    <button
                      type="button"
                      onClick={() => window.dispatchEvent(new CustomEvent('photomaster-apply-perspective'))}
                      className="px-2.5 py-0.5 rounded bg-sky-500 hover:bg-sky-400 text-white text-[11px] font-semibold whitespace-nowrap"
                    >
                      Apply Perspective
                    </button>
                    <button
                      type="button"
                      onClick={() => window.dispatchEvent(new CustomEvent('photomaster-reset-perspective'))}
                      className="px-2 py-0.5 rounded bg-zinc-200/80 dark:bg-[#323237] hover:bg-zinc-300 dark:hover:bg-[#3d3d44] text-[11px] whitespace-nowrap"
                    >
                      Reset Pins
                    </button>
                  </>
                )}
                {activeDoc?.crop && (
                  <button
                    onClick={() => {
                      applyCropRect(null);
                      showToast('Crop cleared');
                    }}
                    className="px-1.5 py-0.5 rounded text-[11px] bg-zinc-100 dark:bg-zinc-800 text-zinc-500 hover:text-rose-500"
                  >
                    Reset Crop
                  </button>
                )}
              </div>
            )}

            {activeTool === 'shape' && (
              <div className="flex items-center gap-1.5">
                {(['rounded', 'rectangle', 'circle', 'polygon', 'badge', 'line'] as const).map((kind) => (
                  <button
                    key={kind}
                    onClick={() => setShapeKindChoice(kind)}
                    className={`px-2 py-0.5 rounded text-[11px] capitalize transition-colors ${
                      shapeKindChoice === kind
                        ? 'bg-amber-500 text-zinc-950 font-semibold'
                        : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100'
                    }`}
                  >
                    {kind === 'badge' ? 'custom' : kind}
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

            {(activeTool === 'text' ||
              activeTool === 'vertical-text' ||
              activeTool === 'text-mask' ||
              activeTool === 'vertical-text-mask') && (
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
                    <label className="hidden xl:flex items-center gap-1 text-[10px] text-zinc-500" title="Outline Stroke Width">
                      Stroke
                      <input
                        type="number"
                        min={0}
                        max={20}
                        value={selectedLayer.textStrokeWidth ?? 0}
                        onChange={(e) =>
                          updateLayerProps(selectedLayer.id, { textStrokeWidth: Math.max(0, Number(e.target.value) || 0) }, false)
                        }
                        className="w-9 px-1 py-0.5 rounded font-mono-nums bg-zinc-100 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700"
                      />
                    </label>
                    <select
                      aria-label="Text Warp Style"
                      value={selectedLayer.textWarp ?? 'none'}
                      onChange={(e) => updateLayerProps(selectedLayer.id, { textWarp: e.target.value as TextWarpMode }, true)}
                      title="Envelope Text Warp"
                      className="px-1 py-0.5 rounded text-[10px] bg-zinc-100 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700"
                    >
                      <option value="none">No Warp</option>
                      <option value="arc">Arc</option>
                      <option value="wave">Wave</option>
                      <option value="flag">Flag</option>
                    </select>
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
                  onClick={() => setZoom(Math.max(0.15, Number((zoom / 1.25).toFixed(2))))}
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
                  onClick={() => setZoom(Math.min(8, Number((zoom * 1.25).toFixed(2))))}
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
                    {(freeTransformActive ||
                      Math.abs(selectedLayer.skewX ?? 0) > 0.1 ||
                      Math.abs(selectedLayer.skewY ?? 0) > 0.1) && (
                      <div className="flex items-center gap-1 pl-1 border-l border-zinc-300 dark:border-[#3e3e44] text-[10px] font-mono-nums text-zinc-500">
                        <span>Skew</span>
                        <input
                          type="number"
                          min={-45}
                          max={45}
                          aria-label="Layer Skew X Degrees"
                          value={Math.round(selectedLayer.skewX ?? 0)}
                          onChange={(e) => updateLayerProps(selectedLayer.id, { skewX: Number(e.target.value) || 0 }, false)}
                          className="w-10 px-1 py-0.5 rounded bg-white dark:bg-zinc-800 border border-zinc-300 dark:border-zinc-700 text-zinc-800 dark:text-zinc-100"
                        />
                        <input
                          type="number"
                          min={-45}
                          max={45}
                          aria-label="Layer Skew Y Degrees"
                          value={Math.round(selectedLayer.skewY ?? 0)}
                          onChange={(e) => updateLayerProps(selectedLayer.id, { skewY: Number(e.target.value) || 0 }, false)}
                          className="w-10 px-1 py-0.5 rounded bg-white dark:bg-zinc-800 border border-zinc-300 dark:border-zinc-700 text-zinc-800 dark:text-zinc-100"
                        />
                        {(Math.abs(selectedLayer.skewX ?? 0) > 0.1 || Math.abs(selectedLayer.skewY ?? 0) > 0.1) && (
                          <button
                            type="button"
                            onClick={() => updateLayerProps(selectedLayer.id, { skewX: 0, skewY: 0 }, true)}
                            className="px-1.5 py-0.5 rounded bg-zinc-200/80 dark:bg-[#323237] hover:text-rose-500"
                          >
                            0°
                          </button>
                        )}
                      </div>
                    )}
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

            {(activeTool === 'eyedropper' || activeTool === 'color-sampler') && (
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
                {activeTool === 'eyedropper' ? (
                  <>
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
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => window.dispatchEvent(new CustomEvent('photomaster-clear-samplers'))}
                    className="px-2 py-0.5 rounded bg-zinc-200/80 dark:bg-[#323237] hover:bg-rose-500 hover:text-white text-[11px] whitespace-nowrap"
                  >
                    Clear Samplers
                  </button>
                )}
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

            {(activeTool === 'note' ||
              activeTool === 'count' ||
              activeTool === 'slice' ||
              activeTool === 'slice-select' ||
              activeTool === 'rotate-view' ||
              activeTool === 'patch' ||
              activeTool === 'content-aware-move' ||
              activeTool === 'path-select' ||
              activeTool === 'direct-select' ||
              activeTool === 'add-anchor' ||
              activeTool === 'delete-anchor' ||
              activeTool === 'convert-point') && (
              <div className="flex items-center gap-1.5">
                {activeTool === 'note' && (
                  <>
                    <span className="text-[11px] text-zinc-500 whitespace-nowrap">Click canvas to drop sticky note</span>
                    <button
                      type="button"
                      onClick={() => window.dispatchEvent(new CustomEvent('photomaster-clear-notes'))}
                      className="px-2 py-0.5 rounded bg-zinc-200/80 dark:bg-[#323237] hover:bg-rose-500 hover:text-white text-[11px] whitespace-nowrap"
                    >
                      Clear Notes
                    </button>
                  </>
                )}
                {activeTool === 'count' && (
                  <>
                    <span className="text-[11px] text-zinc-500 whitespace-nowrap">Click canvas to drop numbered markers</span>
                    <button
                      type="button"
                      onClick={() => window.dispatchEvent(new CustomEvent('photomaster-clear-counts'))}
                      className="px-2 py-0.5 rounded bg-zinc-200/80 dark:bg-[#323237] hover:bg-rose-500 hover:text-white text-[11px] whitespace-nowrap"
                    >
                      Clear Counts
                    </button>
                  </>
                )}
                {(activeTool === 'slice' || activeTool === 'slice-select') && (
                  <>
                    <span className="text-[11px] text-zinc-500 whitespace-nowrap">
                      {activeTool === 'slice'
                        ? 'Drag to create web/export slice regions'
                        : 'Click or drag slice to reposition · Backspace deletes'}
                    </span>
                    <button
                      type="button"
                      onClick={() => window.dispatchEvent(new CustomEvent('photomaster-export-slices'))}
                      className="px-2 py-0.5 rounded bg-amber-500 hover:bg-amber-400 text-zinc-950 font-semibold text-[11px] whitespace-nowrap"
                    >
                      Export Slices
                    </button>
                    <button
                      type="button"
                      onClick={() => window.dispatchEvent(new CustomEvent('photomaster-clear-slices'))}
                      className="px-2 py-0.5 rounded bg-zinc-200/80 dark:bg-[#323237] hover:bg-rose-500 hover:text-white text-[11px] whitespace-nowrap"
                    >
                      Clear Slices
                    </button>
                  </>
                )}
                {activeTool === 'rotate-view' && (
                  <>
                    <span className="text-[11px] font-mono-nums text-zinc-500 whitespace-nowrap">
                      Angle: {(activeDoc?.transform?.straighten ?? 0).toFixed(1)}°
                    </span>
                    <button
                      type="button"
                      onClick={() => updateTransform({ straighten: 0 }, 'Reset View Angle')}
                      className="px-2 py-0.5 rounded bg-zinc-200/80 dark:bg-[#323237] hover:bg-sky-500 hover:text-white text-[11px] whitespace-nowrap"
                    >
                      Reset View
                    </button>
                  </>
                )}
                {(activeTool === 'patch' || activeTool === 'content-aware-move') && (
                  <span className="text-[11px] text-zinc-500 whitespace-nowrap">
                    {activeTool === 'patch'
                      ? 'Drag around blemish or unwanted object to patch seamlessly'
                      : 'Drag selection area to shift content and heal the source gap'}
                  </span>
                )}
                {(activeTool === 'path-select' ||
                  activeTool === 'direct-select' ||
                  activeTool === 'add-anchor' ||
                  activeTool === 'delete-anchor' ||
                  activeTool === 'convert-point') && (
                  <>
                    <span className="text-[11px] text-zinc-500 whitespace-nowrap">
                      {activeTool === 'path-select'
                        ? 'Drag any saved Bezier path to reposition'
                        : activeTool === 'direct-select'
                          ? 'Drag individual Bezier nodes or tangent handles'
                          : activeTool === 'add-anchor'
                            ? 'Click along path segment to insert anchor node'
                            : activeTool === 'delete-anchor'
                              ? 'Click any anchor node to remove it'
                              : 'Click anchor node to toggle sharp corner vs smooth curve'}
                    </span>
                    {!editingPathId && (activeDoc?.savedPaths?.length ?? 0) > 0 && (
                      <button
                        type="button"
                        onClick={() => setEditingPathId(activeDoc!.savedPaths![0].id)}
                        className="px-2 py-0.5 rounded bg-sky-500/20 hover:bg-sky-500 hover:text-white text-sky-600 dark:text-sky-400 text-[11px] whitespace-nowrap"
                      >
                        Load Saved Path
                      </button>
                    )}
                  </>
                )}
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
              <label className="flex items-center justify-between text-[11px] text-zinc-500 pt-1 border-t border-zinc-200 dark:border-zinc-700">
                <span>Pressure Sensitivity</span>
                <input
                  type="checkbox"
                  checked={pressureSensitivity}
                  onChange={(e) => setPressureSensitivity(e.target.checked)}
                  className="accent-amber-500"
                />
              </label>
              <div className="space-y-1 pt-1 border-t border-zinc-200 dark:border-zinc-700">
                <div className="text-[10px] font-semibold text-zinc-500 uppercase tracking-wide">
                  Stylus Pressure Curve
                </div>
                <div className="grid grid-cols-3 gap-1">
                  {(['linear', 'soft', 'firm'] as PressureCurveMode[]).map((curve) => (
                    <button
                      key={curve}
                      type="button"
                      onClick={() => setPressureCurve(curve)}
                      className={`py-1 rounded text-[10px] font-semibold capitalize ${
                        pressureCurve === curve
                          ? 'bg-sky-500 text-white'
                          : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-500'
                      }`}
                    >
                      {curve}
                    </button>
                  ))}
                </div>
              </div>
              <div className="space-y-1.5 pt-1 border-t border-zinc-200 dark:border-zinc-700">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-semibold text-zinc-500 uppercase tracking-wide">
                    Brush Presets (.abr)
                  </span>
                  <button
                    type="button"
                    onClick={() => abrInputRef.current?.click()}
                    className="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-500 hover:bg-amber-500 hover:text-zinc-950 text-[10px] font-semibold"
                  >
                    Import .abr
                  </button>
                </div>
                <select
                  aria-label="Brush Preset"
                  value={activeBrushPresetId}
                  onChange={(e) => applyBrushPreset(e.target.value)}
                  className="w-full px-1.5 py-1 rounded text-[11px] bg-zinc-100 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700"
                >
                  {brushPresets.map((bp) => (
                    <option key={bp.id} value={bp.id}>
                      {bp.name} ({bp.category || bp.source})
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}

        {/* Snap Mode, Reference Lines, Rulers Toggle, Comparison, Undo/Redo, Import, Save & Export */}
        <div className="flex items-center gap-1 shrink-0 relative">
          <div className="flex items-center">
            <button
              type="button"
              aria-label="Toggle Snap Mode"
              aria-pressed={snapModes.enabled}
              onClick={() => setSnapToGuides(!snapModes.enabled)}
              title="Toggle CAD Precision Snap Mode (Endpoint, Midpoint, Intersection, Perpendicular)"
              className={`px-2 py-1 rounded-l-xs text-[11px] font-medium flex items-center gap-1 border transition-colors whitespace-nowrap ${
                snapModes.enabled
                  ? 'bg-emerald-500/15 border-emerald-500/60 text-emerald-600 dark:text-emerald-400'
                  : 'bg-white dark:bg-[#323237] border-zinc-300 dark:border-[#424249] text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100'
              }`}
            >
              <Magnet className="w-3 h-3" />
              <span>Snap</span>
            </button>
            <button
              type="button"
              aria-label="Snap & Reference Settings"
              aria-expanded={snapPopoverOpen}
              onClick={() => setSnapPopoverOpen((v) => !v)}
              title="Configure Snap Modes & Reference Lines"
              className={`px-1.5 py-1 rounded-r-xs text-[11px] border-y border-r transition-colors ${
                snapPopoverOpen || snapModes.showReferenceLines
                  ? 'bg-emerald-500/10 border-emerald-500/50 text-emerald-600 dark:text-emerald-300'
                  : 'bg-white dark:bg-[#323237] border-zinc-300 dark:border-[#424249] text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100'
              }`}
            >
              <Crosshair className="w-3 h-3" />
            </button>
          </div>

          {snapPopoverOpen && (
            <div
              role="dialog"
              aria-label="Snap Mode & Reference Lines Settings"
              className="fixed right-16 top-16 z-50 w-64 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 shadow-2xl p-3 space-y-2.5 text-xs"
            >
              <div className="flex items-center justify-between border-b border-zinc-200 dark:border-zinc-800 pb-2">
                <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                  Snap &amp; Reference Lines
                </span>
                <button
                  type="button"
                  aria-label="Close Snap Settings"
                  onClick={() => setSnapPopoverOpen(false)}
                  className="text-zinc-400 hover:text-zinc-200"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                {(
                  [
                    ['enabled', 'Snap Mode'],
                    ['showReferenceLines', 'Ref Lines'],
                    ['showCenterAxes', 'Center Axes'],
                    ['showRuleOfThirds', 'Thirds Grid'],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    aria-pressed={snapModes[key]}
                    onClick={() => toggleSnapModeFlag(key)}
                    className={`px-2 py-1 rounded-md border text-[11px] font-medium text-left flex items-center justify-between ${
                      snapModes[key]
                        ? 'bg-sky-500/15 border-sky-500/60 text-sky-600 dark:text-sky-300'
                        : 'bg-zinc-100 dark:bg-zinc-800 border-zinc-200 dark:border-zinc-700 text-zinc-500'
                    }`}
                  >
                    <span>{label}</span>
                    <span>{snapModes[key] ? 'ON' : 'OFF'}</span>
                  </button>
                ))}
              </div>

              <div>
                <div className="text-[10px] font-semibold uppercase tracking-wide text-zinc-500 mb-1">
                  Object Snap Targets
                </div>
                <div className="grid grid-cols-2 gap-1">
                  {(
                    [
                      ['endpoint', 'Endpoint', '□'],
                      ['midpoint', 'Midpoint', '△'],
                      ['intersection', 'Intersect', '×'],
                      ['perpendicular', 'Perpendic.', '∟'],
                      ['center', 'Center', '○'],
                      ['tangent', 'Tangent', '⌒'],
                      ['quadrant', 'Quadrant', '◆'],
                      ['polar', 'Polar Ray', '∠'],
                      ['smartSpacing', 'Spacing', '↔'],
                      ['guides', 'Guides/Ext', '◇'],
                      ['grid', 'Grid Snap', '#'],
                    ] as const
                  ).map(([key, label, glyph]) => (
                    <button
                      key={key}
                      type="button"
                      aria-pressed={snapModes[key]}
                      onClick={() => toggleSnapModeFlag(key)}
                      className={`px-2 py-1 rounded-md border text-[11px] flex items-center gap-1.5 ${
                        snapModes[key]
                          ? 'bg-emerald-500/15 border-emerald-500/60 text-emerald-600 dark:text-emerald-300 font-medium'
                          : 'bg-zinc-50 dark:bg-zinc-800/70 border-zinc-200 dark:border-zinc-700 text-zinc-500'
                      }`}
                    >
                      <span className="font-mono-nums text-[11px] w-3 text-center">{glyph}</span>
                      <span className="truncate">{label}</span>
                    </button>
                  ))}
                </div>
                <div className="flex items-center justify-between gap-1 mt-1.5">
                  <span className="text-[10px] text-zinc-500">Polar Step</span>
                  <div className="flex items-center gap-1">
                    {[15, 30, 45, 90].map((deg) => (
                      <button
                        key={deg}
                        type="button"
                        onClick={() => setSnapPolarStepDeg(deg)}
                        className={`px-1.5 py-0.5 rounded text-[10px] font-mono-nums ${
                          (snapModes.polarStepDeg || 45) === deg
                            ? 'bg-cyan-500 text-zinc-950 font-semibold'
                            : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-400 hover:text-zinc-200'
                        }`}
                      >
                        {deg}°
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="pt-1.5 border-t border-zinc-200 dark:border-zinc-800 flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => addCanvasGuide('h', 0.5)}
                  className="flex-1 py-1 px-1.5 rounded bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-[10px] font-medium"
                >
                  + H Ref
                </button>
                <button
                  type="button"
                  onClick={() => addCanvasGuide('v', 0.5)}
                  className="flex-1 py-1 px-1.5 rounded bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-[10px] font-medium"
                >
                  + V Ref
                </button>
                <button
                  type="button"
                  onClick={clearCanvasGuides}
                  className="py-1 px-2 rounded bg-zinc-100 dark:bg-zinc-800 hover:text-rose-400 text-[10px] font-medium"
                >
                  Clear
                </button>
              </div>
            </div>
          )}

          <button
            type="button"
            aria-label="Toggle Rulers"
            aria-pressed={showRulers}
            onClick={() => setShowRulers(!showRulers)}
            title="Toggle Canvas Rulers (Ctrl+R)"
            className={`px-2 py-1 rounded-xs text-[11px] font-medium flex items-center gap-1 border transition-colors whitespace-nowrap ${
              showRulers
                ? 'bg-sky-500/15 border-sky-500/60 text-sky-600 dark:text-sky-400'
                : 'bg-white dark:bg-[#323237] border-zinc-300 dark:border-[#424249] text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100'
            }`}
          >
            <Ruler className="w-3 h-3" />
            <span>Rulers</span>
          </button>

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
            onClick={() => openPrintModal()}
            title="Universal Print & Prepress Studio (Ctrl+P)"
            className="px-2 py-1 rounded-xs bg-white dark:bg-[#323237] hover:bg-zinc-200 dark:hover:bg-[#3d3d44] border border-zinc-300 dark:border-[#424249] text-[11px] font-medium flex items-center gap-1 whitespace-nowrap"
          >
            <Printer className="w-3 h-3" /> Print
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

      {/* 3. MAIN WORKSPACE AREA: UI1 (No File Opened / Home) OR UI2 (Editor Workspace) */}
      {!activeDoc || showHomeScreen ? (
        <HomeScreen onOpenFileDialog={() => fileInputRef.current?.click()} />
      ) : (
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

        {/* LEFT DOCKED PHOTOSHOP TOOLBAR (1-Column / 2-Column Toggleable + Flyouts + FG/BG + QM) */}
        {showLeftToolbar && screenMode !== 'fullscreen' && (
          <aside
            aria-label="Docked Tools Bar"
            onClick={(e) => e.stopPropagation()}
            className={`${
              twoColumnToolbar ? 'w-[70px]' : 'w-10'
            } border-r border-zinc-300 dark:border-[#35353a] bg-zinc-50 dark:bg-[#26262a] pb-1.5 flex flex-col items-center shrink-0 relative z-30 select-none transition-[width] duration-150`}
          >
            {/* Classic Photoshop Top >>/<< 1-col / 2-col Strip */}
            <div className="w-full h-5 border-b border-zinc-200 dark:border-[#333338] flex items-center justify-center px-1 mb-0.5">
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
                  ? 'grid grid-cols-2 auto-rows-min gap-[2px] place-items-center'
                  : 'flex flex-col items-center gap-[1px]'
              }`}
            >
              {TOOL_GROUPS.map((group) => {
                const activeInGroup = group.items.find(
                  (t) =>
                    t.id === activeTool &&
                    (!t.dodgeMode || t.dodgeMode === dodgeBurnMode) &&
                    (!t.shapeKind || t.shapeKind === shapeKindChoice)
                );
                const preferredKey = lastToolPerGroup[group.groupId];
                const displayItem =
                  activeInGroup ??
                  group.items.find((t) => t.key === preferredKey) ??
                  group.items[0];
                const isGroupActive = Boolean(activeInGroup);
                const hasSubtools = group.items.length > 1;
                const isFlyoutOpen = openFlyout?.groupId === group.groupId;

                const activateSlotItem = (item: ToolSlotItem) => {
                  setActiveTool(item.id);
                  if (item.dodgeMode) setDodgeBurnMode(item.dodgeMode);
                  if (item.shapeKind) setShapeKindChoice(item.shapeKind);
                  setLastToolPerGroup((prev) => ({ ...prev, [group.groupId]: item.key }));
                };

                return (
                  <React.Fragment key={group.groupId}>
                  <div className="relative flex items-center justify-center w-full">
                    <button
                      type="button"
                      onClick={(e) => {
                        if (isGroupActive && hasSubtools) {
                          openFlyoutForButton(group.groupId, e.currentTarget);
                        } else {
                          activateSlotItem(displayItem);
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
                      className={`relative ${
                        twoColumnToolbar ? 'w-7 h-[22px]' : 'w-8 h-[22px]'
                      } rounded-xs flex items-center justify-center transition-colors shrink-0 border ${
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
                          twoColumnToolbar ? 'left-[70px]' : 'left-10'
                        } ml-1 w-56 rounded-sm bg-white dark:bg-[#232326] border border-zinc-200 dark:border-[#3d3d43] shadow-2xl py-1 z-50`}
                      >
                        {group.items.map((sub) => {
                          const isSubSelected =
                            activeTool === sub.id &&
                            (!sub.dodgeMode || sub.dodgeMode === dodgeBurnMode) &&
                            (!sub.shapeKind || sub.shapeKind === shapeKindChoice);
                          return (
                            <button
                              key={sub.key}
                              type="button"
                              onClick={() => {
                                activateSlotItem(sub);
                                setOpenFlyout(null);
                              }}
                              className={`w-full px-3 py-1.5 text-left text-xs flex items-center justify-between gap-2 transition-colors ${
                                isSubSelected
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
                          );
                        })}
                      </div>
                    )}
                  </div>
                  {!twoColumnToolbar && group.dividerAfter && (
                    <div className="w-6 my-0.5 border-t border-zinc-200 dark:border-[#36363c]" />
                  )}
                  </React.Fragment>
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
          {smartObjectSession && (
            <div className="px-3 py-1.5 bg-sky-500/15 border-b border-sky-500/40 flex items-center justify-between gap-3 shrink-0 text-xs">
              <div className="flex items-center gap-2 text-sky-600 dark:text-sky-300 font-medium truncate">
                <span>Editing Smart Object Contents:</span>
                <strong className="truncate">{smartObjectSession.layerName}</strong>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={cancelSmartObjectSession}
                  className="px-2.5 py-0.5 rounded-sm border border-zinc-300 dark:border-zinc-700 text-[11px] font-medium hover:bg-zinc-200 dark:hover:bg-zinc-800"
                >
                  Discard
                </button>
                <button
                  type="button"
                  onClick={() => void saveAndCloseSmartObjectSession()}
                  className="px-2.5 py-0.5 rounded-sm bg-sky-500 hover:bg-sky-400 text-white text-[11px] font-semibold"
                >
                  Save &amp; Return
                </button>
              </div>
            </div>
          )}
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

            {activeDoc && (
              <div className="flex items-center gap-1 pl-2 ml-1 border-l border-zinc-300 dark:border-[#3b3b40] shrink-0">
                {(activeDoc.artboards?.length ?? 0) > 0 && (
                  <>
                    <button
                      type="button"
                      onClick={() => selectArtboard(null)}
                      className={`h-5 px-1.5 rounded-xs text-[10px] font-medium ${
                        !activeDoc.activeArtboardId
                          ? 'bg-sky-500 text-white'
                          : 'text-zinc-500 hover:bg-zinc-200 dark:hover:bg-[#323238]'
                      }`}
                    >
                      Full
                    </button>
                    {activeDoc.artboards!.map((ab) => (
                      <div
                        key={ab.id}
                        className={`h-5 px-1.5 rounded-xs flex items-center gap-1 text-[10px] ${
                          activeDoc.activeArtboardId === ab.id
                            ? 'bg-sky-500 text-white font-semibold'
                            : 'bg-zinc-200/70 dark:bg-[#2c2c32] text-zinc-600 dark:text-zinc-300'
                        }`}
                      >
                        <button type="button" onClick={() => selectArtboard(ab.id)} className="whitespace-nowrap">
                          {ab.name}
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteArtboard(ab.id)}
                          title={`Remove ${ab.name}`}
                          className="hover:text-rose-300"
                        >
                          <X className="w-2.5 h-2.5" />
                        </button>
                      </div>
                    ))}
                  </>
                )}
                <button
                  type="button"
                  onClick={() => addArtboard()}
                  title="Add Multi-Artboard Frame"
                  className="h-5 px-1.5 rounded-xs hover:bg-zinc-200 dark:hover:bg-[#323238] text-zinc-500 text-[10px] font-medium whitespace-nowrap"
                >
                  + Artboard
                </button>
              </div>
            )}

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
                      ['timeline', 'Timeline'],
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
                    {rightPanelTab === 'timeline' && <TimelinePanel />}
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
                          <option value="timeline">Timeline</option>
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
                        {secondaryRightPanelTab === 'timeline' && <TimelinePanel />}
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
                  { id: 'timeline', label: 'Motion Timeline', icon: <Film className="w-3.5 h-3.5" /> },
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
      )}

      {/* 4. BOTTOM PRESET FILMSTRIP & PHOTOSHOP CANVAS STATUS BAR */}
      <footer className="border-t border-zinc-300 dark:border-[#35353a] bg-zinc-50 dark:bg-[#1e1e21] shrink-0 select-none">
        {showBottomFilmstrip && activeDoc && !showHomeScreen && (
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
            {activeDoc && !showHomeScreen && (
              <select
                aria-label="Canvas Zoom Percentage"
                value={String(Math.round(zoom * 100))}
                onChange={(e) => setZoom(Number(e.target.value) / 100)}
                className="px-1.5 py-0.5 rounded-xs bg-white dark:bg-[#2a2a2e] border border-zinc-300 dark:border-[#3d3d43] font-mono-nums text-[10px] text-zinc-800 dark:text-zinc-200"
              >
                {[15, 25, 50, 75, 100, 125, 150, 200, 300, 400, 600, 800].includes(Math.round(zoom * 100)) ? null : (
                  <option value={String(Math.round(zoom * 100))}>{Math.round(zoom * 100)}%</option>
                )}
                <option value="15">15%</option>
                <option value="25">25%</option>
                <option value="50">50%</option>
                <option value="75">75%</option>
                <option value="100">100%</option>
                <option value="125">125%</option>
                <option value="150">150%</option>
                <option value="200">200%</option>
                <option value="300">300%</option>
                <option value="400">400%</option>
                <option value="600">600%</option>
                <option value="800">800%</option>
              </select>
            )}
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
                const order: ProofProfile[] = ['srgb', 'display-p3', 'adobe-rgb', 'prophoto-rgb', 'cmyk-sim', 'cmyk-swop'];
                const next = order[(order.indexOf(proofProfile) + 1) % order.length];
                setProofProfile(next);
              }}
              title="Click to cycle Soft Proof Color Profile"
              className={`px-1.5 py-0.5 rounded-xs text-[10px] font-sans font-semibold transition-colors ${
                proofProfile === 'cmyk-sim' || proofProfile === 'cmyk-swop'
                  ? 'bg-amber-500/20 text-amber-500 border border-amber-500/40'
                  : proofProfile === 'prophoto-rgb'
                    ? 'bg-violet-500/20 text-violet-400 border border-violet-500/40'
                    : proofProfile === 'adobe-rgb'
                      ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/40'
                      : proofProfile === 'display-p3'
                        ? 'bg-sky-500/20 text-sky-400 border border-sky-500/40'
                        : 'text-zinc-500 hover:text-sky-500'
              }`}
            >
              {proofProfile === 'cmyk-swop'
                ? 'Proof: SWOP v2'
                : proofProfile === 'cmyk-sim'
                  ? 'Proof: CMYK'
                  : proofProfile === 'prophoto-rgb'
                    ? 'Proof: ProPhoto'
                    : proofProfile === 'adobe-rgb'
                      ? 'Proof: AdobeRGB'
                      : proofProfile === 'display-p3'
                        ? 'Proof: P3'
                        : 'sRGB'}
            </button>
            <button
              type="button"
              onClick={() => setShowGamutWarning(!showGamutWarning)}
              title="Toggle Live Out-of-CMYK-Gamut Overlay"
              className={`px-1.5 py-0.5 rounded-xs text-[10px] font-sans font-semibold transition-colors ${
                showGamutWarning
                  ? 'bg-fuchsia-500/25 text-fuchsia-400 border border-fuchsia-500/50'
                  : 'text-zinc-500 hover:text-fuchsia-400'
              }`}
            >
              Gamut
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
        accept="image/*,.pmaster,.psd,.svg,.dxf,.dng,.cr2,.cr3,.nef,.arw,.raf,.orf,.rw2,.srw,.pef,.pmsync"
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
        accept="image/*,.psd,.svg"
        onChange={(e) => {
          if (e.target.files?.length) {
            importImagesAsLayers(e.target.files);
          }
          e.target.value = '';
        }}
        className="hidden"
      />
      <input
        ref={abrInputRef}
        type="file"
        accept=".abr,.json"
        onChange={async (e) => {
          const f = e.target.files?.[0];
          if (f) await importAbrOrBrushFile(f);
          e.target.value = '';
        }}
        className="hidden"
      />
    </div>
  );
};
