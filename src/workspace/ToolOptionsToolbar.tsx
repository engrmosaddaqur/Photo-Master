import React from 'react';
import {
  AlignCenterHorizontal,
  AlignCenterVertical,
  AlignEndHorizontal,
  AlignEndVertical,
  AlignStartHorizontal,
  AlignStartVertical,
  Columns2,
  Crosshair,
  Eye,
  FlipHorizontal2,
  Maximize2,
  Minimize2,
  RotateCcw,
  Rows2,
  Scan,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Type,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useEditor } from '../state/EditorContext';
import { BlendMode, GradientColorMode, PatternStampPreset } from '../types/editor';
import { findToolSlotMatch } from './photoshopToolCatalog';

const BRUSH_TOOLS = new Set([
  'brush',
  'pencil',
  'color-replacement',
  'mixer-brush',
  'adjustment-brush',
  'eraser',
  'background-eraser',
  'magic-eraser',
  'healing',
  'healing-brush',
  'patch',
  'content-aware-move',
  'red-eye',
  'remove-tool',
  'clone-stamp',
  'pattern-stamp',
  'history-brush',
  'art-history-brush',
  'retouch',
  'sharpen',
  'smudge',
  'dodge-burn',
]);

const SELECTION_TOOLS = new Set([
  'marquee',
  'elliptical-marquee',
  'single-row-marquee',
  'single-column-marquee',
  'lasso',
  'polygonal-lasso',
  'magnetic-lasso',
  'quick-selection',
  'object-select',
  'magic-wand',
]);

const PEN_TOOLS = new Set([
  'pen',
  'freeform-pen',
  'curvature-pen',
  'add-anchor',
  'delete-anchor',
  'convert-point',
]);

export const BLEND_MODE_OPTIONS: Array<{ value: BlendMode; label: string }> = [
  { value: 'source-over', label: 'Normal' },
  { value: 'dissolve', label: 'Dissolve' },
  { value: 'darken', label: 'Darken' },
  { value: 'multiply', label: 'Multiply' },
  { value: 'color-burn', label: 'Color Burn' },
  { value: 'linear-burn', label: 'Linear Burn' },
  { value: 'darker-color', label: 'Darker Color' },
  { value: 'lighten', label: 'Lighten' },
  { value: 'screen', label: 'Screen' },
  { value: 'color-dodge', label: 'Color Dodge' },
  { value: 'linear-dodge', label: 'Linear Dodge' },
  { value: 'lighter-color', label: 'Lighter Color' },
  { value: 'overlay', label: 'Overlay' },
  { value: 'soft-light', label: 'Soft Light' },
  { value: 'hard-light', label: 'Hard Light' },
  { value: 'vivid-light', label: 'Vivid Light' },
  { value: 'linear-light', label: 'Linear Light' },
  { value: 'pin-light', label: 'Pin Light' },
  { value: 'hard-mix', label: 'Hard Mix' },
  { value: 'difference', label: 'Difference' },
  { value: 'exclusion', label: 'Exclusion' },
  { value: 'subtract', label: 'Subtract' },
  { value: 'divide', label: 'Divide' },
  { value: 'hue', label: 'Hue' },
  { value: 'saturation', label: 'Saturation' },
  { value: 'color', label: 'Color' },
  { value: 'luminosity', label: 'Luminosity' },
];

const CompactSlider: React.FC<{
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  onChange: (v: number) => void;
  widthClass?: string;
}> = ({ label, value, min, max, step = 1, unit = '', onChange, widthClass = 'w-16' }) => (
  <label className="flex items-center gap-1.5 text-[11px] text-[var(--ws-muted)] shrink-0">
    <span className="whitespace-nowrap">{label}:</span>
    <input
      type="range"
      aria-label={label}
      min={min}
      max={max}
      step={step}
      value={value}
      onChange={(e) => onChange(Number(e.target.value))}
      className={`${widthClass} h-1 accent-sky-500 cursor-pointer`}
    />
    <span className="font-mono-nums text-[var(--ws-text)] w-9 text-right">
      {value}{unit}
    </span>
  </label>
);

const Sep: React.FC = () => <div className="w-px h-4 bg-[var(--ws-border)] shrink-0 mx-0.5" />;

/**
 * Dynamic Photoshop-style Tool Options Bar inner content.
 * Rendered inside ToolbarFrame so dragging, docking to all 4 sides, floating, locking, and resetting work automatically.
 */
