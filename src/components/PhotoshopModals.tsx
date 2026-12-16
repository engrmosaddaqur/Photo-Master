import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeftRight,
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
import {
  applyFaceAwareLiquifyBuffer,
  reconstructLiquifyBuffer,
} from '../services/warpEngine';
import { applyLiquifyWarpAsync } from '../preset-engine/workerClient';
import { loadImageElement } from '../services/samplePhotos';
import {
  clampDpi,
  convertLengthUnit,
  DEFAULT_DOCUMENT_DPI,
  MAX_DOCUMENT_DIM,
  maxValueForUnit,
  MIN_DOCUMENT_DIM,
  minValueForUnit,
  pixelsToUnit,
  UNIVERSAL_DOCUMENT_PRESETS,
  UniversalPaperCategory,
  unitToPixels,
} from '../services/documentUnits';
import { DocumentUnit } from '../types/editor';

const UNIT_OPTIONS: Array<{ id: DocumentUnit; label: string }> = [
  { id: 'px', label: 'Pixels (px)' },
  { id: 'pt', label: 'Points (pt)' },
  { id: 'mm', label: 'Millimeters (mm)' },
  { id: 'cm', label: 'Centimeters (cm)' },
  { id: 'in', label: 'Inches (in)' },
];

const PAPER_CATEGORIES: Array<{ id: 'all' | UniversalPaperCategory; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'iso-a', label: 'ISO A0–A6' },
  { id: 'iso-b', label: 'ISO B0–B5' },
  { id: 'ansi', label: 'US / ANSI' },
  { id: 'photo', label: 'Photo Print' },
  { id: 'digital', label: 'Digital / 20K' },
];

