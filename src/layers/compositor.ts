import { combineParameters, DEFAULT_TRANSFORM } from '../preset-engine/engine';
import { applyPixelPipelineAsync } from '../preset-engine/workerClient';
import {
  ArtboardItem,
  BlendIfConfig,
  BlendMode,
  ChannelVisibility,
  ColorBitDepth,
  CropRect,
  LayerEffects,
  LayerItem,
  PresetDefinition,
  PresetParameters,
  ProofProfile,
  SoftProofIntent,
  TransformParams,
  VectorPathItem,
} from '../types/editor';
import { traceBezierVerticesToContext } from '../services/vertexGeometry';
import { renderFillGeneratorRgba } from './layerEngine';
import { loadImageElement } from '../services/samplePhotos';
import { warpPerspectiveCanvas } from '../services/pixelTools';
import {
  applyIccColorProfileToPixels,
  computeGamutWarningOverlayBuffer,
} from '../services/proFormats';
import {
  applyAmHalftoneScreenBuffer,
  applyCustomIccProfileToBuffer,
  applyFloatLinearGradingBuffer,
  applySoftProofIntentAndBpc,
  computeTacHeatmapOverlayBuffer,
  isolateCmykPlateBuffer,
} from '../services/colorManagement';
import {
  isBlendIfActive,
  isNativeCanvas2dBlendMode,
  toCanvas2dBlendMode,
} from '../services/blendEngine';
import { applyMeshWarpBuffer, isMeshWarpIdentity } from '../services/warpEngine';
import { compositeLayerPairGpu } from '../preset-engine/gpuCompositor';
import {
  applySmartFiltersInWorkerAsync,
  compositeTileBatchAsync,
} from './compositorWorkerClient';

export { compositeTileBatchAsync };

export interface RenderOptions {
  originalDataUrl: string;
  width: number;
  height: number;
  activePreset: PresetDefinition | null;
  presetIntensity: number;
  manualAdjustments: Partial<PresetParameters>;
  layers: LayerItem[];
  crop: CropRect | null;
  transform?: TransformParams;
  maxPreviewDim?: number;
  applyEdits?: boolean; // false = render original before comparison
  channelVisibility?: ChannelVisibility;
  proofProfile?: ProofProfile;
  softProofIntent?: SoftProofIntent;
  blackPointCompensation?: boolean;
  showGamutWarning?: boolean;
  showTacWarning?: boolean;
  customIccProfile?: {
    gridSize: number;
    lut3dData: number[] | null;
    matrix3x3: number[] | null;
  } | null;
  savedPaths?: VectorPathItem[];
  artboards?: ArtboardItem[];
  docWidth?: number;
  docHeight?: number;
  bitDepth?: ColorBitDepth;
  cancelSignal?: { cancelled: boolean };
}

// Checkout/return scratch canvas pool so concurrent async renders stay isolated without GC thrash
const scratchCanvasPool: HTMLCanvasElement[] = [];
const MAX_SCRATCH_POOL = 12;

function acquireScratchCanvas(w: number, h: number): HTMLCanvasElement {
  const idx = scratchCanvasPool.findIndex((c) => c.width === w && c.height === h);
  const canvas =
    idx >= 0
      ? scratchCanvasPool.splice(idx, 1)[0]
      : scratchCanvasPool.length > 0
        ? scratchCanvasPool.pop()!
        : document.createElement('canvas');
  if (canvas.width !== w) canvas.width = w;
  if (canvas.height !== h) canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (ctx) ctx.clearRect(0, 0, w, h);
  return canvas;
}

function releaseScratchCanvas(canvas: HTMLCanvasElement | null | undefined): void {
  if (!canvas) return;
  if (scratchCanvasPool.length >= MAX_SCRATCH_POOL) {
    scratchCanvasPool.shift();
  }
  scratchCanvasPool.push(canvas);
}

// Lightweight offscreen LRU cache for graded base/image layers so text/brush/overlay edits stay snappy
const gradedLayerCache = new Map<string, ImageData>();
const MAX_GRADED_CACHE = 12;

function setGradedCache(key: string, data: ImageData) {
  if (gradedLayerCache.has(key)) gradedLayerCache.delete(key);
  gradedLayerCache.set(key, data);
  if (gradedLayerCache.size > MAX_GRADED_CACHE) {
    const oldest = gradedLayerCache.keys().next().value;
    if (oldest) gradedLayerCache.delete(oldest);
  }
}

// Incremental lower-layer stack cache so top overlay/text/stroke edits skip re-blending static bottom layers
const compositePrefixCache = new Map<string, ImageData>();
const MAX_PREFIX_CACHE = 8;

function setCompositePrefixCache(key: string, data: ImageData) {
  if (compositePrefixCache.has(key)) compositePrefixCache.delete(key);
  compositePrefixCache.set(key, data);
  if (compositePrefixCache.size > MAX_PREFIX_CACHE) {
    const oldest = compositePrefixCache.keys().next().value;
    if (oldest) compositePrefixCache.delete(oldest);
  }
}

function buildLayerRenderSig(layer: LayerItem): string {
  return JSON.stringify({
    id: layer.id,
    type: layer.type,
    visible: layer.visible,
    opacity: layer.opacity,
    fillOpacity: layer.fillOpacity,
    blendMode: layer.blendMode,
    x: layer.x,
    y: layer.y,
    width: layer.width,
    height: layer.height,
    rotation: layer.rotation,
    skewX: layer.skewX,
    skewY: layer.skewY,
    clippingMask: layer.clippingMask,
    hasMask: layer.hasMask,
    maskEnabled: layer.maskEnabled,
    maskDensity: layer.maskDensity,
    maskFeather: layer.maskFeather,
    maskLen: layer.maskDataUrl?.length ?? 0,
    rasterLen: layer.rasterDataUrl?.length ?? 0,
    rasterHead: layer.rasterDataUrl?.slice(0, 32) ?? '',
    text: layer.textContent,
    fontSize: layer.fontSize,
    textColor: layer.textColor,
    baselineShift: layer.baselineShift,
    textWarpAmount: layer.textWarpAmount,
    textPathId: layer.textPathId,
    openTypeLigatures: layer.openTypeLigatures,
    stylisticSet: layer.stylisticSet,
    kerningPairs: layer.kerningPairs,
    shapeKind: layer.shapeKind,
    fillColor: layer.fillColor,
    shapeGradient: layer.shapeGradient,
    strokeColor: layer.strokeColor,
    strokeAlign: layer.strokeAlign,
    strokeProfile: layer.strokeProfile,
    compoundBooleanOp: layer.compoundBooleanOp,
    shapeVertices: layer.shapeVertices,
    shapeClosed: layer.shapeClosed,
    artboardId: layer.artboardId,
    blendIf: layer.blendIf,
    smartFilters: layer.smartFilters,
    filterMaskInverted: layer.filterMaskInverted,
    meshWarp: layer.meshWarp,
    effects: layer.effects,
    adj: layer.adjustmentParams,
  });
}

function isLayerEffectivelyVisible(layer: LayerItem, allLayers: LayerItem[]): boolean {
  if (!layer.visible) return false;
  if (!layer.parentId) return true;
  const parent = allLayers.find((l) => l.id === layer.parentId);
  return parent ? isLayerEffectivelyVisible(parent, allLayers) : true;
}

/**
 * Collects all layer IDs belonging to a target layer or group (including nested children).
 */
export function collectLayerSubtreeIds(targetLayerId: string, allLayers: LayerItem[]): Set<string> {
  const result = new Set<string>();
  const target = allLayers.find((l) => l.id === targetLayerId);
  if (!target) return result;
  result.add(target.id);

  if (target.type === 'group') {
    const queue = [target.id];
    while (queue.length > 0) {
      const parentId = queue.shift()!;
      for (const layer of allLayers) {
        if (layer.parentId === parentId && !result.has(layer.id)) {
          result.add(layer.id);
          if (layer.type === 'group') {
            queue.push(layer.id);
          }
        }
      }
    }
  }
  return result;
}

/**
 * Applies a raster layer mask onto layerCanvas with Mask Feather (px) and Mask Density (0..100%).
 */
export async function applyMaskToLayerCanvas(
  lCtx: CanvasRenderingContext2D,
  maskDataUrl: string,
  renderW: number,
  renderH: number,
  scale: number,
  maskDensity = 100,
  maskFeather = 0
): Promise<void> {
  const density = Math.max(0, Math.min(100, maskDensity));
  if (density <= 0) return;

  const maskImg = await loadImageElement(maskDataUrl);
  const featherPx = Math.max(0, Math.min(40, maskFeather)) * scale;

  if (density >= 99.5 && featherPx <= 0.25) {
    lCtx.globalCompositeOperation = 'destination-in';
    lCtx.drawImage(maskImg, 0, 0, renderW, renderH);
    lCtx.globalCompositeOperation = 'source-over';
    return;
  }

  const mCanvas = acquireScratchCanvas(renderW, renderH);
  try {
    const mCtx = mCanvas.getContext('2d', { willReadFrequently: true });
    if (!mCtx) return;

    if (featherPx > 0.25) {
      mCtx.filter = `blur(${featherPx.toFixed(1)}px)`;
    }
    mCtx.drawImage(maskImg, 0, 0, renderW, renderH);
    mCtx.filter = 'none';

    if (density < 99.5) {
      const dFactor = density / 100;
      const minAlpha = Math.round(255 * (1 - dFactor));
      const mData = mCtx.getImageData(0, 0, renderW, renderH);
      const md = mData.data;
      for (let i = 3; i < md.length; i += 4) {
        md[i] = Math.min(255, Math.round(minAlpha + md[i] * dFactor));
      }
      mCtx.putImageData(mData, 0, 0);
    }

    lCtx.globalCompositeOperation = 'destination-in';
    lCtx.drawImage(mCanvas, 0, 0);
    lCtx.globalCompositeOperation = 'source-over';
  } finally {
    releaseScratchCanvas(mCanvas);
  }
}

