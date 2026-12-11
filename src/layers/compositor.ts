import { combineParameters, DEFAULT_TRANSFORM } from '../preset-engine/engine';
import { applyPixelPipelineAsync } from '../preset-engine/workerClient';
import {
  ChannelVisibility,
  CropRect,
  LayerEffects,
  LayerItem,
  PresetDefinition,
  PresetParameters,
  ProofProfile,
  TransformParams,
} from '../types/editor';
import { loadImageElement } from '../services/samplePhotos';
import { warpPerspectiveCanvas } from '../services/pixelTools';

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

  const mCanvas = document.createElement('canvas');
  mCanvas.width = renderW;
  mCanvas.height = renderH;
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
  drawRotated(sx + sw / 2, sy + sh / 2, () => {
    lCtx.fillStyle = layer.fillColor ?? 'rgba(245, 158, 11, 0.85)';
    lCtx.strokeStyle = layer.strokeColor ?? '#ffffff';
    lCtx.lineWidth = (layer.strokeWidth ?? 2) * scale;
    lCtx.setLineDash(layer.shapeDashed ? [Math.max(4, 8 * scale), Math.max(3, 5 * scale)] : []);

    const radiusRaw =
      layer.shapeCornerRadius ??
      (layer.shapeKind === 'rounded' || layer.shapeKind === 'badge' ? 18 : 0);
    const radius = Math.min(Math.max(0, radiusRaw * scale), Math.abs(sw) / 2, Math.abs(sh) / 2);

    if (layer.shapeKind === 'circle') {
      lCtx.beginPath();
      lCtx.ellipse(sx + sw / 2, sy + sh / 2, Math.abs(sw) / 2, Math.abs(sh) / 2, 0, 0, Math.PI * 2);
      lCtx.fill();
      if ((layer.strokeWidth ?? 0) > 0) lCtx.stroke();
    } else if (layer.shapeKind === 'polygon') {
      const cx = sx + sw / 2;
      const cy = sy + sh / 2;
      const rx = Math.abs(sw) / 2;
      const ry = Math.abs(sh) / 2;
      const sides = 6;
      lCtx.beginPath();
      for (let s = 0; s < sides; s++) {
        const ang = (s * Math.PI * 2) / sides - Math.PI / 2;
        const px = cx + Math.cos(ang) * rx;
        const py = cy + Math.sin(ang) * ry;
        if (s === 0) lCtx.moveTo(px, py);
        else lCtx.lineTo(px, py);
      }
      lCtx.closePath();
      lCtx.fill();
      if ((layer.strokeWidth ?? 0) > 0) lCtx.stroke();
    } else if (layer.shapeKind === 'line') {
      lCtx.beginPath();
      lCtx.moveTo(sx, sy);
      lCtx.lineTo(sx + sw, sy + sh);
      lCtx.stroke();
    } else if (radius > 0.5) {
      lCtx.beginPath();
      lCtx.roundRect(sx, sy, sw, sh, radius);
      lCtx.fill();
      if ((layer.strokeWidth ?? 0) > 0) lCtx.stroke();
    } else {
      lCtx.fillRect(sx, sy, sw, sh);
      if ((layer.strokeWidth ?? 0) > 0) lCtx.strokeRect(sx, sy, sw, sh);
    }
    lCtx.setLineDash([]);
  });
}

