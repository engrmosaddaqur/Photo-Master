import React from 'react';
import {
  ArrowDown,
  ArrowUp,
  CircleDot,
  Copy,
  Eye,
  EyeOff,
  FolderPlus,
  Image as ImageIcon,
  Lock,
  Plus,
  Sliders,
  Square,
  Trash2,
  Type,
  Unlock,
} from 'lucide-react';
import { useEditor } from '../state/EditorContext';
import { BlendMode } from '../types/editor';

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
  } = useEditor();

  if (!activeDoc) return null;

  const selectedLayer = activeDoc.layers.find((l) => l.id === activeDoc.selectedLayerId) ?? activeDoc.layers[0];

  return (
    <div className="flex flex-col h-full overflow-hidden text-xs">
      {/* Blend Mode & Opacity */}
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
        </div>
      )}

      {/* Layer Add Bar */}
      <div className="px-3 py-2 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-1">
        <button
          onClick={() => addLayer('adjustment', { name: 'Warm Lift Adj.', adjustmentParams: { exposure: 8, vibrance: 14 } })}
          title="Add Adjustment Layer"
          className="p-1.5 rounded hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-600 dark:text-zinc-300"
        >
          <Sliders className="w-3.5 h-3.5" />
        </button>
        <button
          onClick={() => addLayer('text', { name: 'Text Overlay', textContent: 'PHOTO MASTER', textColor: '#ffffff', fontSize: 48, x: 0.5, y: 0.8 })}
          title="Add Text Layer"
          className="p-1.5 rounded hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-600 dark:text-zinc-300"
        >
          <Type className="w-3.5 h-3.5" />
        </button>
        <button
          onClick={() => addLayer('shape', { name: 'Frame Shape', shapeKind: 'rounded', fillColor: 'rgba(245,158,11,0.75)', x: 0.35, y: 0.4, width: 0.3, height: 0.16 })}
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
          return (
            <div
              key={layer.id}
              onClick={() => selectLayer(layer.id)}
              className={`flex items-center gap-2 p-2 rounded-lg border cursor-pointer transition-colors ${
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
                className="text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100"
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
                <div className="text-[10px] text-zinc-500">
                  {layer.type} · {layer.opacity}%{layer.hasMask ? ' · Masked' : ''}
                </div>
              </div>

              <div className="flex items-center gap-0.5" onClick={(e) => e.stopPropagation()}>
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

      {/* Quick New Paint Layer */}
      <div className="p-2.5 border-t border-zinc-200 dark:border-zinc-800">
        <button
          onClick={() => addLayer('paint', { name: 'Blank Paint Layer' })}
          className="w-full py-1.5 rounded-lg bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-xs font-medium flex items-center justify-center gap-1.5"
        >
          <Plus className="w-3.5 h-3.5" /> New Layer
        </button>
      </div>
    </div>
  );
};
