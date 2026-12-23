export type ThemeMode = 'dark' | 'light' | 'midnight' | 'system';

export type WorkspacePlatformMode = 'auto' | 'desktop' | 'android';

export type AndroidTabId = 'home' | 'presets' | 'ai-studio' | 'templates' | 'projects' | 'gallery';

export type RightPanelTab =
  | 'presets'
  | 'ai-assistant'
  | 'adjustments'
  | 'layers'
  | 'properties'
  | 'history'
  | 'color'
  | 'navigator'
  | 'channels'
  | 'paths'
  | 'actions'
  | 'timeline'
  | 'info'
  | 'notes'
  | 'brush-settings'
  | 'clone-source';

export type ComparisonMode = 'none' | 'split' | 'side-by-side' | 'hold' | 'fullscreen';

export type AutoEnhanceMode = 'natural' | 'balanced' | 'vibrant';

export type SelectionCombineMode = 'new' | 'add' | 'subtract' | 'intersect';

export type ScreenDisplayMode = 'standard' | 'fullscreen-menus' | 'fullscreen';

export type WorkspaceArrangement = 'single' | 'split-vertical';

export type ProofProfile = 'srgb' | 'display-p3' | 'adobe-rgb' | 'prophoto-rgb' | 'cmyk-sim' | 'cmyk-swop';

export type SoftProofIntent =
  | 'perceptual'
  | 'relative-colorimetric'
  | 'saturation'
  | 'absolute-colorimetric';

export interface ColorSamplerProbe {
  id: string;
  label: string;
  x: number; // normalized 0..1
  y: number;
  hex: string;
  rgb: [number, number, number];
}

export interface GradientStop {
  offset: number; // 0..1
  color: string;
}

export interface ShapeGradientConfig {
  enabled?: boolean;
  type: 'solid' | 'linear' | 'radial';
  angleDeg: number; // 0..360
  stops: GradientStop[];
}

export interface CrashRecoverySnapshot {
  savedAt: number;
  docId: string;
  docName: string;
  document: PhotoDocument;
}

export type AppLanguage = 'en' | 'bn' | 'es' | 'ar';

export type PressureCurveMode = 'linear' | 'soft' | 'firm';

export interface ArtboardItem {
  id: string;
  name: string;
  x: number; // px in document coordinates
  y: number;
  width: number;
  height: number;
  backgroundColor?: string;
  clipChildren?: boolean;
}

export type TextWarpMode = 'none' | 'arc' | 'wave' | 'flag';

export interface BrushPresetItem {
  id: string;
  name: string;
  category?: string;
  size: number;
  hardness: number;
  opacity?: number;
  flow: number;
  spacing: number;
  smoothing: number;
  blendMode: BlendMode;
  tipKind?: 'round' | 'chisel' | 'chalk' | 'spatter' | 'watercolor';
  tipBitmapDataUrl?: string;
  source: 'builtin' | 'abr' | 'custom';
}

export type EyedropperSampleSize = 'point' | '3x3' | '5x5' | '11x11' | '31x31' | '51x51' | '101x101';

export type GradientType = 'linear' | 'radial' | 'angle' | 'reflected' | 'diamond';

export type GradientColorMode = 'fg-transparent' | 'fg-bg' | 'bw';

export type PenToolMode = 'path' | 'shape';

export type PatternStampPreset =
  | 'crosshatch'
  | 'checker'
  | 'stripes'
  | 'dots'
  | 'grid'
  | 'carbon';

export type AlignLayerMode =
  | 'left'
  | 'center-h'
  | 'right'
  | 'top'
  | 'center-v'
  | 'bottom'
  | 'dist-h'
  | 'dist-v';

