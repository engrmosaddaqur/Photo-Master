import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Blend,
  CircleDot,
  Copy,
  Download,
  Edit3,
  Eye,
  EyeOff,
  Folder,
  FolderPlus,
  Image as ImageIcon,
  ImagePlus,
  Lock,
  MoreVertical,
  Paintbrush,
  Plus,
  Sliders,
  Sparkles,
  Square,
  Trash2,
  Type,
  Unlock,
} from 'lucide-react';
import { useEditor } from '../state/EditorContext';
import { BlendMode, LayerItem } from '../types/editor';

const BLEND_MODES: Array<{ value: BlendMode; label: string }> = [
  { value: 'source-over', label: 'Normal' },
  { value: 'multiply', label: 'Multiply' },
  { value: 'screen', label: 'Screen' },
  { value: 'overlay', label: 'Overlay' },
  { value: 'darken', label: 'Darken' },
  { value: 'lighten', label: 'Lighten' },
  { value: 'color-dodge', label: 'Color Dodge' },
  { value: 'color-burn', label: 'Color Burn' },
  { value: 'hard-light', label: 'Hard Light' },
  { value: 'soft-light', label: 'Soft Light' },
];

interface ContextMenuState {
  layerId: string;
  x: number;
  y: number;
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
    toggleLayerVisibility,
    toggleLayerLock,
    updateLayerProps,
    groupSelectedLayer,
    toggleLayerMask,
    isPaintingMask,
    setIsPaintingMask,
    maskPaintMode,
    setMaskPaintMode,
    setActiveTool,
    autoBlendLayers,
    flattenAndExportLayer,
    importImageAsLayer,
  } = useEditor();

  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);
  const [isBlending, setIsBlending] = useState(false);
  const [isExportingLayer, setIsExportingLayer] = useState(false);
  const layerImageInputRef = useRef<HTMLInputElement | null>(null);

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

  if (!activeDoc) return null;

  const selectedLayer =
    activeDoc.layers.find((l) => l.id === activeDoc.selectedLayerId) ?? activeDoc.layers[0];
  const contextLayer: LayerItem | null = contextMenu
    ? activeDoc.layers.find((l) => l.id === contextMenu.layerId) ?? null
    : null;

  const openContextMenu = (e: React.MouseEvent, layerId: string) => {
    e.preventDefault();
    e.stopPropagation();
    selectLayer(layerId);
    const x = Math.min(e.clientX, Math.max(12, window.innerWidth - 235));
    const y = Math.min(e.clientY, Math.max(12, window.innerHeight - 295));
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

  return (
    <div className="flex flex-col h-full overflow-hidden text-xs relative">
      {/* Blend Mode, Opacity & Auto-Blend */}
      {selectedLayer && (
        <div className="p-3 border-b border-zinc-200 dark:border-zinc-800 space-y-2.5">
          <div className="grid grid-cols-2 gap-2">
            <select
              value={selectedLayer.blendMode}
              onChange={(e) =>
                updateLayerProps(selectedLayer.id, { blendMode: e.target.value as BlendMode }, true)
              }
              className="px-2 py-1.5 rounded-lg bg-zinc-100 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-xs"
            >
              {BLEND_MODES.map((m) => (
                <option key={m.value} value={m.value}>
                  {m.label}
                </option>
              ))}
            </select>
            <div className="flex items-center gap-2">
              <span className="text-[11px] text-zinc-500">Opacity</span>
              <span className="font-mono-nums text-amber-500 ml-auto">{selectedLayer.opacity}%</span>
            </div>
          </div>
          <input
            type="range"
            min={0}
            max={100}
            value={selectedLayer.opacity}
            onChange={(e) => updateLayerProps(selectedLayer.id, { opacity: Number(e.target.value) })}
            className="w-full studio-slider"
          />
          <button
            type="button"
            onClick={() => handleAutoBlend()}
            disabled={isBlending}
            title="Automatically adjust opacity and blend modes based on image content"
            className="w-full py-1.5 px-2.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/35 text-amber-500 font-semibold flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50"
          >
            <Blend className="w-3.5 h-3.5" />
            {isBlending ? 'Auto-Blending Stack...' : 'Auto-Blend Stacked Layers'}
          </button>

          {/* Interactive Brushable Layer Mask Controls */}
          <div className="flex items-center gap-1.5 pt-0.5">
            <button
              type="button"
              onClick={() => {
                const next = !isPaintingMask;
                setIsPaintingMask(next);
                if (next) setActiveTool('brush');
              }}
              className={`flex-1 py-1 px-2 rounded-md border text-[11px] font-medium flex items-center justify-center gap-1 transition-colors ${
                isPaintingMask
                  ? 'bg-amber-500 text-zinc-950 border-amber-500 font-semibold'
                  : 'bg-zinc-100 dark:bg-zinc-800 border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200 hover:border-amber-500'
              }`}
              title="Paint directly on the canvas to reveal or hide parts of this layer mask"
            >
              <Paintbrush className="w-3 h-3" />
              {isPaintingMask ? 'Done Painting Mask' : 'Paint Mask'}
            </button>
            {isPaintingMask && (
              <div className="flex rounded-md border border-zinc-200 dark:border-zinc-700 overflow-hidden shrink-0">
                <button
                  type="button"
                  onClick={() => setMaskPaintMode('reveal')}
                  className={`px-2 py-1 text-[10px] font-medium ${
                    maskPaintMode === 'reveal'
                      ? 'bg-white text-zinc-950 font-semibold'
                      : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-500'
                  }`}
                >
                  Reveal
                </button>
                <button
                  type="button"
                  onClick={() => setMaskPaintMode('hide')}
                  className={`px-2 py-1 text-[10px] font-medium ${
                    maskPaintMode === 'hide'
                      ? 'bg-zinc-950 text-white font-semibold'
                      : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-500'
                  }`}
                >
                  Hide
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Layer Add Bar */}
      <div className="px-2.5 py-2 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-0.5">
        <button
          onClick={() => layerImageInputRef.current?.click()}
          title="Import Image as Stacked Layer"
          className="p-1.5 rounded hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-600 dark:text-zinc-300"
        >
          <ImagePlus className="w-3.5 h-3.5" />
        </button>
        <button
          onClick={() =>
            addLayer('adjustment', {
              name: 'Warm Lift Adj.',
              adjustmentParams: { exposure: 8, vibrance: 14 },
            })
          }
          title="Add Adjustment Layer"
          className="p-1.5 rounded hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-600 dark:text-zinc-300"
        >
          <Sliders className="w-3.5 h-3.5" />
        </button>
        <button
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
          className="p-1.5 rounded hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-600 dark:text-zinc-300"
        >
          <Type className="w-3.5 h-3.5" />
        </button>
        <button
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
          title="Add Shape Layer"
          className="p-1.5 rounded hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-600 dark:text-zinc-300"
        >
          <Square className="w-3.5 h-3.5" />
        </button>
        <button
          onClick={groupSelectedLayer}
          title="Group Selected Layer"
          className="p-1.5 rounded hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-600 dark:text-zinc-300"
        >
          <FolderPlus className="w-3.5 h-3.5" />
        </button>
        <button
          onClick={() => selectedLayer && toggleLayerMask(selectedLayer.id)}
          title="Toggle Soft Vignette Mask"
          className="p-1.5 rounded hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-600 dark:text-zinc-300"
        >
          <CircleDot className="w-3.5 h-3.5" />
        </button>
        <button
          onClick={() => selectedLayer && duplicateLayer(selectedLayer.id)}
          title="Duplicate Layer"
          className="p-1.5 rounded hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-600 dark:text-zinc-300"
        >
          <Copy className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Layer Stack */}
      <div className="flex-1 overflow-y-auto p-2 space-y-1">
        {activeDoc.layers.map((layer, index) => {
          const isSelected = layer.id === activeDoc.selectedLayerId;
          const blendLabel =
            BLEND_MODES.find((b) => b.value === layer.blendMode)?.label ?? layer.blendMode;
          return (
            <div
              key={layer.id}
              onClick={() => selectLayer(layer.id)}
              onContextMenu={(e) => openContextMenu(e, layer.id)}
              title="Right-click or press menu icon for Flatten & Export Layer and Auto-Blend options"
              className={`flex items-center gap-1.5 p-2 rounded-lg border cursor-pointer transition-colors ${
                isSelected
                  ? 'border-amber-500 bg-amber-500/10'
                  : 'border-transparent hover:bg-zinc-100 dark:hover:bg-zinc-800/60'
              } ${layer.parentId ? 'ml-4' : ''}`}
            >
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  toggleLayerVisibility(layer.id);
                }}
                className="text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 shrink-0"
                title={layer.visible ? 'Hide layer' : 'Show layer'}
              >
                {layer.visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5 opacity-45" />}
              </button>

              <div className="w-6 h-6 rounded bg-zinc-200 dark:bg-zinc-800 flex items-center justify-center shrink-0 text-zinc-500">
                {layer.type === 'text' ? (
                  <Type className="w-3 h-3" />
                ) : layer.type === 'shape' ? (
                  <Square className="w-3 h-3" />
                ) : layer.type === 'adjustment' ? (
                  <Sliders className="w-3 h-3" />
                ) : layer.type === 'group' ? (
                  <Folder className="w-3 h-3 text-amber-500" />
                ) : (
                  <ImageIcon className="w-3 h-3" />
                )}
              </div>

              <div className="min-w-0 flex-1">
                <div
                  onDoubleClick={() => {
                    const next = window.prompt('Rename layer', layer.name);
                    if (next) renameLayer(layer.id, next);
                  }}
                  className="font-medium truncate text-zinc-900 dark:text-zinc-100"
                >
                  {layer.name}
                </div>
                <div className="text-[10px] text-zinc-500 truncate">
                  {layer.type} · {blendLabel} · {layer.opacity}%{layer.hasMask ? ' · Masked' : ''}
                </div>
              </div>

              <div className="flex items-center gap-0.5 shrink-0" onClick={(e) => e.stopPropagation()}>
                <button
                  onClick={() => moveLayerOrder(layer.id, 'up')}
                  disabled={index === 0}
                  className="p-1 text-zinc-400 hover:text-zinc-200 disabled:opacity-25"
                  title="Move Up"
                >
                  <ArrowUp className="w-3 h-3" />
                </button>
                <button
                  onClick={() => moveLayerOrder(layer.id, 'down')}
                  disabled={index === activeDoc.layers.length - 1}
                  className="p-1 text-zinc-400 hover:text-zinc-200 disabled:opacity-25"
                  title="Move Down"
                >
                  <ArrowDown className="w-3 h-3" />
                </button>
                <button
                  onClick={() => toggleLayerLock(layer.id)}
                  className="p-1 text-zinc-400 hover:text-zinc-200"
                  title={layer.locked ? 'Unlock' : 'Lock'}
                >
                  {layer.locked ? <Lock className="w-3 h-3 text-amber-500" /> : <Unlock className="w-3 h-3" />}
                </button>
                <button
                  onClick={(e) => openContextMenu(e, layer.id)}
                  className="p-1 text-zinc-400 hover:text-amber-500"
                  title="Layer Options (Flatten & Export, Auto-Blend)"
                >
                  <MoreVertical className="w-3 h-3" />
                </button>
                <button
                  onClick={() => deleteLayer(layer.id)}
                  disabled={activeDoc.layers.length <= 1}
                  className="p-1 text-zinc-400 hover:text-rose-400 disabled:opacity-25"
                  title="Delete Layer"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Quick Footer Actions */}
      <div className="p-2.5 border-t border-zinc-200 dark:border-zinc-800 grid grid-cols-2 gap-1.5">
        <button
          onClick={() => addLayer('paint', { name: 'Blank Paint Layer' })}
          className="py-1.5 px-2 rounded-lg bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-[11px] font-medium flex items-center justify-center gap-1"
        >
          <Plus className="w-3.5 h-3.5" /> New Layer
        </button>
        <button
          onClick={() => selectedLayer && handleFlattenExport(selectedLayer.id)}
          disabled={!selectedLayer || isExportingLayer}
          title="Flatten and export selected layer or group as a transparent PNG"
          className="py-1.5 px-2 rounded-lg bg-zinc-100 dark:bg-zinc-800 hover:bg-amber-500 hover:text-zinc-950 text-[11px] font-medium flex items-center justify-center gap-1 transition-colors disabled:opacity-45"
        >
          <Download className="w-3.5 h-3.5" /> {isExportingLayer ? 'Exporting...' : 'Export PNG'}
        </button>
      </div>

      <input
        ref={layerImageInputRef}
        type="file"
        accept="image/*"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) importImageAsLayer(f);
          e.target.value = '';
        }}
        className="hidden"
      />

      {/* Layer Context Menu */}
      {contextMenu && contextLayer && (
        <div
          style={{ left: contextMenu.x, top: contextMenu.y }}
          onClick={(e) => e.stopPropagation()}
          className="fixed z-50 w-56 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 shadow-2xl py-1.5 text-xs text-zinc-800 dark:text-zinc-100"
        >
          <div className="px-3 py-1 text-[10px] font-semibold text-zinc-400 truncate border-b border-zinc-100 dark:border-zinc-800 mb-1">
            {contextLayer.name}
          </div>
          <button
            type="button"
            onClick={() => {
              const id = contextLayer.id;
              setContextMenu(null);
              handleFlattenExport(id);
            }}
            className="w-full px-3 py-1.5 text-left hover:bg-amber-500 hover:text-zinc-950 flex items-center gap-2 font-medium transition-colors"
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
              handleAutoBlend(id);
            }}
            className="w-full px-3 py-1.5 text-left hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center gap-2"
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
            className="w-full px-3 py-1.5 text-left hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center gap-2"
          >
            <Sparkles className="w-3.5 h-3.5 text-amber-500" />
            <span>Auto-Blend All Stacked Layers</span>
          </button>
          <div className="my-1 border-t border-zinc-100 dark:border-zinc-800" />
          <button
            type="button"
            onClick={() => {
              duplicateLayer(contextLayer.id);
              setContextMenu(null);
            }}
            className="w-full px-3 py-1.5 text-left hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center gap-2"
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
              className="w-full px-3 py-1.5 text-left hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center gap-2"
            >
              <FolderPlus className="w-3.5 h-3.5 text-zinc-400" />
              <span>Group Layer</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              toggleLayerMask(contextLayer.id);
              setContextMenu(null);
            }}
            className="w-full px-3 py-1.5 text-left hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center gap-2"
          >
            <CircleDot className="w-3.5 h-3.5 text-zinc-400" />
            <span>{contextLayer.hasMask ? 'Toggle Mask' : 'Add Spotlight Mask'}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              selectLayer(contextLayer.id);
              setIsPaintingMask(true);
              setActiveTool('brush');
              setContextMenu(null);
            }}
            className="w-full px-3 py-1.5 text-left hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center gap-2"
          >
            <Paintbrush className="w-3.5 h-3.5 text-amber-500" />
            <span>Paint Layer Mask (Reveal / Hide)</span>
          </button>
          <button
            type="button"
            onClick={() => {
              const id = contextLayer.id;
              const currentName = contextLayer.name;
              setContextMenu(null);
              const next = window.prompt('Rename layer', currentName);
              if (next) renameLayer(id, next);
            }}
            className="w-full px-3 py-1.5 text-left hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center gap-2"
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
