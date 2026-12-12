import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Expand,
  FilePlus2,
  Link2,
  Maximize2,
  RotateCcw,
  Sparkles,
  Unlink2,
  Waves,
  X,
} from 'lucide-react';
import { useEditor } from '../state/EditorContext';
import {
  applyLiquifyWarpBuffer,
  CanvasAnchor9,
  LiquifyWarpOp,
} from '../services/photoshopOps';
import { applyLiquifyWarpAsync } from '../preset-engine/workerClient';
import { loadImageElement } from '../services/samplePhotos';

const DOC_PRESETS = [
  { id: 'square', label: 'Instagram Square', width: 1080, height: 1080 },
  { id: 'hd', label: '1080p Widescreen', width: 1920, height: 1080 },
  { id: 'story', label: 'Story / Reel', width: 1080, height: 1920 },
  { id: 'print', label: 'Editorial Print 3:2', width: 2400, height: 1600 },
];

export const NewDocumentModal: React.FC = () => {
  const { newDocModalOpen, setNewDocModalOpen, createNewDocument } = useEditor();
  const [name, setName] = useState('Untitled Artwork');
  const [width, setWidth] = useState(1920);
  const [height, setHeight] = useState(1080);
  const [fillMode, setFillMode] = useState<'white' | 'dark' | 'transparent' | 'custom'>('white');
  const [customColor, setCustomColor] = useState('#1e293b');

  if (!newDocModalOpen) return null;

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const w = Math.max(16, Math.min(6000, Math.round(Number(width) || 1080)));
    const h = Math.max(16, Math.min(6000, Math.round(Number(height) || 1080)));
    createNewDocument(name.trim() || 'Untitled Artwork', w, h, fillMode, customColor);
    setNewDocModalOpen(false);
  };

  return (
    <div
      onClick={() => setNewDocModalOpen(false)}
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <form
        onSubmit={handleCreate}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 shadow-2xl overflow-hidden text-zinc-900 dark:text-zinc-100"
      >
        <div className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-amber-500/15 text-amber-500 flex items-center justify-center">
              <FilePlus2 className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-display font-semibold">New Blank Document</h2>
              <p className="text-[11px] text-zinc-500">Create a layered canvas from scratch</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setNewDocModalOpen(false)}
            className="p-1.5 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-500"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 text-xs">
          {/* Quick Presets */}
          <div>
            <div className="text-[11px] font-semibold text-zinc-500 uppercase tracking-wider mb-2">
              Canvas Presets
            </div>
            <div className="grid grid-cols-2 gap-2">
              {DOC_PRESETS.map((p) => {
                const active = width === p.width && height === p.height;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      setWidth(p.width);
                      setHeight(p.height);
                    }}
                    className={`p-2.5 rounded-xl border text-left transition-colors ${
                      active
                        ? 'border-amber-500 bg-amber-500/10'
                        : 'border-zinc-200 dark:border-zinc-800 hover:border-zinc-400 dark:hover:border-zinc-600'
                    }`}
                  >
                    <div className="font-semibold">{p.label}</div>
                    <div className="text-[11px] text-zinc-500 font-mono-nums">
                      {p.width} × {p.height} px
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-1">
            <label className="block text-[11px] font-medium text-zinc-500">Document Name</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 focus:outline-none focus:border-amber-500"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="block text-[11px] font-medium text-zinc-500">Width (px)</label>
              <input
                type="number"
                min={16}
                max={6000}
                value={width}
                onChange={(e) => setWidth(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 font-mono-nums focus:outline-none focus:border-amber-500"
              />
            </div>
            <div className="space-y-1">
              <label className="block text-[11px] font-medium text-zinc-500">Height (px)</label>
              <input
                type="number"
                min={16}
                max={6000}
                value={height}
                onChange={(e) => setHeight(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 font-mono-nums focus:outline-none focus:border-amber-500"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="block text-[11px] font-medium text-zinc-500">Background Contents</label>
            <div className="grid grid-cols-4 gap-1.5">
              {(['white', 'dark', 'transparent', 'custom'] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setFillMode(mode)}
                  className={`py-1.5 px-2 rounded-lg border capitalize font-medium ${
                    fillMode === mode
                      ? 'bg-amber-500 text-zinc-950 border-amber-500 font-semibold'
                      : 'bg-zinc-100 dark:bg-zinc-800 border-zinc-200 dark:border-zinc-700'
                  }`}
                >
                  {mode}
                </button>
              ))}
            </div>
            {fillMode === 'custom' && (
              <div className="flex items-center gap-2 pt-1.5">
                <input
                  type="color"
                  value={customColor}
                  onChange={(e) => setCustomColor(e.target.value)}
                  className="w-8 h-7 rounded border border-zinc-600 bg-transparent cursor-pointer"
                />
                <span className="font-mono-nums text-zinc-500">{customColor}</span>
              </div>
            )}
          </div>
        </div>

        <div className="px-5 py-3.5 border-t border-zinc-200 dark:border-zinc-800 flex justify-end gap-2 bg-zinc-50 dark:bg-zinc-950/50">
          <button
            type="button"
            onClick={() => setNewDocModalOpen(false)}
            className="px-3.5 py-1.5 rounded-xl border border-zinc-200 dark:border-zinc-700 text-xs font-medium hover:bg-zinc-100 dark:hover:bg-zinc-800"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="px-4 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-zinc-950 text-xs font-semibold flex items-center gap-1.5"
          >
            <Check className="w-3.5 h-3.5" /> Create Document
          </button>
        </div>
      </form>
    </div>
  );
};

export const ImageSizeModal: React.FC = () => {
  const { activeDoc, imageSizeModalOpen, setImageSizeModalOpen, resizeActiveDocument } =
    useEditor();
  const [width, setWidth] = useState(1200);
  const [height, setHeight] = useState(800);
  const [lockRatio, setLockRatio] = useState(true);
  const [isResizing, setIsResizing] = useState(false);

  useEffect(() => {
    if (imageSizeModalOpen && activeDoc) {
      setWidth(activeDoc.width);
      setHeight(activeDoc.height);
      setLockRatio(true);
    }
  }, [imageSizeModalOpen, activeDoc]);

  if (!imageSizeModalOpen || !activeDoc) return null;

  const aspect = activeDoc.width / Math.max(1, activeDoc.height);

  const handleWidthChange = (nextW: number) => {
    setWidth(nextW);
    if (lockRatio && nextW > 0) {
      setHeight(Math.max(16, Math.round(nextW / aspect)));
    }
  };

  const handleHeightChange = (nextH: number) => {
    setHeight(nextH);
    if (lockRatio && nextH > 0) {
      setWidth(Math.max(16, Math.round(nextH * aspect)));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsResizing(true);
    try {
      await resizeActiveDocument(
        Math.max(16, Math.min(6000, Math.round(width))),
        Math.max(16, Math.min(6000, Math.round(height)))
      );
      setImageSizeModalOpen(false);
    } finally {
      setIsResizing(false);
    }
  };

  return (
    <div
      onClick={() => setImageSizeModalOpen(false)}
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 shadow-2xl overflow-hidden text-zinc-900 dark:text-zinc-100"
      >
        <div className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-amber-500/15 text-amber-500 flex items-center justify-center">
              <Maximize2 className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-display font-semibold">Image Size (Resample)</h2>
              <p className="text-[11px] text-zinc-500">
                Current: {activeDoc.width} × {activeDoc.height} px
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setImageSizeModalOpen(false)}
            className="p-1.5 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-500"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 text-xs">
          <div className="flex items-end gap-2">
            <div className="flex-1 space-y-1">
              <label className="block text-[11px] text-zinc-500 font-medium">Width (px)</label>
              <input
                aria-label="Image Width"
                type="number"
                min={16}
                max={6000}
                value={width}
                onChange={(e) => handleWidthChange(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 font-mono-nums focus:outline-none focus:border-amber-500"
              />
            </div>
            <button
              type="button"
              onClick={() => setLockRatio((r) => !r)}
              title={lockRatio ? 'Aspect Ratio Locked' : 'Aspect Ratio Unlocked'}
              className={`p-2.5 rounded-xl border ${
                lockRatio
                  ? 'bg-amber-500/15 border-amber-500/40 text-amber-500'
                  : 'bg-zinc-100 dark:bg-zinc-800 border-zinc-200 dark:border-zinc-700 text-zinc-500'
              }`}
            >
              {lockRatio ? <Link2 className="w-4 h-4" /> : <Unlink2 className="w-4 h-4" />}
            </button>
            <div className="flex-1 space-y-1">
              <label className="block text-[11px] text-zinc-500 font-medium">Height (px)</label>
              <input
                aria-label="Image Height"
                type="number"
                min={16}
                max={6000}
                value={height}
                onChange={(e) => handleHeightChange(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 font-mono-nums focus:outline-none focus:border-amber-500"
              />
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <span className="text-[11px] text-zinc-500 mr-1">Quick Scale:</span>
            {[0.5, 1, 1.5, 2].map((mult) => (
              <button
                key={mult}
                type="button"
                onClick={() => {
                  setWidth(Math.max(16, Math.round(activeDoc.width * mult)));
                  setHeight(Math.max(16, Math.round(activeDoc.height * mult)));
                }}
                className="px-2.5 py-1 rounded-lg bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 font-mono-nums text-[11px]"
              >
                {mult * 100}%
              </button>
            ))}
          </div>
        </div>

        <div className="px-5 py-3.5 border-t border-zinc-200 dark:border-zinc-800 flex justify-end gap-2 bg-zinc-50 dark:bg-zinc-950/50">
          <button
            type="button"
            onClick={() => setImageSizeModalOpen(false)}
            className="px-3.5 py-1.5 rounded-xl border border-zinc-200 dark:border-zinc-700 text-xs font-medium"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={isResizing}
            className="px-4 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-zinc-950 text-xs font-semibold disabled:opacity-50"
          >
            {isResizing ? 'Resampling...' : 'Apply Image Size'}
          </button>
        </div>
      </form>
    </div>
  );
};

const ANCHOR_GRID: Array<{ id: CanvasAnchor9; label: string }> = [
  { id: 'tl', label: 'Top Left' },
  { id: 'tc', label: 'Top Center' },
  { id: 'tr', label: 'Top Right' },
  { id: 'ml', label: 'Middle Left' },
  { id: 'mc', label: 'Center' },
  { id: 'mr', label: 'Middle Right' },
  { id: 'bl', label: 'Bottom Left' },
  { id: 'bc', label: 'Bottom Center' },
  { id: 'br', label: 'Bottom Right' },
];

export const CanvasSizeModal: React.FC = () => {
  const { activeDoc, canvasSizeModalOpen, setCanvasSizeModalOpen, resizeActiveCanvas } =
    useEditor();
  const [width, setWidth] = useState(1200);
  const [height, setHeight] = useState(800);
  const [anchor, setAnchor] = useState<CanvasAnchor9>('mc');
  const [fillMode, setFillMode] = useState<'transparent' | '#000000' | '#ffffff' | 'custom'>(
    '#000000'
  );
  const [customFill, setCustomFill] = useState('#18181b');
  const [isApplying, setIsApplying] = useState(false);

  useEffect(() => {
    if (canvasSizeModalOpen && activeDoc) {
      setWidth(activeDoc.width);
      setHeight(activeDoc.height);
      setAnchor('mc');
    }
  }, [canvasSizeModalOpen, activeDoc]);

  if (!canvasSizeModalOpen || !activeDoc) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsApplying(true);
    try {
      const fill = fillMode === 'custom' ? customFill : fillMode;
      await resizeActiveCanvas(
        Math.max(16, Math.min(6000, Math.round(width))),
        Math.max(16, Math.min(6000, Math.round(height))),
        anchor,
        fill
      );
      setCanvasSizeModalOpen(false);
    } finally {
      setIsApplying(false);
    }
  };

  return (
    <div
      onClick={() => setCanvasSizeModalOpen(false)}
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 shadow-2xl overflow-hidden text-zinc-900 dark:text-zinc-100"
      >
        <div className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-amber-500/15 text-amber-500 flex items-center justify-center">
              <Expand className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-display font-semibold">Canvas Size</h2>
              <p className="text-[11px] text-zinc-500">
                Extend or crop canvas bounds around an anchor point
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setCanvasSizeModalOpen(false)}
            className="p-1.5 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-500"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 text-xs">
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="block text-[11px] text-zinc-500 font-medium">Canvas Width (px)</label>
              <input
                aria-label="Canvas Width"
                type="number"
                min={16}
                max={6000}
                value={width}
                onChange={(e) => setWidth(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 font-mono-nums focus:outline-none focus:border-amber-500"
              />
            </div>
            <div className="space-y-1">
              <label className="block text-[11px] text-zinc-500 font-medium">Canvas Height (px)</label>
              <input
                aria-label="Canvas Height"
                type="number"
                min={16}
                max={6000}
                value={height}
                onChange={(e) => setHeight(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 font-mono-nums focus:outline-none focus:border-amber-500"
              />
            </div>
          </div>

          <div className="flex items-start gap-5">
            <div>
              <div className="text-[11px] font-medium text-zinc-500 mb-1.5">Anchor Position</div>
              <div className="grid grid-cols-3 gap-1 p-1.5 rounded-xl bg-zinc-100 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 w-fit">
                {ANCHOR_GRID.map((cell) => {
                  const active = anchor === cell.id;
                  return (
                    <button
                      key={cell.id}
                      type="button"
                      title={cell.label}
                      aria-label={cell.label}
                      onClick={() => setAnchor(cell.id)}
                      className={`w-7 h-7 rounded-md flex items-center justify-center transition-colors ${
                        active
                          ? 'bg-amber-500 text-zinc-950 font-bold'
                          : 'bg-white dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-zinc-500'
                      }`}
                    >
                      <span className="w-2 h-2 rounded-full bg-current" />
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex-1 space-y-1.5">
              <div className="text-[11px] font-medium text-zinc-500">Extension Fill</div>
              <div className="grid grid-cols-2 gap-1.5">
                {[
                  { id: 'transparent', label: 'Transparent' },
                  { id: '#000000', label: 'Black' },
                  { id: '#ffffff', label: 'White' },
                  { id: 'custom', label: 'Custom' },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setFillMode(opt.id as typeof fillMode)}
                    className={`py-1.5 px-2 rounded-lg border text-[11px] font-medium ${
                      fillMode === opt.id
                        ? 'bg-amber-500 text-zinc-950 border-amber-500 font-semibold'
                        : 'bg-zinc-100 dark:bg-zinc-800 border-zinc-200 dark:border-zinc-700'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              {fillMode === 'custom' && (
                <div className="flex items-center gap-2 pt-1">
                  <input
                    type="color"
                    value={customFill}
                    onChange={(e) => setCustomFill(e.target.value)}
                    className="w-7 h-6 rounded border border-zinc-600 bg-transparent cursor-pointer"
                  />
                  <span className="font-mono-nums text-zinc-500">{customFill}</span>
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="px-5 py-3.5 border-t border-zinc-200 dark:border-zinc-800 flex justify-end gap-2 bg-zinc-50 dark:bg-zinc-950/50">
          <button
            type="button"
            onClick={() => setCanvasSizeModalOpen(false)}
            className="px-3.5 py-1.5 rounded-xl border border-zinc-200 dark:border-zinc-700 text-xs font-medium"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={isApplying}
            className="px-4 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-zinc-950 text-xs font-semibold disabled:opacity-50"
          >
            {isApplying ? 'Resizing...' : 'Apply Canvas Size'}
          </button>
        </div>
      </form>
    </div>
  );
};

export const LiquifyModal: React.FC = () => {
  const { activeDoc, liquifyModalOpen, setLiquifyModalOpen, applyLiquifyResult } = useEditor();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [mode, setMode] = useState<'push' | 'bloat' | 'pucker' | 'twirl-cw' | 'twirl-ccw'>('push');
  const [radius, setRadius] = useState(0.14);
  const [strength, setStrength] = useState(0.6);
  const [opsCount, setOpsCount] = useState(0);
  const [isApplying, setIsApplying] = useState(false);
  const [hoverPos, setHoverPos] = useState<{ x: number; y: number } | null>(null);

  const previewBufferRef = useRef<{
    orig: Uint8ClampedArray;
    curr: Uint8ClampedArray;
    width: number;
    height: number;
  } | null>(null);
  const opsRef = useRef<LiquifyWarpOp[]>([]);
  const draggingRef = useRef(false);
  const lastPtRef = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    if (!liquifyModalOpen || !activeDoc) return;
    let cancelled = false;
    opsRef.current = [];
    setOpsCount(0);

    (async () => {
      try {
        const img = await loadImageElement(activeDoc.originalDataUrl);
        if (cancelled) return;
        const maxDim = 440;
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const pw = Math.max(40, Math.round(img.width * scale));
        const ph = Math.max(40, Math.round(img.height * scale));
        const c = canvasRef.current;
        if (!c) return;
        c.width = pw;
        c.height = ph;
        const ctx = c.getContext('2d', { willReadFrequently: true });
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, pw, ph);
        const imgData = ctx.getImageData(0, 0, pw, ph);
        previewBufferRef.current = {
          orig: new Uint8ClampedArray(imgData.data),
          curr: new Uint8ClampedArray(imgData.data),
          width: pw,
          height: ph,
        };
      } catch {
        // ignore image load issues
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [liquifyModalOpen, activeDoc]);

  if (!liquifyModalOpen || !activeDoc) return null;

  const getNormPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const c = canvasRef.current;
    if (!c) return { x: 0.5, y: 0.5 };
    const r = c.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(1, (e.clientX - r.left) / Math.max(1, r.width))),
      y: Math.max(0, Math.min(1, (e.clientY - r.top) / Math.max(1, r.height))),
    };
  };

  const applySinglePreviewOp = (op: LiquifyWarpOp) => {
    const buf = previewBufferRef.current;
    const c = canvasRef.current;
    if (!buf || !c) return;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;
    const next = applyLiquifyWarpBuffer(buf.curr, buf.width, buf.height, [op]);
    buf.curr = next;
    ctx.putImageData(new ImageData(new Uint8ClampedArray(next), buf.width, buf.height), 0, 0);
    opsRef.current.push(op);
    setOpsCount(opsRef.current.length);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    draggingRef.current = true;
    const pt = getNormPoint(e);
    lastPtRef.current = pt;
    setHoverPos(pt);
    if (mode !== 'push') {
      applySinglePreviewOp({ x: pt.x, y: pt.y, dx: 0, dy: 0, radius, mode, strength });
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const pt = getNormPoint(e);
    setHoverPos(pt);
    if (!draggingRef.current || !lastPtRef.current) return;
    const dx = pt.x - lastPtRef.current.x;
    const dy = pt.y - lastPtRef.current.y;
    if (Math.hypot(dx, dy) < 0.008) return;
    lastPtRef.current = pt;
    applySinglePreviewOp({
      x: pt.x,
      y: pt.y,
      dx,
      dy,
      radius,
      mode,
      strength,
    });
  };

  const handlePointerUp = () => {
    draggingRef.current = false;
    lastPtRef.current = null;
  };

  const handleReset = () => {
    const buf = previewBufferRef.current;
    const c = canvasRef.current;
    if (!buf || !c) return;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;
    buf.curr = new Uint8ClampedArray(buf.orig);
    ctx.putImageData(new ImageData(new Uint8ClampedArray(buf.orig), buf.width, buf.height), 0, 0);
    opsRef.current = [];
    setOpsCount(0);
  };

  const handleApplyFinal = async () => {
    if (opsRef.current.length === 0) {
      setLiquifyModalOpen(false);
      return;
    }
    setIsApplying(true);
    try {
      const img = await loadImageElement(activeDoc.originalDataUrl);
      const maxOut = 1400;
      const scale = Math.min(1, maxOut / Math.max(img.width, img.height));
      const ow = Math.max(40, Math.round(img.width * scale));
      const oh = Math.max(40, Math.round(img.height * scale));
      const c = document.createElement('canvas');
      c.width = ow;
      c.height = oh;
      const ctx = c.getContext('2d', { willReadFrequently: true });
      if (!ctx) return;
      ctx.drawImage(img, 0, 0, ow, oh);
      const src = ctx.getImageData(0, 0, ow, oh);
      const warped = await applyLiquifyWarpAsync(src.data, ow, oh, opsRef.current);
      ctx.putImageData(new ImageData(new Uint8ClampedArray(warped), ow, oh), 0, 0);
      applyLiquifyResult(c.toDataURL('image/png'));
      setLiquifyModalOpen(false);
    } finally {
      setIsApplying(false);
    }
  };

  return (
    <div
      onClick={() => setLiquifyModalOpen(false)}
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-3xl rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 shadow-2xl overflow-hidden text-zinc-900 dark:text-zinc-100 flex flex-col max-h-[90vh]"
      >
        <div className="px-5 py-3.5 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-amber-500/15 text-amber-500 flex items-center justify-center">
              <Waves className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-display font-semibold">Liquify Warp Studio</h2>
              <p className="text-[11px] text-zinc-500">
                Drag across image to push, bloat, or pucker pixels non-destructively
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setLiquifyModalOpen(false)}
            className="p-1.5 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-500"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 flex flex-col md:flex-row gap-4 flex-1 overflow-y-auto items-center justify-center">
          <div className="flex-1 flex items-center justify-center bg-zinc-100 dark:bg-zinc-950 rounded-xl border border-zinc-200 dark:border-zinc-800 p-3 min-h-[300px]">
            <div className="relative inline-block">
              <canvas
                ref={canvasRef}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerCancel={handlePointerUp}
                onPointerLeave={() => setHoverPos(null)}
                className="max-w-full max-h-[440px] rounded shadow-lg cursor-crosshair touch-none block"
              />
              {hoverPos && (
                <div
                  className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 rounded-full border border-amber-400/90 shadow-[0_0_0_1px_rgba(0,0,0,0.45)]"
                  style={{
                    left: `${hoverPos.x * 100}%`,
                    top: `${hoverPos.y * 100}%`,
                    width: `${Math.round(radius * 200)}%`,
                    aspectRatio: '1 / 1',
                  }}
                />
              )}
            </div>
          </div>

          <div className="w-full md:w-56 shrink-0 space-y-4 text-xs">
            <div className="space-y-1.5">
              <div className="text-[11px] font-semibold text-zinc-500 uppercase tracking-wider">
                Warp Tool
              </div>
              <div className="grid grid-cols-3 gap-1">
                {([
                  ['push', 'Push'],
                  ['bloat', 'Bloat'],
                  ['pucker', 'Pucker'],
                  ['twirl-cw', 'Twirl CW'],
                  ['twirl-ccw', 'Twirl CCW'],
                ] as const).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setMode(id)}
                    className={`py-1.5 px-1.5 rounded-lg border text-[11px] font-medium ${
                      mode === id
                        ? 'bg-amber-500 text-zinc-950 border-amber-500 font-semibold'
                        : 'bg-zinc-100 dark:bg-zinc-800 border-zinc-200 dark:border-zinc-700'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <label className="block space-y-1">
              <div className="flex justify-between text-[11px]">
                <span className="text-zinc-500">Brush Radius</span>
                <span className="font-mono-nums text-amber-500">{Math.round(radius * 100)}%</span>
              </div>
              <input
                type="range"
                min={0.04}
                max={0.3}
                step={0.01}
                value={radius}
                onChange={(e) => setRadius(Number(e.target.value))}
                className="w-full studio-slider"
              />
            </label>

            <label className="block space-y-1">
              <div className="flex justify-between text-[11px]">
                <span className="text-zinc-500">Strength</span>
                <span className="font-mono-nums text-amber-500">{Math.round(strength * 100)}%</span>
              </div>
              <input
                type="range"
                min={0.15}
                max={1}
                step={0.05}
                value={strength}
                onChange={(e) => setStrength(Number(e.target.value))}
                className="w-full studio-slider"
              />
            </label>

            <div className="p-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-[11px] text-zinc-500">
              Recorded strokes: <strong className="text-amber-500">{opsCount}</strong>
            </div>

            <button
              type="button"
              onClick={handleReset}
              disabled={opsCount === 0}
              className="w-full py-1.5 px-3 rounded-xl border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 font-medium flex items-center justify-center gap-1.5 disabled:opacity-40"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Reset Mesh
            </button>
          </div>
        </div>

        <div className="px-5 py-3.5 border-t border-zinc-200 dark:border-zinc-800 flex justify-end gap-2 bg-zinc-50 dark:bg-zinc-950/50">
          <button
            type="button"
            onClick={() => setLiquifyModalOpen(false)}
            className="px-3.5 py-1.5 rounded-xl border border-zinc-200 dark:border-zinc-700 text-xs font-medium"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleApplyFinal}
            disabled={isApplying}
            className="px-4 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-zinc-950 text-xs font-semibold flex items-center gap-1.5 disabled:opacity-50"
          >
            <Sparkles className="w-3.5 h-3.5" />
            {isApplying ? 'Warping High-Res...' : 'Apply Liquify'}
          </button>
        </div>
      </div>
    </div>
  );
};
