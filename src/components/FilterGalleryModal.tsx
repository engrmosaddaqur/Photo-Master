import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useModalEscape } from '../hooks/useModalEscape';
import { useAccessibleDialog } from '../hooks/useAccessibleDialog';
import {
  Check,
  Download,
  RotateCcw,
  Search,
  Sparkles,
  SplitSquareHorizontal,
  Upload,
  X,
} from 'lucide-react';
import { useEditor } from '../state/EditorContext';
import { translate } from '../i18n/translations';
import {
  DEFAULT_KERNEL_3X3,
  FILTER_CATALOG,
  FILTER_CATEGORIES,
  FilterCategory,
  FilterId,
  FilterNodeConfig,
  getDefaultFilterConfig,
  parseFilterPresetJson,
  runFilterPipeline,
  serializeFilterPresetJson,
} from '../services/filterPipeline';
import { loadImageElement } from '../services/samplePhotos';
import { triggerBlobDownload } from '../export/exporter';
import { SmartFilterKind } from '../types/editor';

type PreviewMode = 'split' | 'side-by-side' | 'after' | 'before';

export const FilterGalleryModal: React.FC<{
  open: boolean;
  onClose: () => void;
}> = ({ open, onClose }) => {
  const { activeDoc, addLayer, updateLayerProps, showToast, language } = useEditor();
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<'All' | FilterCategory>('All');
  const [config, setConfig] = useState<FilterNodeConfig>(() => getDefaultFilterConfig('gaussian-blur'));
  const [previewMode, setPreviewMode] = useState<PreviewMode>('split');
  const [splitPct, setSplitPct] = useState(50);
  const [renderMs, setRenderMs] = useState<number>(0);

  const srcCacheRef = useRef<{ w: number; h: number; data: Uint8ClampedArray } | null>(null);
  const beforeCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const afterCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const jsonInputRef = useRef<HTMLInputElement | null>(null);

  const activeEntry = useMemo(
    () => FILTER_CATALOG.find((f) => f.id === config.filterId) ?? FILTER_CATALOG[0],
    [config.filterId]
  );

  const filteredCatalog = useMemo(() => {
    const q = search.trim().toLowerCase();
    return FILTER_CATALOG.filter((f) => {
      if (category !== 'All' && f.category !== category) return false;
      if (!q) return true;
      return (
        f.name.toLowerCase().includes(q) ||
        f.category.toLowerCase().includes(q) ||
        f.algorithmNote.toLowerCase().includes(q)
      );
    });
  }, [search, category]);

  useModalEscape(open, onClose);
  const dialogRef = useAccessibleDialog<HTMLDivElement>(open);

  useEffect(() => {
    if (!open || !activeDoc) return;
    let cancelled = false;
    (async () => {
      try {
        const baseLayer = activeDoc.layers.find((l) => l.type === 'image' && l.visible);
        const srcUrl = baseLayer?.rasterDataUrl ?? activeDoc.originalDataUrl;
        const img = await loadImageElement(srcUrl);
        if (cancelled) return;
        const maxDim = 360;
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const w = Math.max(32, Math.round(img.width * scale));
        const h = Math.max(32, Math.round(img.height * scale));
        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        const ctx = c.getContext('2d', { willReadFrequently: true });
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, w, h);
        const px = new Uint8ClampedArray(ctx.getImageData(0, 0, w, h).data);
        srcCacheRef.current = { w, h, data: px };

        const bc = beforeCanvasRef.current;
        if (bc) {
          bc.width = w;
          bc.height = h;
          bc.getContext('2d')?.putImageData(new ImageData(new Uint8ClampedArray(px), w, h), 0, 0);
        }
        drawFilteredPreview(config);
      } catch {
        // Ignore preview load errors in headless tests
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, activeDoc?.id]);

  const drawFilteredPreview = (cfg: FilterNodeConfig) => {
    const cache = srcCacheRef.current;
    const ac = afterCanvasRef.current;
    if (!cache || !ac) return;
    const t0 = performance.now();
    const out = runFilterPipeline(cache.data, cache.w, cache.h, cfg);
    setRenderMs(Number((performance.now() - t0).toFixed(1)));
    ac.width = cache.w;
    ac.height = cache.h;
    ac.getContext('2d')?.putImageData(new ImageData(new Uint8ClampedArray(out), cache.w, cache.h), 0, 0);
  };

  useEffect(() => {
    if (!open || !srcCacheRef.current) return;
    drawFilteredPreview(config);
  }, [open, config]);

  if (!open || !activeDoc) return null;

  const selectFilter = (id: FilterId) => {
    setConfig(getDefaultFilterConfig(id));
  };

  const handleApplyLayer = async () => {
    try {
      const baseLayer = activeDoc.layers.find((l) => l.type === 'image' && l.visible);
      const srcUrl = baseLayer?.rasterDataUrl ?? activeDoc.originalDataUrl;
      const img = await loadImageElement(srcUrl);
      const maxDim = 960;
      const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
      const w = Math.max(32, Math.round(img.width * scale));
      const h = Math.max(32, Math.round(img.height * scale));
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const ctx = c.getContext('2d', { willReadFrequently: true });
      if (!ctx) return;
      ctx.drawImage(img, 0, 0, w, h);
      const out = runFilterPipeline(ctx.getImageData(0, 0, w, h).data, w, h, config);
      ctx.putImageData(new ImageData(new Uint8ClampedArray(out), w, h), 0, 0);
      addLayer('image', {
        name: `Filter: ${activeEntry.name}`,
        rasterDataUrl: c.toDataURL('image/png'),
        opacity: 100,
      });
      showToast(`Applied ${activeEntry.name} as non-destructive layer`);
      onClose();
    } catch {
      showToast('Unable to apply filter to this layer');
    }
  };

  const handleAttachSmartFilter = () => {
    const sel = activeDoc.layers.find((l) => l.id === activeDoc.selectedLayerId);
    if (!sel) return;
    const kindMap: Partial<Record<FilterId, SmartFilterKind>> = {
      'gaussian-blur': 'gaussian-blur',
      'unsharp-mask': 'unsharp-mask',
      'smart-sharpen': 'unsharp-mask',
      'high-pass': 'high-pass',
      'reduce-noise': 'denoise',
      'radial-blur': 'radial-blur',
      'oil-paint': 'oil-paint',
    };
    updateLayerProps(sel.id, {
      smartFilters: [
        ...(sel.smartFilters ?? []),
        {
          id: `sf-${Date.now()}-${Math.floor(Math.random() * 999)}`,
          kind: kindMap[config.filterId] ?? 'gaussian-blur',
          name: activeEntry.name,
          enabled: true,
          amount: config.opacity,
          radius: config.params.radius ?? 3,
        },
      ],
    });
    showToast(`Attached "${activeEntry.name}" to Smart Filter stack`);
  };

  return (
    <div
      ref={dialogRef}
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-3"
      role="dialog"
      aria-modal="true"
      aria-label={translate(language, 'modal.filterGallery')}
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-6xl h-[88vh] rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 shadow-2xl overflow-hidden flex flex-col text-zinc-900 dark:text-zinc-100"
      >
        <div className="px-4 py-3 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-sky-400" />
            <div>
              <h2 className="text-sm font-display font-semibold">{translate(language, 'modal.filterGallery')}</h2>
              <p className="text-[10px] text-zinc-500">
                Input Buffer → {config.linearRgb ? 'Linear RGB' : 'sRGB'} → {activeEntry.name} ({activeEntry.category}) → Output · {renderMs} ms
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setConfig((prev) => ({ ...prev, linearRgb: !prev.linearRgb }))}
              className={`px-2 py-1 rounded-md text-[10px] font-semibold border ${
                config.linearRgb
                  ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-400'
                  : 'border-zinc-600 text-zinc-400'
              }`}
            >
              {config.linearRgb ? 'Linear RGB ON' : 'sRGB Mode'}
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label={translate(language, 'modal.close')}
              className="p-1.5 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-500"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 overflow-hidden">
          {/* Left: Searchable Command Palette */}
          <div className="lg:col-span-3 border-r border-zinc-200 dark:border-zinc-800 flex flex-col min-h-0">
            <div className="p-2.5 border-b border-zinc-200 dark:border-zinc-800 space-y-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-2.5 top-2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search 31 filters..."
                  className="w-full pl-8 pr-2.5 py-1.5 rounded-lg bg-zinc-100 dark:bg-zinc-800 text-xs focus:outline-none focus:ring-1 focus:ring-sky-500"
                />
              </div>
              <div className="flex flex-wrap gap-1">
                {(['All', ...FILTER_CATEGORIES] as const).map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategory(cat)}
                    className={`px-2 py-0.5 rounded text-[10px] font-medium ${
                      category === cat
                        ? 'bg-sky-500 text-zinc-950 font-semibold'
                        : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-500 hover:text-zinc-200'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex-1 overflow-y-auto divide-y divide-zinc-200/60 dark:divide-zinc-800/60">
              {filteredCatalog.map((entry) => (
                <button
                  key={entry.id}
                  type="button"
                  onClick={() => selectFilter(entry.id)}
                  className={`w-full px-3 py-2 text-left transition-colors ${
                    config.filterId === entry.id
                      ? 'bg-sky-500/15 border-l-2 border-sky-500'
                      : 'hover:bg-zinc-100 dark:hover:bg-zinc-800/60'
                  }`}
                >
                  <div className="text-xs font-semibold flex items-center justify-between">
                    <span>{entry.name}</span>
                    <span className="text-[9px] uppercase text-zinc-500">{entry.category}</span>
                  </div>
                  <div className="text-[10px] text-zinc-500 truncate">{entry.algorithmNote}</div>
                </button>
              ))}
            </div>
          </div>

          {/* Center: Live Split Preview */}
          <div className="lg:col-span-6 bg-zinc-950 flex flex-col min-h-0">
            <div className="px-3 py-2 border-b border-zinc-800 flex items-center justify-between gap-2 text-[11px]">
              <div className="flex items-center gap-1">
                <SplitSquareHorizontal className="w-3.5 h-3.5 text-sky-400 mr-1" />
                {(['split', 'side-by-side', 'after', 'before'] as PreviewMode[]).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setPreviewMode(m)}
                    className={`px-2 py-0.5 rounded capitalize ${
                      previewMode === m ? 'bg-sky-500 text-zinc-950 font-semibold' : 'bg-zinc-800 text-zinc-300'
                    }`}
                  >
                    {m.replace('-', ' ')}
                  </button>
                ))}
              </div>
              {previewMode === 'split' && (
                <label className="flex items-center gap-1.5 text-[10px] text-zinc-400">
                  <span>Split</span>
                  <input
                    type="range"
                    min={5}
                    max={95}
                    value={splitPct}
                    onChange={(e) => setSplitPct(Number(e.target.value))}
                    className="w-24 accent-sky-400"
                  />
                </label>
              )}
            </div>
            <div className="flex-1 flex items-center justify-center p-4 overflow-hidden">
              {previewMode === 'side-by-side' ? (
                <div className="grid grid-cols-2 gap-3 w-full max-w-xl">
                  <div className="text-center space-y-1">
                    <span className="text-[10px] uppercase text-zinc-400">Before</span>
                    <canvas ref={beforeCanvasRef} className="w-full h-auto rounded-lg border border-zinc-800" />
                  </div>
                  <div className="text-center space-y-1">
                    <span className="text-[10px] uppercase text-sky-400">After</span>
                    <canvas ref={afterCanvasRef} className="w-full h-auto rounded-lg border border-sky-500/40" />
                  </div>
                </div>
              ) : (
                <div className="relative max-w-full max-h-full inline-block rounded-lg overflow-hidden border border-zinc-800 shadow-2xl">
                  <canvas
                    ref={afterCanvasRef}
                    className={`max-w-full max-h-[60vh] w-auto h-auto block ${previewMode === 'before' ? 'opacity-0' : ''}`}
                  />
                  <canvas
                    ref={beforeCanvasRef}
                    style={
                      previewMode === 'split'
                        ? { clipPath: `inset(0 ${100 - splitPct}% 0 0)` }
                        : previewMode === 'after'
                          ? { opacity: 0 }
                          : undefined
                    }
                    className="absolute inset-0 w-full h-full object-contain pointer-events-none"
                  />
                  {previewMode === 'split' && (
                    <div
                      style={{ left: `${splitPct}%` }}
                      className="absolute top-0 bottom-0 w-0.5 bg-sky-400 shadow-[0_0_8px_rgba(56,189,248,0.8)] pointer-events-none"
                    />
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Right: Parameters & JSON Preset Controls */}
          <div className="lg:col-span-3 border-l border-zinc-200 dark:border-zinc-800 p-4 flex flex-col justify-between overflow-y-auto space-y-4 text-xs">
            <div className="space-y-3">
              <div>
                <div className="text-sm font-semibold">{activeEntry.name}</div>
                <p className="text-[11px] text-zinc-500">{activeEntry.algorithmNote}</p>
              </div>

              {activeEntry.params.map((ps) => (
                <label key={ps.key} className="block space-y-1">
                  <div className="flex justify-between text-[11px]">
                    <span className="text-zinc-600 dark:text-zinc-300">{ps.label}</span>
                    <span className="font-mono-nums text-sky-400 font-semibold">
                      {config.params[ps.key] ?? ps.defaultValue}
                      {ps.unit ?? ''}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={ps.min}
                    max={ps.max}
                    step={ps.step}
                    value={config.params[ps.key] ?? ps.defaultValue}
                    onChange={(e) =>
                      setConfig((prev) => ({
                        ...prev,
                        params: { ...prev.params, [ps.key]: Number(e.target.value) },
                      }))
                    }
                    className="w-full studio-slider"
                  />
                </label>
              ))}

              {config.filterId === 'custom-convolution' && (
                <div className="space-y-1.5 pt-2 border-t border-zinc-200 dark:border-zinc-800">
                  <div className="text-[10px] font-semibold uppercase text-zinc-500">
                    3×3 Convolution Kernel
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(config.kernel3x3 ?? DEFAULT_KERNEL_3X3).map((val, idx) => (
                      <input
                        key={idx}
                        type="number"
                        value={val}
                        onChange={(e) => {
                          const next = [...(config.kernel3x3 ?? DEFAULT_KERNEL_3X3)];
                          next[idx] = Number(e.target.value);
                          setConfig((prev) => ({ ...prev, kernel3x3: next }));
                        }}
                        className="w-full px-1.5 py-1 rounded bg-zinc-100 dark:bg-zinc-800 border border-zinc-300 dark:border-zinc-700 text-center font-mono text-[11px]"
                      />
                    ))}
                  </div>
                </div>
              )}

              <div className="pt-2 border-t border-zinc-200 dark:border-zinc-800">
                <label className="block space-y-1">
                  <div className="flex justify-between text-[11px]">
                    <span className="text-zinc-500">Filter Opacity</span>
                    <span className="font-mono-nums text-sky-400 font-semibold">{config.opacity}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={config.opacity}
                    onChange={(e) => setConfig((prev) => ({ ...prev, opacity: Number(e.target.value) }))}
                    className="w-full studio-slider"
                  />
                </label>
              </div>

              <div className="flex gap-1.5 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    triggerBlobDownload(
                      new Blob([serializeFilterPresetJson(config)], { type: 'application/json' }),
                      `${config.filterId}-preset.json`
                    );
                    showToast(`Exported ${activeEntry.name} preset JSON`);
                  }}
                  className="flex-1 py-1.5 rounded-lg border border-zinc-300 dark:border-zinc-700 hover:border-sky-500 text-[10px] flex items-center justify-center gap-1"
                >
                  <Download className="w-3 h-3" /> Save JSON
                </button>
                <button
                  type="button"
                  onClick={() => jsonInputRef.current?.click()}
                  className="flex-1 py-1.5 rounded-lg border border-zinc-300 dark:border-zinc-700 hover:border-sky-500 text-[10px] flex items-center justify-center gap-1"
                >
                  <Upload className="w-3 h-3" /> Load JSON
                </button>
                <input
                  ref={jsonInputRef}
                  type="file"
                  accept=".json"
                  className="hidden"
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    e.target.value = '';
                    if (!f) return;
                    try {
                      const next = parseFilterPresetJson(await f.text());
                      setConfig(next);
                      showToast(`Loaded filter preset "${next.filterId}"`);
                    } catch (err) {
                      showToast(err instanceof Error ? err.message : 'Invalid filter JSON');
                    }
                  }}
                />
              </div>
            </div>

            <div className="space-y-2 pt-3 border-t border-zinc-200 dark:border-zinc-800">
              <button
                type="button"
                onClick={() => setConfig(getDefaultFilterConfig(config.filterId))}
                className="w-full py-1.5 rounded-lg border border-zinc-300 dark:border-zinc-700 text-[11px] flex items-center justify-center gap-1 hover:border-sky-500"
              >
                <RotateCcw className="w-3 h-3" /> Reset Parameters
              </button>
              <button
                type="button"
                onClick={handleAttachSmartFilter}
                className="w-full py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-100 text-[11px] font-medium"
              >
                Attach to Smart Filter Stack
              </button>
              <button
                type="button"
                onClick={() => void handleApplyLayer()}
                className="w-full py-2 rounded-lg bg-sky-500 hover:bg-sky-400 text-zinc-950 text-[11px] font-semibold flex items-center justify-center gap-1"
              >
                <Check className="w-3.5 h-3.5" /> Apply as New Layer
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
