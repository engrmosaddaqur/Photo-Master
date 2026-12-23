import React, { useEffect, useRef, useState } from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowLeftRight,
  ArrowRight,
  ArrowUpDown,
  Bandage,
  Blend,
  Bold,
  Brush,
  Check,
  ChevronsLeftRight,
  Circle,
  CircleDashed,
  Cloud,
  Columns2,
  Compass,
  Contrast,
  Copy,
  Crop,
  Crosshair,
  Download,
  Droplet,
  Droplets,
  Eraser,
  ExternalLink,
  Eye,
  Feather,
  Film,
  Flame,
  FlipHorizontal,
  FlipVertical,
  FolderOpen,
  FolderPlus,
  Grid,
  GripVertical,
  Hand,
  Hash,
  HeartHandshake,
  Hexagon,
  Highlighter,
  History as HistoryIcon,
  Home,
  Italic,
  Lasso,
  Layers,
  LayoutGrid,
  Magnet,
  Maximize2,
  MessageSquare,
  Minus,
  Monitor,
  Moon,
  MousePointer,
  MousePointer2,
  PaintBucket,
  PaintRoller,
  Palette,
  PanelLeftClose,
  PanelLeftOpen,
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
  Star,
  StickyNote,
  Sun,
  SunMedium,
  Trash2,
  Triangle,
  Type,
  Underline,
  Undo2,
  Ungroup,
  Upload,
  Wand2,
  Waves,
  Wind,
  X,
  ZoomIn,
} from 'lucide-react';
import { MasterTitleBar } from './workspace/MasterTitleBar';
import { MasterRibbon } from './workspace/MasterRibbon';
import { StandardToolbar } from './workspace/StandardToolbar';
import { ModelLayoutTabs, WorkspaceViewMode } from './workspace/ModelLayoutTabs';
import { CommandBar } from './workspace/CommandBar';
import {
  PanelControls,
  PanelMetaMap,
  PanelMetaState,
  getPanelMeta,
  loadPersistedPanelMeta,
  savePersistedPanelMeta,
} from './workspace/PanelControls';
import { useEditor } from '../state/EditorContext';
import { DEFAULT_TRANSFORM } from '../preset-engine/engine';
import { BRAND_EMBLEM_URL, SAMPLE_PHOTOS } from '../services/samplePhotos';
import { PWAInstallButton } from './PWAPrompts';
import { DESIGN_TEMPLATES } from '../templates/catalog';
import { rgbToHsbCmyk } from '../services/pixelTools';
import { CanvasStage } from './CanvasStage';
import { formatRulerCoord } from '../services/rulerEngine';
import { HomeScreen } from './HomeScreen';
import {
  TOOLBAR_META,
  TOOLBAR_ORDER,
  ToolbarConfig,
  ToolbarDock,
  ToolbarId,
  getToolbarIconMetrics,
} from '../services/toolbarConfig';
import { ToolbarHandle, ToolbarManagerModal } from './canvas/ToolbarChrome';
import { GuidedTourModal } from './GuidedTourModal';
import {
  AdjustmentStudioModal,
  AdjustmentStudioTab,
  FilterStudioModal,
  FilterStudioTab,
  GenerativeFillModal,
} from './PhotoshopWorkflowModals';
import { exportDocumentBlob, triggerBlobDownload } from '../export/exporter';
import { DevPipelineModal, DevPipelineTab } from './DevPipelineModal';
import { FilterGalleryModal } from './FilterGalleryModal';
import { SelectStudioModal, SelectStudioTab } from './SelectStudioModal';
import { LayerEngineModal, LayerEngineTab } from './LayerEngineModal';
import { openUniversalOpenDialog, openUniversalSaveDialog } from './UniversalFileDialog';
import { generateLayerCss, generateLayerSvg } from '../services/devAssetPipeline';
import {
  createPmPackBundle,
  downloadPmPackBundle,
  parsePmPackBundle,
} from '../services/bundlePackager';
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
import { BrushSettingsPanel, InfoPanel, NotesPanel } from '../panels/VideoPanels';
import { CloneSourcePanel } from '../panels/PanelChrome';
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
import {
  ALL_STUDIO_PANELS,
  computeDockDropZone,
  getPanelLabel,
  LEFT_DOCK_SNAP_STOPS,
  PanelDockZone,
  parseWorkspacePresetPackage,
  RIGHT_DOCK_SNAP_STOPS,
  serializeWorkspacePresetPackage,
  snapDockDimension,
  SPLIT_RATIO_SNAP_STOPS,
} from '../services/workspaceLayout';

const BRUSH_BLEND_GROUPS = Array.from(new Set(PHOTOSHOP_BLEND_MODES.map((m) => m.group)));