function renderShapeLayerToContext(
  lCtx: CanvasRenderingContext2D,
  layer: LayerItem,
  renderW: number,
  renderH: number,
  scale: number,
  drawRotated: (cx: number, cy: number, fn: () => void) => void
) {
  const sx = (layer.x ?? 0.2) * renderW;
  const sy = (layer.y ?? 0.2) * renderH;
  const sw = (layer.width ?? 0.3) * renderW;
  const sh = (layer.height ?? 0.2) * renderH;
  const strokeAlign = layer.strokeAlign ?? 'center';
  const baseStrokeW = Math.max(0, layer.strokeWidth ?? 2) * scale;

  drawRotated(sx + sw / 2, sy + sh / 2, () => {
    let fillStyle: string | CanvasGradient = layer.fillColor ?? 'rgba(245, 158, 11, 0.85)';
    if (layer.shapeGradient && layer.shapeGradient.type !== 'solid' && layer.shapeGradient.stops.length > 0) {
      const sortedStops = [...layer.shapeGradient.stops].sort((a, b) => a.offset - b.offset);
      const cx = sx + sw / 2;
      const cy = sy + sh / 2;
      let grad: CanvasGradient;
      if (layer.shapeGradient.type === 'radial') {
        const rad = Math.max(8, Math.hypot(sw, sh) * 0.52);
        grad = lCtx.createRadialGradient(cx, cy, 0, cx, cy, rad);
      } else {
        const ang = ((layer.shapeGradient.angleDeg ?? 90) * Math.PI) / 180;
        const dx = Math.cos(ang) * (sw * 0.5);
        const dy = Math.sin(ang) * (sh * 0.5);
        grad = lCtx.createLinearGradient(cx - dx, cy - dy, cx + dx, cy + dy);
      }
      for (const st of sortedStops) {
        grad.addColorStop(Math.max(0, Math.min(1, st.offset)), st.color);
      }
      fillStyle = grad;
    }

    lCtx.fillStyle = fillStyle;
    lCtx.strokeStyle = layer.strokeColor ?? '#ffffff';
    if (layer.shapeDashed) {
      lCtx.setLineDash([Math.max(4, 8 * scale), Math.max(3, 5 * scale)]);
    } else if (layer.strokeProfile === 'taper-ends') {
      lCtx.lineCap = 'round';
      lCtx.lineJoin = 'round';
    } else if (layer.strokeProfile === 'pressure') {
      lCtx.setLineDash([Math.max(6, 12 * scale), Math.max(1.5, 2.5 * scale), Math.max(2, 4 * scale), Math.max(1.5, 2.5 * scale)]);
      lCtx.lineCap = 'round';
    } else {
      lCtx.setLineDash([]);
    }

    const radiusRaw =
      layer.shapeCornerRadius ??
      (layer.shapeKind === 'rounded' || layer.shapeKind === 'badge' ? 18 : 0);
    const radius = Math.min(Math.max(0, radiusRaw * scale), Math.abs(sw) / 2, Math.abs(sh) / 2);

    const tracePath = () => {
      if (layer.shapeVertices && layer.shapeVertices.length >= 2) {
        const closed = layer.shapeClosed ?? layer.shapeKind !== 'line';
        traceBezierVerticesToContext(lCtx, layer.shapeVertices, closed, renderW, renderH);
        return;
      }
      lCtx.beginPath();
      if (layer.shapeKind === 'circle') {
        lCtx.ellipse(sx + sw / 2, sy + sh / 2, Math.abs(sw) / 2, Math.abs(sh) / 2, 0, 0, Math.PI * 2);
      } else if (layer.shapeKind === 'triangle') {
        lCtx.moveTo(sx + sw / 2, sy);
        lCtx.lineTo(sx + sw, sy + sh);
        lCtx.lineTo(sx, sy + sh);
        lCtx.closePath();
      } else if (layer.shapeKind === 'polygon') {
        const cx = sx + sw / 2;
        const cy = sy + sh / 2;
        const rx = Math.abs(sw) / 2;
        const ry = Math.abs(sh) / 2;
        const sides = 6;
        for (let s = 0; s < sides; s++) {
          const ang = (s * Math.PI * 2) / sides - Math.PI / 2;
          const px = cx + Math.cos(ang) * rx;
          const py = cy + Math.sin(ang) * ry;
          if (s === 0) lCtx.moveTo(px, py);
          else lCtx.lineTo(px, py);
        }
        lCtx.closePath();
      } else if (radius > 0.5) {
        lCtx.roundRect(sx, sy, sw, sh, radius);
      } else {
        lCtx.rect(sx, sy, sw, sh);
      }
    };

    const effectiveStrokeW =
      layer.strokeProfile === 'taper-ends' ? Math.max(1, baseStrokeW * 0.85) : baseStrokeW;

    if (layer.shapeKind === 'line' && !(layer.shapeVertices && layer.shapeVertices.length >= 2)) {
      lCtx.lineWidth = effectiveStrokeW;
      lCtx.beginPath();
      lCtx.moveTo(sx, sy);
      lCtx.lineTo(sx + sw, sy + sh);
      lCtx.stroke();
    } else if (layer.shapeVertices && layer.shapeVertices.length >= 2 && layer.shapeClosed === false) {
      lCtx.lineWidth = Math.max(1, effectiveStrokeW);
      tracePath();
      lCtx.stroke();
    } else if ((layer.strokeWidth ?? 0) > 0 && strokeAlign === 'outside') {
      lCtx.lineWidth = effectiveStrokeW * 2;
      tracePath();
      lCtx.stroke();
      tracePath();
      lCtx.fill();
    } else if ((layer.strokeWidth ?? 0) > 0 && strokeAlign === 'inside') {
      lCtx.save();
      tracePath();
      lCtx.fill();
      lCtx.clip();
      lCtx.lineWidth = effectiveStrokeW * 2;
      tracePath();
      lCtx.stroke();
      lCtx.restore();
    } else {
      lCtx.lineWidth = effectiveStrokeW;
      tracePath();
      lCtx.fill();
      if ((layer.strokeWidth ?? 0) > 0) lCtx.stroke();
    }
    lCtx.setLineDash([]);
  });
}

function sampleVectorPathPolyline(
  path: VectorPathItem,
  renderW: number,
  renderH: number
): Array<{ x: number; y: number; dist: number; angle: number }> {
  const pts = path.points;
  if (pts.length < 2) return [];
  const raw: Array<{ x: number; y: number }> = [];
  const segCount = path.closed ? pts.length : pts.length - 1;
  const stepsPerSeg = 20;

  for (let i = 0; i < segCount; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    const p0x = a.x * renderW;
    const p0y = a.y * renderH;
    const p3x = b.x * renderW;
    const p3y = b.y * renderH;
    const hasCubic = a.outX !== undefined || a.outY !== undefined || b.inX !== undefined || b.inY !== undefined;
    const p1x = (a.outX ?? a.x) * renderW;
    const p1y = (a.outY ?? a.y) * renderH;
    const p2x = (b.inX ?? b.x) * renderW;
    const p2y = (b.inY ?? b.y) * renderH;

    for (let s = 0; s < stepsPerSeg; s++) {
      const t = s / stepsPerSeg;
      if (hasCubic) {
        const mt = 1 - t;
        const x = mt ** 3 * p0x + 3 * mt ** 2 * t * p1x + 3 * mt * t ** 2 * p2x + t ** 3 * p3x;
        const y = mt ** 3 * p0y + 3 * mt ** 2 * t * p1y + 3 * mt * t ** 2 * p2y + t ** 3 * p3y;
        raw.push({ x, y });
      } else {
        raw.push({ x: p0x + (p3x - p0x) * t, y: p0y + (p3y - p0y) * t });
      }
    }
  }
  const last = pts[path.closed ? 0 : pts.length - 1];
  raw.push({ x: last.x * renderW, y: last.y * renderH });

  const out: Array<{ x: number; y: number; dist: number; angle: number }> = [];
  let acc = 0;
  for (let i = 0; i < raw.length; i++) {
    if (i > 0) {
      acc += Math.hypot(raw[i].x - raw[i - 1].x, raw[i].y - raw[i - 1].y);
    }
    const prev = raw[Math.max(0, i - 1)];
    const next = raw[Math.min(raw.length - 1, i + 1)];
    out.push({
      x: raw[i].x,
      y: raw[i].y,
      dist: acc,
      angle: Math.atan2(next.y - prev.y, next.x - prev.x),
    });
  }
  return out;
}

