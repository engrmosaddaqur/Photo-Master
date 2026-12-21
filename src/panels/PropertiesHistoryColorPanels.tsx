import React, { useState } from 'react';
import { AlertTriangle, Palette, Pipette } from 'lucide-react';
import { useEditor } from '../state/EditorContext';
import { extractPaletteFromRgbaBuffer, rgbToHsbCmyk } from '../services/pixelTools';
import { SOFT_PROOF_INTENT_LABELS } from '../services/colorManagement';
import { estimateTilePyramidGeometry } from '../services/tileCanvasEngine';
import { LayerItem, ShapeGradientConfig, SoftProofIntent } from '../types/editor';
import {
  convertShapeLayerToVertices,
  deleteVertexAt,
  insertVertexAtSegment,
  moveVertexOrHandle,
  toggleVertexCusp,
} from '../services/vertexGeometry';

const TYPOGRAPHIC_GLYPHS = ['©', '™', '®', '—', '•', '→', '★', '°', '§', '†', '‡', '≈', '≠', '≤', '≥', '½', '€', '£', '¥', 'ƒ'];

export const PropertiesPanel: React.FC = () => {
  const {
    activeDoc,
    activePreset,
    updateLayerProps,
    invertLayerMask,
    proofProfile,
    softProofIntent,
    setSoftProofIntent,
    blackPointCompensation,
    setBlackPointCompensation,
    showTacWarning,
    setShowTacWarning,
    customIccProfile,
    setCustomIccProfile,
    importIccProfileFile,
    customFonts,
    importCustomFontFile,
    editingShapeLayerId,
    setEditingShapeLayerId,
    selectedVertexIndex,
    setSelectedVertexIndex,
    convertShapeToEditableVertices,
    updateShapeVertices,
    toggleArtboardClip,
    exportArtboardPng,
  } = useEditor();
  if (!activeDoc) return null;

  const selectedLayer = activeDoc.layers.find((l) => l.id === activeDoc.selectedLayerId);
  const tileStats = estimateTilePyramidGeometry(activeDoc.width, activeDoc.height);

  return (
    <div className="ps-panel p-3 space-y-4 text-xs overflow-y-auto h-full">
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
          <div className="grid grid-cols-2 gap-1.5 items-center">
            <span className="text-[11px] text-zinc-500">Render Intent</span>
            <select
              aria-label="Soft-Proof Rendering Intent"
              value={softProofIntent}
              onChange={(e) => setSoftProofIntent(e.target.value as SoftProofIntent)}
              className="px-1.5 py-1 rounded bg-zinc-100 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-[11px]"
            >
              {(Object.keys(SOFT_PROOF_INTENT_LABELS) as SoftProofIntent[]).map((intentKey) => (
                <option key={intentKey} value={intentKey}>
                  {SOFT_PROOF_INTENT_LABELS[intentKey]}
                </option>
              ))}
            </select>
          </div>
          <label className="flex items-center justify-between cursor-pointer text-[11px] text-zinc-600 dark:text-zinc-300">
            <span>Black Point Compensation ({proofProfile})</span>
            <input
              type="checkbox"
              aria-label="Black Point Compensation"
              checked={blackPointCompensation}
              onChange={(e) => setBlackPointCompensation(e.target.checked)}
              className="accent-amber-500 w-3.5 h-3.5"
            />
          </label>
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

              {/* OpenType Stylistic Sets & Typographic Glyphs Picker */}
              <div className="pt-2 border-t border-zinc-200 dark:border-zinc-800 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-medium text-zinc-700 dark:text-zinc-300">
                    OpenType Features
                  </span>
                  <label className="flex items-center gap-1.5 text-[10px] text-zinc-500 cursor-pointer">
                    <input
                      type="checkbox"
                      aria-label="OpenType Ligatures"
                      checked={selectedLayer.openTypeLigatures !== false}
                      onChange={(e) =>
                        updateLayerProps(selectedLayer.id, { openTypeLigatures: e.target.checked }, true)
                      }
                      className="accent-amber-500"
                    />
                    Ligatures (fi/fl)
                  </label>
                </div>
                <select
                  aria-label="Stylistic Set"
                  value={selectedLayer.stylisticSet ?? 'normal'}
                  onChange={(e) =>
                    updateLayerProps(
                      selectedLayer.id,
                      { stylisticSet: e.target.value as LayerItem['stylisticSet'] },
                      true
                    )
                  }
                  className="w-full px-2 py-1 rounded bg-zinc-100 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-xs"
                >
                  <option value="normal">Standard Set (Default)</option>
                  <option value="small-caps">Small Caps (smcp)</option>
                  <option value="all-small">All Small Caps (c2sc)</option>
                  <option value="tabular-nums">Tabular Figures (tnum)</option>
                </select>
                <div>
                  <div className="text-[10px] text-zinc-500 mb-1">Insert Typographic Glyph</div>
                  <div className="grid grid-cols-10 gap-1">
                    {TYPOGRAPHIC_GLYPHS.map((glyph) => (
                      <button
                        key={glyph}
                        type="button"
                        onClick={() =>
                          updateLayerProps(
                            selectedLayer.id,
                            { textContent: `${selectedLayer.textContent ?? ''}${glyph}` },
                            true
                          )
                        }
                        title={`Insert glyph ${glyph}`}
                        className="py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 hover:bg-amber-500 hover:text-zinc-950 border border-zinc-200 dark:border-zinc-700 text-[11px] font-medium"
                      >
                        {glyph}
                      </button>
                    ))}
                  </div>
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
                      shapeKind: e.target.value as 'rectangle' | 'circle' | 'rounded' | 'triangle' | 'polygon' | 'badge' | 'line',
                    })
                  }
                  className="w-full px-2.5 py-1.5 rounded bg-zinc-100 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-xs"
                >
                  <option value="rounded">Rounded Rectangle</option>
                  <option value="rectangle">Rectangle</option>
                  <option value="circle">Circle / Ellipse</option>
                  <option value="triangle">Triangle</option>
                  <option value="polygon">Polygon</option>
                  <option value="badge">Custom Shape</option>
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

              {/* Vector Gradient Fill & Drop Swatch Stops */}
              {(() => {
                const grad: ShapeGradientConfig = selectedLayer.shapeGradient ?? {
                  type: 'solid',
                  angleDeg: 90,
                  stops: [
                    { offset: 0, color: selectedLayer.fillColor ?? '#f59e0b' },
                    { offset: 1, color: '#2563eb' },
                  ],
                };
                const patchGrad = (nextGrad: ShapeGradientConfig, hist = false) =>
                  updateLayerProps(selectedLayer.id, { shapeGradient: nextGrad }, hist);
                return (
                  <div className="pt-2 border-t border-zinc-200 dark:border-zinc-800 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-medium text-zinc-700 dark:text-zinc-300">
                        Vector Fill Gradient
                      </span>
                      <div className="grid grid-cols-3 gap-0.5 bg-zinc-100 dark:bg-zinc-800 p-0.5 rounded">
                        {(['solid', 'linear', 'radial'] as const).map((gt) => (
                          <button
                            key={gt}
                            type="button"
                            onClick={() => patchGrad({ ...grad, type: gt, enabled: gt !== 'solid' }, true)}
                            className={`px-1.5 py-0.5 rounded text-[10px] capitalize ${
                              grad.type === gt
                                ? 'bg-white dark:bg-zinc-700 font-semibold text-zinc-900 dark:text-zinc-100'
                                : 'text-zinc-500'
                            }`}
                          >
                            {gt}
                          </button>
                        ))}
                      </div>
                    </div>
                    {grad.type !== 'solid' && (
                      <div className="space-y-1.5">
                        {grad.type === 'linear' && (
                          <div>
                            <div className="flex justify-between text-[10px] text-zinc-500">
                              <span>Angle</span>
                              <span className="font-mono-nums">{grad.angleDeg}°</span>
                            </div>
                            <input
                              type="range"
                              aria-label="Gradient Angle"
                              min={0}
                              max={360}
                              value={grad.angleDeg}
                              onChange={(e) => patchGrad({ ...grad, angleDeg: Number(e.target.value) })}
                              className="w-full studio-slider"
                            />
                          </div>
                        )}
                        <div className="space-y-1">
                          <div className="flex items-center justify-between text-[10px] text-zinc-500">
                            <span>Stops (Drop swatches here)</span>
                            <button
                              type="button"
                              onClick={() =>
                                patchGrad(
                                  {
                                    ...grad,
                                    stops: [
                                      ...grad.stops,
                                      { offset: 0.5, color: '#10b981' },
                                    ],
                                  },
                                  true
                                )
                              }
                              className="text-sky-500 hover:underline font-medium"
                            >
                              + Add Stop
                            </button>
                          </div>
                          {grad.stops.map((st, sIdx) => (
                            <div
                              key={sIdx}
                              onDragOver={(e) => {
                                if (e.dataTransfer.types.includes('application/x-pm-color')) {
                                  e.preventDefault();
                                }
                              }}
                              onDrop={(e) => {
                                const hex = e.dataTransfer.getData('application/x-pm-color');
                                if (/^#[0-9a-f]{6}$/i.test(hex)) {
                                  e.preventDefault();
                                  const nextStops = grad.stops.map((item, idx) =>
                                    idx === sIdx ? { ...item, color: hex } : item
                                  );
                                  patchGrad({ ...grad, stops: nextStops }, true);
                                }
                              }}
                              className="flex items-center gap-1.5 bg-zinc-100 dark:bg-zinc-800/80 px-1.5 py-1 rounded border border-zinc-200 dark:border-zinc-700"
                            >
                              <input
                                type="color"
                                aria-label={`Gradient Stop ${sIdx + 1} Color`}
                                value={st.color}
                                onChange={(e) => {
                                  const nextStops = grad.stops.map((item, idx) =>
                                    idx === sIdx ? { ...item, color: e.target.value } : item
                                  );
                                  patchGrad({ ...grad, stops: nextStops });
                                }}
                                className="w-5 h-5 rounded bg-transparent cursor-pointer shrink-0"
                              />
                              <input
                                type="range"
                                aria-label={`Gradient Stop ${sIdx + 1} Offset`}
                                min={0}
                                max={100}
                                value={Math.round(st.offset * 100)}
                                onChange={(e) => {
                                  const nextStops = grad.stops.map((item, idx) =>
                                    idx === sIdx ? { ...item, offset: Number(e.target.value) / 100 } : item
                                  );
                                  patchGrad({ ...grad, stops: nextStops });
                                }}
                                className="flex-1 studio-slider"
                              />
                              <span className="font-mono-nums text-[10px] w-7 text-right">
                                {Math.round(st.offset * 100)}%
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                    <div className="grid grid-cols-2 gap-1.5 pt-1">
                      <div>
                        <label className="block text-[10px] text-zinc-500 mb-0.5">Stroke Profile</label>
                        <select
                          aria-label="Shape Stroke Profile"
                          value={selectedLayer.strokeProfile ?? 'uniform'}
                          onChange={(e) =>
                            updateLayerProps(
                              selectedLayer.id,
                              { strokeProfile: e.target.value as LayerItem['strokeProfile'] },
                              true
                            )
                          }
                          className="w-full px-1.5 py-1 rounded bg-zinc-100 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-[11px]"
                        >
                          <option value="uniform">Uniform</option>
                          <option value="taper-ends">Taper Ends</option>
                          <option value="pressure">Variable Dash</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-[10px] text-zinc-500 mb-0.5">Boolean Mode</label>
                        <select
                          aria-label="Compound Boolean Operation"
                          value={selectedLayer.compoundBooleanOp ?? ''}
                          onChange={(e) =>
                            updateLayerProps(
                              selectedLayer.id,
                              {
                                compoundBooleanOp:
                                  (e.target.value as LayerItem['compoundBooleanOp']) || undefined,
                              },
                              true
                            )
                          }
                          className="w-full px-1.5 py-1 rounded bg-zinc-100 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-[11px]"
                        >
                          <option value="">None (Standard)</option>
                          <option value="unite">Unite</option>
                          <option value="subtract">Subtract</option>
                          <option value="intersect">Intersect</option>
                          <option value="exclude">Exclude</option>
                        </select>
                      </div>
                    </div>
                  </div>
                );
              })()}

              {/* Vector Vertex Editing Control HUD */}
              {(() => {
                const isEditingVerts = editingShapeLayerId === selectedLayer.id;
                const verts =
                  selectedLayer.shapeVertices && selectedLayer.shapeVertices.length >= 2
                    ? selectedLayer.shapeVertices
                    : convertShapeLayerToVertices(selectedLayer);
                const closed = selectedLayer.shapeClosed ?? selectedLayer.shapeKind !== 'line';
                const activePtIdx =
                  selectedVertexIndex !== null &&
                  selectedVertexIndex >= 0 &&
                  selectedVertexIndex < verts.length
                    ? selectedVertexIndex
                    : 0;
                const activePt = verts[activePtIdx];

                return (
                  <div className="pt-2 border-t border-zinc-200 dark:border-zinc-800 space-y-2">
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="text-[11px] font-semibold text-zinc-800 dark:text-zinc-200">
                        Vertex Control ({selectedLayer.shapeVertices ? `${verts.length} pts` : 'Primitive'})
                      </span>
                      {!isEditingVerts ? (
                        <button
                          type="button"
                          onClick={() => convertShapeToEditableVertices(selectedLayer.id)}
                          className="px-2 py-0.5 rounded bg-sky-500 hover:bg-sky-400 text-white text-[10px] font-semibold"
                        >
                          Edit Vertices
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingShapeLayerId(null);
                            setSelectedVertexIndex(null);
                          }}
                          className="px-2 py-0.5 rounded bg-amber-500 text-zinc-950 text-[10px] font-semibold"
                        >
                          Finish Vertices
                        </button>
                      )}
                    </div>
                    {selectedLayer.shapeVertices && activePt && (
                      <div className="p-2 rounded bg-zinc-100 dark:bg-zinc-800/80 border border-zinc-200 dark:border-zinc-700 space-y-1.5 text-[10px]">
                        <div className="flex items-center justify-between">
                          <span className="text-zinc-500">
                            Node #{activePtIdx + 1} ({activePt.cusp ? 'Sharp Corner' : 'Smooth Bezier'})
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              updateShapeVertices(
                                selectedLayer.id,
                                toggleVertexCusp(verts, activePtIdx),
                                true,
                                closed
                              )
                            }
                            className="px-1.5 py-0.5 rounded bg-zinc-200 dark:bg-zinc-700 hover:bg-sky-500 hover:text-white font-medium"
                          >
                            {activePt.cusp ? 'Smooth' : 'Corner'}
                          </button>
                        </div>
                        <div className="grid grid-cols-2 gap-1.5">
                          <label className="flex items-center gap-1 text-zinc-500">
                            <span>X%</span>
                            <input
                              type="number"
                              aria-label="Selected Vertex X Percent"
                              value={Math.round(activePt.x * 1000) / 10}
                              onChange={(e) =>
                                updateShapeVertices(
                                  selectedLayer.id,
                                  moveVertexOrHandle(
                                    verts,
                                    activePtIdx,
                                    'vertex',
                                    Number(e.target.value) / 100,
                                    activePt.y
                                  ),
                                  false,
                                  closed
                                )
                              }
                              className="w-full px-1 py-0.5 rounded bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-700 font-mono-nums text-zinc-900 dark:text-zinc-100"
                            />
                          </label>
                          <label className="flex items-center gap-1 text-zinc-500">
                            <span>Y%</span>
                            <input
                              type="number"
                              aria-label="Selected Vertex Y Percent"
                              value={Math.round(activePt.y * 1000) / 10}
                              onChange={(e) =>
                                updateShapeVertices(
                                  selectedLayer.id,
                                  moveVertexOrHandle(
                                    verts,
                                    activePtIdx,
                                    'vertex',
                                    activePt.x,
                                    Number(e.target.value) / 100
                                  ),
                                  false,
                                  closed
                                )
                              }
                              className="w-full px-1 py-0.5 rounded bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-700 font-mono-nums text-zinc-900 dark:text-zinc-100"
                            />
                          </label>
                        </div>
                        <div className="flex items-center gap-1 pt-0.5">
                          <button
                            type="button"
                            onClick={() => {
                              const { vertices: next, insertedIndex } = insertVertexAtSegment(
                                verts,
                                activePtIdx,
                                0.5,
                                closed
                              );
                              updateShapeVertices(selectedLayer.id, next, true, closed);
                              setSelectedVertexIndex(insertedIndex);
                            }}
                            className="flex-1 py-0.5 rounded bg-zinc-200 dark:bg-zinc-700 hover:bg-zinc-300 dark:hover:bg-zinc-600 font-medium"
                          >
                            + Insert Pt
                          </button>
                          <button
                            type="button"
                            disabled={verts.length <= (closed ? 3 : 2)}
                            onClick={() => {
                              const next = deleteVertexAt(verts, activePtIdx, closed);
                              updateShapeVertices(selectedLayer.id, next, true, closed);
                              setSelectedVertexIndex(Math.max(0, Math.min(activePtIdx, next.length - 1)));
                            }}
                            className="flex-1 py-0.5 rounded bg-zinc-200 dark:bg-zinc-700 hover:bg-rose-500 hover:text-white disabled:opacity-40 font-medium"
                          >
                            Delete Pt
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              updateLayerProps(selectedLayer.id, { shapeVertices: undefined }, true);
                              setSelectedVertexIndex(null);
                            }}
                            className="px-1.5 py-0.5 rounded bg-zinc-200 dark:bg-zinc-700 hover:bg-zinc-300 dark:hover:bg-zinc-600"
                          >
                            Reset
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })()}
            </div>
          )}

          {/* Active Artboard Clipping & Slice Export */}
          {(activeDoc.artboards?.length ?? 0) > 0 && (
            <div className="pt-2 border-t border-zinc-200 dark:border-zinc-800 space-y-1.5">
              <div className="text-[11px] font-semibold text-zinc-700 dark:text-zinc-300">
                Artboard Workflows
              </div>
              {activeDoc.artboards!.map((ab) => (
                <div
                  key={ab.id}
                  className="flex items-center justify-between gap-1.5 p-1.5 rounded bg-zinc-100 dark:bg-zinc-800/70 text-[10px]"
                >
                  <span className="font-medium truncate">{ab.name}</span>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <label className="flex items-center gap-1 cursor-pointer text-zinc-500">
                      <input
                        type="checkbox"
                        checked={Boolean(ab.clipChildren)}
                        onChange={() => toggleArtboardClip(ab.id)}
                        className="accent-sky-500"
                      />
                      Clip
                    </label>
                    <button
                      type="button"
                      onClick={() => void exportArtboardPng(ab.id)}
                      className="px-1.5 py-0.5 rounded bg-sky-500/20 hover:bg-sky-500 hover:text-white text-sky-500 font-semibold"
                    >
                      Export PNG
                    </button>
                  </div>
                </div>
              ))}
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

function computeHarmonyHexes(hex: string): Array<{ label: string; hex: string }> {
  const clean = hex.replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean.padEnd(6, '0').slice(0, 6);
  const r = (parseInt(full.slice(0, 2), 16) || 0) / 255;
  const g = (parseInt(full.slice(2, 4), 16) || 0) / 255;
  const b = (parseInt(full.slice(4, 6), 16) || 0) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  let h = 0;
  let s = 0;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) / 6;
    else if (max === g) h = ((b - r) / d + 2) / 6;
    else h = ((r - g) / d + 4) / 6;
  }
  const hslToHex = (hueDeg: number, sat: number, lig: number) => {
    const hh = (((hueDeg % 360) + 360) % 360) / 360;
    const hue2rgb = (p: number, q: number, t: number) => {
      let tt = t;
      if (tt < 0) tt += 1;
      if (tt > 1) tt -= 1;
      if (tt < 1 / 6) return p + (q - p) * 6 * tt;
      if (tt < 1 / 2) return q;
      if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
      return p;
    };
    const q = lig < 0.5 ? lig * (1 + sat) : lig + sat - lig * sat;
    const p = 2 * lig - q;
    const to2 = (v: number) => Math.max(0, Math.min(255, Math.round(v * 255))).toString(16).padStart(2, '0');
    return `#${to2(hue2rgb(p, q, hh + 1 / 3))}${to2(hue2rgb(p, q, hh))}${to2(hue2rgb(p, q, hh - 1 / 3))}`;
  };
  const baseDeg = h * 360;
  return [
    { label: 'Comp', hex: hslToHex(baseDeg + 180, s, l) },
    { label: 'Ana -30', hex: hslToHex(baseDeg - 30, s, l) },
    { label: 'Ana +30', hex: hslToHex(baseDeg + 30, s, l) },
    { label: 'Tri 1', hex: hslToHex(baseDeg + 120, s, l) },
    { label: 'Tri 2', hex: hslToHex(baseDeg + 240, s, l) },
  ];
}

function hexToHsv(hex: string): { h: number; s: number; v: number } {
  const clean = hex.replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean.padEnd(6, '0').slice(0, 6);
  const r = (parseInt(full.slice(0, 2), 16) || 0) / 255;
  const g = (parseInt(full.slice(2, 4), 16) || 0) / 255;
  const b = (parseInt(full.slice(4, 6), 16) || 0) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  let h = 0;
  if (d !== 0) {
    if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) / 6;
    else if (max === g) h = ((b - r) / d + 2) / 6;
    else h = ((r - g) / d + 4) / 6;
  }
  const s = max === 0 ? 0 : d / max;
  return { h: h * 360, s, v: max };
}

