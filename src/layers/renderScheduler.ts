/**
 * Coalescing, cancelable canvas render scheduler with dirty-rect merging and
 * rolling frame-timing diagnostics. Keeps interactive preview rendering smooth
 * under rapid slider, brush, zoom, and pan bursts by ensuring at most one
 * active render task runs per animation frame and automatically cancelling
 * superseded work.
 */

export interface DirtyRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface RenderSchedulerStats {
  completedFrames: number;
  cancelledFrames: number;
  coalescedRequests: number;
  lastDurationMs: number;
  avgDurationMs: number;
  peakDurationMs: number;
  lastDirtyRect: DirtyRect | null;
}

export interface ScheduledRenderContext {
  signal: { cancelled: boolean };
  dirtyRect: DirtyRect | null;
  frameId: number;
}

export function mergeDirtyRects(a: DirtyRect | null, b: DirtyRect | null): DirtyRect | null {
  if (!a) return b ? { ...b } : null;
  if (!b) return { ...a };
  const x0 = Math.min(a.x, b.x);
  const y0 = Math.min(a.y, b.y);
  const x1 = Math.max(a.x + a.width, b.x + b.width);
  const y1 = Math.max(a.y + a.height, b.y + b.height);
  return {
    x: x0,
    y: y0,
    width: Math.max(0, x1 - x0),
    height: Math.max(0, y1 - y0),
  };
}

export class RenderScheduler {
  private pendingRaf: number | null = null;
  private pendingTask: ((ctx: ScheduledRenderContext) => Promise<void> | void) | null = null;
  private pendingDirty: DirtyRect | null = null;
  private activeSignal: { cancelled: boolean } | null = null;
  private nextFrameId = 1;
  private durations: number[] = [];
  private stats: RenderSchedulerStats = {
    completedFrames: 0,
    cancelledFrames: 0,
    coalescedRequests: 0,
    lastDurationMs: 0,
    avgDurationMs: 0,
    peakDurationMs: 0,
    lastDirtyRect: null,
  };

  schedule(
    task: (ctx: ScheduledRenderContext) => Promise<void> | void,
    dirtyRect: DirtyRect | null = null
  ): void {
    // Cancel any superseded in-flight render immediately
    if (this.activeSignal) {
      this.activeSignal.cancelled = true;
      this.activeSignal = null;
      this.stats.cancelledFrames += 1;
    }

    if (this.pendingTask) {
      this.stats.coalescedRequests += 1;
    }

    this.pendingTask = task;
    this.pendingDirty = mergeDirtyRects(this.pendingDirty, dirtyRect);

    if (this.pendingRaf !== null) return;

    const raf =
      typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function'
        ? window.requestAnimationFrame.bind(window)
        : (cb: FrameRequestCallback) => setTimeout(() => cb(Date.now()), 0) as unknown as number;

    this.pendingRaf = raf(() => {
      void this.flush();
    });
  }

  async flush(): Promise<void> {
    if (this.pendingRaf !== null) {
      if (typeof window !== 'undefined' && typeof window.cancelAnimationFrame === 'function') {
        window.cancelAnimationFrame(this.pendingRaf);
      } else {
        clearTimeout(this.pendingRaf);
      }
      this.pendingRaf = null;
    }

    const task = this.pendingTask;
    if (!task) return;
    const dirtyRect = this.pendingDirty;
    this.pendingTask = null;
    this.pendingDirty = null;

    const signal = { cancelled: false };
    this.activeSignal = signal;
    const frameId = this.nextFrameId++;
    const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();

    try {
      await task({ signal, dirtyRect, frameId });
      if (!signal.cancelled) {
        const dt = Math.max(0, (typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0);
        this.recordDuration(dt, dirtyRect);
      }
    } finally {
      if (this.activeSignal === signal) {
        this.activeSignal = null;
      }
    }
  }

  cancel(): void {
    if (this.pendingRaf !== null) {
      if (typeof window !== 'undefined' && typeof window.cancelAnimationFrame === 'function') {
        window.cancelAnimationFrame(this.pendingRaf);
      } else {
        clearTimeout(this.pendingRaf);
      }
      this.pendingRaf = null;
    }
    this.pendingTask = null;
    this.pendingDirty = null;
    if (this.activeSignal) {
      this.activeSignal.cancelled = true;
      this.activeSignal = null;
      this.stats.cancelledFrames += 1;
    }
  }

  getStats(): RenderSchedulerStats {
    return { ...this.stats };
  }

  private recordDuration(ms: number, dirtyRect: DirtyRect | null): void {
    this.stats.completedFrames += 1;
    this.stats.lastDurationMs = ms;
    this.stats.peakDurationMs = Math.max(this.stats.peakDurationMs, ms);
    this.stats.lastDirtyRect = dirtyRect ? { ...dirtyRect } : null;
    this.durations.push(ms);
    if (this.durations.length > 30) this.durations.shift();
    const sum = this.durations.reduce((acc, v) => acc + v, 0);
    this.stats.avgDurationMs = sum / this.durations.length;
  }
}

export const sharedCanvasRenderScheduler = new RenderScheduler();