function renderTextLayerToContext(
  lCtx: CanvasRenderingContext2D,
  layer: LayerItem,
  renderW: number,
  renderH: number,
  scale: number,
  drawRotated: (cx: number, cy: number, fn: () => void) => void,
  savedPaths?: VectorPathItem[]
) {
  if (!layer.textContent) return;
  const tx = (layer.x ?? 0.5) * renderW;
  const ty = (layer.y ?? 0.5) * renderH;
  const fSize = Math.max(12, Math.round((layer.fontSize ?? 44) * scale));
  const weight =
    typeof layer.fontWeight === 'number'
      ? String(layer.fontWeight)
      : layer.fontWeight === 'normal'
        ? '500'
        : '700';
  const slantVal = layer.fontSlant ?? 0;
  const stylePrefix =
    Math.abs(slantVal) > 0.5
      ? `oblique ${Math.round(slantVal)}deg `
      : layer.fontStyle === 'italic'
        ? 'italic '
        : '';
  const widthPct = layer.fontWidth ?? 100;
  const stretchPrefix = widthPct !== 100 ? `${Math.max(50, Math.min(200, widthPct))}% ` : '';
  const isAllSmall = layer.stylisticSet === 'all-small';
  const rawContent =
    layer.textTransform === 'uppercase' || isAllSmall ? layer.textContent.toUpperCase() : layer.textContent;
  const lines = rawContent.split('\n');
  const lHeight = fSize * (layer.lineHeight ?? 1.2);
  const trackingPx = (layer.letterSpacing ?? 0) * scale;
  const align = layer.textAlign ?? 'center';
  const color = layer.textColor ?? '#ffffff';

  const strokeW = Math.max(0, layer.textStrokeWidth ?? 0) * scale;
  const strokeCol = layer.textStrokeColor ?? '#000000';
  const warpMode = layer.textWarp ?? 'none';
  const warpFactor = ((layer.textWarpAmount ?? 55) / 55);
  const baselineOffsetPx = -((layer.baselineShift ?? 0) * scale);
  const boundPath = layer.textPathId ? savedPaths?.find((p) => p.id === layer.textPathId) : undefined;
  const variantPrefix =
    layer.stylisticSet === 'small-caps' || isAllSmall ? 'small-caps ' : '';
  const effectiveFontSize = isAllSmall ? Math.max(10, Math.round(fSize * 0.86)) : fSize;
  const hasKerning = Boolean(layer.kerningPairs && Object.keys(layer.kerningPairs).length > 0);

  drawRotated(tx, ty, () => {
    lCtx.font = `${stylePrefix}${variantPrefix}${weight} ${stretchPrefix}${effectiveFontSize}px "${layer.fontFamily ?? 'Plus Jakarta Sans'}", sans-serif`;
    lCtx.fillStyle = color;
    lCtx.textAlign = Math.abs(trackingPx) > 0.2 || hasKerning || warpMode !== 'none' ? 'left' : align;
    lCtx.textBaseline = 'middle';
    if (!layer.effects?.dropShadow?.enabled) {
      lCtx.shadowColor = 'rgba(0,0,0,0.45)';
      lCtx.shadowBlur = 10 * scale;
    }

    const drawGlyphWithOptionalStroke = (glyph: string, gx: number, gy: number) => {
      if (strokeW > 0.2) {
        lCtx.save();
        lCtx.strokeStyle = strokeCol;
        lCtx.lineWidth = strokeW * 2;
        lCtx.lineJoin = 'round';
        lCtx.miterLimit = 2;
        lCtx.strokeText(glyph, gx, gy);
        lCtx.restore();
      }
      lCtx.fillText(glyph, gx, gy);
    };

    // Text-on-Path rendering along a Bezier/Polyline VectorPath
    if (boundPath && boundPath.points.length >= 2) {
      const poly = sampleVectorPathPolyline(boundPath, renderW, renderH);
      const totalPathLen = poly[poly.length - 1]?.dist ?? 0;
      if (poly.length >= 2 && totalPathLen > 1) {
        const glyphs = Array.from(rawContent.replace(/\n/g, ' '));
        const widths = glyphs.map((g) => lCtx.measureText(g).width);
        const totalTextW =
          widths.reduce((a, b) => a + b, 0) + Math.max(0, glyphs.length - 1) * trackingPx;
        let distCursor =
          align === 'center'
            ? Math.max(0, (totalPathLen - totalTextW) * 0.5)
            : align === 'right'
              ? Math.max(0, totalPathLen - totalTextW)
              : 0;

        for (let gi = 0; gi < glyphs.length; gi++) {
          const gw = widths[gi];
          const targetD = Math.min(totalPathLen, Math.max(0, distCursor + gw * 0.5));
          let segIdx = 0;
          while (segIdx < poly.length - 2 && poly[segIdx + 1].dist < targetD) {
            segIdx++;
          }
          const pA = poly[segIdx];
          const pB = poly[Math.min(poly.length - 1, segIdx + 1)];
          const segLen = Math.max(0.001, pB.dist - pA.dist);
          const frac = Math.max(0, Math.min(1, (targetD - pA.dist) / segLen));
          const px = pA.x + (pB.x - pA.x) * frac;
          const py = pA.y + (pB.y - pA.y) * frac;

          lCtx.save();
          lCtx.textAlign = 'center';
          lCtx.translate(px, py);
          lCtx.rotate(pA.angle);
          drawGlyphWithOptionalStroke(glyphs[gi], 0, 0);
          lCtx.restore();
          distCursor += gw + trackingPx;
        }
        lCtx.shadowBlur = 0;
        return;
      }
    }

    const totalH = (lines.length - 1) * lHeight;
    lines.forEach((line, idx) => {
      const ly = ty - totalH / 2 + idx * lHeight + baselineOffsetPx;
      let measuredLineW = lCtx.measureText(line).width;

      if (warpMode !== 'none' && line.length > 0) {
        const glyphs = Array.from(line);
        const widths = glyphs.map((g) => lCtx.measureText(g).width);
        const totalTrackW =
          widths.reduce((acc, w) => acc + w, 0) + Math.max(0, glyphs.length - 1) * trackingPx;
        measuredLineW = totalTrackW;
        let cursorOffset = 0;

        for (let gi = 0; gi < glyphs.length; gi++) {
          const gw = widths[gi];
          const centerOffset = cursorOffset + gw / 2 - totalTrackW / 2;
          const norm = totalTrackW > 1 ? centerOffset / (totalTrackW / 2) : 0; // -1..+1

          let gx = tx + centerOffset;
          let gy = ly;
          let rot = 0;

          if (warpMode === 'arc') {
            const radius = Math.max(fSize * 2.2, totalTrackW * 0.85) / Math.max(0.25, Math.abs(warpFactor));
            const theta = (centerOffset / radius) * Math.sign(warpFactor || 1);
            gx = tx + Math.sin(theta) * radius;
            gy = ly + (radius - Math.cos(theta) * radius) * 0.72 * Math.sign(warpFactor || 1) - fSize * 0.35;
            rot = theta * 0.85;
          } else if (warpMode === 'wave') {
            const amp = fSize * 0.38 * warpFactor;
            gy = ly + Math.sin(norm * Math.PI) * amp;
            rot = Math.cos(norm * Math.PI) * 0.22 * warpFactor;
          } else if (warpMode === 'flag') {
            const amp = fSize * 0.44 * warpFactor;
            gy = ly + Math.sin(norm * Math.PI * 1.35) * amp;
            rot = Math.cos(norm * Math.PI * 1.35) * 0.26 * warpFactor;
          }

          lCtx.save();
          lCtx.textAlign = 'center';
          lCtx.translate(gx, gy);
          if (Math.abs(rot) > 0.002) lCtx.rotate(rot);
          drawGlyphWithOptionalStroke(glyphs[gi], 0, 0);
          lCtx.restore();

          cursorOffset += gw + trackingPx;
        }
        return;
      }

      if ((Math.abs(trackingPx) > 0.2 || hasKerning) && line.length > 0) {
        const glyphs = Array.from(line);
        let totalTrackW = 0;
        for (let gi = 0; gi < glyphs.length; gi++) {
          totalTrackW += lCtx.measureText(glyphs[gi]).width;
          if (gi < glyphs.length - 1) {
            const pairKey = `${glyphs[gi]}${glyphs[gi + 1]}`;
            const kernPx = (layer.kerningPairs?.[pairKey] ?? 0) * scale;
            totalTrackW += trackingPx + kernPx;
          }
        }
        measuredLineW = totalTrackW;
        let cursorX =
          align === 'center' ? tx - totalTrackW / 2 : align === 'right' ? tx - totalTrackW : tx;
        for (let gi = 0; gi < glyphs.length; gi++) {
          const glyph = glyphs[gi];
          drawGlyphWithOptionalStroke(glyph, cursorX, ly);
          const pairKey = gi < glyphs.length - 1 ? `${glyph}${glyphs[gi + 1]}` : '';
          const kernPx = pairKey ? (layer.kerningPairs?.[pairKey] ?? 0) * scale : 0;
          cursorX += lCtx.measureText(glyph).width + trackingPx + kernPx;
        }
      } else {
        drawGlyphWithOptionalStroke(line, tx, ly);
      }

      if (layer.textDecoration === 'underline' && line.length > 0) {
        const startX =
          align === 'center' ? tx - measuredLineW / 2 : align === 'right' ? tx - measuredLineW : tx;
        const underY = ly + fSize * 0.44;
        lCtx.save();
        lCtx.shadowBlur = 0;
        lCtx.strokeStyle = color;
        lCtx.lineWidth = Math.max(1.5, fSize * 0.065);
        lCtx.beginPath();
        lCtx.moveTo(startX, underY);
        lCtx.lineTo(startX + measuredLineW, underY);
        lCtx.stroke();
        lCtx.restore();
      }
    });

    lCtx.shadowBlur = 0;
  });
}


/**
 * Off-main-thread smart-filter + warp pipeline backed by `compositor.worker.ts`
 * (falling back transparently to CPU when Web Workers are unavailable).
 */
