import { useModalEscape } from '../hooks/useModalEscape';
import { useAccessibleDialog } from '../hooks/useAccessibleDialog';
import React, { useEffect, useRef, useState } from 'react';
import { Pause, Play, SplitSquareHorizontal, X } from 'lucide-react';
import { useEditor } from '../state/EditorContext';
import { translate } from '../i18n/translations';
import { renderDocumentToCanvas } from '../layers/compositor';

export const BeforeAfterModal: React.FC = () => {
  const { activeDoc, activePreset, comparisonMode, setComparisonMode, language } = useEditor();
  useModalEscape(comparisonMode === 'fullscreen', () => setComparisonMode('none'));
  const dialogRef = useAccessibleDialog<HTMLDivElement>(comparisonMode === 'fullscreen');

  const [split, setSplit] = useState(50);
  const [dragging, setDragging] = useState(false);
  const [autoSweep, setAutoSweep] = useState(false);
  const beforeRef = useRef<HTMLCanvasElement | null>(null);
  const afterRef = useRef<HTMLCanvasElement | null>(null);
  const wrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (comparisonMode !== 'fullscreen' || !activeDoc) return;
    (async () => {
      if (afterRef.current) {
        await renderDocumentToCanvas(afterRef.current, {
          originalDataUrl: activeDoc.originalDataUrl,
          width: activeDoc.width,
          height: activeDoc.height,
          activePreset,
          presetIntensity: activeDoc.presetIntensity,
          manualAdjustments: activeDoc.manualAdjustments,
          layers: activeDoc.layers,
          crop: activeDoc.crop,
          maxPreviewDim: 1600,
          applyEdits: true,
        });
      }
      if (beforeRef.current) {
        await renderDocumentToCanvas(beforeRef.current, {
          originalDataUrl: activeDoc.originalDataUrl,
          width: activeDoc.width,
          height: activeDoc.height,
          activePreset: null,
          presetIntensity: 0,
          manualAdjustments: {},
          layers: activeDoc.layers,
          crop: activeDoc.crop,
          maxPreviewDim: 1600,
          applyEdits: false,
        });
      }
    })();
  }, [comparisonMode, activeDoc, activePreset]);

  useEffect(() => {
    if (comparisonMode !== 'fullscreen' || !autoSweep) return;
    let rafId = 0;
    const t0 = performance.now();
    const tick = (now: number) => {
      const elapsedSec = (now - t0) / 1000;
      const wave = 50 + Math.sin(elapsedSec * 1.45) * 38;
      setSplit(Math.max(8, Math.min(92, wave)));
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [comparisonMode, autoSweep]);

  if (comparisonMode !== 'fullscreen' || !activeDoc) return null;

  return (
    <div ref={dialogRef} role="dialog"
      aria-modal="true"
      aria-label={translate(language, 'modal.beforeAfter')}
      className="fixed inset-0 z-50 bg-zinc-950/95 backdrop-blur-md flex flex-col studio-modal-enter">
      <div className="flex items-center justify-between px-6 py-3 border-b border-zinc-800">
        <div className="flex items-center gap-3 text-sm">
          <span className="font-display font-semibold text-zinc-100">{translate(language, 'modal.beforeAfter')}</span>
          <span className="text-zinc-500">·</span>
          <span className="text-zinc-400">
            {activePreset ? `${activePreset.name} (${activeDoc.presetIntensity}%)` : 'Manual Adjustments'}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setAutoSweep((s) => !s)}
            className={`px-3 py-1.5 rounded-md text-xs font-medium flex items-center gap-1.5 whitespace-nowrap ${
              autoSweep
                ? 'bg-sky-600 text-white font-semibold'
                : 'bg-zinc-800 hover:bg-zinc-700 text-zinc-100'
            }`}
          >
            {autoSweep ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            {autoSweep ? 'Stop Sweep' : 'Auto Sweep'}
          </button>
          <button
            type="button"
            onClick={() => {
              setAutoSweep(false);
              setComparisonMode('none');
              window.dispatchEvent(new CustomEvent('photomaster-open-comparison-lab'));
            }}
            className="px-3 py-1.5 rounded-md bg-[#0e1c2c] border border-[#1c334c] hover:bg-[#1c334c] text-sky-300 text-xs font-medium whitespace-nowrap"
          >
            2-Up / 4-Up Lab
          </button>
          <button
            onClick={() => {
              setAutoSweep(false);
              setComparisonMode('none');
            }}
            className="px-3 py-1.5 rounded-md bg-zinc-800 hover:bg-zinc-700 text-zinc-100 text-xs font-medium flex items-center gap-1.5"
          >
            <X className="w-4 h-4" /> Close
          </button>
        </div>
      </div>

      <div className="flex-1 flex items-center justify-center p-6 overflow-hidden">
        <div
          ref={wrapRef}
          onPointerMove={(e) => {
            if (!dragging || !wrapRef.current) return;
            const rect = wrapRef.current.getBoundingClientRect();
            setSplit(Math.max(2, Math.min(98, ((e.clientX - rect.left) / rect.width) * 100)));
          }}
          onPointerUp={() => setDragging(false)}
          onPointerLeave={() => setDragging(false)}
          className="relative inline-block max-w-full max-h-full select-none shadow-2xl"
        >
          <canvas ref={afterRef} className="block max-w-[90vw] max-h-[82vh] w-auto h-auto rounded" />
          <canvas
            ref={beforeRef}
            className="absolute inset-0 w-full h-full pointer-events-none rounded"
            style={{ clipPath: `inset(0 ${100 - split}% 0 0)` }}
          />
          <div
            onPointerDown={() => {
              setAutoSweep(false);
              setDragging(true);
            }}
            className="absolute top-0 bottom-0 w-0.5 bg-sky-400 cursor-ew-resize"
            style={{ left: `${split}%` }}
          >
            <div className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-8 h-8 rounded-full bg-sky-600 text-white flex items-center justify-center shadow-lg">
              <SplitSquareHorizontal className="w-4 h-4" />
            </div>
          </div>
          <div className="absolute top-3 left-3 px-2 py-1 rounded bg-black/70 text-xs text-zinc-200 pointer-events-none">
            Original
          </div>
          <div className="absolute top-3 right-3 px-2 py-1 rounded bg-black/70 text-xs text-sky-400 pointer-events-none">
            After
          </div>
        </div>
      </div>
    </div>
  );
};