export const NewDocumentModal: React.FC = () => {
  const { newDocModalOpen, setNewDocModalOpen, createNewDocument } = useEditor();
  const [name, setName] = useState('Untitled Artwork');
  const [unit, setUnit] = useState<DocumentUnit>('px');
  const [dpi, setDpi] = useState<number>(DEFAULT_DOCUMENT_DPI);
  const [widthVal, setWidthVal] = useState<number>(1920);
  const [heightVal, setHeightVal] = useState<number>(1080);
  const [category, setCategory] = useState<'all' | UniversalPaperCategory>('all');
  const [selectedPresetId, setSelectedPresetId] = useState<string>('dig-1080p');
  const [fillMode, setFillMode] = useState<'white' | 'dark' | 'transparent' | 'custom'>('white');
  const [customColor, setCustomColor] = useState('#1e293b');

  const filteredPresets = useMemo(
    () =>
      category === 'all'
        ? UNIVERSAL_DOCUMENT_PRESETS
        : UNIVERSAL_DOCUMENT_PRESETS.filter((p) => p.category === category),
    [category]
  );

  const safeDpi = clampDpi(dpi);
  const pixelWidth = unitToPixels(widthVal, unit, safeDpi);
  const pixelHeight = unitToPixels(heightVal, unit, safeDpi);
  const megapixels = ((pixelWidth * pixelHeight) / 1_000_000).toFixed(1);

  if (!newDocModalOpen) return null;

  const handleUnitChange = (nextUnit: DocumentUnit) => {
    if (nextUnit === unit) return;
    setWidthVal(convertLengthUnit(widthVal, unit, nextUnit, safeDpi));
    setHeightVal(convertLengthUnit(heightVal, unit, nextUnit, safeDpi));
    setUnit(nextUnit);
  };

  const applyPreset = (presetId: string) => {
    const preset = UNIVERSAL_DOCUMENT_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    setSelectedPresetId(preset.id);
    setDpi(preset.defaultDpi);
    setUnit(preset.unit);
    setWidthVal(preset.width);
    setHeightVal(preset.height);
  };

  const handleSwapOrientation = () => {
    setWidthVal(heightVal);
    setHeightVal(widthVal);
  };

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    createNewDocument(name.trim() || 'Untitled Artwork', pixelWidth, pixelHeight, fillMode, customColor, {
      dpi: safeDpi,
      displayUnit: unit,
    });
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
        className="w-full max-w-2xl rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 shadow-2xl overflow-hidden text-zinc-900 dark:text-zinc-100 flex flex-col max-h-[92vh]"
      >
        <div className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-amber-500/15 text-amber-500 flex items-center justify-center">
              <FilePlus2 className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-display font-semibold">New Blank Document</h2>
              <p className="text-[11px] text-zinc-500">
                Universal paper sizes (A0–A6, B0–B5, ANSI), px/pt/mm/in units up to 20,000 × 20,000 px
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Close New Document"
            onClick={() => setNewDocModalOpen(false)}
            className="p-1.5 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-500"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 text-xs overflow-y-auto flex-1">
          {/* Paper & Canvas Presets */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="text-[11px] font-semibold text-zinc-500 uppercase tracking-wider">
                Universal Paper &amp; Canvas Presets
              </div>
              <div className="flex items-center gap-1 flex-wrap">
                {PAPER_CATEGORIES.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setCategory(cat.id)}
                    className={`px-2 py-1 rounded-md text-[11px] font-medium transition-colors ${
                      category === cat.id
                        ? 'bg-amber-500 text-zinc-950 font-semibold'
                        : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100'
                    }`}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-44 overflow-y-auto pr-1">
              {filteredPresets.map((p) => {
                const active = selectedPresetId === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => applyPreset(p.id)}
                    className={`p-2 rounded-xl border text-left transition-colors ${
                      active
                        ? 'border-amber-500 bg-amber-500/10'
                        : 'border-zinc-200 dark:border-zinc-800 hover:border-zinc-400 dark:hover:border-zinc-600'
                    }`}
                  >
                    <div className="font-semibold text-zinc-900 dark:text-zinc-100">{p.label}</div>
                    <div className="text-[10px] text-zinc-500 font-mono-nums truncate">{p.subtitle}</div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="block text-[11px] font-medium text-zinc-500">Document Name</label>
              <input
                type="text"
                aria-label="Document Name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 focus:outline-none focus:border-amber-500"
              />
            </div>
            <div className="space-y-1">
              <label className="block text-[11px] font-medium text-zinc-500">Measurement Unit</label>
              <select
                aria-label="Document Unit"
                value={unit}
                onChange={(e) => handleUnitChange(e.target.value as DocumentUnit)}
                className="w-full px-3 py-2 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 focus:outline-none focus:border-amber-500"
              >
                {UNIT_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-12 gap-2.5 items-end">
            <div className="col-span-5 space-y-1">
              <label className="block text-[11px] font-medium text-zinc-500">
                Width ({unit})
              </label>
              <input
                type="number"
                aria-label="New Document Width"
                step={unit === 'px' ? 1 : 0.1}
                min={minValueForUnit(unit, safeDpi)}
                max={maxValueForUnit(unit, safeDpi)}
                value={widthVal}
                onChange={(e) => {
                  setSelectedPresetId('');
                  setWidthVal(Number(e.target.value));
                }}
                className="w-full px-3 py-2 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 font-mono-nums focus:outline-none focus:border-amber-500"
              />
            </div>

            <div className="col-span-2 flex justify-center">
              <button
                type="button"
                aria-label="Swap Orientation"
                title="Swap Portrait / Landscape"
                onClick={handleSwapOrientation}
                className="p-2.5 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-100 dark:bg-zinc-800 hover:border-amber-500 text-zinc-600 dark:text-zinc-300"
              >
                <ArrowLeftRight className="w-4 h-4" />
              </button>
            </div>

            <div className="col-span-5 space-y-1">
              <label className="block text-[11px] font-medium text-zinc-500">
                Height ({unit})
              </label>
              <input
                type="number"
                aria-label="New Document Height"
                step={unit === 'px' ? 1 : 0.1}
                min={minValueForUnit(unit, safeDpi)}
                max={maxValueForUnit(unit, safeDpi)}
                value={heightVal}
                onChange={(e) => {
                  setSelectedPresetId('');
                  setHeightVal(Number(e.target.value));
                }}
                className="w-full px-3 py-2 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 font-mono-nums focus:outline-none focus:border-amber-500"
              />
            </div>
          </div>

          {/* DPI + Live Pixel Summary */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center p-3 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800">
            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <label className="text-[11px] font-medium text-zinc-500">Resolution (PPI / DPI)</label>
                <input
                  type="number"
                  aria-label="Document Resolution DPI"
                  min={36}
                  max={2400}
                  value={dpi}
                  onChange={(e) => setDpi(Number(e.target.value))}
                  className="w-16 px-2 py-0.5 rounded-md bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 font-mono-nums text-[11px] text-right"
                />
              </div>
              <div className="flex items-center gap-1">
                {[72, 96, 150, 300, 600].map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setDpi(d)}
                    className={`flex-1 py-1 rounded text-[10px] font-mono-nums ${
                      safeDpi === d
                        ? 'bg-amber-500 text-zinc-950 font-semibold'
                        : 'bg-zinc-200/70 dark:bg-zinc-800 text-zinc-500'
                    }`}
                  >
                    {d}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-0.5 text-right font-mono-nums">
              <div className="text-[10px] uppercase tracking-wider text-zinc-500 font-sans">
                Canvas Pixel Output (Max 20,000 × 20,000)
              </div>
              <div className="text-sm font-semibold text-amber-500" data-testid="new-doc-pixel-summary">
                {pixelWidth.toLocaleString()} × {pixelHeight.toLocaleString()} px
              </div>
              <div className="text-[11px] text-zinc-500">
                {megapixels} MP · {pixelsToUnit(pixelWidth, 'mm', safeDpi)} × {pixelsToUnit(pixelHeight, 'mm', safeDpi)} mm
              </div>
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

        <div className="px-5 py-3.5 border-t border-zinc-200 dark:border-zinc-800 flex justify-end gap-2 bg-zinc-50 dark:bg-zinc-950/50 shrink-0">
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
  const { activeDoc, imageSizeModalOpen, setImageSizeModalOpen, setResolutionModalOpen, resizeActiveDocument } =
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
        Math.max(MIN_DOCUMENT_DIM, Math.min(MAX_DOCUMENT_DIM, Math.round(width))),
        Math.max(MIN_DOCUMENT_DIM, Math.min(MAX_DOCUMENT_DIM, Math.round(height)))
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
                Current: {activeDoc.width.toLocaleString()} × {activeDoc.height.toLocaleString()} px (Max 20,000 px)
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
                min={MIN_DOCUMENT_DIM}
                max={MAX_DOCUMENT_DIM}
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
                min={MIN_DOCUMENT_DIM}
                max={MAX_DOCUMENT_DIM}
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

          <button
            type="button"
            onClick={() => {
              setImageSizeModalOpen(false);
              setResolutionModalOpen(true);
            }}
            className="w-full py-2 px-3 rounded-xl bg-amber-500/10 border border-amber-500/30 hover:bg-amber-500/20 text-amber-500 text-[11px] font-semibold flex items-center justify-between"
          >
            <span>Need sharper upscaling &amp; detail recovery?</span>
            <span className="underline">Open AI Resolution Studio →</span>
          </button>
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
        Math.max(MIN_DOCUMENT_DIM, Math.min(MAX_DOCUMENT_DIM, Math.round(width))),
        Math.max(MIN_DOCUMENT_DIM, Math.min(MAX_DOCUMENT_DIM, Math.round(height))),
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
                Extend or crop canvas bounds around an anchor point (Max 20,000 px)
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
                min={MIN_DOCUMENT_DIM}
                max={MAX_DOCUMENT_DIM}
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
                min={MIN_DOCUMENT_DIM}
                max={MAX_DOCUMENT_DIM}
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
  const [mode, setMode] = useState<'push' | 'bloat' | 'pucker' | 'twirl-cw' | 'twirl-ccw' | 'reconstruct'>('push');
  const [radius, setRadius] = useState(0.14);
  const [strength, setStrength] = useState(0.6);
  const [eyeSize, setEyeSize] = useState(0);
  const [smile, setSmile] = useState(0);
  const [jawline, setJawline] = useState(0);
  const [opsCount, setOpsCount] = useState(0);
  const [isApplying, setIsApplying] = useState(false);
  const [hoverPos, setHoverPos] = useState<{ x: number; y: number } | null>(null);

  const previewBufferRef = useRef<{
    orig: Uint8ClampedArray;
    curr: Uint8ClampedArray;
    width: number;
    height: number;
  } | null>(null);
  const opsRef = useRef<
    Array<
      | { kind: 'warp'; op: LiquifyWarpOp }
      | { kind: 'reconstruct'; x: number; y: number; radius: number; strength: number }
    >
  >([]);
  const draggingRef = useRef(false);
  const lastPtRef = useRef<{ x: number; y: number } | null>(null);

  const flushPreviewWithFaceAware = (eSize: number, sm: number, jaw: number) => {
    const buf = previewBufferRef.current;
    const c = canvasRef.current;
    if (!buf || !c) return;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;
    const finalPreview = applyFaceAwareLiquifyBuffer(buf.curr, buf.width, buf.height, {
      eyeSize: eSize,
      smile: sm,
      jawline: jaw,
    });
    ctx.putImageData(new ImageData(new Uint8ClampedArray(finalPreview), buf.width, buf.height), 0, 0);
  };

  useEffect(() => {
    if (!liquifyModalOpen || !activeDoc) return;
    let cancelled = false;
    opsRef.current = [];
    setOpsCount(0);
    setEyeSize(0);
    setSmile(0);
    setJawline(0);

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

  useEffect(() => {
    if (!liquifyModalOpen) return;
    flushPreviewWithFaceAware(eyeSize, smile, jawline);
  }, [liquifyModalOpen, eyeSize, smile, jawline]);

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

  const applySinglePreviewStep = (pt: { x: number; y: number }, dx: number, dy: number) => {
    const buf = previewBufferRef.current;
    if (!buf) return;
    if (mode === 'reconstruct') {
      buf.curr = reconstructLiquifyBuffer(buf.curr, buf.orig, buf.width, buf.height, pt.x, pt.y, radius, strength);
      opsRef.current.push({ kind: 'reconstruct', x: pt.x, y: pt.y, radius, strength });
    } else {
      const op: LiquifyWarpOp = { x: pt.x, y: pt.y, dx, dy, radius, mode, strength };
      buf.curr = applyLiquifyWarpBuffer(buf.curr, buf.width, buf.height, [op]);
      opsRef.current.push({ kind: 'warp', op });
    }
    flushPreviewWithFaceAware(eyeSize, smile, jawline);
    setOpsCount(opsRef.current.length);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    draggingRef.current = true;
    const pt = getNormPoint(e);
    lastPtRef.current = pt;
    setHoverPos(pt);
    if (mode !== 'push') {
      applySinglePreviewStep(pt, 0, 0);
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
    applySinglePreviewStep(pt, dx, dy);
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
    setEyeSize(0);
    setSmile(0);
    setJawline(0);
  };

  const hasFaceChanges = Math.abs(eyeSize) > 0.5 || Math.abs(smile) > 0.5 || Math.abs(jawline) > 0.5;

  const handleApplyFinal = async () => {
    if (opsRef.current.length === 0 && !hasFaceChanges) {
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
      const orig = new Uint8ClampedArray(src.data);
      let warped: Uint8ClampedArray = new Uint8ClampedArray(src.data);

      // Replay grouped warp ops + reconstruct brush ops in exact stroke order
      let batch: LiquifyWarpOp[] = [];
      for (const step of opsRef.current) {
        if (step.kind === 'warp') {
          batch.push(step.op);
        } else {
          if (batch.length > 0) {
            warped = await applyLiquifyWarpAsync(warped, ow, oh, batch);
            batch = [];
          }
          warped = reconstructLiquifyBuffer(warped, orig, ow, oh, step.x, step.y, step.radius, step.strength);
        }
      }
      if (batch.length > 0) {
        warped = await applyLiquifyWarpAsync(warped, ow, oh, batch);
      }
      if (hasFaceChanges) {
        warped = applyFaceAwareLiquifyBuffer(warped, ow, oh, { eyeSize, smile, jawline });
      }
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
                  ['reconstruct', 'Reconstruct'],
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

            {/* Face-Aware Parametric Liquify */}
            <div className="p-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 space-y-2">
              <div className="text-[11px] font-semibold text-zinc-500 uppercase tracking-wider">
                Face-Aware Liquify
              </div>
              <label className="block space-y-0.5">
                <div className="flex justify-between text-[11px]">
                  <span className="text-zinc-500">Eye Size</span>
                  <span className="font-mono-nums text-amber-500">{eyeSize}</span>
                </div>
                <input
                  aria-label="Face Eye Size"
                  type="range"
                  min={-100}
                  max={100}
                  value={eyeSize}
                  onChange={(e) => setEyeSize(Number(e.target.value))}
                  className="w-full studio-slider"
                />
              </label>
              <label className="block space-y-0.5">
                <div className="flex justify-between text-[11px]">
                  <span className="text-zinc-500">Smile</span>
                  <span className="font-mono-nums text-amber-500">{smile}</span>
                </div>
                <input
                  aria-label="Face Smile"
                  type="range"
                  min={-100}
                  max={100}
                  value={smile}
                  onChange={(e) => setSmile(Number(e.target.value))}
                  className="w-full studio-slider"
                />
              </label>
              <label className="block space-y-0.5">
                <div className="flex justify-between text-[11px]">
                  <span className="text-zinc-500">Jawline</span>
                  <span className="font-mono-nums text-amber-500">{jawline}</span>
                </div>
                <input
                  aria-label="Face Jawline"
                  type="range"
                  min={-100}
                  max={100}
                  value={jawline}
                  onChange={(e) => setJawline(Number(e.target.value))}
                  className="w-full studio-slider"
                />
              </label>
            </div>

            <div className="p-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-[11px] text-zinc-500">
              Recorded strokes: <strong className="text-amber-500">{opsCount}</strong>
            </div>

            <button
              type="button"
              onClick={handleReset}
              disabled={opsCount === 0 && !hasFaceChanges}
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