export async function applyLayerSmartFiltersOffMainThread(
  layerCanvas: HTMLCanvasElement,
  layer: LayerItem,
  renderW: number,
  renderH: number
): Promise<'offscreen-worker' | 'cpu' | 'skipped'> {
  const hasFilters = Boolean(layer.smartFilters?.some((f) => f.enabled && f.amount > 0));
  const hasMesh = Boolean(layer.meshWarp && !isMeshWarpIdentity(layer.meshWarp));
  if (!hasFilters && !hasMesh) return 'skipped';

  const ctx = layerCanvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return 'skipped';
  const imgData = ctx.getImageData(0, 0, renderW, renderH);
  let buf: Uint8ClampedArray = new Uint8ClampedArray(imgData.data);
  let backend: 'offscreen-worker' | 'cpu' = 'cpu';

  if (hasFilters && layer.smartFilters) {
    const res = await applySmartFiltersInWorkerAsync(buf, renderW, renderH, layer.smartFilters);
    backend = res.backend;
    const filtered = res.buffer;
    if (layer.filterMaskInverted) {
      const cx = renderW * 0.5;
      const cy = renderH * 0.5;
      const maxR = Math.max(1, Math.hypot(cx, cy) * 0.65);
      for (let y = 0; y < renderH; y++) {
        for (let x = 0; x < renderW; x++) {
          const p = (y * renderW + x) * 4;
          const dist = Math.hypot(x - cx, y - cy);
          const edgeBlend = Math.min(1, Math.max(0, (dist - maxR * 0.35) / (maxR * 0.65)));
          buf[p] = Math.round(buf[p] * (1 - edgeBlend) + filtered[p] * edgeBlend);
          buf[p + 1] = Math.round(buf[p + 1] * (1 - edgeBlend) + filtered[p + 1] * edgeBlend);
          buf[p + 2] = Math.round(buf[p + 2] * (1 - edgeBlend) + filtered[p + 2] * edgeBlend);
        }
      }
    } else {
      buf = filtered;
    }
  }
  if (hasMesh && layer.meshWarp) {
    buf = applyMeshWarpBuffer(buf, renderW, renderH, layer.meshWarp);
  }
  ctx.putImageData(new ImageData(new Uint8ClampedArray(buf), renderW, renderH), 0, 0);
  return backend;
}

async function blendLayerCanvasOntoWorkCanvasAsync(
  workCtx: CanvasRenderingContext2D,
  topCanvas: HTMLCanvasElement,
  renderW: number,
  renderH: number,
  blendMode: BlendMode,
  opacity01: number,
  blendIf?: BlendIfConfig
): Promise<void> {
  const alpha = Math.max(0, Math.min(1, opacity01));
  if (alpha <= 0.0005) return;

  if (isNativeCanvas2dBlendMode(blendMode) && !isBlendIfActive(blendIf)) {
    workCtx.save();
    workCtx.globalAlpha = alpha;
    workCtx.globalCompositeOperation = toCanvas2dBlendMode(blendMode);
    workCtx.drawImage(topCanvas, 0, 0);
    workCtx.restore();
    return;
  }

  const topCtx = topCanvas.getContext('2d', { willReadFrequently: true });
  if (!topCtx) {
    workCtx.save();
    workCtx.globalAlpha = alpha;
    workCtx.globalCompositeOperation = toCanvas2dBlendMode(blendMode);
    workCtx.drawImage(topCanvas, 0, 0);
    workCtx.restore();
    return;
  }

  const bottomData = workCtx.getImageData(0, 0, renderW, renderH);
  const topData = topCtx.getImageData(0, 0, renderW, renderH);

  // Use off-main-thread batched strip tiles for larger non-native / Blend-If composites
  if (renderW * renderH >= 256 * 256) {
    const stripHeight = Math.max(64, Math.ceil(renderH / 4));
    const jobs = [];
    for (let y = 0; y < renderH; y += stripHeight) {
      const h = Math.min(stripHeight, renderH - y);
      const startByte = y * renderW * 4;
      const endByte = (y + h) * renderW * 4;
      jobs.push({
        id: `${y}-${h}`,
        baseRgba: bottomData.data.subarray(startByte, endByte),
        topRgba: topData.data.subarray(startByte, endByte),
        width: renderW,
        height: h,
        blendMode,
        opacity01: alpha,
        blendIf,
      });
    }
    const batch = await compositeTileBatchAsync(jobs);
    const out = new Uint8ClampedArray(bottomData.data.length);
    for (let i = 0; i < batch.results.length; i++) {
      const y = i * stripHeight;
      out.set(batch.results[i].buffer, y * renderW * 4);
    }
    workCtx.putImageData(new ImageData(out, renderW, renderH), 0, 0);
    return;
  }

  const { pixels: blended } = compositeLayerPairGpu({
    baseRgba: bottomData.data,
    topRgba: topData.data,
    width: renderW,
    height: renderH,
    blendMode,
    opacity: alpha * 100,
    blendIf,
  });
  workCtx.putImageData(new ImageData(new Uint8ClampedArray(blended), renderW, renderH), 0, 0);
}

function applyProofProfileToPixels(d: Uint8ClampedArray, profile: ProofProfile) {
  applyIccColorProfileToPixels(d, profile);
}

/**
 * Renders the full multi-layer, non-destructive PHOTO MASTER document onto a target canvas
 */
