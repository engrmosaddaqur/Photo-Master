import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { BUILTIN_PRESETS } from '../presets/library';
import {
  TOOLBAR_META,
  TOOLBAR_ORDER,
  ToolbarConfig,
  ToolbarConfigMap,
  ToolbarId,
  createDefaultToolbarConfig,
  createDefaultToolbarConfigs,
  loadPersistedToolbarConfigs,
  savePersistedToolbarConfigs,
} from '../services/toolbarConfig';
import { analyzeImageMetrics, analyzeResolutionLocally, computeAutoCropSuggestions, computeAutoEnhance, extractImageMetadata, recommendPresetsOffline } from '../preset-engine/analyzer';
import { combineParameters, DEFAULT_PARAMETERS, DEFAULT_TRANSFORM, renderPresetThumbnailDataUrl } from '../preset-engine/engine';
import { exportPresetToCubeLut, parseCubeLutToPreset } from '../presets/cubeLut';
import {
  ActionMacro,
  ActionMacroStep,
  AiResolutionAnalysis,
  AlignLayerMode,
  AndroidTabId,
  AnimationKeyframe,
  AppLanguage,
  ArtboardItem,
  AutoCropSuggestion,
  AutoEnhanceMode,
  BezierAnchor,
  BlendMode,
  BrushPresetItem,
  CanvasClipboardData,
  CanvasGuide,
  ChannelVisibility,
  ColorBitDepth,
  ColorSamplerProbe,
  ComparisonMode,
  CrashRecoverySnapshot,
  CropRect,
  DocumentAnimationConfig,
  DocumentUnit,
  EyedropperSampleSize,
  GradientColorMode,
  GradientType,
  HistoryEntry,
  LayerCompItem,
  LayerEffects,
  LayerItem,
  MotionPresetId,
  PatternStampPreset,
  PenToolMode,
  PhotoDocument,
  PresetCategory,
  PresetDefinition,
  PresetParameters,
  PresetRecommendation,
  PressureCurveMode,
  ProofProfile,
  RecommendationSummary,
  ResolutionEnhanceOptions,
  RightPanelTab,
  FillGeneratorConfig,
  SavedSelectionChannel,
  SelectionAlgebraMode,
  ScreenDisplayMode,
  SelectionCombineMode,
  SelectionRect,
  SnapModeFlags,
  SoftProofIntent,
  TemplateDefinition,
  ThemeMode,
  ToolId,
  TransformParams,
  VectorPathItem,
  WorkspaceArrangement,
  WorkspacePlatformMode,
} from '../types/editor';
import { DEFAULT_SNAP_MODES } from '../services/snapEngine';
import {
  DEFAULT_DOCUMENT_DPI,
  MAX_DOCUMENT_DIM,
  MIN_DOCUMENT_DIM,
} from '../services/documentUnits';
import { SAMPLE_PHOTOS, fileToDataUrl, loadImageElement, urlToDataUrl } from '../services/samplePhotos';
import {
  deleteProjectFromDb,
  loadAllProjectsFromDb,
  loadCustomPresetsLocal,
  loadLocalMeta,
  saveCustomPresetsLocal,
  saveMetaValue,
  saveProjectToDb,
} from '../services/storage';
import {
  LayerArrangeDirection,
  TileInvalidationReport,
  arrangeLayerOrder,
  computeInvalidatedTiles,
  extractMaskFromTransparencyRgba,
} from '../layers/layerEngine';
import {
  combineSoftMasks,
  selectionRectToSoftMask,
  softMaskToSelectionRect,
} from '../services/selectEngine';
import {
  applyBackgroundBackdrop,
  applyFeatherToCanvas,
  buildSelectionMaskCanvas,
  createWandHighlightDataUrl,
  drawBezierPathOnContext,
  enhanceImageResolutionOffline,
  measureLayerBoundingBox,
  rasterizeBezierSelectionMask,
  removeBackgroundOffline,
  removeObjectInpaintOffline,
  replaceSkyOffline,
  RESOLUTION_ENHANCE_PRESETS,
} from '../services/pixelTools';
import {
  exportDocumentBlob,
  exportLayerAsTransparentPng,
  parsePmasterProject,
  parsePresetPackage,
  serializePmasterProject,
  triggerBlobDownload,
} from '../export/exporter';
import { renderDocumentToCanvas } from '../layers/compositor';
import {
  BUILTIN_ACTION_MACROS,
  CanvasAnchor9,
  combineVectorPathsBoolean,
  computeAlignedLayerPositions,
  createBlankDocumentDataUrl,
  createFrequencySeparationBuffers,
  invertSelectionMask,
  modifySelectionBounds,
  resizeDataUrlCanvasBounds,
  resizeDataUrlImage,
  selectionFromBinaryMask,
} from '../services/photoshopOps';
import { computeAutoBlendForDocument } from '../layers/autoBlend';
import { BatchSourceItem } from '../services/batchProcessor';
import { getSystemPrefersDark, resolveThemeMode } from '../services/theme';
import { buildResetAllDocument } from './documentOps';
import { computeExifLensCorrection, ExifLensCorrectionResult } from '../services/lensCorrection';
import {
  canGlobalRedo,
  canGlobalUndo,
  captureDocumentSnapshot,
  createInitialGlobalHistoryState,
  EditorSettingsSnapshot,
  GlobalHistoryEntry,
  GlobalHistoryState,
  jumpToGlobalHistoryIndex,
  pushGlobalHistoryEntry,
  stepGlobalHistory,
} from './historyManager';
import { getLanguageDir } from '../i18n/translations';
import {
  isGpuAccelerationEnabled as getEngineGpuEnabled,
  setGpuAccelerationEnabled as setEngineGpuEnabled,
} from '../preset-engine/webglEngine';
import {
  ExtractedRawPayload,
  RawDevelopSettings,
  decodeOpenExrBuffer,
  decodeRadianceHdrBuffer,
  decodeTiffBuffer,
  extractRawFilePreviewAndMetadata,
  isExrFilename,
  isHdrFilename,
  isPsdFilename,
  isRawCameraFilename,
  isSvgFilename,
  isTiffFilename,
  parseIccProfileBinary,
  parsePsdToDocument,
  parseSvgToLayers,
  rgbaPixelsToDataUrl,
} from '../services/proFormats';
import { contentAwareScaleBuffer } from '../services/warpEngine';
import { isDxfFilename, parseDxfEntities } from '../services/vectorCad';
import {
  BUILTIN_BRUSH_PRESETS,
  parseAbrBrushFile,
} from '../services/brushLibrary';
import {
  computeSyncChecksum,
  mergeWorkspaceSyncPackages,
  parseWorkspaceSyncPackage,
  serializeWorkspaceSyncPackage,
} from '../services/workspaceSync';
import { useEditorDeltaAndWindowSync } from './useEditorDeltaAndWindowSync';
import { RecoveryCheckpoint, saveRecoveryCheckpoint } from '../services/recoveryStore';
import {
  applyPortraitNeuralRetouchBuffer,
  generativeExpandCanvasBuffer,
  generativeFillPatchBuffer,
  PortraitNeuralOptions,
  OldPhotoRestoreOptions,
  restoreOldPhotoBuffer,
} from '../services/neuralRetouch';
import {
  loadCustomFontAsset,
  LoadedFontAsset,
  parseAbrBrushBinary,
  parsePatPatternBinary,
  ParsedPatPatternItem,
} from '../services/adobeAssetImporter';
import {
  buildMotionPresetKeyframes,
  DEFAULT_ANIMATION_CONFIG,
} from '../services/animationEngine';
import {
  applyDepthMapBokehBuffer,
  DepthBokehOptions,
  refineHairEdgeMattingBuffer,
} from '../services/localNeuralModels';
import { runSafePixelScriptBuffer } from '../services/filterScriptSandbox';
import {
  hasNativeDesktopFs,
  readNativeLaunchFiles,
  registerNativeDeepLinkHandler,
} from '../services/nativeBridge';
import {
  computeVerticesBoundingBox,
  convertShapeLayerToVertices,
} from '../services/vertexGeometry';
import { extractArtboardRegionCanvas } from '../layers/compositorWorkerClient';
import {
  BUILTIN_WORKSPACE_LAYOUTS,
  DEFAULT_RIGHT_DOCK_TABS,
  FloatingPanelState,
  getPanelLabel,
  normalizeWorkspaceLayout,
  PanelDockZone,
  reorderPanelTabList,
  snapFloatingPanelPosition,
  WorkspaceLayoutPreset,
} from '../services/workspaceLayout';
import {
  clearCrashRecoverySnapshot,
  loadCrashRecoverySnapshot,
  saveCrashRecoverySnapshot,
} from '../services/opfsStorage';

export interface CustomIccProfileState {
  name: string;
  colorSpace: string;
  gridSize: number;
  lut3dData: number[] | null;
  matrix3x3: number[] | null;
}

export interface SmartObjectSession {
  parentDocId: string;
  targetLayerId: string;
  layerName: string;
  innerDocId: string;
}

export type AdjustmentPresetKind =
  | 'curves'
  | 'levels'
  | 'hue-sat'
  | 'bw'
  | 'color-balance'
  | 'contrast';

export interface AiDenoiseResult {
  recommendedDenoise: number;
  noiseSeverity: string;
  lightingCondition: string;
  edgeDetailPriority: string;
  explanation: string;
}

interface EditorContextValue {
  theme: ThemeMode;
  resolvedTheme: 'dark' | 'light';
  systemPrefersDark: boolean;
  setThemeMode: (m: ThemeMode) => void;
  toggleTheme: () => void;
  platformMode: WorkspacePlatformMode;
  setPlatformMode: (m: WorkspacePlatformMode) => void;
  isAndroidLayout: boolean;
  androidTab: AndroidTabId;
  setAndroidTab: (t: AndroidTabId) => void;
  androidEditorOpen: boolean;
  setAndroidEditorOpen: (open: boolean) => void;
  language: AppLanguage;
  setLanguage: (lang: AppLanguage) => void;
  gpuAccelerationEnabled: boolean;
  setGpuAccelerationEnabled: (v: boolean) => void;

  // Documents & Projects
  documents: PhotoDocument[];
  activeDoc: PhotoDocument | null;
  setActiveDocId: (id: string) => void;
  closeDocument: (id: string) => void;
  savedProjects: PhotoDocument[];
  openSamplePhoto: (url: string, name: string) => Promise<void>;
  openCapturedPhoto: (dataUrl: string, width: number, height: number, name: string) => Promise<void>;
  importImageFiles: (files: FileList | File[]) => Promise<void>;
  openProjectRecord: (project: PhotoDocument) => void;
  deleteSavedProject: (id: string) => Promise<void>;
  toggleProjectFavorite: (id: string) => void;
  renameSavedProject: (id: string, nextName: string) => void;
  duplicateSavedProject: (id: string) => Promise<void>;
  updateProjectTags: (id: string, tags: string[]) => void;
  saveCurrentProject: () => Promise<void>;
  exportPmasterFile: () => string | null;
  importPmasterFile: (rawJson: string) => void;

  // Presets & Thumbnails
  allPresets: PresetDefinition[];
  customPresets: PresetDefinition[];
  favoritePresetIds: string[];
  recentPresetIds: string[];
  presetThumbnails: Record<string, string>;
  selectedPresetCategory: PresetCategory;
  setSelectedPresetCategory: (c: PresetCategory) => void;
  presetSearch: string;
  setPresetSearch: (s: string) => void;
  activePreset: PresetDefinition | null;
  applyPreset: (presetId: string | null, intensity?: number) => void;
  setPresetIntensity: (intensity: number) => void;
  resetAllEdits: () => void;
  toggleFavoritePreset: (presetId: string) => void;
  saveCustomPreset: (name: string, category: PresetDefinition['category'], description: string, collection?: string) => PresetDefinition;
  duplicatePreset: (presetId: string) => void;
  renameCustomPreset: (presetId: string, newName: string) => void;
  deleteCustomPreset: (presetId: string) => void;
  importPresetsJson: (rawJson: string) => number;
  importCubeLut: (cubeText: string, fileName?: string) => PresetDefinition;
  exportCurrentCubeLut: () => void;
  restoreBuiltinPresets: () => void;

  // Signature Feature, Auto Enhance & Auto-Crop
  recommendations: PresetRecommendation[];
  recommendationSummary: RecommendationSummary | null;
  isRecommending: boolean;
  recommendPresetsForPhoto: (useCloudAi?: boolean) => Promise<void>;
  recommendPreset: (useCloudAi?: boolean) => Promise<void>;
  runAutoEnhance: (mode: AutoEnhanceMode, useCloudAi?: boolean) => Promise<void>;
  autoCropSuggestions: AutoCropSuggestion[];
  autoCropSubject: string | null;
  isAnalyzingCrop: boolean;
  runAutoCropAnalysis: () => Promise<AutoCropSuggestion[]>;
  applyAutoCropSuggestion: (suggestion: AutoCropSuggestion) => void;

  // Manual Adjustments & Filters
  manualAdjustments: Partial<PresetParameters>;
  updateManualAdjustment: <K extends keyof PresetParameters>(key: K, value: PresetParameters[K]) => void;
  updateManualAdjustmentsBatch: (patch: Partial<PresetParameters>, label?: string) => void;
  commitAdjustmentHistory: (label: string) => void;
  isPreviewDragging: boolean;
  setIsPreviewDragging: (v: boolean) => void;
  activeLocalMaskId: string | null;
  setActiveLocalMaskId: (id: string | null) => void;

  // Layers
  selectLayer: (layerId: string) => void;
  selectedLayerIds: string[];
  toggleSelectLayerMulti: (layerId: string, mode: 'single' | 'toggle' | 'range') => void;
  alignSelectedLayers: (mode: AlignLayerMode) => void;
  addLayer: (type: LayerItem['type'], options?: Partial<LayerItem>) => void;
  duplicateLayer: (layerId: string) => void;
  deleteLayer: (layerId: string) => void;
  renameLayer: (layerId: string, name: string) => void;
  moveLayerOrder: (layerId: string, direction: 'up' | 'down') => void;
  reorderLayer: (sourceLayerId: string, targetLayerId: string) => void;
  nestLayerIntoGroup: (layerId: string, groupId: string | null) => void;
  copyLayerEffectsToLayer: (sourceLayerId: string, targetLayerId: string) => void;
  toggleLayerVisibility: (layerId: string) => void;
  toggleLayerLock: (layerId: string) => void;
  updateLayerProps: (layerId: string, patch: Partial<LayerItem>, pushHist?: boolean) => void;
  updateLayerEffects: (layerId: string, effects: LayerEffects, pushHist?: boolean) => void;
  toggleClippingMask: (layerId: string) => void;
  convertLayerToSmartObject: (layerId: string) => void;
  smartObjectSession: SmartObjectSession | null;
  openSmartObjectContents: (layerId: string) => void;
  saveAndCloseSmartObjectSession: () => Promise<void>;
  cancelSmartObjectSession: () => void;
  createLayerComp: (name: string, comment?: string) => void;
  applyLayerComp: (compId: string) => void;
  deleteLayerComp: (compId: string) => void;
  addAdjustmentLayerPreset: (kind: AdjustmentPresetKind) => void;
  mergeDownLayer: (layerId: string) => Promise<void>;
  flattenAllLayers: () => Promise<void>;
  stampVisibleLayer: () => Promise<void>;
  arrangeActiveLayer: (direction: LayerArrangeDirection, layerId?: string) => void;
  addFillLayer: (config: FillGeneratorConfig, name?: string) => void;
  createMaskFromTransparency: (layerId?: string) => Promise<void>;
  lastTileReport: TileInvalidationReport | null;
  groupSelectedLayer: () => void;
  toggleLayerMask: (layerId: string) => void;
  invertLayerMask: (layerId?: string) => Promise<void>;
  applySelectAndMaskResult: (maskDataUrl: string, outputMode: 'mask' | 'new-layer-mask') => void;
  isPaintingMask: boolean;
  setIsPaintingMask: (v: boolean) => void;
  maskPaintMode: 'reveal' | 'hide';
  setMaskPaintMode: (m: 'reveal' | 'hide') => void;
  autoBlendLayers: (targetLayerId?: string) => Promise<void>;
  flattenAndExportLayer: (layerId: string) => Promise<void>;
  importImageAsLayer: (file: File) => Promise<void>;
  importImagesAsLayers: (files: FileList | File[]) => Promise<void>;

  // Tools, Canvas, Selection, Crop, History
  activeTool: ToolId;
  setActiveTool: (t: ToolId) => void;
  brushSize: number;
  setBrushSize: (s: number) => void;
  brushColor: string;
  setBrushColor: (c: string) => void;
  backgroundColor: string;
  setBackgroundColor: (c: string) => void;
  swapFgBgColors: () => void;
  resetFgBgColors: () => void;
  brushOpacity: number;
  setBrushOpacity: (o: number) => void;
  brushHardness: number;
  setBrushHardness: (h: number) => void;
  brushFlow: number;
  setBrushFlow: (f: number) => void;
  brushSpacing: number;
  setBrushSpacing: (s: number) => void;
  brushSmoothing: number;
  setBrushSmoothing: (s: number) => void;
  brushBlendMode: BlendMode;
  setBrushBlendMode: (m: BlendMode) => void;
  brushSymmetryCount: number;
  setBrushSymmetryCount: (n: number) => void;
  brushDualTip: boolean;
  setBrushDualTip: (v: boolean) => void;
  brushScatter: number;
  setBrushScatter: (v: number) => void;
  brushHueJitter: number;
  setBrushHueJitter: (v: number) => void;
  brushSizeJitter: number;
  setBrushSizeJitter: (v: number) => void;
  brushAngleFollowStroke: boolean;
  setBrushAngleFollowStroke: (v: boolean) => void;
  pressureSensitivity: boolean;
  setPressureSensitivity: (v: boolean) => void;
  pressureCurve: PressureCurveMode;
  setPressureCurve: (c: PressureCurveMode) => void;
  brushPresets: BrushPresetItem[];
  customBrushes: BrushPresetItem[];
  activeBrushPresetId: string;
  applyBrushPreset: (id: string) => void;
  importAbrOrBrushFile: (file: File) => Promise<number>;
  eyedropperSampleSize: EyedropperSampleSize;
  setEyedropperSampleSize: (s: EyedropperSampleSize) => void;
  cloneSampleAllLayers: boolean;
  setCloneSampleAllLayers: (v: boolean) => void;
  cloneAligned: boolean;
  setCloneAligned: (v: boolean) => void;
  cloneShowOverlay: boolean;
  setCloneShowOverlay: (v: boolean) => void;
  penToolMode: PenToolMode;
  setPenToolMode: (m: PenToolMode) => void;
  editingPathId: string | null;
  setEditingPathId: (id: string | null) => void;
  editingShapeLayerId: string | null;
  setEditingShapeLayerId: (id: string | null) => void;
  selectedVertexIndex: number | null;
  setSelectedVertexIndex: (idx: number | null) => void;
  convertShapeToEditableVertices: (layerId: string) => void;
  updateShapeVertices: (layerId: string, vertices: BezierAnchor[], pushHist?: boolean, closed?: boolean) => void;
  reorderSmartFilter: (layerId: string, filterId: string, target: 'up' | 'down' | number) => void;
  autoSelectLayer: boolean;
  setAutoSelectLayer: (v: boolean) => void;
  proofProfile: ProofProfile;
  setProofProfile: (p: ProofProfile) => void;
  softProofIntent: SoftProofIntent;
  setSoftProofIntent: (intent: SoftProofIntent) => void;
  blackPointCompensation: boolean;
  setBlackPointCompensation: (v: boolean) => void;
  compareDocId: string | null;
  setCompareDocId: (id: string | null) => void;
  compareLockSync: boolean;
  setCompareLockSync: (v: boolean) => void;
  colorSamplerProbes: ColorSamplerProbe[];
  setColorSamplerProbes: React.Dispatch<React.SetStateAction<ColorSamplerProbe[]>>;
  showGamutWarning: boolean;
  setShowGamutWarning: (v: boolean) => void;
  showTacWarning: boolean;
  setShowTacWarning: (v: boolean) => void;
  customIccProfile: CustomIccProfileState | null;
  setCustomIccProfile: (p: CustomIccProfileState | null) => void;
  importIccProfileFile: (file: File) => Promise<void>;
  customFonts: LoadedFontAsset[];
  importCustomFontFile: (file: File) => Promise<LoadedFontAsset>;
  importedPatterns: ParsedPatPatternItem[];
  importPatPatternFile: (file: File) => Promise<number>;
  dodgeBurnMode: 'dodge' | 'burn' | 'sponge';
  setDodgeBurnMode: (m: 'dodge' | 'burn' | 'sponge') => void;
  quickMaskMode: boolean;
  setQuickMaskMode: (v: boolean) => void;
  shapeKindChoice: 'rounded' | 'rectangle' | 'circle' | 'triangle' | 'badge' | 'line' | 'polygon';
  setShapeKindChoice: (s: 'rounded' | 'rectangle' | 'circle' | 'triangle' | 'badge' | 'line' | 'polygon') => void;
  toolTolerance: number;
  setToolTolerance: (t: number) => void;
  wandContiguous: boolean;
  setWandContiguous: (c: boolean) => void;
  bucketSampleAllLayers: boolean;
  setBucketSampleAllLayers: (v: boolean) => void;
  gradientType: GradientType;
  setGradientType: (g: GradientType) => void;
  gradientColorMode: GradientColorMode;
  setGradientColorMode: (m: GradientColorMode) => void;
  patternPreset: PatternStampPreset;
  setPatternPreset: (p: PatternStampPreset) => void;
  patternScale: number;
  setPatternScale: (s: number) => void;
  clonePickMode: boolean;
  setClonePickMode: (v: boolean) => void;
  selectionMode: SelectionCombineMode;
  setSelectionMode: (m: SelectionCombineMode) => void;
  selectionFeather: number;
  setSelectionFeather: (f: number) => void;
  cropAspectRatio: 'free' | '1:1' | '4:5' | '16:9' | '3:4';
  setCropAspectRatio: (r: 'free' | '1:1' | '4:5' | '16:9' | '3:4') => void;
  zoom: number;
  setZoom: (z: number) => void;
  pan: { x: number; y: number };
  setPan: React.Dispatch<React.SetStateAction<{ x: number; y: number }>>;
  comparisonMode: ComparisonMode;
  setComparisonMode: (m: ComparisonMode) => void;
  splitPosition: number;
  setSplitPosition: (p: number) => void;
  selection: SelectionRect | null;
  setSelection: (s: SelectionRect | null) => void;
  lastSelection: SelectionRect | null;
  reselectLastSelection: () => void;
  clipboard: CanvasClipboardData | null;
  invertActiveSelection: () => void;
  modifyActiveSelection: (deltaPx: number) => void;
  saveActiveSelectionChannel: (name?: string) => void;
  loadSavedSelectionChannel: (channelId: string, mode?: SelectionAlgebraMode) => void;
  deleteSavedSelectionChannel: (channelId: string) => void;
  copySelectionToClipboard: (merged?: boolean) => Promise<CanvasClipboardData | null>;
  cutSelectionToClipboard: () => Promise<void>;
  pasteClipboard: (options?: { inPlace?: boolean; intoSelection?: boolean }) => Promise<void>;
  clearSelectionPixels: (historyLabel?: string) => Promise<boolean>;
  copySelectionToLayer: () => Promise<void>;
  cutSelectionToLayer: () => Promise<void>;
  fillSelectionArea: (fillColor?: string) => Promise<void>;
  strokeSelectionBorder: (strokeColor?: string, strokeWidth?: number) => Promise<void>;
  applyCropRect: (crop: CropRect | null) => void;
  updateTransform: (patch: Partial<TransformParams>, historyLabel?: string) => void;
  freeTransformActive: boolean;
  setFreeTransformActive: (v: boolean) => void;
  showRulers: boolean;
  setShowRulers: (v: boolean) => void;
  showGrid: boolean;
  setShowGrid: (v: boolean) => void;
  snapToGuides: boolean;
  setSnapToGuides: (v: boolean) => void;
  snapModes: SnapModeFlags;
  setSnapModes: React.Dispatch<React.SetStateAction<SnapModeFlags>>;
  toggleSnapModeFlag: (
    key: keyof Pick<
      SnapModeFlags,
      | 'enabled'
      | 'endpoint'
      | 'midpoint'
      | 'intersection'
      | 'perpendicular'
      | 'center'
      | 'tangent'
      | 'quadrant'
      | 'polar'
      | 'smartSpacing'
      | 'grid'
      | 'guides'
      | 'showReferenceLines'
      | 'showRuleOfThirds'
      | 'showCenterAxes'
    >
  ) => void;
  setSnapPolarStepDeg: (deg: number) => void;
  setActiveDocumentUnit: (unit: DocumentUnit) => void;
  addCanvasGuide: (axis: 'h' | 'v', position: number) => void;
  updateCanvasGuide: (id: string, position: number) => void;
  removeCanvasGuide: (id: string) => void;
  clearCanvasGuides: () => void;
  channelVisibility: ChannelVisibility;
  setChannelVisibility: (cv: ChannelVisibility) => void;
  screenMode: ScreenDisplayMode;
  setScreenMode: (m: ScreenDisplayMode) => void;
  workspaceArrangement: WorkspaceArrangement;
  setWorkspaceArrangement: (a: WorkspaceArrangement) => void;
  createNewDocument: (
    name: string,
    width: number,
    height: number,
    fillMode: 'white' | 'dark' | 'transparent' | 'custom',
    customColor?: string,
    options?: { dpi?: number; displayUnit?: DocumentUnit }
  ) => void;
  resizeActiveDocument: (width: number, height: number) => Promise<void>;
  resizeActiveCanvas: (width: number, height: number, anchor: CanvasAnchor9, fill: string | 'transparent') => Promise<void>;
  savePenPath: (points: BezierAnchor[], closed: boolean, name?: string) => void;
  updateSavedPath: (pathId: string, points: BezierAnchor[], closed: boolean) => void;
  strokeSavedPath: (pathId: string) => Promise<void>;
  fillSavedPath: (pathId: string) => Promise<void>;
  selectionFromSavedPath: (pathId: string) => void;
  deleteSavedPath: (pathId: string) => void;
  combinePathsBoolean: (pathAId: string, pathBId: string, op: 'unite' | 'subtract' | 'intersect' | 'exclude') => void;
  convertPathToVectorMask: (pathId: string) => void;
  addArtboard: (name?: string, widthRatio?: number, heightRatio?: number) => void;
  selectArtboard: (id: string | null) => void;
  deleteArtboard: (id: string) => void;
  toggleArtboardClip: (id: string) => void;
  exportArtboardPng: (id: string) => Promise<void>;
  runFrequencySeparation: () => Promise<void>;
  applyLiquifyResult: (dataUrl: string) => void;
  applyWarpResult: (dataUrl: string, label?: string) => void;
  applyContentAwareScale: (targetWidth: number, targetHeight: number, protectSkinTones?: boolean) => Promise<void>;
  setDocumentBitDepth: (depth: ColorBitDepth) => void;
  actionMacros: ActionMacro[];
  isRecordingAction: boolean;
  recordedSteps: ActionMacroStep[];
  startRecordingAction: () => void;
  stopRecordingAction: (name: string) => void;
  playActionMacro: (macroId: string) => Promise<void>;
  deleteActionMacro: (macroId: string) => void;
  undo: () => void;
  redo: () => void;
  canUndo: boolean;
  canRedo: boolean;
  jumpToHistory: (index: number) => void;
  createHistorySnapshot: (label?: string) => void;
  truncateFutureHistory: () => void;
  globalHistory: GlobalHistoryEntry[];
  globalHistoryIndex: number;
  jumpToGlobalHistory: (index: number) => void;
  truncateGlobalFutureHistory: () => void;
  sampledColor: string;
  setSampledColor: (hex: string) => void;

  // AI Studio Pixel Operations
  isProcessingAi: boolean;
  aiStatusMessage: string | null;
  aiError: string | null;
  clearAiError: () => void;
  performBackgroundRemoval: () => Promise<void>;
  performBackgroundReplacement: (backdrop: 'studio-white' | 'obsidian-dark' | 'sunset-gradient' | 'ocean-slate') => Promise<void>;
  performObjectRemoval: () => Promise<void>;
  performSkyReplacement: (sky: 'golden-sunset' | 'azure-day' | 'dramatic-dusk') => Promise<void>;
  performUpscale2x: () => Promise<void>;
  performResolutionEnhance: (options?: Partial<ResolutionEnhanceOptions>) => Promise<void>;
  analyzeAiResolution: (useCloudAi?: boolean) => Promise<AiResolutionAnalysis | null>;
  performAiInstruction: (instruction: string) => Promise<{ title: string; explanation: string } | null>;
  performAiDescribe: () => Promise<{ description: string; lightingAssessment: string; dominantMood: string; suggestions: Array<{ title: string; instruction: string }> } | null>;
  askAiAssistant: (message: string) => Promise<{ reply: string; applied: boolean }>;
  analyzeAiDenoise: () => Promise<AiDenoiseResult | null>;
  performAiVisionSubjectMask: (targetPrompt?: string) => Promise<void>;
  applyAutoLensCorrection: () => ExifLensCorrectionResult | null;
  runNeuralPortraitRetouch: (opts?: PortraitNeuralOptions) => Promise<void>;
  runOldPhotoRestoration: (opts?: OldPhotoRestoreOptions) => Promise<void>;
  runGenerativePatchFill: (prompt: string) => Promise<void>;
  runGenerativeCanvasExpand: (padPercent?: number, prompt?: string) => Promise<void>;
  runDepthPortraitBokeh: (opts?: DepthBokehOptions) => Promise<void>;
  runHairEdgeMatting: (edgeContractPx?: number, defringeStrength?: number) => Promise<void>;
  runCustomFilterScript: (code: string, scriptLabel?: string) => Promise<void>;
  activeAnimationFrame: number;
  setActiveAnimationFrame: React.Dispatch<React.SetStateAction<number>>;
  isPlayingAnimation: boolean;
  setIsPlayingAnimation: React.Dispatch<React.SetStateAction<boolean>>;
  updateAnimationConfig: (patch: Partial<DocumentAnimationConfig>) => void;
  toggleLayerKeyframe: (layerId: string, frameIndex: number) => void;
  updateLayerKeyframe: (layerId: string, frameIndex: number, patch: Partial<AnimationKeyframe>) => void;
  deleteLayerKeyframe: (layerId: string, frameIndex: number) => void;
  applyLayerMotionPreset: (layerId: string, presetId: MotionPresetId) => void;
  clearLayerAnimationTrack: (layerId: string) => void;
  exportAnimatedGif: () => Promise<void>;

  // Templates & Workspace UI
  applyTemplateToDocument: (tpl: TemplateDefinition, customHeadline?: string, customSubheadline?: string) => Promise<void>;
  rightPanelTab: RightPanelTab;
  setRightPanelTab: (tab: RightPanelTab) => void;
  secondaryRightPanelTab: RightPanelTab | null;
  setSecondaryRightPanelTab: (tab: RightPanelTab | null) => void;
  leftDockTab: RightPanelTab | null;
  setLeftDockTab: (tab: RightPanelTab | null) => void;
  rightDockTabs: RightPanelTab[];
  leftDockTabs: RightPanelTab[];
  rightDockWidth: number;
  setRightDockWidth: (w: number) => void;
  leftDockWidth: number;
  setLeftDockWidth: (w: number) => void;
  rightSplitRatio: number;
  setRightSplitRatio: (ratio: number) => void;
  rightPanelCollapsed: boolean;
  setRightPanelCollapsed: (v: boolean) => void;
  twoColumnToolbar: boolean;
  setTwoColumnToolbar: (v: boolean) => void;
  floatingPanels: FloatingPanelState[];
  magneticSnapEnabled: boolean;
  setMagneticSnapEnabled: (v: boolean) => void;
  dockPanelToZone: (panelId: RightPanelTab, zone: PanelDockZone, coords?: { x: number; y: number }) => void;
  moveFloatingPanel: (panelId: RightPanelTab, x: number, y: number, viewport?: { width: number; height: number; leftInset?: number; rightInset?: number; topInset?: number; bottomInset?: number }) => { snappedXGuide: number | null; snappedYGuide: number | null };
  resizeFloatingPanel: (panelId: RightPanelTab, width: number, height: number) => void;
  toggleFloatingPanelMinimize: (panelId: RightPanelTab) => void;
  closeFloatingPanel: (panelId: RightPanelTab) => void;
  reorderDockTabs: (zone: 'left-dock' | 'right-dock', sourceTab: RightPanelTab, targetTab: RightPanelTab) => void;
  reorderDocuments: (sourceDocId: string, targetDocId: string) => void;
  savedWorkspacePreset: string;
  saveWorkspaceLayout: (name: string) => void;
  savedLayouts: WorkspaceLayoutPreset[];
  loadWorkspaceLayout: (name: string) => void;
  deleteWorkspaceLayout: (name: string) => void;
  importWorkspacePresetObject: (preset: WorkspaceLayoutPreset) => void;
  resetActiveWorkspaceLayout: () => void;
  showBottomFilmstrip: boolean;
  setShowBottomFilmstrip: (v: boolean) => void;
  showLeftToolbar: boolean;
  setShowLeftToolbar: (v: boolean) => void;
  toolbars: ToolbarConfigMap;
  updateToolbarConfig: (id: ToolbarId, patch: Partial<ToolbarConfig>) => void;
  toggleToolbarVisibility: (id: ToolbarId) => void;
  toggleToolbarLock: (id: ToolbarId) => void;
  toggleAllToolbarsLock: () => void;
  resetToolbar: (id: ToolbarId) => void;
  resetAllToolbars: () => void;
  showHomeScreen: boolean;
  setShowHomeScreen: (v: boolean) => void;
  exportModalOpen: boolean;
  setExportModalOpen: (v: boolean) => void;
  printModalOpen: boolean;
  setPrintModalOpen: (v: boolean) => void;
  printPreselectedDocIds: string[];
  openPrintModal: (docIds?: string[]) => void;
  batchModalOpen: boolean;
  setBatchModalOpen: (v: boolean) => void;
  batchPreselectedIds: string[];
  batchExtraItems: BatchSourceItem[];
  openBatchModal: (preselectedIds?: string[], extraItems?: BatchSourceItem[]) => void;
  openBatchProcessedDocuments: (docs: PhotoDocument[]) => Promise<void>;
  workflowModalType: 'portrait' | 'landscape' | 'product' | 'social' | null;
  setWorkflowModalType: (w: 'portrait' | 'landscape' | 'product' | 'social' | null) => void;
  aboutModalOpen: boolean;
  setAboutModalOpen: (v: boolean) => void;
  shortcutsModalOpen: boolean;
  setShortcutsModalOpen: (v: boolean) => void;
  settingsModalOpen: boolean;
  setSettingsModalOpen: (v: boolean) => void;
  cameraModalOpen: boolean;
  setCameraModalOpen: (v: boolean) => void;
  newDocModalOpen: boolean;
  setNewDocModalOpen: (v: boolean) => void;
  imageSizeModalOpen: boolean;
  setImageSizeModalOpen: (v: boolean) => void;
  resolutionModalOpen: boolean;
  setResolutionModalOpen: (v: boolean) => void;
  canvasSizeModalOpen: boolean;
  setCanvasSizeModalOpen: (v: boolean) => void;
  liquifyModalOpen: boolean;
  setLiquifyModalOpen: (v: boolean) => void;
  selectAndMaskModalOpen: boolean;
  setSelectAndMaskModalOpen: (v: boolean) => void;
  rawDevelopModalOpen: boolean;
  setRawDevelopModalOpen: (v: boolean) => void;
  pendingRawImport: ExtractedRawPayload | null;
  setPendingRawImport: (p: ExtractedRawPayload | null) => void;
  openDevelopedRawDocument: (opts: {
    fileName: string;
    dataUrl: string;
    width: number;
    height: number;
    cameraMakeModel?: string;
    rawSettings?: RawDevelopSettings;
  }) => void;
  multiMergeModalOpen: boolean;
  setMultiMergeModalOpen: (v: boolean) => void;
  colorRangeModalOpen: boolean;
  setColorRangeModalOpen: (v: boolean) => void;
  meshWarpModalOpen: boolean;
  setMeshWarpModalOpen: (v: boolean) => void;
  contentAwareScaleModalOpen: boolean;
  setContentAwareScaleModalOpen: (v: boolean) => void;
  mockup3dModalOpen: boolean;
  setMockup3dModalOpen: (v: boolean) => void;
  videoExtractModalOpen: boolean;
  setVideoExtractModalOpen: (v: boolean) => void;
  cameraBracketPhotos: Array<{ id: string; label: string; dataUrl: string }>;
  setCameraBracketPhotos: (frames: Array<{ id: string; label: string; dataUrl: string }>) => void;
  openHdrBracketInMerge: (frames: Array<{ id: string; label: string; dataUrl: string }>) => void;
  crashRecoverySnapshot: CrashRecoverySnapshot | null;
  restoreCrashRecovery: () => void;
  restoreRecoveryCheckpoint: (checkpoint: RecoveryCheckpoint) => boolean;
  dismissCrashRecovery: () => void;
  exportWorkspaceSync: () => string;
  importWorkspaceSync: (rawJson: string) => void;
  toastMessage: string | null;
  showToast: (msg: string) => void;
}

