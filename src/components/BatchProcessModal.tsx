import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  Check,
  CheckSquare,
  Download,
  FileText,
  FolderOpen,
  Images,
  Layers,
  Loader2,
  Play,
  Sliders,
  Sparkles,
  Star,
  Wand2,
  X,
} from 'lucide-react';
import { useEditor } from '../state/EditorContext';
import { PRESET_CATEGORIES } from '../presets/library';
import { SAMPLE_PHOTOS, fileToDataUrl } from '../services/samplePhotos';
import {
  BatchOperationMode,
  BatchProcessedResult,
  BatchRenameConfig,
  BatchSourceItem,
  formatBatchFilename,
  runBatchQueue,
} from '../services/batchProcessor';
import { ExportFormat, triggerBlobDownload } from '../export/exporter';
import { AutoEnhanceMode, ExifMetadata, PresetCategory } from '../types/editor';

export const BatchProcessModal: React.FC = () => {
  const {
    batchModalOpen,
    setBatchModalOpen,
    batchPreselectedIds,
    batchExtraItems,
    savedProjects,
    documents,
    allPresets,
    favoritePresetIds,
    presetThumbnails,
    openBatchProcessedDocuments,
    showToast,
  } = useEditor();

  const [uploadedItems, setUploadedItems] = useState<BatchSourceItem[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [mode, setMode] = useState<BatchOperationMode>('preset');
  const [presetScope, setPresetScope] = useState<'favorites' | PresetCategory>('favorites');
  const [selectedPresetId, setSelectedPresetId] = useState<string>(
    () => favoritePresetIds[0] || 'cinema-teal-orange'
  );
  const [presetIntensity, setPresetIntensity] = useState<number>(85);
  const [autoEnhanceMode, setAutoEnhanceMode] = useState<AutoEnhanceMode>('balanced');
  const [exportFormat, setExportFormat] = useState<ExportFormat>('jpeg');
  const [exportQuality, setExportQuality] = useState<number>(92);
  const [syncExif, setSyncExif] = useState<boolean>(false);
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

  const [isRunning, setIsRunning] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number; current: string }>({
    done: 0,
    total: 0,
    current: '',
  });
  const [results, setResults] = useState<BatchProcessedResult[]>([]);
  const cancelRef = useRef(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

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

  // Sync preselected IDs when modal opens
  useEffect(() => {
    if (!batchModalOpen) return;
    setResults([]);
    setProgress({ done: 0, total: 0, current: '' });
    cancelRef.current = false;
    if (batchPreselectedIds.length > 0) {
      setSelectedIds(batchPreselectedIds);
    } else if (selectedIds.length === 0) {
      setSelectedIds(SAMPLE_PHOTOS.slice(0, 3).map((s) => s.id));
    }
    if (favoritePresetIds.length > 0 && !favoritePresetIds.includes(selectedPresetId)) {
      setSelectedPresetId(favoritePresetIds[0]);
    }
  }, [batchModalOpen, batchPreselectedIds]);

  const visiblePresets = useMemo(() => {
    if (presetScope === 'favorites') {
      const favs = favoritePresetIds
        .map((id) => allPresets.find((p) => p.id === id))
        .filter((p): p is (typeof allPresets)[number] => Boolean(p));
      return favs.length > 0 ? favs : allPresets.slice(0, 12);
    }
    if (presetScope === 'All') return allPresets.slice(0, 48);
    return allPresets.filter((p) => p.category === presetScope);
  }, [allPresets, favoritePresetIds, presetScope]);

  if (!batchModalOpen) return null;

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleAddFiles = async (files: FileList | null) => {
    if (!files?.length) return;
    const added: BatchSourceItem[] = [];
    for (const file of Array.from(files)) {
      try {
        const loaded = await fileToDataUrl(file, 2000);
        const id = `upload-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
        added.push({
          id,
          name: loaded.name,
          thumbnailUrl: loaded.dataUrl,
          originalUrl: loaded.dataUrl,
          width: loaded.width,
          height: loaded.height,
          sourceType: 'upload',
        });
      } catch {
        // skip unsupported file
      }
    }
    if (added.length > 0) {
      setUploadedItems((prev) => [...added, ...prev]);
      setSelectedIds((prev) => [...added.map((a) => a.id), ...prev]);
      showToast(`Added ${added.length} photo${added.length > 1 ? 's' : ''} to batch queue`);
    }
  };

  const handleRunBatch = async () => {
    const items = galleryPool.filter((item) => selectedIds.includes(item.id));
    if (items.length === 0) {
      showToast('Select at least one photo from your Gallery');
      return;
    }

    setIsRunning(true);
    setResults([]);
    cancelRef.current = false;
    setProgress({ done: 0, total: items.length, current: items[0].name });

    try {
      const out = await runBatchQueue({
        items,
        config: {
          mode,
          presetId: mode === 'auto-enhance' ? null : selectedPresetId,
          presetIntensity,
          autoEnhanceMode,
          exportFormat,
          exportQuality,
          syncExif,
          exifMetadata: syncExif ? exifDraft : undefined,
          renameConfig,
        },
        allPresets,
        onProgress: (done, total, current) => {
          setProgress({ done, total, current });
        },
        shouldCancel: () => cancelRef.current,
      });
      setResults(out);
      showToast(
        `Batch processed ${out.length} photo${out.length > 1 ? 's' : ''}${
          syncExif ? ' with EXIF sync' : ''
        }`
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

  const chosenPreset = allPresets.find((p) => p.id === selectedPresetId) ?? null;

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5">
      <div className="w-full max-w-5xl max-h-[92vh] rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 shadow-2xl flex flex-col overflow-hidden text-zinc-900 dark:text-zinc-100">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-amber-500/15 text-amber-500 flex items-center justify-center">
              <Images className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-display font-semibold leading-tight">
                Batch Photo Processor
              </h2>
              <p className="text-xs text-zinc-500">
                Apply one preset or AI Auto-Enhance across multiple Gallery photos at once
              </p>
            </div>
          </div>
          <button
            onClick={() => {
              cancelRef.current = true;
              setBatchModalOpen(false);
            }}
            className="p-1.5 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-500"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Main Body */}
        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 overflow-hidden">
          {/* Left 7 Cols: Gallery Selection OR Results View */}
          <div className="lg:col-span-7 border-b lg:border-b-0 lg:border-r border-zinc-200 dark:border-zinc-800 flex flex-col min-h-0 overflow-hidden">
            {results.length > 0 ? (
              <>
                <div className="px-4 py-2.5 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between bg-zinc-50 dark:bg-zinc-900/60">
                  <div className="text-xs font-semibold">
                    Processed Results ({results.length})
                  </div>
                  <button
                    onClick={() => setResults([])}
                    className="text-xs text-amber-500 hover:underline font-medium"
                  >
                    Back to Gallery Selection
                  </button>
                </div>
                <div className="flex-1 overflow-y-auto p-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {results.map((res) => (
                    <div
                      key={res.id}
                      className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950/60 overflow-hidden flex flex-col"
                    >
                      <div className="grid grid-cols-2 gap-0.5 bg-zinc-200 dark:bg-zinc-800 h-32">
                        <div className="relative overflow-hidden">
                          <img
                            src={res.originalDataUrl}
                            alt="Original"
                            className="w-full h-full object-cover"
                          />
                          <span className="absolute bottom-1 left-1 px-1.5 py-0.5 rounded bg-black/70 text-[10px] text-white">
                            Before
                          </span>
                        </div>
                        <div className="relative overflow-hidden">
                          <img
                            src={res.previewDataUrl}
                            alt={res.name}
                            className="w-full h-full object-cover"
                          />
                          <span className="absolute bottom-1 right-1 px-1.5 py-0.5 rounded bg-amber-500 text-[10px] font-semibold text-zinc-950">
                            After
                          </span>
                        </div>
                      </div>
                      <div className="p-2.5 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-xs font-semibold truncate">{res.name}</div>
                          <div className="text-[11px] text-zinc-500 truncate">
                            {res.appliedSummary} · {res.width}×{res.height}
                          </div>
                          {res.exifSummary && (
                            <div className="text-[10px] text-zinc-400 truncate mt-0.5">
                              {res.exifSummary}
                            </div>
                          )}
                        </div>
                        <button
                          onClick={() => triggerBlobDownload(res.blob, res.filename)}
                          title={`Download ${res.filename}`}
                          className="p-1.5 rounded-lg bg-zinc-200 dark:bg-zinc-800 hover:bg-amber-500 hover:text-zinc-950 transition-colors shrink-0"
                        >
                          <Download className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <>
                <div className="px-4 py-2.5 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-2 bg-zinc-50 dark:bg-zinc-900/60">
                  <div className="flex items-center gap-2 text-xs">
                    <CheckSquare className="w-3.5 h-3.5 text-amber-500" />
                    <span className="font-semibold">
                      Gallery Photos ({selectedIds.length} of {galleryPool.length} selected)
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => setSelectedIds(galleryPool.map((g) => g.id))}
                      className="text-[11px] text-zinc-500 hover:text-amber-500 font-medium"
                    >
                      Select All
                    </button>
                    <span className="text-zinc-400">·</span>
                    <button
                      onClick={() => setSelectedIds([])}
                      className="text-[11px] text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200"
                    >
                      Clear
                    </button>
                    <button
                      onClick={() => fileInputRef.current?.click()}
                      className="px-2.5 py-1 rounded-lg bg-zinc-200 dark:bg-zinc-800 hover:bg-zinc-300 dark:hover:bg-zinc-700 text-[11px] font-medium flex items-center gap-1"
                    >
                      <FolderOpen className="w-3 h-3" /> Add Photos
                    </button>
                  </div>
                </div>

                <div className="flex-1 overflow-y-auto p-3 grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  {galleryPool.map((item) => {
                    const checked = selectedIds.includes(item.id);
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => toggleSelect(item.id)}
                        className={`group rounded-xl overflow-hidden border text-left transition-all relative ${
                          checked
                            ? 'border-amber-500 ring-1 ring-amber-500/40 bg-amber-500/5'
                            : 'border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950/40 hover:border-zinc-400'
                        }`}
                      >
                        <div className="relative h-28 bg-zinc-200 dark:bg-zinc-800">
                          <img
                            src={item.thumbnailUrl}
                            alt={item.name}
                            className="w-full h-full object-cover"
                          />
                          <div
                            className={`absolute top-2 right-2 w-5 h-5 rounded-md flex items-center justify-center border transition-colors ${
                              checked
                                ? 'bg-amber-500 border-amber-500 text-zinc-950'
                                : 'bg-black/50 border-white/50 text-transparent'
                            }`}
                          >
                            <Check className="w-3 h-3 stroke-[3]" />
                          </div>
                        </div>
                        <div className="p-2">
                          <div className="text-[11px] font-semibold truncate">{item.name}</div>
                          <div className="text-[10px] text-zinc-500 font-mono-nums">
                            {item.width}×{item.height} · {item.sourceType}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </>
            )}
          </div>

          {/* Right 5 Cols: Preset / AI Enhancement Controls */}
          <div className="lg:col-span-5 flex flex-col min-h-0 overflow-y-auto p-4 space-y-4">
            {/* Operation Mode */}
            <div>
              <label className="block text-xs font-semibold mb-1.5">Batch Action</label>
              <div className="grid grid-cols-3 gap-1.5">
                {([
                  ['preset', 'Apply Preset', <Sliders className="w-3.5 h-3.5" />],
                  ['auto-enhance', 'AI Enhance', <Wand2 className="w-3.5 h-3.5" />],
                  ['both', 'AI + Preset', <Sparkles className="w-3.5 h-3.5" />],
                ] as const).map(([val, label, icon]) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => setMode(val)}
                    className={`py-2 px-2 rounded-lg text-[11px] font-medium flex items-center justify-center gap-1 border transition-colors ${
                      mode === val
                        ? 'bg-amber-500 border-amber-500 text-zinc-950 font-semibold'
                        : 'bg-zinc-50 dark:bg-zinc-800/70 border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300'
                    }`}
                  >
                    {icon}
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {/* AI Auto-Enhance Strength */}
            {(mode === 'auto-enhance' || mode === 'both') && (
              <div className="p-3 rounded-xl bg-zinc-50 dark:bg-zinc-800/50 border border-zinc-200 dark:border-zinc-800 space-y-2">
                <div className="text-xs font-medium flex items-center gap-1.5">
                  <Wand2 className="w-3.5 h-3.5 text-amber-500" /> Smart Auto-Enhance Profile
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

            {/* Preset Selection (Favorites first!) */}
            {(mode === 'preset' || mode === 'both') && (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-semibold">Select Preset Look</label>
                  <select
                    value={presetScope}
                    onChange={(e) => setPresetScope(e.target.value as 'favorites' | PresetCategory)}
                    className="px-2 py-1 rounded-lg bg-zinc-100 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-[11px]"
                  >
                    <option value="favorites">Pinned Favorites ({favoritePresetIds.length})</option>
                    <option value="All">All Presets</option>
                    {PRESET_CATEGORIES.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-1.5 max-h-44 overflow-y-auto pr-1">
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
                            ? 'border-amber-500 bg-amber-500/10'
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
                            {isFav && <Star className="w-2.5 h-2.5 text-amber-500 shrink-0" fill="currentColor" />}
                            <span className="truncate">{p.name}</span>
                          </div>
                          <div className="text-[10px] text-zinc-500 truncate">{p.category}</div>
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* Preset Intensity */}
                <div>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="text-zinc-500">
                      Intensity {chosenPreset ? `· ${chosenPreset.name}` : ''}
                    </span>
                    <span className="font-mono-nums text-amber-500 font-semibold">{presetIntensity}%</span>
                  </div>
                  <input
                    type="range"
                    min={10}
                    max={100}
                    value={presetIntensity}
                    onChange={(e) => setPresetIntensity(Number(e.target.value))}
                    className="w-full studio-slider"
                  />
                </div>
              </div>
            )}

            {/* EXIF Metadata Sync */}
            <div className="p-3 rounded-xl bg-zinc-50 dark:bg-zinc-800/40 border border-zinc-200 dark:border-zinc-800 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={syncExif}
                    onChange={(e) => setSyncExif(e.target.checked)}
                    className="accent-amber-500 rounded"
                  />
                  <Camera className="w-3.5 h-3.5 text-amber-500" />
                  <span>Sync EXIF Metadata Across Queue</span>
                </label>
              </div>

              {syncExif && (
                <div className="space-y-2 pt-1 border-t border-zinc-200/80 dark:border-zinc-700/60">
                  <div>
                    <label className="block text-[10px] text-zinc-500 mb-1">
                      Copy Metadata from Photo
                    </label>
                    <select
                      defaultValue=""
                      onChange={(e) => {
                        const src = galleryPool.find((g) => g.id === e.target.value);
                        if (src?.exif) {
                          setExifDraft({ ...src.exif });
                          showToast(`Loaded EXIF metadata from ${src.name}`);
                        }
                      }}
                      className="w-full px-2 py-1 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-[11px]"
                    >
                      <option value="">Choose a source photo to copy EXIF...</option>
                      {galleryPool
                        .filter((g) => Boolean(g.exif))
                        .map((g) => (
                          <option key={g.id} value={g.id}>
                            {g.name} ({g.exif?.cameraMakeModel || g.exif?.location})
                          </option>
                        ))}
                    </select>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[10px] text-zinc-500 mb-0.5">Date & Time</label>
                      <input
                        type="text"
                        value={exifDraft.captureDate ?? ''}
                        onChange={(e) =>
                          setExifDraft((prev) => ({ ...prev, captureDate: e.target.value }))
                        }
                        placeholder="2026-12-07 10:30"
                        className="w-full px-2 py-1 rounded bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-[11px] font-mono-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] text-zinc-500 mb-0.5">Location</label>
                      <input
                        type="text"
                        value={exifDraft.location ?? ''}
                        onChange={(e) =>
                          setExifDraft((prev) => ({ ...prev, location: e.target.value }))
                        }
                        placeholder="City, Studio, GPS"
                        className="w-full px-2 py-1 rounded bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-[11px]"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] text-zinc-500 mb-0.5">Camera Body</label>
                      <input
                        type="text"
                        value={exifDraft.cameraMakeModel ?? ''}
                        onChange={(e) =>
                          setExifDraft((prev) => ({ ...prev, cameraMakeModel: e.target.value }))
                        }
                        placeholder="Sony A7R V"
                        className="w-full px-2 py-1 rounded bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-[11px]"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] text-zinc-500 mb-0.5">Lens</label>
                      <input
                        type="text"
                        value={exifDraft.lens ?? ''}
                        onChange={(e) =>
                          setExifDraft((prev) => ({ ...prev, lens: e.target.value }))
                        }
                        placeholder="FE 85mm f/1.4 GM"
                        className="w-full px-2 py-1 rounded bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-[11px]"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-4 gap-1.5">
                    <div>
                      <label className="block text-[10px] text-zinc-500 mb-0.5">Focal</label>
                      <input
                        type="text"
                        value={exifDraft.focalLength ?? ''}
                        onChange={(e) =>
                          setExifDraft((prev) => ({ ...prev, focalLength: e.target.value }))
                        }
                        placeholder="50mm"
                        className="w-full px-1.5 py-1 rounded bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-[11px] font-mono-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] text-zinc-500 mb-0.5">Aperture</label>
                      <input
                        type="text"
                        value={exifDraft.aperture ?? ''}
                        onChange={(e) =>
                          setExifDraft((prev) => ({ ...prev, aperture: e.target.value }))
                        }
                        placeholder="f/2.0"
                        className="w-full px-1.5 py-1 rounded bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-[11px] font-mono-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] text-zinc-500 mb-0.5">Shutter</label>
                      <input
                        type="text"
                        value={exifDraft.shutterSpeed ?? ''}
                        onChange={(e) =>
                          setExifDraft((prev) => ({ ...prev, shutterSpeed: e.target.value }))
                        }
                        placeholder="1/250s"
                        className="w-full px-1.5 py-1 rounded bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-[11px] font-mono-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] text-zinc-500 mb-0.5">ISO</label>
                      <input
                        type="text"
                        value={exifDraft.iso ?? ''}
                        onChange={(e) =>
                          setExifDraft((prev) => ({ ...prev, iso: e.target.value }))
                        }
                        placeholder="ISO 100"
                        className="w-full px-1.5 py-1 rounded bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-[11px] font-mono-nums"
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Batch File Renaming */}
            <div className="p-3 rounded-xl bg-zinc-50 dark:bg-zinc-800/40 border border-zinc-200 dark:border-zinc-800 space-y-2.5">
              <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={renameConfig.enabled}
                  onChange={(e) =>
                    setRenameConfig((prev) => ({ ...prev, enabled: e.target.checked }))
                  }
                  className="accent-amber-500 rounded"
                />
                <FileText className="w-3.5 h-3.5 text-amber-500" />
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
                            ? 'border-amber-500 bg-amber-500/15 text-amber-500 font-semibold'
                            : 'border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200'
                        }`}
                      >
                        {pat}
                      </button>
                    ))}
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[10px] text-zinc-500 mb-0.5">
                        Naming Pattern
                      </label>
                      <input
                        type="text"
                        value={renameConfig.pattern}
                        onChange={(e) =>
                          setRenameConfig((prev) => ({ ...prev, pattern: e.target.value }))
                        }
                        placeholder="IMG_DATE_INDEX"
                        className="w-full px-2 py-1 rounded bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-[11px] font-mono-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] text-zinc-500 mb-0.5">
                        Custom Prefix
                      </label>
                      <input
                        type="text"
                        value={renameConfig.customPrefix}
                        onChange={(e) =>
                          setRenameConfig((prev) => ({ ...prev, customPrefix: e.target.value }))
                        }
                        placeholder="e.g. STUDIO or TRIP"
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
                    <span className="font-mono-nums text-amber-500">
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

            {/* Output Export Options */}
            <div className="grid grid-cols-2 gap-2.5 pt-1 border-t border-zinc-200 dark:border-zinc-800">
              <div>
                <label className="block text-[11px] text-zinc-500 mb-1">Export Format</label>
                <div className="grid grid-cols-3 gap-1">
                  {(['jpeg', 'png', 'webp'] as const).map((fmt) => (
                    <button
                      key={fmt}
                      type="button"
                      onClick={() => setExportFormat(fmt)}
                      className={`py-1 rounded text-[11px] font-medium uppercase ${
                        exportFormat === fmt
                          ? 'bg-amber-500 text-zinc-950 font-semibold'
                          : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300'
                      }`}
                    >
                      {fmt === 'jpeg' ? 'JPG' : fmt.toUpperCase()}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <div className="flex justify-between text-[11px] text-zinc-500 mb-1">
                  <span>Quality</span>
                  <span className="font-mono-nums">{exportQuality}%</span>
                </div>
                <input
                  type="range"
                  min={60}
                  max={100}
                  value={exportQuality}
                  onChange={(e) => setExportQuality(Number(e.target.value))}
                  className="w-full studio-slider"
                />
              </div>
            </div>

            {/* Live Progress */}
            {isRunning && (
              <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium flex items-center gap-1.5 text-amber-500">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    Processing {progress.done} of {progress.total}
                  </span>
                  <span className="font-mono-nums text-[11px]">
                    {progress.total ? Math.round((progress.done / progress.total) * 100) : 0}%
                  </span>
                </div>
                <div className="w-full h-1.5 rounded-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden">
                  <div
                    className="h-full bg-amber-500 transition-all"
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

        {/* Footer */}
        <div className="px-5 py-3 border-t border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/60 flex items-center justify-between gap-3 shrink-0 flex-wrap">
          <div className="text-xs text-zinc-500">
            {results.length > 0
              ? `${results.length} photo${results.length > 1 ? 's' : ''} ready to download or open in studio`
              : `${selectedIds.length} Gallery photo${selectedIds.length === 1 ? '' : 's'} queued`}
          </div>

          <div className="flex items-center gap-2">
            {results.length > 0 && (
              <>
                <button
                  onClick={() => openBatchProcessedDocuments(results.map((r) => r.document))}
                  className="px-3.5 py-2 rounded-lg bg-zinc-200 dark:bg-zinc-800 hover:bg-zinc-300 dark:hover:bg-zinc-700 text-xs font-medium flex items-center gap-1.5"
                >
                  <Layers className="w-3.5 h-3.5" /> Open All in Studio
                </button>
                <button
                  onClick={handleDownloadAll}
                  className="px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-zinc-950 text-xs font-semibold flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" /> Download All ({results.length})
                </button>
              </>
            )}

            {results.length === 0 && (
              <button
                onClick={handleRunBatch}
                disabled={isRunning || selectedIds.length === 0}
                className="px-5 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-zinc-950 text-xs font-semibold flex items-center gap-1.5 disabled:opacity-50"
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
          accept="image/*"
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