export async function renderDocumentToCanvas(
  targetCanvas: HTMLCanvasElement,
  options: RenderOptions
): Promise<void> {
  const {
    originalDataUrl,
    width,
    height,
    activePreset,
    presetIntensity,
    manualAdjustments,
    layers,
    crop,
    transform,
    maxPreviewDim = 1400,
    applyEdits = true,
    channelVisibility,
    proofProfile = 'srgb',
    showGamutWarning = false,
    savedPaths,
    cancelSignal,
  } = options;

  if (cancelSignal?.cancelled) return;

  const scale =
    Math.max(width, height) > maxPreviewDim ? maxPreviewDim / Math.max(width, height) : 1;
  const renderW = Math.max(1, Math.round(width * scale));
  const renderH = Math.max(1, Math.round(height * scale));

  const workCanvas = acquireScratchCanvas(renderW, renderH);
  const trackedCanvases: HTMLCanvasElement[] = [workCanvas];
  try {
    const workCtx = workCanvas.getContext('2d', { willReadFrequently: true });
    if (!workCtx) return;

    const baseImg = await loadImageElement(originalDataUrl);
    if (cancelSignal?.cancelled) return;

    if (!applyEdits) {
      workCtx.clearRect(0, 0, renderW, renderH);
      workCtx.drawImage(baseImg, 0, 0, renderW, renderH);
      blitWithCrop(workCanvas, targetCanvas, crop, renderW, renderH, transform);
      return;
    }

    // Document-level preset + manual adjustments applied to base/image layers
    const baseEffectiveParams = combineParameters(
      activePreset?.parameters,
      presetIntensity,
      manualAdjustments
    );
    const baseParamsSig = JSON.stringify(baseEffectiveParams);

    // Render layers bottom-to-top, reusing longest cached lower-stack prefix snapshot when available
    const ordered = [...layers].reverse();
    const prefixSigs: string[] = [];
    let runningSig = `${originalDataUrl.slice(0, 48)}:${originalDataUrl.length}:${renderW}x${renderH}:${baseParamsSig}`;
    for (const l of ordered) {
      runningSig += `|${buildLayerRenderSig(l)}`;
      prefixSigs.push(runningSig);
    }

    let startIndex = 0;
    let previousBaseCanvas: HTMLCanvasElement | null = null;
    for (let idx = ordered.length - 1; idx >= 0; idx--) {
      const snap = compositePrefixCache.get(prefixSigs[idx]);
      if (snap && snap.width === renderW && snap.height === renderH) {
        workCtx.putImageData(snap, 0, 0);
        startIndex = idx + 1;
        previousBaseCanvas = workCanvas;
        break;
      }
    }

    for (let idx = startIndex; idx < ordered.length; idx++) {
      const layer = ordered[idx];
      if (cancelSignal?.cancelled) return;
      if (layer.type === 'group') continue;
      if (!isLayerEffectivelyVisible(layer, layers)) {
        continue;
      }

      // Non-destructive Adjustment Layer evaluated strictly at its Z-index over the stack below!
      if (layer.type === 'adjustment') {
        if (!layer.adjustmentParams || Object.keys(layer.adjustmentParams).length === 0) continue;
        const adjParams = combineParameters(undefined, 100, layer.adjustmentParams);
        const adjCanvas = acquireScratchCanvas(renderW, renderH);
        try {
          const aCtx = adjCanvas.getContext('2d', { willReadFrequently: true });
          if (!aCtx) continue;

          const srcCanvas = layer.clippingMask && previousBaseCanvas ? previousBaseCanvas : workCanvas;
          aCtx.drawImage(srcCanvas, 0, 0);
          const srcData = aCtx.getImageData(0, 0, renderW, renderH);
          const graded = await applyPixelPipelineAsync(srcData.data, renderW, renderH, adjParams, cancelSignal);
          if (cancelSignal?.cancelled) return;
          aCtx.putImageData(new ImageData(new Uint8ClampedArray(graded), renderW, renderH), 0, 0);

          if (layer.hasMask && layer.maskEnabled !== false && layer.maskDataUrl) {
            await applyMaskToLayerCanvas(
              aCtx,
              layer.maskDataUrl,
              renderW,
              renderH,
              scale,
              layer.maskDensity ?? 100,
              layer.maskFeather ?? 0
            );
            if (cancelSignal?.cancelled) return;
          }

          if (layer.clippingMask && previousBaseCanvas) {
            aCtx.globalCompositeOperation = 'destination-in';
            aCtx.drawImage(previousBaseCanvas, 0, 0);
            aCtx.globalCompositeOperation = 'source-over';
          }

          const layerAlpha = Math.max(0, Math.min(1, layer.opacity / 100));
          if (
            !layer.clippingMask &&
            !(layer.hasMask && layer.maskEnabled !== false && layer.maskDataUrl) &&
            !isBlendIfActive(layer.blendIf) &&
            layerAlpha >= 0.995 &&
            layer.blendMode === 'source-over'
          ) {
            workCtx.clearRect(0, 0, renderW, renderH);
            workCtx.drawImage(adjCanvas, 0, 0);
          } else {
            await blendLayerCanvasOntoWorkCanvasAsync(
              workCtx,
              adjCanvas,
              renderW,
              renderH,
              layer.blendMode,
              layerAlpha,
              layer.blendIf
            );
          }
        } finally {
          releaseScratchCanvas(adjCanvas);
        }
        continue;
      }

      const layerCanvas = acquireScratchCanvas(renderW, renderH);
      trackedCanvases.push(layerCanvas);
      const lCtx = layerCanvas.getContext('2d', { willReadFrequently: true });
      if (!lCtx) continue;

      const rotRad = ((layer.rotation ?? 0) * Math.PI) / 180;
      const skewXRad = ((layer.skewX ?? 0) * Math.PI) / 180;
      const skewYRad = ((layer.skewY ?? 0) * Math.PI) / 180;
      const hasSkew = Math.abs(skewXRad) > 0.001 || Math.abs(skewYRad) > 0.001;
      const drawRotated = (cx: number, cy: number, fn: () => void) => {
        if (Math.abs(rotRad) > 0.001 || hasSkew) {
          lCtx.save();
          lCtx.translate(cx, cy);
          if (Math.abs(rotRad) > 0.001) lCtx.rotate(rotRad);
          if (hasSkew) lCtx.transform(1, Math.tan(skewYRad), Math.tan(skewXRad), 1, 0, 0);
          lCtx.translate(-cx, -cy);
          fn();
          lCtx.restore();
        } else {
          fn();
        }
      };

      if (layer.type === 'image') {
        const srcAsset = layer.rasterDataUrl || originalDataUrl;
        const cacheKey = `${srcAsset.slice(0, 48)}:${srcAsset.length}:${renderW}x${renderH}:${layer.x ?? 0}:${layer.y ?? 0}:${layer.width ?? 1}:${layer.height ?? 1}:${layer.rotation ?? 0}:${layer.skewX ?? 0}:${layer.skewY ?? 0}:${baseParamsSig}`;
        const cached = gradedLayerCache.get(cacheKey);
        if (cached && cached.width === renderW && cached.height === renderH) {
          lCtx.putImageData(cached, 0, 0);
        } else {
          const img = layer.rasterDataUrl ? await loadImageElement(layer.rasterDataUrl) : baseImg;
          if (cancelSignal?.cancelled) return;
          const lx = (layer.x ?? 0) * renderW;
          const ly = (layer.y ?? 0) * renderH;
          const lw = (layer.width ?? 1) * renderW;
          const lh = (layer.height ?? 1) * renderH;
          drawRotated(lx + lw / 2, ly + lh / 2, () => {
            lCtx.drawImage(img, lx, ly, lw, lh);
          });
          const imgData = lCtx.getImageData(0, 0, renderW, renderH);
          const processed = await applyPixelPipelineAsync(imgData.data, renderW, renderH, baseEffectiveParams, cancelSignal);
          if (cancelSignal?.cancelled) return;
          const gradedImageData = new ImageData(new Uint8ClampedArray(processed), renderW, renderH);
          setGradedCache(cacheKey, gradedImageData);
          lCtx.putImageData(gradedImageData, 0, 0);
        }
      } else if (layer.type === 'paint' && layer.rasterDataUrl) {
        const paintImg = await loadImageElement(layer.rasterDataUrl);
        if (cancelSignal?.cancelled) return;
        const px = (layer.x ?? 0) * renderW;
        const py = (layer.y ?? 0) * renderH;
        const pw = (layer.width ?? 1) * renderW;
        const ph = (layer.height ?? 1) * renderH;
        drawRotated(px + pw / 2, py + ph / 2, () => {
          lCtx.drawImage(paintImg, px, py, pw, ph);
        });
      } else if (layer.type === 'shape') {
        // Check if this shape begins a live Compound Vector Boolean group with subsequent shapes
        const nextLayer = ordered[idx + 1];
        const hasBooleanFollowers =
          nextLayer &&
          isLayerEffectivelyVisible(nextLayer, layers) &&
          nextLayer.type === 'shape' &&
          Boolean(nextLayer.compoundBooleanOp);

        if (hasBooleanFollowers) {
          renderShapeLayerToContext(lCtx, layer, renderW, renderH, scale, drawRotated);
          let endIdx = idx;
          while (endIdx + 1 < ordered.length) {
            const candidate = ordered[endIdx + 1];
            if (
              !isLayerEffectivelyVisible(candidate, layers) ||
              candidate.type !== 'shape' ||
              !candidate.compoundBooleanOp
            ) {
              break;
            }
            const opCanvas = acquireScratchCanvas(renderW, renderH);
            try {
              const opCtx = opCanvas.getContext('2d');
              if (opCtx) {
                const cRot = ((candidate.rotation ?? 0) * Math.PI) / 180;
                const cDraw = (cx: number, cy: number, fn: () => void) => {
                  if (Math.abs(cRot) > 0.001) {
                    opCtx.save();
                    opCtx.translate(cx, cy);
                    opCtx.rotate(cRot);
                    opCtx.translate(-cx, -cy);
                    fn();
                    opCtx.restore();
                  } else {
                    fn();
                  }
                };
                renderShapeLayerToContext(opCtx, candidate, renderW, renderH, scale, cDraw);
                const compOp: GlobalCompositeOperation =
                  candidate.compoundBooleanOp === 'subtract'
                    ? 'destination-out'
                    : candidate.compoundBooleanOp === 'intersect'
                      ? 'destination-in'
                      : candidate.compoundBooleanOp === 'exclude'
                        ? 'xor'
                        : 'source-over';
                lCtx.save();
                lCtx.globalCompositeOperation = compOp;
                lCtx.drawImage(opCanvas, 0, 0);
                lCtx.restore();
              }
            } finally {
              releaseScratchCanvas(opCanvas);
            }
            endIdx++;
          }
          idx = endIdx;
        } else {
          renderShapeLayerToContext(lCtx, layer, renderW, renderH, scale, drawRotated);
        }
      } else if (layer.type === 'text' && layer.textContent) {
        renderTextLayerToContext(lCtx, layer, renderW, renderH, scale, drawRotated, savedPaths);
      } else if (layer.fillGenerator) {
        const fgBuf = renderFillGeneratorRgba(layer.fillGenerator, renderW, renderH);
        const fgImg = lCtx.createImageData(renderW, renderH);
        fgImg.data.set(fgBuf);
        lCtx.putImageData(fgImg, 0, 0);
      }

      // Apply sharp zoom-independent Vector Mask path clipping when linked
      if (layer.vectorMaskPathId && savedPaths?.length) {
        const vPath = savedPaths.find((p) => p.id === layer.vectorMaskPathId);
        if (vPath && vPath.points.length >= 2) {
          const vmTmp = acquireScratchCanvas(renderW, renderH);
          try {
            const vmCtx = vmTmp.getContext('2d');
            if (vmCtx) {
              vmCtx.beginPath();
              vmCtx.moveTo(vPath.points[0].x * renderW, vPath.points[0].y * renderH);
              for (let pi = 1; pi < vPath.points.length; pi++) {
                const prev = vPath.points[pi - 1];
                const curr = vPath.points[pi];
                vmCtx.bezierCurveTo(
                  (prev.outX ?? prev.x) * renderW,
                  (prev.outY ?? prev.y) * renderH,
                  (curr.inX ?? curr.x) * renderW,
                  (curr.inY ?? curr.y) * renderH,
                  curr.x * renderW,
                  curr.y * renderH
                );
              }
              if (vPath.closed) vmCtx.closePath();
              vmCtx.fillStyle = '#ffffff';
              vmCtx.fill();
              lCtx.save();
              lCtx.globalCompositeOperation = 'destination-in';
              lCtx.drawImage(vmTmp, 0, 0);
              lCtx.restore();
            }
          } finally {
            releaseScratchCanvas(vmTmp);
          }
        }
      }

      // Apply non-destructive Smart Filters & Envelope Mesh Warp (worker-backed when available)
      await applyLayerSmartFiltersOffMainThread(layerCanvas, layer, renderW, renderH);

      // Apply optional Artboard child clipping bounds
      if (layer.artboardId && options.artboards?.length) {
        const ab = options.artboards.find((a) => a.id === layer.artboardId);
        if (ab && ab.clipChildren) {
          const docW = Math.max(1, options.docWidth ?? width);
          const docH = Math.max(1, options.docHeight ?? height);
          const ax = (ab.x / docW) * renderW;
          const ay = (ab.y / docH) * renderH;
          const aw = (ab.width / docW) * renderW;
          const ah = (ab.height / docH) * renderH;
          const clipTmp = acquireScratchCanvas(renderW, renderH);
          try {
            const cCtx = clipTmp.getContext('2d');
            if (cCtx) {
              cCtx.drawImage(layerCanvas, 0, 0);
              lCtx.clearRect(0, 0, renderW, renderH);
              lCtx.save();
              lCtx.beginPath();
              lCtx.rect(ax, ay, aw, ah);
              lCtx.clip();
              lCtx.drawImage(clipTmp, 0, 0);
              lCtx.restore();
            }
          } finally {
            releaseScratchCanvas(clipTmp);
          }
        }
      }

      // Apply layer mask if enabled (honoring Density & Feather)
      if (layer.hasMask && layer.maskEnabled !== false && layer.maskDataUrl) {
        await applyMaskToLayerCanvas(
          lCtx,
          layer.maskDataUrl,
          renderW,
          renderH,
          scale,
          layer.maskDensity ?? 100,
          layer.maskFeather ?? 0
        );
        if (cancelSignal?.cancelled) return;
      }

      // Apply clipping mask against underlying non-clipped layer if enabled
      if (layer.clippingMask && previousBaseCanvas) {
        lCtx.globalCompositeOperation = 'destination-in';
        lCtx.drawImage(previousBaseCanvas, 0, 0);
        lCtx.globalCompositeOperation = 'source-over';
      } else {
        previousBaseCanvas = layerCanvas;
      }

      // Apply Layer Effects (fx) + Fill Opacity
      const styledCanvas = applyLayerEffectsToCanvas(layerCanvas, layer.effects, layer.fillOpacity ?? 100, scale);

      await blendLayerCanvasOntoWorkCanvasAsync(
        workCtx,
        styledCanvas,
        renderW,
        renderH,
        layer.blendMode,
        layer.opacity / 100,
        layer.blendIf
      );
      if (styledCanvas !== layerCanvas) {
        releaseScratchCanvas(styledCanvas);
      }

      // Snapshot bottom prefix when editing multi-layer documents so top edits avoid re-rendering lower layers
      if (idx === ordered.length - 2 && ordered.length >= 2) {
        try {
          setCompositePrefixCache(prefixSigs[idx], workCtx.getImageData(0, 0, renderW, renderH));
        } catch {
          // ignore readback errors in constrained environments
        }
      }
    }

    if (cancelSignal?.cancelled) return;

    // Apply True 16/32-bit Float Linear Dithered Pass OR Channel Visibility OR Soft Proof OR CMYK Gamut/TAC Warning
    const needsBitDepthFloatPass = (options.bitDepth ?? 8) >= 16;
    const needsChannelMask =
      channelVisibility &&
      (!channelVisibility.r ||
        !channelVisibility.g ||
        !channelVisibility.b ||
        (channelVisibility.cmykPlate && channelVisibility.cmykPlate !== 'all') ||
        (channelVisibility.halftoneLpi ?? 0) > 0);
    const needsProof = proofProfile && proofProfile !== 'srgb';
    const hasCustomIcc = Boolean(options.customIccProfile);

    if (needsBitDepthFloatPass || needsChannelMask || needsProof || showGamutWarning || options.showTacWarning || hasCustomIcc) {
      const imgData = workCtx.getImageData(0, 0, renderW, renderH);
      let d = imgData.data;

      if (needsBitDepthFloatPass) {
        const floatOut = applyFloatLinearGradingBuffer(d, renderW, renderH, {
          bitDepth: options.bitDepth ?? 16,
          highlightCompress: options.bitDepth === 32 ? 0.14 : 0.06,
        });
        d.set(floatOut);
      }

      if (showGamutWarning) {
        const { buffer: gamutOverlay } = computeGamutWarningOverlayBuffer(d, renderW, renderH);
        for (let i = 0; i < d.length; i += 4) {
          const ga = gamutOverlay[i + 3];
          if (ga > 0) {
            const alpha = (ga / 255) * 0.78;
            d[i] = Math.round(d[i] * (1 - alpha) + gamutOverlay[i] * alpha);
            d[i + 1] = Math.round(d[i + 1] * (1 - alpha) + gamutOverlay[i + 1] * alpha);
            d[i + 2] = Math.round(d[i + 2] * (1 - alpha) + gamutOverlay[i + 2] * alpha);
          }
        }
      }

      if (options.showTacWarning) {
        const { overlay: tacOverlay } = computeTacHeatmapOverlayBuffer(d, 280);
        for (let i = 0; i < d.length; i += 4) {
          const ta = tacOverlay[i + 3];
          if (ta > 0) {
            const alpha = (ta / 255) * 0.76;
            d[i] = Math.round(d[i] * (1 - alpha) + tacOverlay[i] * alpha);
            d[i + 1] = Math.round(d[i + 1] * (1 - alpha) + tacOverlay[i + 1] * alpha);
            d[i + 2] = Math.round(d[i + 2] * (1 - alpha) + tacOverlay[i + 2] * alpha);
          }
        }
      }

      if (hasCustomIcc && options.customIccProfile) {
        applyCustomIccProfileToBuffer(d, options.customIccProfile);
      } else if (needsProof) {
        applyProofProfileToPixels(d, proofProfile);
        applySoftProofIntentAndBpc(
          d,
          proofProfile,
          options.softProofIntent ?? 'relative-colorimetric',
          options.blackPointCompensation ?? true
        );
      }

      if (needsChannelMask && channelVisibility) {
        if (!channelVisibility.r || !channelVisibility.g || !channelVisibility.b) {
          const onlyR = channelVisibility.r && !channelVisibility.g && !channelVisibility.b;
          const onlyG = !channelVisibility.r && channelVisibility.g && !channelVisibility.b;
          const onlyB = !channelVisibility.r && !channelVisibility.g && channelVisibility.b;

          for (let i = 0; i < d.length; i += 4) {
            if (onlyR) {
              d[i + 1] = d[i];
              d[i + 2] = d[i];
            } else if (onlyG) {
              d[i] = d[i + 1];
              d[i + 2] = d[i + 1];
            } else if (onlyB) {
              d[i] = d[i + 2];
              d[i + 1] = d[i + 2];
            } else {
              if (!channelVisibility.r) d[i] = 0;
              if (!channelVisibility.g) d[i + 1] = 0;
              if (!channelVisibility.b) d[i + 2] = 0;
            }
          }
        }
        if (channelVisibility.cmykPlate && channelVisibility.cmykPlate !== 'all') {
          isolateCmykPlateBuffer(d, channelVisibility.cmykPlate);
        }
        if ((channelVisibility.halftoneLpi ?? 0) > 0) {
          applyAmHalftoneScreenBuffer(d, renderW, renderH, channelVisibility.halftoneLpi);
        }
      }
      workCtx.putImageData(imgData, 0, 0);
    }

    blitWithCrop(workCanvas, targetCanvas, crop, renderW, renderH, transform);
  } finally {
    for (const c of trackedCanvases) {
      releaseScratchCanvas(c);
    }
  }
}

