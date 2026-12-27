import React, { useState } from 'react';
import {
  Crop,
  Eraser,
  Expand,
  FlipHorizontal,
  Scissors,
  SlidersHorizontal,
  Sparkles,
  Wand2,
  X,
} from 'lucide-react';
import { useEditor } from '../state/EditorContext';
import {
  computeSubjectSegmentationMask,
  softMaskToSelectionRect,
} from '../services/selectEngine';
import { applyOfflineGenerativeFill } from '../services/generativeOffline';
import { loadImageElement } from '../services/samplePhotos';
import { NumericStepperInput } from './NumericStepperInput';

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
    addLayer,
    showToast,
  } = useEditor();

  const [inlinePromptOpen, setInlinePromptOpen] = useState(false);
  const [inlinePrompt, setInlinePrompt] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);

  if (!activeDoc) return null;

  const runInlineGenerativeFill = async () => {
    if (!selection || isGenerating) return;
    setIsGenerating(true);
    try {
      const baseLayer = activeDoc.layers.find((l) => l.id === activeDoc.selectedLayerId && l.rasterDataUrl);
      const srcUrl = baseLayer?.rasterDataUrl ?? activeDoc.originalDataUrl;
      const img = await loadImageElement(srcUrl);
      const maxDim = 960;
      const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
      const w = Math.max(64, Math.round((img.width || 640) * scale));
      const h = Math.max(64, Math.round((img.height || 480) * scale));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) throw new Error('Canvas unavailable');
      ctx.drawImage(img, 0, 0, w, h);
      const imgData = ctx.getImageData(0, 0, w, h);
      const out = applyOfflineGenerativeFill(imgData.data, w, h, selection, inlinePrompt);
      const outData = new ImageData(new Uint8ClampedArray(out), w, h);
      ctx.putImageData(outData, 0, 0);
      addLayer('image', {
        name: inlinePrompt.trim() ? `Gen Fill: ${inlinePrompt.trim().slice(0, 20)}` : 'Generative Fill',
        rasterDataUrl: canvas.toDataURL('image/png'),
      });
      setInlinePrompt('');
      setInlinePromptOpen(false);
      showToast('Generative Fill added as a new layer');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to apply Generative Fill');
    } finally {
      setIsGenerating(false);
    }
  };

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
        className="pointer-events-auto flex flex-wrap items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#26262a]/95 border border-[#424249] shadow-2xl backdrop-blur-md text-[11px] text-zinc-100"
      >
        <span className="flex items-center gap-1 text-sky-400 font-semibold pr-1 border-r border-[#3f3f46]">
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
            className="px-2 py-0.5 rounded-xs bg-[#34343a] hover:bg-[#414149] text-[10px] font-medium"
          >
            {String(label)}
          </button>
        ))}
        <div className="flex items-center gap-1.5 pl-1 border-l border-[#3f3f46] text-[10px] text-zinc-300">
          <span>Straighten</span>
          <NumericStepperInput
            ariaLabel="Straighten Angle"
            value={straighten}
            min={-15}
            max={15}
            step={0.5}
            unit="°"
            compact
            widthClass="w-[68px]"
            onChange={(val) => updateTransform({ straighten: val })}
          />
        </div>
        <button
          type="button"
          onClick={() => onOpenGenerativeFill('expand')}
          className="px-2.5 py-1 rounded-full bg-[#1473e6] hover:bg-[#0d66d0] text-white font-semibold flex items-center gap-1 transition-colors"
        >
          <Expand className="w-3 h-3" /> Generative Expand
        </button>
        <button
          type="button"
          onClick={() => setActiveTool('move')}
          className="p-1 rounded-xs bg-[#34343a] hover:bg-[#414149] text-zinc-300"
          title="Exit Crop"
        >
          <X className="w-3 h-3" />
        </button>
      </div>
    );
  }

  if (inlinePromptOpen && selection) {
    return (
      <form
        data-testid="contextual-task-bar"
        onSubmit={(e) => {
          e.preventDefault();
          void runInlineGenerativeFill();
        }}
        className="pointer-events-auto flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#26262a]/95 border border-[#424249] shadow-2xl backdrop-blur-md text-[11px] text-zinc-100 max-w-full"
      >
        <Wand2 className="w-3.5 h-3.5 text-sky-400 shrink-0" />
        <input
          type="text"
          autoFocus
          value={inlinePrompt}
          onChange={(e) => setInlinePrompt(e.target.value)}
          placeholder="What would you like to generate? (Optional)"
          aria-label="Generative Fill Prompt"
          className="w-56 sm:w-64 px-2 py-1 rounded-xs bg-[#19191b] border border-[#3e3e46] focus:border-[#1473e6] focus:outline-none text-[11px] text-zinc-100 placeholder:text-zinc-500"
        />
        <button
          type="button"
          onClick={() => {
            setInlinePromptOpen(false);
            setInlinePrompt('');
          }}
          className="px-2.5 py-1 rounded-full bg-[#34343a] hover:bg-[#414149] text-zinc-200 font-medium whitespace-nowrap"
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={isGenerating}
          className="px-3 py-1 rounded-full bg-[#1473e6] hover:bg-[#0d66d0] text-white font-semibold whitespace-nowrap disabled:opacity-50"
        >
          {isGenerating ? 'Generating...' : 'Generate'}
        </button>
        <button
          type="button"
          onClick={() => {
            setInlinePromptOpen(false);
            onOpenGenerativeFill('fill');
          }}
          title="Open Full Generative Fill Options"
          aria-label="Open Full Generative Fill Options"
          className="p-1 rounded-xs hover:bg-[#3a3a41] text-zinc-400 hover:text-zinc-100"
        >
          <SlidersHorizontal className="w-3.5 h-3.5" />
        </button>
      </form>
    );
  }

  return (
    <div
      data-testid="contextual-task-bar"
      className="pointer-events-auto flex flex-wrap items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#26262a]/95 border border-[#424249] shadow-2xl backdrop-blur-md text-[11px] text-zinc-100"
    >
      <button
        type="button"
        onClick={selectSubject}
        className="px-2.5 py-1 rounded-full bg-[#34343a] hover:bg-[#414149] font-medium flex items-center gap-1.5 whitespace-nowrap transition-colors"
      >
        <Sparkles className="w-3 h-3 text-sky-400" /> Select Subject
      </button>
      <button
        type="button"
        onClick={() => void performBackgroundRemoval()}
        className="px-2.5 py-1 rounded-full bg-[#34343a] hover:bg-[#414149] font-medium flex items-center gap-1.5 whitespace-nowrap transition-colors"
      >
        <Scissors className="w-3 h-3 text-emerald-400" /> Remove Background
      </button>
      <button
        type="button"
        onClick={() => {
          if (selection) {
            setInlinePromptOpen(true);
          } else {
            onOpenGenerativeFill('fill');
          }
        }}
        className="px-3 py-1 rounded-full bg-[#1473e6] hover:bg-[#0d66d0] text-white font-semibold flex items-center gap-1.5 whitespace-nowrap transition-colors"
      >
        <Wand2 className="w-3 h-3" /> Generative Fill
      </button>
      <button
        type="button"
        onClick={() => setSelectAndMaskModalOpen(true)}
        title="Select & Mask (Alt+Ctrl+R)"
        className="px-2.5 py-1 rounded-full bg-[#34343a] hover:bg-[#414149] text-zinc-200 whitespace-nowrap transition-colors"
      >
        Refine Edges
      </button>
      {selection && (
        <>
          <div className="w-px h-4 bg-[#424249] mx-0.5" />
          <button
            type="button"
            onClick={() => void performObjectRemoval()}
            className="px-2.5 py-1 rounded-full bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/40 flex items-center gap-1 whitespace-nowrap"
          >
            <Eraser className="w-3 h-3" /> Remove Object
          </button>
          <button
            type="button"
            onClick={invertActiveSelection}
            className="px-2.5 py-1 rounded-full bg-[#34343a] hover:bg-[#414149] text-zinc-200 flex items-center gap-1 whitespace-nowrap"
            title="Invert Selection (Ctrl+Shift+I)"
          >
            <FlipHorizontal className="w-3 h-3" /> Invert
          </button>
          <button
            type="button"
            onClick={() => {
              setInlinePromptOpen(false);
              setSelection(null);
            }}
            className="p-1 rounded-full bg-[#34343a] hover:bg-[#414149] text-zinc-300"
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
