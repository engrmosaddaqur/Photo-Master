import React, { useEffect, useState } from 'react';
import { BarChart3, ChevronDown, ChevronUp } from 'lucide-react';
import { useEditor } from '../state/EditorContext';
import { renderDocumentToCanvas } from '../layers/compositor';
import { computeWaveformAndParade, WaveformParadeData } from '../services/pixelTools';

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

type ScopeMode = 'hist' | 'waveform' | 'parade';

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

function renderScopeTraceRects(
  grid: Uint16Array,
  cols: number,
  rows: number,
  maxVal: number,
  xOffset: number,
  sectionWidth: number,
  svgH: number,
  rgbStr: string
) {
  const rects: React.ReactNode[] = [];
  const cellW = sectionWidth / cols;
  const cellH = svgH / rows;
  const safeMax = Math.max(1, maxVal);
  for (let row = 0; row < rows; row += 2) {
    for (let col = 0; col < cols; col += 2) {
      const v =
        grid[row * cols + col] +
        (col + 1 < cols ? grid[row * cols + col + 1] : 0) +
        (row + 1 < rows ? grid[(row + 1) * cols + col] : 0);
      if (v <= 0) continue;
      const alpha = Math.min(0.95, Math.max(0.18, Math.sqrt(v / (safeMax * 1.4))));
      rects.push(
        <rect
          key={`${xOffset}-${row}-${col}`}
          x={(xOffset + col * cellW).toFixed(1)}
          y={(row * cellH).toFixed(1)}
          width={(cellW * 2.1).toFixed(1)}
          height={(cellH * 2.1).toFixed(1)}
          fill={`rgba(${rgbStr},${alpha.toFixed(2)})`}
        />
      );
    }
  }
  return rects;
}

export const RgbHistogram: React.FC = () => {
  const { activeDoc, activePreset, proofProfile } = useEditor();
  const [collapsed, setCollapsed] = useState(false);
  const [scopeMode, setScopeMode] = useState<ScopeMode>('hist');
  const [hist, setHist] = useState<RgbHistogramData | null>(null);
  const [scopeData, setScopeData] = useState<WaveformParadeData | null>(null);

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
          transform: activeDoc.transform,
          proofProfile,
          maxPreviewDim: 220,
          applyEdits: true,
        });
        if (cancelled) return;
        const ctx = c.getContext('2d');
        if (!ctx) return;
        const imgData = ctx.getImageData(0, 0, c.width, c.height);
        setHist(computeRgbHistogram(imgData.data));
        setScopeData(computeWaveformAndParade(imgData.data, c.width, c.height, 96, 64));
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
    activeDoc?.transform,
    activePreset,
    proofProfile,
    collapsed,
  ]);

  if (!activeDoc) return null;

  const svgW = 280;
  const svgH = 74;

  return (
    <div className="border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-[#111115] shrink-0">
      <div className="px-3 py-1.5 flex items-center justify-between text-[11px] text-zinc-600 dark:text-zinc-300">
        <button
          type="button"
          onClick={() => setCollapsed((v) => !v)}
          className="flex items-center gap-1.5 font-semibold hover:text-amber-500 transition-colors"
        >
          <BarChart3 className="w-3.5 h-3.5 text-amber-500" />
          <span>{scopeMode === 'hist' ? 'RGB Histogram' : scopeMode === 'waveform' ? 'Luma Waveform' : 'RGB Parade'}</span>
          {collapsed ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
        </button>

        <div className="flex items-center gap-1">
          {!collapsed && (
            <div className="flex rounded bg-zinc-200/80 dark:bg-zinc-900 p-0.5 text-[9px] font-semibold">
              {([
                ['hist', 'Hist'],
                ['waveform', 'Wave'],
                ['parade', 'Parade'],
              ] as Array<[ScopeMode, string]>).map(([mode, label]) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setScopeMode(mode)}
                  className={`px-1.5 py-0.5 rounded transition-colors ${
                    scopeMode === mode
                      ? 'bg-amber-500 text-zinc-950'
                      : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          )}
          {hist && (
            <span className="font-mono-nums text-[10px] text-zinc-500 pl-1">
              L:{hist.meanLuma}
            </span>
          )}
        </div>
      </div>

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

            {scopeMode === 'hist' && hist && (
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

            {scopeMode === 'waveform' && scopeData && (
              <svg
                viewBox={`0 0 ${svgW} ${svgH}`}
                preserveAspectRatio="none"
                aria-label="Luma Waveform Scope"
                className="w-full h-full block"
              >
                {renderScopeTraceRects(
                  scopeData.lumaBins,
                  scopeData.cols,
                  scopeData.rows,
                  scopeData.maxLuma,
                  0,
                  svgW,
                  svgH,
                  '226,232,240'
                )}
              </svg>
            )}

            {scopeMode === 'parade' && scopeData && (
              <svg
                viewBox={`0 0 ${svgW} ${svgH}`}
                preserveAspectRatio="none"
                aria-label="RGB Parade Scope"
                className="w-full h-full block"
              >
                {renderScopeTraceRects(
                  scopeData.paradeR,
                  scopeData.cols,
                  scopeData.rows,
                  scopeData.maxParade,
                  0,
                  svgW / 3,
                  svgH,
                  '244,63,94'
                )}
                {renderScopeTraceRects(
                  scopeData.paradeG,
                  scopeData.cols,
                  scopeData.rows,
                  scopeData.maxParade,
                  svgW / 3,
                  svgW / 3,
                  svgH,
                  '34,197,94'
                )}
                {renderScopeTraceRects(
                  scopeData.paradeB,
                  scopeData.cols,
                  scopeData.rows,
                  scopeData.maxParade,
                  (svgW * 2) / 3,
                  svgW / 3,
                  svgH,
                  '56,189,248'
                )}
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