function renderTextLayerToContext(
  lCtx: CanvasRenderingContext2D,
  layer: LayerItem,
  renderW: number,
  renderH: number,
  scale: number,
  drawRotated: (cx: number, cy: number, fn: () => void) => void
) {
  if (!layer.textContent) return;
  const tx = (layer.x ?? 0.5) * renderW;
  const ty = (layer.y ?? 0.5) * renderH;
  const fSize = Math.max(12, Math.round((layer.fontSize ?? 44) * scale));
  const weight = layer.fontWeight === 'normal' ? '500' : '700';
  const stylePrefix = layer.fontStyle === 'italic' ? 'italic ' : '';
  const rawContent =
    layer.textTransform === 'uppercase' ? layer.textContent.toUpperCase() : layer.textContent;
  const lines = rawContent.split('\n');
  const lHeight = fSize * (layer.lineHeight ?? 1.2);
  const trackingPx = (layer.letterSpacing ?? 0) * scale;
  const align = layer.textAlign ?? 'center';
  const color = layer.textColor ?? '#ffffff';

  drawRotated(tx, ty, () => {
    lCtx.font = `${stylePrefix}${weight} ${fSize}px "${layer.fontFamily ?? 'Plus Jakarta Sans'}", sans-serif`;
    lCtx.fillStyle = color;
    lCtx.strokeStyle = color;
    lCtx.textAlign = Math.abs(trackingPx) > 0.2 ? 'left' : align;
    lCtx.textBaseline = 'middle';
    if (!layer.effects?.dropShadow?.enabled) {
      lCtx.shadowColor = 'rgba(0,0,0,0.45)';
      lCtx.shadowBlur = 10 * scale;
    }

    const totalH = (lines.length - 1) * lHeight;
    lines.forEach((line, idx) => {
      const ly = ty - totalH / 2 + idx * lHeight;
      let measuredLineW = lCtx.measureText(line).width;

      if (Math.abs(trackingPx) > 0.2 && line.length > 0) {
        const glyphs = Array.from(line);
        const totalTrackW =
          glyphs.reduce((acc, g) => acc + lCtx.measureText(g).width, 0) +
          Math.max(0, glyphs.length - 1) * trackingPx;
        measuredLineW = totalTrackW;
        let cursorX =
          align === 'center' ? tx - totalTrackW / 2 : align === 'right' ? tx - totalTrackW : tx;
        for (const glyph of glyphs) {
          lCtx.fillText(glyph, cursorX, ly);
          cursorX += lCtx.measureText(glyph).width + trackingPx;
        }
      } else {
        lCtx.fillText(line, tx, ly);
      }

      if (layer.textDecoration === 'underline' && line.length > 0) {
        const startX =
          align === 'center' ? tx - measuredLineW / 2 : align === 'right' ? tx - measuredLineW : tx;
        const underY = ly + fSize * 0.44;
        lCtx.save();
        lCtx.shadowBlur = 0;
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

function applyProofProfileToPixels(d: Uint8ClampedArray, profile: ProofProfile) {
  if (profile === 'srgb') return;
  if (profile === 'cmyk-sim') {
    // Soft-proof U.S. Web Coated SWOP: lift deep ink blacks to paper black (~14) & compress super-saturated cyans/blues
    for (let i = 0; i < d.length; i += 4) {
      const r = d[i];
      const g = d[i + 1];
      const b = d[i + 2];
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      const satCompress = 0.84;
      const cr = lum + (r - lum) * satCompress;
      const cg = lum + (g - lum) * satCompress;
      const cb = lum + (b - lum) * satCompress;
      // Paper black lift & slight warm highlight paper tint
      d[i] = Math.max(12, Math.min(250, Math.round(cr * 0.94 + 13)));
      d[i + 1] = Math.max(12, Math.min(249, Math.round(cg * 0.94 + 12)));
      d[i + 2] = Math.max(14, Math.min(244, Math.round(cb * 0.92 + 11)));
    }
  } else if (profile === 'display-p3') {
    // Wide gamut P3 vivid chromatic extension preview
    for (let i = 0; i < d.length; i += 4) {
      const r = d[i];
      const g = d[i + 1];
      const b = d[i + 2];
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      const boost = 1.09;
      d[i] = Math.max(0, Math.min(255, Math.round(lum + (r - lum) * boost)));
      d[i + 1] = Math.max(0, Math.min(255, Math.round(lum + (g - lum) * boost)));
      d[i + 2] = Math.max(0, Math.min(255, Math.round(lum + (b - lum) * boost)));
    }
  }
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
  } = options;

  const scale =
    Math.max(width, height) > maxPreviewDim ? maxPreviewDim / Math.max(width, height) : 1;
  const renderW = Math.max(1, Math.round(width * scale));
  const renderH = Math.max(1, Math.round(height * scale));

  const workCanvas = document.createElement('canvas');
  workCanvas.width = renderW;
  workCanvas.height = renderH;
  const workCtx = workCanvas.getContext('2d', { willReadFrequently: true });
  if (!workCtx) return;

  const baseImg = await loadImageElement(originalDataUrl);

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

  // Render layers bottom-to-top (layers array is top-to-bottom in UI like Photoshop, so iterate reverse)
  const ordered = [...layers].reverse();
  let previousBaseCanvas: HTMLCanvasElement | null = null;

  for (const layer of ordered) {
    if (layer.type === 'group') continue;
    if (!isLayerEffectivelyVisible(layer, layers)) continue;

    // Non-destructive Adjustment Layer evaluated strictly at its Z-index over the stack below!
    if (layer.type === 'adjustment') {
      if (!layer.adjustmentParams || Object.keys(layer.adjustmentParams).length === 0) continue;
      const adjParams = combineParameters(undefined, 100, layer.adjustmentParams);
      const adjCanvas = document.createElement('canvas');
      adjCanvas.width = renderW;
      adjCanvas.height = renderH;
      const aCtx = adjCanvas.getContext('2d', { willReadFrequently: true });
      if (!aCtx) continue;

      const srcCanvas = layer.clippingMask && previousBaseCanvas ? previousBaseCanvas : workCanvas;
      aCtx.drawImage(srcCanvas, 0, 0);
      const srcData = aCtx.getImageData(0, 0, renderW, renderH);
      const graded = await applyPixelPipelineAsync(srcData.data, renderW, renderH, adjParams);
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
        layerAlpha >= 0.995 &&
        layer.blendMode === 'source-over'
      ) {
        workCtx.clearRect(0, 0, renderW, renderH);
        workCtx.drawImage(adjCanvas, 0, 0);
      } else {
        workCtx.save();
        workCtx.globalAlpha = layerAlpha;
        workCtx.globalCompositeOperation = layer.blendMode;
        workCtx.drawImage(adjCanvas, 0, 0);
        workCtx.restore();
      }
      continue;
    }

    const layerCanvas = document.createElement('canvas');
    layerCanvas.width = renderW;
    layerCanvas.height = renderH;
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
        const lx = (layer.x ?? 0) * renderW;
        const ly = (layer.y ?? 0) * renderH;
        const lw = (layer.width ?? 1) * renderW;
        const lh = (layer.height ?? 1) * renderH;
        drawRotated(lx + lw / 2, ly + lh / 2, () => {
          lCtx.drawImage(img, lx, ly, lw, lh);
        });
        const imgData = lCtx.getImageData(0, 0, renderW, renderH);
        const processed = await applyPixelPipelineAsync(imgData.data, renderW, renderH, baseEffectiveParams);
        const gradedImageData = new ImageData(new Uint8ClampedArray(processed), renderW, renderH);
        setGradedCache(cacheKey, gradedImageData);
        lCtx.putImageData(gradedImageData, 0, 0);
      }
    } else if (layer.type === 'paint' && layer.rasterDataUrl) {
      const paintImg = await loadImageElement(layer.rasterDataUrl);
      const px = (layer.x ?? 0) * renderW;
      const py = (layer.y ?? 0) * renderH;
      const pw = (layer.width ?? 1) * renderW;
      const ph = (layer.height ?? 1) * renderH;
      drawRotated(px + pw / 2, py + ph / 2, () => {
        lCtx.drawImage(paintImg, px, py, pw, ph);
      });
    } else if (layer.type === 'shape') {
      renderShapeLayerToContext(lCtx, layer, renderW, renderH, scale, drawRotated);
    } else if (layer.type === 'text' && layer.textContent) {
      renderTextLayerToContext(lCtx, layer, renderW, renderH, scale, drawRotated);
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

    workCtx.save();
    workCtx.globalAlpha = Math.max(0, Math.min(1, layer.opacity / 100));
    workCtx.globalCompositeOperation = layer.blendMode;
    workCtx.drawImage(styledCanvas, 0, 0);
    workCtx.restore();
  }

  // Apply Photoshop RGB Channel Visibility Toggle OR Soft Proof Profile Simulation
  const needsChannelMask =
    channelVisibility && (!channelVisibility.r || !channelVisibility.g || !channelVisibility.b);
  const needsProof = proofProfile && proofProfile !== 'srgb';

  if (needsChannelMask || needsProof) {
    const imgData = workCtx.getImageData(0, 0, renderW, renderH);
    const d = imgData.data;

    if (needsProof) {
      applyProofProfileToPixels(d, proofProfile);
    }

    if (needsChannelMask && channelVisibility) {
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
    workCtx.putImageData(imgData, 0, 0);
  }

  blitWithCrop(workCanvas, targetCanvas, crop, renderW, renderH, transform);
}

export function applyLayerEffectsToCanvas(
  sourceCanvas: HTMLCanvasElement,
  effects: LayerEffects | undefined,
  fillOpacity = 100,
  scale = 1
): HTMLCanvasElement {
  const hasAnyEffect =
    effects?.dropShadow?.enabled ||
    effects?.outerGlow?.enabled ||
    effects?.stroke?.enabled ||
    effects?.colorOverlay?.enabled;

  if (!hasAnyEffect && fillOpacity >= 99) {
    return sourceCanvas;
  }

  const w = sourceCanvas.width;
  const h = sourceCanvas.height;
  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  const ctx = out.getContext('2d');
  if (!ctx) return sourceCanvas;

  // 1. Drop Shadow
  if (effects?.dropShadow?.enabled) {
    const ds = effects.dropShadow;
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, ds.opacity / 100));
    ctx.shadowColor = ds.color || 'rgba(0,0,0,0.65)';
    ctx.shadowBlur = Math.max(0, ds.blur * scale);
    ctx.shadowOffsetX = ds.offsetX * scale;
    ctx.shadowOffsetY = ds.offsetY * scale;
    ctx.drawImage(sourceCanvas, 0, 0);
    ctx.restore();
  }

  // 2. Outer Glow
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

  // 3. Layer Stroke (8-direction radial silhouette expansion)
  if (effects?.stroke?.enabled && effects.stroke.width > 0) {
    const st = effects.stroke;
    const sw = Math.max(1, Math.round(st.width * scale));
    const tint = document.createElement('canvas');
    tint.width = w;
    tint.height = h;
    const tCtx = tint.getContext('2d');
    if (tCtx) {
      tCtx.drawImage(sourceCanvas, 0, 0);
      tCtx.globalCompositeOperation = 'source-in';
      tCtx.fillStyle = st.color || '#ffffff';
      tCtx.fillRect(0, 0, w, h);
      const dirs = 8;
      for (let i = 0; i < dirs; i++) {
        const ang = (i * Math.PI * 2) / dirs;
        ctx.drawImage(tint, Math.cos(ang) * sw, Math.sin(ang) * sw);
      }
    }
  }

  // 4. Main Layer Interior scaled by Fill %
  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, fillOpacity / 100));
  ctx.drawImage(sourceCanvas, 0, 0);

  // 5. Color Overlay clipped to interior alpha
  if (effects?.colorOverlay?.enabled) {
    const co = effects.colorOverlay;
    const ov = document.createElement('canvas');
    ov.width = w;
    ov.height = h;
    const oCtx = ov.getContext('2d');
    if (oCtx) {
      oCtx.drawImage(sourceCanvas, 0, 0);
      oCtx.globalCompositeOperation = 'source-in';
      oCtx.fillStyle = co.color || '#f59e0b';
      oCtx.fillRect(0, 0, w, h);
      ctx.globalAlpha = Math.max(0, Math.min(1, (co.opacity / 100) * (fillOpacity / 100)));
      ctx.drawImage(ov, 0, 0);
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

  const workCanvas = document.createElement('canvas');
  workCanvas.width = renderW;
  workCanvas.height = renderH;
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
      const adjCanvas = document.createElement('canvas');
      adjCanvas.width = renderW;
      adjCanvas.height = renderH;
      const aCtx = adjCanvas.getContext('2d', { willReadFrequently: true });
      if (!aCtx) continue;
      aCtx.drawImage(workCanvas, 0, 0);
      const d = aCtx.getImageData(0, 0, renderW, renderH);
      const proc = await applyPixelPipelineAsync(d.data, renderW, renderH, adjParams);
      aCtx.putImageData(new ImageData(new Uint8ClampedArray(proc), renderW, renderH), 0, 0);
      workCtx.save();
      workCtx.globalAlpha = Math.max(0, Math.min(1, layer.opacity / 100));
      workCtx.globalCompositeOperation = layer.blendMode;
      workCtx.drawImage(adjCanvas, 0, 0);
      workCtx.restore();
      continue;
    }

    const layerCanvas = document.createElement('canvas');
    layerCanvas.width = renderW;
    layerCanvas.height = renderH;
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
      renderTextLayerToContext(lCtx, layer, renderW, renderH, scale, drawRotated);
    }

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
    workCtx.save();
    const groupScale = target.type === 'group' ? Math.max(0, Math.min(1, target.opacity / 100)) : 1;
    workCtx.globalAlpha = Math.max(0, Math.min(1, (layer.opacity / 100) * groupScale));
    workCtx.globalCompositeOperation = renderedLayerCount === 0 ? 'source-over' : layer.blendMode;
    workCtx.drawImage(styledCanvas, 0, 0);
    workCtx.restore();
    renderedLayerCount++;
  }

  blitWithCrop(workCanvas, targetCanvas, crop, renderW, renderH);
  return { renderedLayerCount };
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