export type ToolId =
  | 'move'
  | 'artboard'
  | 'marquee'
  | 'elliptical-marquee'
  | 'single-row-marquee'
  | 'single-column-marquee'
  | 'lasso'
  | 'polygonal-lasso'
  | 'magnetic-lasso'
  | 'quick-selection'
  | 'object-select'
  | 'magic-wand'
  | 'crop'
  | 'perspective-crop'
  | 'slice'
  | 'slice-select'
  | 'frame'
  | 'eyedropper'
  | 'color-sampler'
  | 'ruler'
  | 'note'
  | 'count'
  | 'remove-tool'
  | 'healing'
  | 'healing-brush'
  | 'patch'
  | 'content-aware-move'
  | 'red-eye'
  | 'brush'
  | 'pencil'
  | 'color-replacement'
  | 'mixer-brush'
  | 'adjustment-brush'
  | 'clone-stamp'
  | 'pattern-stamp'
  | 'history-brush'
  | 'art-history-brush'
  | 'eraser'
  | 'background-eraser'
  | 'magic-eraser'
  | 'gradient'
  | 'paint-bucket'
  | 'pattern-drop'
  | 'dodge-burn'
  | 'retouch'
  | 'sharpen'
  | 'smudge'
  | 'pen'
  | 'freeform-pen'
  | 'curvature-pen'
  | 'add-anchor'
  | 'delete-anchor'
  | 'convert-point'
  | 'text'
  | 'vertical-text'
  | 'text-mask'
  | 'vertical-text-mask'
  | 'path-select'
  | 'direct-select'
  | 'shape'
  | 'hand'
  | 'rotate-view'
  | 'zoom';

export type BlendMode =
  | 'source-over'
  | 'dissolve'
  | 'darken'
  | 'multiply'
  | 'color-burn'
  | 'linear-burn'
  | 'darker-color'
  | 'lighten'
  | 'screen'
  | 'color-dodge'
  | 'linear-dodge'
  | 'lighter-color'
  | 'overlay'
  | 'soft-light'
  | 'hard-light'
  | 'vivid-light'
  | 'linear-light'
  | 'pin-light'
  | 'hard-mix'
  | 'difference'
  | 'exclusion'
  | 'subtract'
  | 'divide'
  | 'hue'
  | 'saturation'
  | 'color'
  | 'luminosity';

export type ColorBitDepth = 8 | 16 | 32;

export interface BlendIfConfig {
  enabled: boolean;
  grayMin: number; // 0..255 (this layer black clip)
  grayMax: number; // 0..255 (this layer white clip)
  underMin: number; // 0..255 (underlying layer black clip)
  underMax: number; // 0..255 (underlying layer white clip)
  feather: number; // 0..64 soft split range
}

export type SmartFilterKind =
  | 'gaussian-blur'
  | 'unsharp-mask'
  | 'high-pass'
  | 'denoise'
  | 'radial-blur'
  | 'oil-paint';

export interface SmartFilterItem {
  id: string;
  kind: SmartFilterKind;
  name: string;
  enabled: boolean;
  amount: number; // 0..100
  radius?: number; // px (1..60)
  maskInverted?: boolean;
}

export interface MeshWarpGrid {
  rows: number; // e.g., 3
  cols: number; // e.g., 3
  /** Normalized offsets in [0..1] document/layer space for each (row+1)*(col+1) control point */
  points: Array<{ x: number; y: number }>;
}

export interface PuppetWarpPin {
  id: string;
  x: number; // normalized 0..1
  y: number;
  dx: number; // normalized delta
  dy: number;
  rotationDeg?: number;
}

export type PresetCategory =
  | 'All'
  | 'Portrait'
  | 'Cinematic'
  | 'Landscape'
  | 'Vintage & Film'
  | 'Black & White'
  | 'Wedding'
  | 'Product'
  | 'Food'
  | 'Creative Effects'
  | 'Street Photography'
  | 'Architecture'
  | 'Night Photography'
  | 'Social Media'
  | 'Fashion'
  | 'Warm & Cool'
  | 'Professional Retouching'
  | 'Resolution & Clarity'
  | 'My Presets';

export type ResolutionScaleMode = '1x' | '1.5x' | '2x' | '4x' | '4k';

export type ResolutionEnhancePresetId =
  | 'hd-clarity'
  | 'portrait-recover'
  | 'text-crisp'
  | 'photo-restore'
  | 'ultra-4k-cinema';