const TOOL_RICH_DESCRIPTIONS: Record<string, string> = {
  move: 'Moves selections, unlocked layers, and alignment guides.',
  artboard: 'Creates and manages multi-screen canvas artboards.',
  marquee: 'Draws rectangular selections. Drag inside to reposition.',
  'elliptical-marquee': 'Draws oval or circular selections for masking.',
  'single-row-marquee': 'Selects a 1-pixel horizontal row across the canvas.',
  'single-column-marquee': 'Selects a 1-pixel vertical column across the canvas.',
  lasso: 'Draws freehand selection outlines around any subject.',
  'polygonal-lasso': 'Clicks straight-edged polygon selection segments.',
  'magnetic-lasso': 'Snaps selection edges to high-contrast boundaries.',
  'quick-selection': 'Paints to automatically detect and select object edges.',
  'object-select': 'Draws a box to isolate a single foreground subject.',
  'magic-wand': 'Selects similarly colored contiguous regions in one click.',
  crop: 'Trims, rotates, or expands canvas aspect ratios.',
  'perspective-crop': 'Corrects perspective distortion while cropping.',
  slice: 'Divides the canvas into exportable web asset slices.',
  'slice-select': 'Selects and adjusts existing export slices.',
  frame: 'Creates placeholder frames to mask images dropped inside.',
  eyedropper: 'Samples pixel color into the foreground swatch.',
  'color-sampler': 'Places reference color readout pins on the canvas.',
  ruler: 'Measures distances, angles, and straighten horizon.',
  note: 'Attaches collaborative text annotations to the image.',
  count: 'Numbers and counts distinct elements in an image.',
  healing: 'Removes spots and blemishes by blending nearby texture.',
  'remove-tool': 'Paints away unwanted objects with seamless fill.',
  'healing-brush': 'Samples texture and blends lighting seamlessly.',
  patch: 'Replaces a selected region using texture from another area.',
  'content-aware-move': 'Moves an object and automatically fills the gap.',
  'red-eye': 'Neutralizes camera flash red-eye reflections.',
  brush: 'Paints smooth brush strokes onto layers or layer masks.',
  pencil: 'Draws crisp, hard-edged pixel strokes.',
  'color-replacement': 'Replaces hue while preserving luminance and texture.',
  'mixer-brush': 'Blends wet paint colors across the canvas.',
  'adjustment-brush': 'Paints localized exposure, contrast, or color adjustments.',
  clone: 'Copies pixels directly from a sampled source point.',
  'pattern-stamp': 'Paints repeating textured studio patterns.',
  'history-brush': 'Restores pixels from a previous history snapshot.',
  'art-history-brush': 'Paints stylized brushstrokes from a history snapshot.',
  eraser: 'Erases pixels to transparency or background color.',
  'background-eraser': 'Removes background colors while protecting edges.',
  'magic-eraser': 'Erases matching solid color areas in one click.',
  gradient: 'Fills layers or masks with smooth color transitions.',
  bucket: 'Fills contiguous matching color regions.',
  blur: 'Softens sharp edges and reduces fine surface detail.',
  sharpen: 'Increases local edge contrast for crisper detail.',
  smudge: 'Pushes and smears pixels along your drag stroke.',
  dodge: 'Lightens shadows, midtones, or highlights smoothly.',
  burn: 'Darkens shadows, midtones, or highlights smoothly.',
  sponge: 'Adjusts local color saturation where you brush.',
  pen: 'Plots precision Bezier vector paths and curves.',
  'freeform-pen': 'Draws freehand vector paths with automatic anchors.',
  'curvature-pen': 'Creates smooth curved paths automatically between points.',
  text: 'Places editable typography layers anywhere on canvas.',
  path: 'Selects and moves vector shapes and anchor paths.',
  shape: 'Draws editable vector rectangles, ellipses, triangles, and polygons.',
  hand: 'Pans around zoomed-in canvas views smoothly.',
  zoom: 'Magnifies or reduces the canvas view percentage.',
};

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
    items: [
      { key: 'move', id: 'move', label: 'Move', shortcut: 'V', icon: <MousePointer2 className="w-3.5 h-3.5" /> },
      { key: 'artboard', id: 'artboard', label: 'Artboard Tool', shortcut: 'V', icon: <LayoutGrid className="w-3.5 h-3.5" /> },
    ],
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
      { key: 'object-select', id: 'object-select', label: 'Object Selection Tool', shortcut: 'W', icon: <Crosshair className="w-3.5 h-3.5" /> },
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
    groupId: 'frame',
    items: [
      { key: 'frame', id: 'frame', label: 'Frame Tool', shortcut: 'K', icon: <SquareDashed className="w-3.5 h-3.5" /> },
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
      { key: 'remove-tool', id: 'remove-tool', label: 'Remove Tool', shortcut: 'J', icon: <Eraser className="w-3.5 h-3.5" /> },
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
      { key: 'adjustment-brush', id: 'adjustment-brush', label: 'Adjustment Brush Tool', shortcut: 'B', icon: <Contrast className="w-3.5 h-3.5" /> },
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
      { key: 'curvature-pen', id: 'curvature-pen', label: 'Curvature Pen Tool', shortcut: 'P', icon: <Spline className="w-3.5 h-3.5" /> },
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
      { key: 'shape-triangle', id: 'shape', shapeKind: 'triangle', label: 'Triangle Tool', shortcut: 'U', icon: <Triangle className="w-3.5 h-3.5" /> },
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
  | 'Colors'
  | 'View'
  | 'Window'
  | 'Help';

const MENU_LABEL_KEYS: Partial<Record<MenuName, TranslationKey>> = {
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
    selectLayer,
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
    brushScatter,
    setBrushScatter,
    brushHueJitter,
    setBrushHueJitter,
    brushSizeJitter,
    setBrushSizeJitter,
    brushAngleFollowStroke,
    setBrushAngleFollowStroke,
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
    cloneShowOverlay,
    setCloneShowOverlay,
    penToolMode,
    setPenToolMode,
    editingPathId,
    setEditingPathId,
    convertShapeToEditableVertices,
    setVideoExtractModalOpen,
    exportArtboardPng,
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
    reselectLastSelection,
    invertActiveSelection,
    modifyActiveSelection,
    saveActiveSelectionChannel,
    loadSavedSelectionChannel,
    stampVisibleLayer,
    arrangeActiveLayer,
    createMaskFromTransparency,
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
    aiStatusMessage,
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
    leftDockTab,
    setLeftDockTab,
    rightDockTabs,
    leftDockTabs,
    rightDockWidth,
    setRightDockWidth,
    leftDockWidth,
    setLeftDockWidth,
    rightSplitRatio,
    setRightSplitRatio,
    rightPanelCollapsed,
    setRightPanelCollapsed,
    twoColumnToolbar,
    setTwoColumnToolbar,
    floatingPanels,
    magneticSnapEnabled,
    setMagneticSnapEnabled,
    dockPanelToZone,
    moveFloatingPanel,
    resizeFloatingPanel,
    toggleFloatingPanelMinimize,
    closeFloatingPanel,
    reorderDockTabs,
    reorderDocuments,
    savedLayouts,
    savedWorkspacePreset,
    loadWorkspaceLayout,
    saveWorkspaceLayout,
    deleteWorkspaceLayout,
    importWorkspacePresetObject,
    resetActiveWorkspaceLayout,
    showBottomFilmstrip,
    setShowBottomFilmstrip,
    showLeftToolbar,
    setShowLeftToolbar,
    toolbars,
    updateToolbarConfig,
    toggleAllToolbarsLock,
    resetToolbar,
    resetAllToolbars,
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
    setMockup3dModalOpen,
    crashRecoverySnapshot,
    restoreCrashRecovery,
    dismissCrashRecovery,
    softProofIntent,
    setSoftProofIntent,
    blackPointCompensation,
    setBlackPointCompensation,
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
  const [hoveredToolCard, setHoveredToolCard] = useState<{
    item: ToolSlotItem;
    top: number;
    hasSubtools: boolean;
  } | null>(null);
  const toolHoverTimerRef = useRef<number | null>(null);
  const toolHoldTimerRef = useRef<number | null>(null);
  const toolHoldOpenedRef = useRef<boolean>(false);
  const [dynamicsAnchor, setDynamicsAnchor] = useState<{ left: number; top: number } | null>(null);
  const [brushDynamicsOpen, setBrushDynamicsOpen] = useState(false);
  const [lastToolPerGroup, setLastToolPerGroup] = useState<Record<string, string>>({});
  const [rulerReadout, setRulerReadout] = useState<{
    dx: number;
    dy: number;
    distance: number;
    angle: number;
  } | null>(null);
  const [guidesLockedUI, setGuidesLockedUI] = useState<boolean>(false);

  useEffect(() => {
    const onRuler = (ev: Event) => {
      const detail = (ev as CustomEvent<{ dx: number; dy: number; distance: number; angle: number } | null>).detail;
      setRulerReadout(detail ?? null);
    };
    const onLock = (ev: Event) => {
      const detail = (ev as CustomEvent<boolean>).detail;
      setGuidesLockedUI(Boolean(detail));
    };
    window.addEventListener('photomaster-ruler-sync', onRuler);
    window.addEventListener('photomaster-guides-lock-sync', onLock);
    return () => {
      window.removeEventListener('photomaster-ruler-sync', onRuler);
      window.removeEventListener('photomaster-guides-lock-sync', onLock);
    };
  }, []);
  const [showTemplatesDrawer, setShowTemplatesDrawer] = useState(false);
  const [guidedTourOpen, setGuidedTourOpen] = useState(false);
  const [adjStudioOpen, setAdjStudioOpen] = useState(false);
  const [adjStudioTab, setAdjStudioTab] = useState<AdjustmentStudioTab>('levels');
  const [filterStudioOpen, setFilterStudioOpen] = useState(false);
  const [filterStudioTab, setFilterStudioTab] = useState<FilterStudioTab>('camera-raw');
  const [genFillOpen, setGenFillOpen] = useState(false);
  const [genFillMode, setGenFillMode] = useState<'fill' | 'expand'>('fill');
  const [devPipelineOpen, setDevPipelineOpen] = useState(false);
  const [devPipelineTab, setDevPipelineTab] = useState<DevPipelineTab>('code');
  const [filterGalleryOpen, setFilterGalleryOpen] = useState(false);
  const [selectStudioOpen, setSelectStudioOpen] = useState(false);
  const [selectStudioTab, setSelectStudioTab] = useState<SelectStudioTab>('modify');
  const [layerEngineOpen, setLayerEngineOpen] = useState(false);
  const [layerEngineTab, setLayerEngineTab] = useState<LayerEngineTab>('styles');
  const [snapPopoverOpen, setSnapPopoverOpen] = useState(false);
  const [toolbarManagerOpen, setToolbarManagerOpen] = useState(false);
  const [toolbarDropZone, setToolbarDropZone] = useState<ToolbarDock | null>(null);
  const [workspaceManagerOpen, setWorkspaceManagerOpen] = useState(false);
  const [newWorkspaceName, setNewWorkspaceName] = useState('');
  const [draggingPanelTab, setDraggingPanelTab] = useState<RightPanelTab | null>(null);
  const [hoveredDockZone, setHoveredDockZone] = useState<Exclude<PanelDockZone, 'floating'> | null>(null);
  const [draggingDocId, setDraggingDocId] = useState<string | null>(null);
  const [snapGuides, setSnapGuides] = useState<{ x: number | null; y: number | null }>({ x: null, y: null });
  const [activeFloatingOp, setActiveFloatingOp] = useState<
    | { kind: 'drag'; panelId: RightPanelTab; offsetX: number; offsetY: number }
    | { kind: 'resize'; panelId: RightPanelTab; startX: number; startY: number; startW: number; startH: number }
    | null
  >(null);
  const [resizingEdge, setResizingEdge] = useState<'left-dock' | 'right-dock' | 'right-split' | null>(null);
  const [showGuides, setShowGuides] = useState<boolean>(true);
  const [workspaceViewMode, setWorkspaceViewMode] = useState<WorkspaceViewMode>('model');
  const [cursorCoords, setCursorCoords] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const annotationCounterRef = useRef<number>(1);
  const [panelMetaMap, setPanelMetaMap] = useState<PanelMetaMap>(() => loadPersistedPanelMeta());
  const [hoveredAutoHidePanel, setHoveredAutoHidePanel] = useState<RightPanelTab | null>(null);

  const updatePanelMeta = (panelId: RightPanelTab, patch: Partial<PanelMetaState>) => {
    setPanelMetaMap((prev) => {
      const next: PanelMetaMap = {
        ...prev,
        [panelId]: { ...getPanelMeta(prev, panelId), ...patch },
      };
      savePersistedPanelMeta(next);
      return next;
    });
  };

  const handleResetDefaultLayout = () => {
    setPanelMetaMap({});
    savePersistedPanelMeta({});
    setHoveredAutoHidePanel(null);
    resetActiveWorkspaceLayout();
    showToast('Reset panels to default layout');
  };

  const handleToggleSplitForPanel = (panelId: RightPanelTab) => {
    if (secondaryRightPanelTab === panelId) {
      setSecondaryRightPanelTab(null);
    } else if (secondaryRightPanelTab && panelId === rightPanelTab) {
      setSecondaryRightPanelTab(null);
    } else {
      dockPanelToZone(panelId === rightPanelTab ? (rightPanelTab === 'channels' ? 'layers' : 'channels') : panelId, 'right-secondary');
    }
  };

  const handleAddAnnotation = (kind: string) => {
    if (!activeDoc) {
      showToast('Open or create a document to add annotations');
      return;
    }
    const existing = activeDoc.layers.find(
      (l) => l.name.toLowerCase() === 'annotations' && l.type === 'group'
    );
    const parentGroupId = existing?.id;
    const count = annotationCounterRef.current++;
    const labelMap: Record<string, string> = {
      text: `Note #${count}: Review area`,
      arrow: `→ #${count}`,
      leader: `↗ Leader #${count}`,
      rectangle: 'Annotation Box',
      circle: 'Annotation Circle',
      cloud: `☁ Revision #${count}`,
      callout: `Callout #${count}`,
      highlight: 'Highlight',
      dimension: `${activeDoc.width}px ↔`,
      measurement: `${Math.round(activeDoc.width * 0.25)}px`,
      number: String(count),
      symbol: `★ #${count}`,
    };
    const isShape = kind === 'rectangle' || kind === 'circle' || kind === 'highlight';
    if (isShape) {
      addLayer('shape', {
        name: existing ? `Annotation ${kind}` : `Annotations · ${kind}`,
        parentId: parentGroupId,
        shapeKind: kind === 'circle' ? 'circle' : 'rounded',
        fillColor: kind === 'highlight' ? '#facc15' : 'transparent',
        strokeColor: kind === 'highlight' ? '#eab308' : '#38bdf8',
        opacity: kind === 'highlight' ? 40 : 100,
        x: 0.5,
        y: 0.5,
        width: 0.28,
        height: 0.2,
      });
    } else {
      addLayer('text', {
        name: existing ? `Annotation ${kind} #${count}` : `Annotations · ${kind}`,
        parentId: parentGroupId,
        textContent: labelMap[kind] ?? `Note #${count}`,
        textColor: '#38bdf8',
        fontSize: Math.max(20, Math.round(activeDoc.height * 0.032)),
        x: 0.5,
        y: Math.min(0.85, 0.28 + ((count % 5) * 0.1)),
      });
    }
    if (existing) {
      selectLayer(existing.id);
    }
    showToast(`Added non-destructive ${kind} on Annotations layer`);
  };
  // Video-exact Options Bar control states
  const [marqueeStyle, setMarqueeStyle] = useState<'normal' | 'fixed-ratio' | 'fixed-size'>('normal');
  const [marqueeFixedW, setMarqueeFixedW] = useState<number>(1);
  const [marqueeFixedH, setMarqueeFixedH] = useState<number>(1);
  const [objectFinderEnabled, setObjectFinderEnabled] = useState<boolean>(true);
  const [showSampleRing, setShowSampleRing] = useState<boolean>(true);
  const [moveTargetKind, setMoveTargetKind] = useState<'layer' | 'group'>('layer');
  const [spotHealMode, setSpotHealMode] = useState<'content-aware' | 'create-texture' | 'proximity-match'>('content-aware');
  const [bgEraserSampling, setBgEraserSampling] = useState<'continuous' | 'once'>('continuous');
  const [dodgeRange, setDodgeRange] = useState<'shadows' | 'midtones' | 'highlights'>('midtones');
  const [spongeMode, setSpongeMode] = useState<'desaturate' | 'saturate'>('desaturate');
  const [artHistoryStyle, setArtHistoryStyle] = useState<string>('tight-short');
  const [polygonSides, setPolygonSides] = useState<number>(5);
  const [adjBrushKind, setAdjBrushKind] = useState<'exposure' | 'contrast' | 'hue-sat' | 'bw'>('exposure');

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const placeLayerInputRef = useRef<HTMLInputElement | null>(null);
  const abrInputRef = useRef<HTMLInputElement | null>(null);
  const pmpackInputRef = useRef<HTMLInputElement | null>(null);
  const workspaceImportInputRef = useRef<HTMLInputElement | null>(null);
  const workspaceContainerRef = useRef<HTMLDivElement | null>(null);
  const rightDockBodyRef = useRef<HTMLDivElement | null>(null);

  const saveAsLayeredPsd = async () => {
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
  };

  useEffect(() => {
    const onOpenAdj = (e: Event) => {
      const tab = (e as CustomEvent<AdjustmentStudioTab>).detail ?? 'levels';
      setAdjStudioTab(tab);
      setAdjStudioOpen(true);
    };
    const onOpenFilter = (e: Event) => {
      const tab = (e as CustomEvent<FilterStudioTab>).detail ?? 'camera-raw';
      setFilterStudioTab(tab);
      setFilterStudioOpen(true);
    };
    const onOpenGenFill = (e: Event) => {
      const mode = (e as CustomEvent<'fill' | 'expand'>).detail ?? 'fill';
      setGenFillMode(mode);
      setGenFillOpen(true);
    };
    const onToggleLayers = () => {
      if (rightPanelTab === 'layers' && !rightPanelCollapsed) {
        setRightPanelCollapsed(true);
      } else {
        setRightPanelCollapsed(false);
        setRightPanelTab('layers');
      }
    };
    const onToggleActions = () => {
      if (rightPanelTab === 'actions' && !rightPanelCollapsed) {
        setRightPanelCollapsed(true);
      } else {
        setRightPanelCollapsed(false);
        setRightPanelTab('actions');
      }
    };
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
  });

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
      if (workspaceManagerOpen) {
        setWorkspaceManagerOpen(false);
        detail?.cancelled?.push('Workspace Manager');
      }
      if (showTemplatesDrawer) {
        setShowTemplatesDrawer(false);
        detail?.cancelled?.push('Templates');
      }
    };
    window.addEventListener('photomaster-cancel-command', handleCancelCommand);
    return () => window.removeEventListener('photomaster-cancel-command', handleCancelCommand);
  }, [brushDynamicsOpen, openFlyout, openMenu, showTemplatesDrawer, snapPopoverOpen, workspaceManagerOpen]);

  useEffect(() => {
    if (!openMenu && !openFlyout && !brushDynamicsOpen && !showTemplatesDrawer && !workspaceManagerOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpenMenu(null);
        setMenuAnchor(null);
        setOpenFlyout(null);
        setBrushDynamicsOpen(false);
        setShowTemplatesDrawer(false);
        setWorkspaceManagerOpen(false);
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

  const handleWorkspacePresetSelect = (presetName: string) => {
    loadWorkspaceLayout(presetName);
    if (presetName === 'Retouch') {
      setActiveTool('healing');
    }
  };

  useEffect(() => {
    if (!activeFloatingOp && !resizingEdge) return;

    const handlePointerMove = (e: PointerEvent) => {
      const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
      const vh = typeof window !== 'undefined' ? window.innerHeight : 800;

      if (resizingEdge === 'left-dock') {
        const toolbarW = showLeftToolbar ? (twoColumnToolbar ? 70 : 40) : 0;
        const rawW = e.clientX - toolbarW;
        const snapped = snapDockDimension(rawW, 240, 460, LEFT_DOCK_SNAP_STOPS, 12, magneticSnapEnabled);
        setLeftDockWidth(snapped.value);
        setSnapGuides({
          x: snapped.snappedStop !== null ? toolbarW + snapped.snappedStop : null,
          y: null,
        });
        return;
      }

      if (resizingEdge === 'right-dock') {
        const railW = 36;
        const rawW = vw - railW - e.clientX;
        const snapped = snapDockDimension(rawW, 256, 520, RIGHT_DOCK_SNAP_STOPS, 12, magneticSnapEnabled);
        setRightDockWidth(snapped.value);
        setSnapGuides({
          x: snapped.snappedStop !== null ? vw - railW - snapped.snappedStop : null,
          y: null,
        });
        return;
      }

      if (resizingEdge === 'right-split' && rightDockBodyRef.current) {
        const rect = rightDockBodyRef.current.getBoundingClientRect();
        if (rect.height > 80) {
          const rawRatio = (e.clientY - rect.top) / rect.height;
          const snapped = snapDockDimension(rawRatio, 0.24, 0.76, SPLIT_RATIO_SNAP_STOPS, 0.035, magneticSnapEnabled);
          setRightSplitRatio(snapped.value);
          setSnapGuides({
            x: null,
            y: snapped.snappedStop !== null ? Math.round(rect.top + rect.height * snapped.snappedStop) : null,
          });
        }
        return;
      }

      if (activeFloatingOp?.kind === 'drag') {
        const toolbarInset = showLeftToolbar ? (twoColumnToolbar ? 76 : 46) : 8;
        const nextX = e.clientX - activeFloatingOp.offsetX;
        const nextY = e.clientY - activeFloatingOp.offsetY;
        const res = moveFloatingPanel(activeFloatingOp.panelId, nextX, nextY, {
          width: vw,
          height: vh,
          leftInset: toolbarInset,
          rightInset: rightPanelCollapsed ? 42 : rightDockWidth + 42,
          topInset: 44,
          bottomInset: 30,
        });
        setSnapGuides({ x: res.snappedXGuide, y: res.snappedYGuide });
        const zone = computeDockDropZone(e.clientX, e.clientY, {
          viewportWidth: vw,
          viewportHeight: vh,
          leftDockEdgeX: toolbarInset + (leftDockTabs.length > 0 ? leftDockWidth : 24),
          rightDockStartX: vw - 36 - (rightPanelCollapsed ? 16 : rightDockWidth),
          topBarBottomY: 64,
          footerTopY: vh - 36,
        });
        setHoveredDockZone(zone);
      } else if (activeFloatingOp?.kind === 'resize') {
        const dx = e.clientX - activeFloatingOp.startX;
        const dy = e.clientY - activeFloatingOp.startY;
        resizeFloatingPanel(
          activeFloatingOp.panelId,
          activeFloatingOp.startW + dx,
          activeFloatingOp.startH + dy
        );
      }
    };

    const handlePointerUp = (e: PointerEvent) => {
      if (activeFloatingOp?.kind === 'drag') {
        const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
        const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
        const toolbarInset = showLeftToolbar ? (twoColumnToolbar ? 76 : 46) : 8;
        const dropZone = computeDockDropZone(e.clientX, e.clientY, {
          viewportWidth: vw,
          viewportHeight: vh,
          leftDockEdgeX: toolbarInset + (leftDockTabs.length > 0 ? leftDockWidth : 24),
          rightDockStartX: vw - 36 - (rightPanelCollapsed ? 16 : rightDockWidth),
          topBarBottomY: 64,
          footerTopY: vh - 36,
        });
        if (dropZone) {
          dockPanelToZone(activeFloatingOp.panelId, dropZone);
        }
      }
      setActiveFloatingOp(null);
      setResizingEdge(null);
      setHoveredDockZone(null);
      setSnapGuides({ x: null, y: null });
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
    };
  }, [
    activeFloatingOp,
    dockPanelToZone,
    leftDockTabs.length,
    leftDockWidth,
    magneticSnapEnabled,
    moveFloatingPanel,
    resizingEdge,
    resizeFloatingPanel,
    rightDockWidth,
    rightPanelCollapsed,
    setLeftDockWidth,
    setRightDockWidth,
    setRightSplitRatio,
    showLeftToolbar,
    twoColumnToolbar,
  ]);

  const renderStudioPanelBody = (tab: RightPanelTab) => {
    switch (tab) {
      case 'presets':
        return <PresetsPanel />;
      case 'ai-assistant':
        return <AiAssistantPanel />;
      case 'adjustments':
        return <AdjustmentsPanel />;
      case 'layers':
        return <LayersPanel />;
      case 'channels':
        return <ChannelsPanel />;
      case 'paths':
        return <PathsPanel />;
      case 'actions':
        return <ActionsPanel />;
      case 'timeline':
        return <TimelinePanel />;
      case 'properties':
        return <PropertiesPanel />;
      case 'history':
        return <HistoryPanel />;
      case 'color':
        return <ColorPanel />;
      case 'navigator':
        return <NavigatorPanel />;
      case 'info':
        return <InfoPanel />;
      case 'notes':
        return <NotesPanel />;
      case 'brush-settings':
        return <BrushSettingsPanel />;
      case 'clone-source':
        return <CloneSourcePanel />;
      default:
        return null;
    }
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
        { label: 'Open Image, RAW, PSD, SVG or .pmd...', shortcut: 'Ctrl+O', action: () => { openUniversalOpenDialog('document'); close(); } },
        { label: 'Place Embedded / Stack Images...', action: () => { openUniversalOpenDialog('layer'); close(); } },
        { label: 'Multi-Photo Merge (HDR / Pano / Focus)...', action: () => { setMultiMergeModalOpen(true); close(); } },
        { label: 'Import Video / Cinemagraph Layers...', action: () => { setVideoExtractModalOpen(true); close(); } },
        { label: 'Capture from Camera...', action: () => { setCameraModalOpen(true); close(); } },
        { label: 'Batch Process Photos...', dividerBefore: true, action: () => { openBatchModal(); close(); } },
        { label: 'Browse Templates Studio...', action: () => { setShowTemplatesDrawer(true); close(); } },
        { label: 'Save Project Locally', shortcut: 'Ctrl+S', dividerBefore: true, action: () => { saveCurrentProject(); close(); } },
        { label: 'Save As (.pmd Project)...', action: () => { openUniversalSaveDialog('pmd'); close(); } },
        { label: 'Save As (.PSD Master)...', shortcut: 'Shift+Ctrl+S', action: () => { void saveAsLayeredPsd(); close(); } },
        { label: 'Export Offline Bundle (.pmpack)...', action: () => {
          const bundle = createPmPackBundle({
            name: activeDoc ? `${activeDoc.name.replace(/\.[^.]+$/, '')}-pack` : 'studio-pack',
          });
          downloadPmPackBundle(bundle);
          showToast(`Exported offline bundle "${bundle.name}.pmpack"`);
          close();
        } },
        { label: 'Import Offline Bundle (.pmpack)...', action: () => { pmpackInputRef.current?.click(); close(); } },
        { label: 'Print & Prepress Studio...', shortcut: 'Ctrl+P', action: () => { openPrintModal(); close(); } },
        { label: 'Export As (JPG / PNG / WebP / PSD / SVG / PDF)...', shortcut: 'Alt+Shift+Ctrl+W', action: () => { setExportModalOpen(true); close(); } },
        { label: 'Generate: Image Assets (.png / @2x / .svg)...', action: () => { setDevPipelineTab('assets'); setDevPipelineOpen(true); close(); } },
        { label: 'Dev Pipeline Studio (CSS / SVG / Slices)...', action: () => { setDevPipelineTab('code'); setDevPipelineOpen(true); close(); } },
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
        { label: 'Generative Fill / Expand (Local)...', action: () => { setGenFillMode('fill'); setGenFillOpen(true); close(); } },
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
        { label: 'Adjustments: Levels...', shortcut: 'Ctrl+L', action: () => { setAdjStudioTab('levels'); setAdjStudioOpen(true); close(); } },
        { label: 'Adjustments: Curves...', shortcut: 'Ctrl+M', action: () => { setAdjStudioTab('curves'); setAdjStudioOpen(true); close(); } },
        { label: 'Adjustments: Hue / Saturation...', shortcut: 'Ctrl+U', action: () => { setAdjStudioTab('hue-sat'); setAdjStudioOpen(true); close(); } },
        { label: 'Adjustments: Vibrance...', action: () => { setAdjStudioTab('vibrance'); setAdjStudioOpen(true); close(); } },
        { label: 'Adjustments: Color Balance...', action: () => { setAdjStudioTab('color-balance'); setAdjStudioOpen(true); close(); } },
        { label: 'Adjustments: Brightness / Contrast...', action: () => { setAdjStudioTab('brightness-contrast'); setAdjStudioOpen(true); close(); } },
        { label: 'Adjustments: Exposure...', action: () => { setAdjStudioTab('exposure'); setAdjStudioOpen(true); close(); } },
        { label: 'Image Size...', shortcut: 'Alt+Ctrl+I', dividerBefore: true, action: () => { setImageSizeModalOpen(true); close(); } },
        { label: 'AI Resolution Enhancer...', shortcut: 'Alt+Ctrl+U', action: () => { setResolutionModalOpen(true); close(); } },
        { label: 'Canvas Size...', shortcut: 'Alt+Ctrl+C', action: () => { setCanvasSizeModalOpen(true); close(); } },
        { label: 'Variables & Data Sets (CSV)...', action: () => { setDevPipelineTab('variables'); setDevPipelineOpen(true); close(); } },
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
        { label: 'New Fill Layer (Solid / Gradient / Pattern)...', action: () => { setLayerEngineTab('fill'); setLayerEngineOpen(true); close(); } },
        { label: 'New Adjustment Layer: Curves', action: () => { addAdjustmentLayerPreset('curves'); setRightPanelTab('properties'); close(); } },
        { label: 'New Adjustment Layer: Levels', action: () => { addAdjustmentLayerPreset('levels'); setRightPanelTab('properties'); close(); } },
        { label: 'New Adjustment Layer: Hue/Saturation', action: () => { addAdjustmentLayerPreset('hue-sat'); setRightPanelTab('properties'); close(); } },
        { label: 'New Adjustment Layer: Black & White', action: () => { addAdjustmentLayerPreset('bw'); setRightPanelTab('properties'); close(); } },
        { label: 'Layer Style (FX) & Fill vs Opacity...', dividerBefore: true, action: () => { setLayerEngineTab('styles'); setLayerEngineOpen(true); close(); } },
        { label: 'Group, Vector Mask & Lock Options...', action: () => { setLayerEngineTab('masks-locks'); setLayerEngineOpen(true); close(); } },
        { label: 'Layer Mask: Create from Transparency', action: () => { void createMaskFromTransparency(); close(); } },
        { label: 'Duplicate Active Layer', shortcut: 'Ctrl+J', dividerBefore: true, action: () => { if (activeDoc) duplicateLayer(activeDoc.selectedLayerId); close(); } },
        { label: 'Smart Objects (Convert / Replace / Export)...', action: () => { setLayerEngineTab('smart'); setLayerEngineOpen(true); close(); } },
        { label: 'Convert to Smart Object', action: () => { if (activeDoc) convertLayerToSmartObject(activeDoc.selectedLayerId); close(); } },
        { label: 'Create / Release Clipping Mask', action: () => { if (activeDoc) toggleClippingMask(activeDoc.selectedLayerId); close(); } },
        { label: 'Invert Layer Mask', shortcut: 'Ctrl+I', action: () => { invertLayerMask(); close(); } },
        { label: 'Group Active Layer', shortcut: 'Ctrl+G', action: () => { groupSelectedLayer(); close(); } },
        { label: 'Arrange: Bring Forward', shortcut: 'Ctrl+]', dividerBefore: true, action: () => { arrangeActiveLayer('forward'); close(); } },
        { label: 'Arrange: Send Backward', shortcut: 'Ctrl+[', action: () => { arrangeActiveLayer('backward'); close(); } },
        { label: 'Scene Graph & Dirty Tile Monitor...', action: () => { setLayerEngineTab('tree'); setLayerEngineOpen(true); close(); } },
        { label: 'Merge Down', shortcut: 'Ctrl+E', dividerBefore: true, action: () => { if (activeDoc) mergeDownLayer(activeDoc.selectedLayerId); close(); } },
        { label: 'Stamp Visible', shortcut: 'Ctrl+Alt+Shift+E', action: () => { void stampVisibleLayer(); close(); } },
        { label: 'Flatten Image', action: () => { flattenAllLayers(); close(); } },
        { label: 'Auto-Blend Stacked Layers', action: () => { autoBlendLayers(); setRightPanelTab('layers'); close(); } },
        { label: 'Frequency Separation (Tone + Texture)', action: () => { void runFrequencySeparation(); setRightPanelTab('layers'); close(); } },
        { label: 'New Artboard', action: () => { addArtboard(); close(); } },
        { label: 'Artboard Screen Presets...', action: () => { setDevPipelineTab('artboards'); setDevPipelineOpen(true); close(); } },
        { label: 'Copy CSS (Selected Layer)', dividerBefore: true, action: () => {
          const sel = activeDoc?.layers.find((l) => l.id === activeDoc.selectedLayerId);
          if (sel && activeDoc) {
            const css = generateLayerCss(sel, activeDoc.width, activeDoc.height);
            navigator.clipboard?.writeText(css).catch(() => {});
            showToast(`Copied CSS for "${sel.name}"`);
          }
          close();
        } },
        { label: 'Copy SVG (Selected Layer)', action: () => {
          const sel = activeDoc?.layers.find((l) => l.id === activeDoc.selectedLayerId);
          if (sel && activeDoc) {
            const svg = generateLayerSvg(sel, activeDoc.width, activeDoc.height);
            navigator.clipboard?.writeText(svg).catch(() => {});
            showToast(`Copied SVG for "${sel.name}"`);
          }
          close();
        } },
        { label: 'Link Asset Across Screens...', action: () => { setDevPipelineTab('linked'); setDevPipelineOpen(true); close(); } },
        { label: 'Flatten and Export Layer (PNG)', action: () => { if (activeDoc) flattenAndExportLayer(activeDoc.selectedLayerId); close(); } },
        { label: 'Delete Active Layer', dividerBefore: true, action: () => { if (activeDoc) deleteLayer(activeDoc.selectedLayerId); close(); } }
      );
    } else if (menu === 'Select') {
      items.push(
        { label: 'All Canvas', shortcut: 'Ctrl+A', action: () => { setSelection({ x: 0, y: 0, width: 1, height: 1, shape: 'rect' }); close(); } },
        { label: 'Deselect', shortcut: 'Ctrl+D', action: () => { setSelection(null); close(); } },
        { label: 'Reselect', shortcut: 'Ctrl+Shift+D', action: () => { reselectLastSelection(); close(); } },
        { label: 'Inverse Selection', shortcut: 'Ctrl+Shift+I', action: () => { invertActiveSelection(); close(); } },
        { label: 'Select Subject', dividerBefore: true, action: () => { setSelectStudioTab('subject-sky'); setSelectStudioOpen(true); close(); } },
        { label: 'Select Sky (Horizon-Aware)...', action: () => { setSelectStudioTab('subject-sky'); setSelectStudioOpen(true); close(); } },
        { label: 'Focus Area (Sharpness Map)...', action: () => { setSelectStudioTab('focus-area'); setSelectStudioOpen(true); close(); } },
        { label: 'Remove Background', action: () => { void performBackgroundRemoval(); close(); } },
        { label: 'Color Range (CIELAB)...', dividerBefore: true, action: () => { setColorRangeModalOpen(true); close(); } },
        { label: 'Color Range Studio (Lab / HSV / RGB)...', action: () => { setSelectStudioTab('color-range'); setSelectStudioOpen(true); close(); } },
        { label: 'Grow (Contiguous BFS)...', action: () => { setSelectStudioTab('grow-similar'); setSelectStudioOpen(true); close(); } },
        { label: 'Similar (Global Match)...', action: () => { setSelectStudioTab('grow-similar'); setSelectStudioOpen(true); close(); } },
        { label: 'Select & Mask...', shortcut: 'Alt+Ctrl+R', dividerBefore: true, action: () => { setSelectAndMaskModalOpen(true); close(); } },
        { label: 'Matting & Trimap Decontaminate...', action: () => { setSelectStudioTab('matting'); setSelectStudioOpen(true); close(); } },
        { label: 'Modify: Feather / Border / Smooth...', dividerBefore: true, action: () => { setSelectStudioTab('modify'); setSelectStudioOpen(true); close(); } },
        { label: 'Modify: Expand +8px', action: () => { modifyActiveSelection(8); close(); } },
        { label: 'Modify: Contract -8px', action: () => { modifyActiveSelection(-8); close(); } },
        { label: 'Transform Selection...', action: () => { setSelectStudioTab('transform'); setSelectStudioOpen(true); close(); } },
        { label: 'Save Selection to Alpha Channel...', dividerBefore: true, action: () => { saveActiveSelectionChannel(); setRightPanelTab('channels'); close(); } },
        { label: 'Load Selection from Alpha Channel...', action: () => {
          const first = activeDoc?.savedChannels?.[0];
          if (first) loadSavedSelectionChannel(first.id, 'replace');
          else setRightPanelTab('channels');
          close();
        } },
        { label: 'Quick Mask Mode', shortcut: 'Q', checked: quickMaskMode, action: () => { setQuickMaskMode(!quickMaskMode); close(); } }
      );
    } else if (menu === 'Filter') {
      items.push(
        { label: 'Filter Gallery & Pipeline Studio (31 Filters)...', shortcut: 'Alt+Shift+F', action: () => { setFilterGalleryOpen(true); close(); } },
        { label: 'Camera Raw Filter...', shortcut: 'Shift+Ctrl+A', dividerBefore: true, action: () => { setFilterStudioTab('camera-raw'); setFilterStudioOpen(true); close(); } },
        { label: 'Lens Correction...', action: () => { setFilterStudioTab('lens-correction'); setFilterStudioOpen(true); close(); } },
        { label: 'Liquify Warp Studio...', shortcut: 'Shift+Ctrl+X', action: () => { setLiquifyModalOpen(true); close(); } },
        { label: 'Frequency Separation Retouch', action: () => { void runFrequencySeparation(); setRightPanelTab('layers'); close(); } },
        { label: '3D Product Mockup & Extrusion Studio...', action: () => { setMockup3dModalOpen(true); close(); } },
        { label: 'Multi-Photo Merge (HDR / Pano)...', action: () => { setMultiMergeModalOpen(true); close(); } },
        { label: 'Gaussian Blur...', dividerBefore: true, action: () => { setFilterStudioTab('gaussian-blur'); setFilterStudioOpen(true); close(); } },
        { label: 'Other: High Pass...', action: () => { setFilterStudioTab('high-pass'); setFilterStudioOpen(true); close(); } },
        { label: 'Unsharp Mask / Smart Sharpen...', action: () => { setFilterStudioTab('unsharp-mask'); setFilterStudioOpen(true); close(); } },
        { label: 'Noise Reduction...', action: () => { setFilterStudioTab('noise-reduction'); setFilterStudioOpen(true); close(); } },
        { label: 'Add Noise (Film Grain)...', action: () => { setFilterStudioTab('add-noise'); setFilterStudioOpen(true); close(); } },
        { label: 'Motion Blur', dividerBefore: true, action: () => { updateManualAdjustment('creative', { blur: 6, blurType: 'motion', glow: 0, halftone: 0, duotone: false, duotoneShadow: '#000', duotoneHighlight: '#fff', posterize: 0, sketch: 0, watercolor: 0, highPass: 0 }); setRightPanelTab('adjustments'); close(); } },
        { label: 'Lens Blur (Bokeh)', action: () => { updateManualAdjustment('creative', { blur: 5, blurType: 'lens', glow: 0, halftone: 0, duotone: false, duotoneShadow: '#000', duotoneHighlight: '#fff', posterize: 0, sketch: 0, watercolor: 0, highPass: 0 }); setRightPanelTab('adjustments'); close(); } },
        { label: 'Dreamy Glow', dividerBefore: true, action: () => { applyPreset('cre-dreamy-glow', 85); close(); } },
        { label: 'Pencil Sketch', action: () => { updateManualAdjustment('creative', { blur: 0, blurType: 'gaussian', glow: 0, halftone: 0, duotone: false, duotoneShadow: '#000', duotoneHighlight: '#fff', posterize: 0, sketch: 85, watercolor: 0, highPass: 0 }); setRightPanelTab('adjustments'); close(); } },
        { label: 'Watercolor Paint', action: () => { updateManualAdjustment('creative', { blur: 0, blurType: 'gaussian', glow: 0, halftone: 0, duotone: false, duotoneShadow: '#000', duotoneHighlight: '#fff', posterize: 0, sketch: 0, watercolor: 65, highPass: 0 }); setRightPanelTab('adjustments'); close(); } }
      );
    } else if (menu === 'Colors') {
      items.push(
        { label: 'Brightness / Contrast...', action: () => { setAdjStudioTab('brightness-contrast'); setAdjStudioOpen(true); close(); } },
        { label: 'Exposure...', action: () => { setAdjStudioTab('exposure'); setAdjStudioOpen(true); close(); } },
        { label: 'Levels...', shortcut: 'Ctrl+L', dividerBefore: true, action: () => { setAdjStudioTab('levels'); setAdjStudioOpen(true); close(); } },
        { label: 'Curves...', shortcut: 'Ctrl+M', action: () => { setAdjStudioTab('curves'); setAdjStudioOpen(true); close(); } },
        { label: 'Color Balance...', dividerBefore: true, action: () => { setAdjStudioTab('color-balance'); setAdjStudioOpen(true); close(); } },
        { label: 'Hue / Saturation...', shortcut: 'Ctrl+U', action: () => { setAdjStudioTab('hue-sat'); setAdjStudioOpen(true); close(); } },
        { label: 'Vibrance...', action: () => { setAdjStudioTab('vibrance'); setAdjStudioOpen(true); close(); } }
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
        { label: 'New Guide...', dividerBefore: true, action: () => { window.dispatchEvent(new CustomEvent('photomaster-open-new-guide')); close(); } },
        { label: 'Lock Guides', checked: guidesLockedUI, action: () => { window.dispatchEvent(new CustomEvent('photomaster-toggle-guides-lock')); close(); } },
        { label: 'Reset Ruler Origin (0,0)', action: () => { window.dispatchEvent(new CustomEvent('photomaster-reset-ruler-origin')); close(); } },
        { label: 'Add Horizontal Reference (50%)', action: () => { addCanvasGuide('h', 0.5); close(); } },
        { label: 'Add Vertical Reference (50%)', action: () => { addCanvasGuide('v', 0.5); close(); } },
        { label: 'Clear All Reference Guides', action: () => { clearCanvasGuides(); close(); } },
        { label: 'Layout Guides & Breakpoints...', action: () => { setDevPipelineTab('guides'); setDevPipelineOpen(true); close(); } },
        { label: 'Soft Proof: sRGB (Web Standard)', dividerBefore: true, checked: proofProfile === 'srgb', action: () => { setProofProfile('srgb'); close(); } },
        { label: 'Soft Proof: Display P3', checked: proofProfile === 'display-p3', action: () => { setProofProfile('display-p3'); close(); } },
        { label: 'Soft Proof: Adobe RGB', checked: proofProfile === 'adobe-rgb', action: () => { setProofProfile('adobe-rgb'); close(); } },
        { label: 'Soft Proof: ProPhoto RGB (ROMM)', checked: proofProfile === 'prophoto-rgb', action: () => { setProofProfile('prophoto-rgb'); close(); } },
        { label: 'Soft Proof: CMYK Press Sim', checked: proofProfile === 'cmyk-sim', action: () => { setProofProfile('cmyk-sim'); close(); } },
        { label: 'Soft Proof: US SWOP v2 CMYK', checked: proofProfile === 'cmyk-swop', action: () => { setProofProfile('cmyk-swop'); close(); } },
        { label: 'Proof Intent: Perceptual', checked: softProofIntent === 'perceptual', action: () => { setSoftProofIntent('perceptual'); close(); } },
        { label: 'Proof Intent: Relative Colorimetric', checked: softProofIntent === 'relative-colorimetric', action: () => { setSoftProofIntent('relative-colorimetric'); close(); } },
        { label: 'Proof Black Point Compensation', checked: blackPointCompensation, action: () => { setBlackPointCompensation(!blackPointCompensation); close(); } },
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
        ...TOOLBAR_ORDER.map((id) => ({
          label: TOOLBAR_META[id].label,
          shortcut: TOOLBAR_META[id].shortcut,
          checked: toolbars[id].visible,
          action: () => {
            updateToolbarConfig(id, { visible: !toolbars[id].visible });
            close();
          },
        })),
        {
          label: TOOLBAR_ORDER.every((id) => toolbars[id].locked)
            ? 'Unlock All Toolbars'
            : 'Lock All Toolbars',
          shortcut: 'Alt+Shift+L',
          checked: TOOLBAR_ORDER.every((id) => toolbars[id].locked),
          action: () => {
            toggleAllToolbarsLock();
            close();
          },
        },
        {
          label: 'Reset All Toolbars',
          shortcut: 'Alt+Shift+0',
          action: () => {
            resetAllToolbars();
            close();
          },
        },
        {
          label: 'Toolbar Settings...',
          action: () => {
            setToolbarManagerOpen(true);
            close();
          },
        },
        { label: 'Right Studio Dock', dividerBefore: true, checked: !rightPanelCollapsed, action: () => { setRightPanelCollapsed(!rightPanelCollapsed); close(); } },
        { label: 'Split Dock Pane', checked: Boolean(secondaryRightPanelTab), action: () => { setSecondaryRightPanelTab(secondaryRightPanelTab ? null : 'channels'); close(); } },
        { label: 'Layers', dividerBefore: true, checked: rightPanelTab === 'layers', action: () => { setRightPanelCollapsed(false); setRightPanelTab('layers'); close(); } },
        { label: 'Adjustments', checked: rightPanelTab === 'adjustments', action: () => { setRightPanelCollapsed(false); setRightPanelTab('adjustments'); close(); } },
        { label: 'Channels', checked: rightPanelTab === 'channels', action: () => { setRightPanelCollapsed(false); setRightPanelTab('channels'); close(); } },
        { label: 'Paths', checked: rightPanelTab === 'paths', action: () => { setRightPanelCollapsed(false); setRightPanelTab('paths'); close(); } },
        { label: 'Actions', shortcut: 'Alt+F9', checked: rightPanelTab === 'actions', action: () => { setRightPanelCollapsed(false); setRightPanelTab('actions'); close(); } },
        { label: 'Developer & UI/UX Pipeline...', action: () => { setDevPipelineTab('code'); setDevPipelineOpen(true); close(); } },
        { label: 'Timeline (Motion)', checked: rightPanelTab === 'timeline', action: () => { setRightPanelCollapsed(false); setRightPanelTab('timeline'); close(); } },
        {
          label: 'Magnetic Panel Snapping',
          dividerBefore: true,
          checked: magneticSnapEnabled,
          action: () => {
            setMagneticSnapEnabled(!magneticSnapEnabled);
            close();
          },
        },
        ...(floatingPanels.length > 0
          ? [
              {
                label: `Dock All Floating Panels (${floatingPanels.length})`,
                action: () => {
                  floatingPanels.forEach((fp) => dockPanelToZone(fp.id, 'right-dock'));
                  close();
                },
              },
            ]
          : []),
        ...savedLayouts.map((l, idx) => ({
          label: `Workspace: ${l.name}`,
          dividerBefore: idx === 0,
          checked: savedWorkspacePreset === l.name,
          action: () => {
            handleWorkspacePresetSelect(l.name);
            close();
          },
        })),
        {
          label: 'Save Current Layout...',
          dividerBefore: true,
          action: () => {
            setNewWorkspaceName(
              savedWorkspacePreset && savedWorkspacePreset !== 'Custom Workspace'
                ? `${savedWorkspacePreset} Custom`
                : 'My Studio Layout'
            );
            setWorkspaceManagerOpen(true);
            close();
          },
        },
        {
          label: 'Reset Active Workspace',
          action: () => {
            resetActiveWorkspaceLayout();
            close();
          },
        }
      );
    } else if (menu === 'Help') {
      items.push(
        { label: 'Interactive Guided Lessons...', action: () => { setGuidedTourOpen(true); close(); } },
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
      {crashRecoverySnapshot && (
        <div
          role="region"
          aria-label="Crash Recovery"
          className="px-3 py-1.5 bg-amber-500/15 border-b border-amber-500/40 flex items-center justify-between gap-2 text-xs text-amber-200 shrink-0 z-50"
        >
          <span className="truncate font-medium">
            Unsaved session recovered: <strong>{crashRecoverySnapshot.document.name}</strong> (
            {new Date(crashRecoverySnapshot.savedAt).toLocaleTimeString()})
          </span>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={restoreCrashRecovery}
              className="px-2.5 py-0.5 rounded bg-amber-500 hover:bg-amber-400 text-zinc-950 font-semibold text-[11px] whitespace-nowrap"
            >
              Restore Unsaved Session
            </button>
            <button
              type="button"
              onClick={dismissCrashRecovery}
              className="px-2 py-0.5 rounded bg-zinc-800 hover:bg-zinc-700 text-zinc-300 text-[11px] whitespace-nowrap"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}
      {screenMode !== 'fullscreen' && (
        <MasterTitleBar
          workspaceName={savedLayouts.some((l) => l.name === savedWorkspacePreset) ? savedWorkspacePreset : 'Essentials'}
          savedLayouts={savedLayouts}
          onSelectWorkspace={(name) => loadWorkspaceLayout(name)}
          onCloseDocument={activeDoc ? () => closeDocument(activeDoc.id) : undefined}
        />
      )}
      <nav
        onClick={(e) => e.stopPropagation()}
        className="h-8 px-2.5 flex items-center justify-between border-b border-zinc-300 dark:border-[#35353a] bg-white dark:bg-[#232326] text-xs shrink-0 select-none relative z-50"
      >
        <div className="flex items-center gap-1.5 min-w-0">
          <div className="flex items-center gap-0.5 overflow-x-auto">
            {(
              ['File', 'Edit', 'Image', 'Select', 'Layer', 'Filter', 'Colors', 'View', 'Presets', 'AI Studio', 'Window', 'Help'] as MenuName[]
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
                {MENU_LABEL_KEYS[menu] ? translate(language, MENU_LABEL_KEYS[menu]!) : menu}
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

          {/* Photoshop Workspace Switcher + Preset Manager */}
          <div className="relative flex items-center gap-0.5">
            <select
              aria-label="Workspace Preset"
              value={savedLayouts.some((l) => l.name === savedWorkspacePreset) ? savedWorkspacePreset : 'Essentials'}
              onChange={(e) => handleWorkspacePresetSelect(e.target.value)}
              title="Switch Photoshop Workspace Layout"
              className="px-1.5 py-0.5 rounded-xs bg-zinc-100 dark:bg-[#19191b] border border-zinc-300 dark:border-[#3d3d43] text-[11px] font-medium text-zinc-700 dark:text-zinc-200 focus:outline-none max-w-[168px]"
            >
              {savedLayouts.map((l) => (
                <option key={l.name} value={l.name}>
                  Workspace: {l.name}
                </option>
              ))}
            </select>
            <button
              type="button"
              aria-label="Manage Workspace Presets"
              aria-expanded={workspaceManagerOpen}
              onClick={() => {
                setNewWorkspaceName(
                  savedWorkspacePreset && savedWorkspacePreset !== 'Custom Workspace'
                    ? `${savedWorkspacePreset} Custom`
                    : 'My Studio Layout'
                );
                setWorkspaceManagerOpen((v) => !v);
              }}
              title="Save, Snap & Manage Workspace Layout Presets"
              className={`p-1 rounded-xs border text-[11px] transition-colors ${
                workspaceManagerOpen
                  ? 'bg-sky-500 text-white border-sky-500'
                  : 'bg-zinc-100 dark:bg-[#19191b] border-zinc-300 dark:border-[#3d3d43] text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100'
              }`}
            >
              <LayoutGrid className="w-3 h-3" />
            </button>

            {workspaceManagerOpen && (
              <div
                role="dialog"
                aria-label="Workspace Presets Manager"
                onClick={(e) => e.stopPropagation()}
                className="fixed right-10 top-9 z-[130] w-72 rounded-md bg-white dark:bg-[#232326] border border-zinc-300 dark:border-[#3d3d43] shadow-2xl p-3 space-y-2.5 text-xs"
              >
                <div className="flex items-center justify-between border-b border-zinc-200 dark:border-[#35353a] pb-1.5">
                  <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                    Workspace Presets &amp; Docking
                  </span>
                  <button
                    type="button"
                    aria-label="Close Workspace Presets Manager"
                    onClick={() => setWorkspaceManagerOpen(false)}
                    className="text-zinc-400 hover:text-zinc-200"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const clean = newWorkspaceName.trim();
                    if (!clean) return;
                    saveWorkspaceLayout(clean);
                    setNewWorkspaceName('');
                  }}
                  className="flex items-center gap-1.5"
                >
                  <input
                    type="text"
                    aria-label="Workspace preset name"
                    value={newWorkspaceName}
                    onChange={(e) => setNewWorkspaceName(e.target.value)}
                    placeholder="New layout name..."
                    className="flex-1 min-w-0 px-2 py-1 rounded-xs bg-zinc-100 dark:bg-[#19191b] border border-zinc-300 dark:border-[#3d3d43] text-[11px]"
                  />
                  <button
                    type="submit"
                    className="px-2 py-1 rounded-xs bg-sky-500 hover:bg-sky-400 text-white text-[11px] font-semibold shrink-0"
                  >
                    Save
                  </button>
                </form>

                <div className="flex items-center justify-between gap-1.5">
                  <button
                    type="button"
                    aria-pressed={magneticSnapEnabled}
                    onClick={() => setMagneticSnapEnabled(!magneticSnapEnabled)}
                    className={`flex-1 px-2 py-1 rounded-xs border text-[11px] font-medium flex items-center justify-between ${
                      magneticSnapEnabled
                        ? 'bg-emerald-500/15 border-emerald-500/50 text-emerald-600 dark:text-emerald-300'
                        : 'bg-zinc-100 dark:bg-[#1b1b1e] border-zinc-300 dark:border-[#3d3d43] text-zinc-500'
                    }`}
                  >
                    <span className="flex items-center gap-1">
                      <Magnet className="w-3 h-3" /> Magnetic Snap
                    </span>
                    <span>{magneticSnapEnabled ? 'ON' : 'OFF'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => resetActiveWorkspaceLayout()}
                    className="px-2 py-1 rounded-xs border border-zinc-300 dark:border-[#3d3d43] bg-zinc-100 dark:bg-[#1b1b1e] hover:border-amber-500 text-[11px]"
                    title="Reset Active Preset to Default Docking"
                  >
                    Reset
                  </button>
                </div>

                <div className="space-y-1 max-h-44 overflow-y-auto pr-0.5">
                  {savedLayouts.map((preset) => {
                    const isActive = savedWorkspacePreset === preset.name;
                    return (
                      <div
                        key={preset.name}
                        className={`flex items-center justify-between gap-1 px-2 py-1 rounded-xs border ${
                          isActive
                            ? 'bg-sky-500/10 border-sky-500/50'
                            : 'bg-zinc-50 dark:bg-[#1c1c1f] border-zinc-200 dark:border-[#333338]'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => handleWorkspacePresetSelect(preset.name)}
                          className="flex-1 text-left truncate text-[11px] font-medium hover:text-sky-500"
                        >
                          {preset.name}
                        </button>
                        {!preset.isBuiltin && (
                          <button
                            type="button"
                            aria-label={`Delete workspace ${preset.name}`}
                            onClick={() => deleteWorkspaceLayout(preset.name)}
                            className="p-0.5 text-zinc-400 hover:text-rose-500"
                            title={`Delete ${preset.name}`}
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>

                <div className="pt-1.5 border-t border-zinc-200 dark:border-[#35353a] flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      const activeObj =
                        savedLayouts.find((l) => l.name === savedWorkspacePreset) ?? savedLayouts[0];
                      if (!activeObj) return;
                      const json = serializeWorkspacePresetPackage(activeObj);
                      const blob = new Blob([json], { type: 'application/json' });
                      const url = URL.createObjectURL(blob);
                      const a = document.createElement('a');
                      a.href = url;
                      a.download = `${activeObj.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.pmworkspace`;
                      a.click();
                      URL.revokeObjectURL(url);
                      showToast(`Exported ${activeObj.name}.pmworkspace`);
                    }}
                    className="flex-1 py-1 px-2 rounded-xs bg-zinc-100 dark:bg-[#1b1b1e] border border-zinc-300 dark:border-[#3d3d43] hover:border-sky-500 text-[10px] font-medium flex items-center justify-center gap-1"
                  >
                    <Download className="w-3 h-3" /> Export .pmworkspace
                  </button>
                  <button
                    type="button"
                    onClick={() => workspaceImportInputRef.current?.click()}
                    className="flex-1 py-1 px-2 rounded-xs bg-zinc-100 dark:bg-[#1b1b1e] border border-zinc-300 dark:border-[#3d3d43] hover:border-sky-500 text-[10px] font-medium flex items-center justify-center gap-1"
                  >
                    <Upload className="w-3 h-3" /> Import
                  </button>
                </div>
              </div>
            )}
          </div>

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
          <div className="flex items-center pl-1 border-l border-zinc-300 dark:border-[#3b3b40] gap-0.5">
            <button
              onClick={() => setShowBottomFilmstrip(!showBottomFilmstrip)}
              title="Toggle Preset Filmstrip"
              className="p-1 rounded-xs hover:bg-zinc-200 dark:hover:bg-[#343439] text-zinc-500"
            >
              <Minus className="w-3 h-3" />
            </button>
          </div>
        </div>
      </nav>

      {/* 1B. PDF MASTER 11-TAB RIBBON & STANDARD TOOLBAR */}
      {activeDoc && !showHomeScreen && screenMode !== 'fullscreen' && (
        <>
          <MasterRibbon
            config={toolbars.ribbon}
            onUpdate={updateToolbarConfig}
            onReset={resetToolbar}
            onOpenManager={() => setToolbarManagerOpen(true)}
            onDragDockPreview={setToolbarDropZone}
            onOpenAdjustment={(tab) => {
              setAdjStudioTab(tab);
              setAdjStudioOpen(true);
            }}
            onOpenFilterGallery={() => setFilterGalleryOpen(true)}
            onOpenFilterStudio={() => setFilterStudioOpen(true)}
            onOpenDevPipeline={() => setDevPipelineOpen(true)}
            onOpenLiquify={() => setLiquifyModalOpen(true)}
            onAddAnnotation={handleAddAnnotation}
            showGrid={showGrid}
            onToggleGrid={() => setShowGrid(!showGrid)}
            showGuides={showGuides}
            onToggleGuides={() => {
              setShowGuides((v) => !v);
              toggleSnapModeFlag('guides');
            }}
          />
          <StandardToolbar
            config={toolbars.standard}
            onUpdate={updateToolbarConfig}
            onReset={resetToolbar}
            onOpenManager={() => setToolbarManagerOpen(true)}
            onDragDockPreview={setToolbarDropZone}
          />
        </>
      )}

      {/* 2. PHOTOSHOP TOOL OPTIONS BAR (UI2 Editor Mode — Dockable, Floatable, Lockable, Resizable) */}
      {activeDoc && !showHomeScreen && screenMode !== 'fullscreen' && toolbars.options.visible && (() => {
        const optCfg = toolbars.options;
        const optMetrics = getToolbarIconMetrics(optCfg.iconSize);
        const optIsVert = optCfg.orientation === 'vertical';
        const optWrapperClass =
          optCfg.dock === 'floating'
            ? `ps-panel-tabbar fixed z-[45] rounded-md border border-[var(--ps-panel-border-strong)] shadow-2xl p-1.5 flex ${
                optIsVert ? 'flex-col items-stretch max-h-[80vh] max-w-[260px] overflow-y-auto' : 'flex-row items-center max-w-[92vw] overflow-x-auto'
              } gap-2 select-none`
            : optCfg.dock === 'left'
              ? `ps-panel-tabbar fixed left-0 top-8 bottom-7 z-[38] border-r border-[var(--ps-panel-border)] shadow-xl p-1.5 flex ${
                  optIsVert ? 'flex-col items-stretch w-56 overflow-y-auto' : 'flex-row items-center max-w-[46vw] overflow-x-auto h-10 bottom-auto'
                } gap-2 select-none`
              : optCfg.dock === 'right'
                ? `ps-panel-tabbar fixed right-9 top-8 bottom-7 z-[38] border-l border-[var(--ps-panel-border)] shadow-xl p-1.5 flex ${
                    optIsVert ? 'flex-col items-stretch w-56 overflow-y-auto' : 'flex-row items-center max-w-[46vw] overflow-x-auto h-10 bottom-auto'
                  } gap-2 select-none`
                : `px-2.5 py-1 flex ${
                    optIsVert ? 'flex-col items-stretch max-h-40 overflow-y-auto' : 'min-h-9 flex-row items-center justify-between'
                  } gap-3 border-b border-zinc-300 dark:border-[#35353a] bg-zinc-50 dark:bg-[#2a2a2e] shrink-0 overflow-x-auto select-none`;
        const optStyle: React.CSSProperties | undefined =
          optCfg.dock === 'floating'
            ? { left: `${optCfg.floatingX}px`, top: `${optCfg.floatingY}px` }
            : undefined;
        return (
        <div
          data-toolbar-id="options"
          data-dock={optCfg.dock}
          data-orientation={optCfg.orientation}
          data-locked={String(optCfg.locked)}
          data-icon-size={optCfg.iconSize}
          aria-label="Tool Options Bar"
          style={optStyle}
          className={optWrapperClass}
        >
          {/* Context-Sensitive Tool Options */}
          <div className={`flex ${optIsVert ? 'flex-wrap items-center' : 'items-center'} gap-2 ${optMetrics.textClass} min-w-0`}>
            <ToolbarHandle
              config={optCfg}
              onUpdate={updateToolbarConfig}
              onReset={resetToolbar}
              onOpenManager={() => setToolbarManagerOpen(true)}
              onDragDockPreview={setToolbarDropZone}
              compact
            />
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
              activeTool === 'adjustment-brush' ||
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
              activeTool === 'freeform-pen' ||
              activeTool === 'curvature-pen') && (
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
                    <button
                      type="button"
                      onClick={() => {
                        setRightPanelCollapsed(false);
                        setRightPanelTab('brush-settings');
                      }}
                      title="Open Brush Settings panel"
                      className="px-2 py-0.5 rounded text-[11px] font-medium whitespace-nowrap bg-zinc-200/80 dark:bg-[#323237] hover:bg-[#1473e6] hover:text-white"
                    >
                      Brush Settings
                    </button>
                  </>
                )}
                {activeTool === 'adjustment-brush' && (
                  <div className="flex items-center gap-1">
                    {([
                      ['exposure', 'Exposure'],
                      ['contrast', 'Contrast'],
                      ['hue-sat', 'Hue/Sat'],
                      ['bw', 'B&W'],
                    ] as const).map(([k, lbl]) => (
                      <button
                        key={k}
                        type="button"
                        onClick={() => setAdjBrushKind(k)}
                        className={`px-2 py-0.5 rounded text-[10px] font-medium ${
                          adjBrushKind === k
                            ? 'bg-[#1473e6] text-white font-semibold'
                            : 'bg-zinc-200/80 dark:bg-[#323237] text-zinc-600 dark:text-zinc-300'
                        }`}
                      >
                        {lbl}
                      </button>
                    ))}
                  </div>
                )}
                {activeTool === 'healing' && (
                  <select
                    aria-label="Spot Healing Fill Type"
                    value={spotHealMode}
                    onChange={(e) => setSpotHealMode(e.target.value as 'content-aware' | 'create-texture' | 'proximity-match')}
                    className="px-1.5 py-0.5 rounded text-[10px] bg-zinc-100 dark:bg-zinc-800 border border-zinc-300 dark:border-zinc-700"
                  >
                    <option value="content-aware">Content-Aware</option>
                    <option value="create-texture">Create Texture</option>
                    <option value="proximity-match">Proximity Match</option>
                  </select>
                )}
                {activeTool === 'background-eraser' && (
                  <div className="flex items-center gap-0.5 bg-zinc-200/70 dark:bg-[#19191b] p-0.5 rounded">
                    {(['continuous', 'once'] as const).map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setBgEraserSampling(m)}
                        className={`px-1.5 py-0.5 rounded text-[10px] capitalize ${
                          bgEraserSampling === m ? 'bg-[#1473e6] text-white font-semibold' : 'text-zinc-500'
                        }`}
                      >
                        {m}
                      </button>
                    ))}
                  </div>
                )}
                {activeTool === 'art-history-brush' && (
                  <select
                    aria-label="Art History Style"
                    value={artHistoryStyle}
                    onChange={(e) => setArtHistoryStyle(e.target.value)}
                    className="px-1.5 py-0.5 rounded text-[10px] bg-zinc-100 dark:bg-zinc-800 border border-zinc-300 dark:border-zinc-700"
                  >
                    <option value="tight-short">Tight Short</option>
                    <option value="tight-medium">Tight Medium</option>
                    <option value="dab">Dab</option>
                    <option value="loose-curl">Loose Curl</option>
                  </select>
                )}
                {(activeTool === 'pen' || activeTool === 'freeform-pen' || activeTool === 'curvature-pen') && (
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
                  <div className="flex items-center gap-1.5">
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
                    {dodgeBurnMode === 'sponge' ? (
                      <select
                        aria-label="Sponge Mode"
                        value={spongeMode}
                        onChange={(e) => setSpongeMode(e.target.value as 'desaturate' | 'saturate')}
                        className="px-1.5 py-0.5 rounded text-[10px] bg-zinc-100 dark:bg-zinc-800 border border-zinc-300 dark:border-zinc-700"
                      >
                        <option value="desaturate">Desaturate</option>
                        <option value="saturate">Saturate</option>
                      </select>
                    ) : (
                      <select
                        aria-label="Tonal Range"
                        value={dodgeRange}
                        onChange={(e) => setDodgeRange(e.target.value as 'shadows' | 'midtones' | 'highlights')}
                        className="px-1.5 py-0.5 rounded text-[10px] bg-zinc-100 dark:bg-zinc-800 border border-zinc-300 dark:border-zinc-700"
                      >
                        <option value="shadows">Shadows</option>
                        <option value="midtones">Midtones</option>
                        <option value="highlights">Highlights</option>
                      </select>
                    )}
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
                    <button
                      type="button"
                      onClick={() => setCloneShowOverlay(!cloneShowOverlay)}
                      title="Show live Clone Source Ghost Overlay inside brush ring"
                      className={`px-2 py-0.5 rounded text-[11px] font-medium whitespace-nowrap ${
                        cloneShowOverlay
                          ? 'bg-amber-500 text-zinc-950 font-semibold'
                          : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-500'
                      }`}
                    >
                      Ghost Overlay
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
              activeTool === 'object-select' ||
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
                {(activeTool === 'marquee' || activeTool === 'elliptical-marquee') && (
                  <div className="hidden lg:flex items-center gap-1">
                    <select
                      aria-label="Marquee Style"
                      value={marqueeStyle}
                      onChange={(e) => setMarqueeStyle(e.target.value as 'normal' | 'fixed-ratio' | 'fixed-size')}
                      className="px-1.5 py-0.5 rounded text-[10px] bg-zinc-100 dark:bg-zinc-800 border border-zinc-300 dark:border-zinc-700"
                    >
                      <option value="normal">Normal</option>
                      <option value="fixed-ratio">Fixed Ratio</option>
                      <option value="fixed-size">Fixed Size</option>
                    </select>
                    {marqueeStyle !== 'normal' && (
                      <>
                        <input
                          type="number"
                          min={1}
                          value={marqueeFixedW}
                          onChange={(e) => setMarqueeFixedW(Math.max(1, Number(e.target.value) || 1))}
                          className="w-10 px-1 py-0.5 rounded text-[10px] font-mono-nums bg-zinc-100 dark:bg-zinc-800 border border-zinc-300 dark:border-zinc-700"
                          aria-label="Marquee Width"
                        />
                        <span className="text-[10px] text-zinc-500">×</span>
                        <input
                          type="number"
                          min={1}
                          value={marqueeFixedH}
                          onChange={(e) => setMarqueeFixedH(Math.max(1, Number(e.target.value) || 1))}
                          className="w-10 px-1 py-0.5 rounded text-[10px] font-mono-nums bg-zinc-100 dark:bg-zinc-800 border border-zinc-300 dark:border-zinc-700"
                          aria-label="Marquee Height"
                        />
                      </>
                    )}
                  </div>
                )}
                {activeTool === 'object-select' && (
                  <button
                    type="button"
                    onClick={() => setObjectFinderEnabled(!objectFinderEnabled)}
                    className={`px-2 py-0.5 rounded text-[10px] font-medium whitespace-nowrap ${
                      objectFinderEnabled
                        ? 'bg-[#1473e6] text-white font-semibold'
                        : 'bg-zinc-200/80 dark:bg-[#323237] text-zinc-500'
                    }`}
                  >
                    Object Finder
                  </button>
                )}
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

            {activeTool === 'frame' && (
              <div className="flex items-center gap-1.5">
                <span className="text-[11px] text-zinc-500 whitespace-nowrap">Frame Shape</span>
                {(['rectangle', 'circle'] as const).map((fk) => (
                  <button
                    key={fk}
                    type="button"
                    onClick={() => setShapeKindChoice(fk)}
                    className={`px-2 py-0.5 rounded text-[11px] capitalize ${
                      shapeKindChoice === fk
                        ? 'bg-[#1473e6] text-white font-semibold'
                        : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100'
                    }`}
                  >
                    {fk === 'circle' ? 'Ellipse' : 'Rectangle'}
                  </button>
                ))}
                <span className="text-[10px] text-zinc-500 hidden lg:inline">
                  Click canvas to place an image mask frame
                </span>
              </div>
            )}

            {activeTool === 'artboard' && (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => addArtboard(`Artboard ${(activeDoc?.artboards?.length ?? 1) + 1}`, 1, 1)}
                  className="px-2 py-0.5 rounded bg-[#1473e6] hover:bg-[#1a7ef5] text-white text-[11px] font-semibold whitespace-nowrap"
                >
                  + New Artboard
                </button>
                <span className="text-[11px] text-zinc-500 font-mono-nums">
                  {activeDoc?.artboards?.length ?? 1} active
                </span>
              </div>
            )}

            {activeTool === 'shape' && (
              <div className="flex items-center gap-1.5">
                {(['rounded', 'rectangle', 'circle', 'triangle', 'polygon', 'badge', 'line'] as const).map((kind) => (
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
                {shapeKindChoice === 'polygon' && (
                  <label className="flex items-center gap-1 text-[10px] text-zinc-500 font-mono-nums">
                    Sides
                    <input
                      type="number"
                      min={3}
                      max={24}
                      value={polygonSides}
                      onChange={(e) => setPolygonSides(Math.max(3, Math.min(24, Number(e.target.value) || 5)))}
                      aria-label="Polygon Sides"
                      className="w-10 px-1 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 border border-zinc-300 dark:border-zinc-700 text-zinc-900 dark:text-zinc-100"
                    />
                  </label>
                )}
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
                <select
                  aria-label="Move Auto-Select Target"
                  value={moveTargetKind}
                  onChange={(e) => setMoveTargetKind(e.target.value as 'layer' | 'group')}
                  className="px-1.5 py-0.5 rounded text-[10px] bg-zinc-100 dark:bg-zinc-800 border border-zinc-300 dark:border-zinc-700"
                >
                  <option value="layer">Layer</option>
                  <option value="group">Group</option>
                </select>
                <button
                  type="button"
                  onClick={() => setFreeTransformActive(!freeTransformActive)}
                  className={`px-2 py-0.5 rounded text-[11px] font-medium whitespace-nowrap ${
                    freeTransformActive
                      ? 'bg-[#1473e6] text-white font-semibold'
                      : 'bg-zinc-200/80 dark:bg-[#323237] hover:bg-zinc-300 dark:hover:bg-[#3d3d44] text-zinc-700 dark:text-zinc-200'
                  }`}
                >
                  Show Transform Controls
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
                <select
                  aria-label="Sample Size"
                  value={eyedropperSampleSize}
                  onChange={(e) => setEyedropperSampleSize(e.target.value as EyedropperSampleSize)}
                  className="px-1.5 py-0.5 rounded text-[10px] font-mono-nums bg-zinc-100 dark:bg-zinc-800 border border-zinc-300 dark:border-zinc-700"
                >
                  <option value="point">Point Sample</option>
                  <option value="3x3">3×3 Average</option>
                  <option value="5x5">5×5 Average</option>
                  <option value="11x11">11×11 Average</option>
                  <option value="31x31">31×31 Average</option>
                  <option value="51x51">51×51 Average</option>
                  <option value="101x101">101×101 Average</option>
                </select>
                {activeTool === 'eyedropper' ? (
                  <>
                    <button
                      type="button"
                      onClick={() => setShowSampleRing(!showSampleRing)}
                      className={`px-1.5 py-0.5 rounded text-[10px] font-medium whitespace-nowrap ${
                        showSampleRing
                          ? 'bg-[#1473e6] text-white'
                          : 'bg-zinc-200/80 dark:bg-[#323237] text-zinc-500'
                      }`}
                    >
                      Ring
                    </button>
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
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setRightPanelCollapsed(false);
                        setRightPanelTab('info');
                      }}
                      className="px-2 py-0.5 rounded bg-[#1473e6] hover:bg-[#1a7ef5] text-white text-[11px] whitespace-nowrap"
                    >
                      Open Info
                    </button>
                    <button
                      type="button"
                      onClick={() => window.dispatchEvent(new CustomEvent('photomaster-clear-samplers'))}
                      className="px-2 py-0.5 rounded bg-zinc-200/80 dark:bg-[#323237] hover:bg-rose-500 hover:text-white text-[11px] whitespace-nowrap"
                    >
                      Clear Samplers
                    </button>
                  </>
                )}
              </div>
            )}

            {activeTool === 'ruler' && (
              <div className="flex items-center gap-2">
                {rulerReadout && activeDoc ? (
                  <div className="flex items-center gap-2 px-2 py-0.5 rounded bg-zinc-200/70 dark:bg-[#2a2a2e] text-[10px] font-mono-nums text-zinc-700 dark:text-zinc-200 whitespace-nowrap">
                    <span>
                      <strong className="text-amber-400">L1:</strong>{' '}
                      {formatRulerCoord(rulerReadout.distance, activeDoc.displayUnit ?? 'px', activeDoc.dpi ?? 300)}
                    </span>
                    <span>
                      <strong className="text-zinc-400">W:</strong>{' '}
                      {formatRulerCoord(rulerReadout.dx, activeDoc.displayUnit ?? 'px', activeDoc.dpi ?? 300)}
                    </span>
                    <span>
                      <strong className="text-zinc-400">H:</strong>{' '}
                      {formatRulerCoord(rulerReadout.dy, activeDoc.displayUnit ?? 'px', activeDoc.dpi ?? 300)}
                    </span>
                    <span>
                      <strong className="text-zinc-400">∠:</strong> {rulerReadout.angle.toFixed(1)}°
                    </span>
                  </div>
                ) : (
                  <span className="text-[11px] text-zinc-500 whitespace-nowrap hidden md:inline">
                    Drag to measure (Shift = 45°)
                  </span>
                )}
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
                      onClick={() => {
                        setRightPanelCollapsed(false);
                        setRightPanelTab('notes');
                      }}
                      className="px-2 py-0.5 rounded bg-[#1473e6] hover:bg-[#1a7ef5] text-white text-[11px] whitespace-nowrap"
                    >
                      Notes Panel
                    </button>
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
                    {selectedLayer?.type === 'shape' && (
                      <button
                        type="button"
                        onClick={() => convertShapeToEditableVertices(selectedLayer.id)}
                        className="px-2 py-0.5 rounded bg-amber-500 hover:bg-amber-400 text-zinc-950 text-[11px] font-semibold whitespace-nowrap"
                      >
                        Edit Shape Vertices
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
              <label className="block space-y-1">
                <div className="flex justify-between text-[11px] text-zinc-500">
                  <span>Scatter Jitter</span>
                  <span className="font-mono-nums">{brushScatter}%</span>
                </div>
                <input
                  aria-label="Brush Scatter Jitter"
                  type="range"
                  min={0}
                  max={100}
                  value={brushScatter}
                  onChange={(e) => setBrushScatter(Number(e.target.value))}
                  className="w-full studio-slider"
                />
              </label>
              <label className="block space-y-1">
                <div className="flex justify-between text-[11px] text-zinc-500">
                  <span>Size Jitter</span>
                  <span className="font-mono-nums">{brushSizeJitter}%</span>
                </div>
                <input
                  aria-label="Brush Size Jitter"
                  type="range"
                  min={0}
                  max={100}
                  value={brushSizeJitter}
                  onChange={(e) => setBrushSizeJitter(Number(e.target.value))}
                  className="w-full studio-slider"
                />
              </label>
              <label className="block space-y-1">
                <div className="flex justify-between text-[11px] text-zinc-500">
                  <span>Hue Jitter</span>
                  <span className="font-mono-nums">{brushHueJitter}%</span>
                </div>
                <input
                  aria-label="Brush Hue Jitter"
                  type="range"
                  min={0}
                  max={100}
                  value={brushHueJitter}
                  onChange={(e) => setBrushHueJitter(Number(e.target.value))}
                  className="w-full studio-slider"
                />
              </label>
              <label className="flex items-center justify-between text-[11px] text-zinc-500 pt-1 border-t border-zinc-200 dark:border-zinc-700">
                <span>Angle Follows Stroke</span>
                <input
                  type="checkbox"
                  checked={brushAngleFollowStroke}
                  onChange={(e) => setBrushAngleFollowStroke(e.target.checked)}
                  className="accent-sky-500"
                />
              </label>
              <label className="flex items-center justify-between text-[11px] text-zinc-500">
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

        {/* Undo/Redo, Import, Save & Export */}
        <div className="flex items-center gap-1 shrink-0 relative">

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
            title="Import Image or Project (Ctrl+O)"
            className="px-2 py-1 rounded-xs bg-white dark:bg-[#323237] hover:bg-zinc-200 dark:hover:bg-[#3d3d44] border border-zinc-300 dark:border-[#424249] text-[11px] font-medium flex items-center gap-1 whitespace-nowrap"
          >
            <FolderOpen className="w-3 h-3" /> Import
          </button>

          <button
            onClick={saveCurrentProject}
            title="Save Project Locally (Ctrl+S)"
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
            title="Export Image or Document (Ctrl+E)"
            className="px-2.5 py-1 rounded-xs bg-[#1473e6] hover:bg-[#0d66d0] text-white text-[11px] font-semibold flex items-center gap-1 whitespace-nowrap transition-colors"
          >
            <Download className="w-3 h-3" /> Export
          </button>
        </div>
      </div>
      );
      })()}

      {/* 3. MAIN WORKSPACE AREA: UI1 (No File Opened / Home) OR UI2 (Editor Workspace) */}
      {!activeDoc || showHomeScreen ? (
        <HomeScreen onOpenFileDialog={() => openUniversalOpenDialog('document')} />
      ) : (
      <div
        ref={workspaceContainerRef}
        className="flex-1 flex min-h-0 overflow-hidden relative"
      >
        {screenMode === 'fullscreen' && (
          <button
            type="button"
            onClick={() => setScreenMode('standard')}
            className="absolute top-3 right-3 z-50 px-3 py-1 rounded-sm bg-zinc-900/90 text-white border border-zinc-700 text-xs shadow-xl hover:bg-sky-500"
          >
            Exit Full Screen (Shift+S)
          </button>
        )}

        {/* INDEPENDENT DOCKABLE TOOLBARS (Tools, Quick Actions, Colors & Mode) — LEFT RAIL */}
        {screenMode !== 'fullscreen' && (() => {
          const renderToolbarById = (id: ToolbarId, placement: 'left' | 'right' | 'floating') => {
            const cfg: ToolbarConfig = toolbars[id];
            if (!cfg.visible) return null;
            const metrics = getToolbarIconMetrics(cfg.iconSize);
            const isHoriz = cfg.orientation === 'horizontal';
            const isRight = placement === 'right';
            const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
            const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
            const floatStyle: React.CSSProperties | undefined =
              placement === 'floating'
                ? {
                    left: `${Math.max(4, Math.min(cfg.floatingX, Math.max(4, vw - 72)))}px`,
                    top: `${Math.max(36, Math.min(cfg.floatingY, Math.max(36, vh - 160)))}px`,
                  }
                : undefined;

            const surfaceClass =
              placement === 'floating'
                ? 'ps-panel-tabbar fixed z-[45] rounded-md border border-[var(--ps-panel-border-strong)] shadow-2xl select-none w-fit max-w-[90vw] max-h-[calc(100vh-190px)] overflow-y-auto'
                : `ps-panel-tabbar shrink-0 relative z-30 select-none ${
                    isRight ? 'border-l' : 'border-r'
                  } border-[var(--ps-panel-border)]`;

            if (id === 'tools') {
              const railW = twoColumnToolbar ? metrics.railWidth2Col : metrics.railWidth1Col;
              return (
                <aside
                  key="tools"
                  aria-label="Docked Tools Bar"
                  data-toolbar-id="tools"
                  data-dock={cfg.dock}
                  data-orientation={cfg.orientation}
                  data-locked={String(cfg.locked)}
                  data-icon-size={cfg.iconSize}
                  onClick={(e) => e.stopPropagation()}
                  style={{
                    ...floatStyle,
                    ...(!isHoriz ? { width: `${railW}px` } : {}),
                  }}
                  className={`${surfaceClass} ${
                    isHoriz
                      ? 'flex flex-row items-center max-w-[90vw] p-0.5 gap-0.5 overflow-x-auto'
                      : placement === 'floating'
                        ? 'flex flex-col items-center pb-1 max-h-[calc(100vh-190px)] overflow-y-auto'
                        : 'flex flex-col items-center pb-1 min-h-0 flex-1 overflow-hidden w-full border-r-0 border-l-0'
                  } transition-[width] duration-150`}
                >
                  <ToolbarHandle
                    config={cfg}
                    onUpdate={updateToolbarConfig}
                    onReset={resetToolbar}
                    onOpenManager={() => setToolbarManagerOpen(true)}
                    onDragDockPreview={setToolbarDropZone}
                    extraControls={
                      <button
                        type="button"
                        onClick={() => setTwoColumnToolbar(!twoColumnToolbar)}
                        title={twoColumnToolbar ? 'Switch to 1-Column Toolbar' : 'Switch to 2-Column Toolbar'}
                        className="text-[var(--ps-panel-muted)] hover:text-white p-0.5 rounded-xs"
                      >
                        <ChevronsLeftRight className="w-3 h-3" />
                      </button>
                    }
                  />

                  <div
                    className={
                      isHoriz
                        ? 'flex flex-row items-center gap-[2px] overflow-x-auto px-0.5'
                        : `flex-1 overflow-y-auto overflow-x-visible w-full px-1 ${
                            twoColumnToolbar
                              ? 'grid grid-cols-2 auto-rows-min gap-[2px] place-items-center'
                              : 'flex flex-col items-center gap-[1px]'
                          }`
                    }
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
                          <div className={`relative flex items-center justify-center ${isHoriz ? 'shrink-0' : 'w-full'}`}>
                            <button
                              type="button"
                              onMouseEnter={(e) => {
                                if (toolHoverTimerRef.current) window.clearTimeout(toolHoverTimerRef.current);
                                const rect = e.currentTarget.getBoundingClientRect();
                                const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
                                const top = Math.max(48, Math.min(rect.top - 12, vh - 190));
                                toolHoverTimerRef.current = window.setTimeout(() => {
                                  if (!openFlyout) {
                                    setHoveredToolCard({ item: displayItem, top, hasSubtools });
                                  }
                                }, 360);
                              }}
                              onMouseLeave={() => {
                                if (toolHoverTimerRef.current) window.clearTimeout(toolHoverTimerRef.current);
                                if (toolHoldTimerRef.current) window.clearTimeout(toolHoldTimerRef.current);
                                setHoveredToolCard(null);
                              }}
                              onPointerDown={(e) => {
                                if (!hasSubtools || e.button !== 0) return;
                                toolHoldOpenedRef.current = false;
                                const btnEl = e.currentTarget;
                                if (toolHoldTimerRef.current) window.clearTimeout(toolHoldTimerRef.current);
                                toolHoldTimerRef.current = window.setTimeout(() => {
                                  toolHoldOpenedRef.current = true;
                                  setHoveredToolCard(null);
                                  openFlyoutForButton(group.groupId, btnEl);
                                }, 280);
                              }}
                              onPointerUp={() => {
                                if (toolHoldTimerRef.current) window.clearTimeout(toolHoldTimerRef.current);
                              }}
                              onClick={(e) => {
                                setHoveredToolCard(null);
                                if (toolHoldOpenedRef.current) {
                                  toolHoldOpenedRef.current = false;
                                  return;
                                }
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
                                  setHoveredToolCard(null);
                                  openFlyoutForButton(group.groupId, e.currentTarget);
                                }
                              }}
                              title={`${displayItem.label} (${displayItem.shortcut})${hasSubtools ? ' · Click again or right-click for sub-tools' : ''}`}
                              className={`relative ${
                                twoColumnToolbar ? metrics.toolBtn2ColClass : metrics.toolBtnClass
                              } rounded-xs flex items-center justify-center transition-colors shrink-0 border ${
                                isGroupActive
                                  ? 'bg-zinc-200 dark:bg-[#141416] border-[#1473e6] text-sky-600 dark:text-sky-400 shadow-inner'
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
                                  isRight
                                    ? 'right-[52px] mr-1'
                                    : placement === 'floating'
                                      ? 'left-[calc(50%-112px)]'
                                      : twoColumnToolbar
                                        ? 'left-[74px] ml-1'
                                        : 'left-[44px] ml-1'
                                } w-56 rounded-sm bg-white dark:bg-[#232326] border border-zinc-200 dark:border-[#3d3d43] shadow-2xl py-1 z-50`}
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
                          {!twoColumnToolbar && !isHoriz && group.dividerAfter && (
                            <div className="w-6 my-0.5 border-t border-zinc-200 dark:border-[#36363c]" />
                          )}
                          {isHoriz && group.dividerAfter && (
                            <div className="h-5 mx-0.5 border-l border-zinc-200 dark:border-[#36363c] shrink-0" />
                          )}
                        </React.Fragment>
                      );
                    })}
                  </div>

                  {/* Photoshop CC Rich Hover Tool Tip Card */}
                  {hoveredToolCard && !openFlyout && (
                    <div
                      onMouseEnter={() => {
                        if (toolHoverTimerRef.current) window.clearTimeout(toolHoverTimerRef.current);
                      }}
                      onMouseLeave={() => setHoveredToolCard(null)}
                      style={{ top: `${hoveredToolCard.top}px` }}
                      className={`fixed ${
                        isRight ? 'right-[56px]' : twoColumnToolbar ? 'left-[78px]' : 'left-[48px]'
                      } w-56 rounded-md bg-white dark:bg-[#232326] border border-zinc-300 dark:border-[#3d3d43] shadow-2xl overflow-hidden z-[95]`}
                    >
                      <div className="h-16 bg-zinc-100 dark:bg-[#1a1a1d] border-b border-zinc-200 dark:border-[#323237] flex items-center justify-center">
                        <div className="w-11 h-11 rounded-md bg-white dark:bg-[#2c2c31] border border-zinc-200 dark:border-[#404047] flex items-center justify-center text-[#1473e6] scale-125">
                          {hoveredToolCard.item.icon}
                        </div>
                      </div>
                      <div className="p-2.5 space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                            {hoveredToolCard.item.label}
                          </span>
                          <span className="text-[10px] font-mono-nums text-zinc-500 dark:text-zinc-400 shrink-0">
                            {hoveredToolCard.item.shortcut}
                          </span>
                        </div>
                        <p className="text-[10px] text-zinc-600 dark:text-zinc-400 leading-relaxed">
                          {TOOL_RICH_DESCRIPTIONS[hoveredToolCard.item.id] ??
                            'Select to apply this tool directly on the active canvas.'}
                        </p>
                        <div className="flex items-center justify-between pt-1">
                          {hoveredToolCard.hasSubtools ? (
                            <span className="text-[9px] text-zinc-400">Hold or right-click for more</span>
                          ) : (
                            <span />
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setHoveredToolCard(null);
                              setGuidedTourOpen(true);
                            }}
                            className="text-[10px] font-semibold text-[#1473e6] hover:underline"
                          >
                            Learn more
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                </aside>
              );
            }

            if (id === 'quick-actions') {
              return (
                <aside
                  key="quick-actions"
                  aria-label="Quick Actions Bar"
                  data-toolbar-id="quick-actions"
                  data-dock={cfg.dock}
                  data-orientation={cfg.orientation}
                  data-locked={String(cfg.locked)}
                  data-icon-size={cfg.iconSize}
                  onClick={(e) => e.stopPropagation()}
                  style={floatStyle}
                  className={`${surfaceClass} ${
                    isHoriz
                      ? 'flex flex-row items-center gap-0.5 p-0.5'
                      : placement === 'floating'
                        ? 'flex flex-col items-center gap-0.5 pb-1 w-fit'
                        : 'flex flex-col items-center gap-0.5 pb-1 border-t border-[var(--ps-panel-border)] w-full border-r-0 border-l-0 shrink-0'
                  }`}
                >
                  <ToolbarHandle
                    config={cfg}
                    onUpdate={updateToolbarConfig}
                    onReset={resetToolbar}
                    onOpenManager={() => setToolbarManagerOpen(true)}
                    onDragDockPreview={setToolbarDropZone}
                    compact
                  />
                  <div
                    className={
                      isHoriz
                        ? 'flex flex-row items-center gap-0.5 px-0.5'
                        : twoColumnToolbar && placement !== 'floating'
                          ? 'grid grid-cols-2 gap-0.5 place-items-center px-0.5'
                          : 'flex flex-col items-center gap-0.5 px-0.5'
                    }
                  >
                    <button
                      type="button"
                      onClick={() => runAutoEnhance('balanced')}
                      disabled={!activeDoc}
                      title="Auto-Enhance (A)"
                      aria-label="Quick Auto-Enhance"
                      className={`${metrics.actionBtnClass} rounded-xs flex items-center justify-center text-amber-500 hover:bg-zinc-200/80 dark:hover:bg-[#34343a] disabled:opacity-35`}
                    >
                      <Sparkles className={metrics.smallIconClass} />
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
                      className={`${metrics.actionBtnClass} rounded-xs flex items-center justify-center text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200/80 dark:hover:bg-[#34343a] disabled:opacity-35`}
                    >
                      <RotateCw className={metrics.smallIconClass} />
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
                      className={`${metrics.actionBtnClass} rounded-xs flex items-center justify-center text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200/80 dark:hover:bg-[#34343a] disabled:opacity-35`}
                    >
                      <FlipHorizontal className={metrics.smallIconClass} />
                    </button>
                    <button
                      type="button"
                      onClick={() => performBackgroundRemoval()}
                      disabled={!activeDoc || isProcessingAi}
                      title="Remove Background / Subject Cutout"
                      aria-label="Quick Remove Background"
                      className={`${metrics.actionBtnClass} rounded-xs flex items-center justify-center text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200/80 dark:hover:bg-[#34343a] disabled:opacity-35`}
                    >
                      <Scissors className={metrics.smallIconClass} />
                    </button>
                    <button
                      type="button"
                      onClick={() => copySelectionToLayer()}
                      disabled={!activeDoc}
                      title="Copy Selection / Visible to New Layer (Ctrl+J)"
                      aria-label="Quick Copy to Layer"
                      className={`${metrics.actionBtnClass} rounded-xs flex items-center justify-center text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200/80 dark:hover:bg-[#34343a] disabled:opacity-35`}
                    >
                      <Layers className={metrics.smallIconClass} />
                    </button>
                    <button
                      type="button"
                      onClick={() => setLiquifyModalOpen(true)}
                      disabled={!activeDoc}
                      title="Open Liquify Warp Studio (Ctrl+Shift+X)"
                      aria-label="Quick Liquify Studio"
                      className={`${metrics.actionBtnClass} rounded-xs flex items-center justify-center text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200/80 dark:hover:bg-[#34343a] disabled:opacity-35`}
                    >
                      <Waves className={metrics.smallIconClass} />
                    </button>
                  </div>
                </aside>
              );
            }

            if (id === 'colors-mode') {
              return (
                <aside
                  key="colors-mode"
                  aria-label="Colors & Mode Bar"
                  data-toolbar-id="colors-mode"
                  data-dock={cfg.dock}
                  data-orientation={cfg.orientation}
                  data-locked={String(cfg.locked)}
                  data-icon-size={cfg.iconSize}
                  onClick={(e) => e.stopPropagation()}
                  style={floatStyle}
                  className={`${surfaceClass} ${
                    isHoriz
                      ? 'flex flex-row items-center gap-1.5 p-0.5 pr-1.5'
                      : placement === 'floating'
                        ? 'flex flex-col items-center gap-1 pb-1.5 w-fit'
                        : 'flex flex-col items-center gap-1 pb-1.5 border-t border-[var(--ps-panel-border)] w-full border-r-0 border-l-0 shrink-0'
                  }`}
                >
                  <ToolbarHandle
                    config={cfg}
                    onUpdate={updateToolbarConfig}
                    onReset={resetToolbar}
                    onOpenManager={() => setToolbarManagerOpen(true)}
                    onDragDockPreview={setToolbarDropZone}
                    compact
                  />
                  <div className={`flex ${isHoriz ? 'flex-row items-center gap-1.5' : 'flex-col items-center gap-1'} px-0.5`}>
                    <div className={`relative ${metrics.swatchOuter} shrink-0`}>
                      <input
                        type="color"
                        value={backgroundColor}
                        onChange={(e) => setBackgroundColor(e.target.value)}
                        title="Background Color"
                        className={`absolute bottom-0 right-0 ${metrics.swatchSquare} rounded-xs border border-zinc-400 dark:border-zinc-500 cursor-pointer p-0`}
                        style={{ backgroundColor }}
                      />
                      <input
                        type="color"
                        value={brushColor}
                        onChange={(e) => setBrushColor(e.target.value)}
                        title="Foreground Color"
                        className={`absolute top-0 left-0 ${metrics.swatchSquare} rounded-xs border border-white dark:border-zinc-900 shadow cursor-pointer p-0 z-10`}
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
              );
            }

            if (id === 'modify') {
              const tr = { ...DEFAULT_TRANSFORM, ...(activeDoc?.transform ?? {}) };
              const modItems: Array<{ label: string; icon: React.ReactNode; onClick: () => void; active?: boolean }> = [
                { label: 'Move (V)', icon: <MousePointer2 />, onClick: () => setActiveTool('move'), active: activeTool === 'move' },
                { label: 'Rotate +90° (Shift+R)', icon: <RotateCw />, onClick: () => updateTransform({ rotation90: ((tr.rotation90 + 90) % 360) as 0 | 90 | 180 | 270 }, 'Rotate +90°') },
                { label: 'Rotate -90° (Shift+L)', icon: <RotateCcw />, onClick: () => updateTransform({ rotation90: ((tr.rotation90 + 270) % 360) as 0 | 90 | 180 | 270 }, 'Rotate -90°') },
                { label: 'Scale / Free Transform (Ctrl+T)', icon: <Maximize2 />, onClick: () => setFreeTransformActive(!freeTransformActive), active: freeTransformActive },
                { label: 'Resize Image', icon: <LayoutGrid />, onClick: () => setImageSizeModalOpen(true) },
                { label: 'Perspective', icon: <Crop />, onClick: () => setActiveTool('perspective-crop'), active: activeTool === 'perspective-crop' },
                { label: 'Skew / Distort / Warp', icon: <Sliders />, onClick: () => setMeshWarpModalOpen(true) },
                { label: 'Align Left', icon: <AlignLeft />, onClick: () => alignSelectedLayers('left') },
                { label: 'Align Center', icon: <AlignCenter />, onClick: () => alignSelectedLayers('center-h') },
                { label: 'Align Right', icon: <AlignRight />, onClick: () => alignSelectedLayers('right') },
                { label: 'Distribute H', icon: <ArrowLeftRight />, onClick: () => alignSelectedLayers('dist-h') },
                { label: 'Group Layers', icon: <FolderPlus />, onClick: () => groupSelectedLayer() },
                { label: 'Ungroup', icon: <Ungroup />, onClick: () => showToast('Select a group folder in Layers to ungroup') },
                { label: 'Duplicate Layer', icon: <Copy />, onClick: () => selectedLayer && duplicateLayer(selectedLayer.id) },
                { label: 'Flip Horizontal', icon: <FlipHorizontal />, onClick: () => updateTransform({ flipH: !tr.flipH }, 'Flip Horizontal') },
                { label: 'Flip Vertical', icon: <FlipVertical />, onClick: () => updateTransform({ flipV: !tr.flipV }, 'Flip Vertical') },
              ];
              return (
                <aside
                  key="modify"
                  aria-label="Modify Toolbar"
                  data-toolbar-id="modify"
                  data-dock={cfg.dock}
                  data-orientation={cfg.orientation}
                  data-locked={String(cfg.locked)}
                  data-icon-size={cfg.iconSize}
                  style={floatStyle}
                  className={`${surfaceClass} p-0.5 flex ${
                    isHoriz
                      ? 'flex-row items-center overflow-x-auto max-w-[90vw]'
                      : placement === 'floating'
                        ? 'flex-col items-center overflow-y-auto max-h-[calc(100vh-190px)] w-fit'
                        : 'flex-col items-center overflow-y-auto h-full shrink-0'
                  } gap-0.5`}
                >
                  <ToolbarHandle
                    config={cfg}
                    onUpdate={updateToolbarConfig}
                    onReset={resetToolbar}
                    onOpenManager={() => setToolbarManagerOpen(true)}
                    onDragDockPreview={setToolbarDropZone}
                    compact
                  />
                  <div className={isHoriz ? 'flex flex-row items-center gap-0.5' : 'flex flex-col items-center gap-0.5'}>
                    {modItems.map((it) => (
                      <button
                        key={it.label}
                        type="button"
                        onClick={it.onClick}
                        title={it.label}
                        aria-label={`Modify: ${it.label}`}
                        className={`${metrics.toolBtnClass} rounded-xs flex items-center justify-center transition-colors ${
                          it.active
                            ? 'bg-sky-500 text-white'
                            : 'text-[var(--ps-panel-text)] hover:bg-white/10'
                        }`}
                      >
                        <span className={`${metrics.iconClass} flex items-center justify-center [&>svg]:w-full [&>svg]:h-full`}>
                          {it.icon}
                        </span>
                      </button>
                    ))}
                  </div>
                </aside>
              );
            }

            if (id === 'annotation') {
              const annItems: Array<{ label: string; kind: string; icon: React.ReactNode }> = [
                { label: 'Text Annotation', kind: 'text', icon: <Type /> },
                { label: 'Arrow Markup', kind: 'arrow', icon: <ArrowRight /> },
                { label: 'Leader Line', kind: 'leader', icon: <Spline /> },
                { label: 'Rectangle Markup', kind: 'rectangle', icon: <Square /> },
                { label: 'Circle Markup', kind: 'circle', icon: <Circle /> },
                { label: 'Revision Cloud', kind: 'cloud', icon: <Cloud /> },
                { label: 'Callout Note', kind: 'callout', icon: <MessageSquare /> },
                { label: 'Freehand Mark', kind: 'freehand', icon: <Pencil /> },
                { label: 'Highlight Box', kind: 'highlight', icon: <Highlighter /> },
                { label: 'Dimension Line', kind: 'dimension', icon: <Ruler /> },
                { label: 'Measurement', kind: 'measurement', icon: <Compass /> },
                { label: 'Number Marker', kind: 'number', icon: <Hash /> },
                { label: 'Symbol Stamp', kind: 'symbol', icon: <Star /> },
              ];
              return (
                <aside
                  key="annotation"
                  aria-label="Annotation Toolbar"
                  data-toolbar-id="annotation"
                  data-dock={cfg.dock}
                  data-orientation={cfg.orientation}
                  data-locked={String(cfg.locked)}
                  data-icon-size={cfg.iconSize}
                  style={floatStyle}
                  className={`${surfaceClass} p-0.5 flex ${
                    isHoriz
                      ? 'flex-row items-center overflow-x-auto max-w-[90vw]'
                      : placement === 'floating'
                        ? 'flex-col items-center overflow-y-auto max-h-[calc(100vh-190px)] w-fit'
                        : 'flex-col items-center overflow-y-auto h-full shrink-0'
                  } gap-0.5`}
                >
                  <ToolbarHandle
                    config={cfg}
                    onUpdate={updateToolbarConfig}
                    onReset={resetToolbar}
                    onOpenManager={() => setToolbarManagerOpen(true)}
                    onDragDockPreview={setToolbarDropZone}
                    compact
                  />
                  <div className={isHoriz ? 'flex flex-row items-center gap-0.5' : 'flex flex-col items-center gap-0.5'}>
                    {annItems.map((it) => (
                      <button
                        key={it.kind}
                        type="button"
                        onClick={() => {
                          if (it.kind === 'freehand') {
                            setActiveTool('brush');
                            showToast('Freehand markup brush active');
                          } else if (it.kind === 'measurement') {
                            setActiveTool('ruler');
                            showToast('Ruler measurement active');
                          } else {
                            handleAddAnnotation(it.kind);
                          }
                        }}
                        title={`${it.label} (Non-destructive Annotations Layer)`}
                        aria-label={`Annotation: ${it.label}`}
                        className={`${metrics.toolBtnClass} rounded-xs flex items-center justify-center text-[var(--ps-panel-text)] hover:bg-sky-500/20 hover:text-sky-400 transition-colors`}
                      >
                        <span className={`${metrics.iconClass} flex items-center justify-center [&>svg]:w-full [&>svg]:h-full`}>
                          {it.icon}
                        </span>
                      </button>
                    ))}
                  </div>
                </aside>
              );
            }

            return null;
          };

          const leftIds = (['tools', 'modify', 'annotation', 'quick-actions', 'colors-mode'] as ToolbarId[]).filter(
            (id) => toolbars[id].visible && toolbars[id].dock === 'left'
          );
          const rightIds = (['tools', 'modify', 'annotation', 'quick-actions', 'colors-mode'] as ToolbarId[]).filter(
            (id) => toolbars[id].visible && toolbars[id].dock === 'right'
          );
          const floatingIds = (['tools', 'modify', 'annotation', 'quick-actions', 'colors-mode'] as ToolbarId[]).filter(
            (id) => toolbars[id].visible && toolbars[id].dock === 'floating'
          );

          const PRIMARY_RAIL_IDS = new Set<ToolbarId>(['tools', 'quick-actions', 'colors-mode']);
          const renderDockedRailGroup = (ids: ToolbarId[], side: 'left' | 'right') => {
            const primaryIds = ids.filter((id) => PRIMARY_RAIL_IDS.has(id));
            const extraIds = ids.filter((id) => !PRIMARY_RAIL_IDS.has(id));
            const primaryHasHoriz = primaryIds.some((id) => toolbars[id].orientation === 'horizontal');
            const isRightSide = side === 'right';
            return (
              <div
                className={`ps-panel-tabbar flex flex-row items-stretch shrink-0 relative z-30 min-h-0 h-full ${
                  isRightSide ? 'order-last border-l' : 'border-r'
                } border-[var(--ps-panel-border)]`}
              >
                {primaryIds.length > 0 && (
                  <div
                    className={`flex shrink-0 min-h-0 h-full ${
                      primaryHasHoriz
                        ? 'flex-col items-start max-w-[45vw] overflow-x-auto'
                        : 'flex-col items-center overflow-hidden'
                    }`}
                  >
                    {primaryIds.map((id) => renderToolbarById(id, side))}
                  </div>
                )}
                {extraIds.map((id) => renderToolbarById(id, side))}
              </div>
            );
          };

          return (
            <>
              {leftIds.length > 0 && renderDockedRailGroup(leftIds, 'left')}
              {rightIds.length > 0 && renderDockedRailGroup(rightIds, 'right')}
              {floatingIds.map((id) => renderToolbarById(id, 'floating'))}

              {toolbarDropZone && (
                <div
                  aria-hidden="true"
                  className={`fixed z-[115] pointer-events-none rounded-md border-2 border-dashed border-sky-400 bg-sky-500/20 flex items-center justify-center text-xs font-semibold text-sky-200 ${
                    toolbarDropZone === 'left'
                      ? 'left-1 top-10 bottom-9 w-16'
                      : toolbarDropZone === 'right'
                        ? 'right-1 top-10 bottom-9 w-16'
                        : toolbarDropZone === 'top'
                          ? 'left-4 right-4 top-9 h-11'
                          : 'left-4 right-4 bottom-8 h-12'
                  }`}
                >
                  Dock {toolbarDropZone.toUpperCase()}
                </div>
              )}
            </>
          );
        })()}

        {/* LEFT DOCKABLE STUDIO PANELS */}
        {screenMode !== 'fullscreen' && leftDockTabs.length > 0 && leftDockTab && (() => {
          const leftMeta = getPanelMeta(panelMetaMap, leftDockTab);
          const leftAutoHidden = leftMeta.autoHide && hoveredAutoHidePanel !== leftDockTab;
          return (
          <div
            className="flex shrink-0 relative"
            onMouseEnter={() => leftMeta.autoHide && setHoveredAutoHidePanel(leftDockTab)}
            onMouseLeave={() => hoveredAutoHidePanel === leftDockTab && setHoveredAutoHidePanel(null)}
          >
            <aside
              aria-label="Left Studio Dock"
              style={{ width: leftAutoHidden ? '26px' : `${leftDockWidth}px` }}
              onDragOver={(e) => {
                if (leftMeta.locked) return;
                if (e.dataTransfer.types.includes('application/x-pm-panel')) {
                  e.preventDefault();
                  setHoveredDockZone('left-dock');
                }
              }}
              onDragLeave={() => setHoveredDockZone((z) => (z === 'left-dock' ? null : z))}
              onDrop={(e) => {
                if (leftMeta.locked) return;
                const panel = e.dataTransfer.getData('application/x-pm-panel') as RightPanelTab;
                if (panel) {
                  e.preventDefault();
                  dockPanelToZone(panel, 'left-dock');
                }
                setDraggingPanelTab(null);
                setHoveredDockZone(null);
              }}
              className={`ps-panel border-r border-[var(--ps-panel-border)] flex flex-col shrink-0 transition-[width] duration-150 ${
                hoveredDockZone === 'left-dock' ? 'ring-2 ring-inset ring-sky-500' : ''
              }`}
            >
              {leftAutoHidden ? (
                <button
                  type="button"
                  onClick={() => updatePanelMeta(leftDockTab, { autoHide: false, pinned: true })}
                  title={`${getPanelLabel(leftDockTab)} (Auto-Hidden — hover to peek or click to pin)`}
                  className="flex-1 flex items-center justify-center text-[10px] font-semibold tracking-wider text-[var(--ps-panel-muted)] hover:text-white"
                  style={{ writingMode: 'vertical-rl' }}
                >
                  {getPanelLabel(leftDockTab)}
                </button>
              ) : (
                <>
                  <div className="ps-panel-tabbar flex items-center border-b px-1 pt-1 gap-0.5 shrink-0">
                    <div className="flex-1 flex items-center gap-0.5 overflow-x-auto">
                      {leftDockTabs.map((tabId) => (
                        <button
                          key={tabId}
                          type="button"
                          draggable={!getPanelMeta(panelMetaMap, tabId).locked}
                          onDragStart={(e) => {
                            if (getPanelMeta(panelMetaMap, tabId).locked) return;
                            e.dataTransfer.setData('application/x-pm-panel', tabId);
                            e.dataTransfer.effectAllowed = 'move';
                            setDraggingPanelTab(tabId);
                          }}
                          onDragEnd={() => {
                            setDraggingPanelTab(null);
                            setHoveredDockZone(null);
                          }}
                          onDragOver={(e) => e.preventDefault()}
                          onDrop={(e) => {
                            e.stopPropagation();
                            const src = e.dataTransfer.getData('application/x-pm-panel') as RightPanelTab;
                            if (src) {
                              if (leftDockTabs.includes(src)) {
                                reorderDockTabs('left-dock', src, tabId);
                              } else {
                                dockPanelToZone(src, 'left-dock');
                              }
                            }
                            setDraggingPanelTab(null);
                            setHoveredDockZone(null);
                          }}
                          onClick={() => setLeftDockTab(tabId)}
                          className={`px-2 py-1 text-[11px] font-medium rounded-t-xs border-b-2 transition-colors whitespace-nowrap ${
                            leftDockTab === tabId
                              ? 'border-sky-500 text-[var(--ps-panel-text)] bg-[var(--ps-panel-bg)]'
                              : 'border-transparent text-[var(--ps-panel-muted)] hover:text-[var(--ps-panel-text)]'
                          }`}
                        >
                          {getPanelLabel(tabId)}
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      aria-label="Float Left Dock Panel"
                      disabled={leftMeta.locked}
                      onClick={() => leftDockTab && dockPanelToZone(leftDockTab, 'floating')}
                      title="Float Active Left Panel"
                      className="p-0.5 rounded-xs mb-0.5 text-zinc-400 hover:text-sky-500 disabled:opacity-35 shrink-0"
                    >
                      <ExternalLink className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      aria-label="Move Left Panel to Right Dock"
                      disabled={leftMeta.locked}
                      onClick={() => leftDockTab && dockPanelToZone(leftDockTab, 'right-dock')}
                      title="Dock Back to Right Studio"
                      className="p-0.5 rounded-xs mb-0.5 text-zinc-400 hover:text-sky-500 disabled:opacity-35 shrink-0"
                    >
                      <PanelRightOpen className="w-3 h-3" />
                    </button>
                    <div className="mb-0.5">
                      <PanelControls
                        panelId={leftDockTab}
                        zone="left-dock"
                        meta={leftMeta}
                        isSplitActive={Boolean(secondaryRightPanelTab)}
                        onUpdateMeta={updatePanelMeta}
                        onDock={dockPanelToZone}
                        onToggleSplit={handleToggleSplitForPanel}
                        onClose={() => setLeftDockTab(null)}
                        onResetLayout={handleResetDefaultLayout}
                        onResetSize={() => setLeftDockWidth(288)}
                      />
                    </div>
                  </div>
                  <div className="flex-1 min-h-0 overflow-hidden">
                    {renderStudioPanelBody(leftDockTab)}
                  </div>
                </>
              )}
            </aside>
            <div
              role="separator"
              aria-orientation="vertical"
              aria-label="Resize Left Dock"
              onPointerDown={(e) => {
                if (leftMeta.locked) return;
                e.preventDefault();
                setResizingEdge('left-dock');
              }}
              onDoubleClick={() => !leftMeta.locked && setLeftDockWidth(288)}
              title={leftMeta.locked ? 'Left Dock Locked — unlock to resize' : 'Drag to Resize Left Dock (Double-click resets)'}
              className={`w-1 transition-colors shrink-0 z-20 ${
                leftMeta.locked ? 'cursor-not-allowed bg-amber-500/20' : 'cursor-col-resize bg-transparent hover:bg-sky-500/60'
              }`}
            />
          </div>
          );
        })()}

        {/* CENTER DOCUMENT TABS + CANVAS + OPTIONAL TEMPLATE DRAWER */}
        <main
          className="flex-1 flex flex-col min-w-0 min-h-0 relative bg-zinc-200 dark:bg-[#1c1c1e]"
          onMouseMove={(e) => {
            if (!activeDoc) return;
            const rect = e.currentTarget.getBoundingClientRect();
            const relX = Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)));
            const relY = Math.max(0, Math.min(1, (e.clientY - rect.top) / Math.max(1, rect.height)));
            setCursorCoords({
              x: Math.round(relX * activeDoc.width),
              y: Math.round(relY * activeDoc.height),
            });
          }}
        >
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
          {/* Photoshop Document Tab Bar (supports drag-reorder + OS file drop) */}
          <div
            onDragOver={(e) => {
              if (e.dataTransfer.types.includes('Files')) {
                e.preventDefault();
              }
            }}
            onDrop={(e) => {
              if (e.dataTransfer.files?.length) {
                e.preventDefault();
                void importImageFiles(e.dataTransfer.files);
              }
            }}
            className="h-7 px-1.5 flex items-center gap-0.5 border-b border-zinc-300 dark:border-[#35353a] bg-zinc-100 dark:bg-[#1e1e21] overflow-x-auto shrink-0 select-none"
          >
            {documents.map((doc) => {
              const isActive = doc.id === activeDoc?.id;
              return (
                <div
                  key={doc.id}
                  draggable
                  onDragStart={(e) => {
                    e.dataTransfer.setData('application/x-pm-doc', doc.id);
                    e.dataTransfer.effectAllowed = 'move';
                    setDraggingDocId(doc.id);
                  }}
                  onDragEnd={() => setDraggingDocId(null)}
                  onDragOver={(e) => {
                    if (e.dataTransfer.types.includes('application/x-pm-doc') || draggingDocId) {
                      e.preventDefault();
                    }
                  }}
                  onDrop={(e) => {
                    const srcId = e.dataTransfer.getData('application/x-pm-doc') || draggingDocId;
                    if (srcId && srcId !== doc.id) {
                      e.preventDefault();
                      e.stopPropagation();
                      reorderDocuments(srcId, doc.id);
                    }
                    setDraggingDocId(null);
                  }}
                  onClick={() => setActiveDocId(doc.id)}
                  title="Click to focus or drag to reorder document tabs"
                  className={`h-6 px-2.5 rounded-t-xs flex items-center gap-1.5 text-[11px] cursor-pointer shrink-0 border-t border-x transition-opacity ${
                    draggingDocId === doc.id ? 'opacity-50' : ''
                  } ${
                    isActive
                      ? 'bg-zinc-200 dark:bg-[#2a2a2e] text-zinc-900 dark:text-zinc-100 font-medium border-zinc-300 dark:border-[#3c3c42]'
                      : 'border-transparent text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200 hover:bg-zinc-200/50 dark:hover:bg-[#26262a]'
                  }`}
                >
                  <img
                    src={BRAND_EMBLEM_URL}
                    alt=""
                    aria-hidden="true"
                    className="w-3.5 h-3.5 rounded-xs object-cover shrink-0"
                  />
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
                {activeDoc.activeArtboardId && (
                  <button
                    type="button"
                    onClick={() => void exportArtboardPng(activeDoc.activeArtboardId!)}
                    title="Export Selected Artboard as PNG"
                    className="h-5 px-1.5 rounded-xs bg-sky-500/20 hover:bg-sky-500 hover:text-white text-sky-500 text-[10px] font-semibold whitespace-nowrap"
                  >
                    Export Artboard PNG
                  </button>
                )}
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

          <div className="relative flex-1 min-h-0 flex flex-col">
            <CanvasStage />
            {showGrid && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 z-10 opacity-35"
                style={{
                  backgroundImage:
                    'linear-gradient(to right, rgba(56,189,248,0.45) 1px, transparent 1px), linear-gradient(to bottom, rgba(56,189,248,0.45) 1px, transparent 1px)',
                  backgroundSize: '32px 32px',
                }}
              />
            )}
            {(workspaceViewMode === 'layout-01' || workspaceViewMode === 'layout-02') && (
              <div
                aria-label="Print Layout Sheet Preview"
                className="pointer-events-none absolute inset-4 z-10 flex items-center justify-center"
              >
                <div
                  className={`border-2 border-dashed border-sky-400/80 rounded-sm shadow-2xl bg-white/5 flex items-start justify-end p-2 ${
                    workspaceViewMode === 'layout-01' ? 'h-full aspect-[210/297] max-w-full' : 'w-full aspect-[297/210] max-h-full'
                  }`}
                >
                  <span className="px-2 py-0.5 rounded-xs bg-sky-500/90 text-white text-[10px] font-semibold">
                    {workspaceViewMode === 'layout-01' ? 'Layout 01 · A4 Portrait' : 'Layout 02 · A4 Landscape'}
                  </span>
                </div>
              </div>
            )}
          </div>

          {activeDoc && !showHomeScreen && screenMode !== 'fullscreen' && (
            <ModelLayoutTabs
              mode={workspaceViewMode}
              onChangeMode={(m) => {
                setWorkspaceViewMode(m);
                if (m === 'presentation') {
                  setScreenMode('fullscreen');
                }
              }}
              onOpenPrintStudio={() => openPrintModal()}
            />
          )}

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
        {screenMode !== 'fullscreen' && (() => {
          const rightMeta = getPanelMeta(panelMetaMap, rightPanelTab);
          const rightAutoHidden = rightMeta.autoHide && hoveredAutoHidePanel !== rightPanelTab;
          const splitMeta = secondaryRightPanelTab ? getPanelMeta(panelMetaMap, secondaryRightPanelTab) : null;
          const splitAutoHidden = Boolean(
            secondaryRightPanelTab && splitMeta?.autoHide && hoveredAutoHidePanel !== secondaryRightPanelTab
          );
          return (
          <div
            className="flex shrink-0 relative"
            onMouseEnter={() => rightMeta.autoHide && setHoveredAutoHidePanel(rightPanelTab)}
            onMouseLeave={() => {
              if (hoveredAutoHidePanel === rightPanelTab || hoveredAutoHidePanel === secondaryRightPanelTab) {
                setHoveredAutoHidePanel(null);
              }
            }}
          >
            {!rightPanelCollapsed && !rightAutoHidden && (
              <>
                <div
                  role="separator"
                  aria-orientation="vertical"
                  aria-label="Resize Right Dock"
                  onPointerDown={(e) => {
                    if (rightMeta.locked) return;
                    e.preventDefault();
                    setResizingEdge('right-dock');
                  }}
                  onDoubleClick={() => !rightMeta.locked && setRightDockWidth(320)}
                  title={rightMeta.locked ? 'Right Dock Locked — unlock to resize' : 'Drag to Resize Right Studio Dock (Double-click snaps to 320px)'}
                  className={`w-1 transition-colors shrink-0 z-20 ${
                    rightMeta.locked ? 'cursor-not-allowed bg-amber-500/20' : 'cursor-col-resize bg-transparent hover:bg-sky-500/60'
                  }`}
                />
                <aside
                  aria-label="Right Studio Dock"
                  style={{ width: `${rightDockWidth}px` }}
                  onDragOver={(e) => {
                    if (rightMeta.locked) return;
                    if (e.dataTransfer.types.includes('application/x-pm-panel')) {
                      e.preventDefault();
                      setHoveredDockZone('right-dock');
                    }
                  }}
                  onDragLeave={() => setHoveredDockZone((z) => (z === 'right-dock' ? null : z))}
                  onDrop={(e) => {
                    if (rightMeta.locked) return;
                    const panel = e.dataTransfer.getData('application/x-pm-panel') as RightPanelTab;
                    if (panel) {
                      e.preventDefault();
                      dockPanelToZone(panel, 'right-dock');
                    }
                    setDraggingPanelTab(null);
                    setHoveredDockZone(null);
                  }}
                  className={`ps-panel border-l border-[var(--ps-panel-border)] flex flex-col shrink-0 transition-colors ${
                    hoveredDockZone === 'right-dock' ? 'ring-2 ring-inset ring-sky-500' : ''
                  }`}
                >
                  {/* Panel Switch Tabs + Dock Controls */}
                  <div className="ps-panel-tabbar flex items-center border-b px-1 pt-1 gap-0.5 shrink-0">
                    <div className="flex-1 flex items-center gap-0.5 overflow-x-auto">
                      {rightDockTabs.map((tabId) => (
                        <button
                          key={tabId}
                          type="button"
                          draggable={!getPanelMeta(panelMetaMap, tabId).locked}
                          onDragStart={(e) => {
                            if (getPanelMeta(panelMetaMap, tabId).locked) return;
                            e.dataTransfer.setData('application/x-pm-panel', tabId);
                            e.dataTransfer.effectAllowed = 'move';
                            setDraggingPanelTab(tabId);
                          }}
                          onDragEnd={() => {
                            setDraggingPanelTab(null);
                            setHoveredDockZone(null);
                          }}
                          onDragOver={(e) => e.preventDefault()}
                          onDrop={(e) => {
                            e.stopPropagation();
                            const src = e.dataTransfer.getData('application/x-pm-panel') as RightPanelTab;
                            if (src) {
                              if (rightDockTabs.includes(src)) {
                                reorderDockTabs('right-dock', src, tabId);
                              } else {
                                dockPanelToZone(src, 'right-dock');
                              }
                            }
                            setDraggingPanelTab(null);
                            setHoveredDockZone(null);
                          }}
                          onClick={() => setRightPanelTab(tabId)}
                          className={`px-2 py-1 text-[11px] font-medium rounded-t-xs border-b-2 transition-colors whitespace-nowrap ${
                            rightPanelTab === tabId
                              ? 'border-sky-500 text-[var(--ps-panel-text)] bg-[var(--ps-panel-bg)]'
                              : 'border-transparent text-[var(--ps-panel-muted)] hover:text-[var(--ps-panel-text)]'
                          }`}
                        >
                          {getPanelLabel(tabId)}
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      aria-label="Dock Active Panel to Left Dock"
                      disabled={rightMeta.locked}
                      onClick={() => dockPanelToZone(rightPanelTab, 'left-dock')}
                      title="Dock Active Panel to Left Studio"
                      className="p-0.5 rounded-xs mb-0.5 text-zinc-400 hover:text-sky-500 disabled:opacity-35 shrink-0"
                    >
                      <PanelLeftOpen className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      aria-label="Float Active Panel"
                      disabled={rightMeta.locked}
                      onClick={() => dockPanelToZone(rightPanelTab, 'floating')}
                      title="Pop Out Active Panel as Floating Window"
                      className="p-0.5 rounded-xs mb-0.5 text-zinc-400 hover:text-sky-500 disabled:opacity-35 shrink-0"
                    >
                      <ExternalLink className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      disabled={rightMeta.locked}
                      onClick={() => setSecondaryRightPanelTab(secondaryRightPanelTab ? null : 'channels')}
                      title={secondaryRightPanelTab ? 'Close Split Pane' : 'Split Vertical Dock Pane'}
                      className={`p-0.5 rounded-xs mb-0.5 disabled:opacity-35 shrink-0 ${
                        secondaryRightPanelTab
                          ? 'text-sky-500 bg-sky-500/10'
                          : 'text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200'
                      }`}
                    >
                      <Columns2 className="w-3 h-3" />
                    </button>
                    <div className="mb-0.5">
                      <PanelControls
                        panelId={rightPanelTab}
                        zone="right-dock"
                        meta={rightMeta}
                        isSplitActive={Boolean(secondaryRightPanelTab)}
                        onUpdateMeta={updatePanelMeta}
                        onDock={dockPanelToZone}
                        onToggleSplit={handleToggleSplitForPanel}
                        onClose={() => setRightPanelCollapsed(true)}
                        onResetLayout={handleResetDefaultLayout}
                        onResetSize={() => setRightDockWidth(320)}
                      />
                    </div>
                  </div>

                  {/* Real-time RGB Histogram */}
                  <RgbHistogram />

                  <div ref={rightDockBodyRef} className="flex-1 min-h-0 flex flex-col overflow-hidden">
                    <div
                      style={
                        secondaryRightPanelTab
                          ? { height: splitAutoHidden ? 'calc(100% - 30px)' : `${Math.round(rightSplitRatio * 100)}%` }
                          : undefined
                      }
                      className={`${secondaryRightPanelTab ? 'shrink-0' : 'flex-1'} min-h-0 overflow-hidden`}
                    >
                      {renderStudioPanelBody(rightPanelTab)}
                    </div>

                    {secondaryRightPanelTab && splitMeta && (
                      <>
                        <div
                          role="separator"
                          aria-orientation="horizontal"
                          aria-label="Resize Split Dock"
                          onPointerDown={(e) => {
                            if (splitMeta.locked) return;
                            e.preventDefault();
                            setResizingEdge('right-split');
                          }}
                          onDoubleClick={() => !splitMeta.locked && setRightSplitRatio(0.5)}
                          title={splitMeta.locked ? 'Split Panel Locked — unlock to resize' : 'Drag to Adjust Split Ratio (Double-click snaps 50/50)'}
                          className={`h-1 transition-colors shrink-0 ${
                            splitMeta.locked ? 'cursor-not-allowed bg-amber-500/25' : 'cursor-row-resize bg-zinc-200 dark:bg-[#383838] hover:bg-sky-500'
                          }`}
                        />
                        <div
                          onMouseEnter={() => splitMeta.autoHide && setHoveredAutoHidePanel(secondaryRightPanelTab)}
                          onMouseLeave={() => hoveredAutoHidePanel === secondaryRightPanelTab && setHoveredAutoHidePanel(null)}
                          onDragOver={(e) => {
                            if (splitMeta.locked) return;
                            if (e.dataTransfer.types.includes('application/x-pm-panel')) {
                              e.preventDefault();
                              e.stopPropagation();
                              setHoveredDockZone('right-secondary');
                            }
                          }}
                          onDrop={(e) => {
                            if (splitMeta.locked) return;
                            const panel = e.dataTransfer.getData('application/x-pm-panel') as RightPanelTab;
                            if (panel) {
                              e.preventDefault();
                              e.stopPropagation();
                              dockPanelToZone(panel, 'right-secondary');
                            }
                            setDraggingPanelTab(null);
                            setHoveredDockZone(null);
                          }}
                          className={`ps-panel flex-1 min-h-0 flex flex-col overflow-hidden ${
                            hoveredDockZone === 'right-secondary' ? 'ring-2 ring-inset ring-sky-500' : ''
                          }`}
                        >
                          <div className="ps-panel-tabbar px-2 py-1 border-b flex items-center justify-between gap-1 text-[10px] shrink-0">
                            <select
                              aria-label="Split Dock Panel"
                              value={secondaryRightPanelTab}
                              onChange={(e) => setSecondaryRightPanelTab(e.target.value as RightPanelTab)}
                              className="ps-panel-input px-1.5 py-0.5 rounded-xs text-[10px] font-semibold"
                            >
                              {ALL_STUDIO_PANELS.map((p) => (
                                <option key={p.id} value={p.id}>
                                  {p.label}
                                </option>
                              ))}
                            </select>
                            <div className="flex items-center gap-0.5">
                              <button
                                type="button"
                                disabled={splitMeta.locked}
                                onClick={() => dockPanelToZone(secondaryRightPanelTab, 'floating')}
                                title="Float Split Panel"
                                className="p-0.5 text-zinc-400 hover:text-sky-500 disabled:opacity-35"
                              >
                                <ExternalLink className="w-3 h-3" />
                              </button>
                              <PanelControls
                                panelId={secondaryRightPanelTab}
                                zone="right-secondary"
                                meta={splitMeta}
                                isSplitActive
                                onUpdateMeta={updatePanelMeta}
                                onDock={dockPanelToZone}
                                onToggleSplit={() => setSecondaryRightPanelTab(null)}
                                onClose={() => setSecondaryRightPanelTab(null)}
                                onResetLayout={handleResetDefaultLayout}
                                onResetSize={() => setRightSplitRatio(0.5)}
                              />
                            </div>
                          </div>
                          {!splitAutoHidden && (
                            <div className="flex-1 min-h-0 overflow-hidden">
                              {renderStudioPanelBody(secondaryRightPanelTab)}
                            </div>
                          )}
                        </div>
                      </>
                    )}
                  </div>

                  {activeDoc && (
                    <div className="ps-panel-tabbar px-2.5 py-1.5 border-t flex items-center justify-between gap-2 shrink-0">
                      <span className="text-[11px] text-[var(--ps-panel-muted)] truncate">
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
                        className="px-2 py-1 rounded-xs bg-[#3a3a3a] hover:bg-[#1473e6] hover:text-white text-[#ededed] text-[11px] font-semibold flex items-center gap-1 transition-colors disabled:opacity-40 whitespace-nowrap"
                      >
                        <RotateCcw className="w-3 h-3" />
                        Reset All
                      </button>
                    </div>
                  )}
                </aside>
              </>
            )}

            {/* Slim Photoshop Right Vertical Panel Icon Rail */}
            <aside className="ps-panel-tabbar w-9 border-l border-[var(--ps-panel-border)] py-1.5 flex flex-col items-center gap-1 shrink-0 select-none">
              <button
                type="button"
                onClick={() => {
                  if (rightAutoHidden) {
                    updatePanelMeta(rightPanelTab, { autoHide: false, pinned: true });
                    setRightPanelCollapsed(false);
                  } else {
                    setRightPanelCollapsed(!rightPanelCollapsed);
                  }
                }}
                title={
                  rightAutoHidden
                    ? 'Pin & Expand Auto-Hidden Panel'
                    : rightPanelCollapsed
                      ? 'Expand Panels'
                      : 'Collapse Panels'
                }
                className="w-7 h-6 rounded-xs hover:bg-black/10 dark:hover:bg-white/10 text-[var(--ps-panel-muted)] flex items-center justify-center mb-1"
              >
                {rightPanelCollapsed || rightAutoHidden ? (
                  <PanelRightOpen className="w-3.5 h-3.5" />
                ) : (
                  <PanelRightClose className="w-3.5 h-3.5" />
                )}
              </button>
              {(
                [
                  { id: 'layers', label: 'Layers (F7)', icon: <Layers className="w-3.5 h-3.5" /> },
                  { id: 'channels', label: 'Channels', icon: <Columns2 className="w-3.5 h-3.5" /> },
                  { id: 'paths', label: 'Work Paths', icon: <PenTool className="w-3.5 h-3.5" /> },
                  { id: 'history', label: 'History', icon: <HistoryIcon className="w-3.5 h-3.5" /> },
                  { id: 'actions', label: 'Actions', icon: <Sparkles className="w-3.5 h-3.5" /> },
                  { id: 'properties', label: 'Properties', icon: <Contrast className="w-3.5 h-3.5" /> },
                  { id: 'info', label: 'Info', icon: <Crosshair className="w-3.5 h-3.5" /> },
                  { id: 'clone-source', label: 'Clone Source', icon: <Stamp className="w-3.5 h-3.5" /> },
                  { id: 'adjustments', label: 'Adjustments', icon: <Sliders className="w-3.5 h-3.5" /> },
                  { id: 'presets', label: 'Presets Library', icon: <LayoutGrid className="w-3.5 h-3.5" /> },
                  { id: 'color', label: 'Color & Swatches', icon: <Palette className="w-3.5 h-3.5" /> },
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
          );
        })()}

        {/* DOCK DROP TARGET OVERLAYS DURING PANEL DRAG */}
        {(draggingPanelTab || activeFloatingOp?.kind === 'drag') && screenMode !== 'fullscreen' && (
          <>
            {leftDockTabs.length === 0 && (
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setHoveredDockZone('left-dock');
                }}
                onDrop={(e) => {
                  const p = e.dataTransfer.getData('application/x-pm-panel') as RightPanelTab;
                  if (p) {
                    e.preventDefault();
                    dockPanelToZone(p, 'left-dock');
                  }
                  setDraggingPanelTab(null);
                  setHoveredDockZone(null);
                }}
                className={`absolute top-2 bottom-2 left-12 w-24 rounded-md border-2 border-dashed flex items-center justify-center text-[11px] font-semibold z-40 pointer-events-auto transition-colors ${
                  hoveredDockZone === 'left-dock'
                    ? 'border-sky-400 bg-sky-500/20 text-sky-300'
                    : 'border-sky-500/40 bg-sky-500/5 text-sky-400/80'
                }`}
              >
                Dock Left
              </div>
            )}
            <div
              className={`absolute top-2 right-12 w-24 h-20 rounded-md border-2 border-dashed flex items-center justify-center text-[11px] font-semibold z-40 pointer-events-none transition-colors ${
                hoveredDockZone === 'right-dock'
                  ? 'border-sky-400 bg-sky-500/20 text-sky-300'
                  : 'border-sky-500/35 bg-sky-500/5 text-sky-400/75'
              }`}
            >
              Dock Right
            </div>
            <div
              className={`absolute bottom-2 right-12 w-24 h-20 rounded-md border-2 border-dashed flex items-center justify-center text-[11px] font-semibold z-40 pointer-events-none transition-colors ${
                hoveredDockZone === 'right-secondary'
                  ? 'border-sky-400 bg-sky-500/20 text-sky-300'
                  : 'border-sky-500/35 bg-sky-500/5 text-sky-400/75'
              }`}
            >
              Dock Split
            </div>
          </>
        )}

        {/* FLOATING DRAGGABLE & MAGNETICALLY SNAPPING PANEL WINDOWS */}
        {screenMode !== 'fullscreen' &&
          floatingPanels.map((fp) => {
            const fpMeta = getPanelMeta(panelMetaMap, fp.id);
            const fpAutoHidden = fpMeta.autoHide && hoveredAutoHidePanel !== fp.id;
            const fpCollapsed = fp.minimized || fpAutoHidden;
            return (
            <section
              key={fp.id}
              aria-label={`Floating ${getPanelLabel(fp.id)} Panel`}
              onMouseEnter={() => fpMeta.autoHide && setHoveredAutoHidePanel(fp.id)}
              onMouseLeave={() => hoveredAutoHidePanel === fp.id && setHoveredAutoHidePanel(null)}
              style={{
                left: `${fp.x}px`,
                top: `${fp.y}px`,
                width: `${fp.width}px`,
                height: fpCollapsed ? '34px' : `${fp.height}px`,
              }}
              className="ps-panel fixed z-40 rounded-xs border border-[var(--ps-panel-border-strong)] shadow-2xl flex flex-col overflow-hidden"
            >
              <header
                onPointerDown={(e) => {
                  if (fpMeta.locked) return;
                  if ((e.target as HTMLElement).closest('button')) return;
                  e.preventDefault();
                  setActiveFloatingOp({
                    kind: 'drag',
                    panelId: fp.id,
                    offsetX: e.clientX - fp.x,
                    offsetY: e.clientY - fp.y,
                  });
                }}
                className={`ps-panel-tabbar h-8 px-2 border-b flex items-center justify-between gap-1.5 select-none shrink-0 ${
                  fpMeta.locked ? 'cursor-default' : 'cursor-move'
                }`}
              >
                <div className="flex items-center gap-1 min-w-0">
                  <GripVertical className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                  <span className="text-[11px] font-semibold truncate">{getPanelLabel(fp.id)}</span>
                </div>
                <div className="flex items-center gap-0.5 shrink-0">
                  <button
                    type="button"
                    aria-label={`Dock ${getPanelLabel(fp.id)} Left`}
                    disabled={fpMeta.locked}
                    onClick={() => dockPanelToZone(fp.id, 'left-dock')}
                    title="Dock to Left Studio"
                    className="p-0.5 rounded-xs text-zinc-500 hover:text-sky-500 disabled:opacity-35"
                  >
                    <PanelLeftOpen className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    aria-label={`Dock ${getPanelLabel(fp.id)} Right`}
                    disabled={fpMeta.locked}
                    onClick={() => dockPanelToZone(fp.id, 'right-dock')}
                    title="Dock to Right Studio"
                    className="p-0.5 rounded-xs text-zinc-500 hover:text-sky-500 disabled:opacity-35"
                  >
                    <PanelRightOpen className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    aria-label={`Minimize ${getPanelLabel(fp.id)}`}
                    onClick={() => toggleFloatingPanelMinimize(fp.id)}
                    title={fp.minimized ? 'Expand Panel' : 'Minimize Panel'}
                    className="p-0.5 rounded-xs text-zinc-500 hover:text-zinc-200"
                  >
                    <Minus className="w-3 h-3" />
                  </button>
                  <PanelControls
                    panelId={fp.id}
                    zone="floating"
                    meta={fpMeta}
                    isSplitActive={secondaryRightPanelTab === fp.id}
                    onUpdateMeta={updatePanelMeta}
                    onDock={dockPanelToZone}
                    onToggleSplit={handleToggleSplitForPanel}
                    onClose={() => closeFloatingPanel(fp.id)}
                    onResetLayout={handleResetDefaultLayout}
                    onResetSize={() => resizeFloatingPanel(fp.id, 300, 380)}
                  />
                </div>
              </header>
              {!fpCollapsed && (
                <div className="flex-1 min-h-0 overflow-hidden relative">
                  {renderStudioPanelBody(fp.id)}
                  <div
                    role="separator"
                    aria-label={`Resize ${getPanelLabel(fp.id)}`}
                    onPointerDown={(e) => {
                      if (fpMeta.locked) return;
                      e.preventDefault();
                      e.stopPropagation();
                      setActiveFloatingOp({
                        kind: 'resize',
                        panelId: fp.id,
                        startX: e.clientX,
                        startY: e.clientY,
                        startW: fp.width,
                        startH: fp.height,
                      });
                    }}
                    title={fpMeta.locked ? 'Position Locked — unlock to resize' : 'Drag to resize panel'}
                    className={`absolute bottom-0 right-0 w-3.5 h-3.5 flex items-end justify-end p-0.5 ${
                      fpMeta.locked
                        ? 'cursor-not-allowed text-amber-500/50'
                        : 'cursor-nwse-resize text-zinc-400 hover:text-sky-500'
                    }`}
                  >
                    <span className="w-1.5 h-1.5 border-r-2 border-b-2 border-current" />
                  </div>
                </div>
              )}
            </section>
            );
          })}

        {/* MAGNETIC SNAP ALIGNMENT HAIRLINES */}
        {snapGuides.x !== null && (
          <div
            aria-hidden="true"
            style={{ left: `${snapGuides.x}px` }}
            className="fixed top-0 bottom-0 w-px bg-sky-400/90 pointer-events-none z-[110]"
          />
        )}
        {snapGuides.y !== null && (
          <div
            aria-hidden="true"
            style={{ top: `${snapGuides.y}px` }}
            className="fixed left-0 right-0 h-px bg-sky-400/90 pointer-events-none z-[110]"
          />
        )}
      </div>
      )}

      {/* 4. BOTTOM PRESET FILMSTRIP & PHOTOSHOP CANVAS STATUS BAR */}
      <footer className="border-t border-zinc-300 dark:border-[#35353a] bg-zinc-50 dark:bg-[#1e1e21] shrink-0 select-none">
        {toolbars.filmstrip.visible && activeDoc && !showHomeScreen && screenMode !== 'fullscreen' && (() => {
          const fsCfg = toolbars.filmstrip;
          const fsMetrics = getToolbarIconMetrics(fsCfg.iconSize);
          const fsIsVert = fsCfg.orientation === 'vertical';
          const fsClass =
            fsCfg.dock === 'floating'
              ? `ps-panel-tabbar fixed z-[45] rounded-md border border-[var(--ps-panel-border-strong)] shadow-2xl p-1 flex ${
                  fsIsVert ? 'flex-col w-40 max-h-[60vh] overflow-y-auto' : 'flex-row items-center max-w-[88vw] overflow-x-auto'
                } gap-1.5`
              : fsCfg.dock === 'left'
                ? `ps-panel-tabbar fixed left-0 top-8 bottom-7 z-[37] border-r border-[var(--ps-panel-border)] shadow-xl p-1 flex ${
                    fsIsVert ? 'flex-col w-36 overflow-y-auto' : 'flex-row items-center max-w-[45vw] h-12 bottom-auto overflow-x-auto'
                  } gap-1.5`
                : fsCfg.dock === 'right'
                  ? `ps-panel-tabbar fixed right-9 top-8 bottom-7 z-[37] border-l border-[var(--ps-panel-border)] shadow-xl p-1 flex ${
                      fsIsVert ? 'flex-col w-36 overflow-y-auto' : 'flex-row items-center max-w-[45vw] h-12 bottom-auto overflow-x-auto'
                    } gap-1.5`
                  : `px-2 py-1 flex ${
                      fsIsVert ? 'flex-col max-h-40 overflow-y-auto' : 'flex-row items-center overflow-x-auto'
                    } gap-2 border-b border-zinc-200 dark:border-[#35353a]`;
          const fsStyle: React.CSSProperties | undefined =
            fsCfg.dock === 'floating'
              ? { left: `${fsCfg.floatingX}px`, top: `${fsCfg.floatingY}px` }
              : undefined;
          return (
          <div
            data-toolbar-id="filmstrip"
            data-dock={fsCfg.dock}
            data-orientation={fsCfg.orientation}
            data-locked={String(fsCfg.locked)}
            data-icon-size={fsCfg.iconSize}
            aria-label="Preset Filmstrip"
            style={fsStyle}
            className={fsClass}
          >
            <ToolbarHandle
              config={fsCfg}
              onUpdate={updateToolbarConfig}
              onReset={resetToolbar}
              onOpenManager={() => setToolbarManagerOpen(true)}
              onDragDockPreview={setToolbarDropZone}
              compact
            />
            <button
              onClick={() => applyPreset(null, 100)}
              title="Clear Preset Filter (0)"
              className={`px-2.5 py-1 rounded-xs ${fsMetrics.textClass} font-medium shrink-0 border ${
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
                  draggable
                  onDragStart={(e) => {
                    e.dataTransfer.setData('application/x-pm-preset', p.id);
                    e.dataTransfer.setData('text/plain', p.id);
                    e.dataTransfer.effectAllowed = 'copy';
                  }}
                  onClick={() => applyPreset(p.id, 100)}
                  title={`${p.name} · Click or drag onto canvas to apply (F / Shift+F to cycle)`}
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
                      className={`${fsMetrics.thumbClass} rounded-xs object-cover`}
                    />
                  )}
                  <span className={`${fsMetrics.textClass} whitespace-nowrap`}>{p.name}</span>
                </button>
              );
            })}
          </div>
          );
        })()}

        {activeDoc && !showHomeScreen && screenMode !== 'fullscreen' && (
          <CommandBar
            onOpenFilterGallery={() => setFilterGalleryOpen(true)}
            onOpenToolbarManager={() => setToolbarManagerOpen(true)}
            onToggleGrid={() => setShowGrid(!showGrid)}
          />
        )}

        <div className="min-h-7 py-0.5 px-2.5 flex items-center justify-between gap-2 text-[11px] text-zinc-600 dark:text-zinc-400 overflow-x-auto">
          <div className="flex items-center gap-2 min-w-0 shrink-0">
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
            {activeDoc && (
              <>
                <span className="hidden md:inline text-zinc-400">·</span>
                <span className="hidden md:inline font-mono-nums whitespace-nowrap" title="Document Resolution">
                  {activeDoc.dpi ?? 300} DPI
                </span>
                <span className="hidden md:inline text-zinc-400">·</span>
                <span className="hidden md:inline font-mono-nums whitespace-nowrap" title="Color Mode & Bit Depth">
                  RGB/{activeDoc.bitDepth ?? 8}
                </span>
                <span className="hidden lg:inline text-zinc-400">·</span>
                <span className="hidden lg:inline font-mono-nums whitespace-nowrap" title="Estimated Uncompressed Document Size">
                  {(() => {
                    const bytes = activeDoc.width * activeDoc.height * 4 * Math.max(1, activeDoc.layers.length);
                    return bytes >= 1024 * 1024
                      ? `${(bytes / (1024 * 1024)).toFixed(1)} MB`
                      : `${Math.round(bytes / 1024)} KB`;
                  })()}
                </span>
                <span className="hidden xl:inline text-zinc-400">·</span>
                <span className="hidden xl:inline font-mono-nums whitespace-nowrap text-sky-400" title="Selected Tool">
                  {activeTool.replace(/-/g, ' ')}
                </span>
                <span className="hidden lg:inline text-zinc-400">·</span>
                <span className="hidden lg:inline font-mono-nums whitespace-nowrap" title="Cursor Coordinates (X, Y)">
                  X:{cursorCoords.x} Y:{cursorCoords.y}
                </span>
                <span className="hidden 2xl:inline text-zinc-400">·</span>
                <span className="hidden 2xl:inline font-mono-nums whitespace-nowrap" title="GPU Engine & Memory">
                  MEM:{(() => {
                    const totalPx = documents.reduce((s, d) => s + d.width * d.height * 4, 0);
                    return `${Math.max(4, Math.round(totalPx / (1024 * 1024)))}MB`;
                  })()} · GPU:Canvas2D
                </span>
                <span className="hidden 2xl:inline text-zinc-400">·</span>
                <span
                  className={`hidden 2xl:inline whitespace-nowrap ${
                    isProcessingAi ? 'text-amber-400' : 'text-emerald-400'
                  }`}
                  title="Background Processing Status"
                >
                  {isProcessingAi ? aiStatusMessage ?? 'Processing...' : 'Ready'}
                </span>
              </>
            )}
            <span className="text-zinc-400">·</span>
            <span className="font-mono-nums whitespace-nowrap">
              {activeDoc ? `${activeDoc.layers.length} layer${activeDoc.layers.length === 1 ? '' : 's'}` : '0 layers'}
            </span>
          </div>
          <div className="flex items-center gap-1.5 font-mono-nums shrink-0">
            {activeDoc && !showHomeScreen && (
              <>
                <div className="flex items-center">
                  <button
                    type="button"
                    aria-label="Toggle Snap Mode"
                    aria-pressed={snapModes.enabled}
                    onClick={() => setSnapToGuides(!snapModes.enabled)}
                    title="Toggle CAD Precision Snap Mode (Endpoint, Midpoint, Intersection, Perpendicular)"
                    className={`px-1.5 py-0.5 rounded-l-xs text-[10px] font-sans font-medium flex items-center gap-1 border transition-colors whitespace-nowrap ${
                      snapModes.enabled
                        ? 'bg-emerald-500/15 border-emerald-500/60 text-emerald-600 dark:text-emerald-400'
                        : 'bg-white dark:bg-[#2a2a2e] border-zinc-300 dark:border-[#3d3d43] text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100'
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
                    className={`px-1 py-0.5 rounded-r-xs text-[10px] border-y border-r transition-colors ${
                      snapPopoverOpen || snapModes.showReferenceLines
                        ? 'bg-emerald-500/10 border-emerald-500/50 text-emerald-600 dark:text-emerald-300'
                        : 'bg-white dark:bg-[#2a2a2e] border-zinc-300 dark:border-[#3d3d43] text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100'
                    }`}
                  >
                    <Crosshair className="w-3 h-3" />
                  </button>
                </div>

                {snapPopoverOpen && (
                  <div
                    role="dialog"
                    aria-label="Snap Mode & Reference Lines Settings"
                    className="fixed right-24 bottom-9 z-50 w-64 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 shadow-2xl p-3 space-y-2.5 text-xs font-sans"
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
                  className={`px-1.5 py-0.5 rounded-xs text-[10px] font-sans font-medium flex items-center gap-1 border transition-colors whitespace-nowrap ${
                    showRulers
                      ? 'bg-sky-500/15 border-sky-500/60 text-sky-600 dark:text-sky-400'
                      : 'bg-white dark:bg-[#2a2a2e] border-zinc-300 dark:border-[#3d3d43] text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100'
                  }`}
                >
                  <Ruler className="w-3 h-3" />
                  <span>Rulers</span>
                </button>

                <div className="flex items-center p-0.5 rounded-xs bg-zinc-200/80 dark:bg-[#19191b] border border-zinc-300 dark:border-[#3c3c42] text-[10px] font-sans">
                  {([
                    ['none', 'Edited'],
                    ['split', 'Split'],
                    ['side-by-side', 'Side by Side'],
                    ['fullscreen', 'Full'],
                  ] as const).map(([mode, label]) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => setComparisonMode(mode)}
                      className={`px-1.5 py-0.5 rounded-xs transition-colors whitespace-nowrap ${
                        comparisonMode === mode
                          ? 'bg-white dark:bg-[#38383d] text-zinc-900 dark:text-zinc-100 font-medium shadow-2xs'
                          : 'text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                <div className="h-3.5 w-px bg-zinc-300 dark:bg-[#3e3e44] mx-0.5" />
              </>
            )}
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
        accept="image/*,.pmd,.pmaster,.psd,.svg,.dxf,.dng,.cr2,.cr3,.nef,.arw,.raf,.orf,.rw2,.srw,.pef,.pmsync"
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
      <input
        ref={workspaceImportInputRef}
        type="file"
        accept=".pmworkspace,.json"
        onChange={async (e) => {
          const f = e.target.files?.[0];
          if (f) {
            try {
              const text = await f.text();
              const parsed = parseWorkspacePresetPackage(text);
              importWorkspacePresetObject(parsed);
            } catch (err) {
              showToast(err instanceof Error ? err.message : 'Invalid workspace layout file');
            }
          }
          e.target.value = '';
        }}
        className="hidden"
      />
      <input
        ref={pmpackInputRef}
        type="file"
        accept=".pmpack,.json"
        onChange={async (e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (!f) return;
          try {
            const pack = parsePmPackBundle(await f.text());
            showToast(
              `Imported bundle "${pack.name}" (${pack.customPresets.length} presets, ${pack.customBrushes.length} brushes)`
            );
          } catch (err) {
            showToast(err instanceof Error ? err.message : 'Invalid .pmpack bundle');
          }
        }}
        className="hidden"
      />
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
      <ToolbarManagerModal
        open={toolbarManagerOpen}
        onClose={() => setToolbarManagerOpen(false)}
        toolbars={toolbars}
        onUpdate={updateToolbarConfig}
        onToggleAllLock={toggleAllToolbarsLock}
        onResetAll={resetAllToolbars}
      />
    </div>
  );
};