export function applyLayerEffectsToCanvas(
  sourceCanvas: HTMLCanvasElement,
  effects: LayerEffects | undefined,
  fillOpacity = 100,
  scale = 1
): HTMLCanvasElement {
  const hasAnyEffect =
    effects?.dropShadow?.enabled ||
    effects?.innerShadow?.enabled ||
    effects?.outerGlow?.enabled ||
    effects?.innerGlow?.enabled ||
    effects?.bevelEmboss?.enabled ||
    effects?.stroke?.enabled ||
    effects?.colorOverlay?.enabled ||
    effects?.gradientOverlay?.enabled ||
    effects?.patternOverlay?.enabled;

  if (!hasAnyEffect && fillOpacity >= 99) {
    return sourceCanvas;
  }

  const w = sourceCanvas.width;
  const h = sourceCanvas.height;
  const out = acquireScratchCanvas(w, h);
  const ctx = out.getContext('2d');
  if (!ctx) {
    releaseScratchCanvas(out);
    return sourceCanvas;
  }

  const globalRad = (((effects?.globalLightAngle ?? 120) * Math.PI) / 180);
  const gx = Math.cos(globalRad);
  const gy = Math.sin(globalRad);
  const fillScale = Math.max(0, Math.min(1, fillOpacity / 100));

  // 1. Drop Shadow (outside layer; unaffected by Fill %)
  if (effects?.dropShadow?.enabled) {
    const ds = effects.dropShadow;
    const dist = Math.hypot(ds.offsetX, ds.offsetY);
    const ox = ds.useGlobalLight ? gx * dist : ds.offsetX;
    const oy = ds.useGlobalLight ? gy * dist : ds.offsetY;
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, ds.opacity / 100));
    ctx.shadowColor = ds.color || 'rgba(0,0,0,0.65)';
    ctx.shadowBlur = Math.max(0, ds.blur * scale);
    ctx.shadowOffsetX = ox * scale;
    ctx.shadowOffsetY = oy * scale;
    ctx.drawImage(sourceCanvas, 0, 0);
    ctx.restore();
  }

  // 2. Outer Glow (outside layer; unaffected by Fill %)
  if (effects?.outerGlow?.enabled) {
    const og = effects.outerGlow;
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, og.opacity / 100));
    ctx.shadowColor = og.color || '#fbbf24';
    ctx.shadowBlur = Math.max(2, og.blur * scale);
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 0;
    ctx.drawImage(sourceCanvas, 0, 0);
    ctx.restore();
  }

  // 3. Layer Stroke (8-direction radial silhouette expansion; unaffected by Fill %)
  if (effects?.stroke?.enabled && effects.stroke.width > 0) {
    const st = effects.stroke;
    const sw = Math.max(1, Math.round(st.width * scale));
    const tint = acquireScratchCanvas(w, h);
    try {
      const tCtx = tint.getContext('2d');
      if (tCtx) {
        tCtx.drawImage(sourceCanvas, 0, 0);
        tCtx.globalCompositeOperation = 'source-in';
        tCtx.fillStyle = st.color || '#ffffff';
        tCtx.fillRect(0, 0, w, h);
        ctx.save();
        ctx.globalAlpha = Math.max(0, Math.min(1, (st.opacity ?? 100) / 100));
        const dirs = 8;
        for (let i = 0; i < dirs; i++) {
          const ang = (i * Math.PI * 2) / dirs;
          ctx.drawImage(tint, Math.cos(ang) * sw, Math.sin(ang) * sw);
        }
        ctx.restore();
      }
    } finally {
      releaseScratchCanvas(tint);
    }
  }

  // 4. Main Layer Interior scaled by Fill % (keeps outer styles visible for glass/watermark effects)
  ctx.save();
  ctx.globalAlpha = fillScale;
  ctx.drawImage(sourceCanvas, 0, 0);

  // 5. Color Overlay clipped to interior alpha
  if (effects?.colorOverlay?.enabled) {
    const co = effects.colorOverlay;
    const ov = acquireScratchCanvas(w, h);
    try {
      const oCtx = ov.getContext('2d');
      if (oCtx) {
        oCtx.drawImage(sourceCanvas, 0, 0);
        oCtx.globalCompositeOperation = 'source-in';
        oCtx.fillStyle = co.color || '#f59e0b';
        oCtx.fillRect(0, 0, w, h);
        ctx.globalAlpha = Math.max(0, Math.min(1, (co.opacity / 100) * fillScale));
        ctx.drawImage(ov, 0, 0);
      }
    } finally {
      releaseScratchCanvas(ov);
    }
  }

  // 6. Gradient Overlay clipped to interior alpha
  if (effects?.gradientOverlay?.enabled) {
    const go = effects.gradientOverlay;
    const ov = acquireScratchCanvas(w, h);
    try {
      const oCtx = ov.getContext('2d');
      if (oCtx) {
        oCtx.drawImage(sourceCanvas, 0, 0);
        oCtx.globalCompositeOperation = 'source-in';
        const ang = ((go.angleDeg ?? 90) * Math.PI) / 180;
        const grad = oCtx.createLinearGradient(
          w * 0.5 - Math.cos(ang) * w * 0.5,
          h * 0.5 - Math.sin(ang) * h * 0.5,
          w * 0.5 + Math.cos(ang) * w * 0.5,
          h * 0.5 + Math.sin(ang) * h * 0.5
        );
        const stops = go.stops?.length
          ? go.stops
          : [
              { offset: 0, color: '#38bdf8' },
              { offset: 1, color: '#6366f1' },
            ];
        for (const s of stops) grad.addColorStop(Math.max(0, Math.min(1, s.offset)), s.color);
        oCtx.fillStyle = grad;
        oCtx.fillRect(0, 0, w, h);
        ctx.globalAlpha = Math.max(0, Math.min(1, (go.opacity / 100) * fillScale));
        ctx.drawImage(ov, 0, 0);
      }
    } finally {
      releaseScratchCanvas(ov);
    }
  }

  // 7. Pattern Overlay clipped to interior alpha
  if (effects?.patternOverlay?.enabled) {
    const po = effects.patternOverlay;
    const ov = acquireScratchCanvas(w, h);
    try {
      const oCtx = ov.getContext('2d');
      if (oCtx) {
        const patBuf = renderFillGeneratorRgba(
          { kind: 'pattern', patternKind: po.patternKind, scale: po.scale, color: '#ffffff' },
          w,
          h
        );
        const img = oCtx.createImageData(w, h);
        img.data.set(patBuf);
        oCtx.putImageData(img, 0, 0);
        oCtx.globalCompositeOperation = 'destination-in';
        oCtx.drawImage(sourceCanvas, 0, 0);
        ctx.globalAlpha = Math.max(0, Math.min(1, (po.opacity / 100) * fillScale));
        ctx.drawImage(ov, 0, 0);
      }
    } finally {
      releaseScratchCanvas(ov);
    }
  }

  // 8. Inner Shadow (clipped inside source silhouette)
  if (effects?.innerShadow?.enabled) {
    const is = effects.innerShadow;
    const dist = Math.hypot(is.offsetX, is.offsetY);
    const ox = is.useGlobalLight ? gx * dist : is.offsetX;
    const oy = is.useGlobalLight ? gy * dist : is.offsetY;
    const ov = acquireScratchCanvas(w, h);
    try {
      const oCtx = ov.getContext('2d');
      if (oCtx) {
        oCtx.fillStyle = is.color || '#000000';
        oCtx.fillRect(0, 0, w, h);
        oCtx.globalCompositeOperation = 'destination-out';
        oCtx.drawImage(sourceCanvas, ox * scale, oy * scale);
        oCtx.globalCompositeOperation = 'destination-in';
        oCtx.drawImage(sourceCanvas, 0, 0);
        ctx.globalAlpha = Math.max(0, Math.min(1, is.opacity / 100));
        ctx.drawImage(ov, 0, 0);
      }
    } finally {
      releaseScratchCanvas(ov);
    }
  }

  // 9. Inner Glow (clipped soft edge glow inside silhouette)
  if (effects?.innerGlow?.enabled) {
    const ig = effects.innerGlow;
    const ov = acquireScratchCanvas(w, h);
    try {
      const oCtx = ov.getContext('2d');
      if (oCtx) {
        oCtx.save();
        oCtx.shadowColor = ig.color || '#fde68a';
        oCtx.shadowBlur = Math.max(2, ig.blur * scale);
        oCtx.fillStyle = ig.color || '#fde68a';
        oCtx.fillRect(0, 0, w, h);
        oCtx.globalCompositeOperation = 'destination-out';
        oCtx.drawImage(sourceCanvas, 0, 0);
        oCtx.restore();
        oCtx.globalCompositeOperation = 'destination-in';
        oCtx.drawImage(sourceCanvas, 0, 0);
        ctx.globalAlpha = Math.max(0, Math.min(1, ig.opacity / 100));
        ctx.drawImage(ov, 0, 0);
      }
    } finally {
      releaseScratchCanvas(ov);
    }
  }

  // 10. Bevel & Emboss (dual highlight/shadow rim driven by Global Light)
  if (effects?.bevelEmboss?.enabled) {
    const bv = effects.bevelEmboss;
    const d = Math.max(1, bv.depth * scale);
    const hl = acquireScratchCanvas(w, h);
    const sh = acquireScratchCanvas(w, h);
    try {
      const hCtx = hl.getContext('2d');
      const sCtx = sh.getContext('2d');
      if (hCtx && sCtx) {
        hCtx.fillStyle = '#ffffff';
        hCtx.fillRect(0, 0, w, h);
        hCtx.globalCompositeOperation = 'destination-out';
        hCtx.drawImage(sourceCanvas, gx * d, gy * d);
        hCtx.globalCompositeOperation = 'destination-in';
        hCtx.drawImage(sourceCanvas, 0, 0);

        sCtx.fillStyle = '#000000';
        sCtx.fillRect(0, 0, w, h);
        sCtx.globalCompositeOperation = 'destination-out';
        sCtx.drawImage(sourceCanvas, -gx * d, -gy * d);
        sCtx.globalCompositeOperation = 'destination-in';
        sCtx.drawImage(sourceCanvas, 0, 0);

        ctx.globalAlpha = Math.max(0, Math.min(1, bv.highlightOpacity / 100));
        ctx.drawImage(hl, 0, 0);
        ctx.globalAlpha = Math.max(0, Math.min(1, bv.shadowOpacity / 100));
        ctx.drawImage(sh, 0, 0);
      }
    } finally {
      releaseScratchCanvas(hl);
      releaseScratchCanvas(sh);
    }
  }

  ctx.restore();
  return out;
}