export interface ResolutionEnhanceOptions {
  scale: ResolutionScaleMode;
  presetId: ResolutionEnhancePresetId;
  detailBoost: number; // 0..100
  denoisePrepass: number; // 0..100
  haloSuppression: number; // 0..100
  microContrast: number; // 0..100
}

export interface AiResolutionAnalysis {
  recommendedScale: ResolutionScaleMode;
  recommendedPresetId: ResolutionEnhancePresetId;
  detailBoost: number;
  denoisePrepass: number;
  haloSuppression: number;
  microContrast: number;
  sharpnessScore: number;
  artifactSeverity: string;
  subjectFocus: string;
  explanation: string;
  source: 'gemini' | 'local';
}

export interface SplitToningParams {
  shadowHue: number; // 0-360
  shadowSaturation: number; // 0-100
  highlightHue: number; // 0-360
  highlightSaturation: number; // 0-100
  balance: number; // -50 to 50
}

export interface CreativeEffectParams {
  blur: number; // 0-20
  blurType: 'gaussian' | 'motion' | 'radial' | 'lens';
  glow: number; // 0-60
  halftone: number; // 0-100
  duotone: boolean;
  duotoneShadow: string;
  duotoneHighlight: string;
  posterize: number; // 0 (off) or 2-16
  sketch: number; // 0-100
  watercolor: number; // 0-100
  highPass: number; // 0-100
}

export interface LensCorrectionParams {
  enabled: boolean;
  distortion: number; // -50 (barrel fix) to +50 (pincushion fix)
  chromaticAberration: number; // 0 to 100
  vignetteCorrection: number; // 0 to 100
  profileLabel?: string;
}

export type HslChannelKey = 'reds' | 'oranges' | 'yellows' | 'greens' | 'blues' | 'purples';

export interface HslChannelAdjustment {
  hue: number; // -45 to 45
  saturation: number; // -80 to 80
  luminance: number; // -60 to 60
}

export type HslMixerParams = Record<HslChannelKey, HslChannelAdjustment>;

export interface ToneCurvePoint {
  x: number; // 0..1
  y: number; // 0..1
}

export interface ToneCurveParams {
  rgb: ToneCurvePoint[];
  r: ToneCurvePoint[];
  g: ToneCurvePoint[];
  b: ToneCurvePoint[];
}

export interface LocalAdjustmentMask {
  id: string;
  name: string;
  kind: 'radial' | 'linear';
  enabled: boolean;
  x: number; // center (radial) or start (linear), 0..1
  y: number;
  radiusX: number; // radial rx (or linear endX offset)
  radiusY: number; // radial ry (or linear endY offset)
  feather: number; // 0..100
  invert?: boolean;
  exposure: number; // -40 to 40
  temperature: number; // -40 to 40
  contrast: number; // -40 to 40
  clarity: number; // -40 to 40
  saturation: number; // -60 to 60
}

export interface Lut3dData {
  size: number;
  data: number[]; // flattened RGB triplets 0..1 (length = size^3 * 3)
  name?: string;
}

export interface PerspectiveQuad {
  tl: { x: number; y: number };
  tr: { x: number; y: number };
  br: { x: number; y: number };
  bl: { x: number; y: number };
}

export interface TransformParams {
  rotation90: 0 | 90 | 180 | 270;
  straighten: number; // -45 to 45 deg
  flipH: boolean;
  flipV: boolean;
  perspectiveV: number; // -30 to 30
  perspectiveH: number; // -30 to 30
  perspectiveQuad?: PerspectiveQuad | null;
}

export interface PresetParameters {
  exposure: number; // -50 to 50
  brightness: number; // -50 to 50
  contrast: number; // -50 to 50
  highlights: number; // -60 to 60
  shadows: number; // -60 to 60
  whites: number; // -40 to 40
  blacks: number; // -40 to 40
  temperature: number; // -50 to 50
  tint: number; // -40 to 40
  vibrance: number; // -50 to 60
  saturation: number; // -100 to 60
  hue: number; // -180 to 180
  clarity: number; // -30 to 50
  sharpen: number; // 0 to 60
  denoise: number; // 0 to 100
  grain: number; // 0 to 40
  vignette: number; // 0 to 60
  fade: number; // 0 to 45
  curveShadows: number; // -30 to 30
  curveMidtones: number; // -30 to 30
  curveHighlights: number; // -30 to 30
  splitToning: SplitToningParams;
  creative: CreativeEffectParams;
  lensCorrection: LensCorrectionParams;
  hsl: HslMixerParams;
  toneCurve: ToneCurveParams;
  localMasks: LocalAdjustmentMask[];
  lut3d: Lut3dData | null;
}

