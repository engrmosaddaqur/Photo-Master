import { useModalEscape } from '../hooks/useModalEscape';
import { useAccessibleDialog } from '../hooks/useAccessibleDialog';
import React, { useEffect, useRef, useState } from 'react';
import { Combine, Layers, Plus, Sparkles, Trash2, Upload, X } from 'lucide-react';
import { useEditor } from '../state/EditorContext';
import { translate } from '../i18n/translations';
import { loadImageElement } from '../services/samplePhotos';
import {
  mergeFocusStackBuffer,
  mergeHdrExposureBuffer,
  stitchPanoramaHorizontalBuffer,
} from '../services/photoshopOps';

type MergeMode = 'hdr' | 'panorama' | 'focus-stack';

interface MergeSourceFrame {
  id: string;
  label: string;
  dataUrl: string;
}

export const MultiPhotoMergeModal: React.FC = () => {
  const {
    multiMergeModalOpen,
    setMultiMergeModalOpen,
    activeDoc,
    documents,
    openDevelopedRawDocument,
    cameraBracketPhotos,
    setCameraBracketPhotos,
    showToast,
    language,
  } = useEditor();
  useModalEscape(multiMergeModalOpen, () => setMultiMergeModalOpen(false));
  const dialogRef = useAccessibleDialog<HTMLDivElement>(multiMergeModalOpen);


  const [mode, setMode] = useState<MergeMode>('hdr');
  const [frames, setFrames] = useState<MergeSourceFrame[]>([]);
  const [overlapPercent, setOverlapPercent] = useState<number>(18);
  const [isMerging, setIsMerging] = useState(false);
  const [mergedPreview, setMergedPreview] = useState<{
    dataUrl: string;
    width: number;
    height: number;
  } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!multiMergeModalOpen) {
      setMergedPreview(null);
      return;
    }
    if (cameraBracketPhotos.length > 0) {
      setMode('hdr');
      setFrames(cameraBracketPhotos);
      setCameraBracketPhotos([]);
      return;
    }
    if (frames.length === 0 && activeDoc) {
      setFrames([
        {
          id: `frame-active-${activeDoc.id}`,
          label: `${activeDoc.name} (Base)`,
          dataUrl: activeDoc.originalDataUrl,
        },
      ]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [multiMergeModalOpen, cameraBracketPhotos]);

  if (!multiMergeModalOpen) return null;

  const handleUploadFrames = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files;
    if (!fileList || fileList.length === 0) return;
    const loaded: MergeSourceFrame[] = [];
    for (const file of Array.from(fileList)) {
      const dataUrl = await new Promise<string>((resolve) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.readAsDataURL(file);
      });
      if (dataUrl) {
        loaded.push({
          id: `up-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          label: file.name,
          dataUrl,
        });
      }
    }
    setFrames((prev) => [...prev, ...loaded]);
    setMergedPreview(null);
    e.target.value = '';
  };

  const handleSynthesizeBracket = async () => {
    if (!activeDoc) return;
    try {
      const img = await loadImageElement(activeDoc.originalDataUrl);
      const maxDim = 640;
      const sc = Math.min(1, maxDim / Math.max(img.width, img.height));
      const w = Math.max(32, Math.round(img.width * sc));
      const h = Math.max(32, Math.round(img.height * sc));
      const makeExposure = (gain: number, label: string): MergeSourceFrame => {
        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        const ctx = c.getContext('2d', { willReadFrequently: true });
        if (ctx) {
          ctx.drawImage(img, 0, 0, w, h);
          const id = ctx.getImageData(0, 0, w, h);
          const d = id.data;
          for (let i = 0; i < d.length; i += 4) {
            d[i] = Math.max(0, Math.min(255, Math.round(d[i] * gain)));
            d[i + 1] = Math.max(0, Math.min(255, Math.round(d[i + 1] * gain)));
            d[i + 2] = Math.max(0, Math.min(255, Math.round(d[i + 2] * gain)));
          }
          ctx.putImageData(id, 0, 0);
        }
        return {
          id: `syn-${Date.now()}-${gain}`,
          label,
          dataUrl: c.toDataURL('image/png'),
        };
      };
      setFrames([
        makeExposure(0.62, `${activeDoc.name} (-1.0 EV)`),
        makeExposure(1.0, `${activeDoc.name} (0.0 EV)`),
        makeExposure(1.42, `${activeDoc.name} (+1.0 EV)`),
      ]);
      setMergedPreview(null);
      showToast('Generated 3-exposure HDR bracket from active photo');
    } catch {
      showToast('Could not synthesize bracket frames');
    }
  };

  const handleRunMerge = async () => {
    if (frames.length < 2) {
      showToast('Add at least 2 photos (or generate an EV bracket) to merge');
      return;
    }
    setIsMerging(true);
    try {
      const imgs = await Promise.all(frames.map((f) => loadImageElement(f.dataUrl)));
      const maxDim = mode === 'panorama' ? 560 : 880;
      const baseW = imgs[0].width;
      const baseH = imgs[0].height;
      const sc = Math.min(1, maxDim / Math.max(baseW, baseH));
      const w = Math.max(32, Math.round(baseW * sc));
      const h = Math.max(32, Math.round(baseH * sc));

      const buffers = imgs.map((im) => {
        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        const ctx = c.getContext('2d', { willReadFrequently: true });
        if (!ctx) return new Uint8ClampedArray(w * h * 4);
        ctx.drawImage(im, 0, 0, w, h);
        return new Uint8ClampedArray(ctx.getImageData(0, 0, w, h).data);
      });

      let outData: Uint8ClampedArray;
      let outW = w;
      let outH = h;

      if (mode === 'hdr') {
        outData = mergeHdrExposureBuffer(buffers, w, h);
      } else if (mode === 'focus-stack') {
        outData = mergeFocusStackBuffer(buffers, w, h);
      } else {
        const stitched = stitchPanoramaHorizontalBuffer(buffers, w, h, overlapPercent / 100);
        outData = stitched.data;
        outW = stitched.width;
        outH = stitched.height;
      }

      const outCanvas = document.createElement('canvas');
      outCanvas.width = outW;
      outCanvas.height = outH;
      const oCtx = outCanvas.getContext('2d');
      if (!oCtx) throw new Error('Canvas 2D unavailable');
      oCtx.putImageData(new ImageData(new Uint8ClampedArray(outData), outW, outH), 0, 0);
      setMergedPreview({
        dataUrl: outCanvas.toDataURL('image/png'),
        width: outW,
        height: outH,
      });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Photo merge failed');
    } finally {
      setIsMerging(false);
    }
  };

  const handleOpenMergedDocument = () => {
    if (!mergedPreview) return;
    const prefix = mode === 'hdr' ? 'HDR' : mode === 'focus-stack' ? 'FocusStack' : 'Panorama';
    openDevelopedRawDocument({
      fileName: `${prefix}-${Date.now()}.png`,
      dataUrl: mergedPreview.dataUrl,
      width: mergedPreview.width,
      height: mergedPreview.height,
    });
    setMultiMergeModalOpen(false);
  };

  return (
    <div
      onClick={() => setMultiMergeModalOpen(false)}
      ref={dialogRef}
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label={translate(language, 'modal.multiMerge')}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-4xl max-h-[90vh] rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 shadow-2xl flex flex-col overflow-hidden text-zinc-900 dark:text-zinc-100"
      >
        <div className="px-5 py-3.5 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-sky-500/15 text-sky-500 flex items-center justify-center">
              <Combine className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-display font-semibold">
                {translate(language, 'modal.multiMerge')}
              </h2>
              <p className="text-[11px] text-zinc-500">
                Combine multiple exposures, focus slices, or wide-field panorama frames
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setMultiMergeModalOpen(false)}
            className="p-1.5 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-500"
            aria-label={translate(language, 'modal.close')}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 min-h-0 grid grid-cols-1 md:grid-cols-12 overflow-hidden">
          <div className="md:col-span-7 bg-zinc-950 flex flex-col items-center justify-center p-4 overflow-auto">
            {mergedPreview ? (
              <div className="text-center space-y-2">
                <img
                  src={mergedPreview.dataUrl}
                  alt="Merged Output Preview"
                  className="max-w-full max-h-[55vh] rounded-lg border border-zinc-800 shadow-xl mx-auto"
                />
                <div className="text-[11px] font-mono-nums text-zinc-400">
                  Merged Output: {mergedPreview.width}×{mergedPreview.height}px
                </div>
              </div>
            ) : (
              <div className="text-center space-y-3 max-w-sm text-zinc-400">
                <Layers className="w-10 h-10 mx-auto text-zinc-600" />
                <div className="text-xs">
                  Add 2 or more source frames on the right and click{' '}
                  <strong className="text-sky-400">Merge Frames</strong> to render a preview.
                </div>
              </div>
            )}
          </div>

          <div className="md:col-span-5 border-t md:border-t-0 md:border-l border-zinc-200 dark:border-zinc-800 p-4 flex flex-col justify-between overflow-y-auto space-y-4 text-xs">
            <div className="space-y-3.5">
              <div>
                <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 mb-1.5">
                  Merge Engine
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      ['hdr', 'HDR Merge'],
                      ['panorama', 'Panorama'],
                      ['focus-stack', 'Focus Stack'],
                    ] as const
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => {
                        setMode(id);
                        setMergedPreview(null);
                      }}
                      className={`py-2 px-1.5 rounded-lg border font-medium text-[11px] ${
                        mode === id
                          ? 'bg-sky-600 text-white border-sky-500 font-semibold'
                          : 'bg-zinc-100 dark:bg-zinc-800 border-zinc-200 dark:border-zinc-700'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              {mode === 'panorama' && (
                <div>
                  <div className="flex justify-between text-[11px] mb-1">
                    <span className="text-zinc-500">Seam Feather Overlap</span>
                    <span className="font-mono-nums text-sky-500">{overlapPercent}%</span>
                  </div>
                  <input
                    type="range"
                    min={8}
                    max={40}
                    value={overlapPercent}
                    onChange={(e) => setOverlapPercent(Number(e.target.value))}
                    className="w-full studio-slider"
                  />
                </div>
              )}

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                    Source Frames ({frames.length})
                  </span>
                  <div className="flex items-center gap-1.5">
                    {activeDoc && (
                      <button
                        type="button"
                        onClick={handleSynthesizeBracket}
                        className="px-2 py-1 rounded bg-zinc-100 dark:bg-zinc-800 hover:bg-sky-500 hover:text-zinc-950 text-[10px] font-medium"
                        title="Create -1EV / 0EV / +1EV bracket from active photo"
                      >
                        Auto EV Bracket
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="px-2 py-1 rounded bg-sky-500/15 hover:bg-sky-500/25 text-sky-500 text-[10px] font-semibold flex items-center gap-1"
                    >
                      <Upload className="w-3 h-3" /> Add Photos
                    </button>
                  </div>
                </div>

                {documents.length > 1 && (
                  <button
                    type="button"
                    onClick={() => {
                      const fromDocs = documents.map((d) => ({
                        id: `doc-${d.id}`,
                        label: d.name,
                        dataUrl: d.originalDataUrl,
                      }));
                      setFrames(fromDocs);
                      setMergedPreview(null);
                    }}
                    className="w-full py-1.5 px-2.5 rounded-lg border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-[11px] flex items-center justify-center gap-1.5"
                  >
                    <Plus className="w-3 h-3" /> Load All {documents.length} Open Tabs
                  </button>
                )}

                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  multiple
                  onChange={handleUploadFrames}
                  className="hidden"
                />

                <div className="space-y-1.5 max-h-44 overflow-y-auto">
                  {frames.map((frame, idx) => (
                    <div
                      key={frame.id}
                      className="flex items-center justify-between gap-2 p-1.5 rounded-lg bg-zinc-100 dark:bg-zinc-800/60 border border-zinc-200 dark:border-zinc-800"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <img
                          src={frame.dataUrl}
                          alt={frame.label}
                          className="w-8 h-8 rounded object-cover shrink-0 bg-zinc-900"
                        />
                        <span className="truncate text-[11px]">
                          {idx + 1}. {frame.label}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setFrames((prev) => prev.filter((f) => f.id !== frame.id));
                          setMergedPreview(null);
                        }}
                        className="p-1 text-zinc-400 hover:text-rose-500"
                        aria-label={`Remove ${frame.label}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="space-y-2 pt-3 border-t border-zinc-200 dark:border-zinc-800">
              <button
                type="button"
                disabled={isMerging || frames.length < 2}
                onClick={handleRunMerge}
                className="w-full py-2 rounded-lg bg-zinc-200 dark:bg-zinc-800 hover:bg-zinc-300 dark:hover:bg-zinc-700 font-semibold flex items-center justify-center gap-1.5 disabled:opacity-45"
              >
                <Sparkles className="w-3.5 h-3.5 text-sky-500" />
                {isMerging ? 'Processing Stack...' : 'Merge Frames'}
              </button>
              <button
                type="button"
                disabled={!mergedPreview}
                onClick={handleOpenMergedDocument}
                className="w-full py-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-white font-semibold disabled:opacity-40"
              >
                Open Merged Photo as Document
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
