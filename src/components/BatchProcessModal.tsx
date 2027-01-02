import { useModalEscape } from '../hooks/useModalEscape';
import { useAccessibleDialog } from '../hooks/useAccessibleDialog';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookmarkPlus,
  Camera,
  Check,
  CheckSquare,
  Crop,
  Download,
  Eye,
  FileText,
  FlipHorizontal,
  FlipVertical,
  FolderOpen,
  Images,
  Layers,
  Loader2,
  Maximize2,
  Play,
  RotateCw,
  Search,
  Sliders,
  Sparkles,
  SquareSlash,
  Stamp,
  Star,
  Trash2,
  Upload,
  Wand2,
  X,
} from 'lucide-react';
import { useEditor } from '../state/EditorContext';
import { translate } from '../i18n/translations';
import { PRESET_CATEGORIES } from '../presets/library';
import { SAMPLE_PHOTOS } from '../services/samplePhotos';
import {
  BUILTIN_BATCH_RECIPES,
  BatchAspectCrop,
  BatchOperationMode,
  BatchProcessConfig,
  BatchProcessedResult,
  BatchRecipe,
  BatchRenameConfig,
  BatchResizeMode,
  BatchSourceItem,
  computeBatchCropRect,
  deleteCustomBatchRecipe,
  formatBatchFilename,
  ingestBatchFiles,
  loadSavedBatchRecipes,
  runBatchQueue,
  saveCustomBatchRecipe,
} from '../services/batchProcessor';
import {
  ExportFormat,
  SOCIAL_EXPORT_PRESETS,
  triggerBlobDownload,
} from '../export/exporter';
import { renderDocumentToCanvas } from '../layers/compositor';
import { RESOLUTION_ENHANCE_PRESETS } from '../services/pixelTools';
import { PrintIccProfile } from '../services/proFormats';
import { parseBatchDroplet, serializeBatchDroplet } from '../services/filterScriptSandbox';
import { downloadBatchReportHtml } from '../services/batchReport';
import {
  AutoEnhanceMode,
  ExifMetadata,
  PresetCategory,
  PresetParameters,
  ResolutionEnhancePresetId,
  ResolutionScaleMode,
} from '../types/editor';

type BatchControlTab = 'preset' | 'framing' | 'export';
type SourceFilter = 'all' | 'gallery' | 'project' | 'upload';

const FORMAT_OPTIONS: Array<{ id: ExportFormat; label: string }> = [
  { id: 'jpeg', label: 'JPG' },
  { id: 'png', label: 'PNG' },
  { id: 'webp', label: 'WEBP' },
  { id: 'tiff', label: 'TIFF' },
  { id: 'bmp', label: 'BMP' },
  { id: 'pdf', label: 'PDF' },
  { id: 'psd', label: 'PSD' },
  { id: 'svg', label: 'SVG' },
];

const ASPECT_OPTIONS: Array<{ id: BatchAspectCrop; label: string }> = [
  { id: 'original', label: 'Original' },
  { id: '1:1', label: '1:1' },
  { id: '4:5', label: '4:5' },
  { id: '16:9', label: '16:9' },
  { id: '3:2', label: '3:2' },
  { id: '2:3', label: '2:3' },
];