function hsvToHex(hDeg: number, s: number, v: number): string {
  const h = (((hDeg % 360) + 360) % 360) / 60;
  const i = Math.floor(h);
  const f = h - i;
  const p = v * (1 - s);
  const q = v * (1 - s * f);
  const t = v * (1 - s * (1 - f));
  const [r, g, b] = [
    [v, t, p],
    [q, v, p],
    [p, v, t],
    [p, q, v],
    [t, p, v],
    [v, p, q],
  ][i % 6];
  const to2 = (val: number) => Math.max(0, Math.min(255, Math.round(val * 255))).toString(16).padStart(2, '0');
  return `#${to2(r)}${to2(g)}${to2(b)}`;
}

export const ColorPanel: React.FC = () => {
  const { brushColor, setBrushColor, sampledColor, showToast } = useEditor();
  const readout = rgbToHsbCmyk(brushColor);
  const hsv = hexToHsv(brushColor);
  const [pickerMode, setPickerMode] = useState<'square' | 'wheel'>('square');
  const [paletteDropOver, setPaletteDropOver] = useState(false);
  const [customSwatches, setCustomSwatches] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('photomaster_custom_swatches');
      return saved ? (JSON.parse(saved) as string[]) : [];
    } catch {
      return [];
    }
  });

  const handleSvPointer = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const s = Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)));
    const v = Math.max(0, Math.min(1, 1 - (e.clientY - rect.top) / Math.max(1, rect.height)));
    setBrushColor(hsvToHex(hsv.h, s, v));
  };

  const handleHueBarPointer = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const h = Math.max(0, Math.min(359, ((e.clientY - rect.top) / Math.max(1, rect.height)) * 360));
    setBrushColor(hsvToHex(h, hsv.s, hsv.v));
  };

  const handleWheelPointer = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const dx = e.clientX - cx;
    const dy = e.clientY - cy;
    const angleDeg = (Math.atan2(dy, dx) * 180) / Math.PI;
    const h = (angleDeg + 360 + 90) % 360;
    const radius = Math.min(rect.width, rect.height) / 2;
    const dist = Math.min(1, Math.hypot(dx, dy) / Math.max(1, radius));
    setBrushColor(hsvToHex(h, dist, Math.max(0.25, hsv.v)));
  };

  const addCustomSwatch = (hex: string) => {
    if (!/^#[0-9a-f]{6}$/i.test(hex)) return;
    setCustomSwatches((prev) => {
      const next = Array.from(new Set([hex.toLowerCase(), ...prev])).slice(0, 16);
      try {
        localStorage.setItem('photomaster_custom_swatches', JSON.stringify(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  };

  const extractPaletteFromImageFile = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const c = document.createElement('canvas');
        c.width = 72;
        c.height = 72;
        const ctx = c.getContext('2d', { willReadFrequently: true });
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, 72, 72);
        const data = ctx.getImageData(0, 0, 72, 72).data;
        const extracted = extractPaletteFromRgbaBuffer(data, 72, 72, 8);
        if (extracted.length > 0) {
          setCustomSwatches((prev) => {
            const next = Array.from(new Set([...extracted, ...prev])).slice(0, 16);
            try {
              localStorage.setItem('photomaster_custom_swatches', JSON.stringify(next));
            } catch {
              // ignore storage error
            }
            return next;
          });
          showToast(`Extracted ${extracted.length} studio swatches from ${file.name}`);
        }
      };
      img.src = String(reader.result ?? '');
    };
    reader.readAsDataURL(file);
  };

  const wheelAngleRad = ((hsv.h - 90) * Math.PI) / 180;
  const wheelDotX = 50 + Math.cos(wheelAngleRad) * hsv.s * 44;
  const wheelDotY = 50 + Math.sin(wheelAngleRad) * hsv.s * 44;

  return (
    <div className="ps-panel p-3 space-y-3.5 text-xs overflow-y-auto h-full">
      <div className="flex items-center justify-between gap-2">
        <span className="font-semibold text-zinc-900 dark:text-zinc-100">Color &amp; Swatches</span>
        <div className="flex items-center gap-1">
          <div className="flex items-center rounded-sm border border-zinc-200 dark:border-[#3c3c42] bg-zinc-100 dark:bg-[#19191b] overflow-hidden text-[10px]">
            <button
              type="button"
              onClick={() => setPickerMode('square')}
              className={`px-1.5 py-0.5 ${
                pickerMode === 'square'
                  ? 'bg-white dark:bg-[#36363c] text-zinc-900 dark:text-white font-semibold'
                  : 'text-zinc-500'
              }`}
            >
              Square
            </button>
            <button
              type="button"
              onClick={() => setPickerMode('wheel')}
              className={`px-1.5 py-0.5 ${
                pickerMode === 'wheel'
                  ? 'bg-white dark:bg-[#36363c] text-zinc-900 dark:text-white font-semibold'
                  : 'text-zinc-500'
              }`}
            >
              Wheel
            </button>
          </div>
          {readout.outOfCmykGamut && (
            <span
              title="Out of coated CMYK print gamut — may shift in print"
              className="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-500 text-[10px] font-semibold flex items-center gap-1"
            >
              <AlertTriangle className="w-3 h-3" />
            </span>
          )}
        </div>
      </div>

      {/* Photoshop CC Interactive HSV Square / Color Wheel */}
      {pickerMode === 'square' ? (
        <div className="flex items-stretch gap-2 h-32 select-none">
          <div
            role="slider"
            aria-label="Color Saturation and Brightness"
            aria-valuenow={Math.round(hsv.s * 100)}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              handleSvPointer(e);
            }}
            onPointerMove={(e) => {
              if (e.buttons === 1) handleSvPointer(e);
            }}
            style={{
              backgroundColor: hsvToHex(hsv.h, 1, 1),
              backgroundImage:
                'linear-gradient(to top, #000000, transparent), linear-gradient(to right, #ffffff, transparent)',
            }}
            className="flex-1 rounded-sm border border-zinc-300 dark:border-[#3e3e46] relative cursor-crosshair overflow-hidden"
          >
            <span
              style={{
                left: `${hsv.s * 100}%`,
                top: `${(1 - hsv.v) * 100}%`,
              }}
              className="w-3 h-3 rounded-full border-2 border-white shadow-[0_0_0_1px_rgba(0,0,0,0.65)] absolute -translate-x-1/2 -translate-y-1/2 pointer-events-none"
            />
          </div>
          <div
            role="slider"
            aria-label="Color Hue"
            aria-valuenow={Math.round(hsv.h)}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              handleHueBarPointer(e);
            }}
            onPointerMove={(e) => {
              if (e.buttons === 1) handleHueBarPointer(e);
            }}
            style={{
              backgroundImage:
                'linear-gradient(to bottom, #ff0000, #ffff00, #00ff00, #00ffff, #0000ff, #ff00ff, #ff0000)',
            }}
            className="w-4 rounded-sm border border-zinc-300 dark:border-[#3e3e46] relative cursor-ns-resize shrink-0"
          >
            <span
              style={{ top: `${(hsv.h / 360) * 100}%` }}
              className="absolute -left-0.5 -right-0.5 h-1.5 border border-white bg-black/25 rounded-xs -translate-y-1/2 pointer-events-none"
            />
          </div>
        </div>
      ) : (
        <div className="flex flex-col items-center gap-2 select-none">
          <div
            role="slider"
            aria-label="Color Wheel"
            aria-valuenow={Math.round(hsv.h)}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              handleWheelPointer(e);
            }}
            onPointerMove={(e) => {
              if (e.buttons === 1) handleWheelPointer(e);
            }}
            style={{
              background:
                'radial-gradient(circle, #ffffff 0%, transparent 70%), conic-gradient(#ff0000, #ffff00, #00ff00, #00ffff, #0000ff, #ff00ff, #ff0000)',
            }}
            className="w-32 h-32 rounded-full border border-zinc-300 dark:border-[#44444c] relative cursor-crosshair shadow-inner"
          >
            <span
              style={{ left: `${wheelDotX}%`, top: `${wheelDotY}%` }}
              className="w-3 h-3 rounded-full border-2 border-white shadow-[0_0_0_1px_rgba(0,0,0,0.65)] absolute -translate-x-1/2 -translate-y-1/2 pointer-events-none"
            />
          </div>
          <label className="w-full flex items-center gap-2 text-[10px] text-zinc-500">
            <span>Bright</span>
            <input
              type="range"
              aria-label="Color Wheel Brightness"
              min={5}
              max={100}
              value={Math.round(hsv.v * 100)}
              onChange={(e) => setBrushColor(hsvToHex(hsv.h, hsv.s, Number(e.target.value) / 100))}
              className="flex-1 studio-slider"
            />
            <span className="font-mono-nums w-7 text-right">{Math.round(hsv.v * 100)}%</span>
          </label>
        </div>
      )}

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
        {/* Live Color Harmonies (Complementary, Analogous, Triadic) */}
        <div className="mt-3 pt-2.5 border-t border-zinc-200 dark:border-zinc-800 space-y-1.5">
          <div className="flex items-center justify-between text-[10px] text-zinc-500">
            <span>Color Harmonies</span>
            <span className="font-mono-nums">{brushColor.toUpperCase()}</span>
          </div>
          <div className="grid grid-cols-5 gap-1">
            {computeHarmonyHexes(brushColor).map((item) => (
              <button
                key={item.label}
                type="button"
                onClick={() => setBrushColor(item.hex)}
                title={`${item.label}: ${item.hex}`}
                aria-label={`Harmony ${item.label} ${item.hex}`}
                className="flex flex-col items-center gap-0.5 group"
              >
                <span
                  className="w-full h-5 rounded border border-zinc-300 dark:border-zinc-700 group-hover:border-sky-400"
                  style={{ backgroundColor: item.hex }}
                />
                <span className="text-[8px] text-zinc-500 truncate w-full text-center">
                  {item.label}
                </span>
              </button>
            ))}
          </div>
        </div>
        <div
          onDragOver={(e) => {
            if (e.dataTransfer?.types?.includes('Files')) {
              e.preventDefault();
              setPaletteDropOver(true);
            }
          }}
          onDragLeave={() => setPaletteDropOver(false)}
          onDrop={(e) => {
            const f = e.dataTransfer?.files?.[0];
            if (f && f.type.startsWith('image/')) {
              e.preventDefault();
              setPaletteDropOver(false);
              extractPaletteFromImageFile(f);
            }
          }}
          className={`mt-2.5 p-2 rounded-lg border border-dashed text-center transition-colors ${
            paletteDropOver
              ? 'border-amber-500 bg-amber-500/10 text-amber-400'
              : 'border-zinc-300 dark:border-zinc-700 text-zinc-500'
          }`}
        >
          <label className="flex items-center justify-center gap-1.5 cursor-pointer text-[10px] font-medium">
            <Palette className="w-3.5 h-3.5 text-amber-500" />
            <span>Drop image here or browse for 8-color palette</span>
            <input
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) extractPaletteFromImageFile(f);
                e.target.value = '';
              }}
            />
          </label>
        </div>
      </div>
    </div>
  );
};

