import React, { useState } from 'react';
import { AlertTriangle, Pipette } from 'lucide-react';
import { useEditor } from '../state/EditorContext';
import { rgbToHsbCmyk } from '../services/pixelTools';
import { estimateTilePyramidGeometry } from '../services/tileCanvasEngine';

export const PropertiesPanel: React.FC = () => {
  const {
    activeDoc,
    activePreset,
    updateLayerProps,
    invertLayerMask,
    showTacWarning,
    setShowTacWarning,
    customIccProfile,
    setCustomIccProfile,
    importIccProfileFile,
    customFonts,
    importCustomFontFile,
  } = useEditor();
  if (!activeDoc) return null;

  const selectedLayer = activeDoc.layers.find((l) => l.id === activeDoc.selectedLayerId);
  const tileStats = estimateTilePyramidGeometry(activeDoc.width, activeDoc.height);

  return (
    <div className="p-3 space-y-4 text-xs overflow-y-auto h-full">
      <div>
        <div className="font-semibold text-zinc-900 dark:text-zinc-100 mb-2">Document Properties</div>
        <div className="space-y-1 text-zinc-500">
          <div className="flex justify-between">
            <span>File</span>
            <span className="text-zinc-800 dark:text-zinc-200 truncate max-w-[140px]">{activeDoc.name}</span>
          </div>
          <div className="flex justify-between">
            <span>Dimensions</span>
            <span className="font-mono-nums text-zinc-800 dark:text-zinc-200">
              {activeDoc.width} × {activeDoc.height} · {activeDoc.bitDepth ?? 8}-bit
            </span>
          </div>
          <div className="flex justify-between">
            <span>Tile Cache</span>
            <span className="font-mono-nums text-zinc-800 dark:text-zinc-200">
              {tileStats.tileSize}px · {tileStats.cols}×{tileStats.rows} ({tileStats.mipLevels} Mip)
            </span>
          </div>
          <div className="flex justify-between">
            <span>Active Preset</span>
            <span className="text-amber-500">{activePreset?.name ?? 'None'}</span>
          </div>
          <div className="flex justify-between">
            <span>Layers</span>
            <span className="font-mono-nums">{activeDoc.layers.length}</span>
          </div>
        </div>

        {/* Prepress Ink Limit & Custom ICC LUT */}
        <div className="mt-3 pt-2.5 border-t border-zinc-200 dark:border-zinc-800 space-y-2">
          <div className="font-semibold text-[11px] text-zinc-800 dark:text-zinc-200">
            Prepress Proofing &amp; ICC LUT
          </div>
          <label className="flex items-center justify-between cursor-pointer text-[11px] text-zinc-600 dark:text-zinc-300">
            <span>TAC 300% Ink-Limit Heatmap</span>
            <input
              type="checkbox"
              aria-label="TAC 300% Ink-Limit Heatmap"
              checked={showTacWarning}
              onChange={(e) => setShowTacWarning(e.target.checked)}
              className="accent-amber-500 w-3.5 h-3.5"
            />
          </label>
          <div className="flex items-center gap-1.5">
            <label className="flex-1 py-1.5 px-2 rounded bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 border border-zinc-200 dark:border-zinc-700 text-center text-[11px] font-medium cursor-pointer truncate">
              {customIccProfile ? `ICC: ${customIccProfile.name}` : 'Load .ICC / .ICM LUT…'}
              <input
                type="file"
                accept=".icc,.icm"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void importIccProfileFile(f);
                  e.target.value = '';
                }}
              />
            </label>
            {customIccProfile && (
              <button
                type="button"
                onClick={() => setCustomIccProfile(null)}
                className="px-2 py-1.5 rounded bg-zinc-200 dark:bg-zinc-700 hover:bg-rose-500 hover:text-white text-[10px]"
              >
                Clear
              </button>
            )}
          </div>
        </div>
      </div>

      {activeDoc.exif && (
        <div className="pt-3 border-t border-zinc-200 dark:border-zinc-800">
          <div className="font-semibold text-zinc-900 dark:text-zinc-100 mb-2">EXIF Metadata</div>
          <div className="space-y-1 text-zinc-500">
            {activeDoc.exif.captureDate && (
              <div className="flex justify-between gap-2">
                <span>Captured</span>
                <span className="font-mono-nums text-zinc-800 dark:text-zinc-200 truncate">
                  {activeDoc.exif.captureDate}
                </span>
              </div>
            )}
            {activeDoc.exif.location && (
              <div className="flex justify-between gap-2">
                <span>Location</span>
                <span className="text-zinc-800 dark:text-zinc-200 truncate max-w-[155px]">
                  {activeDoc.exif.location}
                </span>
              </div>
            )}
            {activeDoc.exif.cameraMakeModel && (
              <div className="flex justify-between gap-2">
                <span>Camera</span>
                <span className="text-zinc-800 dark:text-zinc-200 truncate max-w-[155px]">
                  {activeDoc.exif.cameraMakeModel}
                </span>
              </div>
            )}
            {activeDoc.exif.lens && (
              <div className="flex justify-between gap-2">
                <span>Lens</span>
                <span className="text-zinc-800 dark:text-zinc-200 truncate max-w-[155px]">
                  {activeDoc.exif.lens}
                </span>
              </div>
            )}
            {(activeDoc.exif.focalLength ||
              activeDoc.exif.aperture ||
              activeDoc.exif.shutterSpeed ||
              activeDoc.exif.iso) && (
              <div className="flex justify-between gap-2">
                <span>Exposure</span>
                <span className="font-mono-nums text-zinc-800 dark:text-zinc-200 truncate">
                  {[
                    activeDoc.exif.focalLength,
                    activeDoc.exif.aperture,
                    activeDoc.exif.shutterSpeed,
                    activeDoc.exif.iso,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </span>
              </div>
            )}
          </div>
        </div>
      )}

      {selectedLayer && (
        <div className="pt-3 border-t border-zinc-200 dark:border-zinc-800 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="font-semibold text-zinc-900 dark:text-zinc-100 truncate">
              Selected: {selectedLayer.name}
            </div>
            {selectedLayer.isSmartObject && (
              <span className="px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-400 text-[10px] font-semibold shrink-0">
                Smart Object (Non-Destructive)
              </span>
            )}
          </div>

          {selectedLayer.hasMask && (
            <div className="p-2.5 rounded-lg bg-zinc-100 dark:bg-zinc-800/60 border border-zinc-200 dark:border-zinc-700/70 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-[11px] text-zinc-800 dark:text-zinc-200">
                  Layer Mask Properties
                </span>
                <button
                  type="button"
                  onClick={() => invertLayerMask(selectedLayer.id)}
                  className="px-2 py-0.5 rounded bg-zinc-200 dark:bg-zinc-700 hover:bg-amber-500 hover:text-zinc-950 text-[10px] font-medium"
                >
                  Invert
                </button>
              </div>
              <div>
                <div className="flex justify-between text-[11px] text-zinc-500 mb-0.5">
                  <span>Mask Density</span>
                  <span className="font-mono-nums">{selectedLayer.maskDensity ?? 100}%</span>
                </div>
                <input
                  type="range"
                  aria-label="Mask Density"
                  min={0}
                  max={100}
                  value={selectedLayer.maskDensity ?? 100}
                  onChange={(e) =>
                    updateLayerProps(selectedLayer.id, { maskDensity: Number(e.target.value) })
                  }
                  className="w-full studio-slider"
                />
              </div>
              <div>
                <div className="flex justify-between text-[11px] text-zinc-500 mb-0.5">
                  <span>Mask Feather</span>
                  <span className="font-mono-nums">{selectedLayer.maskFeather ?? 0}px</span>
                </div>
                <input
                  type="range"
                  aria-label="Mask Feather"
                  min={0}
                  max={40}
                  value={selectedLayer.maskFeather ?? 0}
                  onChange={(e) =>
                    updateLayerProps(selectedLayer.id, { maskFeather: Number(e.target.value) })
                  }
                  className="w-full studio-slider"
                />
              </div>
            </div>
          )}

          {selectedLayer.type === 'text' && (
            <div className="space-y-2.5">
              <div>
                <label className="block text-[11px] text-zinc-500 mb-1">Text Content</label>
                <input
                  type="text"
                  value={selectedLayer.textContent ?? ''}
                  onChange={(e) => updateLayerProps(selectedLayer.id, { textContent: e.target.value })}
                  className="w-full px-2.5 py-1.5 rounded bg-zinc-100 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-xs"
                />
              </div>
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[11px] text-zinc-500">Font Family</label>
                  <label className="text-[10px] text-amber-500 hover:underline cursor-pointer font-medium">
                    + Load .TTF/.OTF
                    <input
                      type="file"
                      accept=".ttf,.otf,.woff,.woff2"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) {
                          void importCustomFontFile(f).then((res) => {
                            updateLayerProps(selectedLayer.id, { fontFamily: res.familyName }, true);
                          });
                        }
                        e.target.value = '';
                      }}
                    />
                  </label>
                </div>
                <select
                  value={selectedLayer.fontFamily ?? 'Plus Jakarta Sans'}
                  onChange={(e) => updateLayerProps(selectedLayer.id, { fontFamily: e.target.value }, true)}
                  className="w-full px-2.5 py-1.5 rounded bg-zinc-100 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-xs"
                >
                  {customFonts.map((cf) => (
                    <option key={cf.familyName} value={cf.familyName}>
                      {cf.familyName} (Custom)
                    </option>
                  ))}
                  <option value="Plus Jakarta Sans">Plus Jakarta Sans</option>
                  <option value="DM Sans">DM Sans</option>
                  <option value="Outfit">Outfit Display</option>
                  <option value="Bricolage Grotesque">Bricolage Grotesque</option>
                  <option value="Georgia">Georgia Serif</option>
                  <option value="Courier New">Courier Monospace</option>
                  <option value="Impact">Impact Display</option>
                  <option value="JetBrains Mono">JetBrains Mono</option>
                </select>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] text-zinc-500 mb-1">Font Size</label>
                  <input
                    type="number"
                    min={12}
                    max={220}
                    value={selectedLayer.fontSize ?? 48}
                    onChange={(e) => updateLayerProps(selectedLayer.id, { fontSize: Number(e.target.value) })}
                    className="w-full px-2 py-1 rounded bg-zinc-100 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-xs font-mono-nums"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-zinc-500 mb-1">Color</label>
                  <input
                    type="color"
                    value={selectedLayer.textColor ?? '#ffffff'}
                    onChange={(e) => updateLayerProps(selectedLayer.id, { textColor: e.target.value })}
                    className="w-full h-7 rounded bg-transparent cursor-pointer"
                  />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    updateLayerProps(
                      selectedLayer.id,
                      { fontStyle: selectedLayer.fontStyle === 'italic' ? 'normal' : 'italic' },
                      true
                    )
                  }
                  className={`py-1 rounded border text-[11px] italic ${
                    selectedLayer.fontStyle === 'italic'
                      ? 'bg-amber-500 text-zinc-950 border-amber-500 font-semibold'
                      : 'bg-zinc-100 dark:bg-zinc-800 border-zinc-200 dark:border-zinc-700'
                  }`}
                >
                  Italic
                </button>
                <button
                  type="button"
                  onClick={() =>
                    updateLayerProps(
                      selectedLayer.id,
                      {
                        textDecoration:
                          selectedLayer.textDecoration === 'underline' ? 'none' : 'underline',
                      },
                      true
                    )
                  }
                  className={`py-1 rounded border text-[11px] underline ${
                    selectedLayer.textDecoration === 'underline'
                      ? 'bg-amber-500 text-zinc-950 border-amber-500 font-semibold'
                      : 'bg-zinc-100 dark:bg-zinc-800 border-zinc-200 dark:border-zinc-700'
                  }`}
                >
                  Underline
                </button>
                <button
                  type="button"
                  onClick={() =>
                    updateLayerProps(
                      selectedLayer.id,
                      {
                        textTransform:
                          selectedLayer.textTransform === 'uppercase' ? 'none' : 'uppercase',
                      },
                      true
                    )
                  }
                  className={`py-1 rounded border text-[11px] ${
                    selectedLayer.textTransform === 'uppercase'
                      ? 'bg-amber-500 text-zinc-950 border-amber-500 font-semibold'
                      : 'bg-zinc-100 dark:bg-zinc-800 border-zinc-200 dark:border-zinc-700'
                  }`}
                >
                  UPPER
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] text-zinc-500 mb-1">
                    Tracking ({selectedLayer.letterSpacing ?? 0}px)
                  </label>
                  <input
                    type="range"
                    min={-4}
                    max={30}
                    value={selectedLayer.letterSpacing ?? 0}
                    onChange={(e) =>
                      updateLayerProps(selectedLayer.id, { letterSpacing: Number(e.target.value) })
                    }
                    className="w-full studio-slider"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-zinc-500 mb-1">
                    Leading ({(selectedLayer.lineHeight ?? 1.2).toFixed(2)})
                  </label>
                  <input
                    type="range"
                    min={0.8}
                    max={2.4}
                    step={0.05}
                    value={selectedLayer.lineHeight ?? 1.2}
                    onChange={(e) =>
                      updateLayerProps(selectedLayer.id, { lineHeight: Number(e.target.value) })
                    }
                    className="w-full studio-slider"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2 pt-1 border-t border-zinc-200 dark:border-zinc-800">
                <div>
                  <label className="block text-[11px] text-zinc-500 mb-1">
                    Outline ({selectedLayer.textStrokeWidth ?? 0}px)
                  </label>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="color"
                      aria-label="Text Outline Color"
                      value={selectedLayer.textStrokeColor ?? '#000000'}
                      onChange={(e) =>
                        updateLayerProps(selectedLayer.id, { textStrokeColor: e.target.value })
                      }
                      className="w-7 h-6 rounded bg-transparent cursor-pointer shrink-0"
                    />
                    <input
                      type="range"
                      aria-label="Text Outline Width"
                      min={0}
                      max={20}
                      value={selectedLayer.textStrokeWidth ?? 0}
                      onChange={(e) =>
                        updateLayerProps(selectedLayer.id, { textStrokeWidth: Number(e.target.value) })
                      }
                      className="w-full studio-slider"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-[11px] text-zinc-500 mb-1">Text Warp</label>
                  <select
                    aria-label="Text Warp"
                    value={selectedLayer.textWarp ?? 'none'}
                    onChange={(e) =>
                      updateLayerProps(
                        selectedLayer.id,
                        { textWarp: e.target.value as 'none' | 'arc' | 'wave' | 'flag' },
                        true
                      )
                    }
                    className="w-full px-2 py-1 rounded bg-zinc-100 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-xs"
                  >
                    <option value="none">None</option>
                    <option value="arc">Arc</option>
                    <option value="wave">Wave</option>
                    <option value="flag">Flag</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] text-zinc-500 mb-1">Text-on-Path</label>
                  <select
                    aria-label="Text-on-Path"
                    value={selectedLayer.textPathId ?? ''}
                    onChange={(e) =>
                      updateLayerProps(
                        selectedLayer.id,
                        { textPathId: e.target.value || undefined },
                        true
                      )
                    }
                    className="w-full px-2 py-1 rounded bg-zinc-100 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-xs"
                  >
                    <option value="">None (Standard Baseline)</option>
                    {(activeDoc.savedPaths ?? []).map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] text-zinc-500 mb-1">
                    Baseline Shift ({selectedLayer.baselineShift ?? 0}px)
                  </label>
                  <input
                    aria-label="Text Baseline Shift"
                    type="range"
                    min={-40}
                    max={40}
                    value={selectedLayer.baselineShift ?? 0}
                    onChange={(e) =>
                      updateLayerProps(selectedLayer.id, { baselineShift: Number(e.target.value) })
                    }
                    className="w-full studio-slider"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-zinc-500 mb-1">
                    Warp Strength ({selectedLayer.textWarpAmount ?? 50}%)
                  </label>
                  <input
                    aria-label="Text Warp Strength"
                    type="range"
                    min={0}
                    max={100}
                    value={selectedLayer.textWarpAmount ?? 50}
                    onChange={(e) =>
                      updateLayerProps(selectedLayer.id, { textWarpAmount: Number(e.target.value) })
                    }
                    className="w-full studio-slider"
                  />
                </div>
              </div>
              {/* Variable Font Axes */}
              <div className="grid grid-cols-3 gap-1.5 pt-1 border-t border-zinc-200 dark:border-zinc-800">
                <div>
                  <label className="block text-[10px] text-zinc-500 mb-0.5">
                    Weight ({typeof selectedLayer.fontWeight === 'number' ? selectedLayer.fontWeight : selectedLayer.fontWeight === 'bold' ? 700 : 400})
                  </label>
                  <input
                    aria-label="Variable Font Weight"
                    type="range"
                    min={100}
                    max={900}
                    step={50}
                    value={
                      typeof selectedLayer.fontWeight === 'number'
                        ? selectedLayer.fontWeight
                        : selectedLayer.fontWeight === 'bold'
                          ? 700
                          : 400
                    }
                    onChange={(e) =>
                      updateLayerProps(selectedLayer.id, { fontWeight: Number(e.target.value) })
                    }
                    className="w-full studio-slider"
                  />
                </div>
                <div>
                  <label className="block text-[10px] text-zinc-500 mb-0.5">
                    Width ({selectedLayer.fontWidth ?? 100}%)
                  </label>
                  <input
                    aria-label="Variable Font Width"
                    type="range"
                    min={50}
                    max={150}
                    step={5}
                    value={selectedLayer.fontWidth ?? 100}
                    onChange={(e) =>
                      updateLayerProps(selectedLayer.id, { fontWidth: Number(e.target.value) })
                    }
                    className="w-full studio-slider"
                  />
                </div>
                <div>
                  <label className="block text-[10px] text-zinc-500 mb-0.5">
                    Slant ({selectedLayer.fontSlant ?? 0}°)
                  </label>
                  <input
                    aria-label="Variable Font Slant"
                    type="range"
                    min={-20}
                    max={20}
                    value={selectedLayer.fontSlant ?? 0}
                    onChange={(e) =>
                      updateLayerProps(selectedLayer.id, { fontSlant: Number(e.target.value) })
                    }
                    className="w-full studio-slider"
                  />
                </div>
              </div>
            </div>
          )}

          {selectedLayer.type === 'adjustment' && (
            <div className="p-2.5 rounded-lg bg-zinc-100 dark:bg-zinc-800/60 border border-zinc-200 dark:border-zinc-700/70 space-y-2">
              <div className="font-semibold text-[11px] text-zinc-800 dark:text-zinc-200">
                Adjustment Layer Controls
              </div>
              {([
                ['exposure', 'Exposure', -100, 100],
                ['contrast', 'Contrast', -100, 100],
                ['saturation', 'Saturation', -100, 100],
                ['temperature', 'Temperature', -100, 100],
              ] as const).map(([key, label, minV, maxV]) => {
                const val = selectedLayer.adjustmentParams?.[key] ?? 0;
                return (
                  <label key={key} className="block space-y-0.5">
                    <div className="flex justify-between text-[11px] text-zinc-500">
                      <span>{label}</span>
                      <span className="font-mono-nums">{val}</span>
                    </div>
                    <input
                      aria-label={`Adjustment Layer ${label}`}
                      type="range"
                      min={minV}
                      max={maxV}
                      value={val}
                      onChange={(e) =>
                        updateLayerProps(selectedLayer.id, {
                          adjustmentParams: {
                            ...(selectedLayer.adjustmentParams ?? {}),
                            [key]: Number(e.target.value),
                          },
                        })
                      }
                      className="w-full studio-slider"
                    />
                  </label>
                );
              })}
            </div>
          )}

          {selectedLayer.type === 'shape' && (
            <div className="space-y-2.5">
              <div>
                <label className="block text-[11px] text-zinc-500 mb-1">Shape Geometry</label>
                <select
                  value={selectedLayer.shapeKind ?? 'rounded'}
                  onChange={(e) =>
                    updateLayerProps(selectedLayer.id, {
                      shapeKind: e.target.value as 'rectangle' | 'circle' | 'rounded' | 'badge' | 'line',
                    })
                  }
                  className="w-full px-2.5 py-1.5 rounded bg-zinc-100 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-xs"
                >
                  <option value="rounded">Rounded Rectangle</option>
                  <option value="rectangle">Rectangle</option>
                  <option value="circle">Circle / Ellipse</option>
                  <option value="badge">Badge Pill</option>
                  <option value="line">Line</option>
                </select>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-[11px] text-zinc-500 mb-1">Fill</label>
                  <input
                    type="color"
                    value={selectedLayer.fillColor?.startsWith('#') ? selectedLayer.fillColor : '#f59e0b'}
                    onChange={(e) => updateLayerProps(selectedLayer.id, { fillColor: e.target.value })}
                    className="w-full h-7 rounded bg-transparent cursor-pointer"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-zinc-500 mb-1">Stroke</label>
                  <input
                    type="color"
                    value={selectedLayer.strokeColor?.startsWith('#') ? selectedLayer.strokeColor : '#ffffff'}
                    onChange={(e) => updateLayerProps(selectedLayer.id, { strokeColor: e.target.value })}
                    className="w-full h-7 rounded bg-transparent cursor-pointer"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-zinc-500 mb-1">Width</label>
                  <input
                    type="number"
                    min={0}
                    max={24}
                    value={selectedLayer.strokeWidth ?? 0}
                    onChange={(e) => updateLayerProps(selectedLayer.id, { strokeWidth: Number(e.target.value) })}
                    className="w-full px-2 py-1 rounded bg-zinc-100 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-xs font-mono-nums"
                  />
                </div>
              </div>
              <div>
                <div className="text-[11px] text-zinc-500 mb-1">Stroke Alignment</div>
                <div className="grid grid-cols-3 gap-1 p-0.5 rounded bg-zinc-100 dark:bg-zinc-800">
                  {(['center', 'inside', 'outside'] as const).map((align) => {
                    const active = (selectedLayer.strokeAlign ?? 'center') === align;
                    return (
                      <button
                        key={align}
                        type="button"
                        onClick={() => updateLayerProps(selectedLayer.id, { strokeAlign: align }, true)}
                        className={`py-1 rounded text-[11px] font-medium capitalize transition-colors ${
                          active
                            ? 'bg-white dark:bg-zinc-700 text-zinc-900 dark:text-zinc-100 shadow-2xs'
                            : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200'
                        }`}
                      >
                        {align}
                      </button>
                    );
                  })}
                </div>
              </div>
              <div>
                <div className="flex justify-between text-[11px] text-zinc-500 mb-0.5">
                  <span>Corner Radius</span>
                  <span className="font-mono-nums">{selectedLayer.shapeCornerRadius ?? 12}px</span>
                </div>
                <input
                  type="range"
                  aria-label="Shape Corner Radius"
                  min={0}
                  max={60}
                  value={selectedLayer.shapeCornerRadius ?? 12}
                  onChange={(e) =>
                    updateLayerProps(selectedLayer.id, {
                      shapeCornerRadius: Number(e.target.value),
                    })
                  }
                  className="w-full studio-slider"
                />
              </div>
              <label className="flex items-center gap-2 text-[11px] text-zinc-600 dark:text-zinc-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(selectedLayer.shapeDashed)}
                  onChange={(e) =>
                    updateLayerProps(selectedLayer.id, { shapeDashed: e.target.checked }, true)
                  }
                  className="accent-amber-500"
                />
                Dashed Stroke Outline
              </label>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

const SWATCHES = [
  '#ffffff', '#e4e4e7', '#71717a', '#18181b',
  '#f59e0b', '#fbbf24', '#ef4444', '#ec4899',
  '#38bdf8', '#2563eb', '#10b981', '#8b5cf6',
];

export const ColorPanel: React.FC = () => {
  const { brushColor, setBrushColor, sampledColor } = useEditor();
  const readout = rgbToHsbCmyk(brushColor);
  const [customSwatches, setCustomSwatches] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('photomaster_custom_swatches');
      return saved ? (JSON.parse(saved) as string[]) : [];
    } catch {
      return [];
    }
  });

  const addCustomSwatch = (hex: string) => {
    if (!/^#[0-9a-f]{6}$/i.test(hex)) return;
    setCustomSwatches((prev) => {
      const next = Array.from(new Set([hex.toLowerCase(), ...prev])).slice(0, 12);
      try {
        localStorage.setItem('photomaster_custom_swatches', JSON.stringify(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  };

  return (
    <div className="p-3 space-y-4 text-xs">
      <div className="flex items-center justify-between">
        <span className="font-semibold text-zinc-900 dark:text-zinc-100">Color &amp; Swatches</span>
        {readout.outOfCmykGamut && (
          <span
            title="Out of coated CMYK print gamut — may shift in print"
            className="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-500 text-[10px] font-semibold flex items-center gap-1"
          >
            <AlertTriangle className="w-3 h-3" /> CMYK Gamut
          </span>
        )}
      </div>

      <div
        draggable
        onDragStart={(e) => {
          e.dataTransfer.setData('application/x-pm-color', brushColor);
          e.dataTransfer.setData('text/plain', brushColor);
          e.dataTransfer.effectAllowed = 'copy';
        }}
        onDragOver={(e) => {
          if (e.dataTransfer.types.includes('application/x-pm-color')) e.preventDefault();
        }}
        onDrop={(e) => {
          const hex = e.dataTransfer.getData('application/x-pm-color');
          if (/^#[0-9a-f]{6}$/i.test(hex)) {
            e.preventDefault();
            setBrushColor(hex);
          }
        }}
        title="Drag onto any layer or canvas shape/text to apply color"
        className="flex items-center gap-3 cursor-grab active:cursor-grabbing"
      >
        <input
          type="color"
          value={brushColor}
          onChange={(e) => setBrushColor(e.target.value)}
          className="w-12 h-12 rounded-lg cursor-pointer bg-transparent"
        />
        <div>
          <div className="text-[11px] text-zinc-500">Active Brush / Fill (Drag)</div>
          <div className="font-mono-nums text-sm font-semibold uppercase">{brushColor}</div>
        </div>
      </div>

      <div className="p-2 rounded-lg bg-zinc-100 dark:bg-zinc-800/70 space-y-1 font-mono-nums text-[10px] text-zinc-600 dark:text-zinc-300">
        <div className="flex justify-between">
          <span className="text-zinc-500">RGB</span>
          <span>
            {readout.r}, {readout.g}, {readout.b}
          </span>
        </div>
        <div className="flex justify-between">
          <span className="text-zinc-500">HSB</span>
          <span>
            {readout.h}° · {readout.s}% · {readout.br}%
          </span>
        </div>
        <div className="flex justify-between">
          <span className="text-zinc-500">CMYK</span>
          <span>
            {readout.c}% · {readout.m}% · {readout.y}% · {readout.k}%
          </span>
        </div>
      </div>

      <div className="p-2.5 rounded-lg bg-zinc-100 dark:bg-zinc-800/70 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Pipette className="w-3.5 h-3.5 text-zinc-500" />
          <span>Sampled Pixel</span>
        </div>
        <button
          type="button"
          draggable
          onDragStart={(e) => {
            e.dataTransfer.setData('application/x-pm-color', sampledColor);
            e.dataTransfer.setData('text/plain', sampledColor);
          }}
          onClick={() => setBrushColor(sampledColor)}
          className="flex items-center gap-1.5 font-mono-nums text-[11px] hover:text-amber-500"
        >
          <span className="w-3.5 h-3.5 rounded-sm border border-zinc-500" style={{ backgroundColor: sampledColor }} />
          {sampledColor}
        </button>
      </div>

      <div>
        <div className="flex items-center justify-between text-[11px] text-zinc-500 mb-2">
          <span>Studio Swatches (Drag to Layer / Canvas)</span>
          <button
            type="button"
            onClick={() => addCustomSwatch(brushColor)}
            className="text-[10px] text-sky-500 hover:underline font-medium"
          >
            + Save Current
          </button>
        </div>
        <div className="grid grid-cols-6 gap-1.5">
          {[...SWATCHES, ...customSwatches].map((hex) => (
            <button
              key={hex}
              type="button"
              draggable
              onDragStart={(e) => {
                e.dataTransfer.setData('application/x-pm-color', hex);
                e.dataTransfer.setData('text/plain', hex);
                e.dataTransfer.effectAllowed = 'copy';
              }}
              onClick={() => setBrushColor(hex)}
              className={`h-6 rounded border cursor-grab active:cursor-grabbing ${
                brushColor.toLowerCase() === hex.toLowerCase()
                  ? 'border-amber-500 scale-105'
                  : 'border-zinc-300 dark:border-zinc-700'
              }`}
              style={{ backgroundColor: hex }}
              title={`${hex} · Click to select or drag onto layer/canvas`}
              aria-label={`Color Swatch ${hex}`}
            />
          ))}
        </div>
      </div>
    </div>
  );
};

export const NavigatorPanel: React.FC = () => {
  const { activeDoc, zoom, setZoom, setPan } = useEditor();
  if (!activeDoc) return null;

  return (
    <div className="p-3 space-y-3 text-xs">
      <div className="font-semibold text-zinc-900 dark:text-zinc-100">Navigator</div>
      <div className="aspect-video rounded-lg overflow-hidden bg-zinc-200 dark:bg-zinc-800 flex items-center justify-center border border-zinc-300 dark:border-zinc-700">
        <img
          src={activeDoc.originalDataUrl}
          alt={activeDoc.name}
          className="max-w-full max-h-full object-contain"
        />
      </div>
      <div className="space-y-1">
        <div className="flex justify-between text-[11px]">
          <span className="text-zinc-500">Canvas Zoom</span>
          <span className="font-mono-nums text-amber-500">{Math.round(zoom * 100)}%</span>
        </div>
        <input
          type="range"
          min={25}
          max={400}
          value={Math.round(zoom * 100)}
          onChange={(e) => setZoom(Number(e.target.value) / 100)}
          className="w-full studio-slider"
        />
      </div>
      <div className="grid grid-cols-3 gap-1.5">
        <button
          onClick={() => {
            setZoom(1);
            setPan({ x: 0, y: 0 });
          }}
          className="py-1.5 rounded bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700"
        >
          Fit 100%
        </button>
        <button
          onClick={() => setZoom(1.5)}
          className="py-1.5 rounded bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700"
        >
          150%
        </button>
        <button
          onClick={() => setZoom(2)}
          className="py-1.5 rounded bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700"
        >
          200%
        </button>
      </div>
    </div>
  );
};