export const ToolOptionsBarBody: React.FC<{ isVertical?: boolean }> = ({ isVertical = false }) => {
  const ed = useEditor();
  const activeTool = ed.activeTool;
  const activeDoc = ed.activeDoc;
  const selectedLayer = activeDoc?.layers.find((l) => l.id === activeDoc.selectedLayerId) ?? null;
  const match = findToolSlotMatch(activeTool, ed.dodgeBurnMode);
  const ActiveIcon = match?.item.icon ?? SlidersHorizontal;
  const activeLabel = match?.item.label ?? activeTool;

  const chipBtn = (active: boolean) =>
    `h-6 px-2 rounded-xs text-[11px] flex items-center gap-1 shrink-0 transition-colors border ${
      active
        ? 'bg-sky-500/20 border-sky-500/60 text-sky-400 font-medium'
        : 'border-transparent text-[var(--ws-text)] hover:bg-[var(--ws-hover)]'
    }`;

  const iconBtn = (active = false, disabled = false) =>
    `w-6 h-6 rounded-xs flex items-center justify-center shrink-0 transition-colors ${
      active
        ? 'bg-sky-500 text-white'
        : 'text-[var(--ws-text)] hover:bg-[var(--ws-hover)]'
    } ${disabled ? 'opacity-35 pointer-events-none' : ''}`;

  const renderControls = () => {
    // MOVE / ARTBOARD
    if (activeTool === 'move' || activeTool === 'artboard') {
      return (
        <>
          <label className="flex items-center gap-1.5 text-[11px] text-[var(--ws-text)] shrink-0 cursor-pointer">
            <input
              type="checkbox"
              checked={ed.autoSelectLayer}
              onChange={(e) => ed.setAutoSelectLayer(e.target.checked)}
              className="accent-sky-500 rounded-xs"
            />
            <span>Auto-Select</span>
          </label>
          <button
            type="button"
            className={chipBtn(ed.freeTransformActive)}
            onClick={() => ed.setFreeTransformActive(!ed.freeTransformActive)}
            disabled={!activeDoc}
          >
            <Maximize2 className="w-3 h-3" />
            <span>Transform</span>
          </button>
          {!isVertical && <Sep />}
          <button type="button" title="Align Left" aria-label="Align Left" className={iconBtn(false, !activeDoc)} onClick={() => ed.alignSelectedLayers('left')}>
            <AlignStartHorizontal className="w-3.5 h-3.5" />
          </button>
          <button type="button" title="Align Center Horizontal" aria-label="Align Center Horizontal" className={iconBtn(false, !activeDoc)} onClick={() => ed.alignSelectedLayers('center-h')}>
            <AlignCenterHorizontal className="w-3.5 h-3.5" />
          </button>
          <button type="button" title="Align Right" aria-label="Align Right" className={iconBtn(false, !activeDoc)} onClick={() => ed.alignSelectedLayers('right')}>
            <AlignEndHorizontal className="w-3.5 h-3.5" />
          </button>
          <button type="button" title="Align Top" aria-label="Align Top" className={iconBtn(false, !activeDoc)} onClick={() => ed.alignSelectedLayers('top')}>
            <AlignStartVertical className="w-3.5 h-3.5" />
          </button>
          <button type="button" title="Align Middle Vertical" aria-label="Align Middle Vertical" className={iconBtn(false, !activeDoc)} onClick={() => ed.alignSelectedLayers('center-v')}>
            <AlignCenterVertical className="w-3.5 h-3.5" />
          </button>
          <button type="button" title="Align Bottom" aria-label="Align Bottom" className={iconBtn(false, !activeDoc)} onClick={() => ed.alignSelectedLayers('bottom')}>
            <AlignEndVertical className="w-3.5 h-3.5" />
          </button>
          {!isVertical && <Sep />}
          <button type="button" title="Distribute Horizontally" className={iconBtn(false, !activeDoc)} onClick={() => ed.alignSelectedLayers('dist-h')}>
            <Columns2 className="w-3.5 h-3.5" />
          </button>
          <button type="button" title="Distribute Vertically" className={iconBtn(false, !activeDoc)} onClick={() => ed.alignSelectedLayers('dist-v')}>
            <Rows2 className="w-3.5 h-3.5" />
          </button>
          {activeTool === 'artboard' && (
            <>
              {!isVertical && <Sep />}
              <button type="button" className={chipBtn(false)} onClick={() => ed.addArtboard()} disabled={!activeDoc}>
                <span>+ New Artboard</span>
              </button>
            </>
          )}
        </>
      );
    }

    // SELECTION TOOLS
    if (SELECTION_TOOLS.has(activeTool)) {
      const modes: Array<{ id: typeof ed.selectionMode; label: string }> = [
        { id: 'new', label: 'New' },
        { id: 'add', label: 'Add' },
        { id: 'subtract', label: 'Sub' },
        { id: 'intersect', label: 'Int' },
      ];
      return (
        <>
          <div className="flex items-center gap-0.5 shrink-0">
            {modes.map((m) => (
              <button
                key={m.id}
                type="button"
                className={chipBtn(ed.selectionMode === m.id)}
                onClick={() => ed.setSelectionMode(m.id)}
              >
                {m.label}
              </button>
            ))}
          </div>
          {!isVertical && <Sep />}
          <CompactSlider
            label="Feather"
            value={ed.selectionFeather}
            min={0}
            max={60}
            unit="px"
            onChange={ed.setSelectionFeather}
          />
          {(activeTool === 'magic-wand' || activeTool === 'quick-selection' || activeTool === 'object-select') && (
            <>
              {!isVertical && <Sep />}
              <CompactSlider
                label="Tolerance"
                value={ed.toolTolerance}
                min={0}
                max={200}
                onChange={ed.setToolTolerance}
              />
              {activeTool === 'magic-wand' && (
                <label className="flex items-center gap-1 text-[11px] text-[var(--ws-text)] shrink-0 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={ed.wandContiguous}
                    onChange={(e) => ed.setWandContiguous(e.target.checked)}
                    className="accent-sky-500"
                  />
                  <span>Contiguous</span>
                </label>
              )}
            </>
          )}
          {!isVertical && <Sep />}
          <button
            type="button"
            className={chipBtn(false)}
            disabled={!activeDoc}
            onClick={() => void ed.performAiVisionSubjectMask()}
          >
            <Sparkles className="w-3 h-3" />
            <span>Select Subject</span>
          </button>
          <button
            type="button"
            className={chipBtn(false)}
            disabled={!activeDoc}
            onClick={() => ed.setSelectAndMaskModalOpen(true)}
          >
            <Scan className="w-3 h-3" />
            <span>Select &amp; Mask…</span>
          </button>
          {ed.selection && (
            <>
              <button type="button" className={chipBtn(false)} onClick={() => ed.invertActiveSelection()}>
                <span>Invert</span>
              </button>
              <button type="button" className={chipBtn(false)} onClick={() => ed.setSelection(null)}>
                <span>Deselect</span>
              </button>
            </>
          )}
        </>
      );
    }

    // CROP / PERSPECTIVE CROP
    if (activeTool === 'crop' || activeTool === 'perspective-crop') {
      const ratios: Array<{ id: typeof ed.cropAspectRatio; label: string }> = [
        { id: 'free', label: 'Free' },
        { id: '1:1', label: '1:1' },
        { id: '4:5', label: '4:5' },
        { id: '3:4', label: '3:4' },
        { id: '16:9', label: '16:9' },
      ];
      return (
        <>
          <span className="text-[11px] text-[var(--ws-muted)] shrink-0">Ratio:</span>
          <div className="flex items-center gap-0.5 shrink-0">
            {ratios.map((r) => (
              <button
                key={r.id}
                type="button"
                className={chipBtn(ed.cropAspectRatio === r.id)}
                onClick={() => ed.setCropAspectRatio(r.id)}
              >
                {r.label}
              </button>
            ))}
          </div>
          {!isVertical && <Sep />}
          <CompactSlider
            label="Straighten"
            value={activeDoc?.transform?.straighten ?? 0}
            min={-45}
            max={45}
            step={0.5}
            unit="°"
            onChange={(val) => ed.updateTransform({ straighten: val })}
          />
          {!isVertical && <Sep />}
          <button
            type="button"
            className={chipBtn(false)}
            disabled={!activeDoc}
            onClick={() => ed.applyCropRect(null)}
          >
            <RotateCcw className="w-3 h-3" />
            <span>Reset Crop</span>
          </button>
          <button
            type="button"
            className={chipBtn(false)}
            disabled={!activeDoc}
            onClick={() => void ed.runAutoCropAnalysis()}
          >
            <Sparkles className="w-3 h-3" />
            <span>Auto Crop</span>
          </button>
        </>
      );
    }

    // BRUSH / ERASER / HEALING / CLONE / RETOUCH / DODGE-BURN-SPONGE
    if (BRUSH_TOOLS.has(activeTool)) {
      return (
        <>
          {activeTool === 'dodge-burn' && (
            <>
              <div className="flex items-center gap-0.5 shrink-0">
                {(['dodge', 'burn', 'sponge'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    className={chipBtn(ed.dodgeBurnMode === m)}
                    onClick={() => ed.setDodgeBurnMode(m)}
                  >
                    {m === 'dodge' ? 'Dodge' : m === 'burn' ? 'Burn' : 'Sponge'}
                  </button>
                ))}
              </div>
              {!isVertical && <Sep />}
            </>
          )}
          <CompactSlider label="Size" value={ed.brushSize} min={1} max={300} unit="px" onChange={ed.setBrushSize} />
          <CompactSlider
            label="Hard"
            value={Math.round(ed.brushHardness * 100)}
            min={0}
            max={100}
            unit="%"
            onChange={(v) => ed.setBrushHardness(v / 100)}
          />
          <CompactSlider
            label={activeTool === 'dodge-burn' ? 'Exp' : 'Opacity'}
            value={Math.round(ed.brushOpacity * 100)}
            min={5}
            max={100}
            unit="%"
            onChange={(v) => ed.setBrushOpacity(v / 100)}
          />
          <CompactSlider
            label="Flow"
            value={Math.round(ed.brushFlow * 100)}
            min={5}
            max={100}
            unit="%"
            onChange={(v) => ed.setBrushFlow(v / 100)}
          />
          {(activeTool === 'brush' || activeTool === 'pencil') && (
            <>
              {!isVertical && <Sep />}
              <select
                aria-label="Brush Blend Mode"
                value={ed.brushBlendMode}
                onChange={(e) => ed.setBrushBlendMode(e.target.value as BlendMode)}
                className="h-6 px-1.5 rounded-xs border border-[var(--ws-border)] bg-[var(--ws-surface)] text-[11px] text-[var(--ws-text)] shrink-0 focus:outline-none focus:border-sky-500"
              >
                {BLEND_MODE_OPTIONS.map((bm) => (
                  <option key={bm.value} value={bm.value}>
                    {bm.label}
                  </option>
                ))}
              </select>
              <CompactSlider
                label="Smooth"
                value={Math.round(ed.brushSmoothing * 100)}
                min={0}
                max={100}
                unit="%"
                widthClass="w-12"
                onChange={(v) => ed.setBrushSmoothing(v / 100)}
              />
              <label className="flex items-center gap-1 text-[11px] text-[var(--ws-muted)] shrink-0">
                <span>Sym:</span>
                <select
                  aria-label="Brush Symmetry"
                  value={ed.brushSymmetryCount}
                  onChange={(e) => ed.setBrushSymmetryCount(Number(e.target.value))}
                  className="h-6 px-1 rounded-xs border border-[var(--ws-border)] bg-[var(--ws-surface)] text-[11px] text-[var(--ws-text)]"
                >
                  <option value={1}>Off</option>
                  <option value={2}>2×</option>
                  <option value={4}>4×</option>
                  <option value={6}>6×</option>
                  <option value={8}>8×</option>
                </select>
              </label>
            </>
          )}
          {(activeTool === 'clone-stamp' || activeTool === 'healing-brush') && (
            <>
              {!isVertical && <Sep />}
              <button
                type="button"
                className={chipBtn(ed.clonePickMode)}
                onClick={() => ed.setClonePickMode(!ed.clonePickMode)}
              >
                <Crosshair className="w-3 h-3" />
                <span>Pick Source</span>
              </button>
              <label className="flex items-center gap-1 text-[11px] text-[var(--ws-text)] shrink-0 cursor-pointer">
                <input type="checkbox" checked={ed.cloneAligned} onChange={(e) => ed.setCloneAligned(e.target.checked)} className="accent-sky-500" />
                <span>Aligned</span>
              </label>
              <label className="flex items-center gap-1 text-[11px] text-[var(--ws-text)] shrink-0 cursor-pointer">
                <input type="checkbox" checked={ed.cloneSampleAllLayers} onChange={(e) => ed.setCloneSampleAllLayers(e.target.checked)} className="accent-sky-500" />
                <span>All Layers</span>
              </label>
              <button type="button" title="Toggle Clone Overlay" className={iconBtn(ed.cloneShowOverlay)} onClick={() => ed.setCloneShowOverlay(!ed.cloneShowOverlay)}>
                <Eye className="w-3.5 h-3.5" />
              </button>
            </>
          )}
          {activeTool === 'pattern-stamp' && (
            <>
              {!isVertical && <Sep />}
              <select
                aria-label="Pattern Preset"
                value={ed.patternPreset}
                onChange={(e) => ed.setPatternPreset(e.target.value as PatternStampPreset)}
                className="h-6 px-1.5 rounded-xs border border-[var(--ws-border)] bg-[var(--ws-surface)] text-[11px] text-[var(--ws-text)]"
              >
                <option value="crosshatch">Crosshatch</option>
                <option value="checker">Checker</option>
                <option value="stripes">Stripes</option>
                <option value="dots">Dots</option>
                <option value="grid">Grid</option>
                <option value="carbon">Carbon</option>
              </select>
              <CompactSlider label="Scale" value={ed.patternScale} min={4} max={96} unit="px" widthClass="w-12" onChange={ed.setPatternScale} />
            </>
          )}
          {(activeTool === 'magic-eraser' || activeTool === 'background-eraser') && (
            <>
              {!isVertical && <Sep />}
              <CompactSlider label="Tol" value={ed.toolTolerance} min={0} max={200} onChange={ed.setToolTolerance} widthClass="w-12" />
            </>
          )}
        </>
      );
    }

    // GRADIENT / PAINT BUCKET / PATTERN DROP
    if (activeTool === 'gradient' || activeTool === 'paint-bucket' || activeTool === 'pattern-drop') {
      if (activeTool === 'gradient') {
        return (
          <>
            <div className="flex items-center gap-0.5 shrink-0">
              {(['linear', 'radial', 'angle', 'reflected', 'diamond'] as const).map((g) => (
                <button key={g} type="button" className={chipBtn(ed.gradientType === g)} onClick={() => ed.setGradientType(g)}>
                  {g[0].toUpperCase() + g.slice(1)}
                </button>
              ))}
            </div>
            {!isVertical && <Sep />}
            <select
              aria-label="Gradient Color Mode"
              value={ed.gradientColorMode}
              onChange={(e) => ed.setGradientColorMode(e.target.value as GradientColorMode)}
              className="h-6 px-1.5 rounded-xs border border-[var(--ws-border)] bg-[var(--ws-surface)] text-[11px] text-[var(--ws-text)]"
            >
              <option value="fg-transparent">FG → Transparent</option>
              <option value="fg-bg">FG → BG</option>
              <option value="bw">Black → White</option>
            </select>
            <CompactSlider
              label="Opacity"
              value={Math.round(ed.brushOpacity * 100)}
              min={5}
              max={100}
              unit="%"
              onChange={(v) => ed.setBrushOpacity(v / 100)}
            />
          </>
        );
      }
      return (
        <>
          <CompactSlider label="Tolerance" value={ed.toolTolerance} min={0} max={200} onChange={ed.setToolTolerance} />
          <label className="flex items-center gap-1 text-[11px] text-[var(--ws-text)] shrink-0 cursor-pointer">
            <input type="checkbox" checked={ed.wandContiguous} onChange={(e) => ed.setWandContiguous(e.target.checked)} className="accent-sky-500" />
            <span>Contiguous</span>
          </label>
          <label className="flex items-center gap-1 text-[11px] text-[var(--ws-text)] shrink-0 cursor-pointer">
            <input type="checkbox" checked={ed.bucketSampleAllLayers} onChange={(e) => ed.setBucketSampleAllLayers(e.target.checked)} className="accent-sky-500" />
            <span>All Layers</span>
          </label>
          <CompactSlider
            label="Opacity"
            value={Math.round(ed.brushOpacity * 100)}
            min={5}
            max={100}
            unit="%"
            onChange={(v) => ed.setBrushOpacity(v / 100)}
          />
        </>
      );
    }

    // EYEDROPPER / COLOR SAMPLER
    if (activeTool === 'eyedropper' || activeTool === 'color-sampler') {
      return (
        <>
          <label className="flex items-center gap-1.5 text-[11px] text-[var(--ws-muted)] shrink-0">
            <span>Sample:</span>
            <select
              aria-label="Eyedropper Sample Size"
              value={ed.eyedropperSampleSize}
              onChange={(e) => ed.setEyedropperSampleSize(e.target.value as typeof ed.eyedropperSampleSize)}
              className="h-6 px-1.5 rounded-xs border border-[var(--ws-border)] bg-[var(--ws-surface)] text-[11px] text-[var(--ws-text)]"
            >
              <option value="point">Point Sample</option>
              <option value="3x3">3×3 Average</option>
              <option value="5x5">5×5 Average</option>
              <option value="11x11">11×11 Average</option>
              <option value="31x31">31×31 Average</option>
              <option value="51x51">51×51 Average</option>
              <option value="101x101">101×101 Average</option>
            </select>
          </label>
          {!isVertical && <Sep />}
          <div className="flex items-center gap-1.5 text-[11px] shrink-0">
            <span className="w-4 h-4 rounded-xs border border-white/30" style={{ backgroundColor: ed.sampledColor }} />
            <span className="font-mono-nums text-[var(--ws-text)]">{ed.sampledColor.toUpperCase()}</span>
          </div>
          {ed.colorSamplerProbes.length > 0 && (
            <button type="button" className={chipBtn(false)} onClick={() => ed.setColorSamplerProbes([])}>
              <Trash2 className="w-3 h-3" />
              <span>Clear ({ed.colorSamplerProbes.length})</span>
            </button>
          )}
        </>
      );
    }

    // PEN / ANCHOR TOOLS
    if (PEN_TOOLS.has(activeTool) || activeTool === 'path-select' || activeTool === 'direct-select') {
      return (
        <>
          <div className="flex items-center gap-0.5 shrink-0">
            <button type="button" className={chipBtn(ed.penToolMode === 'path')} onClick={() => ed.setPenToolMode('path')}>
              Path
            </button>
            <button type="button" className={chipBtn(ed.penToolMode === 'shape')} onClick={() => ed.setPenToolMode('shape')}>
              Shape
            </button>
          </div>
          {selectedLayer?.type === 'shape' && (
            <>
              {!isVertical && <Sep />}
              <button
                type="button"
                className={chipBtn(false)}
                onClick={() => ed.convertShapeToEditableVertices(selectedLayer.id)}
              >
                <span>Edit Vertices</span>
              </button>
            </>
          )}
          {!isVertical && (
            <>
              <Sep />
              <span className="text-[11px] text-[var(--ws-muted)] whitespace-nowrap">
                Click to add anchors · Drag for Bezier handles
              </span>
            </>
          )}
        </>
      );
    }

    // SHAPE TOOL
    if (activeTool === 'shape') {
      const kinds: Array<{ id: typeof ed.shapeKindChoice; label: string }> = [
        { id: 'rectangle', label: 'Rect' },
        { id: 'rounded', label: 'Round' },
        { id: 'circle', label: 'Ellipse' },
        { id: 'triangle', label: 'Triangle' },
        { id: 'polygon', label: 'Polygon' },
        { id: 'line', label: 'Line' },
        { id: 'badge', label: 'Badge' },
      ];
      return (
        <>
          <div className="flex items-center gap-0.5 shrink-0">
            {kinds.map((k) => (
              <button key={k.id} type="button" className={chipBtn(ed.shapeKindChoice === k.id)} onClick={() => ed.setShapeKindChoice(k.id)}>
                {k.label}
              </button>
            ))}
          </div>
          {!isVertical && <Sep />}
          <label className="flex items-center gap-1 text-[11px] text-[var(--ws-muted)] shrink-0">
            <span>Fill:</span>
            <input
              type="color"
              aria-label="Shape Fill Color"
              value={ed.brushColor}
              onChange={(e) => ed.setBrushColor(e.target.value)}
              className="w-5 h-5 rounded-xs border border-[var(--ws-border)] cursor-pointer bg-transparent p-0"
            />
          </label>
          {selectedLayer?.type === 'shape' && (
            <button type="button" className={chipBtn(false)} onClick={() => ed.convertShapeToEditableVertices(selectedLayer.id)}>
              <span>Convert to Path</span>
            </button>
          )}
        </>
      );
    }

    // TYPE TOOLS
    if (activeTool === 'text' || activeTool === 'vertical-text' || activeTool === 'text-mask' || activeTool === 'vertical-text-mask') {
      return (
        <>
          <button
            type="button"
            className={chipBtn(false)}
            disabled={!activeDoc}
            onClick={() =>
              ed.addLayer('text', {
                name: 'Text Layer',
                textContent: 'Type Text',
                textColor: ed.brushColor,
              })
            }
          >
            <Type className="w-3 h-3" />
            <span>New Text Layer</span>
          </button>
          {selectedLayer?.type === 'text' && (
            <>
              {!isVertical && <Sep />}
              <CompactSlider
                label="Size"
                value={selectedLayer.fontSize ?? 48}
                min={8}
                max={240}
                unit="px"
                onChange={(val) => ed.updateLayerProps(selectedLayer.id, { fontSize: val }, false)}
              />
              <label className="flex items-center gap-1 text-[11px] text-[var(--ws-muted)] shrink-0">
                <span>Color:</span>
                <input
                  type="color"
                  aria-label="Text Color"
                  value={selectedLayer.textColor ?? '#ffffff'}
                  onChange={(e) => ed.updateLayerProps(selectedLayer.id, { textColor: e.target.value }, true)}
                  className="w-5 h-5 rounded-xs border border-[var(--ws-border)] cursor-pointer bg-transparent p-0"
                />
              </label>
            </>
          )}
        </>
      );
    }

    // SLICE / SLICE SELECT / FRAME TOOLS
    if (activeTool === 'slice' || activeTool === 'slice-select' || activeTool === 'frame') {
      return (
        <>
          <button
            type="button"
            className={chipBtn(false)}
            disabled={!activeDoc}
            onClick={() => ed.setShowGrid(!ed.showGrid)}
          >
            <span>{ed.showGrid ? 'Hide Grid' : 'Show Grid'}</span>
          </button>
          <button
            type="button"
            className={chipBtn(false)}
            disabled={!activeDoc}
            onClick={() => ed.setExportModalOpen(true)}
          >
            <span>Export Slices…</span>
          </button>
          {activeTool === 'frame' && (
            <button
              type="button"
              className={chipBtn(false)}
              disabled={!activeDoc}
              onClick={() =>
                ed.addLayer('shape', {
                  name: 'Placeholder Frame',
                  shapeKind: 'rectangle',
                  width: 0.4,
                  height: 0.4,
                  fillColor: '#3f3f46',
                })
              }
            >
              <span>+ Add Frame</span>
            </button>
          )}
          {!isVertical && (
            <>
              <Sep />
              <span className="text-[11px] text-[var(--ws-muted)] whitespace-nowrap">
                {activeTool === 'frame' ? 'Drag to place clipping frame' : 'Drag to define export slice bounds'}
              </span>
            </>
          )}
        </>
      );
    }

    // RULER / NOTE / COUNT TOOLS
    if (activeTool === 'ruler' || activeTool === 'note' || activeTool === 'count') {
      return (
        <>
          <label className="flex items-center gap-1.5 text-[11px] text-[var(--ws-muted)] shrink-0">
            <span>Units:</span>
            <select
              aria-label="Document Measurement Unit"
              value={activeDoc?.displayUnit ?? 'px'}
              onChange={(e) => ed.setActiveDocumentUnit(e.target.value as 'px' | 'mm' | 'cm' | 'in' | 'pt')}
              className="h-6 px-1.5 rounded-xs border border-[var(--ws-border)] bg-[var(--ws-surface)] text-[11px] text-[var(--ws-text)]"
            >
              <option value="px">px</option>
              <option value="mm">mm</option>
              <option value="cm">cm</option>
              <option value="in">in</option>
              <option value="pt">pt</option>
            </select>
          </label>
          {!isVertical && <Sep />}
          <button
            type="button"
            className={chipBtn(ed.showRulers)}
            onClick={() => ed.setShowRulers(!ed.showRulers)}
          >
            <span>Rulers</span>
          </button>
          <button
            type="button"
            className={chipBtn(ed.snapToGuides)}
            onClick={() => ed.setSnapToGuides(!ed.snapToGuides)}
          >
            <span>Snap</span>
          </button>
          {activeTool === 'note' && (
            <button
              type="button"
              className={chipBtn(false)}
              onClick={() => ed.setRightPanelTab('notes')}
            >
              <span>Open Notes Panel</span>
            </button>
          )}
          {!isVertical && (
            <>
              <Sep />
              <span className="text-[11px] text-[var(--ws-muted)] whitespace-nowrap">
                {activeTool === 'ruler'
                  ? 'Drag on canvas to measure distance & angle'
                  : activeTool === 'note'
                    ? 'Click canvas to attach review pin'
                    : 'Click canvas to add numbered marker'}
              </span>
            </>
          )}
        </>
      );
    }

    // ROTATE VIEW TOOL
    if (activeTool === 'rotate-view') {
      return (
        <>
          <CompactSlider
            label="Angle"
            value={activeDoc?.transform?.straighten ?? 0}
            min={-45}
            max={45}
            step={0.5}
            unit="°"
            onChange={(val) => ed.updateTransform({ straighten: val })}
          />
          {!isVertical && <Sep />}
          <button
            type="button"
            className={chipBtn(false)}
            disabled={!activeDoc}
            onClick={() =>
              ed.updateTransform(
                { rotation90: ((((activeDoc?.transform?.rotation90 ?? 0) - 90 + 360) % 360) as 0 | 90 | 180 | 270) },
                'Rotate -90°'
              )
            }
          >
            <span>-90°</span>
          </button>
          <button
            type="button"
            className={chipBtn(false)}
            disabled={!activeDoc}
            onClick={() =>
              ed.updateTransform(
                { rotation90: ((((activeDoc?.transform?.rotation90 ?? 0) + 90) % 360) as 0 | 90 | 180 | 270) },
                'Rotate +90°'
              )
            }
          >
            <span>+90°</span>
          </button>
          <button
            type="button"
            className={chipBtn(false)}
            disabled={!activeDoc}
            onClick={() => ed.updateTransform({ straighten: 0, rotation90: 0 }, 'Reset View Angle')}
          >
            <RotateCcw className="w-3 h-3" />
            <span>Reset View</span>
          </button>
        </>
      );
    }

    // NAVIGATION (ZOOM / HAND)
    return (
      <>
        <button type="button" className={iconBtn(false, !activeDoc)} title="Zoom Out" onClick={() => ed.setZoom(Math.max(0.1, Number((ed.zoom / 1.25).toFixed(2))))}>
          <ZoomOut className="w-3.5 h-3.5" />
        </button>
        <span className="text-[11px] font-mono-nums text-[var(--ws-text)] w-12 text-center shrink-0">
          {Math.round(ed.zoom * 100)}%
        </span>
        <button type="button" className={iconBtn(false, !activeDoc)} title="Zoom In" onClick={() => ed.setZoom(Math.min(8, Number((ed.zoom * 1.25).toFixed(2))))}>
          <ZoomIn className="w-3.5 h-3.5" />
        </button>
        {!isVertical && <Sep />}
        <button type="button" className={chipBtn(false)} disabled={!activeDoc} onClick={() => { ed.setZoom(1); ed.setPan({ x: 0, y: 0 }); }}>
          <Maximize2 className="w-3 h-3" />
          <span>Fit Screen</span>
        </button>
        <button type="button" className={chipBtn(false)} disabled={!activeDoc} onClick={() => ed.setZoom(1)}>
          <Minimize2 className="w-3 h-3" />
          <span>100%</span>
        </button>
        <button type="button" className={chipBtn(false)} disabled={!activeDoc} onClick={() => ed.updateTransform({ straighten: 0, rotation90: 0 }, 'Reset View Rotation')}>
          <FlipHorizontal2 className="w-3 h-3" />
          <span>Reset Angle</span>
        </button>
        {!isVertical && (
          <>
            <Sep />
            <span className="text-[11px] text-[var(--ws-muted)] whitespace-nowrap">
              Press mouse wheel anytime to Pan
            </span>
          </>
        )}
      </>
    );
  };

  return (
    <div
      className={`flex items-center gap-1.5 px-1.5 min-w-0 ${
        isVertical ? 'flex-col py-1.5' : 'flex-row h-7 flex-nowrap'
      }`}
    >
      <div
        className={`flex items-center gap-1.5 shrink-0 ${
          isVertical ? 'pb-1 border-b border-[var(--ws-border)] w-full justify-center' : 'pr-2 border-r border-[var(--ws-border)] h-5'
        }`}
        title={activeLabel}
      >
        <ActiveIcon className="w-3.5 h-3.5 text-sky-400 shrink-0" />
        {!isVertical && (
          <span className="text-[11px] font-medium text-[var(--ws-text)] whitespace-nowrap hidden sm:inline">
            {activeLabel}
          </span>
        )}
      </div>
      <div className={`flex items-center gap-1.5 min-w-0 ${isVertical ? 'flex-col' : 'flex-row flex-nowrap'}`}>
        {renderControls()}
      </div>
    </div>
  );
};
