import React, { useEffect, useState } from 'react';
import { ChevronDown, ChevronUp, Minus, Plus } from 'lucide-react';
import { useEditor } from '../state/EditorContext';
import { renderDocumentToCanvas } from '../layers/compositor';
import { computeWaveformAndParade, WaveformParadeData } from '../services/pixelTools';
import { PanelMenuButton, PanelMenuItem } from '../panels/PanelChrome';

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
type TopGroupTab = 'histogram' | 'navigator';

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
  const { activeDoc, activePreset, proofProfile, zoom, setZoom, setPan } = useEditor();
  const [collapsed, setCollapsed] = useState(false);
  const [activeTab, setActiveTab] = useState<TopGroupTab>('histogram');
  const [scopeMode, setScopeMode] = useState<ScopeMode>('hist');
  const [viewMode, setViewMode] = useState<'compact' | 'expanded' | 'all-channels'>('compact');
  const [showStats, setShowStats] = useState(true);
  const [channelsInColor, setChannelsInColor] = useState(true);
  const [refreshTick, setRefreshTick] = useState(0);
  const [hist, setHist] = useState<RgbHistogramData | null>(null);
  const [scopeData, setScopeData] = useState<WaveformParadeData | null>(null);
  const [clipShadows, setClipShadows] = useState(false);
  const [clipHighlights, setClipHighlights] = useState(false);

  useEffect(() => {
    const onClipEvent = (ev: Event) => {
      const detail = (ev as CustomEvent<{ shadows?: boolean; highlights?: boolean }>).detail;
      if (!detail) return;
      if (typeof detail.shadows === 'boolean') setClipShadows(detail.shadows);
      if (typeof detail.highlights === 'boolean') setClipHighlights(detail.highlights);
    };
    window.addEventListener('photomaster-set-clipping-preview', onClipEvent);
    return () => window.removeEventListener('photomaster-set-clipping-preview', onClipEvent);
  }, []);

  const toggleClipping = (kind: 'shadows' | 'highlights') => {
    const nextShadows = kind === 'shadows' ? !clipShadows : clipShadows;
    const nextHighlights = kind === 'highlights' ? !clipHighlights : clipHighlights;
    setClipShadows(nextShadows);
    setClipHighlights(nextHighlights);
    window.dispatchEvent(
      new CustomEvent('photomaster-set-clipping-preview', {
        detail: { shadows: nextShadows, highlights: nextHighlights },
      })
    );
  };

  useEffect(() => {
    if (!activeDoc || collapsed || activeTab !== 'histogram') return;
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
    activeTab,
    refreshTick,
  ]);

  if (!activeDoc) return null;

  const svgW = 280;
  const svgH = viewMode === 'expanded' ? 104 : 68;

  const menuItems: PanelMenuItem[] = [
    {
      id: 'refresh',
      label: 'Uncached Refresh',
      onSelect: () => setRefreshTick((n) => n + 1),
    },
    { id: 'd1', divider: true },
    {
      id: 'compact',
      label: 'Compact View',
      checked: viewMode === 'compact',
      onSelect: () => setViewMode('compact'),
    },
    {
      id: 'expanded',
      label: 'Expanded View',
      checked: viewMode === 'expanded',
      onSelect: () => setViewMode('expanded'),
    },
    {
      id: 'all-ch',
      label: 'All Channels View',
      checked: viewMode === 'all-channels',
      onSelect: () => setViewMode('all-channels'),
    },
    { id: 'd2', divider: true },
    {
      id: 'stats',
      label: 'Show Statistics',
      checked: showStats,
      onSelect: () => setShowStats((v) => !v),
    },
    {
      id: 'color',
      label: 'Show Channels in Color',
      checked: channelsInColor,
      onSelect: () => setChannelsInColor((v) => !v),
    },
    { id: 'd3', divider: true },
    {
      id: 'close',
      label: collapsed ? 'Expand Group' : 'Close',
      onSelect: () => setCollapsed((v) => !v),
    },
  ];

  const zoomPct = Math.round(zoom * 100);
  const boxScale = Math.max(0.22, Math.min(1, 1 / Math.max(1, zoom)));

  return (
    <div className="ps-panel border-b border-[var(--ps-panel-border)] shrink-0 select-none">
      {/* Authentic Photoshop CC Tab Header: Histogram | Navigator + ≡ */}
      <div className="ps-panel-tabbar border-b flex items-center justify-between pr-1">
        <div className="flex items-stretch">
          {(
            [
              ['histogram', 'Histogram'],
              ['navigator', 'Navigator'],
            ] as Array<[TopGroupTab, string]>
          ).map(([id, label]) => {
            const isSel = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setActiveTab(id);
                  setCollapsed(false);
                }}
                className={`px-3 py-1.5 text-[11px] font-medium border-r border-[var(--ps-panel-border)] transition-colors ${
                  isSel
                    ? 'bg-[var(--ps-panel-bg)] text-[var(--ps-panel-text)]'
                    : 'bg-transparent text-[var(--ps-panel-muted)] hover:text-[var(--ps-panel-text)]'
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-0.5">
          <button
            type="button"
            onClick={() => setCollapsed((v) => !v)}
            title={collapsed ? 'Expand Histogram/Navigator' : 'Collapse Histogram/Navigator'}
            className="w-5 h-5 rounded-xs flex items-center justify-center text-[var(--ps-panel-muted)] hover:text-[var(--ps-panel-text)] hover:bg-black/10 dark:hover:bg-white/10"
          >
            {collapsed ? <ChevronDown className="w-3 h-3" /> : <ChevronUp className="w-3 h-3" />}
          </button>
          <PanelMenuButton items={menuItems} title="Histogram Panel Menu" />
        </div>
      </div>

      {!collapsed && activeTab === 'histogram' && (
        <div className="px-2.5 py-2 space-y-1.5">
          {/* Compact Scope Switcher (Hist / Wave / Parade) */}
          <div className="flex items-center justify-between gap-2 text-[10px]">
            <span className="font-medium text-[var(--ps-panel-muted)] truncate">
              {scopeMode === 'hist' ? 'RGB Histogram' : scopeMode === 'waveform' ? 'Luma Waveform' : 'RGB Parade'}
            </span>
            <div className="flex items-center gap-1.5 shrink-0">
              <div className="flex rounded-xs bg-black/15 p-0.5 text-[9px] font-semibold">
                {([
                  ['hist', 'Hist'],
                  ['waveform', 'Wave'],
                  ['parade', 'Parade'],
                ] as Array<[ScopeMode, string]>).map(([mode, label]) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setScopeMode(mode)}
                    className={`px-1.5 py-0.5 rounded-xs transition-colors ${
                      scopeMode === mode
                        ? 'bg-[var(--ps-panel-row-active)] text-[var(--ps-panel-text)]'
                        : 'text-[var(--ps-panel-muted)] hover:text-[var(--ps-panel-text)]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              {hist && (
                <span className="font-mono-nums text-[9px] text-[var(--ps-panel-muted)]">
                  L:{hist.meanLuma}
                </span>
              )}
            </div>
          </div>

          {/* Recessed Dark Histogram Plot */}
          <div
            className={`relative rounded-xs bg-[#2c2c2c] border border-[var(--ps-panel-border-strong)] overflow-hidden ${
              viewMode === 'expanded' ? 'h-[106px]' : 'h-[70px]'
            }`}
          >
            <div className="absolute inset-0 grid grid-cols-4 pointer-events-none">
              <div className="border-r border-white/10" />
              <div className="border-r border-white/10" />
              <div className="border-r border-white/10" />
              <div />
            </div>

            {scopeMode === 'hist' && hist && viewMode !== 'all-channels' && (
              <svg viewBox={`0 0 ${svgW} ${svgH}`} preserveAspectRatio="none" className="w-full h-full block">
                <path
                  d={binsToSvgAreaPath(hist.luma, hist.maxCount, svgW, svgH)}
                  fill="rgba(228,228,231,0.18)"
                  stroke="rgba(228,228,231,0.48)"
                  strokeWidth="1"
                />
                {channelsInColor && (
                  <>
                    <path
                      d={binsToSvgAreaPath(hist.r, hist.maxCount, svgW, svgH)}
                      fill="rgba(239,68,68,0.28)"
                      stroke="rgba(239,68,68,0.85)"
                      strokeWidth="1"
                    />
                    <path
                      d={binsToSvgAreaPath(hist.g, hist.maxCount, svgW, svgH)}
                      fill="rgba(34,197,94,0.24)"
                      stroke="rgba(34,197,94,0.85)"
                      strokeWidth="1"
                    />
                    <path
                      d={binsToSvgAreaPath(hist.b, hist.maxCount, svgW, svgH)}
                      fill="rgba(59,130,246,0.25)"
                      stroke="rgba(59,130,246,0.85)"
                      strokeWidth="1"
                    />
                  </>
                )}
              </svg>
            )}

            {scopeMode === 'hist' && hist && viewMode === 'all-channels' && (
              <div className="w-full h-full grid grid-cols-3 divide-x divide-white/10">
                <svg viewBox={`0 0 90 ${svgH}`} preserveAspectRatio="none" className="w-full h-full block">
                  <path d={binsToSvgAreaPath(hist.r, hist.maxCount, 90, svgH)} fill="rgba(239,68,68,0.55)" />
                </svg>
                <svg viewBox={`0 0 90 ${svgH}`} preserveAspectRatio="none" className="w-full h-full block">
                  <path d={binsToSvgAreaPath(hist.g, hist.maxCount, 90, svgH)} fill="rgba(34,197,94,0.55)" />
                </svg>
                <svg viewBox={`0 0 90 ${svgH}`} preserveAspectRatio="none" className="w-full h-full block">
                  <path d={binsToSvgAreaPath(hist.b, hist.maxCount, 90, svgH)} fill="rgba(59,130,246,0.55)" />
                </svg>
              </div>
            )}

            {scopeMode === 'waveform' && scopeData && (
              <svg
                viewBox={`0 0 ${svgW} ${svgH}`}
                preserveAspectRatio="none"
                aria-label="Luma Waveform Scope"
                className="w-full h-full block"
              >
                {renderScopeTraceRects(scopeData.lumaBins, scopeData.cols, scopeData.rows, scopeData.maxLuma, 0, svgW, svgH, '226,232,240')}
              </svg>
            )}

            {scopeMode === 'parade' && scopeData && (
              <svg
                viewBox={`0 0 ${svgW} ${svgH}`}
                preserveAspectRatio="none"
                aria-label="RGB Parade Scope"
                className="w-full h-full block"
              >
                {renderScopeTraceRects(scopeData.paradeR, scopeData.cols, scopeData.rows, scopeData.maxParade, 0, svgW / 3, svgH, '244,63,94')}
                {renderScopeTraceRects(scopeData.paradeG, scopeData.cols, scopeData.rows, scopeData.maxParade, svgW / 3, svgW / 3, svgH, '34,197,94')}
                {renderScopeTraceRects(scopeData.paradeB, scopeData.cols, scopeData.rows, scopeData.maxParade, (svgW * 2) / 3, svgW / 3, svgH, '56,189,248')}
              </svg>
            )}
          </div>

          {showStats && hist && (
            <div className="flex items-center justify-between text-[9px] font-mono-nums text-[var(--ps-panel-muted)]">
              <div className="flex items-center gap-2">
                <span className="text-rose-400">R {hist.meanR}</span>
                <span className="text-emerald-400">G {hist.meanG}</span>
                <span className="text-sky-400">B {hist.meanB}</span>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  aria-pressed={clipShadows}
                  aria-label="Toggle shadow clipping overlay"
                  title="Toggle crushed-shadow clipping overlay (blue)"
                  onClick={() => toggleClipping('shadows')}
                  className={`px-1 py-0.5 rounded-xs border transition-colors ${
                    clipShadows
                      ? 'bg-sky-500/25 border-sky-400 text-sky-300 font-semibold'
                      : hist.shadowClipPct > 5
                        ? 'border-transparent text-sky-400 font-semibold hover:border-sky-500/40'
                        : 'border-transparent hover:border-slate-500/40'
                  }`}
                >
                  Shd {hist.shadowClipPct}%
                </button>
                <button
                  type="button"
                  aria-pressed={clipHighlights}
                  aria-label="Toggle highlight clipping overlay"
                  title="Toggle blown-highlight clipping overlay (red)"
                  onClick={() => toggleClipping('highlights')}
                  className={`px-1 py-0.5 rounded-xs border transition-colors ${
                    clipHighlights
                      ? 'bg-rose-500/25 border-rose-400 text-rose-300 font-semibold'
                      : hist.highlightClipPct > 3
                        ? 'border-transparent text-rose-400 font-semibold hover:border-rose-500/40'
                        : 'border-transparent hover:border-slate-500/40'
                  }`}
                >
                  Hi {hist.highlightClipPct}%
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {!collapsed && activeTab === 'navigator' && (
        <div className="px-2.5 py-2 space-y-2">
          <div className="relative h-[86px] rounded-xs bg-[#2c2c2c] border border-[var(--ps-panel-border-strong)] flex items-center justify-center overflow-hidden p-1">
            <div className="relative h-full flex items-center justify-center">
              <img
                src={activeDoc.originalDataUrl}
                alt={activeDoc.name}
                className="max-h-full max-w-full object-contain block"
              />
              {/* Photoshop Red Viewport Box */}
              <div
                style={{
                  width: `${Math.round(boxScale * 100)}%`,
                  height: `${Math.round(boxScale * 100)}%`,
                }}
                className="absolute border-2 border-red-500 pointer-events-none shadow-sm"
              />
            </div>
          </div>

          <div className="flex items-center gap-1.5 text-[10px]">
            <button
              type="button"
              onClick={() => {
                setZoom(1);
                setPan({ x: 0, y: 0 });
              }}
              title="Reset zoom to 100%"
              className="ps-panel-input px-1.5 py-0.5 rounded-xs font-mono-nums w-12 text-center hover:border-[#1473e6]"
            >
              {zoomPct}%
            </button>
            <button
              type="button"
              onClick={() => setZoom(Math.max(0.25, zoom - 0.15))}
              title="Zoom Out"
              className="p-0.5 text-[var(--ps-panel-muted)] hover:text-[var(--ps-panel-text)]"
            >
              <Minus className="w-3 h-3" />
            </button>
            <input
              type="range"
              aria-label="Navigator Zoom"
              min={25}
              max={400}
              value={zoomPct}
              onChange={(e) => setZoom(Number(e.target.value) / 100)}
              className="flex-1 studio-slider"
            />
            <button
              type="button"
              onClick={() => setZoom(Math.min(4, zoom + 0.15))}
              title="Zoom In"
              className="p-0.5 text-[var(--ps-panel-muted)] hover:text-[var(--ps-panel-text)]"
            >
              <Plus className="w-3 h-3" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