/**
 * Flattens and renders an individual layer or layer group onto a transparent RGBA canvas
 * so it can be exported as a standalone transparent PNG for external projects.
 */
export async function renderLayerOrGroupToCanvas(
  targetCanvas: HTMLCanvasElement,
  options: RenderOptions & { targetLayerId: string }
): Promise<{ renderedLayerCount: number }> {
  const {
    originalDataUrl,
    width,
    height,
    activePreset,
    presetIntensity,
    manualAdjustments,
    layers,
    crop,
    maxPreviewDim = 4096,
    targetLayerId,
  } = options;

  const target = layers.find((l) => l.id === targetLayerId);
  if (!target) {
    throw new Error('Target layer not found');
  }

  const subtreeIds = collectLayerSubtreeIds(targetLayerId, layers);
  const scale =
    Math.max(width, height) > maxPreviewDim ? maxPreviewDim / Math.max(width, height) : 1;
  const renderW = Math.max(1, Math.round(width * scale));
  const renderH = Math.max(1, Math.round(height * scale));

  const workCanvas = acquireScratchCanvas(renderW, renderH);
  try {
    const workCtx = workCanvas.getContext('2d', { willReadFrequently: true });
    if (!workCtx) return { renderedLayerCount: 0 };
    workCtx.clearRect(0, 0, renderW, renderH);

    const baseImg = await loadImageElement(originalDataUrl);

    const effectiveParams = combineParameters(
      activePreset?.parameters,
      presetIntensity,
      manualAdjustments
    );

    const orderedSubtree = [...layers]
      .reverse()
      .filter((l) => subtreeIds.has(l.id) && l.type !== 'group');

    let renderedLayerCount = 0;

    for (const layer of orderedSubtree) {
      if (target.type === 'group' && !layer.visible) continue;

      if (layer.type === 'adjustment') {
        if (!layer.adjustmentParams || renderedLayerCount === 0) continue;
        const adjParams = combineParameters(undefined, 100, layer.adjustmentParams);
        const adjCanvas = acquireScratchCanvas(renderW, renderH);
        try {
          const aCtx = adjCanvas.getContext('2d', { willReadFrequently: true });
          if (!aCtx) continue;
          aCtx.drawImage(workCanvas, 0, 0);
          const d = aCtx.getImageData(0, 0, renderW, renderH);
          const proc = await applyPixelPipelineAsync(d.data, renderW, renderH, adjParams);
          aCtx.putImageData(new ImageData(new Uint8ClampedArray(proc), renderW, renderH), 0, 0);
          workCtx.save();
          workCtx.globalAlpha = Math.max(0, Math.min(1, layer.opacity / 100));
          workCtx.globalCompositeOperation = toCanvas2dBlendMode(layer.blendMode);
          workCtx.drawImage(adjCanvas, 0, 0);
          workCtx.restore();
        } finally {
          releaseScratchCanvas(adjCanvas);
        }
        continue;
      }

      const layerCanvas = acquireScratchCanvas(renderW, renderH);
      try {
        const lCtx = layerCanvas.getContext('2d', { willReadFrequently: true });
        if (!lCtx) continue;

        const rotRad = ((layer.rotation ?? 0) * Math.PI) / 180;
        const skewXRad = ((layer.skewX ?? 0) * Math.PI) / 180;
        const skewYRad = ((layer.skewY ?? 0) * Math.PI) / 180;
        const hasSkew = Math.abs(skewXRad) > 0.001 || Math.abs(skewYRad) > 0.001;
        const drawRotated = (cx: number, cy: number, fn: () => void) => {
          if (Math.abs(rotRad) > 0.001 || hasSkew) {
            lCtx.save();
            lCtx.translate(cx, cy);
            if (Math.abs(rotRad) > 0.001) lCtx.rotate(rotRad);
            if (hasSkew) lCtx.transform(1, Math.tan(skewYRad), Math.tan(skewXRad), 1, 0, 0);
            lCtx.translate(-cx, -cy);
            fn();
            lCtx.restore();
          } else {
            fn();
          }
        };

        if (layer.type === 'image') {
          const img = layer.rasterDataUrl ? await loadImageElement(layer.rasterDataUrl) : baseImg;
          if (layer.rasterDataUrl && layer.x !== undefined && layer.y !== undefined && layer.width && layer.height) {
            lCtx.drawImage(
              img,
              layer.x * renderW,
              layer.y * renderH,
              layer.width * renderW,
              layer.height * renderH
            );
          } else {
            lCtx.drawImage(img, 0, 0, renderW, renderH);
          }
          const imgData = lCtx.getImageData(0, 0, renderW, renderH);
          const processed = await applyPixelPipelineAsync(imgData.data, renderW, renderH, effectiveParams);
          lCtx.putImageData(new ImageData(new Uint8ClampedArray(processed), renderW, renderH), 0, 0);
        } else if (layer.type === 'paint' && layer.rasterDataUrl) {
          const paintImg = await loadImageElement(layer.rasterDataUrl);
          lCtx.drawImage(
            paintImg,
            (layer.x ?? 0) * renderW,
            (layer.y ?? 0) * renderH,
            (layer.width ?? 1) * renderW,
            (layer.height ?? 1) * renderH
          );
        } else if (layer.type === 'shape') {
          renderShapeLayerToContext(lCtx, layer, renderW, renderH, scale, drawRotated);
        } else if (layer.type === 'text' && layer.textContent) {
          renderTextLayerToContext(lCtx, layer, renderW, renderH, scale, drawRotated, options.savedPaths);
        }

        await applyLayerSmartFiltersOffMainThread(layerCanvas, layer, renderW, renderH);

        if (layer.hasMask && layer.maskEnabled !== false && layer.maskDataUrl) {
          await applyMaskToLayerCanvas(
            lCtx,
            layer.maskDataUrl,
            renderW,
            renderH,
            scale,
            layer.maskDensity ?? 100,
            layer.maskFeather ?? 0
          );
        }

        const styledCanvas = applyLayerEffectsToCanvas(layerCanvas, layer.effects, layer.fillOpacity ?? 100, scale);
        const groupScale = target.type === 'group' ? Math.max(0, Math.min(1, target.opacity / 100)) : 1;
        await blendLayerCanvasOntoWorkCanvasAsync(
          workCtx,
          styledCanvas,
          renderW,
          renderH,
          renderedLayerCount === 0 ? 'source-over' : layer.blendMode,
          (layer.opacity / 100) * groupScale,
          layer.blendIf
        );
        if (styledCanvas !== layerCanvas) {
          releaseScratchCanvas(styledCanvas);
        }
        renderedLayerCount++;
      } finally {
        releaseScratchCanvas(layerCanvas);
      }
    }

    blitWithCrop(workCanvas, targetCanvas, crop, renderW, renderH);
    return { renderedLayerCount };
  } finally {
    releaseScratchCanvas(workCanvas);
  }
}

