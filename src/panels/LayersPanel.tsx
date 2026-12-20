import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Blend,
  ChevronDown,
  ChevronRight,
  CircleDot,
  Combine,
  Contrast,
  Copy,
  CornerDownRight,
  Download,
  Edit3,
  Eye,
  EyeOff,
  Film,
  Folder,
  FolderPlus,
  GripVertical,
  ImagePlus,
  Layers,
  Lock,
  MoreVertical,
  Paintbrush,
  Plus,
  Search,
  Sparkles,
  Square,
  Trash2,
  Type,
  Unlock,
} from 'lucide-react';
import { useEditor } from '../state/EditorContext';
import { BlendIfConfig, BlendMode, LayerEffects, LayerItem, SmartFilterItem, SmartFilterKind } from '../types/editor';
import { isBlendIfActive, PHOTOSHOP_BLEND_MODES } from '../services/blendEngine';

const DEFAULT_BLEND_IF: BlendIfConfig = {
  enabled: false,
  grayMin: 0,
  grayMax: 255,
  underMin: 0,
  underMax: 255,
  feather: 18,
};

const SMART_FILTER_LABELS: Array<{ kind: SmartFilterKind; label: string; defaultAmount: number }> = [
  { kind: 'gaussian-blur', label: 'Gaussian Blur', defaultAmount: 4 },
  { kind: 'unsharp-mask', label: 'Unsharp Mask', defaultAmount: 35 },
  { kind: 'high-pass', label: 'High Pass', defaultAmount: 22 },
  { kind: 'denoise', label: 'Noise Reduction', defaultAmount: 28 },
  { kind: 'radial-blur', label: 'Radial Zoom Blur', defaultAmount: 24 },
  { kind: 'oil-paint', label: 'Oil Paint', defaultAmount: 30 },
];

const BLEND_MODE_GROUPS = Array.from(new Set(PHOTOSHOP_BLEND_MODES.map((m) => m.group)));

type LayerFilterKind = 'all' | 'image' | 'adjustment' | 'text' | 'shape';

const LAYER_FILTERS: Array<{ id: LayerFilterKind; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'image', label: 'Pixel' },
  { id: 'adjustment', label: 'Adj' },
  { id: 'text', label: 'Type' },
  { id: 'shape', label: 'Shape' },
];

interface ContextMenuState {
  layerId: string;
  x: number;
  y: number;
}

function hasActiveLayerEffects(fx?: LayerEffects): boolean {
  return Boolean(
    fx?.dropShadow?.enabled ||
      fx?.stroke?.enabled ||
      fx?.outerGlow?.enabled ||
      fx?.colorOverlay?.enabled
  );
}