export interface PresetDefinition {
  id: string;
  name: string;
  category: Exclude<PresetCategory, 'All'>;
  description: string;
  parameters: Partial<PresetParameters>;
  tags: string[];
  isCustom?: boolean;
  collection?: string;
  createdAt?: number;
}

export interface LayerLockFlags {
  transparency?: boolean;
  pixels?: boolean;
  position?: boolean;
  autoNest?: boolean;
  all?: boolean;
}

export interface FillGeneratorConfig {
  kind: 'solid' | 'gradient' | 'pattern';
  color?: string;
  gradientStops?: GradientStop[];
  angleDeg?: number;
  patternKind?: PatternStampPreset;
  scale?: number;
}

export interface LayerEffects {
  /** Shared directional light angle in degrees (default 120) */
  globalLightAngle?: number;
  dropShadow?: {
    enabled: boolean;
    offsetX: number;
    offsetY: number;
    blur: number;
    color: string;
    opacity: number;
    useGlobalLight?: boolean;
  };
  innerShadow?: {
    enabled: boolean;
    offsetX: number;
    offsetY: number;
    blur: number;
    color: string;
    opacity: number;
    useGlobalLight?: boolean;
  };
  stroke?: {
    enabled: boolean;
    width: number;
    color: string;
    opacity?: number;
  };
  outerGlow?: {
    enabled: boolean;
    blur: number;
    color: string;
    opacity: number;
  };
  innerGlow?: {
    enabled: boolean;
    blur: number;
    color: string;
    opacity: number;
  };
  bevelEmboss?: {
    enabled: boolean;
    depth: number; // 1..20
    highlightOpacity: number; // 0..100
    shadowOpacity: number; // 0..100
    useGlobalLight?: boolean;
  };
  colorOverlay?: {
    enabled: boolean;
    color: string;
    opacity: number;
  };
  gradientOverlay?: {
    enabled: boolean;
    angleDeg: number;
    opacity: number;
    stops: GradientStop[];
  };
  patternOverlay?: {
    enabled: boolean;
    patternKind: PatternStampPreset;
    scale: number;
    opacity: number;
  };
}

