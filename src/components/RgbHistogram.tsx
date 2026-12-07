import React, { useEffect, useState } from 'react';
import { BarChart3, ChevronDown, ChevronUp } from 'lucide-react';
import { useEditor } from '../state/EditorContext';
import { renderDocumentToCanvas } from '../layers/compositor';

export interface RgbHistogramData {
  r: Uint32Array;
  g: Uint32Array;
  b: Uint32Array;
  luma: Uint32Array;
  maxCount: number;
  meanR: number;
  meanG: number;
  meanB: number;
  meanLuma: number;
  shadowClipPct: number;
  highlightClipPct: number;
}

/**
 * Computes 256-bin R, G, B, and Luminance distributions + clipping percentages from an RGBA pixel buffer.
 */
export function computeRgbHistogram(pixels: Uint8ClampedArray): RgbHistogramData {
  const r = new Uint32Array(256);
  const g = new Uint32Array(256);
  const b = new Uint32Array(256);
  const luma = new Uint32Array(256);

  let count = 0;
  let sumR = 0;
  let sumG = 0;
  let sumB = 0;
  let sumLuma = 0;
  let shadowClip = 0;
  let highlightClip = 0;

  for (let i = 0; i < pixels.length; i += 4) {
    if (pixels[i + 3] < 16) continue;
    const pr = pixels[i];
    const pg = pixels[i + 1];
    const pb = pixels[i + 2];
    const pl = Math.min(255, Math.max(0, Math.round(0.299 * pr + 0.587 * pg + 0.114 * pb)));

    r[pr]++;
    g[pg]++;
    b[pb]++;
    luma[pl]++;

    sumR += pr;
    sumG += pg;
    sumB += pb;
    sumLuma += pl;
    if (pl <= 4) shadowClip++;
    if (pl >= 251) highlightClip++;
    count++;
  }

  let maxCount = 1;
  // Ignore extreme 0 and 255 spikes slightly so midtone curves remain readable
  for (let bin = 2; bin < 254; bin++) {
    if (r[bin] > maxCount) maxCount = r[bin];
    if (g[bin] > maxCount) maxCount = g[bin];
    if (b[bin] > maxCount) maxCount = b[bin];
    if (luma[bin] > maxCount) maxCount = luma[bin];
  }

  const safeN = Math.max(1, count);
  return {
    r,
    g,
    b,
    luma,
    maxCount,
    meanR: Math.round(sumR / safeN),
    meanG: Math.round(sumG / safeN),
    meanB: Math.round(sumB / safeN),
    meanLuma: Math.round(sumLuma / safeN),
    shadowClipPct: Number(((shadowClip / safeN) * 100).toFixed(1)),
    highlightClipPct: Number(((highlightClip / safeN) * 100).toFixed(1)),
  };
}

function binsToSvgAreaPath(bins: Uint32Array, maxCount: number, width: number, height: number): string {
  // Group into 64 smooth buckets for crisp rendering
  const buckets = 64;
  const step = 256 / buckets;
  const pts: string[] = [`0,${height}`];

  for (let k = 0; k < buckets; k++) {
    const start = Math.floor(k * step);
    const end = Math.floor((k + 1) * step);
    let sum = 0;
    for (let j = start; j < end; j++) {
      sum += bins[j];
    }
    const avg = sum / Math.max(1, end - start);
    const norm = Math.min(1, avg / Math.max(1, maxCount));
    const x = ((k + 0.5) / buckets) * width;
    const y = height - norm * (height - 4);
    pts.push(`${x.toFixed(1)},${y.toFixed(1)}`);
  }

  pts.push(`${width},${height}`);
  return `M ${pts.join(' L ')} Z`;
}