export const LayersPanel: React.FC = () => {
  const {
    activeDoc,
    selectLayer,
    addLayer,
    duplicateLayer,
    deleteLayer,
    renameLayer,
    moveLayerOrder,
    reorderLayer,
    nestLayerIntoGroup,
    copyLayerEffectsToLayer,
    toggleLayerVisibility,
    toggleLayerLock,
    updateLayerProps,
    updateLayerEffects,
    toggleClippingMask,
    mergeDownLayer,
    flattenAllLayers,
    groupSelectedLayer,
    toggleLayerMask,
    invertLayerMask,
    isPaintingMask,
    setIsPaintingMask,
    maskPaintMode,
    setMaskPaintMode,
    setActiveTool,
    autoBlendLayers,
    flattenAndExportLayer,
    importImagesAsLayers,
    selectedLayerIds,
    toggleSelectLayerMulti,
    convertLayerToSmartObject,
    openSmartObjectContents,
    reorderSmartFilter,
    createLayerComp,
    applyLayerComp,
    deleteLayerComp,
    addAdjustmentLayerPreset,
    setSelectAndMaskModalOpen,
    runFrequencySeparation,
    setRightPanelTab,
    setRightPanelCollapsed,
    setBrushColor,
    showToast,
  } = useEditor();

  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);
  const [isBlending, setIsBlending] = useState(false);
  const [isExportingLayer, setIsExportingLayer] = useState(false);
  const [layerFilter, setLayerFilter] = useState<LayerFilterKind>('all');
  const [layerSearch, setLayerSearch] = useState('');
  const [fxOpen, setFxOpen] = useState(false);
  const [adjPickerOpen, setAdjPickerOpen] = useState(false);
  const [layerCompsOpen, setLayerCompsOpen] = useState(false);
  const [newCompName, setNewCompName] = useState('');
  const [draggedLayerId, setDraggedLayerId] = useState<string | null>(null);
  const [dragOverLayerId, setDragOverLayerId] = useState<string | null>(null);
  const [isTrashDropOver, setIsTrashDropOver] = useState(false);
  const [isFileDropOver, setIsFileDropOver] = useState(false);
  const [inlineRenameId, setInlineRenameId] = useState<string | null>(null);
  const [inlineRenameText, setInlineRenameText] = useState('');
  const layerImageInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const handleCancel = (e: Event) => {
      const detail = (e as CustomEvent<{ cancelled?: string[] }>).detail;
      if (contextMenu) {
        setContextMenu(null);
        detail?.cancelled?.push('Layer Menu');
      }
      if (fxOpen) {
        setFxOpen(false);
        detail?.cancelled?.push('Layer Styles');
      }
      if (inlineRenameId) {
        setInlineRenameId(null);
        detail?.cancelled?.push('Rename');
      }
    };
    window.addEventListener('photomaster-cancel-command', handleCancel);
    return () => window.removeEventListener('photomaster-cancel-command', handleCancel);
  }, [contextMenu, fxOpen, inlineRenameId]);

  useEffect(() => {
    if (!contextMenu) return;
    const handleDismiss = () => setContextMenu(null);
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setContextMenu(null);
    };
    window.addEventListener('click', handleDismiss);
    window.addEventListener('keydown', handleKey);
    return () => {
      window.removeEventListener('click', handleDismiss);
      window.removeEventListener('keydown', handleKey);
    };
  }, [contextMenu]);

  const filteredLayers = useMemo(() => {
    if (!activeDoc) return [];
    let list = activeDoc.layers;
    if (layerFilter !== 'all') {
      list = list.filter((l) => l.type === layerFilter);
    }
    const q = layerSearch.trim().toLowerCase();
    if (q) {
      list = list.filter((l) => l.name.toLowerCase().includes(q));
    }
    return list;
  }, [activeDoc, layerFilter, layerSearch]);

  if (!activeDoc) return null;

  const selectedLayer =
    activeDoc.layers.find((l) => l.id === activeDoc.selectedLayerId) ?? activeDoc.layers[0];
  const selectedLayerIdx = selectedLayer
    ? activeDoc.layers.findIndex((l) => l.id === selectedLayer.id)
    : -1;
  const canMergeDown = selectedLayerIdx >= 0 && selectedLayerIdx < activeDoc.layers.length - 1;
  const contextLayer: LayerItem | null = contextMenu
    ? activeDoc.layers.find((l) => l.id === contextMenu.layerId) ?? null
    : null;

  const openContextMenu = (e: React.MouseEvent, layerId: string) => {
    e.preventDefault();
    e.stopPropagation();
    selectLayer(layerId);
    const x = Math.min(e.clientX, Math.max(12, window.innerWidth - 235));
    const y = Math.min(e.clientY, Math.max(12, window.innerHeight - 360));
    setContextMenu({ layerId, x, y });
  };

  const handleAutoBlend = async (targetLayerId?: string) => {
    setIsBlending(true);
    try {
      await autoBlendLayers(targetLayerId);
    } finally {
      setIsBlending(false);
    }
  };

  const handleFlattenExport = async (layerId: string) => {
    setIsExportingLayer(true);
    try {
      await flattenAndExportLayer(layerId);
    } finally {
      setIsExportingLayer(false);
    }
  };

  const commitInlineRename = (layerId: string) => {
    if (inlineRenameText.trim()) {
      renameLayer(layerId, inlineRenameText.trim());
    }
    setInlineRenameId(null);
  };

  const currentFx: LayerEffects = selectedLayer?.effects ?? {};
  const dropShadow = {
    enabled: false,
    offsetX: 6,
    offsetY: 8,
    blur: 16,
    color: '#000000',
    opacity: 65,
    ...currentFx.dropShadow,
  };
  const strokeFx = {
    enabled: false,
    width: 4,
    color: '#ffffff',
    ...currentFx.stroke,
  };
  const outerGlow = {
    enabled: false,
    blur: 18,
    color: '#fbbf24',
    opacity: 75,
    ...currentFx.outerGlow,
  };
  const colorOverlay = {
    enabled: false,
    color: '#f59e0b',
    opacity: 50,
    ...currentFx.colorOverlay,
  };

  const patchFx = (patch: Partial<LayerEffects>, pushHist = false) => {
    if (!selectedLayer) return;
    updateLayerEffects(selectedLayer.id, { ...currentFx, ...patch }, pushHist);
  };

  const renderLayerThumbnail = (layer: LayerItem, realIndex: number) => {
    const isBaseBackground =
      layer.type === 'image' && !layer.rasterDataUrl && realIndex === activeDoc.layers.length - 1;
    const previewSrc = layer.rasterDataUrl ?? (isBaseBackground ? activeDoc.originalDataUrl : undefined);

    return (
      <div className="relative w-8 h-8 rounded-sm border border-zinc-300 dark:border-zinc-700 alpha-checkerboard overflow-hidden shrink-0 flex items-center justify-center">
        {previewSrc ? (
          <img
            src={previewSrc}
            alt={layer.name}
            className="w-full h-full object-cover pointer-events-none"
          />
        ) : layer.type === 'text' ? (
          <span
            className="font-display font-bold text-sm select-none"
            style={{ color: layer.textColor ?? '#ffffff' }}
          >
            T
          </span>
        ) : layer.type === 'shape' ? (
          <span
            className="w-4 h-4 rounded-sm border border-white/40"
            style={{ backgroundColor: layer.fillColor ?? '#f59e0b' }}
          />
        ) : layer.type === 'adjustment' ? (
          <Contrast className="w-4 h-4 text-sky-400" />
        ) : layer.type === 'group' ? (
          <Folder className="w-4 h-4 text-amber-500" />
        ) : (
          <Paintbrush className="w-3.5 h-3.5 text-zinc-400 opacity-70" />
        )}
      </div>
    );
  };

  return (
    <div
      className="flex flex-col h-full overflow-hidden text-xs relative select-none"
      onDragOver={(e) => {
        if (e.dataTransfer?.types?.includes('Files')) {
          e.preventDefault();
          setIsFileDropOver(true);
        }
      }}
      onDragLeave={() => setIsFileDropOver(false)}
      onDrop={(e) => {
        if (e.dataTransfer?.files?.length) {
          e.preventDefault();
          setIsFileDropOver(false);
          importImagesAsLayers(e.dataTransfer.files);
        }
      }}
    >
      {/* File Drop Overlay */}
      {isFileDropOver && (
        <div className="absolute inset-1.5 z-40 rounded-md border-2 border-dashed border-sky-400 bg-sky-500/15 backdrop-blur-xs flex flex-col items-center justify-center gap-1.5 pointer-events-none">
          <ImagePlus className="w-6 h-6 text-sky-400" />
          <span className="font-semibold text-xs text-sky-300">Drop images to stack layers</span>
        </div>
      )}

      {/* Photoshop Layer Kind Filter & Quick Search */}
      <div className="px-2 py-1.5 border-b border-zinc-200 dark:border-[#383838] bg-zinc-50 dark:bg-[#232326] space-y-1.5 shrink-0">
        <div className="flex items-center gap-1">
          <div className="relative flex-1">
            <Search className="w-3 h-3 text-zinc-400 absolute left-2 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={layerSearch}
              onChange={(e) => setLayerSearch(e.target.value)}
              placeholder="Filter layers..."
              className="w-full pl-6 pr-2 py-1 rounded-sm bg-white dark:bg-[#19191b] border border-zinc-200 dark:border-[#3c3c40] text-[11px] focus:outline-none focus:border-sky-500"
            />
          </div>
          <button
            type="button"
            onClick={() => layerImageInputRef.current?.click()}
            title="Stack one or more images onto the canvas as compositing layers"
            className="px-2 py-1 rounded-sm bg-sky-500/15 hover:bg-sky-500 hover:text-white border border-sky-500/40 text-sky-600 dark:text-sky-400 font-semibold text-[11px] flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors"
          >
            <ImagePlus className="w-3 h-3" /> Stack Images
          </button>
          <button
            type="button"
            onClick={() => {
              setRightPanelCollapsed(false);
              setRightPanelTab('timeline');
            }}
            title="Open Motion Timeline to animate selected layer"
            className="px-2 py-1 rounded-sm bg-amber-500/15 hover:bg-amber-500 hover:text-zinc-950 border border-amber-500/40 text-amber-600 dark:text-amber-400 font-semibold text-[11px] flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors"
          >
            <Film className="w-3 h-3" /> Animate
          </button>
        </div>

        <div className="grid grid-cols-5 gap-0.5 bg-zinc-200/70 dark:bg-[#19191b] p-0.5 rounded-sm">
          {LAYER_FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setLayerFilter(f.id)}
              className={`py-0.5 px-1 rounded-xs text-[10px] font-medium transition-colors whitespace-nowrap ${
                layerFilter === f.id
                  ? 'bg-white dark:bg-[#38383d] text-zinc-900 dark:text-zinc-100 font-semibold shadow-2xs'
                  : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {/* Blend Mode, Opacity, Fill % & Active Layer Controls */}
      {selectedLayer && (
        <div className="p-2.5 border-b border-zinc-200 dark:border-[#383838] bg-white dark:bg-[#26262a] space-y-2 shrink-0">
          <div className="flex items-center gap-1.5">
            <select
              aria-label="Layer Blend Mode"
              value={selectedLayer.blendMode}
              onChange={(e) =>
                updateLayerProps(selectedLayer.id, { blendMode: e.target.value as BlendMode }, true)
              }
              className="flex-1 px-2 py-1 rounded-sm bg-zinc-100 dark:bg-[#19191b] border border-zinc-200 dark:border-[#3c3c40] text-[11px] focus:outline-none focus:border-sky-500"
            >
              {BLEND_MODE_GROUPS.map((groupName) => (
                <optgroup key={groupName} label={groupName}>
                  {PHOTOSHOP_BLEND_MODES.filter((m) => m.group === groupName).map((m) => (
                    <option key={m.value} value={m.value}>
                      {m.label}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
            <button
              type="button"
              onClick={() => toggleClippingMask(selectedLayer.id)}
              title="Clip this layer to the silhouette of the layer directly beneath it"
              className={`px-2 py-1 rounded-sm border text-[11px] font-medium flex items-center justify-center gap-1 transition-colors whitespace-nowrap shrink-0 ${
                selectedLayer.clippingMask
                  ? 'bg-amber-500 text-zinc-950 border-amber-500 font-semibold'
                  : 'bg-zinc-100 dark:bg-[#19191b] border-zinc-200 dark:border-[#3c3c40] text-zinc-700 dark:text-zinc-200 hover:border-sky-500'
              }`}
            >
              <CornerDownRight className="w-3 h-3" />
              {selectedLayer.clippingMask ? 'Clipped' : 'Clip Mask'}
            </button>
          </div>

          {/* Opacity & Fill % */}
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <div className="flex items-center justify-between text-[10px] mb-1">
                <span className="text-zinc-500 dark:text-zinc-400">Opacity</span>
                <span className="font-mono-nums text-zinc-900 dark:text-zinc-200 font-medium">
                  {selectedLayer.opacity}%
                </span>
              </div>
              <input
                aria-label="Layer Opacity"
                type="range"
                min={0}
                max={100}
                value={selectedLayer.opacity}
                onChange={(e) => updateLayerProps(selectedLayer.id, { opacity: Number(e.target.value) })}
                className="w-full studio-slider"
              />
            </div>
            <div>
              <div className="flex items-center justify-between text-[10px] mb-1">
                <span className="text-zinc-500 dark:text-zinc-400">Fill</span>
                <span className="font-mono-nums text-zinc-900 dark:text-zinc-200 font-medium">
                  {selectedLayer.fillOpacity ?? 100}%
                </span>
              </div>
              <input
                aria-label="Layer Fill Opacity"
                type="range"
                min={0}
                max={100}
                value={selectedLayer.fillOpacity ?? 100}
                onChange={(e) =>
                  updateLayerProps(selectedLayer.id, { fillOpacity: Number(e.target.value) })
                }
                className="w-full studio-slider"
              />
            </div>
          </div>

          {/* Mask Painting, fx Styles, Frequency Separation & Auto-Blend Row */}
          <div className="flex flex-wrap items-center gap-1 pt-0.5">
            <button
              type="button"
              onClick={() => handleAutoBlend()}
              disabled={isBlending}
              title="Automatically calibrate blend mode and opacity across stacked layers"
              className="px-2 py-1 rounded-sm bg-zinc-100 dark:bg-[#19191b] hover:bg-amber-500/15 border border-zinc-200 dark:border-[#3c3c40] hover:border-amber-500/50 text-zinc-700 dark:text-zinc-200 font-medium text-[10px] flex items-center gap-1 transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
            >
              <Blend className="w-3 h-3 text-amber-500" />
              {isBlending ? 'Blending...' : 'Auto-Blend'}
            </button>
            <button
              type="button"
              onClick={() => void runFrequencySeparation()}
              title="Split Portrait into Low Frequency (Tone) & High Frequency (Texture) Retouch Layers"
              className="px-2 py-1 rounded-sm bg-zinc-100 dark:bg-[#19191b] hover:bg-sky-500/15 border border-zinc-200 dark:border-[#3c3c40] hover:border-sky-500/50 text-zinc-700 dark:text-zinc-200 font-medium text-[10px] flex items-center gap-1 transition-colors whitespace-nowrap shrink-0"
            >
              Freq Sep
            </button>
            <button
              type="button"
              onClick={() => {
                const next = !isPaintingMask;
                setIsPaintingMask(next);
                if (next) setActiveTool('brush');
              }}
              className={`flex-1 py-1 px-1.5 rounded-sm border text-[10px] font-medium flex items-center justify-center gap-1 transition-colors whitespace-nowrap ${
                isPaintingMask
                  ? 'bg-amber-500 text-zinc-950 border-amber-500 font-semibold'
                  : 'bg-zinc-100 dark:bg-[#19191b] border-zinc-200 dark:border-[#3c3c40] text-zinc-700 dark:text-zinc-200 hover:border-sky-500'
              }`}
              title="Paint directly on the canvas to reveal or hide parts of this layer mask"
            >
              <Paintbrush className="w-3 h-3" />
              {isPaintingMask ? 'Done' : 'Paint Mask'}
            </button>
            <button
              type="button"
              onClick={() => setFxOpen((o) => !o)}
              className={`py-1 px-1.5 rounded-sm border text-[10px] font-semibold flex items-center gap-0.5 transition-colors shrink-0 ${
                fxOpen ||
                hasActiveLayerEffects(selectedLayer.effects) ||
                isBlendIfActive(selectedLayer.blendIf) ||
                Boolean(selectedLayer.smartFilters?.some((f) => f.enabled))
                  ? 'bg-amber-500/15 border-amber-500/50 text-amber-500'
                  : 'bg-zinc-100 dark:bg-[#19191b] border-zinc-200 dark:border-[#3c3c40] text-zinc-600 dark:text-zinc-300'
              }`}
              title="Layer Styles, Blend If & Smart Filters"
            >
              {fxOpen ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
              fx
            </button>
            {selectedLayer.isSmartObject && (
              <button
                type="button"
                onClick={() => openSmartObjectContents(selectedLayer.id)}
                title="Open nested Smart Object document for non-destructive editing"
                className="px-2 py-1 rounded-sm bg-sky-500/15 hover:bg-sky-500 hover:text-white border border-sky-500/40 text-sky-500 font-semibold text-[10px] whitespace-nowrap shrink-0 transition-colors"
              >
                Edit Contents
              </button>
            )}
          </div>

          {(isPaintingMask || selectedLayer.hasMask) && (
            <div className="flex flex-wrap items-center justify-between gap-1.5 px-2 py-1 rounded-sm bg-amber-500/10 border border-amber-500/30">
              {isPaintingMask ? (
                <>
                  <span className="text-[10px] text-amber-600 dark:text-amber-400 font-medium">
                    Mask Brush Mode:
                  </span>
                  <div className="flex rounded-sm border border-zinc-300 dark:border-[#3c3c40] overflow-hidden shrink-0">
                    <button
                      type="button"
                      onClick={() => setMaskPaintMode('reveal')}
                      className={`px-2 py-0.5 text-[10px] font-medium ${
                        maskPaintMode === 'reveal'
                          ? 'bg-white text-zinc-950 font-semibold'
                          : 'bg-zinc-100 dark:bg-[#19191b] text-zinc-500'
                      }`}
                    >
                      Reveal
                    </button>
                    <button
                      type="button"
                      onClick={() => setMaskPaintMode('hide')}
                      className={`px-2 py-0.5 text-[10px] font-medium ${
                        maskPaintMode === 'hide'
                          ? 'bg-zinc-950 text-white font-semibold'
                          : 'bg-zinc-100 dark:bg-[#19191b] text-zinc-500'
                      }`}
                    >
                      Hide
                    </button>
                  </div>
                </>
              ) : (
                <span className="text-[10px] text-zinc-600 dark:text-zinc-300 font-medium">
                  Layer Mask
                </span>
              )}
              <div className="flex items-center gap-1 ml-auto">
                <button
                  type="button"
                  onClick={() => invertLayerMask(selectedLayer.id)}
                  className="px-1.5 py-0.5 rounded-xs bg-zinc-200/80 dark:bg-[#2c2c31] hover:bg-amber-500 hover:text-zinc-950 text-[10px] font-medium transition-colors"
                >
                  Invert Mask
                </button>
                <button
                  type="button"
                  onClick={() => setSelectAndMaskModalOpen(true)}
                  className="px-1.5 py-0.5 rounded-xs bg-sky-500/20 text-sky-600 dark:text-sky-300 hover:bg-sky-500 hover:text-white text-[10px] font-medium transition-colors"
                >
                  Select & Mask
                </button>
              </div>
            </div>
          )}

          {/* Expandable Layer Styles (fx) Drawer */}
          {fxOpen && (
            <div className="mt-1 p-2 rounded-sm bg-zinc-50 dark:bg-[#19191b] border border-zinc-200 dark:border-[#3c3c40] space-y-2">
              <div className="flex items-center justify-between text-[10px] uppercase tracking-wider font-semibold text-zinc-500">
                <span>Layer Styles (fx)</span>
                {hasActiveLayerEffects(currentFx) && (
                  <button
                    type="button"
                    onClick={() => updateLayerEffects(selectedLayer.id, {}, true)}
                    className="text-[10px] text-rose-400 hover:underline normal-case font-medium"
                  >
                    Clear fx
                  </button>
                )}
              </div>

              {/* Drop Shadow */}
              <div className="space-y-1.5 border-t border-zinc-200/70 dark:border-zinc-800 pt-1.5">
                <label className="flex items-center justify-between cursor-pointer">
                  <span className="flex items-center gap-1.5 font-medium text-[11px]">
                    <input
                      type="checkbox"
                      checked={dropShadow.enabled}
                      onChange={(e) =>
                        patchFx({ dropShadow: { ...dropShadow, enabled: e.target.checked } }, true)
                      }
                      className="accent-amber-500"
                    />
                    Drop Shadow
                  </span>
                  {dropShadow.enabled && (
                    <input
                      type="color"
                      aria-label="Drop Shadow Color"
                      value={dropShadow.color}
                      onChange={(e) =>
                        patchFx({ dropShadow: { ...dropShadow, color: e.target.value } })
                      }
                      className="w-5 h-4 rounded border border-zinc-600 bg-transparent cursor-pointer"
                    />
                  )}
                </label>
                {dropShadow.enabled && (
                  <div className="grid grid-cols-3 gap-1.5 pl-4 text-[10px] text-zinc-500">
                    <label className="space-y-0.5">
                      <span>Blur {dropShadow.blur}px</span>
                      <input
                        type="range"
                        min={0}
                        max={48}
                        value={dropShadow.blur}
                        onChange={(e) =>
                          patchFx({ dropShadow: { ...dropShadow, blur: Number(e.target.value) } })
                        }
                        className="w-full studio-slider"
                      />
                    </label>
                    <label className="space-y-0.5">
                      <span>Dist Y {dropShadow.offsetY}</span>
                      <input
                        type="range"
                        min={-30}
                        max={30}
                        value={dropShadow.offsetY}
                        onChange={(e) =>
                          patchFx({
                            dropShadow: { ...dropShadow, offsetY: Number(e.target.value) },
                          })
                        }
                        className="w-full studio-slider"
                      />
                    </label>
                    <label className="space-y-0.5">
                      <span>Alpha {dropShadow.opacity}%</span>
                      <input
                        type="range"
                        min={5}
                        max={100}
                        value={dropShadow.opacity}
                        onChange={(e) =>
                          patchFx({
                            dropShadow: { ...dropShadow, opacity: Number(e.target.value) },
                          })
                        }
                        className="w-full studio-slider"
                      />
                    </label>
                  </div>
                )}
              </div>

              {/* Stroke */}
              <div className="space-y-1.5 border-t border-zinc-200/70 dark:border-zinc-800 pt-1.5">
                <label className="flex items-center justify-between cursor-pointer">
                  <span className="flex items-center gap-1.5 font-medium text-[11px]">
                    <input
                      type="checkbox"
                      checked={strokeFx.enabled}
                      onChange={(e) =>
                        patchFx({ stroke: { ...strokeFx, enabled: e.target.checked } }, true)
                      }
                      className="accent-amber-500"
                    />
                    Stroke Outline
                  </span>
                  {strokeFx.enabled && (
                    <input
                      type="color"
                      aria-label="Stroke Color"
                      value={strokeFx.color}
                      onChange={(e) => patchFx({ stroke: { ...strokeFx, color: e.target.value } })}
                      className="w-5 h-4 rounded border border-zinc-600 bg-transparent cursor-pointer"
                    />
                  )}
                </label>
                {strokeFx.enabled && (
                  <label className="block pl-4 space-y-0.5 text-[10px] text-zinc-500">
                    <span>Width {strokeFx.width}px</span>
                    <input
                      type="range"
                      min={1}
                      max={24}
                      value={strokeFx.width}
                      onChange={(e) =>
                        patchFx({ stroke: { ...strokeFx, width: Number(e.target.value) } })
                      }
                      className="w-full studio-slider"
                    />
                  </label>
                )}
              </div>

              {/* Outer Glow */}
              <div className="space-y-1.5 border-t border-zinc-200/70 dark:border-zinc-800 pt-1.5">
                <label className="flex items-center justify-between cursor-pointer">
                  <span className="flex items-center gap-1.5 font-medium text-[11px]">
                    <input
                      type="checkbox"
                      checked={outerGlow.enabled}
                      onChange={(e) =>
                        patchFx({ outerGlow: { ...outerGlow, enabled: e.target.checked } }, true)
                      }
                      className="accent-amber-500"
                    />
                    Outer Glow
                  </span>
                  {outerGlow.enabled && (
                    <input
                      type="color"
                      aria-label="Outer Glow Color"
                      value={outerGlow.color}
                      onChange={(e) =>
                        patchFx({ outerGlow: { ...outerGlow, color: e.target.value } })
                      }
                      className="w-5 h-4 rounded border border-zinc-600 bg-transparent cursor-pointer"
                    />
                  )}
                </label>
                {outerGlow.enabled && (
                  <div className="grid grid-cols-2 gap-2 pl-4 text-[10px] text-zinc-500">
                    <label className="space-y-0.5">
                      <span>Spread {outerGlow.blur}px</span>
                      <input
                        type="range"
                        min={2}
                        max={48}
                        value={outerGlow.blur}
                        onChange={(e) =>
                          patchFx({ outerGlow: { ...outerGlow, blur: Number(e.target.value) } })
                        }
                        className="w-full studio-slider"
                      />
                    </label>
                    <label className="space-y-0.5">
                      <span>Opacity {outerGlow.opacity}%</span>
                      <input
                        type="range"
                        min={5}
                        max={100}
                        value={outerGlow.opacity}
                        onChange={(e) =>
                          patchFx({ outerGlow: { ...outerGlow, opacity: Number(e.target.value) } })
                        }
                        className="w-full studio-slider"
                      />
                    </label>
                  </div>
                )}
              </div>

              {/* Color Overlay */}
              <div className="space-y-1.5 border-t border-zinc-200/70 dark:border-zinc-800 pt-1.5">
                <label className="flex items-center justify-between cursor-pointer">
                  <span className="flex items-center gap-1.5 font-medium text-[11px]">
                    <input
                      type="checkbox"
                      checked={colorOverlay.enabled}
                      onChange={(e) =>
                        patchFx(
                          { colorOverlay: { ...colorOverlay, enabled: e.target.checked } },
                          true
                        )
                      }
                      className="accent-amber-500"
                    />
                    Color Overlay
                  </span>
                  {colorOverlay.enabled && (
                    <input
                      type="color"
                      aria-label="Color Overlay Tint"
                      value={colorOverlay.color}
                      onChange={(e) =>
                        patchFx({ colorOverlay: { ...colorOverlay, color: e.target.value } })
                      }
                      className="w-5 h-4 rounded border border-zinc-600 bg-transparent cursor-pointer"
                    />
                  )}
                </label>
                {colorOverlay.enabled && (
                  <label className="block pl-4 space-y-0.5 text-[10px] text-zinc-500">
                    <span>Tint Opacity {colorOverlay.opacity}%</span>
                    <input
                      type="range"
                      min={5}
                      max={100}
                      value={colorOverlay.opacity}
                      onChange={(e) =>
                        patchFx({
                          colorOverlay: { ...colorOverlay, opacity: Number(e.target.value) },
                        })
                      }
                      className="w-full studio-slider"
                    />
                  </label>
                )}
              </div>

              {/* Blend If Gray Channel Range Clipping */}
              <div className="pt-2 border-t border-zinc-200 dark:border-zinc-800 space-y-1.5">
                <div className="flex items-center justify-between text-[10px] font-semibold text-zinc-700 dark:text-zinc-300">
                  <span>Blend If (Luminance Range)</span>
                  {isBlendIfActive(selectedLayer.blendIf) && (
                    <button
                      type="button"
                      onClick={() => updateLayerProps(selectedLayer.id, { blendIf: { ...DEFAULT_BLEND_IF } }, true)}
                      className="text-[10px] font-normal text-sky-500 hover:underline"
                    >
                      Reset
                    </button>
                  )}
                </div>
                {(() => {
                  const bif = selectedLayer.blendIf ?? DEFAULT_BLEND_IF;
                  const patchBif = (patch: Partial<BlendIfConfig>) => {
                    const merged = { ...bif, ...patch };
                    const active =
                      merged.grayMin > 0 ||
                      merged.grayMax < 255 ||
                      merged.underMin > 0 ||
                      merged.underMax < 255;
                    updateLayerProps(selectedLayer.id, { blendIf: { ...merged, enabled: active } });
                  };
                  return (
                    <div className="space-y-1 text-[10px] text-zinc-500">
                      <div className="grid grid-cols-2 gap-1.5">
                        <label className="space-y-0.5">
                          <span>This Min ({bif.grayMin})</span>
                          <input
                            aria-label="Blend If This Layer Min"
                            type="range"
                            min={0}
                            max={250}
                            value={bif.grayMin}
                            onChange={(e) => patchBif({ grayMin: Math.min(bif.grayMax - 4, Number(e.target.value)) })}
                            className="w-full studio-slider"
                          />
                        </label>
                        <label className="space-y-0.5">
                          <span>This Max ({bif.grayMax})</span>
                          <input
                            aria-label="Blend If This Layer Max"
                            type="range"
                            min={5}
                            max={255}
                            value={bif.grayMax}
                            onChange={(e) => patchBif({ grayMax: Math.max(bif.grayMin + 4, Number(e.target.value)) })}
                            className="w-full studio-slider"
                          />
                        </label>
                      </div>
                      <div className="grid grid-cols-2 gap-1.5">
                        <label className="space-y-0.5">
                          <span>Under Min ({bif.underMin})</span>
                          <input
                            aria-label="Blend If Underlying Min"
                            type="range"
                            min={0}
                            max={250}
                            value={bif.underMin}
                            onChange={(e) => patchBif({ underMin: Math.min(bif.underMax - 4, Number(e.target.value)) })}
                            className="w-full studio-slider"
                          />
                        </label>
                        <label className="space-y-0.5">
                          <span>Under Max ({bif.underMax})</span>
                          <input
                            aria-label="Blend If Underlying Max"
                            type="range"
                            min={5}
                            max={255}
                            value={bif.underMax}
                            onChange={(e) => patchBif({ underMax: Math.max(bif.underMin + 4, Number(e.target.value)) })}
                            className="w-full studio-slider"
                          />
                        </label>
                      </div>
                    </div>
                  );
                })()}
              </div>

              {/* Non-Destructive Smart Filters Stack */}
              <div className="pt-2 border-t border-zinc-200 dark:border-zinc-800 space-y-1.5">
                <div className="flex items-center justify-between gap-1.5">
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-semibold text-zinc-700 dark:text-zinc-300">
                      Smart Filters Stack
                    </span>
                    {(selectedLayer.smartFilters?.length ?? 0) > 0 && (
                      <label className="flex items-center gap-1 text-[9px] text-zinc-500 cursor-pointer">
                        <input
                          type="checkbox"
                          aria-label="Invert Filter Mask"
                          checked={Boolean(selectedLayer.filterMaskInverted)}
                          onChange={(e) =>
                            updateLayerProps(
                              selectedLayer.id,
                              { filterMaskInverted: e.target.checked },
                              true
                            )
                          }
                          className="accent-sky-500"
                        />
                        Invert Mask
                      </label>
                    )}
                  </div>
                  <select
                    aria-label="Add Smart Filter"
                    value=""
                    onChange={(e) => {
                      const kind = e.target.value as SmartFilterKind;
                      if (!kind) return;
                      const def = SMART_FILTER_LABELS.find((f) => f.kind === kind);
                      const nextItem: SmartFilterItem = {
                        id: `sf-${Date.now().toString(36)}`,
                        kind,
                        name: def?.label ?? kind,
                        enabled: true,
                        amount: def?.defaultAmount ?? 25,
                        radius: 6,
                      };
                      updateLayerProps(
                        selectedLayer.id,
                        { smartFilters: [...(selectedLayer.smartFilters ?? []), nextItem] },
                        true
                      );
                    }}
                    className="px-1.5 py-0.5 rounded-sm bg-zinc-100 dark:bg-zinc-800 border border-zinc-300 dark:border-zinc-700 text-[10px]"
                  >
                    <option value="">+ Add Filter...</option>
                    {SMART_FILTER_LABELS.map((sf) => (
                      <option key={sf.kind} value={sf.kind}>
                        {sf.label}
                      </option>
                    ))}
                  </select>
                </div>
                {(selectedLayer.smartFilters ?? []).map((sf, sfIdx, sfArr) => {
                  const meta = SMART_FILTER_LABELS.find((m) => m.kind === sf.kind);
                  const updateSf = (patch: Partial<SmartFilterItem>) =>
                    updateLayerProps(selectedLayer.id, {
                      smartFilters: (selectedLayer.smartFilters ?? []).map((item) =>
                        item.id === sf.id ? { ...item, ...patch } : item
                      ),
                    });
                  return (
                    <div key={sf.id} className="space-y-1 text-[10px] text-zinc-500 p-1 rounded bg-zinc-100/70 dark:bg-zinc-800/40">
                      <div className="flex items-center justify-between gap-1">
                        <label className="flex items-center gap-1.5 text-zinc-700 dark:text-zinc-300 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={sf.enabled}
                            onChange={(e) => updateSf({ enabled: e.target.checked })}
                            className="accent-sky-500"
                          />
                          <span className="font-medium">{meta?.label ?? sf.kind}</span>
                        </label>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            aria-label={`Move ${meta?.label ?? sf.kind} Up`}
                            disabled={sfIdx === 0}
                            onClick={() => reorderSmartFilter(selectedLayer.id, sf.id, 'up')}
                            className="px-1 rounded hover:bg-zinc-200 dark:hover:bg-zinc-700 disabled:opacity-30"
                            title="Move Filter Up"
                          >
                            ↑
                          </button>
                          <button
                            type="button"
                            aria-label={`Move ${meta?.label ?? sf.kind} Down`}
                            disabled={sfIdx >= sfArr.length - 1}
                            onClick={() => reorderSmartFilter(selectedLayer.id, sf.id, 'down')}
                            className="px-1 rounded hover:bg-zinc-200 dark:hover:bg-zinc-700 disabled:opacity-30"
                            title="Move Filter Down"
                          >
                            ↓
                          </button>
                          <span className="font-mono-nums w-6 text-right">{sf.amount}</span>
                          <button
                            type="button"
                            aria-label={`Remove ${meta?.label ?? sf.kind}`}
                            onClick={() =>
                              updateLayerProps(
                                selectedLayer.id,
                                {
                                  smartFilters: (selectedLayer.smartFilters ?? []).filter(
                                    (item) => item.id !== sf.id
                                  ),
                                },
                                true
                              )
                            }
                            className="text-zinc-400 hover:text-rose-500 px-1"
                          >
                            ×
                          </button>
                        </div>
                      </div>
                      <input
                        type="range"
                        aria-label={`${meta?.label ?? sf.kind} Amount`}
                        min={1}
                        max={sf.kind === 'gaussian-blur' ? 35 : 100}
                        value={sf.amount}
                        onChange={(e) => updateSf({ amount: Number(e.target.value) })}
                        className="w-full studio-slider"
                      />
                      {(sf.kind === 'gaussian-blur' || sf.kind === 'unsharp-mask' || sf.kind === 'high-pass') && (
                        <div className="flex items-center gap-1.5 text-[9px] text-zinc-500">
                          <span className="w-10">Radius</span>
                          <input
                            type="range"
                            aria-label={`${meta?.label ?? sf.kind} Radius`}
                            min={1}
                            max={30}
                            value={sf.radius ?? 6}
                            onChange={(e) => updateSf({ radius: Number(e.target.value) })}
                            className="flex-1 studio-slider"
                          />
                          <span className="font-mono-nums w-6 text-right">{sf.radius ?? 6}px</span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Drag-and-Drop Compositing Layer Stack */}
      <div className="flex-1 overflow-y-auto divide-y divide-zinc-200/70 dark:divide-[#2e2e32]">
        {filteredLayers.length === 0 ? (
          <div className="text-center py-8 px-4 text-[11px] text-zinc-500 space-y-2">
            <div>No {layerFilter === 'all' ? '' : `${layerFilter} `}layers match your filter.</div>
            <button
              type="button"
              onClick={() => layerImageInputRef.current?.click()}
              className="px-2.5 py-1 rounded-sm bg-sky-500 text-white font-medium text-[11px]"
            >
              Stack Images Onto Canvas
            </button>
          </div>
        ) : (
          filteredLayers.map((layer) => {
            const realIndex = activeDoc.layers.findIndex((l) => l.id === layer.id);
            const isSelected =
              layer.id === activeDoc.selectedLayerId || selectedLayerIds.includes(layer.id);
            const blendLabel =
              PHOTOSHOP_BLEND_MODES.find((b) => b.value === layer.blendMode)?.label ?? layer.blendMode;
            const fxActive =
              hasActiveLayerEffects(layer.effects) ||
              isBlendIfActive(layer.blendIf) ||
              Boolean(layer.smartFilters?.some((f) => f.enabled));
            const isDropTarget = dragOverLayerId === layer.id && draggedLayerId !== layer.id;

            return (
              <div
                key={layer.id}
                draggable={layerFilter === 'all' && !layerSearch.trim()}
                onDragStart={(e) => {
                  setDraggedLayerId(layer.id);
                  e.dataTransfer.effectAllowed = e.altKey ? 'copy' : 'move';
                  e.dataTransfer.setData('text/plain', layer.id);
                  if (e.altKey && fxActive) {
                    e.dataTransfer.setData('application/x-pm-fx', layer.id);
                  }
                }}
                onDragOver={(e) => {
                  const hasColor = e.dataTransfer.types.includes('application/x-pm-color');
                  const hasFx = e.dataTransfer.types.includes('application/x-pm-fx');
                  if (!hasColor && !hasFx && (!draggedLayerId || draggedLayerId === layer.id)) return;
                  e.preventDefault();
                  setDragOverLayerId(layer.id);
                }}
                onDragLeave={() => {
                  if (dragOverLayerId === layer.id) setDragOverLayerId(null);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  const fxSrcId = e.dataTransfer.getData('application/x-pm-fx');
                  if (fxSrcId && fxSrcId !== layer.id) {
                    e.stopPropagation();
                    copyLayerEffectsToLayer(fxSrcId, layer.id);
                    setDragOverLayerId(null);
                    setDraggedLayerId(null);
                    return;
                  }
                  const droppedColor = e.dataTransfer.getData('application/x-pm-color');
                  if (/^#[0-9a-f]{6}$/i.test(droppedColor)) {
                    e.stopPropagation();
                    if (layer.type === 'shape') {
                      updateLayerProps(layer.id, { fillColor: droppedColor }, true);
                      showToast(`Filled "${layer.name}" with ${droppedColor}`);
                    } else if (layer.type === 'text') {
                      updateLayerProps(layer.id, { textColor: droppedColor }, true);
                      showToast(`Colored "${layer.name}" with ${droppedColor}`);
                    } else {
                      updateLayerProps(
                        layer.id,
                        {
                          effects: {
                            ...layer.effects,
                            colorOverlay: { enabled: true, color: droppedColor, opacity: 65 },
                          },
                        },
                        true
                      );
                      setBrushColor(droppedColor);
                      showToast(`Applied ${droppedColor} overlay to "${layer.name}"`);
                    }
                    setDragOverLayerId(null);
                    return;
                  }
                  const srcId = draggedLayerId || e.dataTransfer.getData('text/plain');
                  if (srcId && srcId !== layer.id) {
                    if (layer.type === 'group') {
                      nestLayerIntoGroup(srcId, layer.id);
                    } else {
                      reorderLayer(srcId, layer.id);
                    }
                  }
                  setDraggedLayerId(null);
                  setDragOverLayerId(null);
                }}
                onDragEnd={() => {
                  setDraggedLayerId(null);
                  setDragOverLayerId(null);
                  setIsTrashDropOver(false);
                }}
                onClick={(e) =>
                  toggleSelectLayerMulti(
                    layer.id,
                    e.shiftKey ? 'range' : e.ctrlKey || e.metaKey ? 'toggle' : 'single'
                  )
                }
                onContextMenu={(e) => openContextMenu(e, layer.id)}
                title="Click to select · Shift/Ctrl+Click for multi-select · Drag to reorder · Right-click for options"
                className={`group flex items-center gap-1.5 px-2 py-1.5 cursor-pointer transition-colors relative ${
                  isSelected
                    ? 'bg-sky-500/15 dark:bg-[#3a4252] border-l-2 border-l-sky-500'
                    : 'hover:bg-zinc-100 dark:hover:bg-[#2d2d32] border-l-2 border-l-transparent'
                } ${isDropTarget ? 'ring-1 ring-inset ring-sky-400 bg-sky-500/10' : ''} ${
                  draggedLayerId === layer.id ? 'opacity-50' : ''
                }`}
              >
                {/* Photoshop Left Eye Visibility Column */}
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    toggleLayerVisibility(layer.id);
                  }}
                  className={`w-5 h-6 flex items-center justify-center rounded-xs shrink-0 transition-colors ${
                    layer.visible
                      ? 'text-zinc-700 dark:text-zinc-200 hover:bg-zinc-200 dark:hover:bg-[#3c3c42]'
                      : 'text-zinc-400 dark:text-zinc-600 hover:text-zinc-700'
                  }`}
                  aria-label={layer.visible ? `Hide ${layer.name}` : `Show ${layer.name}`}
                  title={layer.visible ? 'Hide layer' : 'Show layer'}
                >
                  {layer.visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                </button>

                {/* Hierarchy & Clipping indent */}
                {layer.parentId && <span className="w-2 shrink-0" />}
                {layer.clippingMask && (
                  <CornerDownRight
                    className="w-3 h-3 text-amber-500 shrink-0"
                    aria-label="Clipped layer"
                  />
                )}

                {/* Live Layer Thumbnail + Optional Linked Mask Thumbnail */}
                <div className="flex items-center gap-1 shrink-0">
                  {renderLayerThumbnail(layer, realIndex)}
                  {layer.hasMask && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        selectLayer(layer.id);
                        toggleLayerMask(layer.id);
                      }}
                      title={
                        layer.maskEnabled === false
                          ? 'Layer Mask Disabled (Click to enable)'
                          : 'Layer Mask Active (Click to toggle)'
                      }
                      className={`w-6 h-8 rounded-sm border overflow-hidden flex items-center justify-center bg-zinc-900 ${
                        layer.maskEnabled === false
                          ? 'border-rose-500 opacity-50'
                          : 'border-white/70 dark:border-zinc-500'
                      }`}
                    >
                      {layer.maskDataUrl ? (
                        <img
                          src={layer.maskDataUrl}
                          alt="Layer mask"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <CircleDot className="w-3 h-3 text-white" />
                      )}
                    </button>
                  )}
                </div>

                {/* Layer Name + Compact Compositing Metadata */}
                <div className="min-w-0 flex-1 pl-0.5">
                  <div className="flex items-center gap-1">
                    {inlineRenameId === layer.id ? (
                      <input
                        type="text"
                        autoFocus
                        value={inlineRenameText}
                        onClick={(e) => e.stopPropagation()}
                        onChange={(e) => setInlineRenameText(e.target.value)}
                        onBlur={() => commitInlineRename(layer.id)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') commitInlineRename(layer.id);
                          if (e.key === 'Escape') setInlineRenameId(null);
                        }}
                        className="w-full px-1 py-0.5 rounded-xs bg-white dark:bg-[#19191b] border border-sky-500 text-[11px] focus:outline-none"
                      />
                    ) : (
                      <div
                        onDoubleClick={(e) => {
                          e.stopPropagation();
                          setInlineRenameId(layer.id);
                          setInlineRenameText(layer.name);
                        }}
                        className={`font-medium truncate text-[11px] ${
                          layer.visible
                            ? 'text-zinc-900 dark:text-zinc-100'
                            : 'text-zinc-400 dark:text-zinc-500 italic'
                        }`}
                      >
                        {layer.name}
                      </div>
                    )}
                    {layer.isSmartObject && (
                      <span
                        title="Non-destructive Smart Object"
                        className="px-1 rounded-xs bg-sky-500/20 text-sky-400 font-semibold text-[9px] shrink-0"
                      >
                        SO
                      </span>
                    )}
                    {fxActive && (
                      <span
                        draggable
                        onDragStart={(e) => {
                          e.stopPropagation();
                          e.dataTransfer.setData('application/x-pm-fx', layer.id);
                          e.dataTransfer.effectAllowed = 'copy';
                        }}
                        title="Drag fx badge onto another layer to copy styles"
                        className="px-1 rounded-xs bg-amber-500/20 text-amber-500 font-semibold text-[9px] shrink-0 cursor-grab active:cursor-grabbing"
                      >
                        fx
                      </span>
                    )}
                    {layer.parentId && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          nestLayerIntoGroup(layer.id, null);
                        }}
                        title="Move layer out of group"
                        className="px-1 rounded-xs bg-zinc-200 dark:bg-zinc-700 hover:bg-amber-500 hover:text-zinc-950 text-[9px] font-medium shrink-0"
                      >
                        Un-nest
                      </button>
                    )}
                  </div>
                  <div className="text-[10px] text-zinc-500 dark:text-zinc-400 truncate font-mono-nums">
                    {blendLabel} · {layer.opacity}%
                    {(layer.fillOpacity ?? 100) < 100 ? ` · Fill ${layer.fillOpacity}%` : ''}
                    {layer.clippingMask ? ' · Clipped' : ''}
                  </div>
                </div>

                {/* Right Hover / Lock / Reorder Controls */}
                <div
                  className="flex items-center gap-0.5 shrink-0"
                  onClick={(e) => e.stopPropagation()}
                >
                  <span
                    className="p-0.5 text-zinc-400 opacity-0 group-hover:opacity-75 cursor-grab hidden sm:inline-flex"
                    title="Drag row to reorder stack"
                  >
                    <GripVertical className="w-3 h-3" />
                  </span>
                  <button
                    type="button"
                    onClick={() => moveLayerOrder(layer.id, 'up')}
                    disabled={realIndex <= 0}
                    className="p-0.5 text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 disabled:opacity-20"
                    title="Move Layer Up"
                  >
                    <ArrowUp className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => moveLayerOrder(layer.id, 'down')}
                    disabled={realIndex === activeDoc.layers.length - 1}
                    className="p-0.5 text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 disabled:opacity-20"
                    title="Move Layer Down"
                  >
                    <ArrowDown className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleLayerLock(layer.id)}
                    className="p-0.5 text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100"
                    title={
                      layer.locked
                        ? layer.name === 'Background'
                          ? 'Unlock Background Layer'
                          : 'Unlock Layer'
                        : layer.name === 'Background'
                          ? 'Lock Background Layer'
                          : 'Lock Layer'
                    }
                  >
                    {layer.locked ? (
                      <Lock className="w-3 h-3 text-amber-500" />
                    ) : (
                      <Unlock className="w-3 h-3 opacity-60" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={(e) => openContextMenu(e, layer.id)}
                    className="p-0.5 text-zinc-400 hover:text-amber-500"
                    title="Layer Options"
                  >
                    <MoreVertical className="w-3 h-3" />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Photoshop-style Bottom Action Dock + Compositing Actions */}
      <div className="border-t border-zinc-200 dark:border-[#383838] bg-zinc-50 dark:bg-[#232326] shrink-0">
        {/* Icon Strip resembling Photoshop CC Layer Footer */}
        <div className="px-2 py-1 border-b border-zinc-200/70 dark:border-[#323236] flex items-center justify-between gap-0.5">
          <div className="flex items-center gap-0.5">
            <button
              type="button"
              onClick={() => setFxOpen((o) => !o)}
              title="Add a Layer Style (fx)"
              className="px-1.5 py-1 rounded-sm hover:bg-zinc-200 dark:hover:bg-[#38383d] text-[10px] font-serif italic font-bold text-zinc-600 dark:text-zinc-300"
            >
              fx
            </button>
            <button
              type="button"
              onClick={() => selectedLayer && toggleLayerMask(selectedLayer.id)}
              title="Add / Toggle Layer Mask"
              className="p-1 rounded-sm hover:bg-zinc-200 dark:hover:bg-[#38383d] text-zinc-600 dark:text-zinc-300"
            >
              <CircleDot className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setAdjPickerOpen((o) => !o)}
              title="Create New Fill or Adjustment Layer (Curves, Levels, Hue/Sat, B&W)"
              className={`p-1 rounded-sm text-zinc-600 dark:text-zinc-300 ${
                adjPickerOpen ? 'bg-amber-500/20 text-amber-500' : 'hover:bg-zinc-200 dark:hover:bg-[#38383d]'
              }`}
            >
              <Contrast className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={groupSelectedLayer}
              title="Create a New Group"
              className="p-1 rounded-sm hover:bg-zinc-200 dark:hover:bg-[#38383d] text-zinc-600 dark:text-zinc-300"
            >
              <FolderPlus className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() =>
                addLayer('text', {
                  name: 'Text Overlay',
                  textContent: 'PHOTO MASTER',
                  textColor: '#ffffff',
                  fontSize: 48,
                  x: 0.5,
                  y: 0.8,
                })
              }
              title="Add Text Layer"
              className="p-1 rounded-sm hover:bg-zinc-200 dark:hover:bg-[#38383d] text-zinc-600 dark:text-zinc-300"
            >
              <Type className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() =>
                addLayer('shape', {
                  name: 'Frame Shape',
                  shapeKind: 'rounded',
                  fillColor: 'rgba(245,158,11,0.75)',
                  x: 0.35,
                  y: 0.4,
                  width: 0.3,
                  height: 0.16,
                })
              }
              title="Add Vector Shape Layer"
              className="p-1 rounded-sm hover:bg-zinc-200 dark:hover:bg-[#38383d] text-zinc-600 dark:text-zinc-300"
            >
              <Square className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => selectedLayer && duplicateLayer(selectedLayer.id)}
              title="Duplicate Active Layer"
              className="p-1 rounded-sm hover:bg-zinc-200 dark:hover:bg-[#38383d] text-zinc-600 dark:text-zinc-300"
            >
              <Copy className="w-3.5 h-3.5" />
            </button>
          </div>
          <button
            type="button"
            aria-label="Delete Selected Layer"
            onClick={() => selectedLayer && deleteLayer(selectedLayer.id)}
            onDragOver={(e) => {
              if (activeDoc.layers.length > 1) {
                e.preventDefault();
                setIsTrashDropOver(true);
              }
            }}
            onDragLeave={() => setIsTrashDropOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setIsTrashDropOver(false);
              const srcId = draggedLayerId || e.dataTransfer.getData('text/plain');
              setDraggedLayerId(null);
              if (srcId && activeDoc.layers.length > 1 && activeDoc.layers.some((l) => l.id === srcId)) {
                deleteLayer(srcId);
                showToast('Deleted layer via drop');
              }
            }}
            disabled={activeDoc.layers.length <= 1}
            title="Click or drop layer here to delete"
            className={`p-1 rounded-sm transition-colors disabled:opacity-25 ${
              isTrashDropOver
                ? 'bg-rose-500 text-white scale-110'
                : 'hover:bg-rose-500/15 hover:text-rose-500 text-zinc-500'
            }`}
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Labeled Compositing Footer */}
        <div className="p-2 grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() => addLayer('paint', { name: 'Blank Paint Layer' })}
            className="py-1 px-2 rounded-sm bg-white dark:bg-[#2c2c31] hover:bg-zinc-100 dark:hover:bg-[#38383e] border border-zinc-200 dark:border-[#3d3d43] text-[11px] font-medium flex items-center justify-center gap-1 whitespace-nowrap"
          >
            <Plus className="w-3 h-3" /> New Layer
          </button>
          <button
            type="button"
            onClick={() => selectedLayer && handleFlattenExport(selectedLayer.id)}
            disabled={!selectedLayer || isExportingLayer}
            title="Flatten and export selected layer or group as a transparent PNG"
            className="py-1 px-2 rounded-sm bg-white dark:bg-[#2c2c31] hover:bg-amber-500 hover:text-zinc-950 border border-zinc-200 dark:border-[#3d3d43] text-[11px] font-medium flex items-center justify-center gap-1 transition-colors disabled:opacity-45 whitespace-nowrap"
          >
            <Download className="w-3 h-3" /> {isExportingLayer ? 'Exporting...' : 'Export PNG'}
          </button>
          <button
            type="button"
            onClick={() => selectedLayer && mergeDownLayer(selectedLayer.id)}
            disabled={!canMergeDown}
            title="Merge selected layer into the layer directly beneath it"
            className="py-1 px-2 rounded-sm bg-white dark:bg-[#2c2c31] hover:bg-zinc-100 dark:hover:bg-[#38383e] border border-zinc-200 dark:border-[#3d3d43] text-[11px] font-medium flex items-center justify-center gap-1 disabled:opacity-40 whitespace-nowrap"
          >
            <Combine className="w-3 h-3" /> Merge Down
          </button>
          <button
            type="button"
            onClick={() => flattenAllLayers()}
            disabled={activeDoc.layers.length <= 1}
            title="Flatten all visible layers into a single composite image layer"
            className="py-1 px-2 rounded-sm bg-white dark:bg-[#2c2c31] hover:bg-zinc-100 dark:hover:bg-[#38383e] border border-zinc-200 dark:border-[#3d3d43] text-[11px] font-medium flex items-center justify-center gap-1 disabled:opacity-40 whitespace-nowrap"
          >
            <Layers className="w-3 h-3" /> Flatten Image
          </button>
        </div>

        {/* Adjustment Layer Preset Picker */}
        {adjPickerOpen && (
          <div className="px-2 pb-2 pt-1 border-t border-zinc-200/70 dark:border-[#323236] space-y-1">
            <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
              <span>Adjustment Layer Preset</span>
              <button
                type="button"
                onClick={() => setAdjPickerOpen(false)}
                className="text-zinc-400 hover:text-zinc-200"
              >
                ×
              </button>
            </div>
            <div className="grid grid-cols-3 gap-1">
              {([
                ['curves', 'Curves'],
                ['levels', 'Levels'],
                ['hue-sat', 'Hue/Sat'],
                ['bw', 'B&W'],
                ['color-balance', 'Color Bal'],
                ['contrast', 'Contrast'],
              ] as const).map(([kind, label]) => (
                <button
                  key={kind}
                  type="button"
                  onClick={() => {
                    addAdjustmentLayerPreset(kind);
                    setAdjPickerOpen(false);
                  }}
                  className="py-1 px-1.5 rounded-sm bg-white dark:bg-[#2c2c31] hover:bg-amber-500 hover:text-zinc-950 border border-zinc-200 dark:border-[#3d3d43] text-[10px] font-medium transition-colors"
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Layer Comps Snapshots Drawer */}
        <div className="border-t border-zinc-200/70 dark:border-[#323236]">
          <button
            type="button"
            onClick={() => setLayerCompsOpen((o) => !o)}
            className="w-full px-2.5 py-1.5 flex items-center justify-between text-[11px] font-semibold text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-[#2b2b30]"
          >
            <span className="flex items-center gap-1.5">
              {layerCompsOpen ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
              Layer Comps ({activeDoc.layerComps?.length ?? 0})
            </span>
            <span className="text-[10px] font-normal text-zinc-400">States</span>
          </button>
          {layerCompsOpen && (
            <div className="px-2 pb-2 space-y-1.5">
              <div className="flex items-center gap-1">
                <input
                  type="text"
                  value={newCompName}
                  onChange={(e) => setNewCompName(e.target.value)}
                  placeholder="Comp name..."
                  className="flex-1 px-2 py-1 rounded-sm bg-white dark:bg-[#19191b] border border-zinc-200 dark:border-[#3c3c40] text-[11px]"
                />
                <button
                  type="button"
                  onClick={() => {
                    createLayerComp(newCompName || `Comp ${(activeDoc.layerComps?.length ?? 0) + 1}`);
                    setNewCompName('');
                  }}
                  className="px-2 py-1 rounded-sm bg-amber-500 hover:bg-amber-400 text-zinc-950 font-semibold text-[10px] whitespace-nowrap"
                >
                  + Capture Comp
                </button>
              </div>
              {(activeDoc.layerComps?.length ?? 0) === 0 ? (
                <div className="text-[10px] text-zinc-500 py-1 text-center">
                  Save visibility &amp; opacity snapshots across variants.
                </div>
              ) : (
                <div className="space-y-1 max-h-28 overflow-y-auto">
                  {activeDoc.layerComps!.map((comp) => (
                    <div
                      key={comp.id}
                      className="flex items-center justify-between gap-1 px-2 py-1 rounded-sm bg-white dark:bg-[#1e1e22] border border-zinc-200 dark:border-[#333338]"
                    >
                      <button
                        type="button"
                        onClick={() => applyLayerComp(comp.id)}
                        className="flex-1 text-left truncate text-[11px] font-medium hover:text-amber-500"
                        title="Apply this Layer Comp state"
                      >
                        {comp.name}
                      </button>
                      <button
                        type="button"
                        onClick={() => applyLayerComp(comp.id)}
                        className="px-1.5 py-0.5 rounded-xs bg-sky-500/15 text-sky-500 hover:bg-sky-500 hover:text-white text-[10px] font-medium"
                      >
                        Apply
                      </button>
                      <button
                        type="button"
                        aria-label={`Delete comp ${comp.name}`}
                        onClick={() => deleteLayerComp(comp.id)}
                        className="p-0.5 text-zinc-400 hover:text-rose-500"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      <input
        ref={layerImageInputRef}
        type="file"
        multiple
        accept="image/*"
        onChange={(e) => {
          if (e.target.files?.length) importImagesAsLayers(e.target.files);
          e.target.value = '';
        }}
        className="hidden"
      />

      {/* Layer Context Menu */}
      {contextMenu && contextLayer && (
        <div
          style={{ left: contextMenu.x, top: contextMenu.y }}
          onClick={(e) => e.stopPropagation()}
          className="fixed z-50 w-56 rounded-sm bg-white dark:bg-[#232326] border border-zinc-200 dark:border-[#3c3c40] shadow-2xl py-1 text-xs text-zinc-800 dark:text-zinc-100"
        >
          <div className="px-3 py-1 text-[10px] font-semibold text-zinc-400 truncate border-b border-zinc-100 dark:border-[#333338] mb-0.5">
            {contextLayer.name}
          </div>
          <button
            type="button"
            onClick={() => {
              const id = contextLayer.id;
              setContextMenu(null);
              handleFlattenExport(id);
            }}
            className="w-full px-3 py-1.5 text-left hover:bg-sky-500 hover:text-white flex items-center gap-2 font-medium transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            <span>
              {contextLayer.type === 'group'
                ? 'Flatten and Export Layer (Group PNG)'
                : 'Flatten and Export Layer (PNG)'}
            </span>
          </button>
          <button
            type="button"
            onClick={() => {
              const id = contextLayer.id;
              setContextMenu(null);
              mergeDownLayer(id);
            }}
            disabled={activeDoc.layers.findIndex((l) => l.id === contextLayer.id) >= activeDoc.layers.length - 1}
            className="w-full px-3 py-1.5 text-left hover:bg-zinc-100 dark:hover:bg-[#323238] flex items-center gap-2 disabled:opacity-40"
          >
            <Combine className="w-3.5 h-3.5 text-amber-500" />
            <span>Merge Down</span>
          </button>
          <button
            type="button"
            onClick={() => {
              toggleClippingMask(contextLayer.id);
              setContextMenu(null);
            }}
            className="w-full px-3 py-1.5 text-left hover:bg-zinc-100 dark:hover:bg-[#323238] flex items-center gap-2"
          >
            <CornerDownRight className="w-3.5 h-3.5 text-amber-500" />
            <span>{contextLayer.clippingMask ? 'Release Clipping Mask' : 'Create Clipping Mask'}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              selectLayer(contextLayer.id);
              setFxOpen(true);
              setContextMenu(null);
            }}
            className="w-full px-3 py-1.5 text-left hover:bg-zinc-100 dark:hover:bg-[#323238] flex items-center gap-2"
          >
            <Sparkles className="w-3.5 h-3.5 text-amber-500" />
            <span>Blending & Layer Styles (fx)</span>
          </button>
          <button
            type="button"
            onClick={() => {
              const id = contextLayer.id;
              setContextMenu(null);
              handleAutoBlend(id);
            }}
            className="w-full px-3 py-1.5 text-left hover:bg-zinc-100 dark:hover:bg-[#323238] flex items-center gap-2"
          >
            <Blend className="w-3.5 h-3.5 text-amber-500" />
            <span>Auto-Blend This Layer</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setContextMenu(null);
              handleAutoBlend();
            }}
            className="w-full px-3 py-1.5 text-left hover:bg-zinc-100 dark:hover:bg-[#323238] flex items-center gap-2"
          >
            <Sparkles className="w-3.5 h-3.5 text-amber-500" />
            <span>Auto-Blend All Stacked Layers</span>
          </button>
          <div className="my-1 border-t border-zinc-100 dark:border-[#333338]" />
          <button
            type="button"
            onClick={() => {
              duplicateLayer(contextLayer.id);
              setContextMenu(null);
            }}
            className="w-full px-3 py-1.5 text-left hover:bg-zinc-100 dark:hover:bg-[#323238] flex items-center gap-2"
          >
            <Copy className="w-3.5 h-3.5 text-zinc-400" />
            <span>Duplicate Layer</span>
          </button>
          {contextLayer.type !== 'group' && (
            <button
              type="button"
              onClick={() => {
                selectLayer(contextLayer.id);
                groupSelectedLayer();
                setContextMenu(null);
              }}
              className="w-full px-3 py-1.5 text-left hover:bg-zinc-100 dark:hover:bg-[#323238] flex items-center gap-2"
            >
              <FolderPlus className="w-3.5 h-3.5 text-zinc-400" />
              <span>Group Layer</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              convertLayerToSmartObject(contextLayer.id);
              setContextMenu(null);
            }}
            className="w-full px-3 py-1.5 text-left hover:bg-zinc-100 dark:hover:bg-[#323238] flex items-center gap-2"
          >
            <Layers className="w-3.5 h-3.5 text-sky-400" />
            <span>{contextLayer.isSmartObject ? 'Smart Object Active' : 'Convert to Smart Object'}</span>
          </button>
          {contextLayer.isSmartObject && (
            <button
              type="button"
              onClick={() => {
                openSmartObjectContents(contextLayer.id);
                setContextMenu(null);
              }}
              className="w-full px-3 py-1.5 text-left hover:bg-sky-500 hover:text-white flex items-center gap-2 font-medium"
            >
              <Edit3 className="w-3.5 h-3.5" />
              <span>Edit Smart Object Contents</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              toggleLayerMask(contextLayer.id);
              setContextMenu(null);
            }}
            className="w-full px-3 py-1.5 text-left hover:bg-zinc-100 dark:hover:bg-[#323238] flex items-center gap-2"
          >
            <CircleDot className="w-3.5 h-3.5 text-zinc-400" />
            <span>{contextLayer.hasMask ? 'Toggle Mask' : 'Add Spotlight Mask'}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              invertLayerMask(contextLayer.id);
              setContextMenu(null);
            }}
            className="w-full px-3 py-1.5 text-left hover:bg-zinc-100 dark:hover:bg-[#323238] flex items-center gap-2"
          >
            <Contrast className="w-3.5 h-3.5 text-amber-500" />
            <span>Invert Layer Mask</span>
          </button>
          <button
            type="button"
            onClick={() => {
              selectLayer(contextLayer.id);
              setSelectAndMaskModalOpen(true);
              setContextMenu(null);
            }}
            className="w-full px-3 py-1.5 text-left hover:bg-zinc-100 dark:hover:bg-[#323238] flex items-center gap-2"
          >
            <Sparkles className="w-3.5 h-3.5 text-sky-400" />
            <span>Select & Mask...</span>
          </button>
          <button
            type="button"
            onClick={() => {
              selectLayer(contextLayer.id);
              setIsPaintingMask(true);
              setActiveTool('brush');
              setContextMenu(null);
            }}
            className="w-full px-3 py-1.5 text-left hover:bg-zinc-100 dark:hover:bg-[#323238] flex items-center gap-2"
          >
            <Paintbrush className="w-3.5 h-3.5 text-amber-500" />
            <span>Paint Layer Mask (Reveal / Hide)</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setInlineRenameId(contextLayer.id);
              setInlineRenameText(contextLayer.name);
              setContextMenu(null);
            }}
            className="w-full px-3 py-1.5 text-left hover:bg-zinc-100 dark:hover:bg-[#323238] flex items-center gap-2"
          >
            <Edit3 className="w-3.5 h-3.5 text-zinc-400" />
            <span>Rename Layer</span>
          </button>
          <button
            type="button"
            disabled={activeDoc.layers.length <= 1}
            onClick={() => {
              deleteLayer(contextLayer.id);
              setContextMenu(null);
            }}
            className="w-full px-3 py-1.5 text-left hover:bg-rose-500/15 text-rose-500 flex items-center gap-2 disabled:opacity-40"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Delete Layer</span>
          </button>
        </div>
      )}
    </div>
  );
};
