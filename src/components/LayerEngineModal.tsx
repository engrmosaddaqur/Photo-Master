import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowDownToLine,
  ArrowUp,
  ArrowUpToLine,
  Box,
  Download,
  FolderTree,
  Layers,
  Lock,
  Palette,
  RefreshCw,
  Scissors,
  Sparkles,
  Sun,
  Upload,
  X,
} from 'lucide-react';
import { useEditor } from '../state/EditorContext';
import {
  BlendMode,
  FillGeneratorConfig,
  LayerEffects,
  LayerLockFlags,
  PatternStampPreset,
} from '../types/editor';
import {
  CORE_BLEND_MODES,
  buildLayerTree,
  canEditLayer,
  flattenLayerTree,
} from '../layers/layerEngine';

export type LayerEngineTab = 'styles' | 'fill' | 'masks-locks' | 'smart' | 'tree';

interface LayerEngineModalProps {
  open: boolean;
  initialTab?: LayerEngineTab;
  onClose: () => void;
}

const TABS: Array<{ id: LayerEngineTab; label: string; icon: React.ReactNode }> = [
  { id: 'styles', label: 'Layer Style (FX)', icon: <Sparkles className="h-3.5 w-3.5" /> },
  { id: 'fill', label: 'New Fill Layer', icon: <Palette className="h-3.5 w-3.5" /> },
  { id: 'masks-locks', label: 'Group, Mask & Locks', icon: <Lock className="h-3.5 w-3.5" /> },
  { id: 'smart', label: 'Smart Objects', icon: <Box className="h-3.5 w-3.5" /> },
  { id: 'tree', label: 'Scene Tree & Tiles', icon: <FolderTree className="h-3.5 w-3.5" /> },
];

