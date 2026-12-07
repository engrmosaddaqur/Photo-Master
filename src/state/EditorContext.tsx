import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { BUILTIN_PRESETS } from '../presets/library';
import { analyzeImageMetrics, computeAutoCropSuggestions, computeAutoEnhance, extractImageMetadata, recommendPresetsOffline } from '../preset-engine/analyzer';
import { combineParameters, DEFAULT_PARAMETERS, DEFAULT_TRANSFORM, renderPresetThumbnailDataUrl } from '../preset-engine/engine';
import { exportPresetToCubeLut, parseCubeLutToPreset } from '../presets/cubeLut';
import {
  AndroidTabId,
  AutoCropSuggestion,
  AutoEnhanceMode,
  BlendMode,
  ComparisonMode,
  CropRect,
  HistoryEntry,
  LayerItem,
  PhotoDocument,
  PresetCategory,
  PresetDefinition,
  PresetParameters,
  PresetRecommendation,
  RecommendationSummary,
  RightPanelTab,
  SelectionRect,
  TemplateDefinition,
  ThemeMode,
  ToolId,
  TransformParams,
  WorkspacePlatformMode,
} from '../types/editor';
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
  applyBackgroundBackdrop,
  removeBackgroundOffline,
  removeObjectInpaintOffline,
  replaceSkyOffline,
  upscaleImageOffline,
} from '../services/pixelTools';
import {
  exportLayerAsTransparentPng,
  parsePmasterProject,
  parsePresetPackage,
  serializePmasterProject,
  triggerBlobDownload,
} from '../export/exporter';
import { computeAutoBlendForDocument } from '../layers/autoBlend';
import { BatchSourceItem } from '../services/batchProcessor';
import { getSystemPrefersDark, resolveThemeMode } from '../services/theme';
import { buildResetAllDocument } from './documentOps';
import { computeExifLensCorrection, ExifLensCorrectionResult } from '../services/lensCorrection';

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
  addLayer: (type: LayerItem['type'], options?: Partial<LayerItem>) => void;
  duplicateLayer: (layerId: string) => void;
  deleteLayer: (layerId: string) => void;
  renameLayer: (layerId: string, name: string) => void;
  moveLayerOrder: (layerId: string, direction: 'up' | 'down') => void;
  toggleLayerVisibility: (layerId: string) => void;
  toggleLayerLock: (layerId: string) => void;
  updateLayerProps: (layerId: string, patch: Partial<LayerItem>, pushHist?: boolean) => void;
  groupSelectedLayer: () => void;
  toggleLayerMask: (layerId: string) => void;
  isPaintingMask: boolean;
  setIsPaintingMask: (v: boolean) => void;
  maskPaintMode: 'reveal' | 'hide';
  setMaskPaintMode: (m: 'reveal' | 'hide') => void;
  autoBlendLayers: (targetLayerId?: string) => Promise<void>;
  flattenAndExportLayer: (layerId: string) => Promise<void>;
  importImageAsLayer: (file: File) => Promise<void>;

  // Tools, Canvas, Selection, Crop, History
  activeTool: ToolId;
  setActiveTool: (t: ToolId) => void;
  brushSize: number;
  setBrushSize: (s: number) => void;
  brushColor: string;
  setBrushColor: (c: string) => void;
  brushOpacity: number;
  setBrushOpacity: (o: number) => void;
  shapeKindChoice: 'rounded' | 'rectangle' | 'circle' | 'line';
  setShapeKindChoice: (s: 'rounded' | 'rectangle' | 'circle' | 'line') => void;
  toolTolerance: number;
  setToolTolerance: (t: number) => void;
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
  applyCropRect: (crop: CropRect | null) => void;
  updateTransform: (patch: Partial<TransformParams>, historyLabel?: string) => void;
  undo: () => void;
  redo: () => void;
  canUndo: boolean;
  canRedo: boolean;
  jumpToHistory: (index: number) => void;
  createHistorySnapshot: (label?: string) => void;
  truncateFutureHistory: () => void;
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
  performAiInstruction: (instruction: string) => Promise<{ title: string; explanation: string } | null>;
  performAiDescribe: () => Promise<{ description: string; lightingAssessment: string; dominantMood: string; suggestions: Array<{ title: string; instruction: string }> } | null>;
  askAiAssistant: (message: string) => Promise<{ reply: string; applied: boolean }>;
  analyzeAiDenoise: () => Promise<AiDenoiseResult | null>;
  applyAutoLensCorrection: () => ExifLensCorrectionResult | null;

  // Templates & Workspace UI
  applyTemplateToDocument: (tpl: TemplateDefinition, customHeadline?: string, customSubheadline?: string) => Promise<void>;
  rightPanelTab: RightPanelTab;
  setRightPanelTab: (tab: RightPanelTab) => void;
  savedWorkspacePreset: string;
  saveWorkspaceLayout: (name: string) => void;
  savedLayouts: Array<{ name: string; rightPanelTab: RightPanelTab; showBottomFilmstrip: boolean; showLeftToolbar: boolean }>;
  loadWorkspaceLayout: (name: string) => void;
  showBottomFilmstrip: boolean;
  setShowBottomFilmstrip: (v: boolean) => void;
  showLeftToolbar: boolean;
  setShowLeftToolbar: (v: boolean) => void;
  exportModalOpen: boolean;
  setExportModalOpen: (v: boolean) => void;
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
      name: 'Original Photo',
      type: 'image',
      visible: true,
      locked: false,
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
  const [theme, setTheme] = useState<ThemeMode>(() => loadLocalMeta<ThemeMode>('theme', 'dark'));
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
  const [brushOpacity, setBrushOpacity] = useState<number>(85);
  const [shapeKindChoice, setShapeKindChoice] = useState<'rounded' | 'rectangle' | 'circle' | 'line'>('rounded');
  const [toolTolerance, setToolTolerance] = useState<number>(32);
  const [cropAspectRatio, setCropAspectRatio] = useState<'free' | '1:1' | '4:5' | '16:9' | '3:4'>('free');
  const [zoom, setZoom] = useState<number>(1);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [comparisonMode, setComparisonMode] = useState<ComparisonMode>('none');
  const [splitPosition, setSplitPosition] = useState<number>(50);
  const [selection, setSelection] = useState<SelectionRect | null>(null);
  const [sampledColor, setSampledColor] = useState<string>('#f59e0b');
  const [isPreviewDragging, setIsPreviewDragging] = useState<boolean>(false);
  const [activeLocalMaskId, setActiveLocalMaskId] = useState<string | null>(null);
  const [isPaintingMask, setIsPaintingMask] = useState<boolean>(false);
  const [maskPaintMode, setMaskPaintMode] = useState<'reveal' | 'hide'>('reveal');

  const [isProcessingAi, setIsProcessingAi] = useState<boolean>(false);
  const [aiStatusMessage, setAiStatusMessage] = useState<string | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);

  const [rightPanelTab, setRightPanelTab] = useState<RightPanelTab>('presets');
  const [showBottomFilmstrip, setShowBottomFilmstrip] = useState<boolean>(true);
  const [showLeftToolbar, setShowLeftToolbar] = useState<boolean>(true);
  const [savedWorkspacePreset, setSavedWorkspacePreset] = useState<string>('Preset Studio');
  const [savedLayouts, setSavedLayouts] = useState<
    Array<{ name: string; rightPanelTab: RightPanelTab; showBottomFilmstrip: boolean; showLeftToolbar: boolean }>
  >(() =>
    loadLocalMeta('workspace_layouts', [
      { name: 'Preset Studio', rightPanelTab: 'presets', showBottomFilmstrip: true, showLeftToolbar: true },
      { name: 'Pro Retouch', rightPanelTab: 'layers', showBottomFilmstrip: false, showLeftToolbar: true },
      { name: 'Minimalist Preview', rightPanelTab: 'presets', showBottomFilmstrip: true, showLeftToolbar: false },
    ])
  );

  const [exportModalOpen, setExportModalOpen] = useState<boolean>(false);
  const [batchModalOpen, setBatchModalOpen] = useState<boolean>(false);
  const [batchPreselectedIds, setBatchPreselectedIds] = useState<string[]>([]);
  const [batchExtraItems, setBatchExtraItems] = useState<BatchSourceItem[]>([]);
  const [workflowModalType, setWorkflowModalType] = useState<'portrait' | 'landscape' | 'product' | 'social' | null>(null);
  const [aboutModalOpen, setAboutModalOpen] = useState<boolean>(false);
  const [shortcutsModalOpen, setShortcutsModalOpen] = useState<boolean>(false);
  const [settingsModalOpen, setSettingsModalOpen] = useState<boolean>(false);
  const [cameraModalOpen, setCameraModalOpen] = useState<boolean>(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const toastTimer = useRef<number | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToastMessage(null), 3200);
  }, []);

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

  // Theme sync with <html> class (leveraging CSS @custom-variant dark)
  useEffect(() => {
    const root = document.documentElement;
    if (resolvedTheme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    saveMetaValue('theme', theme);
  }, [resolvedTheme, theme]);

  const setThemeMode = useCallback(
    (m: ThemeMode) => {
      setTheme(m);
      const nextResolved = resolveThemeMode(m, systemPrefersDark);
      showToast(
        m === 'system'
          ? `Theme synced to System (${nextResolved === 'dark' ? 'Dark' : 'Light'})`
          : `Switched to ${nextResolved === 'dark' ? 'Dark' : 'Light'} mode`
      );
    },
    [showToast, systemPrefersDark]
  );

  const toggleTheme = useCallback(() => {
    setTheme(resolvedTheme === 'dark' ? 'light' : 'dark');
  }, [resolvedTheme]);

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

  // Load initial sample photo + saved projects from IndexedDB
  useEffect(() => {
    let mounted = true;
    (async () => {
      const projects = await loadAllProjectsFromDb();
      if (!mounted) return;
      setSavedProjects(projects);

      // Always open a crisp sample photo immediately so beginners can click presets right away
      const defaultSample = SAMPLE_PHOTOS[1]; // Alpine Golden Lake
      try {
        const loaded = await urlToDataUrl(defaultSample.url, 1600);
        if (!mounted) return;
        const doc = createDocumentFromData(defaultSample.name, loaded.dataUrl, loaded.width, loaded.height);
        if (defaultSample.exif) {
          doc.exif = { ...defaultSample.exif };
        }
        setDocuments([doc]);
        setActiveDocId(doc.id);
      } catch {
        // Fallback if sample fails
      }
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
      setDocuments((prev) =>
        prev.map((doc) => {
          if (doc.id !== (activeDocId ?? prev[0]?.id)) return doc;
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
          return updated;
        })
      );
    },
    [activeDocId]
  );

  const openSamplePhoto = useCallback(async (url: string, name: string) => {
    const loaded = await urlToDataUrl(url, 1800);
    const sampleMeta = SAMPLE_PHOTOS.find((s) => s.url === url || s.name === name);
    const doc = createDocumentFromData(name, loaded.dataUrl, loaded.width, loaded.height);
    if (sampleMeta?.exif) {
      doc.exif = { ...sampleMeta.exif };
    }
    setDocuments((prev) => [...prev, doc]);
    setActiveDocId(doc.id);
    setRecommendations([]);
    setRecommendationSummary(null);
    setAutoCropSuggestions([]);
    setAutoCropSubject(null);
    setZoom(1);
    setPan({ x: 0, y: 0 });
    showToast(`Opened ${name}`);
  }, [showToast]);

  const openCapturedPhoto = useCallback(
    async (dataUrl: string, width: number, height: number, name: string) => {
      const doc = createDocumentFromData(name, dataUrl, width, height);
      doc.exif = {
        captureDate: new Date().toISOString().slice(0, 16).replace('T', ' '),
        cameraMakeModel: 'Device Camera',
      };
      await saveProjectToDb(doc);
      setSavedProjects((prev) => [doc, ...prev]);
      setDocuments((prev) => [...prev, doc]);
      setActiveDocId(doc.id);
      setRecommendations([]);
      setRecommendationSummary(null);
      setAutoCropSuggestions([]);
      setAutoCropSubject(null);
      setZoom(1);
      setPan({ x: 0, y: 0 });
      setAndroidEditorOpen(true);
      showToast(`Captured "${name}" — ready to edit`);
    },
    [showToast]
  );

  const importImageFiles = useCallback(async (files: FileList | File[]) => {
    const arr = Array.from(files);
    for (const file of arr) {
      if (file.name.toLowerCase().endsWith('.pmaster')) {
        const text = await file.text();
        const parsed = parsePmasterProject(text);
        const restored: PhotoDocument = {
          ...parsed.document,
          id: makeId('doc'),
          history: parsed.document.history ?? [],
          historyIndex: Math.max(0, (parsed.document.history?.length ?? 1) - 1),
        };
        setDocuments((prev) => [...prev, restored]);
        setActiveDocId(restored.id);
        showToast(`Opened project ${restored.name}`);
        continue;
      }
      const loaded = await fileToDataUrl(file, 2200);
      const doc = createDocumentFromData(loaded.name, loaded.dataUrl, loaded.width, loaded.height);
      if (loaded.exif) {
        doc.exif = loaded.exif;
      }
      setDocuments((prev) => [...prev, doc]);
      setActiveDocId(doc.id);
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
  }, [showToast]);

  const closeDocument = useCallback((id: string) => {
    setDocuments((prev) => {
      const next = prev.filter((d) => d.id !== id);
      if (activeDocId === id) {
        setActiveDocId(next[0]?.id ?? null);
      }
      return next;
    });
  }, [activeDocId]);

  const openProjectRecord = useCallback((project: PhotoDocument) => {
    setDocuments((prev) => {
      const existing = prev.find((d) => d.id === project.id);
      if (existing) return prev;
      return [...prev, project];
    });
    setActiveDocId(project.id);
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

  const saveCurrentProject = useCallback(async () => {
    if (!activeDoc) return;
    await saveProjectToDb(activeDoc);
    setSavedProjects((prev) => {
      const exists = prev.some((p) => p.id === activeDoc.id);
      return exists ? prev.map((p) => (p.id === activeDoc.id ? activeDoc : p)) : [activeDoc, ...prev];
    });
    showToast('Project saved locally');
  }, [activeDoc, showToast]);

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
    setDocuments((prev) =>
      prev.map((doc) => {
        if (doc.id !== (activeDocId ?? prev[0]?.id)) return doc;
        return buildResetAllDocument(doc);
      })
    );
    showToast('Reset all adjustments to original (history preserved)');
  }, [activeDocId, showToast]);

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
      mutateActiveDoc((doc) => ({ ...doc, selectedLayerId: layerId }));
    },
    [mutateActiveDoc]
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
        layers: doc.layers.map((l) => (l.id === layerId ? { ...l, locked: !l.locked } : l)),
      }));
    },
    [mutateActiveDoc]
  );

  const updateLayerProps = useCallback(
    (layerId: string, patch: Partial<LayerItem>, pushHist = false) => {
      mutateActiveDoc(
        (doc) => ({
          ...doc,
          layers: doc.layers.map((l) => (l.id === layerId ? { ...l, ...patch } : l)),
        }),
        pushHist ? 'Update Layer' : undefined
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
      mutateActiveDoc((doc) => ({
        ...doc,
        layers: doc.layers.map((l) => {
          if (l.id !== layerId) return l;
          if (!l.hasMask) {
            // Create soft radial spotlight mask dataUrl
            const c = document.createElement('canvas');
            c.width = 256;
            c.height = 256;
            const ctx = c.getContext('2d');
            if (ctx) {
              const g = ctx.createRadialGradient(128, 128, 30, 128, 128, 128);
              g.addColorStop(0, 'rgba(255,255,255,1)');
              g.addColorStop(1, 'rgba(255,255,255,0.15)');
              ctx.fillStyle = g;
              ctx.fillRect(0, 0, 256, 256);
            }
            return { ...l, hasMask: true, maskEnabled: true, maskDataUrl: c.toDataURL('image/png') };
          }
          return { ...l, maskEnabled: !l.maskEnabled };
        }),
      }), 'Toggle Layer Mask');
    },
    [mutateActiveDoc]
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

  const importImageAsLayer = useCallback(
    async (file: File) => {
      if (!activeDoc) return;
      try {
        const loaded = await fileToDataUrl(file, 2400);
        const layerId = makeId('layer');
        const cleanName = loaded.name.replace(/\.[^.]+$/, '') || 'Stacked Image';
        mutateActiveDoc(
          (doc) => ({
            ...doc,
            layers: [
              {
                id: layerId,
                name: cleanName,
                type: 'image',
                visible: true,
                locked: false,
                opacity: 100,
                blendMode: 'source-over',
                rasterDataUrl: loaded.dataUrl,
                x: 0.1,
                y: 0.1,
                width: 0.8,
                height: 0.8,
              },
              ...doc.layers,
            ],
            selectedLayerId: layerId,
          }),
          `Add Layer: ${cleanName}`
        );
        showToast(`Added "${cleanName}" as stacked layer`);
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Could not import image layer');
      }
    },
    [activeDoc, mutateActiveDoc, showToast]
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
    },
    [mutateActiveDoc]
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

  // Undo / Redo
  const canUndo = (activeDoc?.historyIndex ?? 0) > 0;
  const canRedo = Boolean(activeDoc && activeDoc.historyIndex < activeDoc.history.length - 1);

  const undo = useCallback(() => {
    setDocuments((prev) =>
      prev.map((doc) => {
        if (doc.id !== activeDocId || doc.historyIndex <= 0) return doc;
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
      })
    );
  }, [activeDocId]);

  const redo = useCallback(() => {
    setDocuments((prev) =>
      prev.map((doc) => {
        if (doc.id !== activeDocId || doc.historyIndex >= doc.history.length - 1) return doc;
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
      })
    );
  }, [activeDocId]);

  const jumpToHistory = useCallback(
    (index: number) => {
      setDocuments((prev) =>
        prev.map((doc) => {
          if (doc.id !== activeDocId || index < 0 || index >= doc.history.length) return doc;
          const snap = doc.history[index];
          return {
            ...doc,
            activePresetId: snap.presetId,
            presetIntensity: snap.presetIntensity,
            manualAdjustments: structuredClone(snap.manualAdjustments),
            layers: structuredClone(snap.layers),
            crop: snap.crop ? { ...snap.crop } : null,
            transform: snap.transform ? { ...snap.transform } : { ...DEFAULT_TRANSFORM },
            historyIndex: index,
          };
        })
      );
    },
    [activeDocId]
  );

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

  const performUpscale2x = useCallback(async () => {
    if (!activeDoc) return;
    setIsProcessingAi(true);
    setAiStatusMessage('Upscaling resolution 2× with detail synthesis...');
    setAiError(null);
    try {
      const baseLayer = activeDoc.layers.find((l) => l.type === 'image' && l.visible);
      const srcUrl = baseLayer?.rasterDataUrl ?? activeDoc.originalDataUrl;
      const up = await upscaleImageOffline(srcUrl);
      mutateActiveDoc(
        (doc) => ({
          ...doc,
          originalDataUrl: up.dataUrl,
          width: up.width,
          height: up.height,
        }),
        `Upscale 2× (${up.width}×${up.height})`
      );
      showToast(`Upscaled to ${up.width} × ${up.height}`);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Upscaling failed');
    } finally {
      setIsProcessingAi(false);
      setAiStatusMessage(null);
    }
  }, [activeDoc, mutateActiveDoc, showToast]);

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
        name: `${tpl.name}.pmaster`,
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
      showToast(`Created design from "${tpl.name}"`);
    },
    [activeDoc?.originalDataUrl, showToast]
  );

  const saveWorkspaceLayout = useCallback(
    (name: string) => {
      const clean = name.trim() || 'Custom Workspace';
      setSavedLayouts((prev) => {
        const next = [
          ...prev.filter((l) => l.name !== clean),
          { name: clean, rightPanelTab, showBottomFilmstrip, showLeftToolbar },
        ];
        saveMetaValue('workspace_layouts', next);
        return next;
      });
      setSavedWorkspacePreset(clean);
      showToast(`Saved workspace "${clean}"`);
    },
    [rightPanelTab, showBottomFilmstrip, showLeftToolbar, showToast]
  );

  const loadWorkspaceLayout = useCallback(
    (name: string) => {
      const found = savedLayouts.find((l) => l.name === name);
      if (!found) return;
      setRightPanelTab(found.rightPanelTab);
      setShowBottomFilmstrip(found.showBottomFilmstrip);
      setShowLeftToolbar(found.showLeftToolbar);
      setSavedWorkspacePreset(found.name);
    },
    [savedLayouts]
  );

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

  const value: EditorContextValue = {
    theme,
    resolvedTheme,
    systemPrefersDark,
    setThemeMode,
    toggleTheme,
    platformMode,
    setPlatformMode,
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
    addLayer,
    duplicateLayer,
    deleteLayer,
    renameLayer,
    moveLayerOrder,
    toggleLayerVisibility,
    toggleLayerLock,
    updateLayerProps,
    groupSelectedLayer,
    toggleLayerMask,
    isPaintingMask,
    setIsPaintingMask,
    maskPaintMode,
    setMaskPaintMode,
    autoBlendLayers,
    flattenAndExportLayer,
    importImageAsLayer,
    activeTool,
    setActiveTool,
    brushSize,
    setBrushSize,
    brushColor,
    setBrushColor,
    brushOpacity,
    setBrushOpacity,
    shapeKindChoice,
    setShapeKindChoice,
    toolTolerance,
    setToolTolerance,
    cropAspectRatio,
    setCropAspectRatio,
    zoom,
    setZoom,
    pan,
    setPan,
    comparisonMode,
    setComparisonMode,
    splitPosition,
    setSplitPosition,
    selection,
    setSelection,
    applyCropRect,
    updateTransform,
    undo,
    redo,
    canUndo,
    canRedo,
    jumpToHistory,
    createHistorySnapshot,
    truncateFutureHistory,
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
    performAiInstruction,
    performAiDescribe,
    askAiAssistant,
    analyzeAiDenoise,
    applyAutoLensCorrection,
    applyTemplateToDocument,
    rightPanelTab,
    setRightPanelTab,
    savedWorkspacePreset,
    saveWorkspaceLayout,
    savedLayouts,
    loadWorkspaceLayout,
    showBottomFilmstrip,
    setShowBottomFilmstrip,
    showLeftToolbar,
    setShowLeftToolbar,
    exportModalOpen,
    setExportModalOpen,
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
    toastMessage,
    showToast,
  };

  return <EditorContext.Provider value={value}>{children}</EditorContext.Provider>;
};

export function useEditor() {
  const ctx = useContext(EditorContext);
  if (!ctx) throw new Error('useEditor must be used inside EditorProvider');
  return ctx;
}
