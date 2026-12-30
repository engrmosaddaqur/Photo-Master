import React, { useState } from 'react';
import { AlertTriangle, Palette, Pipette } from 'lucide-react';
import { DraftingInspectorCards } from '../components/DraftingInspectorCards';
import { TextStylePresetsCard } from '../components/TextStylePresetsCard';
import { useEditor } from '../state/EditorContext';
import { translate } from '../i18n/translations';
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

export const PropertiesPanel: React.FC = React.memo(() => {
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
    selectLayer,
    showGrid,
    setShowGrid,
    showRulers,
    setShowRulers,
    snapModes,
    toggleSnapModeFlag,
    language,
    showToast,
  } = useEditor();

  if (!activeDoc) return null;

  const selectedLayer = activeDoc.layers.find((l) => l.id === activeDoc.selectedLayerId);
  const tileStats = estimateTilePyramidGeometry(activeDoc.width, activeDoc.height);

  return (
    <div className="ps-panel p-2.5 space-y-2.5 text-xs overflow-y-auto h-full">
      <DraftingInspectorCards
        docName={activeDoc.name}
        docWidth={activeDoc.width}
        docHeight={activeDoc.height}
        bitDepth={activeDoc.bitDepth ?? 8}
        historyCount={activeDoc.history.length}
        layers={activeDoc.layers}
        selectedLayerId={activeDoc.selectedLayerId}
        selectedLayerName={selectedLayer?.name ?? null}
        activePresetName={activePreset?.name ?? null}
        tileSize={tileStats.tileSize}
        tileCols={tileStats.cols}
        tileRows={tileStats.rows}
        mipLevels={tileStats.mipLevels}
        showGrid={showGrid}
        onToggleGrid={() => setShowGrid(!showGrid)}
        showRulers={showRulers}
        onToggleRulers={() => setShowRulers(!showRulers)}
        snapModes={snapModes}
        onToggleSnapMode={(flag) => toggleSnapModeFlag(flag)}
        onSelectLayer={(id) => selectLayer(id)}
        language={language}
      />

      {/* Prepress Proofing & ICC LUT Card */}
      <section className="rounded-md border border-[var(--ps-panel-border)] bg-[var(--ps-panel-surface)] overflow-hidden">
        <div className="px-2.5 py-1.5 border-b border-[var(--ps-panel-border)]">
          <span className="text-[11px] font-semibold text-[#29b6f6]">
            {translate(language, 'panel.prepressProofing')}
          </span>
        </div>
        <div className="p-2.5 space-y-2">
          <div className="grid grid-cols-2 gap-1.5 items-center">
            <span className="text-[11px] text-[var(--ps-panel-muted)]">Render Intent</span>
            <select
              aria-label="Soft-Proof Rendering Intent"
              value={softProofIntent}
              onChange={(e) => setSoftProofIntent(e.target.value as SoftProofIntent)}
              className="px-1.5 py-1 rounded-md bg-[var(--ps-panel-input)] border border-[var(--ps-panel-border)] text-[11px] text-[var(--ps-panel-text)]"
            >
              {(Object.keys(SOFT_PROOF_INTENT_LABELS) as SoftProofIntent[]).map((intentKey) => (
                <option key={intentKey} value={intentKey}>
                  {SOFT_PROOF_INTENT_LABELS[intentKey]}
                </option>
              ))}
            </select>
          </div>
          <label className="flex items-center justify-between cursor-pointer text-[11px] text-[var(--ps-panel-text)]">
            <span>Black Point Compensation ({proofProfile})</span>
            <input
              type="checkbox"
              aria-label="Black Point Compensation"
              checked={blackPointCompensation}
              onChange={(e) => setBlackPointCompensation(e.target.checked)}
              className="accent-sky-400 w-3.5 h-3.5"
            />
          </label>
          <label className="flex items-center justify-between cursor-pointer text-[11px] text-[var(--ps-panel-text)]">
            <span>TAC 300% Ink-Limit Heatmap</span>
            <input
              type="checkbox"
              aria-label="TAC 300% Ink-Limit Heatmap"
              checked={showTacWarning}
              onChange={(e) => setShowTacWarning(e.target.checked)}
              className="accent-sky-400 w-3.5 h-3.5"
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
      </section>

      {activeDoc.exif && (
        <section className="rounded-md border border-[var(--ps-panel-border)] bg-[var(--ps-panel-surface)] overflow-hidden">
          <div className="px-2.5 py-1.5 border-b border-[var(--ps-panel-border)]">
            <span className="text-[11px] font-semibold text-sky-400">
              {translate(language, 'panel.exifMetadata')}
            </span>
          </div>
          <div className="p-2.5 space-y-1 text-[11px] text-[var(--ps-panel-muted)]">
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
        </section>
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
                  className="px-2 py-0.5 rounded bg-zinc-200 dark:bg-zinc-700 hover:bg-sky-500 hover:text-white text-[10px] font-medium"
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
              <TextStylePresetsCard
                layer={selectedLayer}
                onApply={(patch, pushHistory) => updateLayerProps(selectedLayer.id, patch, pushHistory)}
                onNotify={showToast}
              />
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
                  <label className="text-[10px] text-sky-400 hover:underline cursor-pointer font-medium">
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
                  <option value="Inter">Inter</option>
                  <option value="Outfit">Outfit Display</option>
                  <option value="Bricolage Grotesque">Bricolage Grotesque</option>
                  <option value="Noto Sans Bengali">Noto Sans Bengali (বাংলা)</option>
                  <option value="Hind Siliguri">Hind Siliguri (বাংলা)</option>
                  <option value="Noto Sans Arabic">Noto Sans Arabic (العربية)</option>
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
                      ? 'bg-sky-500 text-white border-sky-400 font-semibold'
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
                      ? 'bg-sky-500 text-white border-sky-400 font-semibold'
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
                      ? 'bg-sky-500 text-white border-sky-400 font-semibold'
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
                      className="accent-sky-400"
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
                        aria-label={`Insert glyph ${glyph}`}
                        className="py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 hover:bg-sky-500 hover:text-white border border-zinc-200 dark:border-zinc-700 text-[11px] font-medium"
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
                  className="accent-sky-400"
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
                          className="px-2 py-0.5 rounded bg-sky-500 text-white text-[10px] font-semibold"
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
});