export interface LayerItem {
  id: string;
  name: string;
  type: 'image' | 'adjustment' | 'paint' | 'text' | 'shape' | 'group';
  visible: boolean;
  locked: boolean;
  /** Granular per-node Photoshop lock permissions */
  lockFlags?: LayerLockFlags;
  /** Photoshop CC right-click layer color label */
  colorTag?: 'none' | 'red' | 'orange' | 'yellow' | 'green' | 'blue' | 'violet' | 'gray';
  /** Group isolation compositing behavior: pass-through vs isolated normal offscreen buffer */
  groupIsolation?: 'pass-through' | 'normal';
  opacity: number; // 0 to 100
  fillOpacity?: number; // 0 to 100 (Photoshop Fill %)
  blendMode: BlendMode;
  parentId?: string;
  clippingMask?: boolean;
  /** Procedural resolution-independent Fill Layer generator */
  fillGenerator?: FillGeneratorConfig;
  /** Linked vector path ID used as sharp zoom-independent Vector Mask */
  vectorMaskPathId?: string;
  rotation?: number; // Free Transform degrees
  skewX?: number; // Free Transform skew degrees X
  skewY?: number; // Free Transform skew degrees Y
  hasMask?: boolean;
  maskEnabled?: boolean;
  maskDensity?: number; // 0 to 100
  maskFeather?: number; // 0 to 40 px
  // Paint / raster overlay stored as dataUrl
  rasterDataUrl?: string;
  // Mask stored as grayscale/alpha dataUrl
  maskDataUrl?: string;
  // Text properties
  textContent?: string;
  textColor?: string;
  fontSize?: number;
  fontFamily?: string;
  fontWeight?: 'normal' | 'bold' | number;
  fontWidth?: number; // Variable font stretch % (75..150)
  fontSlant?: number; // Variable font oblique angle deg (-18..18)
  fontStyle?: 'normal' | 'italic';
  textDecoration?: 'none' | 'underline';
  textTransform?: 'none' | 'uppercase';
  textAlign?: 'left' | 'center' | 'right';
  letterSpacing?: number;
  lineHeight?: number;
  textStrokeColor?: string;
  textStrokeWidth?: number;
  textWarp?: TextWarpMode;
  textWarpAmount?: number; // -100 to 100
  baselineShift?: number; // px offset (-40 to 40)
  openTypeLigatures?: boolean;
  stylisticSet?: 'normal' | 'small-caps' | 'all-small' | 'tabular-nums';
  kerningPairs?: Record<string, number>;
  textPathId?: string;
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  // Shape properties
  shapeKind?: 'rectangle' | 'circle' | 'rounded' | 'triangle' | 'badge' | 'line' | 'polygon';
  fillColor?: string;
  shapeGradient?: ShapeGradientConfig;
  strokeColor?: string;
  strokeWidth?: number;
  strokeAlign?: 'center' | 'inside' | 'outside';
  strokeProfile?: 'uniform' | 'taper-ends' | 'pressure';
  shapeCornerRadius?: number;
  shapeDashed?: boolean;
  compoundBooleanOp?: 'unite' | 'subtract' | 'intersect' | 'exclude';
  // Editable per-vertex Bezier control points (normalized 0..1 document coordinates)
  shapeVertices?: BezierAnchor[];
  shapeClosed?: boolean;
  artboardId?: string;
  // Smart Object non-destructive preservation, nested sub-doc & Smart Filters stack
  isSmartObject?: boolean;
  smartOriginalDataUrl?: string;
  smartObjectDoc?: SmartObjectPayload;
  linkedAssetId?: string;
  smartFilters?: SmartFilterItem[];
  filterMaskDataUrl?: string;
  filterMaskInverted?: boolean;
  meshWarp?: MeshWarpGrid | null;
  // Photoshop Blend If range clipping
  blendIf?: BlendIfConfig;
  // Adjustment layer overrides
  adjustmentParams?: Partial<PresetParameters>;
  // Photoshop Layer Effects (fx)
  effects?: LayerEffects;
}

export interface SmartObjectPayload {
  name: string;
  width: number;
  height: number;
  originalDataUrl: string;
  layers: LayerItem[];
  activePresetId: string | null;
  presetIntensity: number;
  manualAdjustments: Partial<PresetParameters>;
}

export interface LayerCompItem {
  id: string;
  name: string;
  comment?: string;
  createdAt: number;
  selectedLayerId: string;
  snapshots: Array<{
    layerId: string;
    visible: boolean;
    opacity: number;
    blendMode: BlendMode;
    x?: number;
    y?: number;
  }>;
}

export type DocumentUnit = 'px' | 'pt' | 'mm' | 'cm' | 'in';

export type SnapTargetKind =
  | 'endpoint'
  | 'midpoint'
  | 'intersection'
  | 'perpendicular'
  | 'tangent'
  | 'quadrant'
  | 'polar'
  | 'smart-spacing'
  | 'center'
  | 'guide'
  | 'grid'
  | 'extension';

export interface SnapModeFlags {
  enabled: boolean;
  endpoint: boolean;
  midpoint: boolean;
  intersection: boolean;
  perpendicular: boolean;
  tangent: boolean;
  quadrant: boolean;
  polar: boolean;
  polarStepDeg: number;
  smartSpacing: boolean;
  center: boolean;
  grid: boolean;
  guides: boolean;
  showReferenceLines: boolean;
  showRuleOfThirds: boolean;
  showCenterAxes: boolean;
  gridDivisions: number;
  tolerancePx: number;
}