export const RgbHistogram: React.FC = () => {
  const { activeDoc, activePreset } = useEditor();
  const [collapsed, setCollapsed] = useState(false);
  const [hist, setHist] = useState<RgbHistogramData | null>(null);

  useEffect(() => {
    if (!activeDoc || collapsed) return;
    let cancelled = false;

    const timer = window.setTimeout(async () => {
      try {
        const c = document.createElement('canvas');
        await renderDocumentToCanvas(c, {
          originalDataUrl: activeDoc.originalDataUrl,
          width: activeDoc.width,
          height: activeDoc.height,
          activePreset,
          presetIntensity: activeDoc.presetIntensity,
          manualAdjustments: activeDoc.manualAdjustments,
          layers: activeDoc.layers,
          crop: activeDoc.crop,
          maxPreviewDim: 220,
          applyEdits: true,
        });
        if (cancelled) return;
        const ctx = c.getContext('2d');
        if (!ctx) return;
        const imgData = ctx.getImageData(0, 0, c.width, c.height);
        setHist(computeRgbHistogram(imgData.data));
      } catch {
        // Ignore transient render errors
      }
    }, 60);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [
    activeDoc,
    activeDoc?.originalDataUrl,
    activeDoc?.activePresetId,
    activeDoc?.presetIntensity,
    activeDoc?.manualAdjustments,
    activeDoc?.layers,
    activeDoc?.crop,
    activePreset,
    collapsed,
  ]);

  if (!activeDoc) return null;

  const svgW = 280;
  const svgH = 74;

  return (
    <div className="border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-[#111115] shrink-0">
      <button
        type="button"
        onClick={() => setCollapsed((v) => !v)}
        className="w-full px-3 py-1.5 flex items-center justify-between text-[11px] text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800/50 transition-colors"
      >
        <span className="flex items-center gap-1.5 font-semibold">
          <BarChart3 className="w-3.5 h-3.5 text-amber-500" />
          RGB Histogram
        </span>
        <span className="flex items-center gap-2 font-mono-nums text-[10px] text-zinc-500">
          {hist && <span>L:{hist.meanLuma}</span>}
          {collapsed ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
        </span>
      </button>

      {!collapsed && (
        <div className="px-3 pb-2.5 space-y-1.5">
          <div className="relative rounded-lg bg-zinc-950 border border-zinc-800 overflow-hidden h-[76px]">
            {/* Grid quarter guides */}
            <div className="absolute inset-0 grid grid-cols-4 pointer-events-none">
              <div className="border-r border-zinc-800/70" />
              <div className="border-r border-zinc-800/70" />
              <div className="border-r border-zinc-800/70" />
              <div />
            </div>

            {hist && (
              <svg
                viewBox={`0 0 ${svgW} ${svgH}`}
                preserveAspectRatio="none"
                className="w-full h-full block"
              >
                <path
                  d={binsToSvgAreaPath(hist.luma, hist.maxCount, svgW, svgH)}
                  fill="rgba(228,228,231,0.16)"
                  stroke="rgba(228,228,231,0.45)"
                  strokeWidth="1"
                />
                <path
                  d={binsToSvgAreaPath(hist.r, hist.maxCount, svgW, svgH)}
                  fill="rgba(239,68,68,0.28)"
                  stroke="rgba(239,68,68,0.85)"
                  strokeWidth="1.1"
                />
                <path
                  d={binsToSvgAreaPath(hist.g, hist.maxCount, svgW, svgH)}
                  fill="rgba(34,197,94,0.25)"
                  stroke="rgba(34,197,94,0.85)"
                  strokeWidth="1.1"
                />
                <path
                  d={binsToSvgAreaPath(hist.b, hist.maxCount, svgW, svgH)}
                  fill="rgba(59,130,246,0.26)"
                  stroke="rgba(59,130,246,0.85)"
                  strokeWidth="1.1"
                />
              </svg>
            )}
          </div>

          {hist && (
            <div className="flex items-center justify-between text-[10px] font-mono-nums text-zinc-500">
              <div className="flex items-center gap-2">
                <span className="text-rose-400">R {hist.meanR}</span>
                <span className="text-emerald-400">G {hist.meanG}</span>
                <span className="text-sky-400">B {hist.meanB}</span>
              </div>
              <div className="flex items-center gap-2">
                <span className={hist.shadowClipPct > 5 ? 'text-amber-500 font-semibold' : ''}>
                  Shd {hist.shadowClipPct}%
                </span>
                <span className={hist.highlightClipPct > 3 ? 'text-rose-400 font-semibold' : ''}>
                  Hi {hist.highlightClipPct}%
                </span>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
