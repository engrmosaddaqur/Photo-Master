import React from 'react';
import {
  Crop,
  Eraser,
  Expand,
  FlipHorizontal,
  Scissors,
  Sparkles,
  Wand2,
  X,
} from 'lucide-react';
import { useEditor } from '../state/EditorContext';
import {
  computeSubjectSegmentationMask,
  softMaskToSelectionRect,
} from '../services/selectEngine';

export const ContextualTaskBar: React.FC<{
  onOpenGenerativeFill: (mode: 'fill' | 'expand') => void;
}> = ({ onOpenGenerativeFill }) => {
  const {
    activeDoc,
    activeTool,
    selection,
    setSelection,
    setActiveTool,
    setSelectAndMaskModalOpen,
    performBackgroundRemoval,
    performObjectRemoval,
    invertActiveSelection,
    applyCropRect,
    updateTransform,
    showToast,
  } = useEditor();

  if (!activeDoc) return null;

  const selectSubject = () => {
    const baseLayer = activeDoc.layers.find((l) => l.id === activeDoc.selectedLayerId && l.rasterDataUrl);
    const srcUrl = baseLayer?.rasterDataUrl ?? activeDoc.originalDataUrl;
    const fallback = () => {
      setSelection({
        x: 0.16,
        y: 0.1,
        width: 0.68,
        height: 0.8,
        shape: 'ellipse',
      });
      showToast('Subject selected — refine edges with Select & Mask or Remove Background');
    };
    if (!srcUrl || typeof Image === 'undefined') {
      fallback();
      return;
    }
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const ratio = Math.min(1, 160 / Math.max(img.width || 1, img.height || 1));
      const w = Math.max(32, Math.round((img.width || 160) * ratio));
      const h = Math.max(32, Math.round((img.height || 160) * ratio));
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const ctx = c.getContext('2d');
      if (!ctx) {
        fallback();
        return;
      }
      ctx.drawImage(img, 0, 0, w, h);
      const rgba = ctx.getImageData(0, 0, w, h).data;
      const mask = computeSubjectSegmentationMask(rgba, w, h, 3);
      const next = softMaskToSelectionRect(mask);
      if (next) {
        setSelection(next);
        showToast('Subject selected (soft alpha mask) — refine in Select & Mask or Remove BG');
      } else {
        fallback();
      }
    };
    img.onerror = fallback;
    img.src = srcUrl;
  };

  if (activeTool === 'crop' || activeTool === 'perspective-crop') {
    const straighten = activeDoc.transform?.straighten ?? 0;
    const setAspect = (ratio: number | null, label: string) => {
      if (!ratio) {
        applyCropRect({ x: 0.08, y: 0.08, width: 0.84, height: 0.84 });
        showToast('Crop set to Free ratio');
        return;
      }
      const docRatio = activeDoc.width / Math.max(1, activeDoc.height);
      let w = 0.9;
      let h = (w * docRatio) / ratio;
      if (h > 0.9) {
        h = 0.9;
        w = (h * ratio) / docRatio;
      }
      applyCropRect({
        x: Math.max(0, (1 - w) * 0.5),
        y: Math.max(0, (1 - h) * 0.5),
        width: w,
        height: h,
      });
      showToast(`Crop ratio set to ${label}`);
    };

    return (
      <div
        data-testid="contextual-task-bar"
        className="pointer-events-auto flex flex-wrap items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-zinc-950/92 border border-zinc-700/80 shadow-xl backdrop-blur-md text-[11px] text-zinc-100"
      >
        <span className="flex items-center gap-1 text-sky-400 font-semibold pr-1 border-r border-zinc-700">
          <Crop className="w-3.5 h-3.5" /> Crop
        </span>
        {[
          [null, 'Free'],
          [1, '1:1'],
          [4 / 5, '4:5'],
          [16 / 9, '16:9'],
          [3 / 2, '3:2'],
        ].map(([r, label]) => (
          <button
            key={String(label)}
            type="button"
            onClick={() => setAspect(r as number | null, String(label))}
            className="px-2 py-0.5 rounded-md bg-zinc-800 hover:bg-zinc-700 text-[10px] font-medium"
          >
            {String(label)}
          </button>
        ))}
        <label className="flex items-center gap-1.5 pl-1 border-l border-zinc-700 text-[10px] text-zinc-300">
          <span>Straighten</span>
          <input
            type="range"
            min={-15}
            max={15}
            step={0.5}
            value={straighten}
            onChange={(e) => updateTransform({ straighten: Number(e.target.value) })}
            className="w-16 accent-sky-400"
          />
          <span className="font-mono-nums w-8 text-right">{straighten}°</span>
        </label>
        <button
          type="button"
          onClick={() => onOpenGenerativeFill('expand')}
          className="px-2 py-1 rounded-md bg-violet-600 hover:bg-violet-500 text-white font-semibold flex items-center gap-1"
        >
          <Expand className="w-3 h-3" /> Generative Expand
        </button>
        <button
          type="button"
          onClick={() => setActiveTool('move')}
          className="px-2 py-1 rounded-md bg-zinc-800 hover:bg-zinc-700 text-zinc-300"
          title="Exit Crop"
        >
          <X className="w-3 h-3" />
        </button>
      </div>
    );
  }

  return (
    <div
      data-testid="contextual-task-bar"
      className="pointer-events-auto flex flex-wrap items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-zinc-950/92 border border-zinc-700/80 shadow-xl backdrop-blur-md text-[11px] text-zinc-100"
    >
      <button
        type="button"
        onClick={selectSubject}
        className="px-2.5 py-1 rounded-md bg-zinc-800 hover:bg-zinc-700 font-medium flex items-center gap-1"
      >
        <Sparkles className="w-3 h-3 text-sky-400" /> Select Subject
      </button>
      <button
        type="button"
        onClick={() => void performBackgroundRemoval()}
        className="px-2.5 py-1 rounded-md bg-zinc-800 hover:bg-zinc-700 font-medium flex items-center gap-1"
      >
        <Scissors className="w-3 h-3 text-emerald-400" /> Remove Background
      </button>
      <button
        type="button"
        onClick={() => onOpenGenerativeFill('fill')}
        className="px-2.5 py-1 rounded-md bg-violet-600 hover:bg-violet-500 text-white font-semibold flex items-center gap-1"
      >
        <Wand2 className="w-3 h-3" /> Generative Fill
      </button>
      <button
        type="button"
        onClick={() => setSelectAndMaskModalOpen(true)}
        title="Select & Mask (Alt+Ctrl+R)"
        className="px-2 py-1 rounded-md bg-zinc-800 hover:bg-zinc-700 text-zinc-200"
      >
        Refine Edges
      </button>
      {selection && (
        <>
          <button
            type="button"
            onClick={() => void performObjectRemoval()}
            className="px-2 py-1 rounded-md bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/40 flex items-center gap-1"
          >
            <Eraser className="w-3 h-3" /> Remove Object
          </button>
          <button
            type="button"
            onClick={invertActiveSelection}
            className="px-2 py-1 rounded-md bg-zinc-800 hover:bg-zinc-700 text-zinc-200 flex items-center gap-1"
            title="Invert Selection (Ctrl+Shift+I)"
          >
            <FlipHorizontal className="w-3 h-3" /> Invert
          </button>
          <button
            type="button"
            onClick={() => setSelection(null)}
            className="p-1 rounded-md bg-zinc-800 hover:bg-zinc-700 text-zinc-400"
            title="Deselect (Ctrl+D)"
            aria-label="Clear Selection"
          >
            <X className="w-3 h-3" />
          </button>
        </>
      )}
    </div>
  );
};