export const NavigatorPanel: React.FC = () => {
  const { activeDoc, zoom, setZoom, setPan } = useEditor();
  if (!activeDoc) return null;

  const zoomPct = Math.round(zoom * 100);
  const boxScale = Math.max(0.22, Math.min(1, 1 / Math.max(1, zoom)));

  return (
    <div className="ps-panel p-2.5 space-y-2.5 text-[11px] h-full select-none">
      <div className="font-semibold text-[10px] uppercase tracking-wider text-[var(--ps-panel-muted)]">
        Navigator
      </div>
      <div className="aspect-video rounded-xs overflow-hidden bg-[#2c2c2c] flex items-center justify-center border border-[var(--ps-panel-border-strong)] p-1 relative">
        <div className="relative h-full flex items-center justify-center">
          <img
            src={activeDoc.originalDataUrl}
            alt={activeDoc.name}
            className="max-w-full max-h-full object-contain"
          />
          <div
            style={{
              width: `${Math.round(boxScale * 100)}%`,
              height: `${Math.round(boxScale * 100)}%`,
            }}
            className="absolute border-2 border-red-500 pointer-events-none"
          />
        </div>
      </div>
      <div className="space-y-1">
        <div className="flex justify-between text-[10px]">
          <span className="text-[var(--ps-panel-muted)]">Canvas Zoom</span>
          <span className="font-mono-nums text-sky-400">{zoomPct}%</span>
        </div>
        <input
          type="range"
          min={25}
          max={400}
          value={zoomPct}
          onChange={(e) => setZoom(Number(e.target.value) / 100)}
          className="w-full studio-slider"
        />
      </div>
      <div className="grid grid-cols-3 gap-1">
        <button
          onClick={() => {
            setZoom(1);
            setPan({ x: 0, y: 0 });
          }}
          className="py-1 rounded-xs bg-[var(--ps-panel-surface)] border border-[var(--ps-panel-border)] hover:bg-[var(--ps-panel-row-hover)] text-[10px]"
        >
          Fit 100%
        </button>
        <button
          onClick={() => setZoom(1.5)}
          className="py-1 rounded-xs bg-[var(--ps-panel-surface)] border border-[var(--ps-panel-border)] hover:bg-[var(--ps-panel-row-hover)] text-[10px]"
        >
          150%
        </button>
        <button
          onClick={() => setZoom(2)}
          className="py-1 rounded-xs bg-[var(--ps-panel-surface)] border border-[var(--ps-panel-border)] hover:bg-[var(--ps-panel-row-hover)] text-[10px]"
        >
          200%
        </button>
      </div>
    </div>
  );
};