function applyTransformToCanvas(
  src: HTMLCanvasElement,
  transform?: TransformParams
): HTMLCanvasElement {
  const t = { ...DEFAULT_TRANSFORM, ...(transform ?? {}) };
  const hasRot = t.rotation90 !== 0;
  const hasStraighten = Math.abs(t.straighten) > 0.05;
  const hasFlip = t.flipH || t.flipV;
  const hasPersp = Math.abs(t.perspectiveV) > 0.1 || Math.abs(t.perspectiveH) > 0.1;
  const hasPerspQuad = Boolean(t.perspectiveQuad);

  if (!hasRot && !hasStraighten && !hasFlip && !hasPersp && !hasPerspQuad) {
    return src;
  }

  let current = src;

  if (hasRot || hasStraighten || hasFlip) {
    const swap = t.rotation90 === 90 || t.rotation90 === 270;
    const outW = swap ? current.height : current.width;
    const outH = swap ? current.width : current.height;
    const tc = document.createElement('canvas');
    tc.width = outW;
    tc.height = outH;
    const ctx = tc.getContext('2d');
    if (ctx) {
      const rad = (t.straighten * Math.PI) / 180;
      const absCos = Math.abs(Math.cos(rad));
      const absSin = Math.abs(Math.sin(rad));
      const coverScale = hasStraighten
        ? Math.max(absCos + absSin * (outH / Math.max(1, outW)), absCos + absSin * (outW / Math.max(1, outH)))
        : 1;

      ctx.save();
      ctx.translate(outW / 2, outH / 2);
      ctx.rotate(((t.rotation90 + t.straighten) * Math.PI) / 180);
      ctx.scale((t.flipH ? -1 : 1) * coverScale, (t.flipV ? -1 : 1) * coverScale);
      ctx.drawImage(current, -current.width / 2, -current.height / 2);
      ctx.restore();
      current = tc;
    }
  }

  if (hasPersp) {
    const pw = current.width;
    const ph = current.height;
    const pc = document.createElement('canvas');
    pc.width = pw;
    pc.height = ph;
    const pCtx = pc.getContext('2d');
    if (pCtx) {
      const vSkew = t.perspectiveV / 100;
      const hSkew = t.perspectiveH / 100;
      if (Math.abs(vSkew) > 0.002) {
        const strips = Math.min(ph, 120);
        const stripH = ph / strips;
        for (let i = 0; i < strips; i++) {
          const yNorm = i / Math.max(1, strips - 1);
          const widthScale = vSkew >= 0 ? 1 + vSkew * (1 - yNorm) : 1 + Math.abs(vSkew) * yNorm;
          const dw = pw * widthScale;
          const dx = (pw - dw) / 2;
          pCtx.drawImage(current, 0, i * stripH, pw, Math.ceil(stripH), dx, i * stripH, dw, Math.ceil(stripH));
        }
        current = pc;
      }
      if (Math.abs(hSkew) > 0.002) {
        const hCanvas = document.createElement('canvas');
        hCanvas.width = pw;
        hCanvas.height = ph;
        const hCtx = hCanvas.getContext('2d');
        if (hCtx) {
          const strips = Math.min(pw, 120);
          const stripW = pw / strips;
          for (let i = 0; i < strips; i++) {
            const xNorm = i / Math.max(1, strips - 1);
            const heightScale = hSkew >= 0 ? 1 + hSkew * (1 - xNorm) : 1 + Math.abs(hSkew) * xNorm;
            const dh = ph * heightScale;
            const dy = (ph - dh) / 2;
            hCtx.drawImage(current, i * stripW, 0, Math.ceil(stripW), ph, i * stripW, dy, Math.ceil(stripW), dh);
          }
          current = hCanvas;
        }
      }
    }
  }

  if (hasPerspQuad && t.perspectiveQuad) {
    current = warpPerspectiveCanvas(current, t.perspectiveQuad);
  }

  return current;
}

function blitWithCrop(
  src: HTMLCanvasElement,
  dest: HTMLCanvasElement,
  crop: CropRect | null,
  _renderW: number,
  _renderH: number,
  transform?: TransformParams
) {
  const transformed = applyTransformToCanvas(src, transform);
  const w = transformed.width;
  const h = transformed.height;
  const ctx = dest.getContext('2d');
  if (!ctx) return;

  if (!crop) {
    dest.width = w;
    dest.height = h;
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(transformed, 0, 0);
    return;
  }

  const sx = Math.max(0, Math.min(w - 1, Math.round(crop.x * w)));
  const sy = Math.max(0, Math.min(h - 1, Math.round(crop.y * h)));
  const sw = Math.max(1, Math.min(w - sx, Math.round(crop.width * w)));
  const sh = Math.max(1, Math.min(h - sy, Math.round(crop.height * h)));
  dest.width = sw;
  dest.height = sh;
  ctx.clearRect(0, 0, sw, sh);
  ctx.drawImage(transformed, sx, sy, sw, sh, 0, 0, sw, sh);
}


