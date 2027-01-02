import React, { useEffect, useRef, useState } from 'react';
import { Check, Columns2, Grid2X2, RotateCcw, X, ZoomIn, ZoomOut } from 'lucide-react';
import { useEditor } from '../state/EditorContext';
import { renderDocumentToCanvas } from '../layers/compositor';
import { PresetDefinition } from '../types/editor';
import { useModalEscape } from '../hooks/useModalEscape';
import { useAccessibleDialog } from '../hooks/useAccessibleDialog';

type CompareSlotSource =
  | { kind: 'original' }
  | { kind: 'current' }
  | { kind: 'preset'; presetId: string }
  | { kind: 'history'; index: number };

interface ComparisonLabModalProps {
  open: boolean;
  onClose: () => void;
}

const slotKey = (s: CompareSlotSource): string => {
  if (s.kind === 'preset') return `preset:${s.presetId}`;
  if (s.kind === 'history') return `history:${s.index}`;
  return s.kind;
};

const parseSlotKey = (key: string): CompareSlotSource => {
  if (key.startsWith('preset:')) return { kind: 'preset', presetId: key.slice(7) };
  if (key.startsWith('history:')) return { kind: 'history', index: Number(key.slice(8)) || 0 };
  if (key === 'current') return { kind: 'current' };
  return { kind: 'original' };
};

