import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Blend,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  CircleDot,
  Combine,
  Contrast,
  Copy,
  CornerDownRight,
  Download,
  Edit3,
  Eye,
  EyeOff,
  FilePlus2,
  Film,
  Folder,
  FolderPlus,
  Frame,
  GripVertical,
  Image as ImageIcon,
  ImagePlus,
  Layers,
  Link2,
  Lock,
  MoreVertical,
  Move,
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
import { PanelMenuButton, PanelMenuItem } from './PanelChrome';

const LAYER_COLOR_TAGS: Array<{
  id: NonNullable<LayerItem['colorTag']>;
  label: string;
  swatch: string;
  eyeBg: string;
}> = [
  { id: 'none', label: 'No Color', swatch: 'bg-transparent border border-zinc-400', eyeBg: '' },
  { id: 'red', label: 'Red', swatch: 'bg-rose-500', eyeBg: 'bg-rose-500/35' },
  { id: 'orange', label: 'Orange', swatch: 'bg-orange-500', eyeBg: 'bg-orange-500/35' },
  { id: 'yellow', label: 'Yellow', swatch: 'bg-yellow-400', eyeBg: 'bg-yellow-400/35' },
  { id: 'green', label: 'Green', swatch: 'bg-emerald-500', eyeBg: 'bg-emerald-500/35' },
  { id: 'blue', label: 'Blue', swatch: 'bg-sky-500', eyeBg: 'bg-sky-500/35' },
  { id: 'violet', label: 'Violet', swatch: 'bg-violet-500', eyeBg: 'bg-violet-500/35' },
  { id: 'gray', label: 'Gray', swatch: 'bg-zinc-400', eyeBg: 'bg-zinc-400/35' },
];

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

type LayerFilterKind = 'all' | 'image' | 'adjustment' | 'text' | 'shape' | 'smart-object';
type LayerFilterMode =
  | 'kind'
  | 'name'
  | 'effect'
  | 'mode'
  | 'attribute'
  | 'color'
  | 'smart-object'
  | 'selected'
  | 'artboard';

