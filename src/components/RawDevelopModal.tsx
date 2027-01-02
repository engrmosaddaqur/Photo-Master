import { useModalEscape } from '../hooks/useModalEscape';
import { useAccessibleDialog } from '../hooks/useAccessibleDialog';
import React, { useEffect, useRef, useState } from 'react';
import { Aperture, Check, RotateCcw, Upload, X } from 'lucide-react';
import { useEditor } from '../state/EditorContext';
import { translate } from '../i18n/translations';
import {
  DEFAULT_RAW_DEVELOP_SETTINGS,
  developRawPixels,
  ExtractedRawPayload,
  extractRawFilePreviewAndMetadata,
  RawDevelopSettings,
} from '../services/proFormats';
import { CfaDemosaicKind, LENSFUN_PROFILE_CATALOG } from '../services/rawDecoder';
import { loadImageElement } from '../services/samplePhotos';

export const RawDevelopModal: React.FC = () => {
  const {
    rawDevelopModalOpen,
    setRawDevelopModalOpen,
    pendingRawImport,
    setPendingRawImport,
    openDevelopedRawDocument,
    showToast,
    language,
  } = useEditor();
  useModalEscape(rawDevelopModalOpen, () => setRawDevelopModalOpen(false));
  const dialogRef = useAccessibleDialog<HTMLDivElement>(rawDevelopModalOpen);


  const [settings, setSettings] = useState<RawDevelopSettings>(DEFAULT_RAW_DEVELOP_SETTINGS);
  const [isApplying, setIsApplying] = useState(false);
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const srcCacheRef = useRef<{ width: number; height: number; pixels: Uint8ClampedArray } | null>(null);
  const rawInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!rawDevelopModalOpen || !pendingRawImport) return;
    const initSettings: RawDevelopSettings = {
      ...DEFAULT_RAW_DEVELOP_SETTINGS,
      cfaMode: pendingRawImport.cfaKind ?? 'auto',
      lensfunProfileId: pendingRawImport.matchedLensfunId ?? 'none',
    };
    setSettings(initSettings);
    let cancelled = false;

    (async () => {
      try {
        const img = await loadImageElement(pendingRawImport.previewDataUrl);
        if (cancelled) return;
        const maxDim = 560;
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const pw = Math.max(64, Math.round(img.width * scale));
        const ph = Math.max(64, Math.round(img.height * scale));
        const c = document.createElement('canvas');
        c.width = pw;
        c.height = ph;
        const ctx = c.getContext('2d', { willReadFrequently: true });
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, pw, ph);
        const data = ctx.getImageData(0, 0, pw, ph).data;
        srcCacheRef.current = { width: pw, height: ph, pixels: new Uint8ClampedArray(data) };
        renderPreview(initSettings);
      } catch {
        // Ignore preview decode failures
      }
    })();

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rawDevelopModalOpen, pendingRawImport?.previewDataUrl]);

  const renderPreview = (curSettings: RawDevelopSettings) => {
    const cache = srcCacheRef.current;
    const canvas = previewCanvasRef.current;
    if (!cache || !canvas) return;
    const dev = developRawPixels(cache.pixels, cache.width, cache.height, curSettings);
    canvas.width = cache.width;
    canvas.height = cache.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.putImageData(new ImageData(new Uint8ClampedArray(dev), cache.width, cache.height), 0, 0);
  };

  useEffect(() => {
    if (!rawDevelopModalOpen || !srcCacheRef.current) return;
    renderPreview(settings);
  }, [rawDevelopModalOpen, settings]);

  if (!rawDevelopModalOpen) return null;

  const handleFilePick = async (file: File) => {
    try {
      const buf = await file.arrayBuffer();
      const extracted: ExtractedRawPayload = await extractRawFilePreviewAndMetadata(buf, file.name);
      setPendingRawImport(extracted);
      showToast(`Loaded ${extracted.formatLabel}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to parse RAW file');
    }
  };

  const handleOpenInStudio = async () => {
    if (!pendingRawImport) return;
    setIsApplying(true);
    try {
      const img = await loadImageElement(pendingRawImport.previewDataUrl);
      const maxDim = 2200;
      const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
      const ow = Math.max(64, Math.round(img.width * scale));
      const oh = Math.max(64, Math.round(img.height * scale));
      const c = document.createElement('canvas');
      c.width = ow;
      c.height = oh;
      const ctx = c.getContext('2d', { willReadFrequently: true });
      if (!ctx) return;
      ctx.drawImage(img, 0, 0, ow, oh);
      const src = ctx.getImageData(0, 0, ow, oh).data;
      const dev = developRawPixels(src, ow, oh, settings);
      ctx.putImageData(new ImageData(new Uint8ClampedArray(dev), ow, oh), 0, 0);
      openDevelopedRawDocument({
        fileName: pendingRawImport.fileName,
        dataUrl: c.toDataURL('image/png'),
        width: ow,
        height: oh,
        cameraMakeModel: pendingRawImport.cameraMakeModel,
        rawSettings: settings,
      });
      setRawDevelopModalOpen(false);
    } finally {
      setIsApplying(false);
    }
  };

  return (
    <div
      onClick={() => setRawDevelopModalOpen(false)}
      ref={dialogRef}
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label={translate(language, 'modal.rawDevelop')}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-4xl max-h-[92vh] rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 shadow-2xl overflow-hidden flex flex-col text-zinc-900 dark:text-zinc-100"
      >
        <div className="px-5 py-3.5 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-sky-500/15 text-sky-500 flex items-center justify-center">
              <Aperture className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-display font-semibold">{translate(language, 'modal.rawDevelop')}</h2>
              <p className="text-[11px] text-zinc-500">
                {pendingRawImport
                  ? `${pendingRawImport.fileName} · ${pendingRawImport.cameraMakeModel} · ${pendingRawImport.bitDepthLabel}`
                  : 'Open .DNG, .CR2, .CR3, .NEF, .ARW, .RAF, .ORF, or .RW2 files'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setRawDevelopModalOpen(false)}
            className="p-1.5 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-500"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 min-h-0 grid grid-cols-1 md:grid-cols-12 overflow-hidden">
          <div className="md:col-span-8 bg-zinc-950 flex flex-col items-center justify-center p-4">
            {pendingRawImport ? (
              <canvas
                ref={previewCanvasRef}
                className="max-w-full max-h-[58vh] w-auto h-auto rounded-lg border border-zinc-800 shadow-xl"
              />
            ) : (
              <div className="text-center space-y-3 p-6">
                <Aperture className="w-10 h-10 text-sky-500 mx-auto opacity-80" />
                <div className="text-sm font-medium text-zinc-200">
                  Import a Camera RAW Negative (.dng, .cr2, .cr3, .nef, .arw, .raf)
                </div>
                <button
                  type="button"
                  onClick={() => rawInputRef.current?.click()}
                  className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <Upload className="w-3.5 h-3.5" /> Choose RAW File
                </button>
              </div>
            )}
          </div>

          <div className="md:col-span-4 border-t md:border-t-0 md:border-l border-zinc-200 dark:border-zinc-800 p-4 flex flex-col justify-between overflow-y-auto space-y-4 text-xs">
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                  Linear RAW Controls
                </span>
                <button
                  type="button"
                  onClick={() => setSettings(DEFAULT_RAW_DEVELOP_SETTINGS)}
                  className="text-[11px] text-zinc-500 hover:text-sky-500 flex items-center gap-1"
                >
                  <RotateCcw className="w-3 h-3" /> Reset
                </button>
              </div>

              {(
                [
                  ['Exposure (EV)', 'exposureEv', -3, 3, 0.1, 'EV'],
                  ['White Balance', 'temperatureK', 2800, 8500, 50, 'K'],
                  ['Tint', 'tint', -50, 50, 1, ''],
                  ['Highlights', 'highlights', -100, 100, 1, ''],
                  ['Shadows', 'shadows', -100, 100, 1, ''],
                  ['Blacks', 'blacks', -100, 100, 1, ''],
                  ['Clarity', 'clarity', 0, 100, 1, ''],
                ] as const
              ).map(([label, key, min, max, step, unit]) => (
                <label key={key} className="block space-y-1">
                  <div className="flex justify-between text-[11px]">
                    <span className="text-zinc-600 dark:text-zinc-300">{label}</span>
                    <span className="font-mono-nums text-sky-500 font-semibold">
                      {key === 'exposureEv' && settings[key] > 0 ? `+${settings[key]}` : settings[key]}
                      {unit}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={min}
                    max={max}
                    step={step}
                    value={settings[key]}
                    onChange={(e) =>
                      setSettings((prev) => ({ ...prev, [key]: Number(e.target.value) }))
                    }
                    className="w-full studio-slider"
                  />
                </label>
              ))}

              <div className="pt-2 border-t border-zinc-200 dark:border-zinc-800 space-y-2">
                <label className="block space-y-1">
                  <span className="text-[11px] text-zinc-500">Sensor CFA Demosaic Matrix</span>
                  <select
                    aria-label="Sensor CFA Demosaic Matrix"
                    value={settings.cfaMode ?? 'auto'}
                    onChange={(e) =>
                      setSettings((prev) => ({
                        ...prev,
                        cfaMode: e.target.value as 'auto' | CfaDemosaicKind,
                      }))
                    }
                    className="w-full px-2 py-1.5 rounded-lg bg-zinc-100 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-[11px]"
                  >
                    <option value="auto">Auto (IFD / File Hint)</option>
                    <option value="bayer-rggb">Bayer RGGB (Malvar 5×5)</option>
                    <option value="bayer-bggr">Bayer BGGR</option>
                    <option value="xtrans-6x6">Fujifilm X-Trans 6×6</option>
                  </select>
                </label>
                <label className="block space-y-1">
                  <span className="text-[11px] text-zinc-500">
                    Lensfun Optical Profile {pendingRawImport?.lensModel ? `(${pendingRawImport.lensModel})` : ''}
                  </span>
                  <select
                    aria-label="Lensfun Optical Profile"
                    value={settings.lensfunProfileId ?? 'none'}
                    onChange={(e) =>
                      setSettings((prev) => ({ ...prev, lensfunProfileId: e.target.value }))
                    }
                    className="w-full px-2 py-1.5 rounded-lg bg-zinc-100 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-[11px]"
                  >
                    <option value="none">Disabled (Unaltered Geometry)</option>
                    {LENSFUN_PROFILE_CATALOG.map((prof) => (
                      <option key={prof.id} value={prof.id}>
                        {prof.label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <button
                type="button"
                onClick={() => rawInputRef.current?.click()}
                className="w-full py-1.5 px-3 rounded-lg border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-[11px] font-medium flex items-center justify-center gap-1.5"
              >
                <Upload className="w-3.5 h-3.5" /> Load Another RAW Negative
              </button>
            </div>

            <div className="flex items-center gap-2 pt-3 border-t border-zinc-200 dark:border-zinc-800">
              <button
                type="button"
                onClick={() => setRawDevelopModalOpen(false)}
                className="flex-1 py-2 rounded-lg bg-zinc-200 dark:bg-zinc-800 text-xs font-medium"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!pendingRawImport || isApplying}
                onClick={handleOpenInStudio}
                className="flex-1 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold flex items-center justify-center gap-1.5 disabled:opacity-45"
              >
                <Check className="w-3.5 h-3.5" />
                {isApplying ? 'Developing...' : 'Open Image'}
              </button>
            </div>
          </div>
        </div>
      </div>

      <input
        ref={rawInputRef}
        type="file"
        accept=".dng,.cr2,.cr3,.nef,.arw,.raf,.orf,.rw2,.srw,.pef"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void handleFilePick(f);
          e.target.value = '';
        }}
        className="hidden"
      />
    </div>
  );
};