export interface SnapReferenceLine {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  kind: 'guide' | 'alignment' | 'perpendicular' | 'extension' | 'intersection' | 'polar' | 'spacing';
  label?: string;
}

export interface CanvasGuide {
  id: string;
  axis: 'h' | 'v';
  position: number; // normalized 0..1
  label?: string;
  locked?: boolean;
}

export interface BezierAnchor {
  x: number;
  y: number;
  inX?: number;
  inY?: number;
  outX?: number;
  outY?: number;
  cusp?: boolean;
}

export interface VectorPathItem {
  id: string;
  name: string;
  points: BezierAnchor[];
  closed: boolean;
  createdAt: number;
}

export interface SavedSelectionChannel {
  id: string;
  name: string;
  selection: SelectionRect;
  createdAt: number;
}

export interface ActionMacroStep {
  kind: 'preset' | 'auto-enhance' | 'adjustment' | 'rotate' | 'smart-filter' | 'bit-depth' | 'blend-mode';
  label: string;
  payload: Record<string, unknown>;
}

export interface ActionMacro {
  id: string;
  name: string;
  isBuiltin?: boolean;
  steps: ActionMacroStep[];
}

export interface ChannelVisibility {
  r: boolean;
  g: boolean;
  b: boolean;
  cmykPlate?: 'all' | 'c' | 'm' | 'y' | 'k';
  halftoneLpi?: number;
}

export interface CropRect {
  x: number; // normalized 0..1
  y: number;
  width: number;
  height: number;
}

export type SelectionAlgebraMode = 'replace' | 'add' | 'subtract' | 'intersect';

export interface SelectionAlphaBuffer {
  width: number;
  height: number;
  /** 8-bit soft grayscale alpha (0 = unselected, 255 = fully selected) */
  alpha: Uint8Array;
}

export interface SelectionRect {
  x: number;
  y: number;
  width: number;
  height: number;
  shape: 'rect' | 'ellipse' | 'lasso' | 'wand';
  points?: Array<{ x: number; y: number }>;
  wandMask?: {
    width: number;
    height: number;
    mask: Uint8Array;
  };
  /** Optional soft 0..255 spatial-gating alpha mask for feathered/matted selections */
  alphaMask?: SelectionAlphaBuffer;
  /** Optional feather radius in px associated with this selection */
  featherPx?: number;
  maskDataUrl?: string;
  /** Optional normalized (0..1) translation offset applied to maskDataUrl / alphaMask / wandMask when the selection is moved */
  maskOffsetX?: number;
  maskOffsetY?: number;
}

export interface HistoryEntry {
  id: string;
  label: string;
  timestamp: number;
  presetId: string | null;
  presetIntensity: number;
  manualAdjustments: Partial<PresetParameters>;
  layers: LayerItem[];
  crop: CropRect | null;
  transform?: TransformParams;
}

export interface ExifMetadata {
  captureDate?: string;
  location?: string;
  cameraMakeModel?: string;
  lens?: string;
  focalLength?: string;
  aperture?: string;
  shutterSpeed?: string;
  iso?: string;
  syncedAt?: string;
}

export interface PhotoDocument {
  id: string;
  name: string;
  originalDataUrl: string;
  width: number;
  height: number;
  activePresetId: string | null;
  presetIntensity: number; // 0-100
  manualAdjustments: Partial<PresetParameters>;
  layers: LayerItem[];
  selectedLayerId: string;
  crop: CropRect | null;
  transform?: TransformParams;
  history: HistoryEntry[];
  historyIndex: number;
  createdAt: number;
  updatedAt: number;
  isFavorite?: boolean;
  isDraft?: boolean;
  tags?: string[];
  dpi?: number;
  displayUnit?: DocumentUnit;
  bitDepth?: ColorBitDepth;
  iccProfile?: ProofProfile;
  symmetryCount?: number;
  exif?: ExifMetadata;
  guides?: CanvasGuide[];
  savedPaths?: VectorPathItem[];
  savedChannels?: SavedSelectionChannel[];
  artboards?: ArtboardItem[];
  activeArtboardId?: string | null;
  layerComps?: LayerCompItem[];
  animation?: DocumentAnimationConfig;
}