const LAYER_KIND_BUTTONS: Array<{ id: LayerFilterKind; label: string; title: string }> = [
  { id: 'image', label: 'Pixel', title: 'Filter for pixel layers' },
  { id: 'adjustment', label: 'Adj', title: 'Filter for adjustment layers' },
  { id: 'text', label: 'Type', title: 'Filter for type layers' },
  { id: 'shape', label: 'Shape', title: 'Filter for shape layers' },
  { id: 'smart-object', label: 'SO', title: 'Filter for Smart Objects' },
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
  const [filterMode, setFilterMode] = useState<LayerFilterMode>('kind');
  const [filterEnabled, setFilterEnabled] = useState<boolean>(true);
  const [layerSearch, setLayerSearch] = useState('');
  const [expandedFxLayers, setExpandedFxLayers] = useState<Record<string, boolean>>({});
  const [linkedLayerIds, setLinkedLayerIds] = useState<string[]>([]);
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
    if (filterEnabled) {
      if (filterMode === 'effect') {
        list = list.filter((l) => hasActiveLayerEffects(l.effects));
      } else if (filterMode === 'smart-object' || layerFilter === 'smart-object') {
        list = list.filter((l) => Boolean(l.isSmartObject));
      } else if (layerFilter !== 'all') {
        list = list.filter((l) => l.type === layerFilter);
      }
    }
    const q = layerSearch.trim().toLowerCase();
    if (q) {
      list = list.filter((l) => l.name.toLowerCase().includes(q));
    }
    return list;
  }, [activeDoc, filterEnabled, filterMode, layerFilter, layerSearch]);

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

  const toggleLockFlag = (flag: 'transparency' | 'pixels' | 'position' | 'autoNest') => {
    if (!selectedLayer) return;
    const prev = selectedLayer.lockFlags ?? {};
    const nextVal = !prev[flag];
    updateLayerProps(
      selectedLayer.id,
      {
        lockFlags: {
          ...prev,
          [flag]: nextVal,
        },
      },
      true
    );
  };

  const renderLayerThumbnail = (layer: LayerItem, realIndex: number, isSelected: boolean) => {
    const isBaseBackground =
      layer.type === 'image' && !layer.rasterDataUrl && realIndex === activeDoc.layers.length - 1;
    const previewSrc = layer.rasterDataUrl ?? (isBaseBackground ? activeDoc.originalDataUrl : undefined);

    if (layer.type === 'text') {
      return (
        <div
          className={`relative w-9 h-9 shrink-0 flex items-center justify-center ${
            isSelected ? 'text-white' : 'text-zinc-100'
          }`}
        >
          {/* Photoshop CC corner brackets around active Type thumbnail */}
          {isSelected && (
            <>
              <span className="absolute top-0 left-0 w-2 h-2 border-t-[1.5px] border-l-[1.5px] border-white" />
              <span className="absolute top-0 right-0 w-2 h-2 border-t-[1.5px] border-r-[1.5px] border-white" />
              <span className="absolute bottom-0 left-0 w-2 h-2 border-b-[1.5px] border-l-[1.5px] border-white" />
              <span className="absolute bottom-0 right-0 w-2 h-2 border-b-[1.5px] border-r-[1.5px] border-white" />
            </>
          )}
          <span
            className="font-serif font-semibold text-lg leading-none select-none"
            style={{ color: isSelected ? '#f4f4f5' : layer.textColor ?? '#ffffff' }}
          >
            T
          </span>
        </div>
      );
    }

    return (
      <div
        className={`relative w-8 h-9 border overflow-hidden shrink-0 flex items-center justify-center ${
          isBaseBackground
            ? 'border-zinc-400/90 bg-gradient-to-b from-zinc-100 via-zinc-200 to-zinc-500'
            : 'border-zinc-400/80 alpha-checkerboard'
        }`}
      >
        {previewSrc ? (
          <img
            src={previewSrc}
            alt={layer.name}
            className="w-full h-full object-cover pointer-events-none"
          />
        ) : layer.type === 'shape' ? (
          <span
            className="w-4 h-4 rounded-xs border border-white/50"
            style={{ backgroundColor: layer.fillColor ?? '#f59e0b' }}
          />
        ) : layer.type === 'adjustment' ? (
          <Contrast className="w-4 h-4 text-zinc-100" />
        ) : layer.type === 'group' ? (
          <Folder className="w-4 h-4 text-zinc-200" />
        ) : (
          <Paintbrush className="w-3.5 h-3.5 text-zinc-400 opacity-70" />
        )}
        {/* Smart Object corner page glyph badge (matching Photoshop CC screenshot) */}
        {layer.isSmartObject && (
          <span
            title="Smart Object"
            className="absolute bottom-0 right-0 w-3.5 h-3.5 bg-zinc-200 text-zinc-900 border-t border-l border-zinc-700 flex items-center justify-center"
          >
            <svg viewBox="0 0 12 12" className="w-2.5 h-2.5 fill-current">
              <path d="M2 1h5.5L10 3.5V11H2V1zm1 1v8h6V4H7V2H3zm2 3h3v3H5V5z" />
            </svg>
            <span className="sr-only">SO</span>
          </span>
        )}
      </div>
    );
  };

  return (
    <div
      className="ps-panel flex flex-col h-full overflow-hidden text-xs relative select-none"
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

      {/* Photoshop CC Row 1: Kind Filter Bar + 5 Icons + Filter Toggle Pill */}
      <div className="px-2 py-1.5 border-b border-zinc-300 dark:border-[#383838] bg-zinc-100 dark:bg-[#4b4b4b] shrink-0 space-y-1.5">
        <div className="flex items-center gap-1.5">
          <div className="relative flex items-center bg-white dark:bg-[#3f3f3f] border border-zinc-300 dark:border-[#626262] rounded-xs px-1.5 py-0.5 text-[11px] shrink-0">
            <Search className="w-3 h-3 text-zinc-500 dark:text-zinc-300 mr-1 shrink-0" />
            <select
              aria-label="Layer Filter Mode"
              value={filterMode}
              onChange={(e) => setFilterMode(e.target.value as LayerFilterMode)}
              className="bg-transparent text-zinc-800 dark:text-zinc-100 focus:outline-none pr-1 text-[11px] cursor-pointer"
            >
              <option value="kind">Kind</option>
              <option value="name">Name</option>
              <option value="effect">Effect</option>
              <option value="mode">Mode</option>
              <option value="attribute">Attribute</option>
              <option value="color">Color</option>
              <option value="smart-object">Smart Object</option>
              <option value="selected">Selected</option>
              <option value="artboard">Artboard</option>
            </select>
          </div>
          {filterMode === 'name' ? (
            <input
              type="text"
              value={layerSearch}
              onChange={(e) => setLayerSearch(e.target.value)}
              placeholder="Filter layers..."
              className="flex-1 min-w-0 px-1.5 py-0.5 rounded-xs bg-white dark:bg-[#3a3a3a] border border-zinc-300 dark:border-[#626262] text-[11px] text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-sky-400"
            />
          ) : (
            <div className="flex items-center gap-0.5 flex-1 justify-between">
              {LAYER_KIND_BUTTONS.map((f) => {
                const isActive = filterEnabled && layerFilter === f.id;
                return (
                  <button
                    key={f.id}
                    type="button"
                    title={f.title}
                    aria-label={f.title}
                    onClick={() => {
                      if (layerFilter === f.id) {
                        setLayerFilter('all');
                      } else {
                        setLayerFilter(f.id);
                        setFilterEnabled(true);
                      }
                    }}
                    className={`w-6 h-6 rounded-xs flex items-center justify-center transition-colors ${
                      isActive
                        ? 'bg-[#313131] text-white border border-[#222222] shadow-inner'
                        : 'text-zinc-600 dark:text-zinc-200 hover:bg-zinc-200 dark:hover:bg-[#5c5c5c]'
                    }`}
                  >
                    {f.id === 'image' && <ImageIcon className="w-3.5 h-3.5" />}
                    {f.id === 'adjustment' && <Contrast className="w-3.5 h-3.5" />}
                    {f.id === 'text' && <Type className="w-3.5 h-3.5" />}
                    {f.id === 'shape' && <Frame className="w-3.5 h-3.5" />}
                    {f.id === 'smart-object' && <Layers className="w-3.5 h-3.5" />}
                  </button>
                );
              })}
            </div>
          )}
          {/* Vertical Filter On/Off Pill Switch (matching screenshot top right) */}
          <button
            type="button"
            role="switch"
            aria-checked={filterEnabled && (layerFilter !== 'all' || filterMode === 'effect' || filterMode === 'smart-object')}
            aria-label="Toggle layer filtering"
            title={filterEnabled ? 'Turn layer filtering off' : 'Turn layer filtering on'}
            onClick={() => setFilterEnabled((v) => !v)}
            className={`w-3 h-6 rounded-full border border-[#2b2b2b] p-px flex flex-col shrink-0 transition-colors ${
              filterEnabled && layerFilter !== 'all'
                ? 'bg-[#1473e6] justify-start'
                : 'bg-[#3a3a3a] justify-start'
            }`}
          >
            <span className="w-2 h-2.5 rounded-full bg-zinc-200 block shadow-xs" />
          </button>
          <PanelMenuButton
            title="Layers Panel Menu"
            items={
              [
                { id: 'new-l', label: 'New Layer...', shortcut: 'Shift+Ctrl+N', onSelect: () => addLayer('paint', { name: 'Blank Paint Layer' }) },
                { id: 'dup-l', label: 'Duplicate Layer...', disabled: !selectedLayer, onSelect: () => selectedLayer && duplicateLayer(selectedLayer.id) },
                { id: 'del-l', label: 'Delete Layer', disabled: !selectedLayer || activeDoc.layers.length <= 1, onSelect: () => selectedLayer && deleteLayer(selectedLayer.id) },
                { id: 'd1', divider: true },
                { id: 'new-g', label: 'New Group...', onSelect: groupSelectedLayer },
                { id: 'conv-so', label: 'Convert to Smart Object', disabled: !selectedLayer, onSelect: () => selectedLayer && convertLayerToSmartObject(selectedLayer.id) },
                { id: 'fx-opts', label: 'Blending Options...', disabled: !selectedLayer, onSelect: () => setFxOpen(true) },
                { id: 'clip', label: selectedLayer?.clippingMask ? 'Release Clipping Mask' : 'Create Clipping Mask', shortcut: 'Alt+Ctrl+G', disabled: !selectedLayer, onSelect: () => selectedLayer && toggleClippingMask(selectedLayer.id) },
                { id: 'd2', divider: true },
                { id: 'merge-d', label: 'Merge Down', shortcut: 'Ctrl+E', disabled: !canMergeDown, onSelect: () => selectedLayer && mergeDownLayer(selectedLayer.id) },
                { id: 'flat', label: 'Flatten Image', disabled: activeDoc.layers.length <= 1, onSelect: flattenAllLayers },
              ] satisfies PanelMenuItem[]
            }
          />
        </div>
      </div>

      {/* Photoshop CC Row 2 (Blend Mode + Opacity) & Row 3 (Lock 5 Icons + Fill) */}
      {selectedLayer && (
        <div className="px-2 py-1.5 border-b border-zinc-300 dark:border-[#383838] bg-white dark:bg-[#4b4b4b] space-y-1.5 shrink-0">
          {/* Row 2: Blend Mode + Opacity */}
          <div className="flex items-center justify-between gap-2">
            <select
              aria-label="Layer Blend Mode"
              value={selectedLayer.blendMode}
              onChange={(e) =>
                updateLayerProps(selectedLayer.id, { blendMode: e.target.value as BlendMode }, true)
              }
              className="flex-1 min-w-0 px-2 py-0.5 rounded-xs bg-zinc-100 dark:bg-[#3f3f3f] border border-zinc-300 dark:border-[#626262] text-[11px] text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-sky-400"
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
            <div className="flex items-center gap-1 shrink-0">
              <span className="text-[11px] text-zinc-600 dark:text-zinc-200">Opacity:</span>
              <div className="relative w-14 bg-zinc-100 dark:bg-[#3f3f3f] border border-zinc-300 dark:border-[#626262] rounded-xs px-1.5 pt-0.5 pb-1">
                <div className="flex items-center justify-between text-[10px] font-mono-nums text-zinc-900 dark:text-zinc-100 leading-none">
                  <span>{selectedLayer.opacity}%</span>
                  <ChevronDown className="w-2.5 h-2.5 text-zinc-400" />
                </div>
                <input
                  aria-label="Layer Opacity"
                  type="range"
                  min={0}
                  max={100}
                  value={selectedLayer.opacity}
                  onChange={(e) => updateLayerProps(selectedLayer.id, { opacity: Number(e.target.value) })}
                  className="absolute inset-x-0 bottom-0 w-full h-1.5 opacity-60 hover:opacity-100 cursor-pointer accent-zinc-200"
                />
              </div>
            </div>
          </div>

          {/* Row 3: Lock (5 Photoshop CC icons) + Fill */}
          <div className="flex items-center justify-between gap-1.5">
            <div className="flex items-center gap-0.5">
              <span className="text-[11px] text-zinc-600 dark:text-zinc-200 mr-1">Lock:</span>
              <button
                type="button"
                title="Lock transparent pixels"
                aria-label="Lock transparent pixels"
                onClick={() => toggleLockFlag('transparency')}
                className={`p-1 rounded-xs transition-colors ${
                  selectedLayer.lockFlags?.transparency
                    ? 'bg-[#313131] text-white ring-1 ring-[#222222]'
                    : 'text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-[#5c5c5c]'
                }`}
              >
                <span className="w-3 h-3 block border border-current alpha-checkerboard opacity-90" />
              </button>
              <button
                type="button"
                title="Lock image pixels"
                aria-label="Lock image pixels"
                onClick={() => toggleLockFlag('pixels')}
                className={`p-1 rounded-xs transition-colors ${
                  selectedLayer.lockFlags?.pixels
                    ? 'bg-[#313131] text-white ring-1 ring-[#222222]'
                    : 'text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-[#5c5c5c]'
                }`}
              >
                <Paintbrush className="w-3 h-3" />
              </button>
              <button
                type="button"
                title="Lock position"
                aria-label="Lock position"
                onClick={() => toggleLockFlag('position')}
                className={`p-1 rounded-xs transition-colors ${
                  selectedLayer.lockFlags?.position
                    ? 'bg-[#313131] text-white ring-1 ring-[#222222]'
                    : 'text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-[#5c5c5c]'
                }`}
              >
                <Move className="w-3 h-3" />
              </button>
              <button
                type="button"
                title="Prevent auto-nesting into and out of artboards"
                aria-label="Lock auto-nesting"
                onClick={() => toggleLockFlag('autoNest')}
                className={`p-1 rounded-xs transition-colors ${
                  selectedLayer.lockFlags?.autoNest
                    ? 'bg-[#313131] text-white ring-1 ring-[#222222]'
                    : 'text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-[#5c5c5c]'
                }`}
              >
                <Frame className="w-3 h-3" />
              </button>
              <button
                type="button"
                title="Lock all"
                aria-label="Lock all"
                onClick={() => toggleLayerLock(selectedLayer.id)}
                className={`p-1 rounded-xs transition-colors ${
                  selectedLayer.locked || selectedLayer.lockFlags?.all
                    ? 'bg-[#313131] text-white ring-1 ring-[#222222]'
                    : 'text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-[#5c5c5c]'
                }`}
              >
                <Lock className="w-3 h-3" />
              </button>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <span className="text-[11px] text-zinc-600 dark:text-zinc-200">Fill:</span>
              <div className="relative w-14 bg-zinc-100 dark:bg-[#3f3f3f] border border-zinc-300 dark:border-[#626262] rounded-xs px-1.5 pt-0.5 pb-1">
                <div className="flex items-center justify-between text-[10px] font-mono-nums text-zinc-900 dark:text-zinc-100 leading-none">
                  <span>{selectedLayer.fillOpacity ?? 100}%</span>
                  <ChevronDown className="w-2.5 h-2.5 text-zinc-400" />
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
                  className="absolute inset-x-0 bottom-0 w-full h-1.5 opacity-60 hover:opacity-100 cursor-pointer accent-zinc-200"
                />
              </div>
            </div>
          </div>

          {/* Compact Utility Actions Row (Stack Images, Clip Mask, Animate, etc.) */}
          <div className="flex items-center gap-1 pt-0.5 overflow-x-auto no-scrollbar">
            <button
              type="button"
              onClick={() => layerImageInputRef.current?.click()}
              title="Stack one or more images onto the canvas as compositing layers"
              className="px-1.5 py-0.5 rounded-xs bg-zinc-200/80 dark:bg-[#3d3d3d] hover:bg-sky-500 hover:text-white border border-zinc-300 dark:border-[#555555] text-zinc-700 dark:text-zinc-200 text-[10px] flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors"
            >
              <ImagePlus className="w-3 h-3" /> Stack Images
            </button>
            <button
              type="button"
              onClick={() => toggleClippingMask(selectedLayer.id)}
              title="Clip this layer to the silhouette of the layer directly beneath it"
              className={`px-1.5 py-0.5 rounded-xs border text-[10px] flex items-center gap-0.5 transition-colors whitespace-nowrap shrink-0 ${
                selectedLayer.clippingMask
                  ? 'bg-amber-500 text-zinc-950 border-amber-500 font-semibold'
                  : 'bg-zinc-200/80 dark:bg-[#3d3d3d] border-zinc-300 dark:border-[#555555] text-zinc-700 dark:text-zinc-200 hover:border-sky-400'
              }`}
            >
              <CornerDownRight className="w-3 h-3" />
              {selectedLayer.clippingMask ? 'Clipped' : 'Clip Mask'}
            </button>
            <button
              type="button"
              onClick={() => {
                setRightPanelCollapsed(false);
                setRightPanelTab('timeline');
              }}
              title="Open Motion Timeline to animate selected layer"
              className="px-1.5 py-0.5 rounded-xs bg-zinc-200/80 dark:bg-[#3d3d3d] hover:bg-amber-500 hover:text-zinc-950 border border-zinc-300 dark:border-[#555555] text-zinc-700 dark:text-zinc-200 text-[10px] flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors"
            >
              <Film className="w-3 h-3" /> Animate
            </button>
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

      {/* Drag-and-Drop Compositing Layer Stack (Photoshop CC #4d4d4d / #6a6a6a style) */}
      <div className="flex-1 overflow-y-auto divide-y divide-zinc-200 dark:divide-[#383838] bg-zinc-50 dark:bg-[#464646]">
        {filteredLayers.length === 0 ? (
          <div className="text-center py-8 px-4 text-[11px] text-zinc-400 space-y-2">
            <div>No {layerFilter === 'all' ? '' : `${layerFilter} `}layers match your filter.</div>
            <button
              type="button"
              onClick={() => layerImageInputRef.current?.click()}
              className="px-2.5 py-1 rounded-xs bg-[#1473e6] text-white font-medium text-[11px]"
            >
              Stack Images Onto Canvas
            </button>
          </div>
        ) : (
          filteredLayers.map((layer) => {
            const realIndex = activeDoc.layers.findIndex((l) => l.id === layer.id);
            const isSelected =
              layer.id === activeDoc.selectedLayerId || selectedLayerIds.includes(layer.id);
            const isBgLayer = layer.name === 'Background' && realIndex === activeDoc.layers.length - 1;
            const fxItems: Array<{ key: keyof LayerEffects; label: string; enabled: boolean }> = [];
            if (layer.effects?.dropShadow?.enabled) fxItems.push({ key: 'dropShadow', label: 'Drop Shadow', enabled: true });
            if (layer.effects?.outerGlow?.enabled) fxItems.push({ key: 'outerGlow', label: 'Outer Glow', enabled: true });
            if (layer.effects?.stroke?.enabled) fxItems.push({ key: 'stroke', label: 'Stroke', enabled: true });
            if (layer.effects?.colorOverlay?.enabled) fxItems.push({ key: 'colorOverlay', label: 'Color Overlay', enabled: true });
            const fxActive =
              hasActiveLayerEffects(layer.effects) ||
              isBlendIfActive(layer.blendIf) ||
              Boolean(layer.smartFilters?.some((f) => f.enabled));
            const isFxExpanded = expandedFxLayers[layer.id] ?? fxItems.length > 0;
            const isDropTarget = dragOverLayerId === layer.id && draggedLayerId !== layer.id;

            return (
              <div key={layer.id}>
                <div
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
                className={`group flex items-stretch cursor-pointer transition-colors relative min-h-[48px] ${
                  isSelected
                    ? 'bg-sky-100 dark:bg-[#6a6a6a]'
                    : 'bg-white dark:bg-[#4d4d4d] hover:bg-zinc-100 dark:hover:bg-[#575757]'
                } ${isDropTarget ? 'ring-1 ring-inset ring-sky-400' : ''} ${
                  draggedLayerId === layer.id ? 'opacity-50' : ''
                }`}
              >
                {/* Photoshop Left Fixed Eye Visibility Column */}
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    toggleLayerVisibility(layer.id);
                  }}
                  className={`w-8 shrink-0 flex items-center justify-center border-r border-zinc-200 dark:border-[#3c3c3c] transition-colors ${
                    LAYER_COLOR_TAGS.find((t) => t.id === (layer.colorTag ?? 'none'))?.eyeBg ?? ''
                  } ${
                    layer.visible
                      ? 'text-zinc-700 dark:text-zinc-100 hover:bg-black/10'
                      : 'text-zinc-400 dark:text-zinc-500 hover:text-zinc-200'
                  }`}
                  aria-label={layer.visible ? `Hide ${layer.name}` : `Show ${layer.name}`}
                  title={layer.visible ? 'Hide layer' : 'Show layer'}
                >
                  {layer.visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                </button>

                <div className="flex-1 min-w-0 flex items-center gap-2 px-2 py-1.5">
                  {/* Hierarchy & Clipping indent */}
                  {layer.parentId && <span className="w-2 shrink-0" />}
                  {layer.clippingMask && (
                    <CornerDownRight
                      className="w-3 h-3 text-zinc-200 shrink-0"
                      aria-label="Clipped layer"
                    />
                  )}

                  {/* Live Layer Thumbnail + Optional Linked Mask Thumbnail */}
                  <div className="flex items-center gap-1 shrink-0">
                    {renderLayerThumbnail(layer, realIndex, isSelected)}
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
                        className={`w-7 h-9 border overflow-hidden flex items-center justify-center bg-zinc-900 ${
                          layer.maskEnabled === false
                            ? 'border-rose-500 opacity-50'
                            : 'border-white/80'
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

                  {/* Layer Name */}
                  <div className="min-w-0 flex-1">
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
                          className="w-full px-1 py-0.5 rounded-xs bg-white dark:bg-[#2b2b2b] border border-sky-400 text-[11px] focus:outline-none"
                        />
                      ) : (
                        <div
                          onDoubleClick={(e) => {
                            e.stopPropagation();
                            setInlineRenameId(layer.id);
                            setInlineRenameText(layer.name);
                          }}
                          className={`truncate text-[12px] ${
                            isBgLayer ? 'italic' : ''
                          } ${
                            layer.visible
                              ? 'text-zinc-900 dark:text-zinc-100'
                              : 'text-zinc-400 dark:text-zinc-400 italic'
                          }`}
                        >
                          {layer.name}
                        </div>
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
                  </div>

                  {/* Right side: fx + collapse chevron (like screenshot), lock icon, subtle hover actions */}
                  <div
                    className="flex items-center gap-1 shrink-0"
                    onClick={(e) => e.stopPropagation()}
                  >
                    {fxActive && (
                      <button
                        type="button"
                        draggable
                        onDragStart={(e) => {
                          e.stopPropagation();
                          e.dataTransfer.setData('application/x-pm-fx', layer.id);
                          e.dataTransfer.effectAllowed = 'copy';
                        }}
                        onClick={() =>
                          setExpandedFxLayers((prev) => ({
                            ...prev,
                            [layer.id]: !(prev[layer.id] ?? fxItems.length > 0),
                          }))
                        }
                        title="Drag fx badge onto another layer to copy styles · Click to expand/collapse effects"
                        className="flex items-center gap-0.5 text-zinc-100 hover:text-white px-0.5 cursor-pointer"
                      >
                        <span className="font-serif italic text-[13px] leading-none">fx</span>
                        {isFxExpanded ? (
                          <ChevronUp className="w-3 h-3" />
                        ) : (
                          <ChevronDown className="w-3 h-3" />
                        )}
                      </button>
                    )}
                    {(layer.locked || layer.lockFlags?.all) && (
                      <button
                        type="button"
                        onClick={() => toggleLayerLock(layer.id)}
                        title={layer.name === 'Background' ? 'Unlock Background Layer' : 'Unlock Layer'}
                        className="p-0.5 text-zinc-100/90 hover:text-white"
                      >
                        <Lock className="w-3.5 h-3.5" />
                      </button>
                    )}
                    <div className="hidden group-hover:flex items-center gap-0.5">
                      <button
                        type="button"
                        onClick={() => moveLayerOrder(layer.id, 'up')}
                        disabled={realIndex <= 0}
                        className="p-0.5 text-zinc-300 hover:text-white disabled:opacity-20"
                        title="Move Layer Up"
                      >
                        <ArrowUp className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveLayerOrder(layer.id, 'down')}
                        disabled={realIndex === activeDoc.layers.length - 1}
                        className="p-0.5 text-zinc-300 hover:text-white disabled:opacity-20"
                        title="Move Layer Down"
                      >
                        <ArrowDown className="w-3 h-3" />
                      </button>
                      {!layer.locked && (
                        <button
                          type="button"
                          onClick={() => toggleLayerLock(layer.id)}
                          className="p-0.5 text-zinc-300 hover:text-white"
                          title="Lock Layer"
                        >
                          <Unlock className="w-3 h-3" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={(e) => openContextMenu(e, layer.id)}
                        className="p-0.5 text-zinc-300 hover:text-white"
                        title="Layer Options"
                      >
                        <MoreVertical className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              {/* Photoshop CC Expandable Effects & Individual Effect Sub-Rows */}
              {fxItems.length > 0 && isFxExpanded && (
                <div className="bg-zinc-100/80 dark:bg-[#4a4a4a] divide-y divide-zinc-200/70 dark:divide-[#3f3f3f] border-t border-zinc-200/70 dark:border-[#3c3c3c]">
                  <div className="flex items-center gap-2 pl-12 pr-2 py-1 text-[11px] text-zinc-700 dark:text-zinc-100">
                    <button
                      type="button"
                      onClick={() => {
                        const disabledFx: LayerEffects = {
                          dropShadow: layer.effects?.dropShadow ? { ...layer.effects.dropShadow, enabled: false } : undefined,
                          outerGlow: layer.effects?.outerGlow ? { ...layer.effects.outerGlow, enabled: false } : undefined,
                          stroke: layer.effects?.stroke ? { ...layer.effects.stroke, enabled: false } : undefined,
                          colorOverlay: layer.effects?.colorOverlay ? { ...layer.effects.colorOverlay, enabled: false } : undefined,
                        };
                        updateLayerEffects(layer.id, disabledFx, true);
                      }}
                      title="Hide all effects on this layer"
                      className="text-zinc-700 dark:text-zinc-100 hover:text-white"
                    >
                      <Eye className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        selectLayer(layer.id);
                        setFxOpen(true);
                      }}
                      className="hover:underline text-left"
                    >
                      Effects
                    </button>
                  </div>
                  {fxItems.map((fxItem) => (
                    <div
                      key={fxItem.key}
                      className="flex items-center gap-2 pl-16 pr-2 py-1 text-[11px] text-zinc-700 dark:text-zinc-100"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          const existing = layer.effects?.[fxItem.key];
                          if (!existing || typeof existing !== 'object') return;
                          updateLayerEffects(
                            layer.id,
                            {
                              ...layer.effects,
                              [fxItem.key]: { ...existing, enabled: false },
                            },
                            true
                          );
                        }}
                        title={`Hide ${fxItem.label}`}
                        className="text-zinc-700 dark:text-zinc-100 hover:text-white"
                      >
                        <Eye className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          selectLayer(layer.id);
                          setFxOpen(true);
                        }}
                        className="hover:underline text-left"
                      >
                        {fxItem.label}
                      </button>
                    </div>
                  ))}
                </div>
              )}
              </div>
            );
          })
        )}
      </div>

      {/* Photoshop CC Bottom Action Footer (Link · fx ▾ · Mask · Adjustment · Group · New · Trash) */}
      <div className="border-t border-zinc-300 dark:border-[#383838] bg-zinc-100 dark:bg-[#4b4b4b] shrink-0">
        <div className="px-3 py-1.5 flex items-center justify-around">
          <button
            type="button"
            onClick={() => {
              if (!selectedLayer) return;
              const isLinked = linkedLayerIds.includes(selectedLayer.id);
              setLinkedLayerIds((prev) =>
                isLinked ? prev.filter((id) => id !== selectedLayer.id) : [...prev, selectedLayer.id]
              );
              showToast(isLinked ? `Unlinked "${selectedLayer.name}"` : `Linked "${selectedLayer.name}"`);
            }}
            title="Link Layers"
            aria-label="Link Layers"
            className={`p-1 rounded-xs transition-colors ${
              selectedLayer && linkedLayerIds.includes(selectedLayer.id)
                ? 'bg-[#313131] text-white'
                : 'text-zinc-600 dark:text-zinc-200 hover:bg-zinc-200 dark:hover:bg-[#5c5c5c]'
            }`}
          >
            <Link2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setFxOpen((o) => !o)}
            title="Add a Layer Style (fx)"
            className="px-1 py-0.5 rounded-xs hover:bg-zinc-200 dark:hover:bg-[#5c5c5c] text-zinc-700 dark:text-zinc-100 flex items-end gap-0.5"
          >
            <span className="font-serif italic text-[13px] font-semibold leading-none">fx</span>
            <span className="text-[8px] leading-none opacity-75">▾</span>
          </button>
          <button
            type="button"
            onClick={() => selectedLayer && toggleLayerMask(selectedLayer.id)}
            title="Add / Toggle Layer Mask"
              className="p-1 rounded-xs hover:bg-zinc-200 dark:hover:bg-[#5c5c5c] text-zinc-700 dark:text-zinc-100"
            >
              <svg viewBox="0 0 18 14" className="w-4 h-3.5 fill-current">
                <path d="M1 0h16a1 1 0 011 1v12a1 1 0 01-1 1H1a1 1 0 01-1-1V1a1 1 0 011-1zm8 3a4 4 0 100 8 4 4 0 000-8z" />
              </svg>
            </button>
            <button
              type="button"
              onClick={() => setAdjPickerOpen((o) => !o)}
              title="Create New Fill or Adjustment Layer (Curves, Levels, Hue/Sat, B&W)"
              className={`p-1 rounded-xs text-zinc-700 dark:text-zinc-100 flex items-end gap-0.5 ${
                adjPickerOpen ? 'bg-[#313131] text-white' : 'hover:bg-zinc-200 dark:hover:bg-[#5c5c5c]'
              }`}
            >
              <Contrast className="w-3.5 h-3.5" />
              <span className="text-[8px] leading-none opacity-75">▾</span>
            </button>
            <button
              type="button"
              onClick={groupSelectedLayer}
              title="Create a New Group"
              className="p-1 rounded-xs hover:bg-zinc-200 dark:hover:bg-[#5c5c5c] text-zinc-700 dark:text-zinc-100"
            >
              <FolderPlus className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => addLayer('paint', { name: 'Blank Paint Layer' })}
              title="Create Layer"
              className="p-1 rounded-xs hover:bg-zinc-200 dark:hover:bg-[#5c5c5c] text-zinc-700 dark:text-zinc-100"
            >
              <FilePlus2 className="w-3.5 h-3.5" />
            </button>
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
              className={`p-1 rounded-xs transition-colors disabled:opacity-25 ${
                isTrashDropOver
                  ? 'bg-rose-500 text-white scale-110'
                  : 'hover:bg-rose-500/20 hover:text-rose-300 text-zinc-700 dark:text-zinc-100'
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

        {/* Adjustment Layer Preset Picker (Photoshop CC Half-Circle Menu) */}
        {adjPickerOpen && (
          <div className="px-2 pb-2 pt-1.5 border-t border-zinc-200/70 dark:border-[#323236] space-y-1">
            <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
              <span>Fill or Adjustment Layer</span>
              <button
                type="button"
                onClick={() => setAdjPickerOpen(false)}
                className="text-zinc-400 hover:text-zinc-200"
              >
                ×
              </button>
            </div>
            <div className="grid grid-cols-2 gap-1">
              <button
                type="button"
                onClick={() => {
                  addLayer('shape', {
                    name: 'Solid Color Fill',
                    shapeKind: 'rectangle',
                    fillColor: '#1473e6',
                    x: 0,
                    y: 0,
                    width: 1,
                    height: 1,
                    opacity: 100,
                  });
                  setAdjPickerOpen(false);
                }}
                className="py-1 px-2 text-left rounded-sm bg-white dark:bg-[#2c2c31] hover:bg-[#1473e6] hover:text-white border border-zinc-200 dark:border-[#3d3d43] text-[10px] font-medium transition-colors"
              >
                Solid Color...
              </button>
              <button
                type="button"
                onClick={() => {
                  addLayer('shape', {
                    name: 'Gradient Fill',
                    shapeKind: 'rectangle',
                    fillColor: '#1473e6',
                    shapeGradient: {
                      type: 'linear',
                      angleDeg: 135,
                      enabled: true,
                      stops: [
                        { offset: 0, color: '#1473e6' },
                        { offset: 1, color: '#09090b' },
                      ],
                    },
                    x: 0,
                    y: 0,
                    width: 1,
                    height: 1,
                    opacity: 75,
                  });
                  setAdjPickerOpen(false);
                }}
                className="py-1 px-2 text-left rounded-sm bg-white dark:bg-[#2c2c31] hover:bg-[#1473e6] hover:text-white border border-zinc-200 dark:border-[#3d3d43] text-[10px] font-medium transition-colors"
              >
                Gradient...
              </button>
              {([
                ['contrast', 'Brightness/Contrast'],
                ['levels', 'Levels'],
                ['curves', 'Curves'],
                ['hue-sat', 'Hue/Saturation'],
                ['color-balance', 'Color Balance'],
                ['bw', 'Black & White'],
              ] as const).map(([kind, label]) => (
                <button
                  key={kind}
                  type="button"
                  onClick={() => {
                    addAdjustmentLayerPreset(kind);
                    setAdjPickerOpen(false);
                  }}
                  className="py-1 px-2 text-left rounded-sm bg-white dark:bg-[#2c2c31] hover:bg-[#1473e6] hover:text-white border border-zinc-200 dark:border-[#3d3d43] text-[10px] font-medium transition-colors"
                >
                  {label}
                </button>
              ))}
              <button
                type="button"
                onClick={() => {
                  addLayer('adjustment', {
                    name: 'Exposure',
                    adjustmentParams: { exposure: 25, contrast: 8 },
                  });
                  setAdjPickerOpen(false);
                }}
                className="py-1 px-2 text-left rounded-sm bg-white dark:bg-[#2c2c31] hover:bg-[#1473e6] hover:text-white border border-zinc-200 dark:border-[#3d3d43] text-[10px] font-medium transition-colors"
              >
                Exposure
              </button>
              <button
                type="button"
                onClick={() => {
                  addLayer('adjustment', {
                    name: 'Vibrance',
                    adjustmentParams: { vibrance: 38, saturation: 12 },
                  });
                  setAdjPickerOpen(false);
                }}
                className="py-1 px-2 text-left rounded-sm bg-white dark:bg-[#2c2c31] hover:bg-[#1473e6] hover:text-white border border-zinc-200 dark:border-[#3d3d43] text-[10px] font-medium transition-colors"
              >
                Vibrance
              </button>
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
          className="ps-menu fixed z-50 w-56 rounded-xs py-1 text-xs"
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
          <div className="my-1 border-t border-zinc-100 dark:border-[#333338]" />
          <div className="px-3 py-1">
            <div className="text-[10px] text-zinc-400 mb-1">Layer Color Label</div>
            <div className="flex items-center gap-1.5">
              {LAYER_COLOR_TAGS.map((tag) => {
                const isTag = (contextLayer.colorTag ?? 'none') === tag.id;
                return (
                  <button
                    key={tag.id}
                    type="button"
                    title={tag.label}
                    aria-label={`Set layer color ${tag.label}`}
                    onClick={() => {
                      updateLayerProps(contextLayer.id, { colorTag: tag.id }, true);
                      setContextMenu(null);
                    }}
                    className={`w-4 h-4 rounded-xs ${tag.swatch} ${
                      isTag ? 'ring-2 ring-sky-400 scale-110' : 'hover:scale-110'
                    } transition-transform`}
                  />
                );
              })}
            </div>
          </div>
          <div className="my-1 border-t border-zinc-100 dark:border-[#333338]" />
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