const MANUAL_SLIDERS: Array<{
  key: keyof Pick<
    PresetParameters,
    'exposure' | 'contrast' | 'highlights' | 'shadows' | 'temperature' | 'saturation' | 'clarity' | 'sharpen'
  >;
  label: string;
  min: number;
  max: number;
}> = [
  { key: 'exposure', label: 'Exposure', min: -100, max: 100 },
  { key: 'contrast', label: 'Contrast', min: -100, max: 100 },
  { key: 'highlights', label: 'Highlights', min: -100, max: 100 },
  { key: 'shadows', label: 'Shadows', min: -100, max: 100 },
  { key: 'temperature', label: 'Warmth', min: -100, max: 100 },
  { key: 'saturation', label: 'Saturation', min: -100, max: 100 },
  { key: 'clarity', label: 'Clarity', min: -100, max: 100 },
  { key: 'sharpen', label: 'Sharpen', min: 0, max: 100 },
];

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const BatchProcessModal: React.FC = () => {
  const {
    batchModalOpen,
    setBatchModalOpen,
    batchPreselectedIds,
    batchExtraItems,
    savedProjects,
    documents,
    activeDoc,
    allPresets,
    favoritePresetIds,
    presetThumbnails,
    actionMacros,
    saveCustomPreset,
    openBatchProcessedDocuments,
    showToast,
    language,
  } = useEditor();
  useModalEscape(batchModalOpen, () => setBatchModalOpen(false));
  const dialogRef = useAccessibleDialog<HTMLDivElement>(batchModalOpen);


  // Queue & filter state
  const [uploadedItems, setUploadedItems] = useState<BatchSourceItem[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [focusedItemId, setFocusedItemId] = useState<string | null>(null);
  const [isQueueDragOver, setIsQueueDragOver] = useState(false);
  const [sourceFilter, setSourceFilter] = useState<SourceFilter>('all');
  const [queueSearch, setQueueSearch] = useState('');
  const [activeTab, setActiveTab] = useState<BatchControlTab>('preset');
  const [showBeforePreview, setShowBeforePreview] = useState(false);

  // Recipes
  const [customRecipes, setCustomRecipes] = useState<BatchRecipe[]>(() => loadSavedBatchRecipes());
  const [selectedRecipeId, setSelectedRecipeId] = useState<string>('');
  const [showSaveRecipeBox, setShowSaveRecipeBox] = useState(false);
  const [newRecipeName, setNewRecipeName] = useState('');

  // Tab 1: Preset, AI Enhance, Manual Tone, Action Macro
  const [mode, setMode] = useState<BatchOperationMode>('preset');
  const [presetScope, setPresetScope] = useState<'favorites' | PresetCategory>('favorites');
  const [presetSearch, setPresetSearch] = useState('');
  const [selectedPresetId, setSelectedPresetId] = useState<string>(
    () => favoritePresetIds[0] || 'cinema-teal-orange'
  );
  const [presetIntensity, setPresetIntensity] = useState<number>(85);
  const [autoEnhanceMode, setAutoEnhanceMode] = useState<AutoEnhanceMode>('balanced');
  const [selectedMacroId, setSelectedMacroId] = useState<string>(
    () => actionMacros[0]?.id || ''
  );
  const [manualAdjustments, setManualAdjustments] = useState<Partial<PresetParameters>>({});
  const [showSavePresetBox, setShowSavePresetBox] = useState(false);
  const [newPresetName, setNewPresetName] = useState('');

  // Tab 2: Size, Crop, Transform & Watermark
  const [aspectCrop, setAspectCrop] = useState<BatchAspectCrop>('original');
  const [resizeMode, setResizeMode] = useState<BatchResizeMode>('original');
  const [resizePresetId, setResizePresetId] = useState<string>('ig-portrait');
  const [maxLongEdge, setMaxLongEdge] = useState<number>(1920);
  const [targetWidth, setTargetWidth] = useState<number>(1920);
  const [targetHeight, setTargetHeight] = useState<number>(1080);
  const [resolutionScale, setResolutionScale] = useState<'none' | ResolutionScaleMode>('none');
  const [resolutionPresetId, setResolutionPresetId] = useState<ResolutionEnhancePresetId>('hd-clarity');
  const [rotation90, setRotation90] = useState<0 | 90 | 180 | 270>(0);
  const [flipH, setFlipH] = useState(false);
  const [flipV, setFlipV] = useState(false);
  const [watermarkEnabled, setWatermarkEnabled] = useState(false);
  const [watermarkText, setWatermarkText] = useState('© PHOTO MASTER');
  const [watermarkPosition, setWatermarkPosition] = useState<'bottom-right' | 'bottom-left' | 'center'>('bottom-right');
  const [watermarkOpacity, setWatermarkOpacity] = useState<number>(55);

  // Tab 3: Export, Print ICC, Renaming & EXIF
  const [exportFormat, setExportFormat] = useState<ExportFormat>('jpeg');
  const [exportQuality, setExportQuality] = useState<number>(92);
  const [outputSharpen, setOutputSharpen] = useState<boolean>(false);
  const [transparentBackground, setTransparentBackground] = useState<boolean>(false);
  const [iccProfile, setIccProfile] = useState<PrintIccProfile>('srgb');
  const [dpi, setDpi] = useState<number>(300);
  const [bleedMm, setBleedMm] = useState<number>(0);
  const [cropMarks, setCropMarks] = useState<boolean>(false);
  const [syncExif, setSyncExif] = useState<boolean>(false);
  const [stripMetadata, setStripMetadata] = useState<boolean>(true);
  const [exifDraft, setExifDraft] = useState<ExifMetadata>(() => ({
    captureDate: SAMPLE_PHOTOS[0].exif?.captureDate || '2026-12-07 10:30',
    location: SAMPLE_PHOTOS[0].exif?.location || '',
    cameraMakeModel: SAMPLE_PHOTOS[0].exif?.cameraMakeModel || '',
    lens: SAMPLE_PHOTOS[0].exif?.lens || '',
    focalLength: SAMPLE_PHOTOS[0].exif?.focalLength || '',
    aperture: SAMPLE_PHOTOS[0].exif?.aperture || '',
    shutterSpeed: SAMPLE_PHOTOS[0].exif?.shutterSpeed || '',
    iso: SAMPLE_PHOTOS[0].exif?.iso || '',
  }));
  const [renameConfig, setRenameConfig] = useState<BatchRenameConfig>({
    enabled: false,
    pattern: 'IMG_DATE_INDEX',
    customPrefix: '',
    startIndex: 1,
    zeroPad: 3,
  });

  // Execution state
  const [isRunning, setIsRunning] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number; current: string }>({
    done: 0,
    total: 0,
    current: '',
  });
  const [results, setResults] = useState<BatchProcessedResult[]>([]);
  const cancelRef = useRef(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);

  // Merge Gallery sources: Uploaded batch files, Extra passed items, Open docs, Saved Projects, and Sample Gallery
  const galleryPool = useMemo<BatchSourceItem[]>(() => {
    const map = new Map<string, BatchSourceItem>();

    for (const item of [...uploadedItems, ...batchExtraItems]) {
      map.set(item.id, item);
    }
    for (const doc of documents) {
      map.set(`doc-${doc.id}`, {
        id: `doc-${doc.id}`,
        name: doc.name,
        thumbnailUrl: doc.originalDataUrl,
        originalUrl: doc.originalDataUrl,
        width: doc.width,
        height: doc.height,
        sourceType: 'project',
        existingDoc: doc,
        exif: doc.exif,
      });
    }
    for (const proj of savedProjects) {
      const key = `proj-${proj.id}`;
      if (!map.has(`doc-${proj.id}`)) {
        map.set(key, {
          id: key,
          name: proj.name,
          thumbnailUrl: proj.originalDataUrl,
          originalUrl: proj.originalDataUrl,
          width: proj.width,
          height: proj.height,
          sourceType: 'project',
          existingDoc: proj,
          exif: proj.exif,
        });
      }
    }
    for (const sample of SAMPLE_PHOTOS) {
      map.set(sample.id, {
        id: sample.id,
        name: sample.name,
        thumbnailUrl: sample.url,
        originalUrl: sample.url,
        width: sample.width,
        height: sample.height,
        sourceType: 'gallery',
        exif: sample.exif,
      });
    }
    return Array.from(map.values());
  }, [batchExtraItems, documents, savedProjects, uploadedItems]);

  const filteredPool = useMemo(() => {
    const q = queueSearch.trim().toLowerCase();
    return galleryPool.filter((item) => {
      if (sourceFilter !== 'all' && item.sourceType !== sourceFilter) return false;
      if (q && !item.name.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [galleryPool, queueSearch, sourceFilter]);

  const allRecipes = useMemo(
    () => [...customRecipes, ...BUILTIN_BATCH_RECIPES],
    [customRecipes]
  );

  // Sync preselected IDs when modal opens
  useEffect(() => {
    if (!batchModalOpen) return;
    setResults([]);
    setProgress({ done: 0, total: 0, current: '' });
    cancelRef.current = false;
    setCustomRecipes(loadSavedBatchRecipes());
    if (batchPreselectedIds.length > 0) {
      setSelectedIds(batchPreselectedIds);
      setFocusedItemId(batchPreselectedIds[0]);
    } else if (selectedIds.length === 0) {
      const defaults = SAMPLE_PHOTOS.slice(0, 3).map((s) => s.id);
      setSelectedIds(defaults);
      setFocusedItemId(defaults[0] || null);
    }
    if (favoritePresetIds.length > 0 && !favoritePresetIds.includes(selectedPresetId)) {
      setSelectedPresetId(favoritePresetIds[0]);
    }
    if (!selectedMacroId && actionMacros.length > 0) {
      setSelectedMacroId(actionMacros[0].id);
    }
  }, [batchModalOpen, batchPreselectedIds]);

  const visiblePresets = useMemo(() => {
    const q = presetSearch.trim().toLowerCase();
    let list = allPresets;
    if (q) {
      return allPresets.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.category.toLowerCase().includes(q)
      ).slice(0, 48);
    }
    if (presetScope === 'favorites') {
      const favs = favoritePresetIds
        .map((id) => allPresets.find((p) => p.id === id))
        .filter((p): p is (typeof allPresets)[number] => Boolean(p));
      list = favs.length > 0 ? favs : allPresets.slice(0, 12);
    } else if (presetScope === 'All') {
      list = allPresets.slice(0, 48);
    } else {
      list = allPresets.filter((p) => p.category === presetScope);
    }
    return list;
  }, [allPresets, favoritePresetIds, presetScope, presetSearch]);

  const chosenPreset = useMemo(
    () => allPresets.find((p) => p.id === selectedPresetId) ?? null,
    [allPresets, selectedPresetId]
  );

  const selectedMacro = useMemo(
    () => actionMacros.find((m) => m.id === selectedMacroId) ?? null,
    [actionMacros, selectedMacroId]
  );

  const focusedItem = useMemo(() => {
    if (focusedItemId) {
      const found = galleryPool.find((g) => g.id === focusedItemId);
      if (found) return found;
    }
    if (selectedIds.length > 0) {
      const firstSel = galleryPool.find((g) => g.id === selectedIds[0]);
      if (firstSel) return firstSel;
    }
    return galleryPool[0] ?? null;
  }, [focusedItemId, galleryPool, selectedIds]);

  // Live Batch Grade Canvas Preview
  useEffect(() => {
    if (!batchModalOpen || results.length > 0 || !focusedItem || !previewCanvasRef.current) {
      return;
    }
    let cancelled = false;
    const canvas = previewCanvasRef.current;

    const previewPreset =
      mode === 'preset' || mode === 'both'
        ? chosenPreset
        : null;

    const effW = rotation90 === 90 || rotation90 === 270 ? focusedItem.height : focusedItem.width;
    const effH = rotation90 === 90 || rotation90 === 270 ? focusedItem.width : focusedItem.height;
    const crop = computeBatchCropRect(effW, effH, aspectCrop);

    renderDocumentToCanvas(canvas, {
      originalDataUrl: focusedItem.originalUrl,
      width: focusedItem.width,
      height: focusedItem.height,
      activePreset: showBeforePreview ? null : previewPreset,
      presetIntensity,
      manualAdjustments: showBeforePreview ? {} : manualAdjustments,
      layers: focusedItem.existingDoc?.layers ?? [],
      crop: showBeforePreview ? null : crop,
      transform: showBeforePreview
        ? undefined
        : { rotation90, straighten: 0, flipH, flipV, perspectiveV: 0, perspectiveH: 0 },
      maxPreviewDim: 360,
      applyEdits: !showBeforePreview,
    }).catch(() => {
      if (cancelled) return;
    });

    return () => {
      cancelled = true;
    };
  }, [
    aspectCrop,
    batchModalOpen,
    chosenPreset,
    flipH,
    flipV,
    focusedItem,
    manualAdjustments,
    mode,
    presetIntensity,
    results.length,
    rotation90,
    showBeforePreview,
  ]);

  if (!batchModalOpen) return null;

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const applyRecipe = (recipe: BatchRecipe) => {
    const c = recipe.config;
    setSelectedRecipeId(recipe.id);
    if (c.mode) setMode(c.mode);
    if (c.presetId !== undefined && c.presetId) setSelectedPresetId(c.presetId);
    if (typeof c.presetIntensity === 'number') setPresetIntensity(c.presetIntensity);
    if (c.autoEnhanceMode) setAutoEnhanceMode(c.autoEnhanceMode);
    if (c.manualAdjustments) setManualAdjustments({ ...c.manualAdjustments });
    else setManualAdjustments({});
    if (c.aspectCrop) setAspectCrop(c.aspectCrop);
    if (c.resizeMode) setResizeMode(c.resizeMode);
    if (c.resizePresetId) setResizePresetId(c.resizePresetId);
    if (typeof c.maxLongEdge === 'number') setMaxLongEdge(c.maxLongEdge);
    if (typeof c.targetWidth === 'number') setTargetWidth(c.targetWidth);
    if (typeof c.targetHeight === 'number') setTargetHeight(c.targetHeight);
    setResolutionScale(c.resolutionScale ?? 'none');
    if (c.resolutionPresetId) setResolutionPresetId(c.resolutionPresetId);
    if (c.rotation90 !== undefined) setRotation90(c.rotation90);
    setFlipH(Boolean(c.flipH));
    setFlipV(Boolean(c.flipV));
    if (c.exportFormat) setExportFormat(c.exportFormat);
    if (typeof c.exportQuality === 'number') setExportQuality(c.exportQuality);
    setOutputSharpen(Boolean(c.outputSharpen));
    setTransparentBackground(Boolean(c.transparentBackground));
    if (c.iccProfile) setIccProfile(c.iccProfile);
    if (typeof c.dpi === 'number') setDpi(c.dpi);
    if (typeof c.bleedMm === 'number') setBleedMm(c.bleedMm);
    setCropMarks(Boolean(c.cropMarks));
    if (c.watermark) {
      setWatermarkEnabled(Boolean(c.watermark.enabled));
      if (c.watermark.text) setWatermarkText(c.watermark.text);
      if (c.watermark.position) setWatermarkPosition(c.watermark.position);
      if (typeof c.watermark.opacity === 'number') {
        setWatermarkOpacity(Math.round(c.watermark.opacity * 100));
      }
    } else {
      setWatermarkEnabled(false);
    }
    if (c.renameConfig) {
      setRenameConfig({ ...c.renameConfig });
    }
    showToast(`Applied batch recipe "${recipe.name}"`);
  };

  const buildCurrentConfig = (): BatchProcessConfig => ({
    mode,
    presetId: mode === 'preset' || mode === 'both' ? selectedPresetId : null,
    presetIntensity,
    autoEnhanceMode,
    manualAdjustments,
    macroId: mode === 'macro' ? selectedMacroId : null,
    actionMacros,
    aspectCrop,
    resizeMode,
    resizePresetId,
    maxLongEdge,
    targetWidth,
    targetHeight,
    resolutionScale,
    resolutionPresetId,
    rotation90,
    flipH,
    flipV,
    exportFormat,
    exportQuality,
    outputSharpen,
    transparentBackground,
    iccProfile,
    dpi,
    bleedMm,
    cropMarks,
    watermark: watermarkEnabled
      ? {
          enabled: true,
          text: watermarkText.trim() || '© PHOTO MASTER',
          opacity: watermarkOpacity / 100,
          position: watermarkPosition,
        }
      : undefined,
    syncExif: stripMetadata ? false : syncExif,
    stripMetadata,
    exifMetadata: !stripMetadata && syncExif ? exifDraft : undefined,
    renameConfig,
  });

  const handleSyncFromActiveDoc = () => {
    if (!activeDoc) return;
    if (activeDoc.activePresetId) {
      setSelectedPresetId(activeDoc.activePresetId);
      setPresetIntensity(activeDoc.presetIntensity);
      setMode('preset');
    } else {
      setMode('manual');
    }
    setManualAdjustments(activeDoc.manualAdjustments ? { ...activeDoc.manualAdjustments } : {});
    if (activeDoc.transform) {
      setRotation90(activeDoc.transform.rotation90 || 0);
      setFlipH(Boolean(activeDoc.transform.flipH));
      setFlipV(Boolean(activeDoc.transform.flipV));
    }
    showToast(`Synced look & tone from "${activeDoc.name}"`);
  };

  const handleSaveRecipe = () => {
    const clean = newRecipeName.trim();
    if (!clean) return;
    const saved = saveCustomBatchRecipe({
      name: clean,
      description: `${mode} · ${exportFormat.toUpperCase()} · ${aspectCrop}`,
      config: buildCurrentConfig(),
    });
    setCustomRecipes(loadSavedBatchRecipes());
    setSelectedRecipeId(saved.id);
    setNewRecipeName('');
    setShowSaveRecipeBox(false);
    showToast(`Saved batch recipe "${saved.name}"`);
  };

  const handleDeleteCustomRecipe = (id: string) => {
    const next = deleteCustomBatchRecipe(id);
    setCustomRecipes(next);
    if (selectedRecipeId === id) setSelectedRecipeId('');
    showToast('Deleted custom recipe');
  };

  const handleExportDroplet = () => {
    const activeRecipe = allRecipes.find((r) => r.id === selectedRecipeId);
    const dropletName = activeRecipe?.name || `${mode}-${exportFormat.toUpperCase()}-droplet`;
    const json = serializeBatchDroplet(dropletName, buildCurrentConfig());
    const blob = new Blob([json], { type: 'application/json' });
    const stem = dropletName.toLowerCase().replace(/[^a-z0-9-_]+/g, '-');
    triggerBlobDownload(blob, `${stem || 'studio'}.pmdroplet`);
    showToast(`Exported ${stem || 'studio'}.pmdroplet`);
  };

  const handleImportDropletFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const imported = parseBatchDroplet(text);
      const saved = saveCustomBatchRecipe({
        name: imported.name,
        description: imported.description,
        config: imported.config,
      });
      setCustomRecipes(loadSavedBatchRecipes());
      applyRecipe(saved);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Invalid .pmdroplet file');
    } finally {
      e.target.value = '';
    }
  };

  const handleSaveLookAsPreset = () => {
    const clean = newPresetName.trim();
    if (!clean) return;
    const created = saveCustomPreset(
      clean,
      'My Presets',
      `Saved from Batch Studio (${mode})`
    );
    setSelectedPresetId(created.id);
    setNewPresetName('');
    setShowSavePresetBox(false);
    showToast(`Saved preset "${created.name}" to library`);
  };

  const handleAddFiles = async (files: FileList | null) => {
    if (!files?.length) return;
    const added = await ingestBatchFiles(Array.from(files));
    if (added.length > 0) {
      setUploadedItems((prev) => [...added, ...prev]);
      setSelectedIds((prev) => [...added.map((a) => a.id), ...prev]);
      setFocusedItemId(added[0].id);
      showToast(`Added ${added.length} file${added.length > 1 ? 's' : ''} to batch queue`);
    } else {
      showToast('No supported image, RAW, PSD, SVG, or .pmd files found');
    }
  };

  const handleRunBatch = async () => {
    const items = galleryPool.filter((item) => selectedIds.includes(item.id));
    if (items.length === 0) {
      showToast('Select at least one photo for batch processing');
      return;
    }

    setIsRunning(true);
    setResults([]);
    cancelRef.current = false;
    setProgress({ done: 0, total: items.length, current: items[0].name });

    try {
      const out = await runBatchQueue({
        items,
        config: buildCurrentConfig(),
        allPresets,
        onProgress: (done, total, current) => {
          setProgress({ done, total, current });
        },
        shouldCancel: () => cancelRef.current,
      });
      setResults(out);
      showToast(
        cancelRef.current
          ? `Batch cancelled after ${out.length} photo${out.length === 1 ? '' : 's'}`
          : `Batch processed ${out.length} photo${out.length > 1 ? 's' : ''}`
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Batch processing failed');
    } finally {
      setIsRunning(false);
    }
  };

  const handleDownloadAll = async () => {
    for (let i = 0; i < results.length; i++) {
      triggerBlobDownload(results[i].blob, results[i].filename);
      await new Promise((r) => setTimeout(r, 180));
    }
    showToast(`Downloaded ${results.length} processed files`);
  };

  const hasManualOverrides = Object.values(manualAdjustments).some(
    (v) => typeof v === 'number' && v !== 0
  );

  return (
    <div ref={dialogRef} role="dialog"
      aria-modal="true"
      aria-label={translate(language, 'modal.batch')}
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4">
      <div className="w-full max-w-6xl max-h-[94vh] rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 shadow-2xl flex flex-col overflow-hidden text-zinc-900 dark:text-zinc-100 studio-modal-enter">
        {/* Universal Studio Header */}
        <div className="px-4 sm:px-5 py-3 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-3 shrink-0 flex-wrap">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-sky-500/15 text-sky-500 flex items-center justify-center shrink-0">
              <Images className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-display font-semibold leading-tight truncate">
                {translate(language, 'modal.batch')}
              </h2>
              <p className="text-[11px] text-zinc-500 font-mono-nums truncate">
                {selectedIds.length} queued · {exportFormat.toUpperCase()} · {aspectCrop === 'original' ? 'Original aspect' : `${aspectCrop} crop`}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {/* Recipe Selector */}
            <div className="flex items-center gap-1">
              <select
                aria-label="Batch Recipe"
                value={selectedRecipeId}
                onChange={(e) => {
                  const found = allRecipes.find((r) => r.id === e.target.value);
                  if (found) applyRecipe(found);
                  else setSelectedRecipeId('');
                }}
                className="h-8 px-2.5 rounded-lg bg-zinc-100 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-xs font-medium"
              >
                <option value="">Quick Recipes…</option>
                {customRecipes.length > 0 && (
                  <optgroup label="Saved Recipes">
                    {customRecipes.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name}
                      </option>
                    ))}
                  </optgroup>
                )}
                <optgroup label="Studio Presets">
                  {BUILTIN_BATCH_RECIPES.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name}
                    </option>
                  ))}
                </optgroup>
              </select>
              {selectedRecipeId && customRecipes.some((r) => r.id === selectedRecipeId) && (
                <button
                  type="button"
                  onClick={() => handleDeleteCustomRecipe(selectedRecipeId)}
                  aria-label="Delete selected recipe"
                  title="Delete custom recipe"
                  className="h-8 w-8 rounded-lg border border-zinc-200 dark:border-zinc-700 flex items-center justify-center text-zinc-500 hover:text-rose-500"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {activeDoc && (
              <button
                type="button"
                onClick={handleSyncFromActiveDoc}
                className="h-8 px-2.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800/70 hover:border-sky-500 text-xs font-medium whitespace-nowrap flex items-center gap-1.5"
              >
                <Sparkles className="w-3.5 h-3.5 text-sky-500" />
                Sync Active Photo
              </button>
            )}

            <button
              type="button"
              onClick={() => setShowSaveRecipeBox((v) => !v)}
              className="h-8 px-2.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800/70 hover:border-sky-500 text-xs font-medium whitespace-nowrap flex items-center gap-1.5"
            >
              <BookmarkPlus className="w-3.5 h-3.5 text-sky-500" />
              Save Recipe
            </button>

            <button
              type="button"
              onClick={handleExportDroplet}
              title="Export reusable .pmdroplet workflow"
              className="h-8 px-2.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800/70 hover:border-sky-500 text-xs font-medium whitespace-nowrap flex items-center gap-1"
            >
              <Download className="w-3.5 h-3.5 text-sky-500" />
              .pmdroplet
            </button>

            <label
              title="Import .pmdroplet workflow"
              className="h-8 px-2.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800/70 hover:border-sky-500 text-xs font-medium whitespace-nowrap flex items-center gap-1 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5 text-sky-500" />
              Load Droplet
              <input
                type="file"
                accept=".pmdroplet,.json"
                onChange={handleImportDropletFile}
                className="hidden"
              />
            </label>

            <button
              type="button"
              aria-label={translate(language, 'modal.close')}
              onClick={() => {
                cancelRef.current = true;
                setBatchModalOpen(false);
              }}
              className="h-8 w-8 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-500 flex items-center justify-center"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Inline Save Recipe Bar */}
        {showSaveRecipeBox && (
          <div className="px-4 sm:px-5 py-2 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950/50 flex items-center gap-2">
            <input
              type="text"
              value={newRecipeName}
              onChange={(e) => setNewRecipeName(e.target.value)}
              placeholder="Recipe name (e.g. Wedding Warm JPG)"
              className="flex-1 max-w-xs h-8 px-2.5 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-xs"
            />
            <button
              type="button"
              onClick={handleSaveRecipe}
              disabled={!newRecipeName.trim()}
              className="h-8 px-3 rounded-lg bg-sky-600 text-white text-xs font-semibold disabled:opacity-40 whitespace-nowrap"
            >
              Save
            </button>
            <button
              type="button"
              onClick={() => setShowSaveRecipeBox(false)}
              className="h-8 px-2.5 rounded-lg text-xs text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200"
            >
              Cancel
            </button>
          </div>
        )}

        {/* Main Workspace Split */}
        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 overflow-hidden">
          {/* LEFT PANE: Queue / Live Preview / Processed Results (Drag & Drop Files or .pmdroplet) */}
          <div
            onDragOver={(e) => {
              if (e.dataTransfer.types.includes('Files')) {
                e.preventDefault();
                setIsQueueDragOver(true);
              }
            }}
            onDragLeave={() => setIsQueueDragOver(false)}
            onDrop={async (e) => {
              setIsQueueDragOver(false);
              const dropped = Array.from(e.dataTransfer.files ?? []);
              if (dropped.length === 0) return;
              e.preventDefault();
              const droplets = dropped.filter((f) => /\.pmdroplet$/i.test(f.name));
              const nonDroplets = dropped.filter((f) => !/\.pmdroplet$/i.test(f.name));
              for (const df of droplets) {
                try {
                  const text = await df.text();
                  const parsed = parseBatchDroplet(text);
                  const saved = saveCustomBatchRecipe({
                    name: parsed.name,
                    description: parsed.description,
                    config: parsed.config,
                  });
                  setCustomRecipes(loadSavedBatchRecipes());
                  applyRecipe(saved);
                } catch (err) {
                  showToast(err instanceof Error ? err.message : 'Invalid .pmdroplet file');
                }
              }
              if (nonDroplets.length > 0) {
                const dt = new DataTransfer();
                nonDroplets.forEach((f) => dt.items.add(f));
                await handleAddFiles(dt.files);
              }
            }}
            className={`lg:col-span-7 border-b lg:border-b-0 lg:border-r border-zinc-200 dark:border-zinc-800 flex flex-col min-h-0 overflow-hidden relative ${
              isQueueDragOver ? 'ring-2 ring-inset ring-sky-500 bg-sky-500/5' : ''
            }`}
          >
            {results.length > 0 ? (
              <>
                <div className="px-4 py-2.5 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between bg-zinc-50 dark:bg-zinc-900/60 shrink-0">
                  <div className="text-xs font-semibold font-mono-nums">
                    Processed Results ({results.length})
                  </div>
                  <button
                    type="button"
                    onClick={() => setResults([])}
                    className="text-xs text-sky-500 hover:underline font-medium whitespace-nowrap"
                  >
                    Back to Queue &amp; Controls
                  </button>
                </div>
                <div className="flex-1 overflow-y-auto p-3.5 grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {results.map((res) => (
                    <div
                      key={res.id}
                      className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950/60 overflow-hidden flex flex-col"
                    >
                      <div className="grid grid-cols-2 gap-0.5 bg-zinc-200 dark:bg-zinc-800 h-32">
                        <div className="relative overflow-hidden">
                          <img
                            src={res.originalDataUrl}
                            alt={`${res.name} before`}
                            className="w-full h-full object-cover"
                          />
                          <span className="absolute bottom-1 left-1 px-1.5 py-0.5 rounded bg-black/75 text-[10px] text-white">
                            Before
                          </span>
                        </div>
                        <div className="relative overflow-hidden">
                          <img
                            src={res.previewDataUrl}
                            alt={res.name}
                            className="w-full h-full object-cover"
                          />
                          <span className="absolute bottom-1 right-1 px-1.5 py-0.5 rounded bg-sky-500 text-[10px] font-semibold text-zinc-950">
                            After
                          </span>
                        </div>
                      </div>
                      <div className="p-2.5 flex items-center justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-semibold truncate">{res.filename}</div>
                          <div className="text-[11px] text-zinc-500 truncate font-mono-nums">
                            {res.width}×{res.height} · {formatBytes(res.byteSize)} · {res.appliedSummary}
                          </div>
                          {res.exifSummary && (
                            <div className="text-[10px] text-zinc-400 truncate mt-0.5">
                              {res.exifSummary}
                            </div>
                          )}
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => openBatchProcessedDocuments([res.document])}
                            title={`Open ${res.filename} in Studio`}
                            className="h-8 px-2 rounded-lg border border-zinc-200 dark:border-zinc-700 hover:border-sky-500 text-[11px] font-medium whitespace-nowrap"
                          >
                            Open
                          </button>
                          <button
                            type="button"
                            onClick={() => triggerBlobDownload(res.blob, res.filename)}
                            title={`Download ${res.filename}`}
                            aria-label={`Download ${res.filename}`}
                            className="h-8 w-8 rounded-lg bg-zinc-200 dark:bg-zinc-800 hover:bg-sky-500 hover:text-zinc-950 transition-colors flex items-center justify-center"
                          >
                            <Download className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <>
                {/* Queue Toolbar */}
                <div className="px-3.5 py-2 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-2 flex-wrap bg-zinc-50 dark:bg-zinc-900/60 shrink-0">
                  <div className="flex items-center gap-1">
                    {(['all', 'gallery', 'project', 'upload'] as SourceFilter[]).map((src) => (
                      <button
                        key={src}
                        type="button"
                        onClick={() => setSourceFilter(src)}
                        className={`px-2 py-1 rounded text-[11px] font-medium capitalize transition-colors ${
                          sourceFilter === src
                            ? 'bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-950'
                            : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200'
                        }`}
                      >
                        {src === 'upload' ? 'Added' : src}
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center gap-1.5 flex-wrap">
                    <div className="relative">
                      <Search className="w-3 h-3 text-zinc-400 absolute left-2 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        aria-label="Search queued photos"
                        value={queueSearch}
                        onChange={(e) => setQueueSearch(e.target.value)}
                        placeholder="Filter queue…"
                        className="h-7 w-28 sm:w-32 pl-6 pr-2 rounded bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-[11px]"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelectedIds(filteredPool.map((g) => g.id))}
                      className="text-[11px] text-zinc-500 hover:text-sky-500 font-medium whitespace-nowrap px-1"
                    >
                      Select All
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedIds([])}
                      className="text-[11px] text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200 whitespace-nowrap px-1"
                    >
                      Clear
                    </button>
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="h-7 px-2.5 rounded-lg bg-zinc-200 dark:bg-zinc-800 hover:bg-zinc-300 dark:hover:bg-zinc-700 text-[11px] font-medium flex items-center gap-1 whitespace-nowrap"
                    >
                      <FolderOpen className="w-3 h-3" /> Add Files
                    </button>
                  </div>
                </div>

                {/* Live Grade Preview Strip */}
                {focusedItem && (
                  <div className="px-3.5 py-2.5 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-100/70 dark:bg-zinc-950/50 flex items-center gap-3 shrink-0">
                    <div className="w-24 h-16 rounded-lg overflow-hidden border border-zinc-200 dark:border-zinc-800 bg-zinc-900 shrink-0 flex items-center justify-center">
                      <canvas
                        ref={previewCanvasRef}
                        aria-label="Batch live preview canvas"
                        className="max-w-full max-h-full object-contain"
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold truncate">
                          Live Preview · {focusedItem.name}
                        </span>
                        <button
                          type="button"
                          onMouseDown={() => setShowBeforePreview(true)}
                          onMouseUp={() => setShowBeforePreview(false)}
                          onMouseLeave={() => setShowBeforePreview(false)}
                          onClick={() => setShowBeforePreview((v) => !v)}
                          className={`px-2 py-0.5 rounded text-[10px] font-medium border whitespace-nowrap ${
                            showBeforePreview
                              ? 'border-sky-500 bg-sky-600 text-white'
                              : 'border-zinc-300 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300'
                          }`}
                        >
                          {showBeforePreview ? 'Showing Original' : 'Compare Original'}
                        </button>
                      </div>
                      <div className="text-[11px] text-zinc-500 font-mono-nums truncate mt-0.5">
                        {focusedItem.width}×{focusedItem.height}
                        {chosenPreset && (mode === 'preset' || mode === 'both')
                          ? ` · ${chosenPreset.name} (${presetIntensity}%)`
                          : ''}
                        {mode === 'macro' && selectedMacro ? ` · Macro: ${selectedMacro.name}` : ''}
                        {hasManualOverrides ? ' · Custom Tone' : ''}
                        {aspectCrop !== 'original' ? ` · ${aspectCrop}` : ''}
                      </div>
                    </div>
                  </div>
                )}

                {/* Queue Thumbnail Grid */}
                <div className="flex-1 overflow-y-auto p-3 grid grid-cols-2 sm:grid-cols-3 gap-2.5 content-start">
                  {filteredPool.map((item) => {
                    const checked = selectedIds.includes(item.id);
                    const isFocused = focusedItem?.id === item.id;
                    return (
                      <div
                        key={item.id}
                        className={`group rounded-lg overflow-hidden border transition-all relative flex flex-col ${
                          checked
                            ? 'border-sky-500 ring-1 ring-sky-500/40 bg-sky-500/5'
                            : 'border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950/40 hover:border-zinc-400'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            toggleSelect(item.id);
                            setFocusedItemId(item.id);
                          }}
                          className="text-left flex-1 flex flex-col"
                        >
                          <div className="relative h-24 w-full bg-zinc-200 dark:bg-zinc-800">
                            <img
                              src={item.thumbnailUrl}
                              alt={item.name}
                              className="w-full h-full object-cover"
                            />
                            <div
                              className={`absolute top-1.5 right-1.5 w-5 h-5 rounded flex items-center justify-center border transition-colors ${
                                checked
                                  ? 'bg-sky-500 border-sky-500 text-zinc-950'
                                  : 'bg-black/50 border-white/50 text-transparent'
                              }`}
                            >
                              <Check className="w-3 h-3 stroke-[3]" />
                            </div>
                          </div>
                          <div className="p-2 w-full">
                            <div className="text-[11px] font-semibold truncate">{item.name}</div>
                            <div className="text-[10px] text-zinc-500 font-mono-nums truncate">
                              {item.width}×{item.height} · {item.sourceType}
                            </div>
                          </div>
                        </button>

                        <div className="absolute top-1.5 left-1.5 flex items-center gap-1">
                          <button
                            type="button"
                            aria-label={`Preview ${item.name}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              setFocusedItemId(item.id);
                            }}
                            title="Preview in live stage"
                            className={`w-6 h-6 rounded flex items-center justify-center transition-colors ${
                              isFocused
                                ? 'bg-sky-600 text-white'
                                : 'bg-black/55 text-white opacity-0 group-hover:opacity-100'
                            }`}
                          >
                            <Eye className="w-3 h-3" />
                          </button>
                          {item.sourceType === 'upload' && (
                            <button
                              type="button"
                              aria-label={`Remove ${item.name}`}
                              onClick={(e) => {
                                e.stopPropagation();
                                setUploadedItems((prev) => prev.filter((u) => u.id !== item.id));
                                setSelectedIds((prev) => prev.filter((x) => x !== item.id));
                              }}
                              className="w-6 h-6 rounded bg-black/55 text-white hover:bg-rose-600 opacity-0 group-hover:opacity-100 flex items-center justify-center"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                  {filteredPool.length === 0 && (
                    <div className="col-span-full py-10 text-center text-xs text-zinc-500">
                      No queued photos match your current filter. Click &ldquo;Add Files&rdquo; to import JPG, PNG, RAW, PSD, SVG, or .pmd files.
                    </div>
                  )}
                </div>
              </>
            )}
          </div>

          {/* RIGHT PANE: 3 Universal Batch Control Tabs */}
          <div className="lg:col-span-5 flex flex-col min-h-0 overflow-hidden">
            {/* Control Tab Switcher */}
            <div className="px-3.5 py-2 border-b border-zinc-200 dark:border-zinc-800 grid grid-cols-3 gap-1.5 bg-zinc-50 dark:bg-zinc-900/60 shrink-0">
              {([
                ['preset', 'Preset & Color', <Sliders className="w-3.5 h-3.5" />],
                ['framing', 'Size & Framing', <Crop className="w-3.5 h-3.5" />],
                ['export', 'Export & Metadata', <Download className="w-3.5 h-3.5" />],
              ] as Array<[BatchControlTab, string, React.ReactNode]>).map(([tabId, label, icon]) => (
                <button
                  key={tabId}
                  type="button"
                  onClick={() => setActiveTab(tabId)}
                  className={`min-h-[36px] px-2 rounded-lg text-[11px] font-medium flex items-center justify-center gap-1.5 whitespace-nowrap border transition-colors ${
                    activeTab === tabId
                      ? 'bg-zinc-900 dark:bg-zinc-100 border-transparent text-white dark:text-zinc-950 font-semibold'
                      : 'bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300 hover:border-zinc-400'
                  }`}
                >
                  {icon}
                  <span>{label}</span>
                </button>
              ))}
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-4">
              {/* TAB 1: PRESET & COLOR */}
              {activeTab === 'preset' && (
                <>
                  {/* 5 Universal Operation Modes */}
                  <div>
                    <label className="block text-xs font-semibold mb-1.5">Batch Mode</label>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                      {([
                        ['preset', 'Apply Preset', <Sliders className="w-3.5 h-3.5" />],
                        ['auto-enhance', 'AI Enhance', <Wand2 className="w-3.5 h-3.5" />],
                        ['both', 'AI + Preset', <Sparkles className="w-3.5 h-3.5" />],
                        ['manual', 'Custom Grade', <CheckSquare className="w-3.5 h-3.5" />],
                        ['macro', 'Action Macro', <Play className="w-3.5 h-3.5" />],
                      ] as const).map(([val, label, icon]) => (
                        <button
                          key={val}
                          type="button"
                          onClick={() => setMode(val)}
                          className={`min-h-[36px] px-2 rounded-lg text-[11px] font-medium flex items-center justify-center gap-1 border whitespace-nowrap transition-colors ${
                            mode === val
                              ? 'bg-sky-500 border-sky-500 text-zinc-950 font-semibold'
                              : 'bg-zinc-50 dark:bg-zinc-800/70 border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300'
                          }`}
                        >
                          {icon}
                          <span>{label}</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* AI Auto-Enhance Profile */}
                  {(mode === 'auto-enhance' || mode === 'both') && (
                    <div className="p-3 rounded-lg bg-zinc-50 dark:bg-zinc-800/50 border border-zinc-200 dark:border-zinc-800 space-y-2">
                      <div className="text-xs font-medium flex items-center gap-1.5">
                        <Wand2 className="w-3.5 h-3.5 text-sky-500" /> Smart Auto-Enhance Profile
                      </div>
                      <div className="grid grid-cols-3 gap-1.5">
                        {(['natural', 'balanced', 'vibrant'] as AutoEnhanceMode[]).map((m) => (
                          <button
                            key={m}
                            type="button"
                            onClick={() => setAutoEnhanceMode(m)}
                            className={`py-1.5 rounded-lg text-[11px] capitalize font-medium ${
                              autoEnhanceMode === m
                                ? 'bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-950'
                                : 'bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300'
                            }`}
                          >
                            {m}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Preset Picker */}
                  {(mode === 'preset' || mode === 'both') && (
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <label className="text-xs font-semibold">Preset Look</label>
                        <div className="flex items-center gap-1.5">
                          <input
                            type="text"
                            aria-label="Search presets"
                            value={presetSearch}
                            onChange={(e) => setPresetSearch(e.target.value)}
                            placeholder="Search…"
                            className="h-7 w-24 px-2 rounded bg-zinc-100 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-[11px]"
                          />
                          <select
                            aria-label="Preset category"
                            value={presetScope}
                            onChange={(e) => setPresetScope(e.target.value as 'favorites' | PresetCategory)}
                            className="h-7 px-2 rounded bg-zinc-100 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-[11px]"
                          >
                            <option value="favorites">Favorites ({favoritePresetIds.length})</option>
                            <option value="All">All Presets</option>
                            {PRESET_CATEGORIES.map((c) => (
                              <option key={c} value={c}>{c}</option>
                            ))}
                          </select>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-1.5 max-h-40 overflow-y-auto pr-1">
                        {visiblePresets.map((p) => {
                          const active = selectedPresetId === p.id;
                          const isFav = favoritePresetIds.includes(p.id);
                          return (
                            <button
                              key={p.id}
                              type="button"
                              onClick={() => setSelectedPresetId(p.id)}
                              className={`p-1.5 rounded-lg border text-left flex items-center gap-2 transition-colors ${
                                active
                                  ? 'border-sky-500 bg-sky-500/10'
                                  : 'border-zinc-200 dark:border-zinc-800 hover:border-zinc-400'
                              }`}
                            >
                              {presetThumbnails[p.id] ? (
                                <img
                                  src={presetThumbnails[p.id]}
                                  alt={p.name}
                                  className="w-8 h-8 rounded object-cover shrink-0"
                                />
                              ) : (
                                <div className="w-8 h-8 rounded bg-zinc-200 dark:bg-zinc-800 shrink-0" />
                              )}
                              <div className="min-w-0 flex-1">
                                <div className="text-[11px] font-semibold truncate flex items-center gap-1">
                                  {isFav && <Star className="w-2.5 h-2.5 text-sky-500 shrink-0" fill="currentColor" />}
                                  <span className="truncate">{p.name}</span>
                                </div>
                                <div className="text-[10px] text-zinc-500 truncate">{p.category}</div>
                              </div>
                            </button>
                          );
                        })}
                      </div>

                      <div>
                        <div className="flex justify-between text-xs mb-1">
                          <span className="text-zinc-500">
                            Intensity {chosenPreset ? `· ${chosenPreset.name}` : ''}
                          </span>
                          <span className="font-mono-nums text-sky-500 font-semibold">{presetIntensity}%</span>
                        </div>
                        <input
                          type="range"
                          aria-label="Preset Intensity"
                          min={10}
                          max={100}
                          value={presetIntensity}
                          onChange={(e) => setPresetIntensity(Number(e.target.value))}
                          className="w-full studio-slider"
                        />
                      </div>
                    </div>
                  )}

                  {/* Action Macro Picker */}
                  {mode === 'macro' && (
                    <div className="p-3 rounded-lg bg-zinc-50 dark:bg-zinc-800/50 border border-zinc-200 dark:border-zinc-800 space-y-2">
                      <label className="block text-xs font-semibold">Studio Action Macro</label>
                      <select
                        aria-label="Select Action Macro"
                        value={selectedMacroId}
                        onChange={(e) => setSelectedMacroId(e.target.value)}
                        className="w-full h-8 px-2.5 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-xs"
                      >
                        {actionMacros.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.name} ({m.steps.length} steps)
                          </option>
                        ))}
                      </select>
                      {selectedMacro && (
                        <div className="text-[11px] text-zinc-500 font-mono-nums">
                          {selectedMacro.steps.map((s) => s.label).join(' → ')}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Manual Tone & Detail Overrides */}
                  <div className="p-3 rounded-lg bg-zinc-50 dark:bg-zinc-800/40 border border-zinc-200 dark:border-zinc-800 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold">Tone &amp; Detail Adjustments</span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setShowSavePresetBox((v) => !v)}
                          className="text-[11px] text-sky-500 hover:underline font-medium whitespace-nowrap"
                        >
                          Save Look as Preset
                        </button>
                        {hasManualOverrides && (
                          <button
                            type="button"
                            onClick={() => setManualAdjustments({})}
                            className="text-[11px] text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200"
                          >
                            Reset
                          </button>
                        )}
                      </div>
                    </div>

                    {showSavePresetBox && (
                      <div className="flex items-center gap-1.5 pb-1">
                        <input
                          type="text"
                          value={newPresetName}
                          onChange={(e) => setNewPresetName(e.target.value)}
                          placeholder="New preset name…"
                          className="flex-1 h-7 px-2 rounded bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-[11px]"
                        />
                        <button
                          type="button"
                          onClick={handleSaveLookAsPreset}
                          disabled={!newPresetName.trim()}
                          className="h-7 px-2.5 rounded bg-sky-600 text-white text-[11px] font-semibold disabled:opacity-40"
                        >
                          Save
                        </button>
                      </div>
                    )}

                    <div className="grid grid-cols-2 gap-x-3 gap-y-2">
                      {MANUAL_SLIDERS.map(({ key, label, min, max }) => {
                        const val = Number(manualAdjustments[key] ?? 0);
                        return (
                          <div key={key}>
                            <div className="flex justify-between text-[11px] mb-0.5">
                              <span className="text-zinc-500">{label}</span>
                              <span className="font-mono-nums text-zinc-700 dark:text-zinc-300">
                                {val > 0 ? `+${val}` : val}
                              </span>
                            </div>
                            <input
                              type="range"
                              aria-label={label}
                              min={min}
                              max={max}
                              value={val}
                              onChange={(e) =>
                                setManualAdjustments((prev) => ({
                                  ...prev,
                                  [key]: Number(e.target.value),
                                }))
                              }
                              className="w-full studio-slider"
                            />
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </>
              )}

              {/* TAB 2: SIZE & FRAMING */}
              {activeTab === 'framing' && (
                <>
                  {/* Aspect Crop */}
                  <div className="space-y-1.5">
                    <label className="block text-xs font-semibold">Aspect Ratio Reframe</label>
                    <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
                      {ASPECT_OPTIONS.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setAspectCrop(opt.id)}
                          className={`min-h-[34px] px-2 rounded-lg text-[11px] font-medium font-mono-nums border whitespace-nowrap transition-colors ${
                            aspectCrop === opt.id
                              ? 'bg-sky-500 border-sky-500 text-zinc-950 font-semibold'
                              : 'bg-zinc-50 dark:bg-zinc-800/70 border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Universal Resize Mode */}
                  <div className="p-3 rounded-lg bg-zinc-50 dark:bg-zinc-800/40 border border-zinc-200 dark:border-zinc-800 space-y-2.5">
                    <div className="flex items-center gap-1.5 text-xs font-semibold">
                      <Maximize2 className="w-3.5 h-3.5 text-sky-500" />
                      <span>Output Dimensions</span>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                      {([
                        ['original', 'Original'],
                        ['preset', 'Social/HD'],
                        ['max-edge', 'Max Edge'],
                        ['custom', 'Custom'],
                      ] as Array<[BatchResizeMode, string]>).map(([rm, label]) => (
                        <button
                          key={rm}
                          type="button"
                          onClick={() => setResizeMode(rm)}
                          className={`py-1.5 px-2 rounded-lg text-[11px] font-medium border whitespace-nowrap ${
                            resizeMode === rm
                              ? 'bg-zinc-900 dark:bg-zinc-100 border-transparent text-white dark:text-zinc-950 font-semibold'
                              : 'bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300'
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>

                    {resizeMode === 'preset' && (
                      <select
                        aria-label="Dimension Preset"
                        value={resizePresetId}
                        onChange={(e) => setResizePresetId(e.target.value)}
                        className="w-full h-8 px-2.5 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-xs font-mono-nums"
                      >
                        {SOCIAL_EXPORT_PRESETS.filter((p) => p.id !== 'original').map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.label}
                          </option>
                        ))}
                      </select>
                    )}

                    {resizeMode === 'max-edge' && (
                      <div className="space-y-2">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="text-zinc-500">Long Edge (px)</span>
                          <span className="font-mono-nums font-semibold text-sky-500">{maxLongEdge} px</span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          {[1080, 1600, 2048, 3840].map((px) => (
                            <button
                              key={px}
                              type="button"
                              onClick={() => setMaxLongEdge(px)}
                              className={`flex-1 py-1 rounded text-[11px] font-mono-nums border ${
                                maxLongEdge === px
                                  ? 'border-sky-500 bg-sky-500/15 text-sky-500 font-semibold'
                                  : 'border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-500'
                              }`}
                            >
                              {px}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {resizeMode === 'custom' && (
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="block text-[10px] text-zinc-500 mb-0.5">Width (px)</label>
                          <input
                            type="number"
                            min={64}
                            max={8192}
                            value={targetWidth}
                            onChange={(e) => setTargetWidth(Math.max(64, Number(e.target.value) || 64))}
                            className="w-full h-8 px-2 rounded bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-xs font-mono-nums"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] text-zinc-500 mb-0.5">Height (px)</label>
                          <input
                            type="number"
                            min={64}
                            max={8192}
                            value={targetHeight}
                            onChange={(e) => setTargetHeight(Math.max(64, Number(e.target.value) || 64))}
                            className="w-full h-8 px-2 rounded bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-xs font-mono-nums"
                          />
                        </div>
                      </div>
                    )}
                  </div>

                  {/* AI Resolution Boost (Super-Res) */}
                  <div className="p-3 rounded-lg bg-zinc-50 dark:bg-zinc-800/40 border border-zinc-200 dark:border-zinc-800 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 text-xs font-semibold">
                        <Sparkles className="w-3.5 h-3.5 text-sky-500" />
                        <span>AI Resolution Boost (Super-Res)</span>
                      </div>
                      <span className="font-mono-nums text-[10px] text-sky-500 uppercase font-semibold">
                        {resolutionScale === 'none' ? 'Off' : resolutionScale}
                      </span>
                    </div>
                    <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
                      {([
                        ['none', 'Off'],
                        ['1x', '1× Fix'],
                        ['1.5x', '1.5×'],
                        ['2x', '2× HD'],
                        ['4x', '4×'],
                        ['4k', '4K'],
                      ] as Array<['none' | ResolutionScaleMode, string]>).map(([sc, label]) => (
                        <button
                          key={sc}
                          type="button"
                          onClick={() => setResolutionScale(sc)}
                          className={`py-1.5 px-1.5 rounded-lg text-[11px] font-mono-nums font-medium border whitespace-nowrap ${
                            resolutionScale === sc
                              ? 'bg-sky-500 border-sky-500 text-zinc-950 font-semibold'
                              : 'bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300'
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                    {resolutionScale !== 'none' && (
                      <div className="space-y-1">
                        <label className="block text-[10px] text-zinc-500 font-medium">
                          Super-Resolution Profile
                        </label>
                        <select
                          aria-label="Batch Resolution Preset"
                          value={resolutionPresetId}
                          onChange={(e) =>
                            setResolutionPresetId(e.target.value as ResolutionEnhancePresetId)
                          }
                          className="w-full h-8 px-2.5 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-xs"
                        >
                          {RESOLUTION_ENHANCE_PRESETS.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name} — {p.subtitle}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                  </div>

                  {/* Orientation & Flip */}
                  <div className="p-3 rounded-lg bg-zinc-50 dark:bg-zinc-800/40 border border-zinc-200 dark:border-zinc-800 space-y-2">
                    <div className="text-xs font-semibold flex items-center gap-1.5">
                      <RotateCw className="w-3.5 h-3.5 text-sky-500" />
                      <span>Orientation &amp; Mirror</span>
                    </div>
                    <div className="grid grid-cols-4 gap-1.5">
                      {([0, 90, 180, 270] as const).map((deg) => (
                        <button
                          key={deg}
                          type="button"
                          onClick={() => setRotation90(deg)}
                          className={`py-1.5 rounded-lg text-[11px] font-mono-nums border ${
                            rotation90 === deg
                              ? 'bg-sky-500 border-sky-500 text-zinc-950 font-semibold'
                              : 'bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300'
                          }`}
                        >
                          {deg}°
                        </button>
                      ))}
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={() => setFlipH((v) => !v)}
                        className={`py-1.5 rounded-lg text-[11px] font-medium border flex items-center justify-center gap-1.5 ${
                          flipH
                            ? 'bg-sky-500/15 border-sky-500 text-sky-500 font-semibold'
                            : 'bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300'
                        }`}
                      >
                        <FlipHorizontal className="w-3.5 h-3.5" /> Flip Horizontal
                      </button>
                      <button
                        type="button"
                        onClick={() => setFlipV((v) => !v)}
                        className={`py-1.5 rounded-lg text-[11px] font-medium border flex items-center justify-center gap-1.5 ${
                          flipV
                            ? 'bg-sky-500/15 border-sky-500 text-sky-500 font-semibold'
                            : 'bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300'
                        }`}
                      >
                        <FlipVertical className="w-3.5 h-3.5" /> Flip Vertical
                      </button>
                    </div>
                  </div>

                  {/* Watermark Signature */}
                  <div className="p-3 rounded-lg bg-zinc-50 dark:bg-zinc-800/40 border border-zinc-200 dark:border-zinc-800 space-y-2.5">
                    <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
                      <input
                        type="checkbox"
                        checked={watermarkEnabled}
                        onChange={(e) => setWatermarkEnabled(e.target.checked)}
                        className="accent-sky-500 rounded"
                      />
                      <Stamp className="w-3.5 h-3.5 text-sky-500" />
                      <span>Batch Watermark Signature</span>
                    </label>
                    {watermarkEnabled && (
                      <div className="space-y-2 pt-1 border-t border-zinc-200/80 dark:border-zinc-700/60">
                        <input
                          type="text"
                          aria-label="Watermark text"
                          value={watermarkText}
                          onChange={(e) => setWatermarkText(e.target.value)}
                          placeholder="© Studio Name"
                          className="w-full h-8 px-2.5 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-xs"
                        />
                        <div className="grid grid-cols-3 gap-1.5">
                          {([
                            ['bottom-left', 'Bottom Left'],
                            ['center', 'Center'],
                            ['bottom-right', 'Bottom Right'],
                          ] as const).map(([pos, label]) => (
                            <button
                              key={pos}
                              type="button"
                              onClick={() => setWatermarkPosition(pos)}
                              className={`py-1 rounded text-[11px] font-medium border ${
                                watermarkPosition === pos
                                  ? 'border-sky-500 bg-sky-500/15 text-sky-500 font-semibold'
                                  : 'border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-500'
                              }`}
                            >
                              {label}
                            </button>
                          ))}
                        </div>
                        <div>
                          <div className="flex justify-between text-[11px] text-zinc-500 mb-0.5">
                            <span>Watermark Opacity</span>
                            <span className="font-mono-nums">{watermarkOpacity}%</span>
                          </div>
                          <input
                            type="range"
                            min={15}
                            max={90}
                            value={watermarkOpacity}
                            onChange={(e) => setWatermarkOpacity(Number(e.target.value))}
                            className="w-full studio-slider"
                          />
                        </div>
                      </div>
                    )}
                  </div>
                </>
              )}

              {/* TAB 3: EXPORT & METADATA */}
              {activeTab === 'export' && (
                <>
                  {/* All 8 Universal Export Formats */}
                  <div className="space-y-2.5">
                    <label className="block text-xs font-semibold">Output Format</label>
                    <div className="grid grid-cols-4 gap-1.5">
                      {FORMAT_OPTIONS.map((fmt) => (
                        <button
                          key={fmt.id}
                          type="button"
                          onClick={() => setExportFormat(fmt.id)}
                          className={`py-1.5 rounded-lg text-[11px] font-medium font-mono-nums border transition-colors ${
                            exportFormat === fmt.id
                              ? 'bg-sky-500 border-sky-500 text-zinc-950 font-semibold'
                              : 'bg-zinc-50 dark:bg-zinc-800/70 border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300'
                          }`}
                        >
                          {fmt.label}
                        </button>
                      ))}
                    </div>

                    <div className="grid grid-cols-2 gap-3 pt-1">
                      <div>
                        <div className="flex justify-between text-[11px] text-zinc-500 mb-0.5">
                          <span>Quality</span>
                          <span className="font-mono-nums">{exportQuality}%</span>
                        </div>
                        <input
                          type="range"
                          aria-label="Export Quality"
                          min={60}
                          max={100}
                          value={exportQuality}
                          onChange={(e) => setExportQuality(Number(e.target.value))}
                          className="w-full studio-slider"
                        />
                      </div>
                      <div className="flex flex-col justify-center gap-1.5 text-[11px]">
                        <label className="flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={outputSharpen}
                            onChange={(e) => setOutputSharpen(e.target.checked)}
                            className="accent-sky-500 rounded"
                          />
                          <span>Output Sharpening</span>
                        </label>
                        {(exportFormat === 'png' || exportFormat === 'webp') && (
                          <label className="flex items-center gap-1.5 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={transparentBackground}
                              onChange={(e) => setTransparentBackground(e.target.checked)}
                              className="accent-sky-500 rounded"
                            />
                            <span>Transparent Canvas</span>
                          </label>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Pre-Press ICC & Print Prep */}
                  <div className="p-3 rounded-lg bg-zinc-50 dark:bg-zinc-800/40 border border-zinc-200 dark:border-zinc-800 space-y-2">
                    <div className="text-xs font-semibold flex items-center gap-1.5">
                      <SquareSlash className="w-3.5 h-3.5 text-sky-500" />
                      <span>Color Profile &amp; Print Prep</span>
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      <div>
                        <label className="block text-[10px] text-zinc-500 mb-0.5">ICC Space</label>
                        <select
                          aria-label="ICC Color Profile"
                          value={iccProfile}
                          onChange={(e) => setIccProfile(e.target.value as PrintIccProfile)}
                          className="w-full h-7 px-1.5 rounded bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-[11px]"
                        >
                          <option value="srgb">sRGB</option>
                          <option value="display-p3">Display P3</option>
                          <option value="adobe-rgb">Adobe RGB</option>
                          <option value="cmyk-fogra39">CMYK FOGRA39</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-[10px] text-zinc-500 mb-0.5">Print DPI</label>
                        <select
                          aria-label="Print DPI"
                          value={dpi}
                          onChange={(e) => setDpi(Number(e.target.value))}
                          className="w-full h-7 px-1.5 rounded bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-[11px] font-mono-nums"
                        >
                          <option value={72}>72 DPI</option>
                          <option value={150}>150 DPI</option>
                          <option value={300}>300 DPI</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-[10px] text-zinc-500 mb-0.5">Bleed</label>
                        <select
                          aria-label="Bleed Margin"
                          value={bleedMm}
                          onChange={(e) => setBleedMm(Number(e.target.value))}
                          className="w-full h-7 px-1.5 rounded bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-[11px] font-mono-nums"
                        >
                          <option value={0}>0 mm</option>
                          <option value={3}>3 mm</option>
                          <option value={5}>5 mm</option>
                        </select>
                      </div>
                    </div>
                    <label className="flex items-center gap-2 text-[11px] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={cropMarks}
                        onChange={(e) => setCropMarks(e.target.checked)}
                        className="accent-sky-500 rounded"
                      />
                      <span>Include Print Trim &amp; Crop Marks</span>
                    </label>
                  </div>

                  {/* Batch File Renaming */}
                  <div className="p-3 rounded-lg bg-zinc-50 dark:bg-zinc-800/40 border border-zinc-200 dark:border-zinc-800 space-y-2.5">
                    <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
                      <input
                        type="checkbox"
                        checked={renameConfig.enabled}
                        onChange={(e) =>
                          setRenameConfig((prev) => ({ ...prev, enabled: e.target.checked }))
                        }
                        className="accent-sky-500 rounded"
                      />
                      <FileText className="w-3.5 h-3.5 text-sky-500" />
                      <span>Batch Rename Output Files</span>
                    </label>

                    {renameConfig.enabled && (
                      <div className="space-y-2 pt-1.5 border-t border-zinc-200/80 dark:border-zinc-700/60">
                        <div className="flex flex-wrap gap-1">
                          {[
                            'IMG_DATE_INDEX',
                            '{PREFIX}_{DATE}_{INDEX}',
                            '{PREFIX}_{NAME}_{INDEX}',
                            '{NAME}_{PRESET}_{INDEX}',
                          ].map((pat) => (
                            <button
                              key={pat}
                              type="button"
                              onClick={() => setRenameConfig((prev) => ({ ...prev, pattern: pat }))}
                              className={`px-2 py-0.5 rounded text-[10px] font-mono-nums border transition-colors ${
                                renameConfig.pattern === pat
                                  ? 'border-sky-500 bg-sky-500/15 text-sky-500 font-semibold'
                                  : 'border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200'
                              }`}
                            >
                              {pat}
                            </button>
                          ))}
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="block text-[10px] text-zinc-500 mb-0.5">Naming Pattern</label>
                            <input
                              type="text"
                              value={renameConfig.pattern}
                              onChange={(e) =>
                                setRenameConfig((prev) => ({ ...prev, pattern: e.target.value }))
                              }
                              className="w-full px-2 py-1 rounded bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-[11px] font-mono-nums"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] text-zinc-500 mb-0.5">Custom Prefix</label>
                            <input
                              type="text"
                              value={renameConfig.customPrefix}
                              onChange={(e) =>
                                setRenameConfig((prev) => ({ ...prev, customPrefix: e.target.value }))
                              }
                              placeholder="STUDIO"
                              className="w-full px-2 py-1 rounded bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-[11px]"
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="block text-[10px] text-zinc-500 mb-0.5">Start Index</label>
                            <input
                              type="number"
                              min={0}
                              max={9999}
                              value={renameConfig.startIndex}
                              onChange={(e) =>
                                setRenameConfig((prev) => ({
                                  ...prev,
                                  startIndex: Math.max(0, Number(e.target.value) || 0),
                                }))
                              }
                              className="w-full px-2 py-1 rounded bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-[11px] font-mono-nums"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] text-zinc-500 mb-0.5">Index Digits</label>
                            <select
                              value={renameConfig.zeroPad}
                              onChange={(e) =>
                                setRenameConfig((prev) => ({
                                  ...prev,
                                  zeroPad: Number(e.target.value),
                                }))
                              }
                              className="w-full px-2 py-1 rounded bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-[11px] font-mono-nums"
                            >
                              <option value={2}>2 digits (01)</option>
                              <option value={3}>3 digits (001)</option>
                              <option value={4}>4 digits (0001)</option>
                            </select>
                          </div>
                        </div>

                        <div className="text-[10px] text-zinc-500 truncate">
                          Preview:{' '}
                          <span className="font-mono-nums text-sky-500">
                            {(galleryPool.filter((g) => selectedIds.includes(g.id)).slice(0, 2).length > 0
                              ? galleryPool.filter((g) => selectedIds.includes(g.id)).slice(0, 2)
                              : galleryPool.slice(0, 2)
                            )
                              .map(
                                (sampleItem, idx) =>
                                  formatBatchFilename({
                                    originalName: sampleItem.name,
                                    queueIndex: idx,
                                    exportFormat,
                                    renameConfig,
                                    presetName: mode === 'auto-enhance' ? null : chosenPreset?.name ?? null,
                                    exifDate: syncExif ? exifDraft.captureDate : sampleItem.exif?.captureDate,
                                  }).filename
                              )
                              .join(', ')}
                          </span>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* EXIF Metadata Privacy Strip & Sync */}
                  <div className="p-3 rounded-lg bg-zinc-50 dark:bg-zinc-800/40 border border-zinc-200 dark:border-zinc-800 space-y-2.5">
                    <label className="flex items-center justify-between gap-2 text-xs font-semibold cursor-pointer">
                      <span className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          aria-label="Strip EXIF and GPS metadata from batch exports"
                          checked={stripMetadata}
                          onChange={(e) => {
                            setStripMetadata(e.target.checked);
                            if (e.target.checked) setSyncExif(false);
                          }}
                          className="accent-sky-500 rounded"
                        />
                        <span>Strip EXIF &amp; GPS Metadata (Privacy Safe)</span>
                      </span>
                    </label>
                    <label className={`flex items-center gap-2 text-xs font-semibold ${stripMetadata ? 'opacity-45 pointer-events-none' : 'cursor-pointer'}`}>
                      <input
                        type="checkbox"
                        checked={syncExif && !stripMetadata}
                        disabled={stripMetadata}
                        onChange={(e) => setSyncExif(e.target.checked)}
                        className="accent-sky-500 rounded"
                      />
                      <Camera className="w-3.5 h-3.5 text-sky-500" />
                      <span>Sync EXIF Metadata Across Queue</span>
                    </label>

                    {syncExif && !stripMetadata && (
                      <div className="space-y-2 pt-1 border-t border-zinc-200/80 dark:border-zinc-700/60">
                        <select
                          defaultValue=""
                          onChange={(e) => {
                            const src = galleryPool.find((g) => g.id === e.target.value);
                            if (src?.exif) {
                              setExifDraft({ ...src.exif });
                              showToast(`Loaded EXIF metadata from ${src.name}`);
                            }
                          }}
                          className="w-full px-2 py-1 rounded bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-[11px]"
                        >
                          <option value="">Copy metadata from photo…</option>
                          {galleryPool
                            .filter((g) => Boolean(g.exif))
                            .map((g) => (
                              <option key={g.id} value={g.id}>
                                {g.name} ({g.exif?.cameraMakeModel || g.exif?.location})
                              </option>
                            ))}
                        </select>

                        <div className="grid grid-cols-2 gap-2">
                          <input
                            type="text"
                            value={exifDraft.captureDate ?? ''}
                            onChange={(e) => setExifDraft((p) => ({ ...p, captureDate: e.target.value }))}
                            placeholder="Date (2026-12-07 10:30)"
                            className="w-full px-2 py-1 rounded bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-[11px] font-mono-nums"
                          />
                          <input
                            type="text"
                            value={exifDraft.location ?? ''}
                            onChange={(e) => setExifDraft((p) => ({ ...p, location: e.target.value }))}
                            placeholder="Location"
                            className="w-full px-2 py-1 rounded bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-[11px]"
                          />
                          <input
                            type="text"
                            value={exifDraft.cameraMakeModel ?? ''}
                            onChange={(e) => setExifDraft((p) => ({ ...p, cameraMakeModel: e.target.value }))}
                            placeholder="Camera Body"
                            className="w-full px-2 py-1 rounded bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-[11px]"
                          />
                          <input
                            type="text"
                            value={exifDraft.lens ?? ''}
                            onChange={(e) => setExifDraft((p) => ({ ...p, lens: e.target.value }))}
                            placeholder="Lens"
                            className="w-full px-2 py-1 rounded bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-[11px]"
                          />
                        </div>

                        <div className="grid grid-cols-4 gap-1.5">
                          <input
                            type="text"
                            value={exifDraft.focalLength ?? ''}
                            onChange={(e) => setExifDraft((p) => ({ ...p, focalLength: e.target.value }))}
                            placeholder="50mm"
                            className="w-full px-1.5 py-1 rounded bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-[11px] font-mono-nums"
                          />
                          <input
                            type="text"
                            value={exifDraft.aperture ?? ''}
                            onChange={(e) => setExifDraft((p) => ({ ...p, aperture: e.target.value }))}
                            placeholder="f/2.0"
                            className="w-full px-1.5 py-1 rounded bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-[11px] font-mono-nums"
                          />
                          <input
                            type="text"
                            value={exifDraft.shutterSpeed ?? ''}
                            onChange={(e) => setExifDraft((p) => ({ ...p, shutterSpeed: e.target.value }))}
                            placeholder="1/250s"
                            className="w-full px-1.5 py-1 rounded bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-[11px] font-mono-nums"
                          />
                          <input
                            type="text"
                            value={exifDraft.iso ?? ''}
                            onChange={(e) => setExifDraft((p) => ({ ...p, iso: e.target.value }))}
                            placeholder="ISO 100"
                            className="w-full px-1.5 py-1 rounded bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-[11px] font-mono-nums"
                          />
                        </div>
                      </div>
                    )}
                  </div>
                </>
              )}

              {/* Live Progress Bar */}
              {isRunning && (
                <div className="p-3 rounded-lg bg-sky-500/10 border border-sky-500/30 space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium flex items-center gap-1.5 text-sky-500">
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      Processing {progress.done} of {progress.total}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        cancelRef.current = true;
                      }}
                      className="text-[11px] text-rose-500 hover:underline font-medium"
                    >
                      Cancel
                    </button>
                  </div>
                  <div
                    role="progressbar"
                    aria-label="Batch processing progress"
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={progress.total ? Math.round((progress.done / progress.total) * 100) : 0}
                    className="w-full h-1.5 rounded-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden"
                  >
                    <div
                      className="h-full bg-sky-500 transition-all"
                      style={{
                        width: `${progress.total ? (progress.done / progress.total) * 100 : 0}%`,
                      }}
                    />
                  </div>
                  <div className="text-[11px] text-zinc-500 truncate">{progress.current}</div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-4 sm:px-5 py-3 border-t border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/60 flex items-center justify-between gap-3 shrink-0 flex-wrap">
          <div className="text-xs text-zinc-500 font-mono-nums">
            {results.length > 0
              ? `${results.length} photo${results.length > 1 ? 's' : ''} ready`
              : `${selectedIds.length} queued · ${exportFormat.toUpperCase()} · ${exportQuality}%`}
          </div>

          <div className="flex items-center gap-2">
            {results.length > 0 ? (
              <>
                <button
                  type="button"
                  onClick={() => {
                    downloadBatchReportHtml({
                      results,
                      stripMetadata,
                      exportFormat,
                      exportQuality,
                    });
                    showToast(`Exported batch privacy report (${results.length} files)`);
                  }}
                  className="px-3.5 py-2 rounded-lg bg-zinc-200 dark:bg-zinc-800 hover:bg-zinc-300 dark:hover:bg-zinc-700 text-xs font-medium flex items-center gap-1.5 whitespace-nowrap"
                >
                  <FileText className="w-3.5 h-3.5 text-sky-400" /> Export Report
                </button>
                <button
                  type="button"
                  onClick={() => openBatchProcessedDocuments(results.map((r) => r.document))}
                  className="px-3.5 py-2 rounded-lg bg-zinc-200 dark:bg-zinc-800 hover:bg-zinc-300 dark:hover:bg-zinc-700 text-xs font-medium flex items-center gap-1.5 whitespace-nowrap"
                >
                  <Layers className="w-3.5 h-3.5" /> Open All in Studio
                </button>
                <button
                  type="button"
                  onClick={handleDownloadAll}
                  className="px-4 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" /> Download All ({results.length})
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={handleRunBatch}
                disabled={isRunning || selectedIds.length === 0}
                className="px-5 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold flex items-center gap-1.5 disabled:opacity-50 whitespace-nowrap"
              >
                <Play className="w-3.5 h-3.5" />
                {isRunning
                  ? 'Processing...'
                  : `Process ${selectedIds.length} Photo${selectedIds.length === 1 ? '' : 's'}`}
              </button>
            )}
          </div>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept="image/*,.dng,.cr2,.cr3,.nef,.arw,.raf,.orf,.rw2,.srw,.pef,.psd,.svg,.pmd,.pmaster"
          onChange={(e) => {
            handleAddFiles(e.target.files);
            e.target.value = '';
          }}
          className="hidden"
        />
      </div>
    </div>
  );
};