export const ComparisonLabModal: React.FC<ComparisonLabModalProps> = ({ open, onClose }) => {
  const { activeDoc, activePreset, allPresets, applyPreset, jumpToHistory, showToast } =
    useEditor();
  useModalEscape(open, onClose);
  const dialogRef = useAccessibleDialog<HTMLDivElement>(open);

  const [layout, setLayout] = useState<'2up' | '4up'>('2up');
  const [zoom, setZoom] = useState<number>(1);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const dragOriginRef = useRef<{ x: number; y: number; px: number; py: number } | null>(null);

  const [slots, setSlots] = useState<CompareSlotSource[]>([
    { kind: 'original' },
    { kind: 'current' },
    { kind: 'preset', presetId: allPresets[0]?.id ?? '' },
    { kind: 'preset', presetId: allPresets[1]?.id ?? '' },
  ]);

  const canvasRefs = useRef<Array<HTMLCanvasElement | null>>([null, null, null, null]);

  const visibleCount = layout === '2up' ? 2 : 4;

  useEffect(() => {
    if (!open || !activeDoc) return;
    let cancelled = false;

    const renderSlot = async (idx: number, source: CompareSlotSource) => {
      const canvas = canvasRefs.current[idx];
      if (!canvas) return;
      let preset: PresetDefinition | null = null;
      let intensity = activeDoc.presetIntensity;
      let manual = activeDoc.manualAdjustments;
      let layers = activeDoc.layers;
      let applyEdits = true;

      if (source.kind === 'original') {
        preset = null;
        intensity = 0;
        manual = {};
        applyEdits = false;
      } else if (source.kind === 'current') {
        preset = activePreset;
      } else if (source.kind === 'preset') {
        preset = allPresets.find((p) => p.id === source.presetId) ?? null;
        intensity = 100;
        manual = {};
      } else if (source.kind === 'history') {
        const entry = activeDoc.history[source.index];
        if (entry) {
          preset = entry.presetId
            ? allPresets.find((p) => p.id === entry.presetId) ?? null
            : null;
          intensity = entry.presetIntensity;
          manual = entry.manualAdjustments;
          layers = entry.layers;
        }
      }

      if (cancelled) return;
      await renderDocumentToCanvas(canvas, {
        originalDataUrl: activeDoc.originalDataUrl,
        width: activeDoc.width,
        height: activeDoc.height,
        activePreset: preset,
        presetIntensity: intensity,
        manualAdjustments: manual,
        layers,
        crop: activeDoc.crop,
        maxPreviewDim: 900,
        applyEdits,
      });
    };

    for (let i = 0; i < visibleCount; i++) {
      void renderSlot(i, slots[i] ?? { kind: 'original' });
    }
    return () => {
      cancelled = true;
    };
  }, [open, activeDoc, activePreset, allPresets, slots, visibleCount]);

  if (!open || !activeDoc) return null;

  const updateSlot = (idx: number, key: string) => {
    setSlots((prev) => prev.map((s, i) => (i === idx ? parseSlotKey(key) : s)));
  };

  const applySlotToDoc = (source: CompareSlotSource) => {
    if (source.kind === 'preset' && source.presetId) {
      applyPreset(source.presetId, 100);
      showToast('Applied compared preset to canvas');
      onClose();
    } else if (source.kind === 'history') {
      jumpToHistory(source.index);
      showToast(`Jumped to history step #${source.index + 1}`);
      onClose();
    } else if (source.kind === 'original') {
      applyPreset(null, 0);
      showToast('Cleared preset to compare base');
      onClose();
    }
  };

  return (
    <div
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-label="Multi-View Comparison Lab"
      className="fixed inset-0 z-[65] bg-[#050b12]/96 backdrop-blur-md flex flex-col text-slate-100"
    >
      {/* Header */}
      <div className="px-4 py-3 border-b border-[#1c334c] bg-[#0b1623] flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-2.5">
          <Grid2X2 className="w-4 h-4 text-sky-400" />
          <div>
            <h2 className="text-sm font-semibold">Synced Multi-View Comparison Lab</h2>
            <p className="text-[11px] text-slate-400">
              Drag any viewport to pan all in sync · Zoom {(zoom * 100).toFixed(0)}%
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <div className="inline-flex rounded-lg border border-[#1c334c] bg-[#050b12] p-0.5">
            <button
              type="button"
              aria-pressed={layout === '2up'}
              onClick={() => setLayout('2up')}
              className={`px-2.5 py-1 rounded-md text-[11px] font-medium inline-flex items-center gap-1 ${
                layout === '2up' ? 'bg-sky-600 text-white' : 'text-slate-300 hover:bg-[#1c334c]/60'
              }`}
            >
              <Columns2 className="w-3 h-3" /> 2-Up
            </button>
            <button
              type="button"
              aria-pressed={layout === '4up'}
              onClick={() => setLayout('4up')}
              className={`px-2.5 py-1 rounded-md text-[11px] font-medium inline-flex items-center gap-1 ${
                layout === '4up' ? 'bg-sky-600 text-white' : 'text-slate-300 hover:bg-[#1c334c]/60'
              }`}
            >
              <Grid2X2 className="w-3 h-3" /> 4-Up
            </button>
          </div>

          <button
            type="button"
            aria-label="Zoom out synced views"
            onClick={() => setZoom((z) => Math.max(0.5, Math.round((z - 0.25) * 100) / 100))}
            className="p-1.5 rounded-lg border border-[#1c334c] bg-[#0e1c2c] hover:bg-[#1c334c]"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            aria-label="Zoom in synced views"
            onClick={() => setZoom((z) => Math.min(4, Math.round((z + 0.25) * 100) / 100))}
            className="p-1.5 rounded-lg border border-[#1c334c] bg-[#0e1c2c] hover:bg-[#1c334c]"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => {
              setZoom(1);
              setPan({ x: 0, y: 0 });
            }}
            className="px-2.5 py-1.5 rounded-lg border border-[#1c334c] bg-[#0e1c2c] hover:bg-[#1c334c] text-[11px] font-medium inline-flex items-center gap-1"
          >
            <RotateCcw className="w-3 h-3" /> Reset
          </button>
          <button
            type="button"
            aria-label="Close Comparison Lab"
            onClick={onClose}
            className="p-1.5 rounded-lg border border-[#1c334c] bg-[#0e1c2c] hover:bg-[#1c334c] text-slate-300"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Synced Grid */}
      <div
        className={`flex-1 min-h-0 p-3 grid gap-3 ${
          layout === '2up' ? 'grid-cols-1 md:grid-cols-2' : 'grid-cols-1 sm:grid-cols-2 grid-rows-2'
        }`}
      >
        {Array.from({ length: visibleCount }).map((_, idx) => {
          const source = slots[idx] ?? { kind: 'original' };
          return (
            <div
              key={idx}
              className="flex flex-col min-h-0 rounded-xl border border-[#1c334c] bg-[#0b1623] overflow-hidden"
            >
              <div className="px-2.5 py-1.5 border-b border-[#1c334c] bg-[#0e1c2c] flex items-center justify-between gap-2">
                <select
                  aria-label={`Comparison slot ${idx + 1} source`}
                  value={slotKey(source)}
                  onChange={(e) => updateSlot(idx, e.target.value)}
                  className="bg-[#050b12] border border-[#1c334c] rounded px-2 py-1 text-[11px] text-slate-100 flex-1 min-w-0"
                >
                  <option value="original">Original (Base Image)</option>
                  <option value="current">Current Edit</option>
                  <optgroup label="History Snapshots">
                    {activeDoc.history.map((entry, hIdx) => (
                      <option key={entry.id} value={`history:${hIdx}`}>
                        Step #{hIdx + 1}: {entry.label}
                      </option>
                    ))}
                  </optgroup>
                  <optgroup label="Studio Presets">
                    {allPresets.slice(0, 40).map((p) => (
                      <option key={p.id} value={`preset:${p.id}`}>
                        Preset: {p.name}
                      </option>
                    ))}
                  </optgroup>
                </select>
                {source.kind !== 'current' && (
                  <button
                    type="button"
                    onClick={() => applySlotToDoc(source)}
                    className="px-2 py-1 rounded bg-sky-600 hover:bg-sky-500 text-white text-[10px] font-semibold inline-flex items-center gap-1 shrink-0"
                  >
                    <Check className="w-3 h-3" /> Apply
                  </button>
                )}
              </div>

              <div
                onPointerDown={(e) => {
                  dragOriginRef.current = { x: e.clientX, y: e.clientY, px: pan.x, py: pan.y };
                  e.currentTarget.setPointerCapture?.(e.pointerId);
                }}
                onPointerMove={(e) => {
                  if (!dragOriginRef.current) return;
                  setPan({
                    x: dragOriginRef.current.px + (e.clientX - dragOriginRef.current.x),
                    y: dragOriginRef.current.py + (e.clientY - dragOriginRef.current.y),
                  });
                }}
                onPointerUp={() => {
                  dragOriginRef.current = null;
                }}
                onWheel={(e) => {
                  e.preventDefault();
                  setZoom((z) =>
                    Math.max(0.5, Math.min(4, Math.round((z + (e.deltaY < 0 ? 0.15 : -0.15)) * 100) / 100))
                  );
                }}
                className="flex-1 min-h-0 overflow-hidden flex items-center justify-center bg-[#050b12] cursor-grab active:cursor-grabbing relative"
              >
                <canvas
                  ref={(el) => {
                    canvasRefs.current[idx] = el;
                  }}
                  style={{
                    transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
                    transformOrigin: 'center center',
                  }}
                  className="max-w-full max-h-full object-contain pointer-events-none select-none"
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