export const LayerEngineModal: React.FC<LayerEngineModalProps> = ({
  open,
  initialTab = 'styles',
  onClose,
}) => {
  const {
    activeDoc,
    updateLayerProps,
    updateLayerEffects,
    addFillLayer,
    createMaskFromTransparency,
    toggleClippingMask,
    convertLayerToSmartObject,
    arrangeActiveLayer,
    stampVisibleLayer,
    mergeDownLayer,
    flattenAllLayers,
    lastTileReport,
    showToast,
  } = useEditor();

  const [tab, setTab] = useState<LayerEngineTab>(initialTab);
  const [fillKind, setFillKind] = useState<'solid' | 'gradient' | 'pattern'>('solid');
  const [fillColor, setFillColor] = useState('#0ea5e9');
  const [fillColor2, setFillColor2] = useState('#6366f1');
  const [fillAngle, setFillAngle] = useState(120);
  const [fillPattern, setFillPattern] = useState<PatternStampPreset>('checker');
  const [fillScale, setFillScale] = useState(16);
  const replaceInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) setTab(initialTab);
  }, [open, initialTab]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const selectedLayer = useMemo(
    () => activeDoc?.layers.find((l) => l.id === activeDoc.selectedLayerId) ?? null,
    [activeDoc]
  );

  const flatTree = useMemo(
    () => (activeDoc ? flattenLayerTree(buildLayerTree(activeDoc.layers)) : []),
    [activeDoc]
  );

  if (!open || !activeDoc) return null;

  const fx: LayerEffects = selectedLayer?.effects ?? {};
  const globalLight = fx.globalLightAngle ?? 120;

  const patchFx = (patch: Partial<LayerEffects>) => {
    if (!selectedLayer) return;
    updateLayerEffects(selectedLayer.id, { ...fx, ...patch }, true);
  };

  const patchLock = (key: keyof LayerLockFlags, val: boolean) => {
    if (!selectedLayer) return;
    const nextFlags: LayerLockFlags = { ...(selectedLayer.lockFlags ?? {}), [key]: val };
    updateLayerProps(selectedLayer.id, {
      lockFlags: nextFlags,
      locked: Boolean(nextFlags.all),
    });
  };

  const handleCreateFill = () => {
    const cfg: FillGeneratorConfig =
      fillKind === 'solid'
        ? { kind: 'solid', color: fillColor }
        : fillKind === 'gradient'
          ? {
              kind: 'gradient',
              angleDeg: fillAngle,
              gradientStops: [
                { offset: 0, color: fillColor },
                { offset: 1, color: fillColor2 },
              ],
            }
          : { kind: 'pattern', patternKind: fillPattern, color: fillColor, scale: fillScale };
    addFillLayer(cfg);
    onClose();
  };

  const handleReplaceSmartContents = (file: File) => {
    if (!selectedLayer) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        updateLayerProps(selectedLayer.id, {
          isSmartObject: true,
          rasterDataUrl: reader.result,
          smartOriginalDataUrl: reader.result,
        });
        showToast(`Replaced Smart Object contents with "${file.name}"`);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleExportSmartContents = () => {
    if (!selectedLayer) return;
    const payload = {
      id: selectedLayer.id,
      name: selectedLayer.name,
      isSmartObject: selectedLayer.isSmartObject,
      blendMode: selectedLayer.blendMode,
      opacity: selectedLayer.opacity,
      fillOpacity: selectedLayer.fillOpacity ?? 100,
      effects: selectedLayer.effects,
      smartFilters: selectedLayer.smartFilters ?? [],
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${selectedLayer.name.replace(/\s+/g, '_')}.smartlayer.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast(`Exported Smart Object spec for "${selectedLayer.name}"`);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
      role="dialog"
      aria-label="Layer Engine & FX Studio"
    >
      <div className="w-full max-w-5xl rounded-2xl border border-zinc-700 bg-zinc-950 text-zinc-100 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3 border-b border-zinc-800 bg-zinc-900/80">
          <div className="flex items-center gap-2.5">
            <Layers className="h-4 w-4 text-sky-400" />
            <div>
              <h2 className="text-sm font-semibold">Layer Engine, FX &amp; Scene Graph Studio</h2>
              <p className="text-[11px] text-zinc-400">
                Active: <strong className="text-zinc-200">{selectedLayer?.name ?? 'None'}</strong> · Premultiplied Alpha · Pass-Through vs Normal Isolation
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Layer Engine Studio"
            className="p-1.5 rounded-lg text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex items-center gap-1 px-4 py-2 border-b border-zinc-800 bg-zinc-900/50 overflow-x-auto">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap ${
                tab === t.id ? 'bg-sky-600 text-white' : 'text-zinc-300 hover:bg-zinc-800'
              }`}
            >
              {t.icon}
              {t.label}
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 text-xs space-y-5">
          {tab === 'styles' && selectedLayer && (
            <div className="space-y-4">
              {/* Opacity vs Fill & Global Light */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 p-4 rounded-xl bg-zinc-900/70 border border-zinc-800">
                <label className="space-y-1">
                  <div className="flex justify-between">
                    <span>Opacity (Content + FX)</span>
                    <span className="font-mono text-sky-400">{selectedLayer.opacity}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={selectedLayer.opacity}
                    onChange={(e) => updateLayerProps(selectedLayer.id, { opacity: Number(e.target.value) })}
                    className="w-full accent-sky-500"
                  />
                </label>
                <label className="space-y-1">
                  <div className="flex justify-between">
                    <span>Fill (Content only, keeps FX)</span>
                    <span className="font-mono text-emerald-400">{selectedLayer.fillOpacity ?? 100}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={selectedLayer.fillOpacity ?? 100}
                    onChange={(e) => updateLayerProps(selectedLayer.id, { fillOpacity: Number(e.target.value) })}
                    className="w-full accent-emerald-500"
                  />
                </label>
                <label className="space-y-1">
                  <div className="flex justify-between">
                    <span className="flex items-center gap-1"><Sun className="h-3 w-3 text-amber-400" /> Global Light Angle</span>
                    <span className="font-mono text-amber-400">{globalLight}°</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={360}
                    value={globalLight}
                    onChange={(e) => patchFx({ globalLightAngle: Number(e.target.value) })}
                    className="w-full accent-amber-500"
                  />
                </label>
              </div>

              {/* Blend Mode quick matrix */}
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-zinc-400 mr-1">Blend Mode:</span>
                {CORE_BLEND_MODES.map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => updateLayerProps(selectedLayer.id, { blendMode: m as BlendMode })}
                    className={`px-2 py-1 rounded text-[11px] capitalize border ${
                      selectedLayer.blendMode === m
                        ? 'bg-sky-600/20 border-sky-500 text-sky-200 font-medium'
                        : 'bg-zinc-900 border-zinc-800 text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    {m === 'source-over' ? 'Normal' : m.replace('-', ' ')}
                  </button>
                ))}
              </div>

              {/* Full 9 Photoshop FX Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {/* Drop Shadow */}
                <div className="p-3 rounded-xl bg-zinc-900/60 border border-zinc-800 space-y-2">
                  <label className="flex items-center justify-between font-medium">
                    <span>Drop Shadow</span>
                    <input
                      type="checkbox"
                      checked={Boolean(fx.dropShadow?.enabled)}
                      onChange={(e) =>
                        patchFx({
                          dropShadow: {
                            offsetX: 6,
                            offsetY: 8,
                            blur: 14,
                            color: '#000000',
                            opacity: 65,
                            useGlobalLight: true,
                            ...fx.dropShadow,
                            enabled: e.target.checked,
                          },
                        })
                      }
                    />
                  </label>
                  {fx.dropShadow?.enabled && (
                    <div className="space-y-1.5 text-[11px]">
                      <input type="range" min={0} max={40} value={fx.dropShadow.blur} onChange={(e) => patchFx({ dropShadow: { ...fx.dropShadow!, blur: Number(e.target.value) } })} className="w-full accent-sky-500" />
                      <div className="flex justify-between text-zinc-400"><span>Blur {fx.dropShadow.blur}px</span><span>Op {fx.dropShadow.opacity}%</span></div>
                      <input type="range" min={10} max={100} value={fx.dropShadow.opacity} onChange={(e) => patchFx({ dropShadow: { ...fx.dropShadow!, opacity: Number(e.target.value) } })} className="w-full accent-sky-500" />
                    </div>
                  )}
                </div>

                {/* Inner Shadow */}
                <div className="p-3 rounded-xl bg-zinc-900/60 border border-zinc-800 space-y-2">
                  <label className="flex items-center justify-between font-medium">
                    <span>Inner Shadow</span>
                    <input
                      type="checkbox"
                      checked={Boolean(fx.innerShadow?.enabled)}
                      onChange={(e) =>
                        patchFx({
                          innerShadow: {
                            offsetX: 4,
                            offsetY: 4,
                            blur: 8,
                            color: '#000000',
                            opacity: 55,
                            useGlobalLight: true,
                            ...fx.innerShadow,
                            enabled: e.target.checked,
                          },
                        })
                      }
                    />
                  </label>
                  {fx.innerShadow?.enabled && (
                    <input type="range" min={10} max={100} value={fx.innerShadow.opacity} onChange={(e) => patchFx({ innerShadow: { ...fx.innerShadow!, opacity: Number(e.target.value) } })} className="w-full accent-sky-500" />
                  )}
                </div>

                {/* Outer Glow */}
                <div className="p-3 rounded-xl bg-zinc-900/60 border border-zinc-800 space-y-2">
                  <label className="flex items-center justify-between font-medium">
                    <span>Outer Glow</span>
                    <input
                      type="checkbox"
                      checked={Boolean(fx.outerGlow?.enabled)}
                      onChange={(e) =>
                        patchFx({
                          outerGlow: {
                            blur: 16,
                            color: '#38bdf8',
                            opacity: 75,
                            ...fx.outerGlow,
                            enabled: e.target.checked,
                          },
                        })
                      }
                    />
                  </label>
                  {fx.outerGlow?.enabled && (
                    <div className="flex items-center gap-2">
                      <input type="color" value={fx.outerGlow.color} onChange={(e) => patchFx({ outerGlow: { ...fx.outerGlow!, color: e.target.value } })} className="h-6 w-8 rounded bg-transparent border border-zinc-700" />
                      <input type="range" min={2} max={40} value={fx.outerGlow.blur} onChange={(e) => patchFx({ outerGlow: { ...fx.outerGlow!, blur: Number(e.target.value) } })} className="flex-1 accent-sky-500" />
                    </div>
                  )}
                </div>

                {/* Inner Glow */}
                <div className="p-3 rounded-xl bg-zinc-900/60 border border-zinc-800 space-y-2">
                  <label className="flex items-center justify-between font-medium">
                    <span>Inner Glow</span>
                    <input
                      type="checkbox"
                      checked={Boolean(fx.innerGlow?.enabled)}
                      onChange={(e) =>
                        patchFx({
                          innerGlow: {
                            blur: 12,
                            color: '#fde68a',
                            opacity: 60,
                            ...fx.innerGlow,
                            enabled: e.target.checked,
                          },
                        })
                      }
                    />
                  </label>
                  {fx.innerGlow?.enabled && (
                    <div className="flex items-center gap-2">
                      <input type="color" value={fx.innerGlow.color} onChange={(e) => patchFx({ innerGlow: { ...fx.innerGlow!, color: e.target.value } })} className="h-6 w-8 rounded bg-transparent border border-zinc-700" />
                      <input type="range" min={2} max={40} value={fx.innerGlow.blur} onChange={(e) => patchFx({ innerGlow: { ...fx.innerGlow!, blur: Number(e.target.value) } })} className="flex-1 accent-sky-500" />
                    </div>
                  )}
                </div>

                {/* Bevel & Emboss */}
                <div className="p-3 rounded-xl bg-zinc-900/60 border border-zinc-800 space-y-2">
                  <label className="flex items-center justify-between font-medium">
                    <span>Bevel &amp; Emboss</span>
                    <input
                      type="checkbox"
                      checked={Boolean(fx.bevelEmboss?.enabled)}
                      onChange={(e) =>
                        patchFx({
                          bevelEmboss: {
                            depth: 4,
                            highlightOpacity: 55,
                            shadowOpacity: 45,
                            useGlobalLight: true,
                            ...fx.bevelEmboss,
                            enabled: e.target.checked,
                          },
                        })
                      }
                    />
                  </label>
                  {fx.bevelEmboss?.enabled && (
                    <input type="range" min={1} max={18} value={fx.bevelEmboss.depth} onChange={(e) => patchFx({ bevelEmboss: { ...fx.bevelEmboss!, depth: Number(e.target.value) } })} className="w-full accent-sky-500" />
                  )}
                </div>

                {/* Stroke */}
                <div className="p-3 rounded-xl bg-zinc-900/60 border border-zinc-800 space-y-2">
                  <label className="flex items-center justify-between font-medium">
                    <span>Stroke</span>
                    <input
                      type="checkbox"
                      checked={Boolean(fx.stroke?.enabled)}
                      onChange={(e) =>
                        patchFx({
                          stroke: {
                            width: 3,
                            color: '#ffffff',
                            opacity: 100,
                            ...fx.stroke,
                            enabled: e.target.checked,
                          },
                        })
                      }
                    />
                  </label>
                  {fx.stroke?.enabled && (
                    <div className="flex items-center gap-2">
                      <input type="color" value={fx.stroke.color} onChange={(e) => patchFx({ stroke: { ...fx.stroke!, color: e.target.value } })} className="h-6 w-8 rounded bg-transparent border border-zinc-700" />
                      <input type="range" min={1} max={24} value={fx.stroke.width} onChange={(e) => patchFx({ stroke: { ...fx.stroke!, width: Number(e.target.value) } })} className="flex-1 accent-sky-500" />
                    </div>
                  )}
                </div>

                {/* Color Overlay */}
                <div className="p-3 rounded-xl bg-zinc-900/60 border border-zinc-800 space-y-2">
                  <label className="flex items-center justify-between font-medium">
                    <span>Color Overlay</span>
                    <input
                      type="checkbox"
                      checked={Boolean(fx.colorOverlay?.enabled)}
                      onChange={(e) =>
                        patchFx({
                          colorOverlay: {
                            color: '#f59e0b',
                            opacity: 50,
                            ...fx.colorOverlay,
                            enabled: e.target.checked,
                          },
                        })
                      }
                    />
                  </label>
                  {fx.colorOverlay?.enabled && (
                    <div className="flex items-center gap-2">
                      <input type="color" value={fx.colorOverlay.color} onChange={(e) => patchFx({ colorOverlay: { ...fx.colorOverlay!, color: e.target.value } })} className="h-6 w-8 rounded bg-transparent border border-zinc-700" />
                      <input type="range" min={5} max={100} value={fx.colorOverlay.opacity} onChange={(e) => patchFx({ colorOverlay: { ...fx.colorOverlay!, opacity: Number(e.target.value) } })} className="flex-1 accent-sky-500" />
                    </div>
                  )}
                </div>

                {/* Gradient Overlay */}
                <div className="p-3 rounded-xl bg-zinc-900/60 border border-zinc-800 space-y-2">
                  <label className="flex items-center justify-between font-medium">
                    <span>Gradient Overlay</span>
                    <input
                      type="checkbox"
                      checked={Boolean(fx.gradientOverlay?.enabled)}
                      onChange={(e) =>
                        patchFx({
                          gradientOverlay: {
                            angleDeg: 120,
                            opacity: 60,
                            stops: [
                              { offset: 0, color: '#38bdf8' },
                              { offset: 1, color: '#6366f1' },
                            ],
                            ...fx.gradientOverlay,
                            enabled: e.target.checked,
                          },
                        })
                      }
                    />
                  </label>
                  {fx.gradientOverlay?.enabled && (
                    <input type="range" min={5} max={100} value={fx.gradientOverlay.opacity} onChange={(e) => patchFx({ gradientOverlay: { ...fx.gradientOverlay!, opacity: Number(e.target.value) } })} className="w-full accent-sky-500" />
                  )}
                </div>

                {/* Pattern Overlay */}
                <div className="p-3 rounded-xl bg-zinc-900/60 border border-zinc-800 space-y-2">
                  <label className="flex items-center justify-between font-medium">
                    <span>Pattern Overlay</span>
                    <input
                      type="checkbox"
                      checked={Boolean(fx.patternOverlay?.enabled)}
                      onChange={(e) =>
                        patchFx({
                          patternOverlay: {
                            patternKind: 'checker',
                            scale: 16,
                            opacity: 35,
                            ...fx.patternOverlay,
                            enabled: e.target.checked,
                          },
                        })
                      }
                    />
                  </label>
                  {fx.patternOverlay?.enabled && (
                    <select
                      value={fx.patternOverlay.patternKind}
                      onChange={(e) =>
                        patchFx({ patternOverlay: { ...fx.patternOverlay!, patternKind: e.target.value as PatternStampPreset } })
                      }
                      className="w-full bg-zinc-950 border border-zinc-700 rounded px-2 py-1 text-[11px]"
                    >
                      <option value="checker">Checker</option>
                      <option value="stripes">Stripes</option>
                      <option value="grid">Grid</option>
                      <option value="dots">Dots</option>
                      <option value="crosshatch">Crosshatch</option>
                    </select>
                  )}
                </div>
              </div>
            </div>
          )}

          {tab === 'fill' && (
            <div className="max-w-xl mx-auto space-y-4">
              <div className="grid grid-cols-3 gap-2">
                {(['solid', 'gradient', 'pattern'] as const).map((k) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setFillKind(k)}
                    className={`py-2.5 rounded-xl border capitalize font-medium ${
                      fillKind === k
                        ? 'bg-sky-600/20 border-sky-500 text-sky-200'
                        : 'bg-zinc-900 border-zinc-800 text-zinc-300'
                    }`}
                  >
                    {k} Fill
                  </button>
                ))}
              </div>
              <div className="p-4 rounded-xl bg-zinc-900/70 border border-zinc-800 space-y-3">
                <div className="flex items-center gap-3">
                  <label className="flex items-center gap-2">
                    <span>Primary</span>
                    <input type="color" value={fillColor} onChange={(e) => setFillColor(e.target.value)} className="h-7 w-10 rounded" />
                  </label>
                  {fillKind === 'gradient' && (
                    <label className="flex items-center gap-2">
                      <span>End</span>
                      <input type="color" value={fillColor2} onChange={(e) => setFillColor2(e.target.value)} className="h-7 w-10 rounded" />
                    </label>
                  )}
                </div>
                {fillKind === 'gradient' && (
                  <label className="block space-y-1">
                    <div className="flex justify-between"><span>Gradient Angle</span><span className="font-mono text-sky-400">{fillAngle}°</span></div>
                    <input type="range" min={0} max={360} value={fillAngle} onChange={(e) => setFillAngle(Number(e.target.value))} className="w-full accent-sky-500" />
                  </label>
                )}
                {fillKind === 'pattern' && (
                  <div className="grid grid-cols-2 gap-3">
                    <select value={fillPattern} onChange={(e) => setFillPattern(e.target.value as PatternStampPreset)} className="bg-zinc-950 border border-zinc-700 rounded px-2 py-1.5">
                      <option value="checker">Checker</option>
                      <option value="stripes">Stripes</option>
                      <option value="grid">Grid</option>
                      <option value="dots">Dots</option>
                      <option value="crosshatch">Crosshatch</option>
                      <option value="carbon">Carbon</option>
                    </select>
                    <input type="range" min={6} max={48} value={fillScale} onChange={(e) => setFillScale(Number(e.target.value))} className="accent-sky-500" />
                  </div>
                )}
                <button
                  type="button"
                  onClick={handleCreateFill}
                  className="w-full py-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-white font-medium"
                >
                  Create Procedural Fill Layer
                </button>
              </div>
              <p className="text-[11px] text-zinc-400 text-center">
                Procedural Fill Layers render mathematically at any resolution without storing heavy raster bitmaps.
              </p>
            </div>
          )}

          {tab === 'masks-locks' && selectedLayer && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="p-4 rounded-xl bg-zinc-900/70 border border-zinc-800 space-y-3">
                <h3 className="font-semibold text-zinc-200">Granular Lock Permissions</h3>
                {([
                  ['transparency', 'Lock Transparent Pixels'],
                  ['pixels', 'Lock Image Pixels'],
                  ['position', 'Lock Position / Transform'],
                  ['all', 'Lock All'],
                ] as Array<[keyof LayerLockFlags, string]>).map(([k, label]) => (
                  <label key={k} className="flex items-center justify-between py-1 cursor-pointer">
                    <span>{label}</span>
                    <input
                      type="checkbox"
                      checked={Boolean(selectedLayer.lockFlags?.[k] || (k === 'all' && selectedLayer.locked))}
                      onChange={(e) => patchLock(k, e.target.checked)}
                      className="accent-amber-500"
                    />
                  </label>
                ))}
                <div className="pt-2 border-t border-zinc-800 text-[11px] text-zinc-400">
                  Paint: {canEditLayer(selectedLayer, 'paint') ? 'Allowed' : 'Locked'} · Transform: {canEditLayer(selectedLayer, 'transform') ? 'Allowed' : 'Locked'}
                </div>
              </div>

              <div className="p-4 rounded-xl bg-zinc-900/70 border border-zinc-800 space-y-3">
                <h3 className="font-semibold text-zinc-200">Masking &amp; Group Isolation</h3>
                <button
                  type="button"
                  onClick={() => void createMaskFromTransparency(selectedLayer.id)}
                  className="w-full py-2 px-3 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-left flex items-center gap-2"
                >
                  <Scissors className="h-3.5 w-3.5 text-sky-400" />
                  Layer Mask: Create from Transparency
                </button>
                <button
                  type="button"
                  onClick={() => toggleClippingMask(selectedLayer.id)}
                  className="w-full py-2 px-3 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-left"
                >
                  {selectedLayer.clippingMask ? 'Release Clipping Mask' : 'Create Clipping Mask (out = src × base.alpha)'}
                </button>
                <div className="space-y-1">
                  <span className="text-zinc-400">Vector Mask (Bezier Path)</span>
                  <select
                    value={selectedLayer.vectorMaskPathId ?? ''}
                    onChange={(e) =>
                      updateLayerProps(selectedLayer.id, { vectorMaskPathId: e.target.value || undefined })
                    }
                    className="w-full bg-zinc-950 border border-zinc-700 rounded px-2 py-1.5"
                  >
                    <option value="">None (No Vector Mask)</option>
                    {(activeDoc.savedPaths ?? []).map((p) => (
                      <option key={p.id} value={p.id}>{p.name}</option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1 pt-2 border-t border-zinc-800">
                  <span className="text-zinc-400">Group Isolation Mode</span>
                  <div className="grid grid-cols-2 gap-2">
                    {(['pass-through', 'normal'] as const).map((iso) => (
                      <button
                        key={iso}
                        type="button"
                        onClick={() => updateLayerProps(selectedLayer.id, { groupIsolation: iso })}
                        className={`py-1.5 rounded border capitalize text-[11px] ${
                          (selectedLayer.groupIsolation ?? 'pass-through') === iso
                            ? 'bg-sky-600/20 border-sky-500 text-sky-200'
                            : 'bg-zinc-950 border-zinc-800 text-zinc-400'
                        }`}
                      >
                        {iso === 'pass-through' ? 'Pass Through' : 'Normal (Isolated)'}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {tab === 'smart' && selectedLayer && (
            <div className="max-w-xl mx-auto p-5 rounded-xl bg-zinc-900/70 border border-zinc-800 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="font-semibold text-sm">{selectedLayer.name}</h3>
                  <p className="text-[11px] text-zinc-400">
                    Status: {selectedLayer.isSmartObject ? 'Smart Object (Nested Sub-Document)' : 'Standard Layer'} · {selectedLayer.smartFilters?.length ?? 0} Smart Filters
                  </p>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => convertLayerToSmartObject(selectedLayer.id)}
                  className="py-2 px-3 rounded-lg bg-sky-600 hover:bg-sky-500 text-white flex items-center justify-center gap-1.5"
                >
                  <Box className="h-3.5 w-3.5" /> Convert
                </button>
                <button
                  type="button"
                  onClick={() => replaceInputRef.current?.click()}
                  className="py-2 px-3 rounded-lg bg-zinc-800 hover:bg-zinc-700 flex items-center justify-center gap-1.5"
                >
                  <Upload className="h-3.5 w-3.5" /> Replace
                </button>
                <button
                  type="button"
                  onClick={handleExportSmartContents}
                  className="py-2 px-3 rounded-lg bg-zinc-800 hover:bg-zinc-700 flex items-center justify-center gap-1.5"
                >
                  <Download className="h-3.5 w-3.5" /> Export
                </button>
              </div>
              <input
                ref={replaceInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleReplaceSmartContents(f);
                  e.target.value = '';
                }}
              />
            </div>
          )}

          {tab === 'tree' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              <div className="lg:col-span-7 p-4 rounded-xl bg-zinc-900/70 border border-zinc-800 space-y-2">
                <div className="flex items-center justify-between mb-2">
                  <h3 className="font-semibold">Scene Graph (LayerNode Tree)</h3>
                  <div className="flex items-center gap-1">
                    <button type="button" title="Bring to Front" onClick={() => arrangeActiveLayer('front')} className="p-1.5 rounded bg-zinc-800 hover:bg-zinc-700"><ArrowUpToLine className="h-3.5 w-3.5" /></button>
                    <button type="button" title="Bring Forward" onClick={() => arrangeActiveLayer('forward')} className="p-1.5 rounded bg-zinc-800 hover:bg-zinc-700"><ArrowUp className="h-3.5 w-3.5" /></button>
                    <button type="button" title="Send Backward" onClick={() => arrangeActiveLayer('backward')} className="p-1.5 rounded bg-zinc-800 hover:bg-zinc-700"><ArrowDown className="h-3.5 w-3.5" /></button>
                    <button type="button" title="Send to Back" onClick={() => arrangeActiveLayer('back')} className="p-1.5 rounded bg-zinc-800 hover:bg-zinc-700"><ArrowDownToLine className="h-3.5 w-3.5" /></button>
                  </div>
                </div>
                <div className="space-y-1 max-h-[280px] overflow-y-auto">
                  {flatTree.map((n) => (
                    <div
                      key={n.id}
                      style={{ paddingLeft: `${n.depth * 18 + 8}px` }}
                      className={`flex items-center justify-between pr-2 py-1.5 rounded-lg text-[11px] border ${
                        n.id === activeDoc.selectedLayerId
                          ? 'bg-sky-600/20 border-sky-500/60 text-sky-100'
                          : 'bg-zinc-950/60 border-zinc-800/80 text-zinc-300'
                      }`}
                    >
                      <span className="truncate">
                        {n.layer.type === 'group' ? `📁 [${n.groupIsolation}] ` : '• '}
                        {n.layer.name}
                      </span>
                      <span className="font-mono text-zinc-400">
                        {n.layer.blendMode === 'source-over' ? 'Normal' : n.layer.blendMode} · {n.layer.opacity}%/{n.layer.fillOpacity ?? 100}%
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="lg:col-span-5 space-y-3">
                <div className="p-4 rounded-xl bg-zinc-900/70 border border-zinc-800 space-y-2">
                  <div className="flex items-center justify-between">
                    <h3 className="font-semibold">Dirty Rect &amp; Tile Invalidation</h3>
                    <RefreshCw className="h-3.5 w-3.5 text-emerald-400" />
                  </div>
                  {lastTileReport ? (
                    <div className="space-y-1 text-[11px] font-mono text-zinc-300">
                      <div>Tile Grid: {lastTileReport.tilesX} × {lastTileReport.tilesY} ({lastTileReport.tileSize}px)</div>
                      <div>Invalidated Tiles: <span className="text-amber-400">{lastTileReport.invalidatedTiles.length}</span> / {lastTileReport.totalTiles} ({lastTileReport.coveragePct}%)</div>
                      <div>Dirty Nodes: {lastTileReport.changedLayerIds.length}</div>
                    </div>
                  ) : (
                    <p className="text-[11px] text-zinc-400">Modify a layer opacity, position, or FX to measure live dirty tile invalidation.</p>
                  )}
                </div>

                <div className="p-4 rounded-xl bg-zinc-900/70 border border-zinc-800 space-y-2">
                  <h3 className="font-semibold">Flatten / Merge / Stamp Visible</h3>
                  <button
                    type="button"
                    onClick={() => { void stampVisibleLayer(); onClose(); }}
                    className="w-full py-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-white font-medium"
                  >
                    Stamp Visible (Ctrl+Alt+Shift+E)
                  </button>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => { if (selectedLayer) void mergeDownLayer(selectedLayer.id); onClose(); }}
                      className="py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700"
                    >
                      Merge Down
                    </button>
                    <button
                      type="button"
                      onClick={() => { void flattenAllLayers(); onClose(); }}
                      className="py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700"
                    >
                      Flatten Image
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex justify-end px-5 py-3 border-t border-zinc-800 bg-zinc-900/70">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-medium"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
