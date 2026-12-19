/**
 * Deterministic Studio Performance Benchmark Suite
 * Measures synthetic RGBA pixel throughput for layer blending, Smart Filters,
 * and tile-pyramid planning so performance regressions are caught early.
 */

import { applySmartFiltersBuffer, blendRgbaBuffersWithBlendIf } from './blendEngine';
import { planVisibleTiles } from '../layers/tiledPyramid';

export interface BenchmarkMetric {
  name: string;
  durationMs: number;
  pixelsProcessed: number;
  megapixelsPerSec: number;
}

export interface BenchmarkReport {
  timestamp: string;
  width: number;
  height: number;
  metrics: BenchmarkMetric[];
  totalMs: number;
}

export function runStudioPerfBenchmark(width = 512, height = 512): BenchmarkReport {
  const safeW = Math.max(64, Math.min(2048, Math.round(width)));
  const safeH = Math.max(64, Math.min(2048, Math.round(height)));
  const pixels = safeW * safeH;
  const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

  const base = new Uint8ClampedArray(pixels * 4);
  const top = new Uint8ClampedArray(pixels * 4);
  for (let i = 0; i < base.length; i += 4) {
    base[i] = (i * 3) & 255;
    base[i + 1] = (i * 5) & 255;
    base[i + 2] = (i * 7) & 255;
    base[i + 3] = 255;
    top[i] = 220;
    top[i + 1] = 140;
    top[i + 2] = 90;
    top[i + 3] = 200;
  }

  const metrics: BenchmarkMetric[] = [];
  const pushMetric = (name: string, durationMs: number, pxCount: number) => {
    const safeDur = Math.max(0.01, durationMs);
    metrics.push({
      name,
      durationMs: Number(safeDur.toFixed(2)),
      pixelsProcessed: pxCount,
      megapixelsPerSec: Number((pxCount / 1_000_000 / (safeDur / 1000)).toFixed(2)),
    });
  };

  const t0 = now();
  blendRgbaBuffersWithBlendIf(base, top, safeW, safeH, 'overlay', 0.85);
  pushMetric('Overlay Blend (Layer Pair)', now() - t0, pixels);

  const t1 = now();
  applySmartFiltersBuffer(base, safeW, safeH, [
    {
      id: 'bench-blur',
      kind: 'gaussian-blur',
      name: 'Gaussian Blur',
      enabled: true,
      radius: 2,
      amount: 50,
    },
  ]);
  pushMetric('Smart Filter (Gaussian Blur)', now() - t1, pixels);

  const t2 = now();
  for (let i = 0; i < 100; i++) {
    planVisibleTiles(20000, 20000, 0.25 + (i % 10) * 0.1, i * 10, i * 5, 1920, 1080);
  }
  pushMetric('20K Tile Pyramid Planning (100x)', now() - t2, 100);

  const totalMs = Number(metrics.reduce((acc, m) => acc + m.durationMs, 0).toFixed(2));
  return {
    timestamp: new Date().toISOString(),
    width: safeW,
    height: safeH,
    metrics,
    totalMs,
  };
}