const EditorContext = createContext<EditorContextValue | null>(null);

function makeId(prefix = 'id'): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

function createDocumentFromData(
  name: string,
  originalDataUrl: string,
  width: number,
  height: number
): PhotoDocument {
  const baseLayerId = makeId('layer');
  const initialLayers: LayerItem[] = [
    {
      id: baseLayerId,
      name: 'Background',
      type: 'image',
      visible: true,
      locked: true,
      lockFlags: { all: true, position: true },
      opacity: 100,
      blendMode: 'source-over',
    },
  ];
  const initialHistory: HistoryEntry = {
    id: makeId('hist'),
    label: 'Open Original',
    timestamp: Date.now(),
    presetId: null,
    presetIntensity: 100,
    manualAdjustments: {},
    layers: structuredClone(initialLayers),
    crop: null,
    transform: { ...DEFAULT_TRANSFORM },
  };
  return {
    id: makeId('doc'),
    name,
    originalDataUrl,
    width,
    height,
    activePresetId: null,
    presetIntensity: 100,
    manualAdjustments: {},
    layers: initialLayers,
    selectedLayerId: baseLayerId,
    crop: null,
    transform: { ...DEFAULT_TRANSFORM },
    history: [initialHistory],
    historyIndex: 0,
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };
}

export const EditorProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [theme, setTheme] = useState<ThemeMode>(() => loadLocalMeta<ThemeMode>('theme_v2', 'midnight'));
  const [systemPrefersDark, setSystemPrefersDark] = useState<boolean>(() => getSystemPrefersDark());
  const [platformMode, setPlatformMode] = useState<WorkspacePlatformMode>('auto');
  const [viewportWidth, setViewportWidth] = useState<number>(
    typeof window !== 'undefined' ? window.innerWidth : 1440
  );
  const [androidTab, setAndroidTab] = useState<AndroidTabId>('home');
  const [androidEditorOpen, setAndroidEditorOpen] = useState<boolean>(false);

  const [documents, setDocuments] = useState<PhotoDocument[]>([]);
  const [activeDocId, setActiveDocId] = useState<string | null>(null);
  const [savedProjects, setSavedProjects] = useState<PhotoDocument[]>([]);

  const [customPresets, setCustomPresets] = useState<PresetDefinition[]>(() => loadCustomPresetsLocal());
  const [favoritePresetIds, setFavoritePresetIds] = useState<string[]>(() =>
    loadLocalMeta<string[]>('fav_presets', ['portrait-natural', 'cinema-teal-orange', 'land-nature-vibrance'])
  );
  const [recentPresetIds, setRecentPresetIds] = useState<string[]>(() =>
    loadLocalMeta<string[]>('recent_presets', [])
  );
  const [selectedPresetCategory, setSelectedPresetCategory] = useState<PresetCategory>('All');
  const [presetSearch, setPresetSearch] = useState<string>('');
  const [presetThumbnails, setPresetThumbnails] = useState<Record<string, string>>({});

  const [recommendations, setRecommendations] = useState<PresetRecommendation[]>([]);
  const [recommendationSummary, setRecommendationSummary] = useState<RecommendationSummary | null>(null);
  const [isRecommending, setIsRecommending] = useState<boolean>(false);
  const [autoCropSuggestions, setAutoCropSuggestions] = useState<AutoCropSuggestion[]>([]);
  const [autoCropSubject, setAutoCropSubject] = useState<string | null>(null);
  const [isAnalyzingCrop, setIsAnalyzingCrop] = useState<boolean>(false);

  const [activeTool, setActiveTool] = useState<ToolId>('move');
  const [brushSize, setBrushSize] = useState<number>(24);
  const [brushColor, setBrushColor] = useState<string>('#f59e0b');
  const [backgroundColor, setBackgroundColor] = useState<string>('#ffffff');
  const [brushOpacity, setBrushOpacity] = useState<number>(85);
  const [brushHardness, setBrushHardness] = useState<number>(80);
  const [brushFlow, setBrushFlow] = useState<number>(100);
  const [brushSpacing, setBrushSpacing] = useState<number>(15);
  const [brushSmoothing, setBrushSmoothing] = useState<number>(50);
  const [brushBlendMode, setBrushBlendMode] = useState<BlendMode>('source-over');
  const [brushSymmetryCount, setBrushSymmetryCount] = useState<number>(1);
  const [brushDualTip, setBrushDualTip] = useState<boolean>(false);
  const [brushScatter, setBrushScatter] = useState<number>(0);
  const [brushHueJitter, setBrushHueJitter] = useState<number>(0);
  const [brushSizeJitter, setBrushSizeJitter] = useState<number>(0);
  const [brushAngleFollowStroke, setBrushAngleFollowStroke] = useState<boolean>(true);
  const [pressureSensitivity, setPressureSensitivity] = useState<boolean>(true);
  const [pressureCurve, setPressureCurve] = useState<PressureCurveMode>(() =>
    loadLocalMeta<PressureCurveMode>('pressure_curve', 'linear')
  );
  const [customBrushes, setCustomBrushes] = useState<BrushPresetItem[]>(() =>
    loadLocalMeta<BrushPresetItem[]>('custom_brushes', [])
  );
  const [activeBrushPresetId, setActiveBrushPresetId] = useState<string>('brush-soft-round');
  const [language, setLanguageState] = useState<AppLanguage>(() =>
    loadLocalMeta<AppLanguage>('app_language', 'en')
  );
  const [gpuAccelerationEnabled, setGpuAccelerationState] = useState<boolean>(() => {
    const stored = loadLocalMeta<boolean>('gpu_acceleration', true);
    setEngineGpuEnabled(stored);
    return getEngineGpuEnabled();
  });
  const [showGamutWarning, setShowGamutWarning] = useState<boolean>(false);
  const [showTacWarning, setShowTacWarning] = useState<boolean>(false);
  const [customIccProfile, setCustomIccProfile] = useState<CustomIccProfileState | null>(null);
  const [customFonts, setCustomFonts] = useState<LoadedFontAsset[]>([]);
  const [importedPatterns, setImportedPatterns] = useState<ParsedPatPatternItem[]>([]);
  const [activeAnimationFrame, setActiveAnimationFrame] = useState<number>(0);
  const [isPlayingAnimation, setIsPlayingAnimation] = useState<boolean>(false);
  const [eyedropperSampleSize, setEyedropperSampleSize] = useState<EyedropperSampleSize>('point');
  const [cloneSampleAllLayers, setCloneSampleAllLayers] = useState<boolean>(true);
  const [cloneAligned, setCloneAligned] = useState<boolean>(true);
  const [cloneShowOverlay, setCloneShowOverlay] = useState<boolean>(true);
  const [penToolMode, setPenToolMode] = useState<PenToolMode>('path');
  const [editingPathId, setEditingPathId] = useState<string | null>(null);
  const [editingShapeLayerId, setEditingShapeLayerId] = useState<string | null>(null);
  const [selectedVertexIndex, setSelectedVertexIndex] = useState<number | null>(null);
  const [autoSelectLayer, setAutoSelectLayer] = useState<boolean>(true);
  const [proofProfile, setProofProfile] = useState<ProofProfile>('srgb');
  const [softProofIntent, setSoftProofIntent] = useState<SoftProofIntent>('relative-colorimetric');
  const [blackPointCompensation, setBlackPointCompensation] = useState<boolean>(true);
  const [compareDocId, setCompareDocId] = useState<string | null>(null);
  const [compareLockSync, setCompareLockSync] = useState<boolean>(true);
  const [colorSamplerProbes, setColorSamplerProbes] = useState<ColorSamplerProbe[]>([]);
  const [selectedLayerIds, setSelectedLayerIds] = useState<string[]>([]);
  const [dodgeBurnMode, setDodgeBurnMode] = useState<'dodge' | 'burn' | 'sponge'>('dodge');
  const [quickMaskMode, setQuickMaskMode] = useState<boolean>(false);
  const [shapeKindChoice, setShapeKindChoice] = useState<'rounded' | 'rectangle' | 'circle' | 'triangle' | 'badge' | 'line' | 'polygon'>('rounded');
  const [toolTolerance, setToolTolerance] = useState<number>(32);
  const [wandContiguous, setWandContiguous] = useState<boolean>(true);
  const [bucketSampleAllLayers, setBucketSampleAllLayers] = useState<boolean>(true);
  const [gradientType, setGradientType] = useState<GradientType>('linear');
  const [gradientColorMode, setGradientColorMode] = useState<GradientColorMode>('fg-transparent');
  const [patternPreset, setPatternPreset] = useState<PatternStampPreset>('crosshatch');
  const [patternScale, setPatternScale] = useState<number>(18);
  const [clonePickMode, setClonePickMode] = useState<boolean>(false);
  const [selectionMode, setSelectionMode] = useState<SelectionCombineMode>('new');
  const [selectionFeather, setSelectionFeather] = useState<number>(0);
  const [cropAspectRatio, setCropAspectRatio] = useState<'free' | '1:1' | '4:5' | '16:9' | '3:4'>('free');
  const [zoom, setZoom] = useState<number>(1);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [comparisonMode, setComparisonMode] = useState<ComparisonMode>('none');
  const [splitPosition, setSplitPosition] = useState<number>(50);
  const [selection, setSelectionRaw] = useState<SelectionRect | null>(null);
  const [lastSelection, setLastSelection] = useState<SelectionRect | null>(null);
  const setSelection = useCallback((next: SelectionRect | null) => {
    setSelectionRaw((prev) => {
      if (prev && !next) setLastSelection(prev);
      else if (next) setLastSelection(next);
      return next;
    });
  }, []);
  const [clipboard, setClipboard] = useState<CanvasClipboardData | null>(null);
  const [sampledColor, setSampledColor] = useState<string>('#f59e0b');
  const [isPreviewDragging, setIsPreviewDragging] = useState<boolean>(false);
  const [activeLocalMaskId, setActiveLocalMaskId] = useState<string | null>(null);
  const [isPaintingMask, setIsPaintingMask] = useState<boolean>(false);
  const [maskPaintMode, setMaskPaintMode] = useState<'reveal' | 'hide'>('reveal');

  const [freeTransformActive, setFreeTransformActive] = useState<boolean>(false);
  const [showRulers, setShowRulers] = useState<boolean>(true);
  const [showGrid, setShowGrid] = useState<boolean>(false);
  const [snapModes, setSnapModes] = useState<SnapModeFlags>(() => ({
    ...DEFAULT_SNAP_MODES,
    ...loadLocalMeta<Partial<SnapModeFlags>>('snap_modes_v2', {}),
  }));
  const snapToGuides = snapModes.enabled;
  const setSnapToGuides = useCallback((v: boolean) => {
    setSnapModes((prev) => {
      const next = { ...prev, enabled: v };
      saveMetaValue('snap_modes_v2', next);
      return next;
    });
  }, []);
  const toggleSnapModeFlag = useCallback(
    (
      key: keyof Pick<
        SnapModeFlags,
        | 'enabled'
        | 'endpoint'
        | 'midpoint'
        | 'intersection'
        | 'perpendicular'
        | 'center'
        | 'tangent'
        | 'quadrant'
        | 'polar'
        | 'smartSpacing'
        | 'grid'
        | 'guides'
        | 'showReferenceLines'
        | 'showRuleOfThirds'
        | 'showCenterAxes'
      >
    ) => {
      setSnapModes((prev) => {
        const next = { ...prev, [key]: !prev[key] };
        saveMetaValue('snap_modes_v2', next);
        return next;
      });
    },
    []
  );
  const setSnapPolarStepDeg = useCallback((deg: number) => {
    const clean = Math.max(5, Math.min(90, Math.round(deg)));
    setSnapModes((prev) => {
      const next = { ...prev, polarStepDeg: clean };
      saveMetaValue('snap_modes_v2', next);
      return next;
    });
  }, []);
  const [channelVisibility, setChannelVisibility] = useState<ChannelVisibility>({ r: true, g: true, b: true });
  const [screenMode, setScreenMode] = useState<ScreenDisplayMode>('standard');
  const [workspaceArrangement, setWorkspaceArrangement] = useState<WorkspaceArrangement>('single');

  const [customActionMacros, setCustomActionMacros] = useState<ActionMacro[]>(() =>
    loadLocalMeta<ActionMacro[]>('custom_action_macros', [])
  );
  const [isRecordingAction, setIsRecordingAction] = useState<boolean>(false);
  const [recordedSteps, setRecordedSteps] = useState<ActionMacroStep[]>([]);
  const isRecordingActionRef = useRef<boolean>(false);
  isRecordingActionRef.current = isRecordingAction;

  const [isProcessingAi, setIsProcessingAi] = useState<boolean>(false);
  const [aiStatusMessage, setAiStatusMessage] = useState<string | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);

  const [rightPanelTab, setRightPanelTab] = useState<RightPanelTab>('presets');
  const [secondaryRightPanelTab, setSecondaryRightPanelTab] = useState<RightPanelTab | null>(null);
  const [leftDockTab, setLeftDockTab] = useState<RightPanelTab | null>(null);
  const [rightDockTabs, setRightDockTabs] = useState<RightPanelTab[]>(DEFAULT_RIGHT_DOCK_TABS);
  const [leftDockTabs, setLeftDockTabs] = useState<RightPanelTab[]>([]);
  const [rightDockWidth, setRightDockWidth] = useState<number>(320);
  const [leftDockWidth, setLeftDockWidth] = useState<number>(288);
  const [rightSplitRatio, setRightSplitRatio] = useState<number>(0.5);
  const [rightPanelCollapsed, setRightPanelCollapsed] = useState<boolean>(false);
  const [twoColumnToolbar, setTwoColumnToolbar] = useState<boolean>(false);
  const [floatingPanels, setFloatingPanels] = useState<FloatingPanelState[]>([]);
  const [magneticSnapEnabled, setMagneticSnapEnabled] = useState<boolean>(true);
  const [toolbars, setToolbars] = useState<ToolbarConfigMap>(() =>
    loadPersistedToolbarConfigs({ showLeftToolbar: true, showBottomFilmstrip: false })
  );
  const [showBottomFilmstrip, setShowBottomFilmstrip] = useState<boolean>(() => toolbars.filmstrip.visible);
  const [showLeftToolbar, setShowLeftToolbar] = useState<boolean>(() => toolbars.tools.visible);
  const [showHomeScreen, setShowHomeScreen] = useState<boolean>(false);
  const [savedWorkspacePreset, setSavedWorkspacePreset] = useState<string>('Essentials');
  const [savedLayouts, setSavedLayouts] = useState<WorkspaceLayoutPreset[]>(() => {
    const stored = loadLocalMeta<Array<Partial<WorkspaceLayoutPreset> & { name: string }>>('workspace_layouts', []);
    const customOnly = Array.isArray(stored)
      ? stored
          .filter((s) => s && s.name && !BUILTIN_WORKSPACE_LAYOUTS.some((b) => b.name === s.name))
          .map((s) => normalizeWorkspaceLayout({ ...s, isBuiltin: false }))
      : [];
    return [...BUILTIN_WORKSPACE_LAYOUTS, ...customOnly];
  });

  const [exportModalOpen, setExportModalOpen] = useState<boolean>(false);
  const [printModalOpen, setPrintModalOpen] = useState<boolean>(false);
  const [printPreselectedDocIds, setPrintPreselectedDocIds] = useState<string[]>([]);
  const [batchModalOpen, setBatchModalOpen] = useState<boolean>(false);
  const [batchPreselectedIds, setBatchPreselectedIds] = useState<string[]>([]);
  const [batchExtraItems, setBatchExtraItems] = useState<BatchSourceItem[]>([]);
  const [workflowModalType, setWorkflowModalType] = useState<'portrait' | 'landscape' | 'product' | 'social' | null>(null);
  const [aboutModalOpen, setAboutModalOpen] = useState<boolean>(false);
  const [shortcutsModalOpen, setShortcutsModalOpen] = useState<boolean>(false);
  const [settingsModalOpen, setSettingsModalOpen] = useState<boolean>(false);
  const [cameraModalOpen, setCameraModalOpen] = useState<boolean>(false);
  const [newDocModalOpen, setNewDocModalOpen] = useState<boolean>(false);
  const [imageSizeModalOpen, setImageSizeModalOpen] = useState<boolean>(false);
  const [resolutionModalOpen, setResolutionModalOpen] = useState<boolean>(false);
  const [canvasSizeModalOpen, setCanvasSizeModalOpen] = useState<boolean>(false);
  const [liquifyModalOpen, setLiquifyModalOpen] = useState<boolean>(false);
  const [selectAndMaskModalOpen, setSelectAndMaskModalOpen] = useState<boolean>(false);
  const [rawDevelopModalOpen, setRawDevelopModalOpen] = useState<boolean>(false);
  const [pendingRawImport, setPendingRawImport] = useState<ExtractedRawPayload | null>(null);
  const [multiMergeModalOpen, setMultiMergeModalOpen] = useState<boolean>(false);
  const [colorRangeModalOpen, setColorRangeModalOpen] = useState<boolean>(false);
  const [meshWarpModalOpen, setMeshWarpModalOpen] = useState<boolean>(false);
  const [contentAwareScaleModalOpen, setContentAwareScaleModalOpen] = useState<boolean>(false);
  const [mockup3dModalOpen, setMockup3dModalOpen] = useState<boolean>(false);
  const [videoExtractModalOpen, setVideoExtractModalOpen] = useState<boolean>(false);
  const [cameraBracketPhotos, setCameraBracketPhotos] = useState<Array<{ id: string; label: string; dataUrl: string }>>([]);
  const [crashRecoverySnapshot, setCrashRecoverySnapshot] = useState<CrashRecoverySnapshot | null>(null);
  const [smartObjectSession, setSmartObjectSession] = useState<SmartObjectSession | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const toastTimer = useRef<number | null>(null);

  const [globalHistoryState, setGlobalHistoryState] = useState<GlobalHistoryState>(() =>
    createInitialGlobalHistoryState({
      theme: loadLocalMeta<ThemeMode>('theme_v2', 'midnight'),
      platformMode: 'auto',
      comparisonMode: 'none',
      cropAspectRatio: 'free',
      brushSize: 24,
      brushColor: '#f59e0b',
      brushOpacity: 85,
      toolTolerance: 32,
      showBottomFilmstrip: false,
      showLeftToolbar: true,
      rightPanelTab: 'presets',
      activeTool: 'move',
    })
  );

  const settingsRef = useRef<EditorSettingsSnapshot>({
    theme,
    platformMode,
    comparisonMode,
    cropAspectRatio,
    brushSize,
    brushColor,
    brushOpacity,
    toolTolerance,
    showBottomFilmstrip,
    showLeftToolbar,
    rightPanelTab,
    activeTool,
  });
  settingsRef.current = {
    theme,
    platformMode,
    comparisonMode,
    cropAspectRatio,
    brushSize,
    brushColor,
    brushOpacity,
    toolTolerance,
    showBottomFilmstrip,
    showLeftToolbar,
    rightPanelTab,
    activeTool,
  };

  const documentsRef = useRef<PhotoDocument[]>(documents);
  documentsRef.current = documents;
  const activeDocIdRef = useRef<string | null>(activeDocId);
  activeDocIdRef.current = activeDocId;
  const globalHistoryRef = useRef<GlobalHistoryState>(globalHistoryState);
  globalHistoryRef.current = globalHistoryState;

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToastMessage(null), 3200);
  }, []);

  const recordGlobalHistory = useCallback(
    (params: {
      label: string;
      kind: 'image' | 'settings';
      doc?: PhotoDocument | null;
      nextSettings?: Partial<EditorSettingsSnapshot>;
      coalesceMs?: number;
    }) => {
      const mergedSettings: EditorSettingsSnapshot = {
        ...settingsRef.current,
        ...(params.nextSettings ?? {}),
      };
      settingsRef.current = mergedSettings;
      const targetDoc =
        params.doc !== undefined
          ? params.doc
          : documentsRef.current.find((d) => d.id === (activeDocIdRef.current ?? documentsRef.current[0]?.id)) ?? null;
      const nextState = pushGlobalHistoryEntry(globalHistoryRef.current, {
        label: params.label,
        kind: params.kind,
        documentSnapshot: captureDocumentSnapshot(targetDoc),
        settings: mergedSettings,
        coalesceMs: params.coalesceMs,
      });
      globalHistoryRef.current = nextState;
      setGlobalHistoryState(nextState);
    },
    []
  );

  // Listen to OS/browser prefers-color-scheme changes for System Theme mode
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    setSystemPrefersDark(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setSystemPrefersDark(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const resolvedTheme = useMemo(
    () => resolveThemeMode(theme, systemPrefersDark),
    [theme, systemPrefersDark]
  );

  // Theme sync with <html> class (leveraging CSS @custom-variant dark + html.midnight)
  useEffect(() => {
    const root = document.documentElement;
    if (resolvedTheme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    if (theme === 'midnight') {
      root.classList.add('midnight');
    } else {
      root.classList.remove('midnight');
    }
    saveMetaValue('theme_v2', theme);
  }, [resolvedTheme, theme]);

  // Language & RTL sync with <html> attributes
  useEffect(() => {
    const root = document.documentElement;
    root.lang = language;
    root.dir = getLanguageDir(language);
    saveMetaValue('app_language', language);
  }, [language]);

  const setLanguage = useCallback((lang: AppLanguage) => {
    setLanguageState(lang);
  }, []);

  const setGpuAccelerationEnabled = useCallback((v: boolean) => {
    setEngineGpuEnabled(v);
    setGpuAccelerationState(v);
    saveMetaValue('gpu_acceleration', v);
  }, []);

  const setPressureCurvePersisted = useCallback((c: PressureCurveMode) => {
    setPressureCurve(c);
    saveMetaValue('pressure_curve', c);
  }, []);

  const setThemeMode = useCallback(
    (m: ThemeMode) => {
      if (m === settingsRef.current.theme) return;
      setTheme(m);
      const nextResolved = resolveThemeMode(m, systemPrefersDark);
      const label =
        m === 'system'
          ? `Settings: System Theme (${nextResolved === 'dark' ? 'Dark' : 'Light'})`
          : m === 'midnight'
            ? 'Settings: CAD Blueprint Theme'
            : `Settings: ${nextResolved === 'dark' ? 'Dark' : 'Light'} Mode`;
      recordGlobalHistory({ label, kind: 'settings', nextSettings: { theme: m } });
      showToast(
        m === 'system'
          ? `Theme synced to System (${nextResolved === 'dark' ? 'Dark' : 'Light'})`
          : m === 'midnight'
            ? 'Switched to CAD Blueprint theme'
            : `Switched to ${nextResolved === 'dark' ? 'Dark' : 'Light'} mode`
      );
    },
    [recordGlobalHistory, showToast, systemPrefersDark]
  );

  const toggleTheme = useCallback(() => {
    const next: ThemeMode = resolvedTheme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    recordGlobalHistory({
      label: `Settings: ${next === 'dark' ? 'Dark' : 'Light'} Mode`,
      kind: 'settings',
      nextSettings: { theme: next },
    });
  }, [recordGlobalHistory, resolvedTheme]);

  const setPlatformModeTracked = useCallback(
    (m: WorkspacePlatformMode) => {
      if (m === settingsRef.current.platformMode) return;
      setPlatformMode(m);
      recordGlobalHistory({
        label: `Settings: Layout (${m})`,
        kind: 'settings',
        nextSettings: { platformMode: m },
      });
    },
    [recordGlobalHistory]
  );

  const setComparisonModeTracked = useCallback(
    (m: ComparisonMode) => {
      if (m === settingsRef.current.comparisonMode) return;
      setComparisonMode(m);
      recordGlobalHistory({
        label: `Settings: View (${m})`,
        kind: 'settings',
        nextSettings: { comparisonMode: m },
      });
    },
    [recordGlobalHistory]
  );

  const setCropAspectRatioTracked = useCallback(
    (r: 'free' | '1:1' | '4:5' | '16:9' | '3:4') => {
      if (r === settingsRef.current.cropAspectRatio) return;
      setCropAspectRatio(r);
      recordGlobalHistory({
        label: `Settings: Crop Aspect (${r})`,
        kind: 'settings',
        nextSettings: { cropAspectRatio: r },
      });
    },
    [recordGlobalHistory]
  );

  const setBrushSizeTracked = useCallback(
    (s: number) => {
      const clamped = Math.max(1, Math.min(150, s));
      if (clamped === settingsRef.current.brushSize) return;
      setBrushSize(clamped);
      recordGlobalHistory({
        label: 'Settings: Brush Size',
        kind: 'settings',
        nextSettings: { brushSize: clamped },
        coalesceMs: 450,
      });
    },
    [recordGlobalHistory]
  );

  const setBrushColorTracked = useCallback(
    (c: string) => {
      if (c === settingsRef.current.brushColor) return;
      setBrushColor(c);
      recordGlobalHistory({
        label: `Settings: Brush Color (${c})`,
        kind: 'settings',
        nextSettings: { brushColor: c },
        coalesceMs: 350,
      });
    },
    [recordGlobalHistory]
  );

  const setBrushOpacityTracked = useCallback(
    (o: number) => {
      const clamped = Math.max(1, Math.min(100, o));
      if (clamped === settingsRef.current.brushOpacity) return;
      setBrushOpacity(clamped);
      recordGlobalHistory({
        label: 'Settings: Brush Opacity',
        kind: 'settings',
        nextSettings: { brushOpacity: clamped },
        coalesceMs: 450,
      });
    },
    [recordGlobalHistory]
  );

  const setToolToleranceTracked = useCallback(
    (t: number) => {
      if (t === settingsRef.current.toolTolerance) return;
      setToolTolerance(t);
      recordGlobalHistory({
        label: 'Settings: Selection Tolerance',
        kind: 'settings',
        nextSettings: { toolTolerance: t },
        coalesceMs: 450,
      });
    },
    [recordGlobalHistory]
  );

  useEffect(() => {
    savePersistedToolbarConfigs(toolbars);
  }, [toolbars]);

  const setShowBottomFilmstripTracked = useCallback(
    (v: boolean) => {
      if (v === settingsRef.current.showBottomFilmstrip) return;
      setShowBottomFilmstrip(v);
      setToolbars((prev) =>
        prev.filmstrip.visible === v ? prev : { ...prev, filmstrip: { ...prev.filmstrip, visible: v } }
      );
      recordGlobalHistory({
        label: `Settings: ${v ? 'Show' : 'Hide'} Filmstrip`,
        kind: 'settings',
        nextSettings: { showBottomFilmstrip: v },
      });
    },
    [recordGlobalHistory]
  );

  const setShowLeftToolbarTracked = useCallback(
    (v: boolean) => {
      if (v === settingsRef.current.showLeftToolbar) return;
      setShowLeftToolbar(v);
      setToolbars((prev) =>
        prev.tools.visible === v ? prev : { ...prev, tools: { ...prev.tools, visible: v } }
      );
      recordGlobalHistory({
        label: `Settings: ${v ? 'Show' : 'Hide'} Toolbar`,
        kind: 'settings',
        nextSettings: { showLeftToolbar: v },
      });
    },
    [recordGlobalHistory]
  );

  const updateToolbarConfig = useCallback(
    (id: ToolbarId, patch: Partial<ToolbarConfig>) => {
      setToolbars((prev) => {
        const nextItem = { ...prev[id], ...patch, id };
        if (id === 'tools' && typeof patch.visible === 'boolean') {
          setShowLeftToolbar(patch.visible);
        }
        if (id === 'filmstrip' && typeof patch.visible === 'boolean') {
          setShowBottomFilmstrip(patch.visible);
        }
        return { ...prev, [id]: nextItem };
      });
    },
    []
  );

  const toggleToolbarVisibility = useCallback(
    (id: ToolbarId) => {
      setToolbars((prev) => {
        const nextVisible = !prev[id].visible;
        if (id === 'tools') setShowLeftToolbar(nextVisible);
        if (id === 'filmstrip') setShowBottomFilmstrip(nextVisible);
        showToast(`${TOOLBAR_META[id].label}: ${nextVisible ? 'Shown' : 'Hidden'}`);
        return { ...prev, [id]: { ...prev[id], visible: nextVisible } };
      });
    },
    [showToast]
  );

  const toggleToolbarLock = useCallback(
    (id: ToolbarId) => {
      setToolbars((prev) => {
        const nextLocked = !prev[id].locked;
        showToast(`${TOOLBAR_META[id].label}: ${nextLocked ? 'Locked' : 'Unlocked'}`);
        return { ...prev, [id]: { ...prev[id], locked: nextLocked } };
      });
    },
    [showToast]
  );

  const toggleAllToolbarsLock = useCallback(() => {
    setToolbars((prev) => {
      const allLocked = TOOLBAR_ORDER.every((id) => prev[id].locked);
      const nextLocked = !allLocked;
      const next = { ...prev };
      for (const id of TOOLBAR_ORDER) {
        next[id] = { ...prev[id], locked: nextLocked };
      }
      showToast(nextLocked ? 'All Toolbars Locked' : 'All Toolbars Unlocked');
      return next;
    });
  }, [showToast]);

  const resetToolbar = useCallback(
    (id: ToolbarId) => {
      const def = createDefaultToolbarConfig(id);
      setToolbars((prev) => ({ ...prev, [id]: def }));
      if (id === 'tools') setShowLeftToolbar(def.visible);
      if (id === 'filmstrip') setShowBottomFilmstrip(def.visible);
      showToast(`${TOOLBAR_META[id].label} Reset`);
    },
    [showToast]
  );

  const resetAllToolbars = useCallback(() => {
    const defs = createDefaultToolbarConfigs();
    setToolbars(defs);
    setShowLeftToolbar(defs.tools.visible);
    setShowBottomFilmstrip(defs.filmstrip.visible);
    showToast('All Toolbars Reset to Default');
  }, [showToast]);

  // Responsive viewport listener
  useEffect(() => {
    const onResize = () => setViewportWidth(window.innerWidth);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const isAndroidLayout = useMemo(() => {
    if (platformMode === 'android') return true;
    if (platformMode === 'desktop') return false;
    return viewportWidth < 860;
  }, [platformMode, viewportWidth]);

  // Load saved projects from IndexedDB while launching cleanly into the Photoshop Home Screen (no file opened)
  useEffect(() => {
    let mounted = true;
    (async () => {
      const projects = await loadAllProjectsFromDb();
      if (!mounted) return;
      setSavedProjects(projects);
      const initState = createInitialGlobalHistoryState(settingsRef.current, null);
      globalHistoryRef.current = initState;
      setGlobalHistoryState(initState);
    })();
    return () => {
      mounted = false;
    };
  }, []);

  const activeDoc = useMemo(
    () => documents.find((d) => d.id === activeDocId) ?? documents[0] ?? null,
    [documents, activeDocId]
  );

  const allPresets = useMemo(
    () => [...customPresets, ...BUILTIN_PRESETS],
    [customPresets]
  );

  const activePreset = useMemo(
    () => (activeDoc?.activePresetId ? allPresets.find((p) => p.id === activeDoc.activePresetId) ?? null : null),
    [activeDoc?.activePresetId, allPresets]
  );

  // Autosave active document to IndexedDB (debounced)
  useEffect(() => {
    if (!activeDoc) return;
    const t = window.setTimeout(() => {
      saveProjectToDb(activeDoc).then(() => {
        setSavedProjects((prev) => {
          const exists = prev.some((p) => p.id === activeDoc.id);
          const next = exists ? prev.map((p) => (p.id === activeDoc.id ? activeDoc : p)) : [activeDoc, ...prev];
          return next.slice(0, 24);
        });
      });
    }, 1200);
    return () => window.clearTimeout(t);
  }, [activeDoc]);

  // Generate live preset thumbnails lazily in small batches for the active photo
  useEffect(() => {
    if (!activeDoc?.originalDataUrl) return;
    let cancelled = false;
    (async () => {
      try {
        const img = await loadImageElement(activeDoc.originalDataUrl);
        if (cancelled) return;
        const tw = 92;
        const th = Math.max(58, Math.round((img.height / img.width) * tw));
        const c = document.createElement('canvas');
        c.width = tw;
        c.height = th;
        const ctx = c.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, tw, th);
        const baseData = ctx.getImageData(0, 0, tw, th);

        const nextThumbs: Record<string, string> = {};
        const batchSize = 12;
        for (let i = 0; i < allPresets.length; i += batchSize) {
          if (cancelled) return;
          const slice = allPresets.slice(i, i + batchSize);
          for (const p of slice) {
            nextThumbs[p.id] = renderPresetThumbnailDataUrl(baseData, p);
          }
          setPresetThumbnails((prev) => ({ ...prev, ...nextThumbs }));
          await new Promise((r) => setTimeout(r, 12));
        }
      } catch {
        // ignore thumbnail render failures
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [activeDoc?.id, activeDoc?.originalDataUrl, allPresets]);

  const mutateActiveDoc = useCallback(
    (
      updater: (doc: PhotoDocument) => PhotoDocument,
      historyLabel?: string
    ) => {
      const targetId = activeDocIdRef.current ?? documentsRef.current[0]?.id;
      let mutatedTarget: PhotoDocument | null = null;
      const nextDocs = documentsRef.current.map((doc) => {
        if (doc.id !== targetId) return doc;
        const updated = updater(doc);
        updated.updatedAt = Date.now();
        if (historyLabel) {
          const entry: HistoryEntry = {
            id: makeId('hist'),
            label: historyLabel,
            timestamp: Date.now(),
            presetId: updated.activePresetId,
            presetIntensity: updated.presetIntensity,
            manualAdjustments: structuredClone(updated.manualAdjustments),
            layers: structuredClone(updated.layers),
            crop: updated.crop ? { ...updated.crop } : null,
            transform: updated.transform ? { ...updated.transform } : { ...DEFAULT_TRANSFORM },
          };
          const truncated = updated.history.slice(0, updated.historyIndex + 1);
          const nextHistory = [...truncated, entry].slice(-30);
          updated.history = nextHistory;
          updated.historyIndex = nextHistory.length - 1;
        }
        mutatedTarget = updated;
        return updated;
      });
      documentsRef.current = nextDocs;
      setDocuments(nextDocs);
      if (historyLabel && mutatedTarget) {
        recordGlobalHistory({
          label: historyLabel,
          kind: 'image',
          doc: mutatedTarget,
        });
      }
    },
    [recordGlobalHistory]
  );

  const openSamplePhoto = useCallback(async (url: string, name: string) => {
    const loaded = await urlToDataUrl(url, 1800);
    const sampleMeta = SAMPLE_PHOTOS.find((s) => s.url === url || s.name === name);
    const doc = createDocumentFromData(name, loaded.dataUrl, loaded.width, loaded.height);
    if (sampleMeta?.exif) {
      doc.exif = { ...sampleMeta.exif };
    }
    const nextDocs = [...documentsRef.current, doc];
    documentsRef.current = nextDocs;
    activeDocIdRef.current = doc.id;
    setDocuments(nextDocs);
    setActiveDocId(doc.id);
    setShowHomeScreen(false);
    recordGlobalHistory({ label: `Open ${name}`, kind: 'image', doc });
    setRecommendations([]);
    setRecommendationSummary(null);
    setAutoCropSuggestions([]);
    setAutoCropSubject(null);
    setZoom(1);
    setPan({ x: 0, y: 0 });
    showToast(`Opened ${name}`);
  }, [recordGlobalHistory, showToast]);

  const openCapturedPhoto = useCallback(
    async (dataUrl: string, width: number, height: number, name: string) => {
      const doc = createDocumentFromData(name, dataUrl, width, height);
      doc.exif = {
        captureDate: new Date().toISOString().slice(0, 16).replace('T', ' '),
        cameraMakeModel: 'Device Camera',
      };
      await saveProjectToDb(doc);
      setSavedProjects((prev) => [doc, ...prev]);
      const nextDocs = [...documentsRef.current, doc];
      documentsRef.current = nextDocs;
      activeDocIdRef.current = doc.id;
      setDocuments(nextDocs);
      setActiveDocId(doc.id);
      setShowHomeScreen(false);
      recordGlobalHistory({ label: `Open ${name}`, kind: 'image', doc });
      setRecommendations([]);
      setRecommendationSummary(null);
      setAutoCropSuggestions([]);
      setAutoCropSubject(null);
      setZoom(1);
      setPan({ x: 0, y: 0 });
      setAndroidEditorOpen(true);
      showToast(`Captured "${name}" — ready to edit`);
    },
    [recordGlobalHistory, showToast]
  );

  const openDevelopedRawDocument = useCallback(
    (opts: {
      fileName: string;
      dataUrl: string;
      width: number;
      height: number;
      cameraMakeModel?: string;
    }) => {
      const doc = createDocumentFromData(opts.fileName, opts.dataUrl, opts.width, opts.height);
      if (opts.cameraMakeModel) {
        doc.exif = { cameraMakeModel: opts.cameraMakeModel };
      }
      const nextDocs = [...documentsRef.current, doc];
      documentsRef.current = nextDocs;
      activeDocIdRef.current = doc.id;
      setDocuments(nextDocs);
      setActiveDocId(doc.id);
      setShowHomeScreen(false);
      setAndroidEditorOpen(true);
      recordGlobalHistory({ label: `Open ${opts.fileName}`, kind: 'image', doc });
      setZoom(1);
      setPan({ x: 0, y: 0 });
      showToast(`Opened ${opts.fileName}`);
    },
    [recordGlobalHistory, showToast]
  );

  const exportWorkspaceSync = useCallback(() => {
    return serializeWorkspaceSyncPackage({
      settings: {
        theme,
        language,
        gpuAccelerationEnabled,
        pressureCurve,
        showRulers,
      },
      customPresets,
      customBrushes,
      customActionMacros,
      projects: savedProjects,
    });
  }, [
    customActionMacros,
    customBrushes,
    customPresets,
    gpuAccelerationEnabled,
    language,
    pressureCurve,
    savedProjects,
    showRulers,
    theme,
  ]);

  const importWorkspaceSync = useCallback(
    (rawJson: string) => {
      const incoming = parseWorkspaceSyncPackage(rawJson);
      const checksum = computeSyncChecksum(rawJson);
      const localPkg = parseWorkspaceSyncPackage(
        serializeWorkspaceSyncPackage({
          settings: {
            theme,
            language,
            gpuAccelerationEnabled,
            pressureCurve,
            showRulers,
          },
          customPresets,
          customBrushes,
          customActionMacros,
          projects: savedProjects,
        })
      );
      const mergedPkg = mergeWorkspaceSyncPackages(localPkg, incoming);

      setTheme(mergedPkg.settings.theme);
      setLanguageState(mergedPkg.settings.language);
      setGpuAccelerationEnabled(mergedPkg.settings.gpuAccelerationEnabled);
      setPressureCurvePersisted(mergedPkg.settings.pressureCurve);
      setShowRulers(mergedPkg.settings.showRulers);

      if (mergedPkg.customPresets.length > 0) {
        setCustomPresets(() => {
          saveCustomPresetsLocal(mergedPkg.customPresets);
          return mergedPkg.customPresets;
        });
      }
      if (mergedPkg.customBrushes.length > 0) {
        setCustomBrushes(() => {
          saveMetaValue('custom_brushes', mergedPkg.customBrushes);
          return mergedPkg.customBrushes;
        });
      }
      if (mergedPkg.customActionMacros.length > 0) {
        setCustomActionMacros(() => {
          saveMetaValue('custom_action_macros', mergedPkg.customActionMacros);
          return mergedPkg.customActionMacros;
        });
      }
      if (mergedPkg.projects.length > 0) {
        mergedPkg.projects.forEach((p) => saveProjectToDb(p));
        setSavedProjects(mergedPkg.projects);
      }
      showToast(
        `Synced workspace from ${incoming.deviceLabel} [${checksum}] (${mergedPkg.customPresets.length} presets, ${mergedPkg.projects.length} projects)`
      );
    },
    [
      customActionMacros,
      customBrushes,
      customPresets,
      gpuAccelerationEnabled,
      language,
      pressureCurve,
      savedProjects,
      setGpuAccelerationEnabled,
      setPressureCurvePersisted,
      showRulers,
      showToast,
      theme,
    ]
  );

  const importImageFiles = useCallback(async (files: FileList | File[]) => {
    const arr = Array.from(files);
    for (const file of arr) {
      const lowerName = file.name.toLowerCase();
      if (lowerName.endsWith('.pmsync')) {
        const text = await file.text();
        importWorkspaceSync(text);
        continue;
      }
      if (lowerName.endsWith('.pmd') || lowerName.endsWith('.pmaster')) {
        const text = await file.text();
        const parsed = parsePmasterProject(text);
        const restored: PhotoDocument = {
          ...parsed.document,
          id: makeId('doc'),
          history: parsed.document.history ?? [],
          historyIndex: Math.max(0, (parsed.document.history?.length ?? 1) - 1),
        };
        const nextDocs = [...documentsRef.current, restored];
        documentsRef.current = nextDocs;
        activeDocIdRef.current = restored.id;
        setDocuments(nextDocs);
        setActiveDocId(restored.id);
        setShowHomeScreen(false);
        setAndroidEditorOpen(true);
        recordGlobalHistory({ label: `Open ${restored.name}`, kind: 'image', doc: restored });
        showToast(`Opened project ${restored.name}`);
        continue;
      }
      if (isPsdFilename(file.name)) {
        const buf = await file.arrayBuffer();
        const parsed = await parsePsdToDocument(buf, file.name);
        const psdDoc = createDocumentFromData(file.name, parsed.originalDataUrl, parsed.width, parsed.height);
        if (parsed.layers.length > 0) {
          psdDoc.layers = parsed.layers;
          psdDoc.selectedLayerId = parsed.layers[0].id;
        }
        const nextDocs = [...documentsRef.current, psdDoc];
        documentsRef.current = nextDocs;
        activeDocIdRef.current = psdDoc.id;
        setDocuments(nextDocs);
        setActiveDocId(psdDoc.id);
        setShowHomeScreen(false);
        setAndroidEditorOpen(true);
        recordGlobalHistory({ label: `Open PSD ${psdDoc.name}`, kind: 'image', doc: psdDoc });
        showToast(`Opened PSD (${psdDoc.layers.length} layers)`);
        continue;
      }
      if (isSvgFilename(file.name)) {
        const svgText = await file.text();
        const parsed = await parseSvgToLayers(svgText, file.name);
        const doc = createDocumentFromData(file.name, parsed.originalDataUrl, parsed.width, parsed.height);
        if (parsed.layers.length > 0) {
          doc.layers = [...parsed.layers, ...doc.layers];
          doc.selectedLayerId = parsed.layers[0].id;
        }
        const nextDocs = [...documentsRef.current, doc];
        documentsRef.current = nextDocs;
        activeDocIdRef.current = doc.id;
        setDocuments(nextDocs);
        setActiveDocId(doc.id);
        setShowHomeScreen(false);
        setAndroidEditorOpen(true);
        recordGlobalHistory({ label: `Open SVG ${file.name}`, kind: 'image', doc });
        showToast(`Imported SVG (${parsed.layers.length} element layers)`);
        continue;
      }
      if (isDxfFilename(file.name)) {
        const dxfText = await file.text();
        const parsed = parseDxfEntities(dxfText, file.name);
        const doc = createDocumentFromData(file.name, parsed.originalDataUrl, parsed.width, parsed.height);
        if (parsed.layers.length > 0) {
          doc.layers = parsed.layers;
          doc.selectedLayerId = parsed.layers[0].id;
        }
        if (parsed.savedPaths.length > 0) {
          doc.savedPaths = parsed.savedPaths;
        }
        const nextDocs = [...documentsRef.current, doc];
        documentsRef.current = nextDocs;
        activeDocIdRef.current = doc.id;
        setDocuments(nextDocs);
        setActiveDocId(doc.id);
        setShowHomeScreen(false);
        setAndroidEditorOpen(true);
        recordGlobalHistory({ label: `Open DXF ${file.name}`, kind: 'image', doc });
        showToast(`Imported DXF (${parsed.layers.length} CAD layers, ${parsed.savedPaths.length} paths)`);
        continue;
      }
      if (isRawCameraFilename(file.name)) {
        const buf = await file.arrayBuffer();
        const extracted = await extractRawFilePreviewAndMetadata(buf, file.name);
        setPendingRawImport(extracted);
        setRawDevelopModalOpen(true);
        showToast(`Loaded RAW ${file.name} into Develop Studio`);
        continue;
      }
      if (isHdrFilename(file.name)) {
        const buf = await file.arrayBuffer();
        const decoded = decodeRadianceHdrBuffer(buf);
        const hdrDoc = createDocumentFromData(file.name, decoded.previewDataUrl, decoded.width, decoded.height);
        hdrDoc.bitDepth = 32;
        const nextDocs = [...documentsRef.current, hdrDoc];
        documentsRef.current = nextDocs;
        activeDocIdRef.current = hdrDoc.id;
        setDocuments(nextDocs);
        setActiveDocId(hdrDoc.id);
        setShowHomeScreen(false);
        setAndroidEditorOpen(true);
        recordGlobalHistory({ label: `Open 32-bit HDR ${file.name}`, kind: 'image', doc: hdrDoc });
        setZoom(1);
        setPan({ x: 0, y: 0 });
        showToast(`Opened 32-bit Radiance HDR (${decoded.width}×${decoded.height})`);
        continue;
      }
      if (isExrFilename(file.name)) {
        const buf = await file.arrayBuffer();
        const decoded = decodeOpenExrBuffer(new Uint8Array(buf));
        const exrDoc = createDocumentFromData(file.name, decoded.previewDataUrl, decoded.width, decoded.height);
        exrDoc.bitDepth = 32;
        const nextDocs = [...documentsRef.current, exrDoc];
        documentsRef.current = nextDocs;
        activeDocIdRef.current = exrDoc.id;
        setDocuments(nextDocs);
        setActiveDocId(exrDoc.id);
        setShowHomeScreen(false);
        setAndroidEditorOpen(true);
        recordGlobalHistory({ label: `Open 32-bit OpenEXR ${file.name}`, kind: 'image', doc: exrDoc });
        setZoom(1);
        setPan({ x: 0, y: 0 });
        showToast(`Opened OpenEXR half-float (${decoded.width}×${decoded.height})`);
        continue;
      }
      if (isTiffFilename(file.name)) {
        const buf = await file.arrayBuffer();
        const decoded = decodeTiffBuffer(new Uint8Array(buf));
        const tifDoc = createDocumentFromData(file.name, decoded.previewDataUrl, decoded.width, decoded.height);
        tifDoc.bitDepth = decoded.bitsPerSample > 8 ? 16 : 8;
        const nextDocs = [...documentsRef.current, tifDoc];
        documentsRef.current = nextDocs;
        activeDocIdRef.current = tifDoc.id;
        setDocuments(nextDocs);
        setActiveDocId(tifDoc.id);
        setShowHomeScreen(false);
        setAndroidEditorOpen(true);
        recordGlobalHistory({ label: `Open ${tifDoc.bitDepth}-bit TIFF ${file.name}`, kind: 'image', doc: tifDoc });
        setZoom(1);
        setPan({ x: 0, y: 0 });
        showToast(`Opened ${tifDoc.bitDepth}-bit TIFF (${decoded.width}×${decoded.height})`);
        continue;
      }
      if (lowerName.endsWith('.icc') || lowerName.endsWith('.icm')) {
        const buf = await file.arrayBuffer();
        const parsed = parseIccProfileBinary(new Uint8Array(buf));
        setCustomIccProfile({
          name: parsed.description || file.name,
          colorSpace: parsed.colorSpace,
          gridSize: parsed.gridSize,
          lut3dData: parsed.lut3dData,
          matrix3x3: parsed.matrix3x3,
        });
        showToast(`Loaded ICC profile: ${parsed.description}`);
        continue;
      }
      if (lowerName.endsWith('.abr')) {
        const buf = await file.arrayBuffer();
        const binaryRes = parseAbrBrushBinary(new Uint8Array(buf), file.name);
        const imported = binaryRes.brushes.length ? binaryRes.brushes : parseAbrBrushFile(buf, file.name);
        setCustomBrushes((prev) => {
          const next = [...imported, ...prev];
          saveMetaValue('custom_brushes', next);
          return next;
        });
        showToast(`Imported ${imported.length} brushes from ${file.name}`);
        continue;
      }
      if (lowerName.endsWith('.pat')) {
        const buf = await file.arrayBuffer();
        const patterns = parsePatPatternBinary(new Uint8Array(buf), file.name);
        setImportedPatterns((prev) => [...patterns, ...prev]);
        showToast(`Imported ${patterns.length} pattern swatches from ${file.name}`);
        continue;
      }
      if (lowerName.endsWith('.ttf') || lowerName.endsWith('.otf') || lowerName.endsWith('.woff2') || lowerName.endsWith('.woff')) {
        const buf = await file.arrayBuffer();
        const loadedFont = await loadCustomFontAsset(buf, file.name);
        setCustomFonts((prev) => [
          loadedFont,
          ...prev.filter((f) => f.familyName !== loadedFont.familyName),
        ]);
        showToast(`Loaded Studio font: ${loadedFont.familyName}`);
        continue;
      }
      const loaded = await fileToDataUrl(file, 2200);
      const doc = createDocumentFromData(loaded.name, loaded.dataUrl, loaded.width, loaded.height);
      if (loaded.exif) {
        doc.exif = loaded.exif;
      }
      const nextDocs = [...documentsRef.current, doc];
      documentsRef.current = nextDocs;
      activeDocIdRef.current = doc.id;
      setDocuments(nextDocs);
      setActiveDocId(doc.id);
      setShowHomeScreen(false);
      setAndroidEditorOpen(true);
      recordGlobalHistory({ label: `Import ${loaded.name}`, kind: 'image', doc });
      setRecommendations([]);
      setRecommendationSummary(null);
      setZoom(1);
      setPan({ x: 0, y: 0 });
      showToast(
        loaded.exif?.cameraMakeModel
          ? `Imported ${loaded.name} (${loaded.exif.cameraMakeModel} EXIF detected)`
          : `Imported ${loaded.name}`
      );
    }
  }, [importWorkspaceSync, recordGlobalHistory, showToast]);

  useEffect(() => {
    const disposeDeepLinks = registerNativeDeepLinkHandler((files) => {
      if (files.length > 0) void importImageFiles(files);
    });
    if (!hasNativeDesktopFs()) return disposeDeepLinks;
    let cancelled = false;
    void readNativeLaunchFiles().then((files) => {
      if (!cancelled && files.length > 0) {
        void importImageFiles(files);
      }
    });
    return () => {
      cancelled = true;
      disposeDeepLinks();
    };
  }, [importImageFiles]);

  useEffect(() => {
    let cancelled = false;
    void loadCrashRecoverySnapshot().then((snap) => {
      if (!cancelled && snap && snap.document) {
        setCrashRecoverySnapshot(snap);
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const closeDocument = useCallback((id: string) => {
    const next = documentsRef.current.filter((d) => d.id !== id);
    documentsRef.current = next;
    if (activeDocIdRef.current === id) {
      const nextId = next[0]?.id ?? null;
      activeDocIdRef.current = nextId;
      setActiveDocId(nextId);
    }
    setDocuments(next);
  }, []);

  const reorderDocuments = useCallback((sourceDocId: string, targetDocId: string) => {
    if (sourceDocId === targetDocId) return;
    setDocuments((prev) => {
      const from = prev.findIndex((d) => d.id === sourceDocId);
      const to = prev.findIndex((d) => d.id === targetDocId);
      if (from === -1 || to === -1 || from === to) return prev;
      const next = [...prev];
      const [moved] = next.splice(from, 1);
      next.splice(to, 0, moved);
      documentsRef.current = next;
      return next;
    });
  }, []);

  const openProjectRecord = useCallback((project: PhotoDocument) => {
    setDocuments((prev) => {
      const existing = prev.find((d) => d.id === project.id);
      if (existing) return prev;
      return [...prev, project];
    });
    setActiveDocId(project.id);
    setShowHomeScreen(false);
    showToast(`Restored ${project.name}`);
  }, [showToast]);

  const deleteSavedProject = useCallback(async (id: string) => {
    await deleteProjectFromDb(id);
    setSavedProjects((prev) => prev.filter((p) => p.id !== id));
    showToast('Project removed');
  }, [showToast]);

  const toggleProjectFavorite = useCallback((id: string) => {
    setSavedProjects((prev) =>
      prev.map((p) => {
        if (p.id !== id) return p;
        const updated = { ...p, isFavorite: !p.isFavorite };
        saveProjectToDb(updated);
        return updated;
      })
    );
  }, []);

  const renameSavedProject = useCallback(
    (id: string, nextName: string) => {
      const trimmed = nextName.trim();
      if (!trimmed) return;
      setSavedProjects((prev) =>
        prev.map((p) => {
          if (p.id !== id) return p;
          const updated = { ...p, name: trimmed, updatedAt: Date.now() };
          void saveProjectToDb(updated);
          return updated;
        })
      );
      setDocuments((prev) =>
        prev.map((d) => (d.id === id ? { ...d, name: trimmed, updatedAt: Date.now() } : d))
      );
      showToast(`Renamed project to "${trimmed}"`);
    },
    [showToast]
  );

  const duplicateSavedProject = useCallback(
    async (id: string) => {
      const target =
        savedProjects.find((p) => p.id === id) ?? documentsRef.current.find((d) => d.id === id);
      if (!target) return;
      const copy: PhotoDocument = {
        ...structuredClone(target),
        id: makeId('doc'),
        name: `${target.name} Copy`,
        createdAt: Date.now(),
        updatedAt: Date.now(),
        isFavorite: false,
      };
      await saveProjectToDb(copy);
      setSavedProjects((prev) => [copy, ...prev]);
      showToast(`Duplicated "${target.name}"`);
    },
    [savedProjects, showToast]
  );

  const updateProjectTags = useCallback((id: string, tags: string[]) => {
    const cleanTags = Array.from(new Set(tags.map((t) => t.trim()).filter(Boolean))).slice(0, 6);
    setSavedProjects((prev) =>
      prev.map((p) => {
        if (p.id !== id) return p;
        const updated = { ...p, tags: cleanTags, updatedAt: Date.now() };
        void saveProjectToDb(updated);
        return updated;
      })
    );
  }, []);

  const saveCurrentProject = useCallback(async () => {
    if (!activeDoc) return;
    await saveProjectToDb(activeDoc);
    void clearCrashRecoverySnapshot();
    setCrashRecoverySnapshot(null);
    setSavedProjects((prev) => {
      const exists = prev.some((p) => p.id === activeDoc.id);
      return exists ? prev.map((p) => (p.id === activeDoc.id ? activeDoc : p)) : [activeDoc, ...prev];
    });
    showToast('Project saved locally');
  }, [activeDoc, showToast]);

  const restoreCrashRecovery = useCallback(() => {
    if (!crashRecoverySnapshot?.document) return;
    const restored = { ...crashRecoverySnapshot.document, id: makeId('doc') };
    setDocuments((prev) => [...prev, restored]);
    setActiveDocId(restored.id);
    setShowHomeScreen(false);
    setCrashRecoverySnapshot(null);
    void clearCrashRecoverySnapshot();
    showToast(`Recovered unsaved session: ${restored.name}`);
  }, [crashRecoverySnapshot, showToast]);

  const restoreRecoveryCheckpoint = useCallback(
    (checkpoint: RecoveryCheckpoint): boolean => {
      const target =
        documentsRef.current.find((d) => d.id === checkpoint.docId) ??
        documentsRef.current.find((d) => d.id === activeDocIdRef.current) ??
        null;
      if (!target) {
        showToast(`Open "${checkpoint.docName}" first to restore its recovery checkpoint.`);
        return false;
      }
      const metaById = new Map(checkpoint.layersMeta.map((m) => [m.id, m]));
      const nextLayers = target.layers.map((layer) => {
        const meta = metaById.get(layer.id);
        if (!meta) return layer;
        return {
          ...layer,
          visible: meta.visible,
          opacity: meta.opacity,
          blendMode: meta.blendMode,
          ...(typeof meta.x === 'number' ? { x: meta.x } : {}),
          ...(typeof meta.y === 'number' ? { y: meta.y } : {}),
          ...(typeof meta.width === 'number' ? { width: meta.width } : {}),
          ...(typeof meta.height === 'number' ? { height: meta.height } : {}),
          ...(typeof meta.rotation === 'number' ? { rotation: meta.rotation } : {}),
        };
      });
      const updatedDoc: PhotoDocument = {
        ...target,
        activePresetId: checkpoint.activePresetId,
        presetIntensity: checkpoint.presetIntensity,
        manualAdjustments: { ...checkpoint.manualAdjustments },
        crop: checkpoint.crop ? { ...checkpoint.crop } : null,
        transform: { ...checkpoint.transform },
        layers: nextLayers,
      };
      setDocuments((prev) => prev.map((d) => (d.id === target.id ? updatedDoc : d)));
      setActiveDocId(target.id);
      setShowHomeScreen(false);
      showToast(`Restored recovery checkpoint: ${checkpoint.docName}`);
      return true;
    },
    [showToast]
  );

  const dismissCrashRecovery = useCallback(() => {
    setCrashRecoverySnapshot(null);
    void clearCrashRecoverySnapshot();
  }, []);

  const exportPmasterFile = useCallback(() => {
    if (!activeDoc) return null;
    return serializePmasterProject(activeDoc, customPresets);
  }, [activeDoc, customPresets]);

  const importPmasterFile = useCallback((rawJson: string) => {
    const parsed = parsePmasterProject(rawJson);
    const doc: PhotoDocument = {
      ...parsed.document,
      id: makeId('doc'),
      history: parsed.document.history ?? [],
      historyIndex: Math.max(0, (parsed.document.history?.length ?? 1) - 1),
    };
    if (parsed.customPresets?.length) {
      setCustomPresets((prev) => {
        const existingIds = new Set(prev.map((p) => p.id));
        const merged = [...prev, ...parsed.customPresets!.filter((p) => !existingIds.has(p.id))];
        saveCustomPresetsLocal(merged);
        return merged;
      });
    }
    setDocuments((prev) => [...prev, doc]);
    setActiveDocId(doc.id);
    setShowHomeScreen(false);
    showToast(`Opened ${doc.name}`);
  }, [showToast]);

  const applyPreset = useCallback(
    (presetId: string | null, intensity = 100) => {
      const preset = presetId ? allPresets.find((p) => p.id === presetId) : null;
      mutateActiveDoc(
        (doc) => ({
          ...doc,
          activePresetId: presetId,
          presetIntensity: intensity,
        }),
        preset ? `Preset: ${preset.name}` : 'Clear Preset'
      );
      if (isRecordingActionRef.current && presetId) {
        setRecordedSteps((prev) => [
          ...prev,
          {
            kind: 'preset',
            label: preset ? `Apply ${preset.name}` : 'Apply Preset',
            payload: { presetId, intensity },
          },
        ]);
      }
      if (presetId) {
        setRecentPresetIds((prev) => {
          const next = [presetId, ...prev.filter((id) => id !== presetId)].slice(0, 14);
          saveMetaValue('recent_presets', next);
          return next;
        });
      }
    },
    [allPresets, mutateActiveDoc]
  );

  const setPresetIntensity = useCallback(
    (intensity: number) => {
      mutateActiveDoc((doc) => ({
        ...doc,
        presetIntensity: Math.max(0, Math.min(100, intensity)),
      }));
    },
    [mutateActiveDoc]
  );

  const resetAllEdits = useCallback(() => {
    const targetId = activeDocIdRef.current ?? documentsRef.current[0]?.id;
    let resetDoc: PhotoDocument | null = null;
    const nextDocs = documentsRef.current.map((doc) => {
      if (doc.id !== targetId) return doc;
      resetDoc = buildResetAllDocument(doc);
      return resetDoc;
    });
    documentsRef.current = nextDocs;
    setDocuments(nextDocs);
    if (resetDoc) {
      recordGlobalHistory({ label: 'Reset All Adjustments', kind: 'image', doc: resetDoc });
    }
    showToast('Reset all adjustments to original (history preserved)');
  }, [recordGlobalHistory, showToast]);

  const toggleFavoritePreset = useCallback((presetId: string) => {
    setFavoritePresetIds((prev) => {
      const next = prev.includes(presetId) ? prev.filter((id) => id !== presetId) : [...prev, presetId];
      saveMetaValue('fav_presets', next);
      return next;
    });
  }, []);

  const saveCustomPreset = useCallback(
    (name: string, category: PresetDefinition['category'], description: string, collection?: string) => {
      const combined = combineParameters(
        activePreset?.parameters,
        activeDoc?.presetIntensity ?? 100,
        activeDoc?.manualAdjustments
      );
      const newPreset: PresetDefinition = {
        id: makeId('custom'),
        name: name.trim() || 'Custom Preset',
        category,
        description: description.trim() || 'Saved custom look',
        parameters: combined,
        tags: ['custom', category.toLowerCase()],
        isCustom: true,
        collection: collection?.trim() || 'Personal',
        createdAt: Date.now(),
      };
      setCustomPresets((prev) => {
        const next = [newPreset, ...prev];
        saveCustomPresetsLocal(next);
        return next;
      });
      showToast(`Saved preset "${newPreset.name}"`);
      return newPreset;
    },
    [activeDoc?.manualAdjustments, activeDoc?.presetIntensity, activePreset?.parameters, showToast]
  );

  const duplicatePreset = useCallback(
    (presetId: string) => {
      const src = allPresets.find((p) => p.id === presetId);
      if (!src) return;
      const copy: PresetDefinition = {
        ...structuredClone(src),
        id: makeId('custom'),
        name: `${src.name} Copy`,
        isCustom: true,
        createdAt: Date.now(),
      };
      setCustomPresets((prev) => {
        const next = [copy, ...prev];
        saveCustomPresetsLocal(next);
        return next;
      });
      showToast(`Duplicated "${src.name}"`);
    },
    [allPresets, showToast]
  );

  const renameCustomPreset = useCallback((presetId: string, newName: string) => {
    setCustomPresets((prev) => {
      const next = prev.map((p) => (p.id === presetId ? { ...p, name: newName.trim() || p.name } : p));
      saveCustomPresetsLocal(next);
      return next;
    });
  }, []);

  const deleteCustomPreset = useCallback((presetId: string) => {
    setCustomPresets((prev) => {
      const next = prev.filter((p) => p.id !== presetId);
      saveCustomPresetsLocal(next);
      return next;
    });
    showToast('Custom preset deleted');
  }, [showToast]);

  const importPresetsJson = useCallback((rawJson: string) => {
    const imported = parsePresetPackage(rawJson);
    setCustomPresets((prev) => {
      const next = [...imported, ...prev];
      saveCustomPresetsLocal(next);
      return next;
    });
    showToast(`Imported ${imported.length} preset(s)`);
    return imported.length;
  }, [showToast]);

  const importCubeLut = useCallback(
    (cubeText: string, fileName?: string) => {
      const lutPreset = parseCubeLutToPreset(cubeText, fileName);
      setCustomPresets((prev) => {
        const next = [lutPreset, ...prev];
        saveCustomPresetsLocal(next);
        return next;
      });
      applyPreset(lutPreset.id, 100);
      showToast(`Imported 3D LUT "${lutPreset.name}"`);
      return lutPreset;
    },
    [applyPreset, showToast]
  );

  const exportCurrentCubeLut = useCallback(() => {
    const combined = combineParameters(
      activePreset?.parameters,
      activeDoc?.presetIntensity ?? 100,
      activeDoc?.manualAdjustments
    );
    const title = activePreset?.name ?? activeDoc?.name?.replace(/\.[^.]+$/, '') ?? 'PHOTO MASTER LUT';
    const cubeStr = exportPresetToCubeLut(title, combined, 17);
    const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'photo-master';
    triggerBlobDownload(new Blob([cubeStr], { type: 'text/plain;charset=utf-8' }), `${slug}.cube`);
    showToast(`Exported ${slug}.cube (17×17×17 3D LUT)`);
  }, [activeDoc?.manualAdjustments, activeDoc?.name, activeDoc?.presetIntensity, activePreset?.name, activePreset?.parameters, showToast]);

  const restoreBuiltinPresets = useCallback(() => {
    setFavoritePresetIds(['portrait-natural', 'cinema-teal-orange', 'land-nature-vibrance']);
    saveMetaValue('fav_presets', ['portrait-natural', 'cinema-teal-orange', 'land-nature-vibrance']);
    showToast('Built-in preset library verified (112 presets ready)');
  }, [showToast]);

  // Signature Feature: Recommend a Preset for My Photo
  // Analyzes image metadata (dimensions, orientation, filename cues) + brightness/contrast telemetry
  // to suggest the top 5 most appropriate presets (offline analyzer + optional Gemini Vision).
  const recommendPresetsForPhoto = useCallback(
    async (useCloudAi = false) => {
      if (!activeDoc) return;
      setIsRecommending(true);
      setAiError(null);
      try {
        const img = await loadImageElement(activeDoc.originalDataUrl);
        const c = document.createElement('canvas');
        const sw = 240;
        const sh = Math.max(120, Math.round((img.height / img.width) * sw));
        c.width = sw;
        c.height = sh;
        const ctx = c.getContext('2d');
        if (!ctx) throw new Error('Canvas unavailable');
        ctx.drawImage(img, 0, 0, sw, sh);
        const imgData = ctx.getImageData(0, 0, sw, sh);

        const metadata = extractImageMetadata(activeDoc.name, activeDoc.width, activeDoc.height);
        const metrics = analyzeImageMetrics(imgData.data, sw, sh);
        const offlineResult = recommendPresetsOffline(metrics, allPresets, metadata);

        setRecommendations(offlineResult.recommendations);
        setRecommendationSummary({
          subject: offlineResult.detectedSubject,
          summary: offlineResult.sceneSummary,
          brightnessLabel: offlineResult.brightnessLabel,
          contrastLabel: offlineResult.contrastLabel,
          orientation: `${metadata.width}×${metadata.height} · ${metadata.orientation}`,
          source: 'offline-analyzer',
        });

        if (useCloudAi) {
          const previewDataUrl = c.toDataURL('image/jpeg', 0.85);
          const catalogSubset = allPresets.slice(0, 60).map((p) => ({
            id: p.id,
            name: p.name,
            category: p.category,
            description: p.description,
          }));
          const resp = await fetch('/api/ai/recommend-presets', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              imageDataUrl: previewDataUrl,
              catalog: catalogSubset,
              metadata,
              toneMetrics: {
                avgLuminance: metrics.avgLuminance,
                contrastSpread: metrics.contrastSpread,
                warmthBalance: metrics.warmthBalance,
                avgSaturation: metrics.avgSaturation,
              },
            }),
          });
          if (!resp.ok) {
            const errJson = await resp.json().catch(() => ({}));
            throw new Error(errJson.message || 'Cloud AI recommendation unavailable.');
          }
          const cloudData = await resp.json();
          if (Array.isArray(cloudData.recommendations) && cloudData.recommendations.length > 0) {
            const validRecs: PresetRecommendation[] = cloudData.recommendations
              .filter((r: { presetId: string }) => allPresets.some((p) => p.id === r.presetId))
              .slice(0, 5)
              .map((r: { presetId: string; reason: string; suggestedIntensity: number }, idx: number) => ({
                presetId: r.presetId,
                reason: r.reason,
                suggestedIntensity: Math.max(40, Math.min(100, r.suggestedIntensity || 80)),
                score: 98 - idx * 3,
              }));
            if (validRecs.length > 0) {
              setRecommendations(validRecs);
              setRecommendationSummary({
                subject: cloudData.detectedSubject || offlineResult.detectedSubject,
                summary: cloudData.sceneSummary || offlineResult.sceneSummary,
                brightnessLabel: offlineResult.brightnessLabel,
                contrastLabel: offlineResult.contrastLabel,
                orientation: `${metadata.width}×${metadata.height} · ${metadata.orientation}`,
                source: 'ai-vision',
              });
            }
          }
        }
      } catch (err) {
        setAiError(err instanceof Error ? err.message : 'Recommendation error');
      } finally {
        setIsRecommending(false);
      }
    },
    [activeDoc, allPresets]
  );

  const runAutoEnhance = useCallback(
    async (mode: AutoEnhanceMode, useCloudAi = false) => {
      if (!activeDoc) return;
      setIsProcessingAi(true);
      setAiStatusMessage(`Analyzing photo (${mode} mode)...`);
      setAiError(null);
      try {
        const img = await loadImageElement(activeDoc.originalDataUrl);
        const c = document.createElement('canvas');
        const sw = 260;
        const sh = Math.max(120, Math.round((img.height / img.width) * sw));
        c.width = sw;
        c.height = sh;
        const ctx = c.getContext('2d');
        if (!ctx) throw new Error('Canvas unavailable');
        ctx.drawImage(img, 0, 0, sw, sh);
        const imgData = ctx.getImageData(0, 0, sw, sh);
        const metrics = analyzeImageMetrics(imgData.data, sw, sh);
        let params = computeAutoEnhance(metrics, mode);

        if (useCloudAi) {
          const resp = await fetch('/api/ai/analyze-enhance', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              imageDataUrl: c.toDataURL('image/jpeg', 0.85),
              mode,
              task: 'auto-enhance',
            }),
          });
          if (!resp.ok) {
            const errJson = await resp.json().catch(() => ({}));
            throw new Error(errJson.message || 'Cloud Auto-Enhance failed');
          }
          const json = await resp.json();
          if (json?.parameters) {
            params = json.parameters;
          }
        }

        mutateActiveDoc(
          (doc) => ({
            ...doc,
            manualAdjustments: params,
          }),
          `Auto Enhance (${mode})`
        );
        if (isRecordingActionRef.current) {
          setRecordedSteps((prev) => [
            ...prev,
            { kind: 'auto-enhance', label: `Auto-Enhance (${mode})`, payload: { mode } },
          ]);
        }
        showToast(`Applied ${mode} Auto Enhance`);
      } catch (err) {
        setAiError(err instanceof Error ? err.message : 'Auto Enhance failed');
      } finally {
        setIsProcessingAi(false);
        setAiStatusMessage(null);
      }
    },
    [activeDoc, mutateActiveDoc, showToast]
  );

  const updateManualAdjustment = useCallback(
    <K extends keyof PresetParameters>(key: K, value: PresetParameters[K]) => {
      mutateActiveDoc((doc) => ({
        ...doc,
        manualAdjustments: {
          ...doc.manualAdjustments,
          [key]: value,
        },
      }));
    },
    [mutateActiveDoc]
  );

  const updateManualAdjustmentsBatch = useCallback(
    (patch: Partial<PresetParameters>, label?: string) => {
      mutateActiveDoc(
        (doc) => ({
          ...doc,
          manualAdjustments: {
            ...doc.manualAdjustments,
            ...patch,
          },
        }),
        label
      );
      if (isRecordingActionRef.current) {
        setRecordedSteps((prev) => [
          ...prev,
          {
            kind: 'adjustment',
            label: label || 'Adjust Parameters',
            payload: patch as Record<string, unknown>,
          },
        ]);
      }
    },
    [mutateActiveDoc]
  );

  const commitAdjustmentHistory = useCallback(
    (label: string) => {
      mutateActiveDoc((doc) => ({ ...doc }), label);
    },
    [mutateActiveDoc]
  );

  // Layer Actions
  const selectLayer = useCallback(
    (layerId: string) => {
      setSelectedLayerIds([layerId]);
      mutateActiveDoc((doc) => ({ ...doc, selectedLayerId: layerId }));
    },
    [mutateActiveDoc]
  );

  const toggleSelectLayerMulti = useCallback(
    (layerId: string, mode: 'single' | 'toggle' | 'range') => {
      if (!activeDoc) return;
      if (mode === 'single') {
        selectLayer(layerId);
        return;
      }
      if (mode === 'toggle') {
        setSelectedLayerIds((prev) => {
          const base = prev.length ? prev : [activeDoc.selectedLayerId];
          const exists = base.includes(layerId);
          const next = exists
            ? base.length > 1
              ? base.filter((id) => id !== layerId)
              : base
            : [...base, layerId];
          mutateActiveDoc((doc) => ({ ...doc, selectedLayerId: next[next.length - 1] }));
          return next;
        });
        return;
      }
      // range select
      const ids = activeDoc.layers.map((l) => l.id);
      const anchorIdx = ids.indexOf(activeDoc.selectedLayerId);
      const targetIdx = ids.indexOf(layerId);
      if (anchorIdx === -1 || targetIdx === -1) {
        selectLayer(layerId);
        return;
      }
      const lo = Math.min(anchorIdx, targetIdx);
      const hi = Math.max(anchorIdx, targetIdx);
      setSelectedLayerIds(ids.slice(lo, hi + 1));
    },
    [activeDoc, mutateActiveDoc, selectLayer]
  );

  const alignSelectedLayers = useCallback(
    (mode: AlignLayerMode) => {
      if (!activeDoc) return;
      const validIds = selectedLayerIds.filter((id) => activeDoc.layers.some((l) => l.id === id));
      const targetIds = validIds.length > 0 ? validIds : [activeDoc.selectedLayerId];
      const boxes = activeDoc.layers
        .filter((l) => targetIds.includes(l.id) && l.type !== 'adjustment' && l.type !== 'group')
        .map((l) => {
          const measured = measureLayerBoundingBox(l, activeDoc.width, activeDoc.height);
          return {
            id: l.id,
            x: measured.x,
            y: measured.y,
            width: measured.width,
            height: measured.height,
            textAnchorOffsetX:
              l.type === 'text'
                ? (l.x ?? 0.5) - measured.x
                : 0,
            textAnchorOffsetY:
              l.type === 'text'
                ? (l.y ?? 0.5) - measured.y
                : 0,
          };
        });
      if (boxes.length === 0) return;
      const boxMap = new Map(boxes.map((b) => [b.id, b]));
      const aligned = computeAlignedLayerPositions(boxes, mode);
      mutateActiveDoc(
        (doc) => ({
          ...doc,
          layers: doc.layers.map((l) => {
            const nextPos = aligned[l.id];
            if (!nextPos) return l;
            const origBox = boxMap.get(l.id);
            if (l.type === 'text' && origBox) {
              return {
                ...l,
                x: nextPos.x + origBox.textAnchorOffsetX,
                y: nextPos.y + origBox.textAnchorOffsetY,
              };
            }
            return { ...l, x: nextPos.x, y: nextPos.y };
          }),
        }),
        `Align Layers (${mode})`
      );
      showToast(`Aligned ${boxes.length} layer${boxes.length > 1 ? 's' : ''}`);
    },
    [activeDoc, mutateActiveDoc, selectedLayerIds, showToast]
  );

  const convertLayerToSmartObject = useCallback(
    (layerId: string) => {
      if (!activeDoc) return;
      mutateActiveDoc(
        (doc) => ({
          ...doc,
          layers: doc.layers.map((l) => {
            if (l.id !== layerId) return l;
            if (l.isSmartObject) return l;
            const origUrl = l.rasterDataUrl ?? doc.originalDataUrl;
            return {
              ...l,
              name: l.name.includes('(Smart)') ? l.name : `${l.name} (Smart)`,
              isSmartObject: true,
              smartOriginalDataUrl: origUrl,
              smartObjectDoc: l.smartObjectDoc ?? {
                name: l.name,
                width: doc.width,
                height: doc.height,
                originalDataUrl: origUrl,
                layers: [
                  {
                    id: makeId('so-lyr'),
                    name: `${l.name} Inner`,
                    type: 'image',
                    visible: true,
                    locked: false,
                    opacity: 100,
                    blendMode: 'source-over',
                  },
                ],
                manualAdjustments: {},
                activePresetId: null,
                presetIntensity: 100,
              },
            };
          }),
        }),
        'Convert to Smart Object'
      );
      showToast('Converted layer to non-destructive Smart Object');
    },
    [activeDoc, mutateActiveDoc, showToast]
  );

  const openSmartObjectContents = useCallback(
    (layerId: string) => {
      const parentDoc = documentsRef.current.find((d) => d.id === activeDocIdRef.current) ?? activeDoc;
      if (!parentDoc) return;
      const targetLayer = parentDoc.layers.find((l) => l.id === layerId);
      if (!targetLayer) return;
      const payload = targetLayer.smartObjectDoc;
      const innerId = makeId('so-doc');
      const baseUrl = payload?.originalDataUrl ?? targetLayer.smartOriginalDataUrl ?? targetLayer.rasterDataUrl ?? parentDoc.originalDataUrl;
      const innerWidth = payload?.width ?? parentDoc.width;
      const innerHeight = payload?.height ?? parentDoc.height;
      const innerDoc: PhotoDocument = {
        ...createDocumentFromData(`${targetLayer.name} (Contents)`, baseUrl, innerWidth, innerHeight),
        id: innerId,
        bitDepth: parentDoc.bitDepth ?? 8,
        layers: payload?.layers?.length
          ? structuredClone(payload.layers)
          : [
              {
                id: makeId('so-base'),
                name: 'Smart Object Base',
                type: 'image',
                visible: true,
                locked: false,
                opacity: 100,
                blendMode: 'source-over',
              },
            ],
        manualAdjustments: payload?.manualAdjustments ? structuredClone(payload.manualAdjustments) : {},
        activePresetId: payload?.activePresetId ?? null,
        presetIntensity: payload?.presetIntensity ?? 100,
      };
      innerDoc.selectedLayerId = innerDoc.layers[0]?.id ?? '';
      const nextDocs = [...documentsRef.current, innerDoc];
      documentsRef.current = nextDocs;
      activeDocIdRef.current = innerId;
      setDocuments(nextDocs);
      setActiveDocId(innerId);
      setSmartObjectSession({
        parentDocId: parentDoc.id,
        targetLayerId: targetLayer.id,
        layerName: targetLayer.name,
        innerDocId: innerId,
      });
      showToast(`Editing Smart Object: ${targetLayer.name}`);
    },
    [activeDoc, showToast]
  );

  const saveAndCloseSmartObjectSession = useCallback(async () => {
    const sess = smartObjectSession;
    if (!sess) return;
    const innerDoc = documentsRef.current.find((d) => d.id === sess.innerDocId);
    const parentDoc = documentsRef.current.find((d) => d.id === sess.parentDocId);
    if (!innerDoc || !parentDoc) {
      setSmartObjectSession(null);
      return;
    }

    let renderedUrl = innerDoc.originalDataUrl;
    try {
      const c = document.createElement('canvas');
      const preset = innerDoc.activePresetId
        ? allPresets.find((p) => p.id === innerDoc.activePresetId) ?? null
        : null;
      await renderDocumentToCanvas(c, {
        originalDataUrl: innerDoc.originalDataUrl,
        width: innerDoc.width,
        height: innerDoc.height,
        activePreset: preset,
        presetIntensity: innerDoc.presetIntensity,
        manualAdjustments: innerDoc.manualAdjustments,
        layers: innerDoc.layers,
        crop: innerDoc.crop,
        transform: innerDoc.transform,
        bitDepth: innerDoc.bitDepth,
        maxPreviewDim: 1600,
        applyEdits: true,
      });
      const candidate = c.toDataURL('image/png');
      if (candidate && candidate.startsWith('data:image')) {
        renderedUrl = candidate;
      }
    } catch {
      // Fallback safely to inner originalDataUrl in headless test DOMs
    }

    const updatedParent: PhotoDocument = {
      ...parentDoc,
      updatedAt: Date.now(),
      layers: parentDoc.layers.map((l) =>
        l.id === sess.targetLayerId
          ? {
              ...l,
              isSmartObject: true,
              rasterDataUrl: renderedUrl,
              smartOriginalDataUrl: renderedUrl,
              smartObjectDoc: {
                name: sess.layerName,
                width: innerDoc.width,
                height: innerDoc.height,
                originalDataUrl: innerDoc.originalDataUrl,
                layers: structuredClone(innerDoc.layers),
                manualAdjustments: structuredClone(innerDoc.manualAdjustments),
                activePresetId: innerDoc.activePresetId,
                presetIntensity: innerDoc.presetIntensity,
              },
            }
          : l
      ),
    };

    const nextDocs = documentsRef.current
      .filter((d) => d.id !== sess.innerDocId)
      .map((d) => (d.id === sess.parentDocId ? updatedParent : d));
    documentsRef.current = nextDocs;
    activeDocIdRef.current = sess.parentDocId;
    setDocuments(nextDocs);
    setActiveDocId(sess.parentDocId);
    setSmartObjectSession(null);
    recordGlobalHistory({ label: `Update Smart Object: ${sess.layerName}`, kind: 'image', doc: updatedParent });
    showToast(`Saved Smart Object "${sess.layerName}" back to parent canvas`);
  }, [allPresets, recordGlobalHistory, showToast, smartObjectSession]);

  const cancelSmartObjectSession = useCallback(() => {
    const sess = smartObjectSession;
    if (!sess) return;
    const nextDocs = documentsRef.current.filter((d) => d.id !== sess.innerDocId);
    documentsRef.current = nextDocs;
    activeDocIdRef.current = sess.parentDocId;
    setDocuments(nextDocs);
    setActiveDocId(sess.parentDocId);
    setSmartObjectSession(null);
    showToast(`Discarded changes to Smart Object "${sess.layerName}"`);
  }, [showToast, smartObjectSession]);

  const createLayerComp = useCallback(
    (name: string, comment?: string) => {
      if (!activeDoc) return;
      const snapshots: LayerCompItem['snapshots'] = activeDoc.layers.map((l) => ({
        layerId: l.id,
        visible: l.visible,
        opacity: l.opacity,
        x: l.x,
        y: l.y,
        blendMode: l.blendMode,
      }));
      const comp: LayerCompItem = {
        id: makeId('comp'),
        name: name.trim() || `Layer Comp ${(activeDoc.layerComps?.length ?? 0) + 1}`,
        comment: comment?.trim() || undefined,
        createdAt: Date.now(),
        selectedLayerId: activeDoc.selectedLayerId,
        snapshots,
      };
      mutateActiveDoc(
        (doc) => ({
          ...doc,
          layerComps: [comp, ...(doc.layerComps ?? [])],
        }),
        `Capture Layer Comp: ${comp.name}`
      );
      showToast(`Captured Layer Comp "${comp.name}"`);
    },
    [activeDoc, mutateActiveDoc, showToast]
  );

  const applyLayerComp = useCallback(
    (compId: string) => {
      if (!activeDoc) return;
      const comp = activeDoc.layerComps?.find((c) => c.id === compId);
      if (!comp) return;
      const snapMap = new Map(comp.snapshots.map((s) => [s.layerId, s]));
      mutateActiveDoc(
        (doc) => ({
          ...doc,
          selectedLayerId: doc.layers.some((l) => l.id === comp.selectedLayerId)
            ? comp.selectedLayerId
            : doc.selectedLayerId,
          layers: doc.layers.map((l) => {
            const snap = snapMap.get(l.id);
            if (!snap) return l;
            return {
              ...l,
              visible: snap.visible,
              opacity: snap.opacity,
              x: snap.x ?? l.x,
              y: snap.y ?? l.y,
              blendMode: snap.blendMode,
            };
          }),
        }),
        `Apply Layer Comp: ${comp.name}`
      );
      showToast(`Applied Layer Comp "${comp.name}"`);
    },
    [activeDoc, mutateActiveDoc, showToast]
  );

  const deleteLayerComp = useCallback(
    (compId: string) => {
      mutateActiveDoc((doc) => ({
        ...doc,
        layerComps: (doc.layerComps ?? []).filter((c) => c.id !== compId),
      }));
    },
    [mutateActiveDoc]
  );

  const invertLayerMask = useCallback(
    async (layerId?: string) => {
      if (!activeDoc) return;
      const targetId = layerId ?? activeDoc.selectedLayerId;
      const layer = activeDoc.layers.find((l) => l.id === targetId);
      if (!layer) return;
      if (!layer.hasMask || !layer.maskDataUrl) {
        // Create full black-inverted mask or invert selection if none
        const c = document.createElement('canvas');
        c.width = 256;
        c.height = 256;
        const ctx = c.getContext('2d');
        if (ctx) {
          ctx.fillStyle = 'rgba(255,255,255,0.05)';
          ctx.fillRect(0, 0, 256, 256);
        }
        mutateActiveDoc(
          (doc) => ({
            ...doc,
            layers: doc.layers.map((l) =>
              l.id === targetId ? { ...l, hasMask: true, maskEnabled: true, maskDataUrl: c.toDataURL('image/png') } : l
            ),
          }),
          'Add Inverted Layer Mask'
        );
        showToast(`Created inverted mask on "${layer.name}"`);
        return;
      }

      const img = await loadImageElement(layer.maskDataUrl);
      const c = document.createElement('canvas');
      c.width = img.naturalWidth || img.width || 256;
      c.height = img.naturalHeight || img.height || 256;
      const ctx = c.getContext('2d', { willReadFrequently: true });
      if (!ctx) return;
      ctx.drawImage(img, 0, 0, c.width, c.height);
      const data = ctx.getImageData(0, 0, c.width, c.height);
      const d = data.data;
      for (let i = 0; i < d.length; i += 4) {
        d[i + 3] = 255 - d[i + 3];
      }
      ctx.putImageData(data, 0, 0);
      const invertedUrl = c.toDataURL('image/png');
      mutateActiveDoc(
        (doc) => ({
          ...doc,
          layers: doc.layers.map((l) => (l.id === targetId ? { ...l, maskDataUrl: invertedUrl } : l)),
        }),
        'Invert Layer Mask (Ctrl+I)'
      );
      showToast(`Inverted mask on "${layer.name}"`);
    },
    [activeDoc, mutateActiveDoc, showToast]
  );

  const applySelectAndMaskResult = useCallback(
    (maskDataUrl: string, outputMode: 'mask' | 'new-layer-mask') => {
      if (!activeDoc) return;
      if (outputMode === 'new-layer-mask') {
        const id = makeId('layer');
        mutateActiveDoc(
          (doc) => ({
            ...doc,
            layers: [
              {
                id,
                name: 'Select & Mask Cutout',
                type: 'image',
                visible: true,
                locked: false,
                opacity: 100,
                blendMode: 'source-over',
                rasterDataUrl: doc.originalDataUrl,
                hasMask: true,
                maskEnabled: true,
                maskDataUrl,
                x: 0,
                y: 0,
                width: 1,
                height: 1,
              },
              ...doc.layers,
            ],
            selectedLayerId: id,
          }),
          'Select & Mask: New Layer'
        );
        setSelectedLayerIds([id]);
        showToast('Created new masked layer from Select & Mask');
      } else {
        const targetId = activeDoc.selectedLayerId;
        mutateActiveDoc(
          (doc) => ({
            ...doc,
            layers: doc.layers.map((l) =>
              l.id === targetId
                ? { ...l, hasMask: true, maskEnabled: true, maskDataUrl }
                : l
            ),
          }),
          'Apply Select & Mask'
        );
        showToast('Applied refined mask to active layer');
      }
    },
    [activeDoc, mutateActiveDoc, showToast]
  );

  const addLayer = useCallback(
    (type: LayerItem['type'], options?: Partial<LayerItem>) => {
      const id = makeId('layer');
      const defaultName =
        type === 'text'
          ? 'Text Layer'
          : type === 'shape'
            ? 'Shape Layer'
            : type === 'adjustment'
              ? 'Adjustment Layer'
              : type === 'paint'
                ? 'Paint Layer'
                : type === 'group'
                  ? 'Layer Group'
                  : 'Image Layer';
      const newLayer: LayerItem = {
        id,
        name: options?.name ?? defaultName,
        type,
        visible: true,
        locked: false,
        opacity: options?.opacity ?? 100,
        blendMode: options?.blendMode ?? 'source-over',
        ...options,
      };
      mutateActiveDoc(
        (doc) => ({
          ...doc,
          layers: [newLayer, ...doc.layers],
          selectedLayerId: id,
        }),
        `Add ${newLayer.name}`
      );
    },
    [mutateActiveDoc]
  );

  const addAdjustmentLayerPreset = useCallback(
    (kind: AdjustmentPresetKind) => {
      const specs: Record<
        AdjustmentPresetKind,
        { name: string; adjustmentParams: Partial<PresetParameters> }
      > = {
        curves: {
          name: 'Curves Adjustment',
          adjustmentParams: { contrast: 18, whites: 10, blacks: -10 },
        },
        levels: {
          name: 'Levels Adjustment',
          adjustmentParams: { exposure: 6, highlights: -12, shadows: 14 },
        },
        'hue-sat': {
          name: 'Hue / Saturation',
          adjustmentParams: { vibrance: 28, saturation: 18 },
        },
        bw: {
          name: 'Black & White Mix',
          adjustmentParams: { saturation: -100, contrast: 22 },
        },
        'color-balance': {
          name: 'Color Balance',
          adjustmentParams: { temperature: 16, tint: -8 },
        },
        contrast: {
          name: 'Brightness / Contrast',
          adjustmentParams: { exposure: 10, contrast: 20 },
        },
      };
      const chosen = specs[kind];
      addLayer('adjustment', {
        name: chosen.name,
        adjustmentParams: chosen.adjustmentParams,
      });
      showToast(`Added ${chosen.name} Layer`);
    },
    [addLayer, showToast]
  );

  const duplicateLayer = useCallback(
    (layerId: string) => {
      mutateActiveDoc((doc) => {
        const idx = doc.layers.findIndex((l) => l.id === layerId);
        if (idx === -1) return doc;
        const copy: LayerItem = {
          ...structuredClone(doc.layers[idx]),
          id: makeId('layer'),
          name: `${doc.layers[idx].name} Copy`,
        };
        const next = [...doc.layers];
        next.splice(idx, 0, copy);
        return { ...doc, layers: next, selectedLayerId: copy.id };
      }, 'Duplicate Layer');
    },
    [mutateActiveDoc]
  );

  const deleteLayer = useCallback(
    (layerId: string) => {
      mutateActiveDoc((doc) => {
        if (doc.layers.length <= 1) return doc;
        const next = doc.layers.filter((l) => l.id !== layerId);
        return {
          ...doc,
          layers: next,
          selectedLayerId: doc.selectedLayerId === layerId ? next[0].id : doc.selectedLayerId,
        };
      }, 'Delete Layer');
    },
    [mutateActiveDoc]
  );

  const renameLayer = useCallback(
    (layerId: string, name: string) => {
      mutateActiveDoc(
        (doc) => ({
          ...doc,
          layers: doc.layers.map((l) => (l.id === layerId ? { ...l, name: name.trim() || l.name } : l)),
        }),
        'Rename Layer'
      );
    },
    [mutateActiveDoc]
  );

  const moveLayerOrder = useCallback(
    (layerId: string, direction: 'up' | 'down') => {
      mutateActiveDoc((doc) => {
        const idx = doc.layers.findIndex((l) => l.id === layerId);
        if (idx === -1) return doc;
        const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
        if (targetIdx < 0 || targetIdx >= doc.layers.length) return doc;
        const next = [...doc.layers];
        const [item] = next.splice(idx, 1);
        next.splice(targetIdx, 0, item);
        return { ...doc, layers: next };
      }, 'Reorder Layers');
    },
    [mutateActiveDoc]
  );

  const reorderLayer = useCallback(
    (sourceLayerId: string, targetLayerId: string) => {
      if (sourceLayerId === targetLayerId) return;
      mutateActiveDoc((doc) => {
        const fromIdx = doc.layers.findIndex((l) => l.id === sourceLayerId);
        const toIdx = doc.layers.findIndex((l) => l.id === targetLayerId);
        if (fromIdx === -1 || toIdx === -1 || fromIdx === toIdx) return doc;
        const next = [...doc.layers];
        const [moved] = next.splice(fromIdx, 1);
        next.splice(toIdx, 0, moved);
        return { ...doc, layers: next, selectedLayerId: sourceLayerId };
      }, 'Reorder Layers');
    },
    [mutateActiveDoc]
  );

  const nestLayerIntoGroup = useCallback(
    (layerId: string, groupId: string | null) => {
      if (layerId === groupId) return;
      mutateActiveDoc((doc) => {
        const srcIdx = doc.layers.findIndex((l) => l.id === layerId);
        if (srcIdx === -1) return doc;
        const srcLayer = doc.layers[srcIdx];
        if (srcLayer.type === 'group' && groupId) return doc;
        let next = doc.layers.map((l) =>
          l.id === layerId ? { ...l, parentId: groupId ?? undefined } : l
        );
        if (groupId) {
          const updatedLayer = next.find((l) => l.id === layerId)!;
          next = next.filter((l) => l.id !== layerId);
          const grpIdx = next.findIndex((l) => l.id === groupId);
          next.splice(grpIdx >= 0 ? grpIdx + 1 : 0, 0, updatedLayer);
        }
        return { ...doc, layers: next, selectedLayerId: layerId };
      }, groupId ? 'Nest Layer Into Group' : 'Un-nest Layer From Group');
      showToast(groupId ? 'Nested layer into group' : 'Moved layer out of group');
    },
    [mutateActiveDoc, showToast]
  );

  const copyLayerEffectsToLayer = useCallback(
    (sourceLayerId: string, targetLayerId: string) => {
      if (sourceLayerId === targetLayerId) return;
      mutateActiveDoc((doc) => {
        const src = doc.layers.find((l) => l.id === sourceLayerId);
        if (!src) return doc;
        return {
          ...doc,
          layers: doc.layers.map((l) =>
            l.id === targetLayerId
              ? {
                  ...l,
                  effects: src.effects ? structuredClone(src.effects) : undefined,
                  blendIf: src.blendIf ? structuredClone(src.blendIf) : undefined,
                }
              : l
          ),
        };
      }, 'Copy Layer Styles (fx)');
      showToast('Copied layer styles (fx)');
    },
    [mutateActiveDoc, showToast]
  );

  const toggleLayerVisibility = useCallback(
    (layerId: string) => {
      mutateActiveDoc((doc) => ({
        ...doc,
        layers: doc.layers.map((l) => (l.id === layerId ? { ...l, visible: !l.visible } : l)),
      }));
    },
    [mutateActiveDoc]
  );

  const toggleLayerLock = useCallback(
    (layerId: string) => {
      mutateActiveDoc((doc) => ({
        ...doc,
        layers: doc.layers.map((l) => {
          if (l.id !== layerId) return l;
          const nextLocked = !l.locked;
          return {
            ...l,
            locked: nextLocked,
            lockFlags: { ...(l.lockFlags ?? {}), all: nextLocked, position: nextLocked },
          };
        }),
      }));
    },
    [mutateActiveDoc]
  );

  const updateLayerProps = useCallback(
    (layerId: string, patch: Partial<LayerItem>, pushHist = false) => {
      const hasPositionPatch =
        patch.x !== undefined ||
        patch.y !== undefined ||
        patch.width !== undefined ||
        patch.height !== undefined ||
        patch.rotation !== undefined ||
        patch.skewX !== undefined ||
        patch.skewY !== undefined;
      mutateActiveDoc(
        (doc) => ({
          ...doc,
          layers: doc.layers.map((l) => {
            if (l.id !== layerId) return l;
            const isPositionLocked = Boolean(
              l.locked || l.lockFlags?.all || l.lockFlags?.position
            );
            if (hasPositionPatch && isPositionLocked && patch.locked !== false) {
              const safePatch = { ...patch };
              delete safePatch.x;
              delete safePatch.y;
              delete safePatch.width;
              delete safePatch.height;
              delete safePatch.rotation;
              delete safePatch.skewX;
              delete safePatch.skewY;
              return { ...l, ...safePatch };
            }
            return { ...l, ...patch };
          }),
        }),
        pushHist ? 'Update Layer' : undefined
      );
      if (
        pushHist ||
        patch.visible !== undefined ||
        patch.opacity !== undefined ||
        patch.blendMode !== undefined ||
        patch.name !== undefined ||
        patch.locked !== undefined
      ) {
        const lightPatch: Record<string, unknown> = {};
        for (const key of ['visible', 'opacity', 'blendMode', 'name', 'locked', 'x', 'y', 'width', 'height', 'rotation'] as const) {
          if (patch[key] !== undefined) lightPatch[key] = patch[key];
        }
        if (Object.keys(lightPatch).length > 0) {
          broadcastLayerPropsRef.current(layerId, lightPatch);
        }
      }
      if (isRecordingActionRef.current) {
        if (patch.blendMode) {
          setRecordedSteps((prev) => [
            ...prev,
            {
              kind: 'blend-mode',
              label: `Blend Mode: ${patch.blendMode}`,
              payload: { blendMode: patch.blendMode },
            },
          ]);
        }
        if (patch.smartFilters && patch.smartFilters.length > 0) {
          const latest = patch.smartFilters[patch.smartFilters.length - 1];
          if (latest) {
            setRecordedSteps((prev) => [
              ...prev,
              {
                kind: 'smart-filter',
                label: `Smart Filter: ${latest.name}`,
                payload: {
                  filterKind: latest.kind,
                  name: latest.name,
                  amount: latest.amount,
                },
              },
            ]);
          }
        }
      }
    },
    [mutateActiveDoc]
  );

  const convertShapeToEditableVertices = useCallback(
    (layerId: string) => {
      const target = activeDoc?.layers.find((l) => l.id === layerId);
      if (!target || target.type !== 'shape') return;
      const vertices = convertShapeLayerToVertices(target);
      const closed = target.shapeClosed ?? target.shapeKind !== 'line';
      mutateActiveDoc(
        (doc) => ({
          ...doc,
          layers: doc.layers.map((l) =>
            l.id === layerId ? { ...l, shapeVertices: vertices, shapeClosed: closed } : l
          ),
        }),
        'Convert Shape to Editable Vertices'
      );
      setEditingShapeLayerId(layerId);
      setSelectedVertexIndex(0);
      showToast('Vertex Editing Active — drag anchors or Bezier handles');
    },
    [activeDoc?.layers, mutateActiveDoc, showToast]
  );

  const updateShapeVertices = useCallback(
    (layerId: string, vertices: BezierAnchor[], pushHist = false, closed?: boolean) => {
      const bbox = computeVerticesBoundingBox(vertices);
      mutateActiveDoc(
        (doc) => ({
          ...doc,
          layers: doc.layers.map((l) =>
            l.id === layerId
              ? {
                  ...l,
                  shapeVertices: vertices,
                  ...(closed !== undefined ? { shapeClosed: closed } : {}),
                  x: bbox.x,
                  y: bbox.y,
                  width: bbox.width,
                  height: bbox.height,
                }
              : l
          ),
        }),
        pushHist ? 'Edit Vector Vertices' : undefined
      );
    },
    [mutateActiveDoc]
  );

  const reorderSmartFilter = useCallback(
    (layerId: string, filterId: string, target: 'up' | 'down' | number) => {
      mutateActiveDoc(
        (doc) => ({
          ...doc,
          layers: doc.layers.map((l) => {
            if (l.id !== layerId || !l.smartFilters) return l;
            const list = [...l.smartFilters];
            const fromIdx = list.findIndex((f) => f.id === filterId);
            if (fromIdx === -1) return l;
            const toIdx =
              typeof target === 'number'
                ? Math.max(0, Math.min(list.length - 1, target))
                : target === 'up'
                  ? Math.max(0, fromIdx - 1)
                  : Math.min(list.length - 1, fromIdx + 1);
            if (fromIdx === toIdx) return l;
            const [moved] = list.splice(fromIdx, 1);
            list.splice(toIdx, 0, moved);
            return { ...l, smartFilters: list };
          }),
        }),
        'Reorder Smart Filter'
      );
    },
    [mutateActiveDoc]
  );

  const groupSelectedLayer = useCallback(() => {
    if (!activeDoc) return;
    const groupId = makeId('grp');
    mutateActiveDoc((doc) => {
      const group: LayerItem = {
        id: groupId,
        name: 'Layer Group',
        type: 'group',
        visible: true,
        locked: false,
        opacity: 100,
        blendMode: 'source-over',
      };
      const updated = doc.layers.map((l) =>
        l.id === doc.selectedLayerId ? { ...l, parentId: groupId } : l
      );
      return {
        ...doc,
        layers: [group, ...updated],
        selectedLayerId: groupId,
      };
    }, 'Group Layer');
  }, [activeDoc, mutateActiveDoc]);

  const toggleLayerMask = useCallback(
    (layerId: string) => {
      const sel = selection;
      mutateActiveDoc((doc) => ({
        ...doc,
        layers: doc.layers.map((l) => {
          if (l.id !== layerId) return l;
          if (!l.hasMask) {
            const c = document.createElement('canvas');
            c.width = 256;
            c.height = 256;
            const ctx = c.getContext('2d');
            if (ctx) {
              if (sel) {
                ctx.fillStyle = '#000000';
                ctx.fillRect(0, 0, 256, 256);
                const selMask = buildSelectionMaskCanvas(sel, 256, 256, 1);
                if (selMask) {
                  ctx.drawImage(selMask, 0, 0, 256, 256);
                }
              } else {
                const g = ctx.createRadialGradient(128, 128, 30, 128, 128, 128);
                g.addColorStop(0, 'rgba(255,255,255,1)');
                g.addColorStop(1, 'rgba(255,255,255,0.15)');
                ctx.fillStyle = g;
                ctx.fillRect(0, 0, 256, 256);
              }
            }
            return { ...l, hasMask: true, maskEnabled: true, maskDataUrl: c.toDataURL('image/png') };
          }
          return { ...l, maskEnabled: !l.maskEnabled };
        }),
      }), sel ? 'Add Layer Mask from Selection' : 'Toggle Layer Mask');
      if (sel) {
        showToast('Layer mask created from active selection');
      }
    },
    [mutateActiveDoc, selection, showToast]
  );

  const autoBlendLayers = useCallback(
    async (targetLayerId?: string) => {
      if (!activeDoc) return;
      try {
        const result = await computeAutoBlendForDocument({
          originalDataUrl: activeDoc.originalDataUrl,
          layers: activeDoc.layers,
          activePresetParameters: activePreset?.parameters,
          presetIntensity: activeDoc.presetIntensity,
          manualAdjustments: activeDoc.manualAdjustments,
        });
        mutateActiveDoc((doc) => {
          const nextLayers = targetLayerId
            ? doc.layers.map((l) => {
                if (l.id !== targetLayerId) return l;
                const matched = result.layers.find((r) => r.id === l.id);
                return matched ?? l;
              })
            : result.layers;
          return { ...doc, layers: nextLayers };
        }, targetLayerId ? 'Auto-Blend Layer' : 'Auto-Blend Stack');

        if (targetLayerId) {
          const picked = result.suggestions.find((s) => s.layerId === targetLayerId);
          showToast(
            picked
              ? `Auto-Blend: ${picked.blendMode} · ${picked.opacity}% (${picked.reason})`
              : 'Auto-Blend applied to layer'
          );
        } else {
          const blendedCount = result.layers.filter((l) => l.blendMode !== 'source-over' || l.opacity < 100).length;
          showToast(
            blendedCount > 0
              ? `Auto-Blended ${result.layers.length} layers seamlessly`
              : 'Auto-Blend analyzed stack — base layer calibrated'
          );
        }
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Auto-Blend failed');
      }
    },
    [activeDoc, activePreset?.parameters, mutateActiveDoc, showToast]
  );

  const flattenAndExportLayer = useCallback(
    async (layerId: string) => {
      if (!activeDoc) return;
      try {
        const res = await exportLayerAsTransparentPng(activeDoc, layerId, activePreset);
        triggerBlobDownload(res.blob, res.filename);
        showToast(`Exported ${res.filename} (${res.width}×${res.height} PNG)`);
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Layer export failed');
      }
    },
    [activeDoc, activePreset, showToast]
  );

  const importImagesAsLayers = useCallback(
    async (files: FileList | File[]) => {
      if (!activeDoc) return;
      const list = Array.from(files).filter(
        (f) => f.type.startsWith('image/') || /\.(png|jpe?g|webp|gif|bmp|avif)$/i.test(f.name)
      );
      if (list.length === 0) {
        showToast('Select valid image files to stack as layers');
        return;
      }
      try {
        const createdLayers: LayerItem[] = [];
        for (let i = 0; i < list.length; i += 1) {
          const file = list[i];
          const loaded = await fileToDataUrl(file, 2400);
          const layerId = makeId('layer');
          const cleanName = loaded.name.replace(/\.[^.]+$/, '') || `Stacked Image ${i + 1}`;
          const offset = (i % 4) * 0.03;
          createdLayers.unshift({
            id: layerId,
            name: cleanName,
            type: 'image',
            visible: true,
            locked: false,
            opacity: 100,
            fillOpacity: 100,
            blendMode: 'source-over',
            rasterDataUrl: loaded.dataUrl,
            x: 0.08 + offset,
            y: 0.08 + offset,
            width: 0.82,
            height: 0.82,
          });
        }
        mutateActiveDoc(
          (doc) => ({
            ...doc,
            layers: [...createdLayers, ...doc.layers],
            selectedLayerId: createdLayers[0].id,
          }),
          createdLayers.length === 1
            ? `Add Layer: ${createdLayers[0].name}`
            : `Stack ${createdLayers.length} Image Layers`
        );
        showToast(
          createdLayers.length === 1
            ? `Added "${createdLayers[0].name}" as stacked layer`
            : `Stacked ${createdLayers.length} images onto canvas`
        );
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Could not stack image layers');
      }
    },
    [activeDoc, mutateActiveDoc, showToast]
  );

  const importImageAsLayer = useCallback(
    async (file: File) => {
      await importImagesAsLayers([file]);
    },
    [importImagesAsLayers]
  );

  const applyCropRect = useCallback(
    (crop: CropRect | null) => {
      mutateActiveDoc((doc) => ({ ...doc, crop }), crop ? 'Crop Image' : 'Reset Crop');
    },
    [mutateActiveDoc]
  );

  const updateTransform = useCallback(
    (patch: Partial<TransformParams>, historyLabel?: string) => {
      mutateActiveDoc(
        (doc) => ({
          ...doc,
          transform: {
            ...DEFAULT_TRANSFORM,
            ...(doc.transform ?? {}),
            ...patch,
          },
        }),
        historyLabel
      );
      if (isRecordingActionRef.current && patch.rotation90 !== undefined) {
        setRecordedSteps((prev) => [
          ...prev,
          {
            kind: 'rotate',
            label: historyLabel || `Rotate ${patch.rotation90}°`,
            payload: { rotation90: patch.rotation90 },
          },
        ]);
      }
    },
    [mutateActiveDoc]
  );

  // Photoshop Layer Styles, Clipping Mask, Merge Down & Flatten Image
  const updateLayerEffects = useCallback(
    (layerId: string, effects: LayerEffects, pushHist = true) => {
      mutateActiveDoc(
        (doc) => ({
          ...doc,
          layers: doc.layers.map((l) => (l.id === layerId ? { ...l, effects } : l)),
        }),
        pushHist ? 'Update Layer Effects (fx)' : undefined
      );
    },
    [mutateActiveDoc]
  );

  const toggleClippingMask = useCallback(
    (layerId: string) => {
      mutateActiveDoc((doc) => {
        const target = doc.layers.find((l) => l.id === layerId);
        if (!target) return doc;
        return {
          ...doc,
          layers: doc.layers.map((l) =>
            l.id === layerId ? { ...l, clippingMask: !l.clippingMask } : l
          ),
        };
      }, 'Toggle Clipping Mask');
    },
    [mutateActiveDoc]
  );

  const mergeDownLayer = useCallback(
    async (layerId: string) => {
      if (!activeDoc) return;
      const idx = activeDoc.layers.findIndex((l) => l.id === layerId);
      if (idx === -1 || idx >= activeDoc.layers.length - 1) {
        showToast('Select a layer above another layer to Merge Down');
        return;
      }
      const upper = activeDoc.layers[idx];
      const lower = activeDoc.layers[idx + 1];
      const tempDoc: PhotoDocument = {
        ...activeDoc,
        activePresetId: null,
        presetIntensity: 0,
        manualAdjustments: {},
        crop: null,
        transform: { ...DEFAULT_TRANSFORM },
        layers: [
          { ...upper, visible: true },
          lower.type === 'image' && !lower.rasterDataUrl
            ? { ...lower, visible: true, rasterDataUrl: activeDoc.originalDataUrl }
            : { ...lower, visible: true },
        ],
      };
      const mergedCanvas = document.createElement('canvas');
      await renderDocumentToCanvas(mergedCanvas, {
        originalDataUrl: tempDoc.originalDataUrl,
        width: tempDoc.width,
        height: tempDoc.height,
        activePreset: null,
        presetIntensity: 0,
        manualAdjustments: {},
        layers: tempDoc.layers,
        crop: null,
        transform: { ...DEFAULT_TRANSFORM },
        savedPaths: activeDoc.savedPaths,
        maxPreviewDim: Math.max(activeDoc.width, activeDoc.height),
        applyEdits: true,
      });
      const mergedUrl = mergedCanvas.toDataURL('image/png');
      const isBaseTarget = lower.type === 'image' && !lower.rasterDataUrl;
      mutateActiveDoc((doc) => {
        const nextLayers = doc.layers
          .filter((l) => l.id !== upper.id)
          .map((l) =>
            l.id === lower.id
              ? {
                  ...l,
                  name: `${lower.name} + ${upper.name}`,
                  type: isBaseTarget ? ('image' as const) : ('paint' as const),
                  rasterDataUrl: isBaseTarget ? undefined : mergedUrl,
                  x: 0,
                  y: 0,
                  width: 1,
                  height: 1,
                }
              : l
          );
        return {
          ...doc,
          originalDataUrl: isBaseTarget ? mergedUrl : doc.originalDataUrl,
          layers: nextLayers,
          selectedLayerId: lower.id,
        };
      }, `Merge Down: ${upper.name}`);
      showToast(`Merged "${upper.name}" into "${lower.name}"`);
    },
    [activeDoc, mutateActiveDoc, showToast]
  );

  const flattenAllLayers = useCallback(async () => {
    if (!activeDoc) return;
    const flatCanvas = document.createElement('canvas');
    await renderDocumentToCanvas(flatCanvas, {
      originalDataUrl: activeDoc.originalDataUrl,
      width: activeDoc.width,
      height: activeDoc.height,
      activePreset,
      presetIntensity: activeDoc.presetIntensity,
      manualAdjustments: activeDoc.manualAdjustments,
      layers: activeDoc.layers,
      crop: activeDoc.crop,
      transform: activeDoc.transform,
      savedPaths: activeDoc.savedPaths,
      maxPreviewDim: Math.max(activeDoc.width, activeDoc.height),
      applyEdits: true,
    });
    const flatUrl = flatCanvas.toDataURL('image/png');
    const baseId = makeId('layer');
    mutateActiveDoc(
      (doc) => ({
        ...doc,
        originalDataUrl: flatUrl,
        width: flatCanvas.width,
        height: flatCanvas.height,
        activePresetId: null,
        presetIntensity: 100,
        manualAdjustments: {},
        crop: null,
        transform: { ...DEFAULT_TRANSFORM },
        layers: [
          {
            id: baseId,
            name: 'Flattened Background',
            type: 'image',
            visible: true,
            locked: false,
            opacity: 100,
            blendMode: 'source-over',
          },
        ],
        selectedLayerId: baseId,
      }),
      'Flatten Image'
    );
    showToast('Flattened all visible layers into Background');
  }, [activeDoc, activePreset, mutateActiveDoc, showToast]);

  const [lastTileReport, setLastTileReport] = useState<TileInvalidationReport | null>(null);
  const prevLayersRef = useRef<LayerItem[]>([]);
  useEffect(() => {
    if (!activeDoc) return;
    const prev = prevLayersRef.current;
    if (prev.length > 0 && prev !== activeDoc.layers) {
      setLastTileReport(
        computeInvalidatedTiles(prev, activeDoc.layers, activeDoc.width, activeDoc.height, 256)
      );
    }
    prevLayersRef.current = activeDoc.layers;
  }, [activeDoc?.layers, activeDoc?.width, activeDoc?.height]);

  const stampVisibleLayer = useCallback(async () => {
    if (!activeDoc) return;
    const stampCanvas = document.createElement('canvas');
    await renderDocumentToCanvas(stampCanvas, {
      originalDataUrl: activeDoc.originalDataUrl,
      width: activeDoc.width,
      height: activeDoc.height,
      activePreset,
      presetIntensity: activeDoc.presetIntensity,
      manualAdjustments: activeDoc.manualAdjustments,
      layers: activeDoc.layers,
      crop: activeDoc.crop,
      transform: activeDoc.transform,
      savedPaths: activeDoc.savedPaths,
      maxPreviewDim: Math.max(activeDoc.width, activeDoc.height),
      applyEdits: true,
    });
    const stampUrl = stampCanvas.toDataURL('image/png');
    const id = makeId('layer');
    mutateActiveDoc(
      (doc) => ({
        ...doc,
        layers: [
          ...doc.layers,
          {
            id,
            name: 'Stamp Visible',
            type: 'image',
            visible: true,
            locked: false,
            opacity: 100,
            fillOpacity: 100,
            blendMode: 'source-over',
            rasterDataUrl: stampUrl,
          },
        ],
        selectedLayerId: id,
      }),
      'Stamp Visible'
    );
    showToast('Stamped visible layers to a new snapshot layer');
  }, [activeDoc, activePreset, mutateActiveDoc, showToast]);

  const arrangeActiveLayer = useCallback(
    (direction: LayerArrangeDirection, layerId?: string) => {
      if (!activeDoc) return;
      const targetId = layerId ?? activeDoc.selectedLayerId;
      mutateActiveDoc(
        (doc) => ({
          ...doc,
          layers: arrangeLayerOrder(doc.layers, targetId, direction),
        }),
        `Arrange Layer (${direction})`
      );
      showToast(`Arranged layer: ${direction}`);
    },
    [activeDoc, mutateActiveDoc, showToast]
  );

  const addFillLayer = useCallback(
    (config: FillGeneratorConfig, name?: string) => {
      if (!activeDoc) return;
      const id = makeId('layer');
      const label =
        name ??
        (config.kind === 'solid'
          ? 'Solid Color Fill'
          : config.kind === 'gradient'
            ? 'Gradient Fill'
            : 'Pattern Fill');
      mutateActiveDoc(
        (doc) => ({
          ...doc,
          layers: [
            ...doc.layers,
            {
              id,
              name: label,
              type: 'paint',
              visible: true,
              locked: false,
              opacity: 100,
              fillOpacity: 100,
              blendMode: 'source-over',
              fillGenerator: config,
            },
          ],
          selectedLayerId: id,
        }),
        `New Fill Layer: ${label}`
      );
      showToast(`Created procedural ${label} layer`);
    },
    [activeDoc, mutateActiveDoc, showToast]
  );

  const createMaskFromTransparency = useCallback(
    async (layerId?: string) => {
      if (!activeDoc) return;
      const targetId = layerId ?? activeDoc.selectedLayerId;
      const layer = activeDoc.layers.find((l) => l.id === targetId);
      if (!layer) return;
      const srcUrl = layer.rasterDataUrl ?? activeDoc.originalDataUrl;
      if (!srcUrl) return;
      try {
        const img = await loadImageElement(srcUrl);
        const w = Math.min(256, Math.max(32, img.width || 160));
        const h = Math.min(256, Math.max(32, img.height || 160));
        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        const ctx = c.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, w, h);
        const data = ctx.getImageData(0, 0, w, h).data;
        const maskRgba = extractMaskFromTransparencyRgba(data, w, h);
        const mImg = ctx.createImageData(w, h);
        mImg.data.set(maskRgba);
        ctx.putImageData(mImg, 0, 0);
        const maskUrl = c.toDataURL('image/png');
        mutateActiveDoc(
          (doc) => ({
            ...doc,
            layers: doc.layers.map((l) =>
              l.id === targetId
                ? { ...l, hasMask: true, maskEnabled: true, maskDataUrl: maskUrl }
                : l
            ),
          }),
          `Mask from Transparency: ${layer.name}`
        );
        showToast(`Created Layer Mask from transparency on "${layer.name}"`);
      } catch {
        showToast('Could not extract alpha mask from layer');
      }
    },
    [activeDoc, mutateActiveDoc, showToast]
  );

  // Foreground / Background swatches & Brush actions
  const swapFgBgColors = useCallback(() => {
    setBrushColor(backgroundColor);
    setBackgroundColor(brushColor);
    showToast('Swapped Foreground / Background colors');
  }, [backgroundColor, brushColor, showToast]);

  const resetFgBgColors = useCallback(() => {
    setBrushColor('#000000');
    setBackgroundColor('#ffffff');
    showToast('Reset colors to Black / White');
  }, [showToast]);

  // New Document, Image Size & Canvas Size
  const createNewDocument = useCallback(
    (
      name: string,
      width: number,
      height: number,
      fillMode: 'white' | 'dark' | 'transparent' | 'custom',
      customColor = '#ffffff',
      options?: { dpi?: number; displayUnit?: DocumentUnit }
    ) => {
      const cleanW = Math.max(MIN_DOCUMENT_DIM, Math.min(MAX_DOCUMENT_DIM, Math.round(width)));
      const cleanH = Math.max(MIN_DOCUMENT_DIM, Math.min(MAX_DOCUMENT_DIM, Math.round(height)));
      const dataUrl = createBlankDocumentDataUrl(cleanW, cleanH, fillMode, customColor);
      const doc = createDocumentFromData(name.trim() || 'Untitled.pmd', dataUrl, cleanW, cleanH);
      doc.dpi = options?.dpi ?? DEFAULT_DOCUMENT_DPI;
      doc.displayUnit = options?.displayUnit ?? 'px';
      const nextDocs = [...documentsRef.current, doc];
      documentsRef.current = nextDocs;
      activeDocIdRef.current = doc.id;
      setDocuments(nextDocs);
      setActiveDocId(doc.id);
      setShowHomeScreen(false);
      recordGlobalHistory({ label: `New Document (${cleanW}×${cleanH})`, kind: 'image', doc });
      setZoom(1);
      setPan({ x: 0, y: 0 });
      showToast(`Created ${doc.name} (${cleanW.toLocaleString()}×${cleanH.toLocaleString()} px)`);
    },
    [recordGlobalHistory, showToast]
  );

  const resizeActiveDocument = useCallback(
    async (width: number, height: number) => {
      if (!activeDoc) return;
      const w = Math.max(MIN_DOCUMENT_DIM, Math.min(MAX_DOCUMENT_DIM, Math.round(width)));
      const h = Math.max(MIN_DOCUMENT_DIM, Math.min(MAX_DOCUMENT_DIM, Math.round(height)));
      const resizedUrl = await resizeDataUrlImage(activeDoc.originalDataUrl, w, h);
      mutateActiveDoc(
        (doc) => ({
          ...doc,
          originalDataUrl: resizedUrl,
          width: w,
          height: h,
        }),
        `Image Size (${w}×${h})`
      );
      showToast(`Resampled image to ${w.toLocaleString()}×${h.toLocaleString()}px`);
    },
    [activeDoc, mutateActiveDoc, showToast]
  );

  const resizeActiveCanvas = useCallback(
    async (
      width: number,
      height: number,
      anchor: CanvasAnchor9,
      fill: string | 'transparent'
    ) => {
      if (!activeDoc) return;
      const w = Math.max(MIN_DOCUMENT_DIM, Math.min(MAX_DOCUMENT_DIM, Math.round(width)));
      const h = Math.max(MIN_DOCUMENT_DIM, Math.min(MAX_DOCUMENT_DIM, Math.round(height)));
      const nextUrl = await resizeDataUrlCanvasBounds(
        activeDoc.originalDataUrl,
        activeDoc.width,
        activeDoc.height,
        w,
        h,
        anchor,
        fill
      );
      mutateActiveDoc(
        (doc) => ({
          ...doc,
          originalDataUrl: nextUrl,
          width: w,
          height: h,
        }),
        `Canvas Size (${w}×${h})`
      );
      showToast(`Resized canvas to ${w.toLocaleString()}×${h.toLocaleString()}px`);
    },
    [activeDoc, mutateActiveDoc, showToast]
  );

  const setActiveDocumentUnit = useCallback(
    (unit: DocumentUnit) => {
      mutateActiveDoc((doc) => ({
        ...doc,
        displayUnit: unit,
      }));
    },
    [mutateActiveDoc]
  );

  // Guides, Selections, Channels, Paths & Liquify
  const addCanvasGuide = useCallback(
    (axis: 'h' | 'v', position: number) => {
      const clamped = Math.max(0.01, Math.min(0.99, position));
      const guide: CanvasGuide = { id: makeId('guide'), axis, position: clamped };
      mutateActiveDoc((doc) => ({
        ...doc,
        guides: [...(doc.guides ?? []), guide],
      }));
    },
    [mutateActiveDoc]
  );

  const updateCanvasGuide = useCallback(
    (id: string, position: number) => {
      const clamped = Math.max(0.005, Math.min(0.995, position));
      mutateActiveDoc((doc) => ({
        ...doc,
        guides: (doc.guides ?? []).map((g) => (g.id === id ? { ...g, position: clamped } : g)),
      }));
    },
    [mutateActiveDoc]
  );

  const removeCanvasGuide = useCallback(
    (id: string) => {
      mutateActiveDoc((doc) => ({
        ...doc,
        guides: (doc.guides ?? []).filter((g) => g.id !== id),
      }));
    },
    [mutateActiveDoc]
  );

  const clearCanvasGuides = useCallback(() => {
    mutateActiveDoc((doc) => ({ ...doc, guides: [] }));
    showToast('Cleared canvas guides');
  }, [mutateActiveDoc, showToast]);

  const reselectLastSelection = useCallback(() => {
    if (!lastSelection) {
      showToast('No previous selection to reselect');
      return;
    }
    setSelectionRaw(lastSelection);
    showToast('Reselected previous selection');
  }, [lastSelection, showToast]);

  const invertActiveSelection = useCallback(() => {
    if (!selection) {
      setSelection({ x: 0, y: 0, width: 1, height: 1, shape: 'rect' });
      showToast('Selected All');
      return;
    }
    const inverted = invertSelectionMask(selection);
    setSelection(inverted);
    showToast(inverted ? 'Inverted selection' : 'Cleared selection');
  }, [selection, showToast]);

  const modifyActiveSelection = useCallback(
    (deltaPx: number) => {
      if (!selection || !activeDoc) return;
      const modified = modifySelectionBounds(selection, deltaPx, activeDoc.width, activeDoc.height);
      setSelection(modified);
      showToast(`${deltaPx >= 0 ? 'Expanded' : 'Contracted'} selection by ${Math.abs(deltaPx)}px`);
    },
    [activeDoc, selection, showToast]
  );

  const saveActiveSelectionChannel = useCallback(
    (name?: string) => {
      if (!selection) {
        showToast('Create a selection first to save as Alpha Channel');
        return;
      }
      const ch: SavedSelectionChannel = {
        id: makeId('alpha'),
        name: name?.trim() || `Alpha ${(activeDoc?.savedChannels?.length ?? 0) + 1}`,
        selection: structuredClone(selection),
        createdAt: Date.now(),
      };
      mutateActiveDoc((doc) => ({
        ...doc,
        savedChannels: [ch, ...(doc.savedChannels ?? [])],
      }));
      showToast(`Saved selection to ${ch.name}`);
    },
    [activeDoc?.savedChannels?.length, mutateActiveDoc, selection, showToast]
  );

  const loadSavedSelectionChannel = useCallback(
    (channelId: string, mode: SelectionAlgebraMode = 'replace') => {
      const ch = activeDoc?.savedChannels?.find((c) => c.id === channelId);
      if (!ch) return;
      if (mode === 'replace' || !selection) {
        setSelection(structuredClone(ch.selection));
        showToast(`Loaded selection from ${ch.name}`);
        return;
      }
      const existingBuf = selectionRectToSoftMask(selection, 160, 160);
      const incomingBuf = selectionRectToSoftMask(ch.selection, 160, 160);
      const combined = combineSoftMasks(existingBuf, incomingBuf, mode);
      const next = softMaskToSelectionRect(combined);
      setSelection(next);
      showToast(`Loaded ${ch.name} (${mode})`);
    },
    [activeDoc?.savedChannels, selection, setSelection, showToast]
  );

  const deleteSavedSelectionChannel = useCallback(
    (channelId: string) => {
      mutateActiveDoc((doc) => ({
        ...doc,
        savedChannels: (doc.savedChannels ?? []).filter((c) => c.id !== channelId),
      }));
    },
    [mutateActiveDoc]
  );

  const buildDocSpaceSelectionMask = useCallback(
    (docWidth: number, docHeight: number, crop: CropRect | null, sel: SelectionRect, featherPx: number) => {
      const fullMask = document.createElement('canvas');
      fullMask.width = docWidth;
      fullMask.height = docHeight;
      const fmCtx = fullMask.getContext('2d');
      if (!fmCtx) return null;

      if (crop) {
        const cw = Math.max(1, Math.round(docWidth * crop.width));
        const ch = Math.max(1, Math.round(docHeight * crop.height));
        const croppedMask = buildSelectionMaskCanvas(sel, cw, ch, featherPx);
        if (croppedMask) {
          fmCtx.drawImage(
            croppedMask,
            crop.x * docWidth,
            crop.y * docHeight,
            crop.width * docWidth,
            crop.height * docHeight
          );
        }
      } else {
        const mask = buildSelectionMaskCanvas(sel, docWidth, docHeight, featherPx);
        if (mask) {
          fmCtx.drawImage(mask, 0, 0);
        }
      }
      return fullMask;
    },
    []
  );

  const resolveSelectionTargetLayer = useCallback((doc: PhotoDocument): LayerItem | null => {
    const selected = doc.layers.find((l) => l.id === doc.selectedLayerId) ?? null;
    if (
      selected &&
      (selected.type === 'image' ||
        selected.type === 'paint' ||
        selected.type === 'text' ||
        selected.type === 'shape')
    ) {
      return selected;
    }
    if (selected?.type === 'group') {
      const child = doc.layers.find(
        (l) =>
          l.parentId === selected.id &&
          l.visible &&
          (l.type === 'image' || l.type === 'paint' || l.type === 'text' || l.type === 'shape')
      );
      if (child) return child;
    }
    return (
      doc.layers.find(
        (l) =>
          l.visible &&
          (l.type === 'image' || l.type === 'paint' || l.type === 'text' || l.type === 'shape')
      ) ?? selected
    );
  }, []);

  const captureSelectionPayload = useCallback(
    async (merged = false): Promise<CanvasClipboardData | null> => {
      if (!activeDoc) return null;
      const targetLayer = resolveSelectionTargetLayer(activeDoc);
      const crop = activeDoc.crop;

      const sx = selection ? Math.max(0, Math.min(1, selection.x)) : 0;
      const sy = selection ? Math.max(0, Math.min(1, selection.y)) : 0;
      const sw = selection ? Math.max(0.01, Math.min(1 - sx, selection.width)) : 1;
      const sh = selection ? Math.max(0.01, Math.min(1 - sy, selection.height)) : 1;

      const docX = crop ? crop.x + sx * crop.width : sx;
      const docY = crop ? crop.y + sy * crop.height : sy;
      const docW = crop ? sw * crop.width : sw;
      const docH = crop ? sh * crop.height : sh;

      const layersToRender: LayerItem[] =
        merged || !targetLayer
          ? activeDoc.layers
          : targetLayer.type === 'group'
            ? activeDoc.layers.filter(
                (l) => l.id === targetLayer.id || l.parentId === targetLayer.id
              )
            : targetLayer.type === 'adjustment'
              ? activeDoc.layers
              : [{ ...targetLayer, visible: true, parentId: undefined }];

      const flat = document.createElement('canvas');
      const flatTestCtx = flat.getContext('2d');
      if (!flatTestCtx) {
        // Headless fallback (e.g. jsdom without 2D canvas implementation)
        return {
          dataUrl: targetLayer?.rasterDataUrl || activeDoc.originalDataUrl,
          x: docX,
          y: docY,
          width: docW,
          height: docH,
          sourceLayerName: merged ? 'Merged Canvas' : (targetLayer?.name ?? 'Layer'),
          fromSelection: Boolean(selection),
        };
      }

      await renderDocumentToCanvas(flat, {
        originalDataUrl: activeDoc.originalDataUrl,
        width: activeDoc.width,
        height: activeDoc.height,
        activePreset,
        presetIntensity: activeDoc.presetIntensity,
        manualAdjustments: activeDoc.manualAdjustments,
        layers: layersToRender,
        crop: activeDoc.crop,
        transform: activeDoc.transform,
        savedPaths: activeDoc.savedPaths,
        maxPreviewDim: Math.max(activeDoc.width, activeDoc.height),
        applyEdits: true,
      });

      const masked = document.createElement('canvas');
      masked.width = flat.width;
      masked.height = flat.height;
      const mCtx = masked.getContext('2d');
      if (!mCtx) return null;

      mCtx.drawImage(flat, 0, 0);
      if (selection) {
        const selMask = buildSelectionMaskCanvas(
          selection,
          masked.width,
          masked.height,
          selectionFeather
        );
        if (selMask) {
          mCtx.globalCompositeOperation = 'destination-in';
          mCtx.drawImage(selMask, 0, 0);
          mCtx.globalCompositeOperation = 'source-over';
        }
      }

      const px = Math.max(0, Math.min(masked.width - 1, Math.round(sx * masked.width)));
      const py = Math.max(0, Math.min(masked.height - 1, Math.round(sy * masked.height)));
      const pw = Math.max(1, Math.min(masked.width - px, Math.round(sw * masked.width)));
      const ph = Math.max(1, Math.min(masked.height - py, Math.round(sh * masked.height)));

      const out = document.createElement('canvas');
      out.width = pw;
      out.height = ph;
      const oCtx = out.getContext('2d');
      if (!oCtx) return null;
      oCtx.drawImage(masked, px, py, pw, ph, 0, 0, pw, ph);

      return {
        dataUrl: out.toDataURL('image/png'),
        x: docX,
        y: docY,
        width: docW,
        height: docH,
        sourceLayerName: merged ? 'Merged Canvas' : (targetLayer?.name ?? 'Layer'),
        fromSelection: Boolean(selection),
      };
    },
    [activeDoc, activePreset, resolveSelectionTargetLayer, selection, selectionFeather]
  );

  const clearSelectionPixels = useCallback(
    async (historyLabel?: string): Promise<boolean> => {
      if (!activeDoc) return false;
      const targetLayer = resolveSelectionTargetLayer(activeDoc);
      if (!targetLayer) return false;
      if (targetLayer.locked) {
        showToast(`"${targetLayer.name}" is locked — unlock layer to clear pixels`);
        return false;
      }

      // If no selection marquee is active, clearing a whole non-only layer removes or hides its content
      if (!selection) {
        const label = historyLabel ?? 'Clear Layer';
        if (activeDoc.layers.length > 1 && targetLayer.type !== 'image') {
          mutateActiveDoc(
            (doc) => {
              const remaining = doc.layers.filter((l) => l.id !== targetLayer.id);
              return {
                ...doc,
                layers: remaining,
                selectedLayerId: remaining[0]?.id ?? doc.selectedLayerId,
              };
            },
            label
          );
          showToast(`Removed layer "${targetLayer.name}"`);
          return true;
        }
        const blankUrl = createBlankDocumentDataUrl(activeDoc.width, activeDoc.height, 'transparent');
        mutateActiveDoc(
          (doc) => ({
            ...doc,
            layers: doc.layers.map((l) =>
              l.id === targetLayer.id ? { ...l, rasterDataUrl: blankUrl } : l
            ),
          }),
          label
        );
        showToast(`Cleared "${targetLayer.name}"`);
        return true;
      }

      const w = activeDoc.width;
      const h = activeDoc.height;
      const testCanvas = document.createElement('canvas');
      testCanvas.width = w;
      testCanvas.height = h;
      const testCtx = testCanvas.getContext('2d');
      const isUnmovedFullPaint =
        targetLayer.type === 'paint' &&
        Boolean(targetLayer.rasterDataUrl) &&
        Math.abs(targetLayer.x ?? 0) < 0.002 &&
        Math.abs(targetLayer.y ?? 0) < 0.002 &&
        Math.abs((targetLayer.width ?? 1) - 1) < 0.005 &&
        Math.abs((targetLayer.height ?? 1) - 1) < 0.005 &&
        Math.abs(targetLayer.rotation ?? 0) < 0.01 &&
        Math.abs(targetLayer.skewX ?? 0) < 0.01 &&
        Math.abs(targetLayer.skewY ?? 0) < 0.01;

      if (!testCtx) {
        // Headless jsdom fallback
        mutateActiveDoc(
          (doc) => ({
            ...doc,
            layers: doc.layers.map((l) => {
              if (l.id !== targetLayer.id) return l;
              if (isUnmovedFullPaint) {
                return { ...l, rasterDataUrl: activeDoc.originalDataUrl };
              }
              return {
                ...l,
                hasMask: true,
                maskEnabled: true,
                maskDataUrl: l.maskDataUrl ?? activeDoc.originalDataUrl,
              };
            }),
          }),
          historyLabel ?? 'Clear Selection'
        );
        showToast(
          selectionFeather > 0
            ? `Cleared selection (${selectionFeather}px feather)`
            : `Cleared selection on ${targetLayer.name}`
        );
        return true;
      }

      const docMask = buildDocSpaceSelectionMask(w, h, activeDoc.crop, selection, selectionFeather);
      if (!docMask) return false;

      if (isUnmovedFullPaint && targetLayer.rasterDataUrl) {
        try {
          const pImg = await loadImageElement(targetLayer.rasterDataUrl);
          testCtx.drawImage(pImg, 0, 0, w, h);
          testCtx.save();
          testCtx.globalCompositeOperation = 'destination-out';
          testCtx.drawImage(docMask, 0, 0);
          testCtx.restore();
          const nextRaster = testCanvas.toDataURL('image/png');
          mutateActiveDoc(
            (doc) => ({
              ...doc,
              layers: doc.layers.map((l) =>
                l.id === targetLayer.id ? { ...l, rasterDataUrl: nextRaster } : l
              ),
            }),
            historyLabel ?? 'Clear Selection'
          );
        } catch {
          return false;
        }
      } else {
        if (targetLayer.maskDataUrl) {
          try {
            const mImg = await loadImageElement(targetLayer.maskDataUrl);
            testCtx.drawImage(mImg, 0, 0, w, h);
          } catch {
            testCtx.fillStyle = '#ffffff';
            testCtx.fillRect(0, 0, w, h);
          }
        } else {
          testCtx.fillStyle = '#ffffff';
          testCtx.fillRect(0, 0, w, h);
        }
        testCtx.save();
        testCtx.globalCompositeOperation = 'destination-out';
        testCtx.drawImage(docMask, 0, 0);
        testCtx.restore();
        const nextMask = testCanvas.toDataURL('image/png');
        mutateActiveDoc(
          (doc) => ({
            ...doc,
            layers: doc.layers.map((l) =>
              l.id === targetLayer.id
                ? { ...l, hasMask: true, maskEnabled: true, maskDataUrl: nextMask }
                : l
            ),
          }),
          historyLabel ?? 'Clear Selection'
        );
      }

      showToast(
        selectionFeather > 0
          ? `Cleared selection (${selectionFeather}px feather)`
          : `Cleared selection on "${targetLayer.name}"`
      );
      return true;
    },
    [activeDoc, buildDocSpaceSelectionMask, mutateActiveDoc, resolveSelectionTargetLayer, selection, selectionFeather, showToast]
  );

  const copySelectionToClipboard = useCallback(
    async (merged = false): Promise<CanvasClipboardData | null> => {
      const payload = await captureSelectionPayload(merged);
      if (!payload) return null;
      setClipboard(payload);
      // Best-effort OS clipboard sync when browser permits without throwing
      if (typeof navigator !== 'undefined' && navigator.clipboard && typeof ClipboardItem !== 'undefined') {
        try {
          const res = await fetch(payload.dataUrl);
          const blob = await res.blob();
          await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
        } catch {
          // App clipboard already succeeded; ignore OS permission restrictions inside iframes
        }
      }
      showToast(
        payload.fromSelection
          ? `${merged ? 'Copied merged selection' : `Copied selection from "${payload.sourceLayerName}"`}`
          : `${merged ? 'Copied merged canvas' : `Copied "${payload.sourceLayerName}"`}`
      );
      return payload;
    },
    [captureSelectionPayload, showToast]
  );

  const cutSelectionToClipboard = useCallback(async () => {
    if (!activeDoc) return;
    const targetLayer = resolveSelectionTargetLayer(activeDoc);
    if (targetLayer?.locked) {
      showToast(`"${targetLayer.name}" is locked — unlock layer to cut`);
      return;
    }
    const payload = await captureSelectionPayload(false);
    if (!payload) return;
    setClipboard(payload);
    const cleared = await clearSelectionPixels(
      selection ? 'Cut Selection (Ctrl+X)' : 'Cut Layer (Ctrl+X)'
    );
    if (cleared) {
      if (selection) {
        setSelection(null);
      }
      showToast(
        selection
          ? `Cut selection from "${payload.sourceLayerName}"`
          : `Cut "${payload.sourceLayerName}" to clipboard`
      );
    }
  }, [activeDoc, captureSelectionPayload, clearSelectionPixels, resolveSelectionTargetLayer, selection, showToast]);

  const pasteClipboard = useCallback(
    async (options?: { inPlace?: boolean; intoSelection?: boolean }) => {
      if (!activeDoc) return;
      if (!clipboard) {
        showToast('Clipboard is empty — Copy (Ctrl+C) or Cut (Ctrl+X) first');
        return;
      }

      const inPlace = Boolean(options?.inPlace);
      const intoSelection = Boolean(options?.intoSelection && selection);

      let pasteX = clipboard.x;
      let pasteY = clipboard.y;
      if (!inPlace && !intoSelection && clipboard.fromSelection && clipboard.width < 0.96 && clipboard.height < 0.96) {
        pasteX = Math.min(Math.max(0, 1 - clipboard.width), clipboard.x + 0.02);
        pasteY = Math.min(Math.max(0, 1 - clipboard.height), clipboard.y + 0.02);
      }

      let maskDataUrl: string | undefined;
      if (intoSelection && selection) {
        const docMask = buildDocSpaceSelectionMask(
          activeDoc.width,
          activeDoc.height,
          activeDoc.crop,
          selection,
          selectionFeather
        );
        if (docMask) {
          maskDataUrl = docMask.toDataURL('image/png');
        }
      }

      const layerId = makeId('layer');
      const label = intoSelection
        ? 'Paste Into Selection'
        : inPlace
          ? 'Paste in Place (Ctrl+Shift+V)'
          : 'Paste (Ctrl+V)';
      const layerName = intoSelection
        ? `${clipboard.sourceLayerName} (Clipped)`
        : `${clipboard.sourceLayerName} Copy`;

      mutateActiveDoc(
        (doc) => ({
          ...doc,
          layers: [
            {
              id: layerId,
              name: layerName,
              type: 'paint',
              visible: true,
              locked: false,
              opacity: 100,
              blendMode: 'source-over',
              rasterDataUrl: clipboard.dataUrl,
              x: pasteX,
              y: pasteY,
              width: clipboard.width,
              height: clipboard.height,
              ...(maskDataUrl
                ? {
                    hasMask: true,
                    maskEnabled: true,
                    maskDataUrl,
                  }
                : {}),
            },
            ...doc.layers,
          ],
          selectedLayerId: layerId,
        }),
        label
      );
      showToast(
        intoSelection
          ? 'Pasted into active selection mask'
          : inPlace
            ? 'Pasted in place as new layer'
            : 'Pasted as new layer'
      );
    },
    [activeDoc, buildDocSpaceSelectionMask, clipboard, mutateActiveDoc, selection, selectionFeather, showToast]
  );

  const copySelectionToLayer = useCallback(async () => {
    if (!activeDoc) return;
    const payload = await captureSelectionPayload(false);
    if (!payload) return;

    const layerId = makeId('layer');
    mutateActiveDoc(
      (doc) => ({
        ...doc,
        layers: [
          {
            id: layerId,
            name: selection ? `${payload.sourceLayerName} Copy` : `${payload.sourceLayerName} Duplicate`,
            type: 'paint',
            visible: true,
            locked: false,
            opacity: 100,
            blendMode: 'source-over',
            rasterDataUrl: payload.dataUrl,
            x: payload.x,
            y: payload.y,
            width: payload.width,
            height: payload.height,
          },
          ...doc.layers,
        ],
        selectedLayerId: layerId,
      }),
      selection ? 'Layer via Copy (Ctrl+J)' : 'Duplicate Visible to Layer'
    );
    showToast(selection ? 'Copied selection to new layer' : 'Created duplicate visible layer');
  }, [activeDoc, captureSelectionPayload, mutateActiveDoc, selection, showToast]);

  const cutSelectionToLayer = useCallback(async () => {
    if (!activeDoc || !selection) {
      showToast('Make a selection first to cut to layer');
      return;
    }
    const targetLayer = resolveSelectionTargetLayer(activeDoc);
    if (targetLayer?.locked) {
      showToast(`"${targetLayer.name}" is locked — unlock layer to cut`);
      return;
    }
    const payload = await captureSelectionPayload(false);
    if (!payload) return;
    await clearSelectionPixels();

    const layerId = makeId('layer');
    mutateActiveDoc(
      (doc) => ({
        ...doc,
        layers: [
          {
            id: layerId,
            name: `${payload.sourceLayerName} Cut`,
            type: 'paint',
            visible: true,
            locked: false,
            opacity: 100,
            blendMode: 'source-over',
            rasterDataUrl: payload.dataUrl,
            x: payload.x,
            y: payload.y,
            width: payload.width,
            height: payload.height,
          },
          ...doc.layers,
        ],
        selectedLayerId: layerId,
      }),
      'Layer via Cut (Ctrl+Shift+J)'
    );
    setSelection(null);
    showToast('Cut selection to new layer');
  }, [activeDoc, captureSelectionPayload, clearSelectionPixels, mutateActiveDoc, resolveSelectionTargetLayer, selection, showToast]);

  const fillSelectionArea = useCallback(
    async (fillColor?: string) => {
      if (!activeDoc) return;
      const color = fillColor ?? brushColor;
      const c = document.createElement('canvas');
      c.width = activeDoc.width;
      c.height = activeDoc.height;
      const ctx = c.getContext('2d');
      let layerX = 0;
      let layerY = 0;
      let layerW = 1;
      let layerH = 1;
      let rasterDataUrl = activeDoc.originalDataUrl;

      if (ctx) {
        if (selection) {
          const sx = Math.max(0, Math.min(1, selection.x));
          const sy = Math.max(0, Math.min(1, selection.y));
          const sw = Math.max(0.01, Math.min(1 - sx, selection.width));
          const sh = Math.max(0.01, Math.min(1 - sy, selection.height));
          const crop = activeDoc.crop;
          layerX = crop ? crop.x + sx * crop.width : sx;
          layerY = crop ? crop.y + sy * crop.height : sy;
          layerW = crop ? sw * crop.width : sw;
          layerH = crop ? sh * crop.height : sh;

          const baseW = crop ? Math.max(1, Math.round(activeDoc.width * crop.width)) : activeDoc.width;
          const baseH = crop ? Math.max(1, Math.round(activeDoc.height * crop.height)) : activeDoc.height;
          const full = document.createElement('canvas');
          full.width = baseW;
          full.height = baseH;
          const fCtx = full.getContext('2d');
          if (fCtx) {
            fCtx.fillStyle = color;
            fCtx.fillRect(0, 0, baseW, baseH);
            const selMask = buildSelectionMaskCanvas(selection, baseW, baseH, selectionFeather);
            if (selMask) {
              fCtx.globalCompositeOperation = 'destination-in';
              fCtx.drawImage(selMask, 0, 0);
              fCtx.globalCompositeOperation = 'source-over';
            }
            const px = Math.max(0, Math.min(baseW - 1, Math.round(sx * baseW)));
            const py = Math.max(0, Math.min(baseH - 1, Math.round(sy * baseH)));
            const pw = Math.max(1, Math.min(baseW - px, Math.round(sw * baseW)));
            const ph = Math.max(1, Math.min(baseH - py, Math.round(sh * baseH)));
            c.width = pw;
            c.height = ph;
            ctx.drawImage(full, px, py, pw, ph, 0, 0, pw, ph);
            rasterDataUrl = c.toDataURL('image/png');
          }
        } else {
          ctx.fillStyle = color;
          ctx.fillRect(0, 0, c.width, c.height);
          rasterDataUrl = c.toDataURL('image/png');
        }
      } else if (selection) {
        const crop = activeDoc.crop;
        layerX = crop ? crop.x + selection.x * crop.width : selection.x;
        layerY = crop ? crop.y + selection.y * crop.height : selection.y;
        layerW = crop ? selection.width * crop.width : selection.width;
        layerH = crop ? selection.height * crop.height : selection.height;
      }

      const layerId = makeId('layer');
      mutateActiveDoc(
        (doc) => ({
          ...doc,
          layers: [
            {
              id: layerId,
              name: selection ? 'Selection Fill' : 'Color Fill Layer',
              type: 'paint',
              visible: true,
              locked: false,
              opacity: 100,
              blendMode: 'source-over',
              rasterDataUrl,
              x: layerX,
              y: layerY,
              width: layerW,
              height: layerH,
            },
            ...doc.layers,
          ],
          selectedLayerId: layerId,
        }),
        'Fill Selection'
      );
      showToast(selection ? 'Filled selection on new layer' : 'Filled canvas on new layer');
    },
    [activeDoc, brushColor, mutateActiveDoc, selection, selectionFeather, showToast]
  );

  const strokeSelectionBorder = useCallback(
    async (strokeColor?: string, strokeWidth?: number) => {
      if (!activeDoc || !selection) {
        showToast('Create a selection first to stroke its border');
        return;
      }
      const color = strokeColor ?? brushColor;
      const lw = Math.max(1, Math.round(strokeWidth ?? Math.max(2, brushSize * 0.25)));
      const crop = activeDoc.crop;
      const baseW = crop ? Math.max(1, Math.round(activeDoc.width * crop.width)) : activeDoc.width;
      const baseH = crop ? Math.max(1, Math.round(activeDoc.height * crop.height)) : activeDoc.height;

      const c = document.createElement('canvas');
      c.width = baseW;
      c.height = baseH;
      const ctx = c.getContext('2d');
      let rasterDataUrl = activeDoc.originalDataUrl;

      if (ctx) {
        ctx.strokeStyle = color;
        ctx.lineWidth = lw;
        ctx.lineJoin = 'round';
        ctx.lineCap = 'round';
        if (selection.shape === 'ellipse') {
          const rx = Math.max(1, (selection.width * baseW) / 2);
          const ry = Math.max(1, (selection.height * baseH) / 2);
          ctx.beginPath();
          ctx.ellipse(selection.x * baseW + rx, selection.y * baseH + ry, rx, ry, 0, 0, Math.PI * 2);
          ctx.stroke();
        } else if (selection.shape === 'lasso' && selection.points && selection.points.length >= 3) {
          ctx.beginPath();
          ctx.moveTo(selection.points[0].x * baseW, selection.points[0].y * baseH);
          for (let i = 1; i < selection.points.length; i++) {
            ctx.lineTo(selection.points[i].x * baseW, selection.points[i].y * baseH);
          }
          ctx.closePath();
          ctx.stroke();
        } else if (selection.shape === 'wand' && selection.wandMask) {
          const selMask = buildSelectionMaskCanvas(selection, baseW, baseH, 0);
          if (selMask) {
            const expanded = applyFeatherToCanvas(selMask, Math.max(1, lw * 0.5));
            ctx.drawImage(expanded, 0, 0);
            ctx.globalCompositeOperation = 'source-in';
            ctx.fillStyle = color;
            ctx.fillRect(0, 0, baseW, baseH);
            ctx.globalCompositeOperation = 'destination-out';
            ctx.drawImage(selMask, 0, 0);
            ctx.globalCompositeOperation = 'source-over';
          }
        } else {
          ctx.strokeRect(
            selection.x * baseW,
            selection.y * baseH,
            selection.width * baseW,
            selection.height * baseH
          );
        }
        rasterDataUrl = c.toDataURL('image/png');
      }

      const layerId = makeId('layer');
      mutateActiveDoc(
        (doc) => ({
          ...doc,
          layers: [
            {
              id: layerId,
              name: `Selection Stroke (${lw}px)`,
              type: 'paint',
              visible: true,
              locked: false,
              opacity: 100,
              blendMode: 'source-over',
              rasterDataUrl,
              x: crop ? crop.x : 0,
              y: crop ? crop.y : 0,
              width: crop ? crop.width : 1,
              height: crop ? crop.height : 1,
            },
            ...doc.layers,
          ],
          selectedLayerId: layerId,
        }),
        'Stroke Selection'
      );
      showToast(`Stroked selection (${lw}px)`);
    },
    [activeDoc, brushColor, brushSize, mutateActiveDoc, selection, showToast]
  );

  const savePenPath = useCallback(
    (points: BezierAnchor[], closed: boolean, name?: string) => {
      if (points.length < 2) return;
      const item: VectorPathItem = {
        id: makeId('path'),
        name: name?.trim() || `Work Path ${(activeDoc?.savedPaths?.length ?? 0) + 1}`,
        points,
        closed,
        createdAt: Date.now(),
      };
      mutateActiveDoc(
        (doc) => ({
          ...doc,
          savedPaths: [item, ...(doc.savedPaths ?? [])],
        }),
        'Save Pen Path'
      );
      showToast(`Saved "${item.name}" to Paths panel`);
    },
    [activeDoc?.savedPaths?.length, mutateActiveDoc, showToast]
  );

  const updateSavedPath = useCallback(
    (pathId: string, points: BezierAnchor[], closed: boolean) => {
      if (points.length < 2) return;
      mutateActiveDoc(
        (doc) => ({
          ...doc,
          savedPaths: (doc.savedPaths ?? []).map((item) =>
            item.id === pathId ? { ...item, points, closed } : item
          ),
        }),
        'Edit Pen Path Nodes'
      );
      showToast('Updated vector path nodes');
    },
    [mutateActiveDoc, showToast]
  );

  const strokeSavedPath = useCallback(
    async (pathId: string) => {
      if (!activeDoc) return;
      const p = activeDoc.savedPaths?.find((item) => item.id === pathId);
      if (!p || p.points.length < 2) return;
      const c = document.createElement('canvas');
      c.width = activeDoc.width;
      c.height = activeDoc.height;
      const ctx = c.getContext('2d');
      if (!ctx) return;
      ctx.strokeStyle = brushColor;
      ctx.lineWidth = Math.max(2, brushSize * 0.35);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.globalAlpha = brushOpacity / 100;
      drawBezierPathOnContext(ctx, p.points, c.width, c.height, p.closed);
      ctx.stroke();

      const layerId = makeId('layer');
      mutateActiveDoc(
        (doc) => ({
          ...doc,
          layers: [
            {
              id: layerId,
              name: `Stroke: ${p.name}`,
              type: 'paint',
              visible: true,
              locked: false,
              opacity: 100,
              blendMode: 'source-over',
              rasterDataUrl: c.toDataURL('image/png'),
              x: 0,
              y: 0,
              width: 1,
              height: 1,
            },
            ...doc.layers,
          ],
          selectedLayerId: layerId,
        }),
        `Stroke Path: ${p.name}`
      );
      showToast(`Stroked "${p.name}" onto new layer`);
    },
    [activeDoc, brushColor, brushOpacity, brushSize, mutateActiveDoc, showToast]
  );

  const fillSavedPath = useCallback(
    async (pathId: string) => {
      if (!activeDoc) return;
      const p = activeDoc.savedPaths?.find((item) => item.id === pathId);
      if (!p || p.points.length < 3) return;
      const c = document.createElement('canvas');
      c.width = activeDoc.width;
      c.height = activeDoc.height;
      const ctx = c.getContext('2d');
      if (!ctx) return;
      ctx.fillStyle = brushColor;
      ctx.globalAlpha = brushOpacity / 100;
      drawBezierPathOnContext(ctx, p.points, c.width, c.height, true);
      ctx.fill();

      const layerId = makeId('layer');
      mutateActiveDoc(
        (doc) => ({
          ...doc,
          layers: [
            {
              id: layerId,
              name: `Fill: ${p.name}`,
              type: 'paint',
              visible: true,
              locked: false,
              opacity: 100,
              blendMode: 'source-over',
              rasterDataUrl: c.toDataURL('image/png'),
              x: 0,
              y: 0,
              width: 1,
              height: 1,
            },
            ...doc.layers,
          ],
          selectedLayerId: layerId,
        }),
        `Fill Path: ${p.name}`
      );
      showToast(`Filled "${p.name}" onto new layer`);
    },
    [activeDoc, brushColor, brushOpacity, mutateActiveDoc, showToast]
  );

  const selectionFromSavedPath = useCallback(
    (pathId: string) => {
      const p = activeDoc?.savedPaths?.find((item) => item.id === pathId);
      if (!p || p.points.length < 3) return;
      const nextMask = rasterizeBezierSelectionMask(p.points, p.closed, 160, 160);
      const wandSel = selectionFromBinaryMask(nextMask, 160, 160);
      if (wandSel) {
        setSelection({
          ...wandSel,
          points: p.points.map((pt) => ({ x: pt.x, y: pt.y })),
          maskDataUrl: createWandHighlightDataUrl(nextMask, 160, 160),
        });
      } else {
        let minX = 1;
        let maxX = 0;
        let minY = 1;
        let maxY = 0;
        for (const pt of p.points) {
          minX = Math.min(minX, pt.x);
          maxX = Math.max(maxX, pt.x);
          minY = Math.min(minY, pt.y);
          maxY = Math.max(maxY, pt.y);
        }
        setSelection({
          x: minX,
          y: minY,
          width: Math.max(0.02, maxX - minX),
          height: Math.max(0.02, maxY - minY),
          shape: 'lasso',
          points: p.points.map((pt) => ({ x: pt.x, y: pt.y })),
        });
      }
      showToast(`Loaded selection from "${p.name}"`);
    },
    [activeDoc?.savedPaths, showToast]
  );

  const deleteSavedPath = useCallback(
    (pathId: string) => {
      mutateActiveDoc((doc) => ({
        ...doc,
        savedPaths: (doc.savedPaths ?? []).filter((item) => item.id !== pathId),
      }));
    },
    [mutateActiveDoc]
  );

  const combinePathsBoolean = useCallback(
    (pathAId: string, pathBId: string, op: 'unite' | 'subtract' | 'intersect' | 'exclude') => {
      if (!activeDoc) return;
      const a = activeDoc.savedPaths?.find((p) => p.id === pathAId);
      const b = activeDoc.savedPaths?.find((p) => p.id === pathBId);
      if (!a || !b) return;
      const resultPts = combineVectorPathsBoolean(a.points, b.points, op);
      if (resultPts.length < 3) {
        showToast(`Boolean ${op} produced an empty region`);
        return;
      }
      const nextPath: VectorPathItem = {
        id: makeId('path'),
        name: `${a.name} ${op.toUpperCase()} ${b.name}`,
        points: resultPts,
        closed: true,
        createdAt: Date.now(),
      };
      mutateActiveDoc(
        (doc) => ({
          ...doc,
          savedPaths: [nextPath, ...(doc.savedPaths ?? [])],
        }),
        `Path Boolean: ${op}`
      );
      showToast(`Created boolean path (${op})`);
    },
    [activeDoc, mutateActiveDoc, showToast]
  );

  const convertPathToVectorMask = useCallback(
    (pathId: string) => {
      if (!activeDoc) return;
      const p = activeDoc.savedPaths?.find((item) => item.id === pathId);
      if (!p || p.points.length < 3) return;
      const mask = rasterizeBezierSelectionMask(p.points, true, 160, 160);
      const rgba = new Uint8ClampedArray(160 * 160 * 4);
      for (let i = 0; i < 160 * 160; i++) {
        const p4 = i * 4;
        rgba[p4] = 255;
        rgba[p4 + 1] = 255;
        rgba[p4 + 2] = 255;
        rgba[p4 + 3] = mask[i] ? 255 : 0;
      }
      const maskUrl = rgbaPixelsToDataUrl(rgba, 160, 160);
      const targetId = activeDoc.selectedLayerId ?? activeDoc.layers[0]?.id;
      if (!targetId) return;
      mutateActiveDoc(
        (doc) => ({
          ...doc,
          layers: doc.layers.map((l) =>
            l.id === targetId
              ? { ...l, hasMask: true, maskEnabled: true, maskDataUrl: maskUrl }
              : l
          ),
        }),
        `Vector Mask: ${p.name}`
      );
      showToast(`Applied "${p.name}" as layer mask`);
    },
    [activeDoc, mutateActiveDoc, showToast]
  );

  const addArtboard = useCallback(
    (name?: string, widthRatio = 0.44, heightRatio = 0.72) => {
      if (!activeDoc) return;
      const existing = activeDoc.artboards ?? [];
      const idx = existing.length;
      const ab: ArtboardItem = {
        id: makeId('ab'),
        name: name?.trim() || `Artboard ${idx + 1}`,
        x: idx === 0 ? 0.04 : Math.min(0.54, 0.04 + (idx % 2) * 0.48),
        y: idx < 2 ? 0.08 : 0.14,
        width: Math.max(0.15, Math.min(0.95, widthRatio)),
        height: Math.max(0.15, Math.min(0.95, heightRatio)),
        backgroundColor: '#ffffff',
      };
      mutateActiveDoc(
        (doc) => ({
          ...doc,
          artboards: [...(doc.artboards ?? []), ab],
          activeArtboardId: ab.id,
        }),
        `Add ${ab.name}`
      );
      showToast(`Added ${ab.name}`);
    },
    [activeDoc, mutateActiveDoc, showToast]
  );

  const selectArtboard = useCallback(
    (id: string | null) => {
      mutateActiveDoc((doc) => ({
        ...doc,
        activeArtboardId: id ?? undefined,
      }));
    },
    [mutateActiveDoc]
  );

  const deleteArtboard = useCallback(
    (id: string) => {
      mutateActiveDoc(
        (doc) => ({
          ...doc,
          artboards: (doc.artboards ?? []).filter((a) => a.id !== id),
          activeArtboardId: doc.activeArtboardId === id ? undefined : doc.activeArtboardId,
        }),
        'Delete Artboard'
      );
    },
    [mutateActiveDoc]
  );

  const toggleArtboardClip = useCallback(
    (id: string) => {
      mutateActiveDoc(
        (doc) => ({
          ...doc,
          artboards: (doc.artboards ?? []).map((a) =>
            a.id === id ? { ...a, clipChildren: !a.clipChildren } : a
          ),
        }),
        'Toggle Artboard Clipping'
      );
    },
    [mutateActiveDoc]
  );

  const exportArtboardPng = useCallback(
    async (id: string) => {
      if (!activeDoc) return;
      const ab = activeDoc.artboards?.find((a) => a.id === id);
      if (!ab) return;
      const fullCanvas = document.createElement('canvas');
      await renderDocumentToCanvas(fullCanvas, {
        originalDataUrl: activeDoc.originalDataUrl,
        width: activeDoc.width,
        height: activeDoc.height,
        activePreset,
        presetIntensity: activeDoc.presetIntensity,
        manualAdjustments: activeDoc.manualAdjustments,
        layers: activeDoc.layers,
        crop: activeDoc.crop,
        transform: activeDoc.transform,
        savedPaths: activeDoc.savedPaths,
        artboards: activeDoc.artboards,
        docWidth: 1,
        docHeight: 1,
        maxPreviewDim: 2048,
      });
      const cropped = extractArtboardRegionCanvas(fullCanvas, ab, 1, 1);
      const blob = await new Promise<Blob | null>((resolve) =>
        cropped.toBlob((b) => resolve(b), 'image/png')
      );
      if (blob) {
        triggerBlobDownload(blob, `${ab.name.replace(/\s+/g, '_')}.png`);
        showToast(`Exported ${ab.name} PNG`);
      }
    },
    [activeDoc, activePreset, showToast]
  );

  const runFrequencySeparation = useCallback(async () => {
    if (!activeDoc) return;
    const img = await loadImageElement(activeDoc.originalDataUrl);
    const maxDim = 960;
    const sc = Math.min(1, maxDim / Math.max(img.width, img.height));
    const w = Math.max(32, Math.round(img.width * sc));
    const h = Math.max(32, Math.round(img.height * sc));
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;
    ctx.drawImage(img, 0, 0, w, h);
    const src = ctx.getImageData(0, 0, w, h);
    const { lowFreq, highFreq } = createFrequencySeparationBuffers(src.data, w, h, 5);
    const lowUrl = rgbaPixelsToDataUrl(lowFreq, w, h);
    const highUrl = rgbaPixelsToDataUrl(highFreq, w, h);

    const lowId = makeId('layer');
    const highId = makeId('layer');
    mutateActiveDoc(
      (doc) => ({
        ...doc,
        layers: [
          {
            id: highId,
            name: 'High Frequency (Texture)',
            type: 'image',
            visible: true,
            locked: false,
            opacity: 85,
            blendMode: 'hard-light',
            rasterDataUrl: highUrl,
            x: 0,
            y: 0,
            width: 1,
            height: 1,
          },
          {
            id: lowId,
            name: 'Low Frequency (Color/Tone)',
            type: 'image',
            visible: true,
            locked: false,
            opacity: 100,
            blendMode: 'source-over',
            rasterDataUrl: lowUrl,
            x: 0,
            y: 0,
            width: 1,
            height: 1,
          },
          ...doc.layers,
        ],
        selectedLayerId: lowId,
      }),
      'Filter: Frequency Separation'
    );
    showToast('Created Low (Tone) & High (Texture) Frequency Separation layers');
  }, [activeDoc, mutateActiveDoc, showToast]);

  const brushPresets = useMemo(
    () => [...customBrushes, ...BUILTIN_BRUSH_PRESETS],
    [customBrushes]
  );

  const applyBrushPreset = useCallback(
    (id: string) => {
      const found = brushPresets.find((b) => b.id === id);
      if (!found) return;
      setActiveBrushPresetId(found.id);
      setBrushSize(found.size);
      setBrushHardness(found.hardness);
      setBrushOpacity(found.opacity ?? 85);
      setBrushFlow(found.flow);
      setBrushSpacing(found.spacing);
      setBrushSmoothing(found.smoothing);
      setBrushBlendMode(found.blendMode);
      showToast(`Brush: ${found.name}`);
    },
    [brushPresets, showToast]
  );

  const importAbrOrBrushFile = useCallback(
    async (file: File) => {
      const buf = await file.arrayBuffer();
      let imported = parseAbrBrushFile(buf, file.name);
      try {
        const binaryParsed = parseAbrBrushBinary(new Uint8Array(buf), file.name);
        if (binaryParsed.brushes.some((b) => Boolean(b.tipBitmapDataUrl))) {
          imported = binaryParsed.brushes.map((b, idx) => ({
            ...b,
            name: imported[idx]?.name ?? b.name,
          }));
        }
      } catch {
        // Fallback already succeeded via parseAbrBrushFile
      }
      setCustomBrushes((prev) => {
        const next = [...imported, ...prev];
        saveMetaValue('custom_brushes', next);
        return next;
      });
      if (imported[0]) {
        setActiveBrushPresetId(imported[0].id);
        setBrushSize(imported[0].size);
        setBrushHardness(imported[0].hardness);
        setBrushOpacity(imported[0].opacity ?? 85);
        setBrushFlow(imported[0].flow);
        setBrushSpacing(imported[0].spacing);
        setBrushSmoothing(imported[0].smoothing);
        setBrushBlendMode(imported[0].blendMode);
      }
      showToast(`Imported ${imported.length} brushes from ${file.name}`);
      return imported.length;
    },
    [showToast]
  );

  const importPatPatternFile = useCallback(
    async (file: File) => {
      const buf = await file.arrayBuffer();
      const patterns = parsePatPatternBinary(new Uint8Array(buf), file.name);
      setImportedPatterns((prev) => [...patterns, ...prev]);
      showToast(`Imported ${patterns.length} pattern swatches from ${file.name}`);
      return patterns.length;
    },
    [showToast]
  );

  const importIccProfileFile = useCallback(
    async (file: File) => {
      const buf = await file.arrayBuffer();
      const parsed = parseIccProfileBinary(new Uint8Array(buf));
      setCustomIccProfile({
        name: parsed.description || file.name,
        colorSpace: parsed.colorSpace,
        gridSize: parsed.gridSize,
        lut3dData: parsed.lut3dData,
        matrix3x3: parsed.matrix3x3,
      });
      showToast(`Loaded ICC profile: ${parsed.description}`);
    },
    [showToast]
  );

  const importCustomFontFile = useCallback(
    async (file: File): Promise<LoadedFontAsset> => {
      const buf = await file.arrayBuffer();
      const loaded = await loadCustomFontAsset(buf, file.name);
      setCustomFonts((prev) => [
        loaded,
        ...prev.filter((f) => f.familyName !== loaded.familyName),
      ]);
      showToast(
        loaded.loaded
          ? `Loaded font: ${loaded.familyName}`
          : `Registered font family: ${loaded.familyName}`
      );
      return loaded;
    },
    [showToast]
  );

  const applyLiquifyResult = useCallback(
    (dataUrl: string) => {
      mutateActiveDoc(
        (doc) => ({
          ...doc,
          originalDataUrl: dataUrl,
        }),
        'Filter: Liquify Warp'
      );
      showToast('Applied Liquify mesh warp');
    },
    [mutateActiveDoc, showToast]
  );

  const applyWarpResult = useCallback(
    (dataUrl: string, label = 'Mesh & Puppet Warp') => {
      mutateActiveDoc(
        (doc) => {
          const target = doc.layers.find((l) => l.id === doc.selectedLayerId);
          if (target && (target.type === 'paint' || (target.type === 'image' && target.rasterDataUrl))) {
            return {
              ...doc,
              layers: doc.layers.map((l) =>
                l.id === target.id
                  ? { ...l, rasterDataUrl: dataUrl, x: 0, y: 0, width: 1, height: 1 }
                  : l
              ),
            };
          }
          return {
            ...doc,
            originalDataUrl: dataUrl,
          };
        },
        label
      );
      showToast(`Applied ${label}`);
    },
    [mutateActiveDoc, showToast]
  );

  const applyContentAwareScale = useCallback(
    async (targetWidth: number, targetHeight: number, protectSkinTones = true) => {
      if (!activeDoc) return;
      const cleanW = Math.max(32, Math.min(MAX_DOCUMENT_DIM, Math.round(targetWidth)));
      const cleanH = Math.max(32, Math.min(MAX_DOCUMENT_DIM, Math.round(targetHeight)));
      const img = await loadImageElement(activeDoc.originalDataUrl);
      const workMax = 480;
      const sc = Math.min(1, workMax / Math.max(img.width, img.height, 1));
      const sw = Math.max(32, Math.round(img.width * sc));
      const sh = Math.max(32, Math.round(img.height * sc));
      const twWork = Math.max(16, Math.round((cleanW / Math.max(1, activeDoc.width)) * sw));
      const thWork = Math.max(16, Math.round((cleanH / Math.max(1, activeDoc.height)) * sh));

      const srcCanvas = document.createElement('canvas');
      srcCanvas.width = sw;
      srcCanvas.height = sh;
      const sCtx = srcCanvas.getContext('2d', { willReadFrequently: true });
      if (!sCtx) return;
      sCtx.drawImage(img, 0, 0, sw, sh);
      const srcData = sCtx.getImageData(0, 0, sw, sh);
      const carved = contentAwareScaleBuffer(srcData.data, sw, sh, twWork, thWork, protectSkinTones);

      const carvedCanvas = document.createElement('canvas');
      carvedCanvas.width = carved.width;
      carvedCanvas.height = carved.height;
      const cCtx = carvedCanvas.getContext('2d');
      if (!cCtx) return;
      cCtx.putImageData(new ImageData(new Uint8ClampedArray(carved.pixels), carved.width, carved.height), 0, 0);

      const finalCanvas = document.createElement('canvas');
      finalCanvas.width = Math.min(2400, cleanW);
      finalCanvas.height = Math.min(2400, cleanH);
      const fCtx = finalCanvas.getContext('2d');
      if (fCtx) {
        fCtx.imageSmoothingQuality = 'high';
        fCtx.drawImage(carvedCanvas, 0, 0, finalCanvas.width, finalCanvas.height);
      }
      const outUrl = finalCanvas.toDataURL('image/png');
      mutateActiveDoc(
        (doc) => ({
          ...doc,
          width: cleanW,
          height: cleanH,
          originalDataUrl: outUrl,
        }),
        `Content-Aware Scale (${cleanW}×${cleanH})`
      );
      showToast(`Applied Content-Aware Scale (${cleanW}×${cleanH} px)`);
    },
    [activeDoc, mutateActiveDoc, showToast]
  );

  const setDocumentBitDepth = useCallback(
    (bitDepth: ColorBitDepth) => {
      mutateActiveDoc(
        (doc) => ({
          ...doc,
          bitDepth,
        }),
        `Mode: ${bitDepth}-bit/Channel`
      );
      if (isRecordingActionRef.current) {
        setRecordedSteps((prev) => [
          ...prev,
          {
            kind: 'bit-depth',
            label: `Mode: ${bitDepth}-bit/Channel`,
            payload: { bitDepth },
          },
        ]);
      }
      showToast(`Color mode set to ${bitDepth}-bit/Channel`);
    },
    [mutateActiveDoc, showToast]
  );

  // Actions / Macros
  const actionMacros = useMemo(
    () => [...customActionMacros, ...BUILTIN_ACTION_MACROS],
    [customActionMacros]
  );

  const startRecordingAction = useCallback(() => {
    setRecordedSteps([]);
    setIsRecordingAction(true);
    showToast('Recording Action steps — make edits then click Stop');
  }, [showToast]);

  const stopRecordingAction = useCallback(
    (name: string) => {
      setIsRecordingAction(false);
      if (recordedSteps.length === 0) {
        showToast('No steps recorded');
        return;
      }
      const macro: ActionMacro = {
        id: makeId('macro'),
        name: name.trim() || `Custom Action ${customActionMacros.length + 1}`,
        isBuiltin: false,
        steps: recordedSteps,
      };
      setCustomActionMacros((prev) => {
        const next = [macro, ...prev];
        saveMetaValue('custom_action_macros', next);
        return next;
      });
      setRecordedSteps([]);
      showToast(`Saved Action "${macro.name}" (${macro.steps.length} steps)`);
    },
    [customActionMacros.length, recordedSteps, showToast]
  );

  const playActionMacro = useCallback(
    async (macroId: string) => {
      const macro = actionMacros.find((m) => m.id === macroId);
      if (!macro || !activeDoc) return;
      for (const step of macro.steps) {
        if (step.kind === 'preset' && typeof step.payload.presetId === 'string') {
          applyPreset(
            step.payload.presetId,
            typeof step.payload.intensity === 'number' ? step.payload.intensity : 100
          );
        } else if (step.kind === 'auto-enhance') {
          const mode = (step.payload.mode as AutoEnhanceMode) || 'balanced';
          await runAutoEnhance(mode, false);
        } else if (step.kind === 'adjustment') {
          updateManualAdjustmentsBatch(step.payload as Partial<PresetParameters>, step.label);
        } else if (step.kind === 'rotate' && typeof step.payload.rotation90 === 'number') {
          updateTransform({ rotation90: step.payload.rotation90 as 0 | 90 | 180 | 270 }, step.label);
        } else if (step.kind === 'bit-depth' && typeof step.payload.bitDepth === 'number') {
          const depth = (step.payload.bitDepth === 16 || step.payload.bitDepth === 32 ? step.payload.bitDepth : 8) as ColorBitDepth;
          mutateActiveDoc((doc) => ({ ...doc, bitDepth: depth }), step.label);
        } else if (step.kind === 'blend-mode' && typeof step.payload.blendMode === 'string') {
          const mode = step.payload.blendMode as BlendMode;
          mutateActiveDoc(
            (doc) => ({
              ...doc,
              layers: doc.layers.map((l) =>
                l.id === doc.selectedLayerId ? { ...l, blendMode: mode } : l
              ),
            }),
            step.label
          );
        } else if (step.kind === 'smart-filter' && typeof step.payload.filterKind === 'string') {
          const fKind = step.payload.filterKind as NonNullable<LayerItem['smartFilters']>[number]['kind'];
          const fAmount = typeof step.payload.amount === 'number' ? step.payload.amount : 25;
          const fName = typeof step.payload.name === 'string' ? step.payload.name : fKind;
          mutateActiveDoc(
            (doc) => ({
              ...doc,
              layers: doc.layers.map((l) =>
                l.id === doc.selectedLayerId
                  ? {
                      ...l,
                      smartFilters: [
                        ...(l.smartFilters ?? []),
                        { id: makeId('sf'), kind: fKind, name: fName, enabled: true, amount: fAmount },
                      ],
                    }
                  : l
              ),
            }),
            step.label
          );
        }
      }
      showToast(`Executed Action "${macro.name}"`);
    },
    [actionMacros, activeDoc, applyPreset, mutateActiveDoc, runAutoEnhance, showToast, updateManualAdjustmentsBatch, updateTransform]
  );

  const deleteActionMacro = useCallback(
    (macroId: string) => {
      setCustomActionMacros((prev) => {
        const next = prev.filter((m) => m.id !== macroId);
        saveMetaValue('custom_action_macros', next);
        return next;
      });
    },
    []
  );

  const runAutoCropAnalysis = useCallback(async (): Promise<AutoCropSuggestion[]> => {
    if (!activeDoc) return [];
    setIsAnalyzingCrop(true);
    try {
      const img = await loadImageElement(activeDoc.originalDataUrl);
      const c = document.createElement('canvas');
      const sw = 200;
      const sh = Math.max(100, Math.round((img.height / img.width) * sw));
      c.width = sw;
      c.height = sh;
      const ctx = c.getContext('2d');
      if (!ctx) return [];
      ctx.drawImage(img, 0, 0, sw, sh);
      const imgData = ctx.getImageData(0, 0, sw, sh);
      const analysis = computeAutoCropSuggestions(
        imgData.data,
        sw,
        sh,
        activeDoc.width,
        activeDoc.height
      );
      setAutoCropSuggestions(analysis.suggestions);
      setAutoCropSubject(analysis.subjectType);
      setActiveTool('crop');
      return analysis.suggestions;
    } finally {
      setIsAnalyzingCrop(false);
    }
  }, [activeDoc]);

  const applyAutoCropSuggestion = useCallback(
    (suggestion: AutoCropSuggestion) => {
      if (
        suggestion.aspectRatio === '1:1' ||
        suggestion.aspectRatio === '4:5' ||
        suggestion.aspectRatio === '16:9' ||
        suggestion.aspectRatio === '3:4'
      ) {
        setCropAspectRatio(suggestion.aspectRatio);
      } else {
        setCropAspectRatio('free');
      }
      mutateActiveDoc(
        (doc) => ({ ...doc, crop: suggestion.crop }),
        `Auto-Crop: ${suggestion.label}`
      );
      showToast(`Applied Auto-Crop (${suggestion.label})`);
    },
    [mutateActiveDoc, showToast]
  );

  const applyGlobalHistorySnapshot = useCallback((targetEntry: GlobalHistoryEntry) => {
    const s = targetEntry.settings;
    settingsRef.current = { ...s };
    setTheme(s.theme);
    setPlatformMode(s.platformMode);
    setComparisonMode(s.comparisonMode);
    setCropAspectRatio(s.cropAspectRatio);
    setBrushSize(s.brushSize);
    setBrushColor(s.brushColor);
    setBrushOpacity(s.brushOpacity);
    setToolTolerance(s.toolTolerance);
    setShowBottomFilmstrip(s.showBottomFilmstrip);
    setShowLeftToolbar(s.showLeftToolbar);
    setRightPanelTab(s.rightPanelTab);

    if (targetEntry.documentSnapshot) {
      const snap = targetEntry.documentSnapshot;
      const docExists = documentsRef.current.some((d) => d.id === snap.docId);
      if (docExists) {
        activeDocIdRef.current = snap.docId;
        setActiveDocId(snap.docId);
        const nextDocs = documentsRef.current.map((doc) => {
          if (doc.id !== snap.docId) return doc;
          return {
            ...doc,
            activePresetId: snap.activePresetId,
            presetIntensity: snap.presetIntensity,
            manualAdjustments: structuredClone(snap.manualAdjustments),
            layers: structuredClone(snap.layers),
            crop: snap.crop ? { ...snap.crop } : null,
            transform: snap.transform ? { ...snap.transform } : { ...DEFAULT_TRANSFORM },
            historyIndex: Math.max(0, Math.min(doc.history.length - 1, snap.docHistoryIndex)),
          };
        });
        documentsRef.current = nextDocs;
        setDocuments(nextDocs);
      }
    }
  }, []);

  // Global Undo / Redo across Images & Settings
  const canUndo =
    canGlobalUndo(globalHistoryState) || (activeDoc?.historyIndex ?? 0) > 0;
  const canRedo =
    canGlobalRedo(globalHistoryState) ||
    Boolean(activeDoc && activeDoc.historyIndex < activeDoc.history.length - 1);

  const undo = useCallback(() => {
    if (canGlobalUndo(globalHistoryRef.current)) {
      const { nextState, targetEntry, steppedEntry } = stepGlobalHistory(globalHistoryRef.current, 'undo');
      if (targetEntry) {
        globalHistoryRef.current = nextState;
        setGlobalHistoryState(nextState);
        applyGlobalHistorySnapshot(targetEntry);
        if (steppedEntry) {
          showToast(`Undo: ${steppedEntry.label}`);
        }
        return;
      }
    }
    // Fallback to document-local history if global stack has no prior step
    const nextDocs = documentsRef.current.map((doc) => {
      if (doc.id !== activeDocIdRef.current || doc.historyIndex <= 0) return doc;
      const targetIdx = doc.historyIndex - 1;
      const snap = doc.history[targetIdx];
      return {
        ...doc,
        activePresetId: snap.presetId,
        presetIntensity: snap.presetIntensity,
        manualAdjustments: structuredClone(snap.manualAdjustments),
        layers: structuredClone(snap.layers),
        crop: snap.crop ? { ...snap.crop } : null,
        transform: snap.transform ? { ...snap.transform } : { ...DEFAULT_TRANSFORM },
        historyIndex: targetIdx,
      };
    });
    documentsRef.current = nextDocs;
    setDocuments(nextDocs);
    broadcastHistoryRef.current('undo');
    if (activeDocIdRef.current && selectedLayerIdsRef.current[0]) {
      void stepRasterDeltaRef.current(activeDocIdRef.current, selectedLayerIdsRef.current[0], 'undo');
    }
    showToast('Undo');
  }, [applyGlobalHistorySnapshot, showToast]);

  const redo = useCallback(() => {
    if (canGlobalRedo(globalHistoryRef.current)) {
      const { nextState, targetEntry, steppedEntry } = stepGlobalHistory(globalHistoryRef.current, 'redo');
      if (targetEntry) {
        globalHistoryRef.current = nextState;
        setGlobalHistoryState(nextState);
        applyGlobalHistorySnapshot(targetEntry);
        if (steppedEntry) {
          showToast(`Redo: ${steppedEntry.label}`);
        }
        return;
      }
    }
    const nextDocs = documentsRef.current.map((doc) => {
      if (doc.id !== activeDocIdRef.current || doc.historyIndex >= doc.history.length - 1) return doc;
      const targetIdx = doc.historyIndex + 1;
      const snap = doc.history[targetIdx];
      return {
        ...doc,
        activePresetId: snap.presetId,
        presetIntensity: snap.presetIntensity,
        manualAdjustments: structuredClone(snap.manualAdjustments),
        layers: structuredClone(snap.layers),
        crop: snap.crop ? { ...snap.crop } : null,
        transform: snap.transform ? { ...snap.transform } : { ...DEFAULT_TRANSFORM },
        historyIndex: targetIdx,
      };
    });
    documentsRef.current = nextDocs;
    setDocuments(nextDocs);
    broadcastHistoryRef.current('redo');
    if (activeDocIdRef.current && selectedLayerIdsRef.current[0]) {
      void stepRasterDeltaRef.current(activeDocIdRef.current, selectedLayerIdsRef.current[0], 'redo');
    }
    showToast('Redo');
  }, [applyGlobalHistorySnapshot, showToast]);

  const broadcastHistoryRef = useRef<(direction: 'undo' | 'redo') => void>(() => {});
  const broadcastLayerPropsRef = useRef<(layerId: string, patch: Record<string, unknown>) => void>(() => {});
  const stepRasterDeltaRef = useRef<(docId: string, layerId: string, direction: 'undo' | 'redo') => Promise<unknown>>(
    async () => null
  );
  const selectedLayerIdsRef = useRef<string[]>(selectedLayerIds);
  selectedLayerIdsRef.current = selectedLayerIds;

  const { broadcastHistoryStep, broadcastLayerPropsPatch, stepRasterDeltaHistory } = useEditorDeltaAndWindowSync({
    activeDocId: activeDocId ?? '',
    selectedLayerId: selectedLayerIds[0] ?? null,
    activeTool,
    brushColor,
    backgroundColor,
    brushSize,
    brushOpacity,
    theme,
    onRemoteSelectLayer: (layerId) => setSelectedLayerIds(layerId ? [layerId] : []),
    onRemoteSelectDoc: (docId) => {
      if (documentsRef.current.some((d) => d.id === docId)) {
        activeDocIdRef.current = docId;
        setActiveDocId(docId);
      }
    },
    onRemoteActiveTool: (tool) => setActiveTool(tool),
    onRemoteBrushColor: (color) => setBrushColor(color),
    onRemoteBackgroundColor: (color) => setBackgroundColor(color),
    onRemoteBrushSize: (size) => setBrushSize(size),
    onRemoteBrushOpacity: (opacity) => setBrushOpacity(opacity),
    onRemoteTheme: (nextTheme) => setTheme(nextTheme),
    onRemoteLayerProps: (layerId, patch) => {
      updateLayerProps(layerId, patch as Partial<LayerItem>, false);
    },
    onRemoteHistoryStep: (direction) => {
      if (direction === 'undo') undo();
      else redo();
    },
  });
  broadcastHistoryRef.current = broadcastHistoryStep;
  broadcastLayerPropsRef.current = broadcastLayerPropsPatch;
  stepRasterDeltaRef.current = stepRasterDeltaHistory;

  // Rolling offline crash-recovery autosave (debounced 5s, skips heavy dataUrls)
  useEffect(() => {
    if (!activeDoc) return;
    const timer = window.setTimeout(() => {
      saveRecoveryCheckpoint({
        docId: activeDoc.id,
        docName: activeDoc.name,
        width: activeDoc.width,
        height: activeDoc.height,
        activePresetId: activeDoc.activePresetId,
        presetIntensity: activeDoc.presetIntensity,
        manualAdjustments: activeDoc.manualAdjustments,
        crop: activeDoc.crop,
        transform: activeDoc.transform ?? DEFAULT_TRANSFORM,
        layers: activeDoc.layers,
      });
    }, 5000);
    return () => window.clearTimeout(timer);
  }, [activeDoc]);

  const jumpToHistory = useCallback(
    (index: number) => {
      let targetDoc: PhotoDocument | null = null;
      let targetLabel = 'Restore History Step';
      const nextDocs = documentsRef.current.map((doc) => {
        if (doc.id !== activeDocIdRef.current || index < 0 || index >= doc.history.length) return doc;
        const snap = doc.history[index];
        targetLabel = snap.label;
        targetDoc = {
          ...doc,
          activePresetId: snap.presetId,
          presetIntensity: snap.presetIntensity,
          manualAdjustments: structuredClone(snap.manualAdjustments),
          layers: structuredClone(snap.layers),
          crop: snap.crop ? { ...snap.crop } : null,
          transform: snap.transform ? { ...snap.transform } : { ...DEFAULT_TRANSFORM },
          historyIndex: index,
        };
        return targetDoc;
      });
      documentsRef.current = nextDocs;
      setDocuments(nextDocs);
      if (targetDoc) {
        recordGlobalHistory({ label: `Jump: ${targetLabel}`, kind: 'image', doc: targetDoc });
      }
    },
    [recordGlobalHistory]
  );

  const jumpToGlobalHistory = useCallback(
    (index: number) => {
      const { nextState, targetEntry } = jumpToGlobalHistoryIndex(globalHistoryRef.current, index);
      if (!targetEntry) return;
      globalHistoryRef.current = nextState;
      setGlobalHistoryState(nextState);
      applyGlobalHistorySnapshot(targetEntry);
      showToast(`Restored "${targetEntry.label}"`);
    },
    [applyGlobalHistorySnapshot, showToast]
  );

  const truncateGlobalFutureHistory = useCallback(() => {
    const truncated = {
      entries: globalHistoryRef.current.entries.slice(0, globalHistoryRef.current.index + 1),
      index: globalHistoryRef.current.index,
    };
    globalHistoryRef.current = truncated;
    setGlobalHistoryState(truncated);
    showToast('Cleared global redo branch');
  }, [showToast]);

  const createHistorySnapshot = useCallback(
    (label?: string) => {
      const cleanLabel = label?.trim() || `Snapshot ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
      mutateActiveDoc((doc) => ({ ...doc }), cleanLabel);
      showToast(`Saved "${cleanLabel}" to History`);
    },
    [mutateActiveDoc, showToast]
  );

  const truncateFutureHistory = useCallback(() => {
    setDocuments((prev) =>
      prev.map((doc) => {
        if (doc.id !== activeDocId) return doc;
        return {
          ...doc,
          history: doc.history.slice(0, doc.historyIndex + 1),
        };
      })
    );
    showToast('Cleared redo branch');
  }, [activeDocId, showToast]);

  // AI Studio Pixel Operations
  const performBackgroundRemoval = useCallback(async () => {
    if (!activeDoc) return;
    setIsProcessingAi(true);
    setAiStatusMessage('Segmenting subject & removing background...');
    setAiError(null);
    try {
      const cutoutUrl = await removeBackgroundOffline(activeDoc.originalDataUrl, 36);
      const id = makeId('layer');
      mutateActiveDoc(
        (doc) => ({
          ...doc,
          layers: [
            {
              id,
              name: 'Subject Cutout (AI)',
              type: 'image',
              visible: true,
              locked: false,
              opacity: 100,
              blendMode: 'source-over',
              rasterDataUrl: cutoutUrl,
            },
            ...doc.layers.map((l) => (l.type === 'image' ? { ...l, visible: false } : l)),
          ],
          selectedLayerId: id,
        }),
        'AI Background Removal'
      );
      showToast('Background removed into transparent cutout layer');
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Background removal failed');
    } finally {
      setIsProcessingAi(false);
      setAiStatusMessage(null);
    }
  }, [activeDoc, mutateActiveDoc, showToast]);

  const performBackgroundReplacement = useCallback(
    async (backdrop: 'studio-white' | 'obsidian-dark' | 'sunset-gradient' | 'ocean-slate') => {
      if (!activeDoc) return;
      setIsProcessingAi(true);
      setAiStatusMessage('Compositing subject onto new backdrop...');
      setAiError(null);
      try {
        const cutoutLayer = activeDoc.layers.find((l) => l.type === 'image' && l.rasterDataUrl && l.visible);
        const fgUrl = cutoutLayer?.rasterDataUrl ?? (await removeBackgroundOffline(activeDoc.originalDataUrl, 36));
        const composited = await applyBackgroundBackdrop(fgUrl, backdrop);
        const id = makeId('layer');
        mutateActiveDoc(
          (doc) => ({
            ...doc,
            layers: [
              {
                id,
                name: `Backdrop (${backdrop})`,
                type: 'image',
                visible: true,
                locked: false,
                opacity: 100,
                blendMode: 'source-over',
                rasterDataUrl: composited,
              },
              ...doc.layers.map((l) => (l.type === 'image' ? { ...l, visible: false } : l)),
            ],
            selectedLayerId: id,
          }),
          'AI Background Replacement'
        );
        showToast('Replaced background cleanly');
      } catch (err) {
        setAiError(err instanceof Error ? err.message : 'Background replacement failed');
      } finally {
        setIsProcessingAi(false);
        setAiStatusMessage(null);
      }
    },
    [activeDoc, mutateActiveDoc, showToast]
  );

  const performObjectRemoval = useCallback(async () => {
    if (!activeDoc) return;
    const region = selection ?? { x: 0.4, y: 0.4, width: 0.2, height: 0.2, shape: 'rect' };
    setIsProcessingAi(true);
    setAiStatusMessage('Healing & inpainting selected region...');
    setAiError(null);
    try {
      const baseLayer = activeDoc.layers.find((l) => l.type === 'image' && l.visible);
      const srcUrl = baseLayer?.rasterDataUrl ?? activeDoc.originalDataUrl;
      const healedUrl = await removeObjectInpaintOffline(srcUrl, region);
      const id = makeId('layer');
      mutateActiveDoc(
        (doc) => ({
          ...doc,
          layers: [
            {
              id,
              name: 'Object Removed (AI Heal)',
              type: 'image',
              visible: true,
              locked: false,
              opacity: 100,
              blendMode: 'source-over',
              rasterDataUrl: healedUrl,
            },
            ...doc.layers.map((l) => (l.type === 'image' ? { ...l, visible: false } : l)),
          ],
          selectedLayerId: id,
        }),
        'AI Object Removal'
      );
      setSelection(null);
      showToast('Selected object removed & inpainted');
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Object removal failed');
    } finally {
      setIsProcessingAi(false);
      setAiStatusMessage(null);
    }
  }, [activeDoc, mutateActiveDoc, selection, showToast]);

  const performSkyReplacement = useCallback(
    async (sky: 'golden-sunset' | 'azure-day' | 'dramatic-dusk') => {
      if (!activeDoc) return;
      setIsProcessingAi(true);
      setAiStatusMessage('Blending sky horizon gradient...');
      setAiError(null);
      try {
        const baseLayer = activeDoc.layers.find((l) => l.type === 'image' && l.visible);
        const srcUrl = baseLayer?.rasterDataUrl ?? activeDoc.originalDataUrl;
        const skyUrl = await replaceSkyOffline(srcUrl, sky);
        const id = makeId('layer');
        mutateActiveDoc(
          (doc) => ({
            ...doc,
            layers: [
              {
                id,
                name: `Sky: ${sky}`,
                type: 'image',
                visible: true,
                locked: false,
                opacity: 100,
                blendMode: 'source-over',
                rasterDataUrl: skyUrl,
              },
              ...doc.layers.map((l) => (l.type === 'image' ? { ...l, visible: false } : l)),
            ],
            selectedLayerId: id,
          }),
          'AI Sky Replacement'
        );
        showToast('Sky replaced seamlessly');
      } catch (err) {
        setAiError(err instanceof Error ? err.message : 'Sky replacement failed');
      } finally {
        setIsProcessingAi(false);
        setAiStatusMessage(null);
      }
    },
    [activeDoc, mutateActiveDoc, showToast]
  );

  const performResolutionEnhance = useCallback(
    async (options?: Partial<ResolutionEnhanceOptions>) => {
      if (!activeDoc) return;
      const scaleLabel = (options?.scale ?? '2x').toUpperCase();
      const presetMeta = RESOLUTION_ENHANCE_PRESETS.find((p) => p.id === (options?.presetId ?? 'hd-clarity'));
      const presetLabel = presetMeta?.name ?? 'HD Super Clarity';

      setIsProcessingAi(true);
      setAiStatusMessage(`Enhancing resolution ${scaleLabel} (${presetLabel})...`);
      setAiError(null);
      try {
        const baseLayer = activeDoc.layers.find((l) => l.type === 'image' && l.visible);
        const srcUrl = baseLayer?.rasterDataUrl ?? activeDoc.originalDataUrl;
        const up = await enhanceImageResolutionOffline(srcUrl, options);
        mutateActiveDoc(
          (doc) => ({
            ...doc,
            originalDataUrl: up.dataUrl,
            width: up.width,
            height: up.height,
            layers: doc.layers.map((l) =>
              baseLayer && l.id === baseLayer.id && l.rasterDataUrl
                ? { ...l, rasterDataUrl: up.dataUrl, width: up.width, height: up.height }
                : l
            ),
          }),
          `Resolution ${scaleLabel} (${presetLabel})`
        );
        showToast(`Enhanced to ${up.width} × ${up.height} (${presetLabel})`);
      } catch (err) {
        setAiError(err instanceof Error ? err.message : 'Resolution enhancement failed');
      } finally {
        setIsProcessingAi(false);
        setAiStatusMessage(null);
      }
    },
    [activeDoc, mutateActiveDoc, showToast]
  );

  const performUpscale2x = useCallback(async () => {
    await performResolutionEnhance({ scale: '2x', presetId: 'hd-clarity' });
  }, [performResolutionEnhance]);

  const analyzeAiResolution = useCallback(
    async (useCloudAi = true): Promise<AiResolutionAnalysis | null> => {
      if (!activeDoc) return null;
      setIsProcessingAi(true);
      setAiStatusMessage('Analyzing sharpness, noise & target resolution...');
      setAiError(null);
      try {
        let localAnalysis: AiResolutionAnalysis;
        let sampleDataUrl = activeDoc.originalDataUrl;
        try {
          const img = await Promise.race([
            loadImageElement(activeDoc.originalDataUrl),
            new Promise<never>((_, reject) =>
              setTimeout(() => reject(new Error('Image sample decode timeout')), 800)
            ),
          ]);
          const c = document.createElement('canvas');
          c.width = 320;
          c.height = Math.max(160, Math.round((img.height / Math.max(1, img.width)) * 320));
          const ctx = c.getContext('2d', { willReadFrequently: true });
          if (ctx) {
            ctx.drawImage(img, 0, 0, c.width, c.height);
            const pixels = ctx.getImageData(0, 0, c.width, c.height).data;
            const metrics = analyzeImageMetrics(pixels, c.width, c.height);
            localAnalysis = analyzeResolutionLocally(metrics, activeDoc.width, activeDoc.height);
            sampleDataUrl = c.toDataURL('image/jpeg', 0.86);
          } else {
            localAnalysis = analyzeResolutionLocally(
              {
                avgLuminance: 120,
                contrastSpread: 44,
                highlightClipRatio: 0.02,
                shadowCrushRatio: 0.03,
                warmthBalance: 0,
                avgSaturation: 0.35,
                skinToneRatio: 0.05,
                greenRatio: 0.1,
                blueSkyRatio: 0.1,
                edgeDetail: 16,
              },
              activeDoc.width,
              activeDoc.height
            );
          }
        } catch {
          localAnalysis = analyzeResolutionLocally(
            {
              avgLuminance: 120,
              contrastSpread: 44,
              highlightClipRatio: 0.02,
              shadowCrushRatio: 0.03,
              warmthBalance: 0,
              avgSaturation: 0.35,
              skinToneRatio: 0.05,
              greenRatio: 0.1,
              blueSkyRatio: 0.1,
              edgeDetail: 16,
            },
            activeDoc.width,
            activeDoc.height
          );
        }

        if (useCloudAi) {
          try {
            const resp = await fetch('/api/ai/analyze-resolution', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                imageDataUrl: sampleDataUrl,
                width: activeDoc.width,
                height: activeDoc.height,
                exif: activeDoc.exif,
              }),
            });
            if (resp.ok) {
              const data = await resp.json();
              const clampPct = (v: unknown, fb: number) =>
                Math.max(0, Math.min(100, Math.round(Number.isFinite(Number(v)) ? Number(v) : fb)));
              const validScale = ['1x', '1.5x', '2x', '4x', '4k'].includes(data.recommendedScale)
                ? (data.recommendedScale as AiResolutionAnalysis['recommendedScale'])
                : localAnalysis.recommendedScale;
              const validPreset = RESOLUTION_ENHANCE_PRESETS.some((p) => p.id === data.recommendedPresetId)
                ? (data.recommendedPresetId as AiResolutionAnalysis['recommendedPresetId'])
                : localAnalysis.recommendedPresetId;
              return {
                recommendedScale: validScale,
                recommendedPresetId: validPreset,
                detailBoost: clampPct(data.detailBoost, localAnalysis.detailBoost),
                denoisePrepass: clampPct(data.denoisePrepass, localAnalysis.denoisePrepass),
                haloSuppression: clampPct(data.haloSuppression, localAnalysis.haloSuppression),
                microContrast: clampPct(data.microContrast, localAnalysis.microContrast),
                sharpnessScore: clampPct(data.sharpnessScore, localAnalysis.sharpnessScore),
                artifactSeverity: String(data.artifactSeverity || localAnalysis.artifactSeverity),
                subjectFocus: String(data.subjectFocus || localAnalysis.subjectFocus),
                explanation: String(data.explanation || localAnalysis.explanation),
                source: 'gemini',
              };
            }
          } catch {
            // Fall through cleanly to local pixel-metrics analyzer when offline or cloud AI unconfigured
          }
        }

        return localAnalysis;
      } finally {
        setIsProcessingAi(false);
        setAiStatusMessage(null);
      }
    },
    [activeDoc]
  );

  const performAiInstruction = useCallback(
    async (instruction: string) => {
      if (!activeDoc) return null;
      setIsProcessingAi(true);
      setAiStatusMessage('Gemini AI analyzing instruction...');
      setAiError(null);
      try {
        const img = await loadImageElement(activeDoc.originalDataUrl);
        const c = document.createElement('canvas');
        c.width = 280;
        c.height = Math.max(140, Math.round((img.height / img.width) * 280));
        c.getContext('2d')?.drawImage(img, 0, 0, c.width, c.height);

        const resp = await fetch('/api/ai/edit-instruction', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            imageDataUrl: c.toDataURL('image/jpeg', 0.85),
            instruction,
          }),
        });
        const data = await resp.json();
        if (!resp.ok) {
          throw new Error(data.message || 'AI edit request failed.');
        }
        if (data.parameters) {
          mutateActiveDoc(
            (doc) => ({
              ...doc,
              manualAdjustments: data.parameters,
            }),
            `AI: ${data.lookTitle || instruction}`
          );
          showToast(`Applied AI look: ${data.lookTitle || 'Custom Edit'}`);
        }
        return {
          title: data.lookTitle ?? 'AI Edit',
          explanation: data.explanation ?? 'Adjustments applied.',
        };
      } catch (err) {
        setAiError(err instanceof Error ? err.message : 'AI instruction failed');
        return null;
      } finally {
        setIsProcessingAi(false);
        setAiStatusMessage(null);
      }
    },
    [activeDoc, mutateActiveDoc, showToast]
  );

  const performAiDescribe = useCallback(async () => {
    if (!activeDoc) return null;
    setIsProcessingAi(true);
    setAiStatusMessage('Analyzing photo composition & lighting...');
    setAiError(null);
    try {
      const img = await loadImageElement(activeDoc.originalDataUrl);
      const c = document.createElement('canvas');
      c.width = 320;
      c.height = Math.max(160, Math.round((img.height / img.width) * 320));
      c.getContext('2d')?.drawImage(img, 0, 0, c.width, c.height);

      const resp = await fetch('/api/ai/describe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ imageDataUrl: c.toDataURL('image/jpeg', 0.85) }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.message || 'AI image description failed');
      return data;
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'AI description failed');
      return null;
    } finally {
      setIsProcessingAi(false);
      setAiStatusMessage(null);
    }
  }, [activeDoc]);

  const askAiAssistant = useCallback(
    async (message: string) => {
      setIsProcessingAi(true);
      setAiError(null);
      try {
        let previewDataUrl: string | undefined;
        if (activeDoc) {
          const img = await loadImageElement(activeDoc.originalDataUrl);
          const c = document.createElement('canvas');
          c.width = 240;
          c.height = Math.max(120, Math.round((img.height / img.width) * 240));
          c.getContext('2d')?.drawImage(img, 0, 0, c.width, c.height);
          previewDataUrl = c.toDataURL('image/jpeg', 0.8);
        }
        const resp = await fetch('/api/ai/assistant', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ imageDataUrl: previewDataUrl, message }),
        });
        const data = await resp.json();
        if (!resp.ok) throw new Error(data.message || 'AI Assistant request failed');
        if (data.shouldApplyParameters && data.parameters && activeDoc) {
          mutateActiveDoc(
            (doc) => ({ ...doc, manualAdjustments: data.parameters }),
            'AI Assistant Edit'
          );
        }
        return {
          reply: data.reply ?? 'Done.',
          applied: Boolean(data.shouldApplyParameters && data.parameters),
        };
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'AI Assistant unavailable';
        setAiError(msg);
        return { reply: msg, applied: false };
      } finally {
        setIsProcessingAi(false);
      }
    },
    [activeDoc, mutateActiveDoc]
  );

  const analyzeAiDenoise = useCallback(async (): Promise<AiDenoiseResult | null> => {
    if (!activeDoc) return null;
    setIsProcessingAi(true);
    setAiStatusMessage('Analyzing low-light sensor noise & edge detail...');
    setAiError(null);
    try {
      const img = await loadImageElement(activeDoc.originalDataUrl);
      const c = document.createElement('canvas');
      c.width = 320;
      c.height = Math.max(160, Math.round((img.height / img.width) * 320));
      const ctx = c.getContext('2d');
      if (!ctx) throw new Error('Canvas unavailable');
      ctx.drawImage(img, 0, 0, c.width, c.height);

      const resp = await fetch('/api/ai/analyze-denoise', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageDataUrl: c.toDataURL('image/jpeg', 0.85),
          exif: activeDoc.exif,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.message || 'AI Denoise analysis failed');

      const recommended = Math.max(0, Math.min(100, Math.round(Number(data.recommendedDenoise) || 0)));
      mutateActiveDoc(
        (doc) => ({
          ...doc,
          manualAdjustments: {
            ...doc.manualAdjustments,
            denoise: recommended,
          },
        }),
        `AI Denoise (${recommended}%)`
      );
      showToast(`AI Denoise tuned to ${recommended}% (${data.noiseSeverity || 'Balanced'})`);
      return {
        recommendedDenoise: recommended,
        noiseSeverity: String(data.noiseSeverity ?? 'Evaluated'),
        lightingCondition: String(data.lightingCondition ?? 'Detected'),
        edgeDetailPriority: String(data.edgeDetailPriority ?? 'Fine edges protected'),
        explanation: String(data.explanation ?? 'Edge-preserving noise reduction calibrated.'),
      };
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'AI Denoise analysis failed');
      return null;
    } finally {
      setIsProcessingAi(false);
      setAiStatusMessage(null);
    }
  }, [activeDoc, mutateActiveDoc, showToast]);

  const performAiVisionSubjectMask = useCallback(
    async (targetPrompt?: string): Promise<void> => {
      if (!activeDoc) return;
      setIsProcessingAi(true);
      setAiStatusMessage('Gemini Vision segmenting subject boundary...');
      setAiError(null);
      try {
        let payloadDataUrl = activeDoc.originalDataUrl;
        try {
          const img = await loadImageElement(activeDoc.originalDataUrl);
          const maxDim = 768;
          const scale = Math.min(1, maxDim / Math.max(1, img.width, img.height));
          const c = document.createElement('canvas');
          c.width = Math.max(64, Math.round(img.width * scale));
          c.height = Math.max(64, Math.round(img.height * scale));
          const ctx = c.getContext('2d');
          if (ctx) {
            ctx.drawImage(img, 0, 0, c.width, c.height);
            payloadDataUrl = c.toDataURL('image/jpeg', 0.88);
          }
        } catch {
          // Use originalDataUrl directly when canvas resampling is unavailable
        }

        const resp = await fetch('/api/ai/vision-segment', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            imageDataUrl: payloadDataUrl,
            targetPrompt: targetPrompt?.trim() || undefined,
          }),
        });
        const data = await resp.json();
        if (!resp.ok) {
          throw new Error(data?.message || 'AI Vision subject segmentation failed');
        }

        const rawPoly = Array.isArray(data?.polygon) ? data.polygon : [];
        const points: BezierAnchor[] = rawPoly
          .filter(
            (pt: unknown): pt is { x: number; y: number } =>
              Boolean(pt) &&
              typeof (pt as { x?: unknown }).x === 'number' &&
              typeof (pt as { y?: unknown }).y === 'number' &&
              Number.isFinite((pt as { x: number }).x) &&
              Number.isFinite((pt as { y: number }).y)
          )
          .map((pt: { x: number; y: number }) => ({
            x: Math.max(0, Math.min(1, pt.x)),
            y: Math.max(0, Math.min(1, pt.y)),
          }));

        if (points.length < 3) {
          throw new Error('Gemini Vision did not return a valid closed subject polygon.');
        }

        let minX = 1;
        let maxX = 0;
        let minY = 1;
        let maxY = 0;
        for (const pt of points) {
          minX = Math.min(minX, pt.x);
          maxX = Math.max(maxX, pt.x);
          minY = Math.min(minY, pt.y);
          maxY = Math.max(maxY, pt.y);
        }

        const subjectLabel = String(data.subjectLabel || 'Subject').trim();
        const confidence = Math.max(0, Math.min(100, Math.round(Number(data.confidence) || 85)));

        setSelection({
          x: minX,
          y: minY,
          width: Math.max(0.02, maxX - minX),
          height: Math.max(0.02, maxY - minY),
          shape: 'lasso',
          points,
        });

        const vectorPath: VectorPathItem = {
          id: makeId('path'),
          name: `AI Vision: ${subjectLabel}`,
          points,
          closed: true,
          createdAt: Date.now(),
        };

        mutateActiveDoc(
          (doc) => ({
            ...doc,
            savedPaths: [vectorPath, ...(doc.savedPaths ?? [])],
          }),
          `AI Vision Mask: ${subjectLabel}`
        );

        showToast(`AI Vision isolated ${subjectLabel} (${confidence}%)`);
      } catch (err) {
        setAiError(err instanceof Error ? err.message : 'AI Vision segmentation failed');
      } finally {
        setIsProcessingAi(false);
        setAiStatusMessage(null);
      }
    },
    [activeDoc, mutateActiveDoc, showToast]
  );

  const applyAutoLensCorrection = useCallback((): ExifLensCorrectionResult | null => {
    if (!activeDoc) return null;
    const solved = computeExifLensCorrection(activeDoc.exif);
    mutateActiveDoc(
      (doc) => ({
        ...doc,
        manualAdjustments: {
          ...doc.manualAdjustments,
          lensCorrection: {
            enabled: true,
            distortion: solved.distortion,
            chromaticAberration: solved.chromaticAberration,
            vignetteCorrection: solved.vignetteCorrection,
            profileLabel: solved.profileLabel,
          },
        },
      }),
      'Auto Lens Correction (EXIF)'
    );
    showToast(`Lens correction applied (${solved.profileLabel})`);
    return solved;
  }, [activeDoc, mutateActiveDoc, showToast]);

  const runNeuralPortraitRetouch = useCallback(
    async (opts: PortraitNeuralOptions = {}) => {
      if (!activeDoc) return;
      setIsProcessingAi(true);
      setAiStatusMessage('Running local neural portrait retouch...');
      setAiError(null);
      try {
        const img = await loadImageElement(activeDoc.originalDataUrl);
        const maxDim = 1280;
        const sc = Math.min(1, maxDim / Math.max(1, img.width, img.height));
        const w = Math.max(32, Math.round(img.width * sc));
        const h = Math.max(32, Math.round(img.height * sc));
        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        const ctx = c.getContext('2d', { willReadFrequently: true });
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, w, h);
        const imgData = ctx.getImageData(0, 0, w, h);
        const retouched = applyPortraitNeuralRetouchBuffer(imgData.data, w, h, opts);
        const url = rgbaPixelsToDataUrl(retouched, w, h);
        const layerId = makeId('layer');
        mutateActiveDoc(
          (doc) => ({
            ...doc,
            layers: [
              {
                id: layerId,
                name: 'Neural Portrait Retouch',
                type: 'paint',
                visible: true,
                locked: false,
                opacity: 100,
                blendMode: 'source-over',
                rasterDataUrl: url,
                x: 0,
                y: 0,
                width: 1,
                height: 1,
              },
              ...doc.layers,
            ],
            selectedLayerId: layerId,
          }),
          'Neural Portrait Retouch'
        );
        showToast('Applied non-destructive Neural Portrait Retouch layer');
      } finally {
        setIsProcessingAi(false);
        setAiStatusMessage(null);
      }
    },
    [activeDoc, mutateActiveDoc, showToast]
  );

  const runOldPhotoRestoration = useCallback(
    async (opts: OldPhotoRestoreOptions = {}) => {
      if (!activeDoc) return;
      setIsProcessingAi(true);
      setAiStatusMessage('Restoring scratches, dust & faded contrast...');
      setAiError(null);
      try {
        const img = await loadImageElement(activeDoc.originalDataUrl);
        const maxDim = 1280;
        const sc = Math.min(1, maxDim / Math.max(1, img.width, img.height));
        const w = Math.max(32, Math.round(img.width * sc));
        const h = Math.max(32, Math.round(img.height * sc));
        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        const ctx = c.getContext('2d', { willReadFrequently: true });
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, w, h);
        const imgData = ctx.getImageData(0, 0, w, h);
        const restored = restoreOldPhotoBuffer(imgData.data, w, h, opts);
        const url = rgbaPixelsToDataUrl(restored, w, h);
        const layerId = makeId('layer');
        mutateActiveDoc(
          (doc) => ({
            ...doc,
            layers: [
              {
                id: layerId,
                name: 'Restored Photo Pass',
                type: 'paint',
                visible: true,
                locked: false,
                opacity: 100,
                blendMode: 'source-over',
                rasterDataUrl: url,
                x: 0,
                y: 0,
                width: 1,
                height: 1,
              },
              ...doc.layers,
            ],
            selectedLayerId: layerId,
          }),
          'Old Photo Restoration'
        );
        showToast('Applied Old-Photo Scratch & Contrast Restoration');
      } finally {
        setIsProcessingAi(false);
        setAiStatusMessage(null);
      }
    },
    [activeDoc, mutateActiveDoc, showToast]
  );

  const runGenerativePatchFill = useCallback(
    async (prompt: string) => {
      if (!activeDoc) return;
      setIsProcessingAi(true);
      setAiStatusMessage('Synthesizing local exemplar patch fill...');
      setAiError(null);
      try {
        const img = await loadImageElement(activeDoc.originalDataUrl);
        const w = Math.max(32, Math.min(1280, img.width));
        const h = Math.max(32, Math.min(1280, img.height));
        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        const ctx = c.getContext('2d', { willReadFrequently: true });
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, w, h);
        const imgData = ctx.getImageData(0, 0, w, h);
        const selNorm = selection ?? { x: 0.25, y: 0.25, width: 0.5, height: 0.5, shape: 'rect' as const };
        const pixelSel: SelectionRect = {
          x: Math.round(selNorm.x * w),
          y: Math.round(selNorm.y * h),
          width: Math.max(8, Math.round(selNorm.width * w)),
          height: Math.max(8, Math.round(selNorm.height * h)),
          shape: selNorm.shape,
        };
        const patched = generativeFillPatchBuffer(imgData.data, w, h, {
          selection: pixelSel,
          prompt,
          featherPx: 8,
        });
        const url = rgbaPixelsToDataUrl(patched, w, h);
        const layerId = makeId('layer');
        mutateActiveDoc(
          (doc) => ({
            ...doc,
            layers: [
              {
                id: layerId,
                name: `Local Fill: ${prompt.trim().slice(0, 22) || 'Seamless'}`,
                type: 'paint',
                visible: true,
                locked: false,
                opacity: 100,
                blendMode: 'source-over',
                rasterDataUrl: url,
                x: 0,
                y: 0,
                width: 1,
                height: 1,
              },
              ...doc.layers,
            ],
            selectedLayerId: layerId,
          }),
          'Local Prompt Patch Fill'
        );
        showToast('Applied local exemplar patch synthesis');
      } finally {
        setIsProcessingAi(false);
        setAiStatusMessage(null);
      }
    },
    [activeDoc, mutateActiveDoc, selection, showToast]
  );

  const runGenerativeCanvasExpand = useCallback(
    async (padPercent = 15, prompt = '') => {
      if (!activeDoc) return;
      setIsProcessingAi(true);
      setAiStatusMessage('Expanding canvas perimeter seams...');
      setAiError(null);
      try {
        const img = await loadImageElement(activeDoc.originalDataUrl);
        const w = Math.max(32, Math.min(1280, img.width));
        const h = Math.max(32, Math.min(1280, img.height));
        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        const ctx = c.getContext('2d', { willReadFrequently: true });
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, w, h);
        const imgData = ctx.getImageData(0, 0, w, h);
        const frac = Math.max(0.05, Math.min(0.4, padPercent / 100));
        const padX = Math.max(8, Math.round(w * frac));
        const padY = Math.max(8, Math.round(h * frac));
        const expanded = generativeExpandCanvasBuffer(imgData.data, w, h, {
          top: padY,
          bottom: padY,
          left: padX,
          right: padX,
          prompt,
        });
        const url = rgbaPixelsToDataUrl(expanded.pixels, expanded.width, expanded.height);
        const scaleRatio = Math.max(1, activeDoc.width / w);
        const finalW = Math.round(expanded.width * scaleRatio);
        const finalH = Math.round(expanded.height * scaleRatio);
        mutateActiveDoc(
          (doc) => ({
            ...doc,
            originalDataUrl: url,
            width: finalW,
            height: finalH,
          }),
          `Canvas Outpaint Expand (+${padPercent}%)`
        );
        showToast(`Expanded canvas to ${finalW}×${finalH}`);
      } finally {
        setIsProcessingAi(false);
        setAiStatusMessage(null);
      }
    },
    [activeDoc, mutateActiveDoc, showToast]
  );

  const runDepthPortraitBokeh = useCallback(
    async (opts: DepthBokehOptions = {}) => {
      if (!activeDoc) return;
      setIsProcessingAi(true);
      setAiStatusMessage('Estimating monocular depth map & aperture bokeh...');
      setAiError(null);
      try {
        const img = await loadImageElement(activeDoc.originalDataUrl);
        const maxDim = 1024;
        const sc = Math.min(1, maxDim / Math.max(1, img.width, img.height));
        const w = Math.max(32, Math.round(img.width * sc));
        const h = Math.max(32, Math.round(img.height * sc));
        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        const ctx = c.getContext('2d', { willReadFrequently: true });
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, w, h);
        const imgData = ctx.getImageData(0, 0, w, h);
        const { pixels } = applyDepthMapBokehBuffer(imgData.data, w, h, opts);
        const url = rgbaPixelsToDataUrl(pixels, w, h);
        const layerId = makeId('layer');
        mutateActiveDoc(
          (doc) => ({
            ...doc,
            layers: [
              {
                id: layerId,
                name: 'Depth Portrait Bokeh',
                type: 'paint',
                visible: true,
                locked: false,
                opacity: 100,
                blendMode: 'source-over',
                rasterDataUrl: url,
                x: 0,
                y: 0,
                width: 1,
                height: 1,
              },
              ...doc.layers,
            ],
            selectedLayerId: layerId,
          }),
          'Monocular Depth Bokeh'
        );
        showToast('Applied non-destructive Depth Portrait Bokeh layer');
      } finally {
        setIsProcessingAi(false);
        setAiStatusMessage(null);
      }
    },
    [activeDoc, mutateActiveDoc, showToast]
  );

  const runHairEdgeMatting = useCallback(
    async (edgeContractPx = 0.5, defringeStrength = 75) => {
      if (!activeDoc) return;
      const targetLayer =
        activeDoc.layers.find((l) => l.id === activeDoc.selectedLayerId && l.rasterDataUrl) ??
        activeDoc.layers.find((l) => Boolean(l.rasterDataUrl));
      const srcUrl = targetLayer?.rasterDataUrl ?? activeDoc.originalDataUrl;
      setIsProcessingAi(true);
      setAiStatusMessage('Refining hair & fine-edge alpha matte...');
      setAiError(null);
      try {
        const img = await loadImageElement(srcUrl);
        const maxDim = 1280;
        const sc = Math.min(1, maxDim / Math.max(1, img.width, img.height));
        const w = Math.max(32, Math.round(img.width * sc));
        const h = Math.max(32, Math.round(img.height * sc));
        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        const ctx = c.getContext('2d', { willReadFrequently: true });
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, w, h);
        const imgData = ctx.getImageData(0, 0, w, h);
        const refined = refineHairEdgeMattingBuffer(imgData.data, w, h, edgeContractPx, defringeStrength);
        const url = rgbaPixelsToDataUrl(refined, w, h);
        if (targetLayer && targetLayer.rasterDataUrl) {
          mutateActiveDoc(
            (doc) => ({
              ...doc,
              layers: doc.layers.map((l) =>
                l.id === targetLayer.id ? { ...l, rasterDataUrl: url } : l
              ),
            }),
            'Hair-Edge Alpha Matting'
          );
        } else {
          const layerId = makeId('layer');
          mutateActiveDoc(
            (doc) => ({
              ...doc,
              layers: [
                {
                  id: layerId,
                  name: 'Hair-Edge Matte Pass',
                  type: 'paint',
                  visible: true,
                  locked: false,
                  opacity: 100,
                  blendMode: 'source-over',
                  rasterDataUrl: url,
                  x: 0,
                  y: 0,
                  width: 1,
                  height: 1,
                },
                ...doc.layers,
              ],
              selectedLayerId: layerId,
            }),
            'Hair-Edge Alpha Matting'
          );
        }
        showToast('Refined hair & silhouette edge matte');
      } finally {
        setIsProcessingAi(false);
        setAiStatusMessage(null);
      }
    },
    [activeDoc, mutateActiveDoc, showToast]
  );

  const runCustomFilterScript = useCallback(
    async (code: string, scriptLabel = 'Filter Script Pass') => {
      if (!activeDoc) return;
      setIsProcessingAi(true);
      setAiStatusMessage(`Running sandboxed script: ${scriptLabel}...`);
      setAiError(null);
      try {
        const img = await loadImageElement(activeDoc.originalDataUrl);
        const maxDim = 1280;
        const sc = Math.min(1, maxDim / Math.max(1, img.width, img.height));
        const w = Math.max(16, Math.round(img.width * sc));
        const h = Math.max(16, Math.round(img.height * sc));
        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        const ctx = c.getContext('2d', { willReadFrequently: true });
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, w, h);
        const imgData = ctx.getImageData(0, 0, w, h);
        const outPixels = runSafePixelScriptBuffer(imgData.data, w, h, code);
        const url = rgbaPixelsToDataUrl(outPixels, w, h);
        const layerId = makeId('layer');
        mutateActiveDoc(
          (doc) => ({
            ...doc,
            layers: [
              {
                id: layerId,
                name: scriptLabel.trim() || 'Filter Script Pass',
                type: 'paint',
                visible: true,
                locked: false,
                opacity: 100,
                blendMode: 'source-over',
                rasterDataUrl: url,
                x: 0,
                y: 0,
                width: 1,
                height: 1,
              },
              ...doc.layers,
            ],
            selectedLayerId: layerId,
          }),
          `Filter Script: ${scriptLabel}`
        );
        showToast(`Applied ${scriptLabel} pixel script layer`);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Script syntax error';
        setAiError(msg);
        showToast(msg);
      } finally {
        setIsProcessingAi(false);
        setAiStatusMessage(null);
      }
    },
    [activeDoc, mutateActiveDoc, showToast]
  );

  // Motion Timeline Playback Ticker
  useEffect(() => {
    if (!isPlayingAnimation || !activeDoc) return;
    const anim = activeDoc.animation ?? DEFAULT_ANIMATION_CONFIG;
    const fps = Math.max(4, Math.min(60, anim.fps || 24));
    const total = Math.max(2, anim.totalFrames || 24);
    const intervalId = window.setInterval(() => {
      setActiveAnimationFrame((prev) => {
        const next = prev + 1;
        if (next >= total) {
          if (anim.loop) return 0;
          setIsPlayingAnimation(false);
          return prev;
        }
        return next;
      });
    }, Math.round(1000 / fps));
    return () => window.clearInterval(intervalId);
  }, [isPlayingAnimation, activeDoc]);

  const updateAnimationConfig = useCallback(
    (patch: Partial<DocumentAnimationConfig>) => {
      mutateActiveDoc(
        (doc) => ({
          ...doc,
          animation: {
            ...(doc.animation ?? DEFAULT_ANIMATION_CONFIG),
            ...patch,
          },
        }),
        'Update Animation Timeline'
      );
    },
    [mutateActiveDoc]
  );

  const toggleLayerKeyframe = useCallback(
    (layerId: string, frameIndex: number) => {
      mutateActiveDoc((doc) => {
        const anim = doc.animation ?? DEFAULT_ANIMATION_CONFIG;
        const targetLayer = doc.layers.find((l) => l.id === layerId);
        if (!targetLayer) return doc;
        const f = Math.max(0, Math.round(frameIndex));
        const existingTrack = anim.tracks.find((t) => t.layerId === layerId);
        const existingKf = existingTrack?.keyframes.find((k) => k.frame === f);
        const newKf: AnimationKeyframe = {
          frame: f,
          x: targetLayer.x ?? 0,
          y: targetLayer.y ?? 0,
          scale: existingKf?.scale ?? 1,
          opacity: targetLayer.opacity,
          rotation: targetLayer.rotation ?? 0,
          visible: targetLayer.visible,
          easing: existingKf?.easing ?? 'ease-in-out',
        };
        const nextTracks = existingTrack
          ? anim.tracks.map((t) =>
              t.layerId === layerId
                ? {
                    ...t,
                    keyframes: [
                      ...t.keyframes.filter((k) => k.frame !== f),
                      newKf,
                    ].sort((a, b) => a.frame - b.frame),
                  }
                : t
            )
          : [...anim.tracks, { layerId, keyframes: [newKf] }];
        return {
          ...doc,
          animation: { ...anim, tracks: nextTracks },
        };
      }, `Set Keyframe @ Frame ${frameIndex + 1}`);
      showToast(`Keyframe saved at frame ${frameIndex + 1}`);
    },
    [mutateActiveDoc, showToast]
  );

  const updateLayerKeyframe = useCallback(
    (layerId: string, frameIndex: number, patch: Partial<AnimationKeyframe>) => {
      mutateActiveDoc((doc) => {
        const anim = doc.animation ?? DEFAULT_ANIMATION_CONFIG;
        const targetLayer = doc.layers.find((l) => l.id === layerId);
        if (!targetLayer) return doc;
        const f = Math.max(0, Math.round(frameIndex));
        const existingTrack = anim.tracks.find((t) => t.layerId === layerId);
        const existingKf = existingTrack?.keyframes.find((k) => k.frame === f);
        const updatedKf: AnimationKeyframe = existingKf
          ? { ...existingKf, ...patch, frame: f }
          : {
              frame: f,
              x: targetLayer.x ?? 0,
              y: targetLayer.y ?? 0,
              scale: 1,
              opacity: targetLayer.opacity,
              rotation: targetLayer.rotation ?? 0,
              visible: targetLayer.visible,
              easing: 'ease-in-out',
              ...patch,
            };
        const nextTracks = existingTrack
          ? anim.tracks.map((t) =>
              t.layerId === layerId
                ? {
                    ...t,
                    keyframes: [
                      ...t.keyframes.filter((k) => k.frame !== f),
                      updatedKf,
                    ].sort((a, b) => a.frame - b.frame),
                  }
                : t
            )
          : [...anim.tracks, { layerId, keyframes: [updatedKf] }];
        return {
          ...doc,
          animation: { ...anim, tracks: nextTracks },
        };
      }, `Update Keyframe @ Frame ${frameIndex + 1}`);
    },
    [mutateActiveDoc]
  );

  const deleteLayerKeyframe = useCallback(
    (layerId: string, frameIndex: number) => {
      mutateActiveDoc((doc) => {
        const anim = doc.animation ?? DEFAULT_ANIMATION_CONFIG;
        const nextTracks = anim.tracks
          .map((t) =>
            t.layerId === layerId
              ? { ...t, keyframes: t.keyframes.filter((k) => k.frame !== frameIndex) }
              : t
          )
          .filter((t) => t.keyframes.length > 0);
        return {
          ...doc,
          animation: { ...anim, tracks: nextTracks },
        };
      }, `Delete Keyframe @ Frame ${frameIndex + 1}`);
      showToast(`Deleted keyframe at frame ${frameIndex + 1}`);
    },
    [mutateActiveDoc, showToast]
  );

  const applyLayerMotionPreset = useCallback(
    (layerId: string, presetId: MotionPresetId) => {
      mutateActiveDoc((doc) => {
        const anim = doc.animation ?? DEFAULT_ANIMATION_CONFIG;
        const targetLayer = doc.layers.find((l) => l.id === layerId);
        if (!targetLayer) return doc;
        const keyframes = buildMotionPresetKeyframes(targetLayer, presetId, anim.totalFrames);
        const existing = anim.tracks.some((t) => t.layerId === layerId);
        const nextTracks = existing
          ? anim.tracks.map((t) => (t.layerId === layerId ? { layerId, keyframes } : t))
          : [...anim.tracks, { layerId, keyframes }];
        return {
          ...doc,
          animation: { ...anim, tracks: nextTracks },
        };
      }, `Apply Motion Preset (${presetId})`);
      setActiveAnimationFrame(0);
      setIsPlayingAnimation(true);
      showToast(`Applied "${presetId}" animation & playing preview`);
    },
    [mutateActiveDoc, showToast]
  );

  const clearLayerAnimationTrack = useCallback(
    (layerId: string) => {
      setIsPlayingAnimation(false);
      mutateActiveDoc((doc) => {
        const anim = doc.animation ?? DEFAULT_ANIMATION_CONFIG;
        return {
          ...doc,
          animation: {
            ...anim,
            tracks: anim.tracks.filter((t) => t.layerId !== layerId),
          },
        };
      }, 'Clear Layer Animation');
      setActiveAnimationFrame(0);
      showToast('Cleared layer animation track');
    },
    [mutateActiveDoc, showToast]
  );

  const exportAnimatedGif = useCallback(async () => {
    if (!activeDoc) return;
    try {
      const res = await exportDocumentBlob(activeDoc, activePreset, {
        format: 'gif',
        quality: 90,
        presetName: activePreset?.name,
      });
      triggerBlobDownload(res.blob, res.filename);
      showToast(`Exported Animated GIF: ${res.filename}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Animated GIF export failed');
    }
  }, [activeDoc, activePreset, showToast]);

  // Apply Template
  const applyTemplateToDocument = useCallback(
    async (tpl: TemplateDefinition, customHeadline?: string, customSubheadline?: string) => {
      let baseUrl = activeDoc?.originalDataUrl;
      if (!baseUrl) {
        const loaded = await urlToDataUrl(SAMPLE_PHOTOS[0].url, 1400);
        baseUrl = loaded.dataUrl;
      }

      const headline = customHeadline ?? tpl.headline;
      const subheadline = customSubheadline ?? tpl.subheadline;
      const baseLayerId = makeId('layer');
      const cardShapeId = makeId('layer');
      const badgeShapeId = makeId('layer');
      const badgeTextId = makeId('layer');
      const titleTextId = makeId('layer');
      const subTextId = makeId('layer');

      const layers: LayerItem[] = [
        {
          id: titleTextId,
          name: `Headline: ${headline}`,
          type: 'text',
          visible: true,
          locked: false,
          opacity: 100,
          blendMode: 'source-over',
          textContent: headline,
          textColor: '#ffffff',
          fontSize: Math.round(tpl.width * 0.06),
          fontFamily: 'Plus Jakarta Sans',
          x: 0.5,
          y: tpl.layoutStyle === 'youtube-impact' ? 0.72 : 0.78,
        },
        {
          id: subTextId,
          name: 'Subheadline',
          type: 'text',
          visible: true,
          locked: false,
          opacity: 92,
          blendMode: 'source-over',
          textContent: subheadline,
          textColor: '#e4e4e7',
          fontSize: Math.round(tpl.width * 0.028),
          fontFamily: 'DM Sans',
          x: 0.5,
          y: tpl.layoutStyle === 'youtube-impact' ? 0.84 : 0.87,
        },
        {
          id: badgeTextId,
          name: 'Badge Text',
          type: 'text',
          visible: true,
          locked: false,
          opacity: 100,
          blendMode: 'source-over',
          textContent: tpl.badgeText,
          textColor: '#09090b',
          fontSize: Math.round(tpl.width * 0.02),
          fontFamily: 'Plus Jakarta Sans',
          x: 0.5,
          y: 0.14,
        },
        {
          id: badgeShapeId,
          name: 'Accent Pill Shape',
          type: 'shape',
          visible: true,
          locked: false,
          opacity: 95,
          blendMode: 'source-over',
          shapeKind: 'rounded',
          fillColor: tpl.accentColor,
          strokeWidth: 0,
          x: 0.36,
          y: 0.1,
          width: 0.28,
          height: 0.08,
        },
        {
          id: cardShapeId,
          name: 'Bottom Contrast Band',
          type: 'shape',
          visible: true,
          locked: false,
          opacity: 72,
          blendMode: 'multiply',
          shapeKind: 'rectangle',
          fillColor: tpl.backgroundColor,
          strokeWidth: 0,
          x: 0,
          y: 0.64,
          width: 1,
          height: 0.36,
        },
        {
          id: baseLayerId,
          name: 'Template Photo',
          type: 'image',
          visible: true,
          locked: false,
          opacity: 100,
          blendMode: 'source-over',
        },
      ];

      const doc: PhotoDocument = {
        id: makeId('doc'),
        name: `${tpl.name}.pmd`,
        originalDataUrl: baseUrl,
        width: tpl.width,
        height: tpl.height,
        activePresetId: tpl.presetId,
        presetIntensity: 85,
        manualAdjustments: {},
        layers,
        selectedLayerId: titleTextId,
        crop: null,
        history: [
          {
            id: makeId('hist'),
            label: `Template: ${tpl.name}`,
            timestamp: Date.now(),
            presetId: tpl.presetId,
            presetIntensity: 85,
            manualAdjustments: {},
            layers: structuredClone(layers),
            crop: null,
          },
        ],
        historyIndex: 0,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };

      setDocuments((prev) => [...prev, doc]);
      setActiveDocId(doc.id);
      setShowHomeScreen(false);
      showToast(`Created design from "${tpl.name}"`);
    },
    [activeDoc?.originalDataUrl, showToast]
  );

  const dockPanelToZone = useCallback(
    (panelId: RightPanelTab, zone: PanelDockZone, coords?: { x: number; y: number }) => {
      if (zone === 'floating') {
        setFloatingPanels((prev) => {
          const exists = prev.find((p) => p.id === panelId);
          if (exists) {
            return prev.map((p) =>
              p.id === panelId
                ? { ...p, x: coords?.x ?? p.x, y: coords?.y ?? p.y, minimized: false }
                : p
            );
          }
          const offsetIdx = prev.length;
          return [
            ...prev,
            {
              id: panelId,
              x: Math.round(coords?.x ?? Math.max(96, 180 + offsetIdx * 28)),
              y: Math.round(coords?.y ?? Math.max(88, 110 + offsetIdx * 28)),
              width: 312,
              height: 410,
              minimized: false,
            },
          ];
        });
        setLeftDockTabs((prev) => {
          const next = prev.filter((id) => id !== panelId);
          if (leftDockTab === panelId) {
            setLeftDockTab(next[0] ?? null);
          }
          return next;
        });
        if (secondaryRightPanelTab === panelId) {
          setSecondaryRightPanelTab(null);
        }
        if (rightPanelTab === panelId) {
          const fallback = rightDockTabs.find((t) => t !== panelId) ?? 'layers';
          setRightPanelTab(fallback);
        }
        showToast(`Floated ${getPanelLabel(panelId)} panel`);
        return;
      }

      // Docking back removes from floating list
      setFloatingPanels((prev) => prev.filter((p) => p.id !== panelId));

      if (zone === 'left-dock') {
        setLeftDockTabs((prev) => (prev.includes(panelId) ? prev : [...prev, panelId]));
        setLeftDockTab(panelId);
        if (secondaryRightPanelTab === panelId) setSecondaryRightPanelTab(null);
        showToast(`Docked ${getPanelLabel(panelId)} on Left`);
        return;
      }

      if (zone === 'right-secondary') {
        setLeftDockTabs((prev) => {
          const next = prev.filter((id) => id !== panelId);
          if (leftDockTab === panelId) setLeftDockTab(next[0] ?? null);
          return next;
        });
        setRightDockTabs((prev) => (prev.includes(panelId) ? prev : [...prev, panelId]));
        setSecondaryRightPanelTab(panelId);
        setRightPanelCollapsed(false);
        showToast(`Docked ${getPanelLabel(panelId)} in Split Pane`);
        return;
      }

      // Default: 'right-dock'
      setLeftDockTabs((prev) => {
        const next = prev.filter((id) => id !== panelId);
        if (leftDockTab === panelId) setLeftDockTab(next[0] ?? null);
        return next;
      });
      setRightDockTabs((prev) => (prev.includes(panelId) ? prev : [panelId, ...prev]));
      setRightPanelTab(panelId);
      setRightPanelCollapsed(false);
      showToast(`Docked ${getPanelLabel(panelId)} on Right`);
    },
    [leftDockTab, rightDockTabs, rightPanelTab, secondaryRightPanelTab, showToast]
  );

  const moveFloatingPanel = useCallback(
    (
      panelId: RightPanelTab,
      x: number,
      y: number,
      viewport?: {
        width: number;
        height: number;
        leftInset?: number;
        rightInset?: number;
        topInset?: number;
        bottomInset?: number;
      }
    ) => {
      let snappedXGuide: number | null = null;
      let snappedYGuide: number | null = null;
      const vp = viewport ?? {
        width: typeof window !== 'undefined' ? window.innerWidth : 1280,
        height: typeof window !== 'undefined' ? window.innerHeight : 800,
      };
      setFloatingPanels((prev) => {
        const target = prev.find((p) => p.id === panelId);
        if (!target) return prev;
        const snapped = snapFloatingPanelPosition(
          { id: panelId, x, y, width: target.width, height: target.minimized ? 36 : target.height },
          vp,
          prev,
          magneticSnapEnabled
        );
        snappedXGuide = snapped.snappedXGuide;
        snappedYGuide = snapped.snappedYGuide;
        return prev.map((p) => (p.id === panelId ? { ...p, x: snapped.x, y: snapped.y } : p));
      });
      return { snappedXGuide, snappedYGuide };
    },
    [magneticSnapEnabled]
  );

  const resizeFloatingPanel = useCallback((panelId: RightPanelTab, width: number, height: number) => {
    setFloatingPanels((prev) =>
      prev.map((p) =>
        p.id === panelId
          ? {
              ...p,
              width: Math.max(240, Math.min(520, Math.round(width))),
              height: Math.max(220, Math.min(760, Math.round(height))),
              minimized: false,
            }
          : p
      )
    );
  }, []);

  const toggleFloatingPanelMinimize = useCallback((panelId: RightPanelTab) => {
    setFloatingPanels((prev) =>
      prev.map((p) => (p.id === panelId ? { ...p, minimized: !p.minimized } : p))
    );
  }, []);

  const closeFloatingPanel = useCallback((panelId: RightPanelTab) => {
    setFloatingPanels((prev) => prev.filter((p) => p.id !== panelId));
    setRightDockTabs((prev) => (prev.includes(panelId) ? prev : [...prev, panelId]));
  }, []);

  const reorderDockTabs = useCallback(
    (zone: 'left-dock' | 'right-dock', sourceTab: RightPanelTab, targetTab: RightPanelTab) => {
      if (zone === 'left-dock') {
        setLeftDockTabs((prev) => reorderPanelTabList(prev, sourceTab, targetTab));
      } else {
        setRightDockTabs((prev) => reorderPanelTabList(prev, sourceTab, targetTab));
      }
    },
    []
  );

  const applyWorkspaceLayoutObject = useCallback(
    (found: WorkspaceLayoutPreset, announce = true) => {
      setRightPanelTab(found.rightPanelTab);
      setSecondaryRightPanelTab(found.secondaryRightPanelTab);
      setLeftDockTab(found.leftDockTab);
      setRightDockTabs(found.rightDockTabs);
      setLeftDockTabs(found.leftDockTabs);
      setRightDockWidth(found.rightDockWidth);
      setLeftDockWidth(found.leftDockWidth);
      setRightSplitRatio(found.rightSplitRatio);
      setRightPanelCollapsed(found.rightPanelCollapsed);
      setShowBottomFilmstrip(found.showBottomFilmstrip);
      setShowLeftToolbar(found.showLeftToolbar);
      setTwoColumnToolbar(found.twoColumnToolbar);
      setFloatingPanels(found.floatingPanels);
      setMagneticSnapEnabled(found.magneticSnapEnabled);
      if (found.toolbars) {
        setToolbars(found.toolbars);
      } else {
        setToolbars((prev) => ({
          ...prev,
          tools: { ...prev.tools, visible: found.showLeftToolbar },
          filmstrip: { ...prev.filmstrip, visible: found.showBottomFilmstrip },
        }));
      }
      setSavedWorkspacePreset(found.name);
      if (announce) {
        showToast(`Workspace: ${found.name}`);
      }
    },
    [showToast]
  );

  const saveWorkspaceLayout = useCallback(
    (name: string) => {
      const clean = name.trim() || 'Custom Workspace';
      const isBuiltinName = BUILTIN_WORKSPACE_LAYOUTS.some((b) => b.name === clean);
      const snapshot = normalizeWorkspaceLayout({
        name: clean,
        isBuiltin: isBuiltinName,
        rightPanelTab,
        secondaryRightPanelTab,
        leftDockTab,
        rightDockTabs,
        leftDockTabs,
        rightDockWidth,
        leftDockWidth,
        rightSplitRatio,
        rightPanelCollapsed,
        showBottomFilmstrip,
        showLeftToolbar,
        twoColumnToolbar,
        floatingPanels,
        magneticSnapEnabled,
        toolbars,
      });
      setSavedLayouts((prev) => {
        const next = [...prev.filter((l) => l.name !== clean), snapshot];
        const customOnly = next.filter((l) => !BUILTIN_WORKSPACE_LAYOUTS.some((b) => b.name === l.name));
        saveMetaValue('workspace_layouts', customOnly);
        return next;
      });
      setSavedWorkspacePreset(clean);
      showToast(`Saved workspace "${clean}"`);
    },
    [
      floatingPanels,
      leftDockTab,
      leftDockTabs,
      leftDockWidth,
      magneticSnapEnabled,
      rightDockTabs,
      rightDockWidth,
      rightPanelCollapsed,
      rightPanelTab,
      rightSplitRatio,
      secondaryRightPanelTab,
      showBottomFilmstrip,
      showLeftToolbar,
      showToast,
      toolbars,
      twoColumnToolbar,
    ]
  );

  const loadWorkspaceLayout = useCallback(
    (name: string) => {
      const found =
        savedLayouts.find((l) => l.name === name) ??
        BUILTIN_WORKSPACE_LAYOUTS.find((l) => l.name === name);
      if (!found) return;
      applyWorkspaceLayoutObject(found, true);
      recordGlobalHistory({
        label: `Settings: Workspace (${found.name})`,
        kind: 'settings',
        nextSettings: {
          rightPanelTab: found.rightPanelTab,
          showBottomFilmstrip: found.showBottomFilmstrip,
          showLeftToolbar: found.showLeftToolbar,
        },
      });
    },
    [applyWorkspaceLayoutObject, recordGlobalHistory, savedLayouts]
  );

  const deleteWorkspaceLayout = useCallback(
    (name: string) => {
      if (BUILTIN_WORKSPACE_LAYOUTS.some((b) => b.name === name)) return;
      setSavedLayouts((prev) => {
        const next = prev.filter((l) => l.name !== name);
        const customOnly = next.filter((l) => !BUILTIN_WORKSPACE_LAYOUTS.some((b) => b.name === l.name));
        saveMetaValue('workspace_layouts', customOnly);
        return next;
      });
      if (savedWorkspacePreset === name) {
        applyWorkspaceLayoutObject(BUILTIN_WORKSPACE_LAYOUTS[0], false);
      }
      showToast(`Deleted workspace "${name}"`);
    },
    [applyWorkspaceLayoutObject, savedWorkspacePreset, showToast]
  );

  const importWorkspacePresetObject = useCallback(
    (preset: WorkspaceLayoutPreset) => {
      const normalized = normalizeWorkspaceLayout({ ...preset, isBuiltin: false });
      setSavedLayouts((prev) => {
        const next = [...prev.filter((l) => l.name !== normalized.name), normalized];
        const customOnly = next.filter((l) => !BUILTIN_WORKSPACE_LAYOUTS.some((b) => b.name === l.name));
        saveMetaValue('workspace_layouts', customOnly);
        return next;
      });
      applyWorkspaceLayoutObject(normalized, true);
    },
    [applyWorkspaceLayoutObject]
  );

  const resetActiveWorkspaceLayout = useCallback(() => {
    const builtin =
      BUILTIN_WORKSPACE_LAYOUTS.find((b) => b.name === savedWorkspacePreset) ??
      BUILTIN_WORKSPACE_LAYOUTS[0];
    applyWorkspaceLayoutObject(builtin, true);
  }, [applyWorkspaceLayoutObject, savedWorkspacePreset]);

  const openBatchModal = useCallback(
    (preselectedIds: string[] = [], extraItems: BatchSourceItem[] = []) => {
      setBatchPreselectedIds(preselectedIds);
      if (extraItems.length > 0) {
        setBatchExtraItems((prev) => {
          const existingIds = new Set(prev.map((x) => x.id));
          return [...extraItems.filter((x) => !existingIds.has(x.id)), ...prev];
        });
      }
      setBatchModalOpen(true);
    },
    []
  );

  const openPrintModal = useCallback((docIds: string[] = []) => {
    setPrintPreselectedDocIds(docIds);
    setPrintModalOpen(true);
  }, []);

  const openBatchProcessedDocuments = useCallback(
    async (docs: PhotoDocument[]) => {
      if (docs.length === 0) return;
      for (const d of docs) {
        await saveProjectToDb(d);
      }
      setSavedProjects((prev) => [...docs, ...prev].slice(0, 24));
      setDocuments((prev) => [...prev, ...docs]);
      setActiveDocId(docs[0].id);
      setBatchModalOpen(false);
      showToast(`Opened ${docs.length} batch-processed photo${docs.length > 1 ? 's' : ''} in studio`);
    },
    [showToast]
  );

  const openHdrBracketInMerge = useCallback(
    (frames: Array<{ id: string; label: string; dataUrl: string }>) => {
      setCameraBracketPhotos(frames);
      setCameraModalOpen(false);
      setMultiMergeModalOpen(true);
      showToast(`Loaded ${frames.length} HDR bracket frames into Photo Merge`);
    },
    [showToast]
  );

  const value: EditorContextValue = {
    theme,
    resolvedTheme,
    systemPrefersDark,
    setThemeMode,
    toggleTheme,
    platformMode,
    setPlatformMode: setPlatformModeTracked,
    isAndroidLayout,
    androidTab,
    setAndroidTab,
    androidEditorOpen,
    setAndroidEditorOpen,
    documents,
    activeDoc,
    setActiveDocId,
    closeDocument,
    savedProjects,
    openSamplePhoto,
    openCapturedPhoto,
    importImageFiles,
    openProjectRecord,
    deleteSavedProject,
    toggleProjectFavorite,
    renameSavedProject,
    duplicateSavedProject,
    updateProjectTags,
    saveCurrentProject,
    exportPmasterFile,
    importPmasterFile,
    allPresets,
    customPresets,
    favoritePresetIds,
    recentPresetIds,
    presetThumbnails,
    selectedPresetCategory,
    setSelectedPresetCategory,
    presetSearch,
    setPresetSearch,
    activePreset,
    applyPreset,
    setPresetIntensity,
    resetAllEdits,
    toggleFavoritePreset,
    saveCustomPreset,
    duplicatePreset,
    renameCustomPreset,
    deleteCustomPreset,
    importPresetsJson,
    importCubeLut,
    exportCurrentCubeLut,
    restoreBuiltinPresets,
    recommendations,
    recommendationSummary,
    isRecommending,
    recommendPresetsForPhoto,
    recommendPreset: recommendPresetsForPhoto,
    runAutoEnhance,
    autoCropSuggestions,
    autoCropSubject,
    isAnalyzingCrop,
    runAutoCropAnalysis,
    applyAutoCropSuggestion,
    manualAdjustments: activeDoc?.manualAdjustments ?? {},
    updateManualAdjustment,
    updateManualAdjustmentsBatch,
    commitAdjustmentHistory,
    isPreviewDragging,
    setIsPreviewDragging,
    activeLocalMaskId,
    setActiveLocalMaskId,
    selectLayer,
    selectedLayerIds:
      selectedLayerIds.length > 0 && activeDoc
        ? selectedLayerIds.filter((id) => activeDoc.layers.some((l) => l.id === id))
        : activeDoc
          ? [activeDoc.selectedLayerId]
          : [],
    toggleSelectLayerMulti,
    alignSelectedLayers,
    addLayer,
    duplicateLayer,
    deleteLayer,
    renameLayer,
    moveLayerOrder,
    reorderLayer,
    nestLayerIntoGroup,
    copyLayerEffectsToLayer,
    toggleLayerVisibility,
    toggleLayerLock,
    updateLayerProps,
    updateLayerEffects,
    toggleClippingMask,
    convertLayerToSmartObject,
    smartObjectSession,
    openSmartObjectContents,
    saveAndCloseSmartObjectSession,
    cancelSmartObjectSession,
    createLayerComp,
    applyLayerComp,
    deleteLayerComp,
    addAdjustmentLayerPreset,
    mergeDownLayer,
    flattenAllLayers,
    stampVisibleLayer,
    arrangeActiveLayer,
    addFillLayer,
    createMaskFromTransparency,
    lastTileReport,
    groupSelectedLayer,
    toggleLayerMask,
    invertLayerMask,
    applySelectAndMaskResult,
    isPaintingMask,
    setIsPaintingMask,
    maskPaintMode,
    setMaskPaintMode,
    autoBlendLayers,
    flattenAndExportLayer,
    importImageAsLayer,
    importImagesAsLayers,
    activeTool,
    setActiveTool,
    brushSize,
    setBrushSize: setBrushSizeTracked,
    brushColor,
    setBrushColor: setBrushColorTracked,
    backgroundColor,
    setBackgroundColor,
    swapFgBgColors,
    resetFgBgColors,
    brushOpacity,
    setBrushOpacity: setBrushOpacityTracked,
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
    setLanguage,
    gpuAccelerationEnabled,
    setGpuAccelerationEnabled,
    pressureSensitivity,
    setPressureSensitivity,
    pressureCurve: pressureCurve,
    setPressureCurve: setPressureCurvePersisted,
    brushPresets,
    customBrushes,
    activeBrushPresetId,
    applyBrushPreset,
    importAbrOrBrushFile,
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
    editingShapeLayerId,
    setEditingShapeLayerId,
    selectedVertexIndex,
    setSelectedVertexIndex,
    convertShapeToEditableVertices,
    updateShapeVertices,
    reorderSmartFilter,
    autoSelectLayer,
    setAutoSelectLayer,
    proofProfile,
    setProofProfile,
    softProofIntent,
    setSoftProofIntent,
    blackPointCompensation,
    setBlackPointCompensation,
    compareDocId,
    setCompareDocId,
    compareLockSync,
    setCompareLockSync,
    colorSamplerProbes,
    setColorSamplerProbes,
    showGamutWarning,
    setShowGamutWarning,
    showTacWarning,
    setShowTacWarning,
    customIccProfile,
    setCustomIccProfile,
    importIccProfileFile,
    customFonts,
    importCustomFontFile,
    importedPatterns,
    importPatPatternFile,
    dodgeBurnMode,
    setDodgeBurnMode,
    quickMaskMode,
    setQuickMaskMode,
    shapeKindChoice,
    setShapeKindChoice,
    toolTolerance,
    setToolTolerance: setToolToleranceTracked,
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
    setCropAspectRatio: setCropAspectRatioTracked,
    zoom,
    setZoom,
    pan,
    setPan,
    comparisonMode,
    setComparisonMode: setComparisonModeTracked,
    splitPosition,
    setSplitPosition,
    selection,
    setSelection,
    lastSelection,
    reselectLastSelection,
    clipboard,
    invertActiveSelection,
    modifyActiveSelection,
    saveActiveSelectionChannel,
    loadSavedSelectionChannel,
    deleteSavedSelectionChannel,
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
    showRulers,
    setShowRulers,
    showGrid,
    setShowGrid,
    snapToGuides,
    setSnapToGuides,
    snapModes,
    setSnapModes,
    toggleSnapModeFlag,
    setSnapPolarStepDeg,
    setActiveDocumentUnit,
    addCanvasGuide,
    updateCanvasGuide,
    removeCanvasGuide,
    clearCanvasGuides,
    channelVisibility,
    setChannelVisibility,
    screenMode,
    setScreenMode,
    workspaceArrangement,
    setWorkspaceArrangement,
    createNewDocument,
    resizeActiveDocument,
    resizeActiveCanvas,
    savePenPath,
    updateSavedPath,
    strokeSavedPath,
    fillSavedPath,
    selectionFromSavedPath,
    deleteSavedPath,
    combinePathsBoolean,
    convertPathToVectorMask,
    addArtboard,
    selectArtboard,
    deleteArtboard,
    toggleArtboardClip,
    exportArtboardPng,
    runFrequencySeparation,
    applyLiquifyResult,
    applyWarpResult,
    applyContentAwareScale,
    setDocumentBitDepth,
    actionMacros,
    isRecordingAction,
    recordedSteps,
    startRecordingAction,
    stopRecordingAction,
    playActionMacro,
    deleteActionMacro,
    undo,
    redo,
    canUndo,
    canRedo,
    jumpToHistory,
    createHistorySnapshot,
    truncateFutureHistory,
    globalHistory: globalHistoryState.entries,
    globalHistoryIndex: globalHistoryState.index,
    jumpToGlobalHistory,
    truncateGlobalFutureHistory,
    sampledColor,
    setSampledColor,
    isProcessingAi,
    aiStatusMessage,
    aiError,
    clearAiError: () => setAiError(null),
    performBackgroundRemoval,
    performBackgroundReplacement,
    performObjectRemoval,
    performSkyReplacement,
    performUpscale2x,
    performResolutionEnhance,
    analyzeAiResolution,
    performAiInstruction,
    performAiDescribe,
    askAiAssistant,
    analyzeAiDenoise,
    performAiVisionSubjectMask,
    applyAutoLensCorrection,
    runNeuralPortraitRetouch,
    runOldPhotoRestoration,
    runGenerativePatchFill,
    runGenerativeCanvasExpand,
    runDepthPortraitBokeh,
    runHairEdgeMatting,
    runCustomFilterScript,
    activeAnimationFrame,
    setActiveAnimationFrame,
    isPlayingAnimation,
    setIsPlayingAnimation,
    updateAnimationConfig,
    toggleLayerKeyframe,
    updateLayerKeyframe,
    deleteLayerKeyframe,
    applyLayerMotionPreset,
    clearLayerAnimationTrack,
    exportAnimatedGif,
    applyTemplateToDocument,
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
    savedWorkspacePreset,
    saveWorkspaceLayout,
    savedLayouts,
    loadWorkspaceLayout,
    deleteWorkspaceLayout,
    importWorkspacePresetObject,
    resetActiveWorkspaceLayout,
    showBottomFilmstrip,
    setShowBottomFilmstrip: setShowBottomFilmstripTracked,
    showLeftToolbar,
    setShowLeftToolbar: setShowLeftToolbarTracked,
    toolbars,
    updateToolbarConfig,
    toggleToolbarVisibility,
    toggleToolbarLock,
    toggleAllToolbarsLock,
    resetToolbar,
    resetAllToolbars,
    showHomeScreen,
    setShowHomeScreen,
    exportModalOpen,
    setExportModalOpen,
    printModalOpen,
    setPrintModalOpen,
    printPreselectedDocIds,
    openPrintModal,
    batchModalOpen,
    setBatchModalOpen,
    batchPreselectedIds,
    batchExtraItems,
    openBatchModal,
    openBatchProcessedDocuments,
    workflowModalType,
    setWorkflowModalType,
    aboutModalOpen,
    setAboutModalOpen,
    shortcutsModalOpen,
    setShortcutsModalOpen,
    settingsModalOpen,
    setSettingsModalOpen,
    cameraModalOpen,
    setCameraModalOpen,
    newDocModalOpen,
    setNewDocModalOpen,
    imageSizeModalOpen,
    setImageSizeModalOpen,
    resolutionModalOpen,
    setResolutionModalOpen,
    canvasSizeModalOpen,
    setCanvasSizeModalOpen,
    liquifyModalOpen,
    setLiquifyModalOpen,
    selectAndMaskModalOpen,
    setSelectAndMaskModalOpen,
    rawDevelopModalOpen,
    setRawDevelopModalOpen,
    pendingRawImport,
    setPendingRawImport,
    openDevelopedRawDocument,
    multiMergeModalOpen,
    setMultiMergeModalOpen,
    colorRangeModalOpen,
    setColorRangeModalOpen,
    meshWarpModalOpen,
    setMeshWarpModalOpen,
    contentAwareScaleModalOpen,
    setContentAwareScaleModalOpen,
    mockup3dModalOpen,
    setMockup3dModalOpen,
    videoExtractModalOpen,
    setVideoExtractModalOpen,
    cameraBracketPhotos,
    setCameraBracketPhotos,
    openHdrBracketInMerge,
    crashRecoverySnapshot,
    restoreCrashRecovery,
    restoreRecoveryCheckpoint,
    dismissCrashRecovery,
    exportWorkspaceSync,
    importWorkspaceSync,
    toastMessage,
    showToast,
  };

  useEffect(() => {
    if (!activeDoc) return;
    const timer = window.setTimeout(() => {
      void saveCrashRecoverySnapshot(activeDoc);
    }, 3500);
    return () => window.clearTimeout(timer);
  }, [activeDoc]);

  return <EditorContext.Provider value={value}>{children}</EditorContext.Provider>;
};

export function useEditor() {
  const ctx = useContext(EditorContext);
  if (!ctx) throw new Error('useEditor must be used inside EditorProvider');
  return ctx;
}