export type AnimationEasing = 'linear' | 'ease-in' | 'ease-out' | 'ease-in-out' | 'bounce' | 'bezier';

export type MotionPresetId =
  | 'fade-in'
  | 'slide-in-left'
  | 'slide-up'
  | 'ken-burns'
  | 'pulse-breathe'
  | 'float-hover'
  | 'spin-360';

export interface AnimationKeyframe {
  frame: number;
  x?: number;
  y?: number;
  scale?: number; // multiplier 0.1..3.0 (default 1)
  opacity?: number;
  rotation?: number;
  blurAmount?: number; // animatable Gaussian Blur Smart Filter px (0..25)
  visible?: boolean;
  easing?: AnimationEasing;
  bezier?: [number, number, number, number]; // cubic-bezier(x1, y1, x2, y2)
}

export interface AnimationTrack {
  layerId: string;
  keyframes: AnimationKeyframe[];
}

export interface DocumentAnimationConfig {
  fps: 12 | 24 | 30 | 60;
  totalFrames: number;
  loop: boolean;
  onionSkin: boolean;
  tracks: AnimationTrack[];
}

export interface CanvasClipboardData {
  dataUrl: string;
  x: number; // normalized [0..1] document X
  y: number; // normalized [0..1] document Y
  width: number; // normalized [0..1] document width
  height: number; // normalized [0..1] document height
  sourceLayerName: string;
  fromSelection: boolean;
}

export interface PresetRecommendation {
  presetId: string;
  reason: string;
  suggestedIntensity: number;
  score: number;
}

export interface ImageMetadata {
  fileName: string;
  width: number;
  height: number;
  aspectRatio: number;
  orientation: 'portrait' | 'landscape' | 'square';
  megapixels: number;
}

export interface RecommendationSummary {
  subject: string;
  summary: string;
  brightnessLabel?: string;
  contrastLabel?: string;
  orientation?: string;
  source?: 'ai-vision' | 'offline-analyzer';
}

export interface AutoCropSuggestion {
  id: string;
  aspectRatio: '4:5' | '16:9' | '1:1' | '3:4' | '3:2';
  label: string;
  platformHint: string;
  reason: string;
  confidence: number; // 0-100
  crop: CropRect;
  subjectCenter: { x: number; y: number };
}

export interface ImageMetrics {
  avgLuminance: number;
  contrastSpread: number;
  highlightClipRatio: number;
  shadowCrushRatio: number;
  warmthBalance: number; // positive = warm, negative = cool
  avgSaturation: number;
  skinToneRatio: number;
  greenRatio: number;
  blueSkyRatio: number;
  edgeDetail: number;
}

export interface TemplateDefinition {
  id: string;
  name: string;
  category:
    | 'Social Media'
    | 'Facebook Covers'
    | 'YouTube Thumbnails'
    | 'Posters'
    | 'Banners'
    | 'Business Cards'
    | 'Invitations'
    | 'Promotional'
    | 'Collages'
    | 'Profile Pictures';
  width: number;
  height: number;
  aspectLabel: string;
  backgroundColor: string;
  accentColor: string;
  presetId: string;
  headline: string;
  subheadline: string;
  badgeText: string;
  layoutStyle: 'editorial-split' | 'bold-poster' | 'minimal-card' | 'youtube-impact' | 'collage-grid' | 'avatar-ring';
}

export interface ProjectFilePmaster {
  format: 'PHOTO_MASTER_PROJECT';
  formatVersion: '1.0';
  app: 'PHOTO MASTER';
  developer: 'Mosaddaq';
  savedAt: string;
  document: Omit<PhotoDocument, 'history' | 'historyIndex'> & {
    history?: HistoryEntry[];
  };
  customPresets?: PresetDefinition[];
}

export interface PresetExportPackage {
  format: 'PHOTO_MASTER_PRESETS';
  formatVersion: '1.0';
  exportedAt: string;
  presets: PresetDefinition[];
}
