import { applyPixelPipeline, combineParameters } from '../preset-engine/engine';
import { CropRect, LayerItem, PresetDefinition, PresetParameters } from '../types/editor';
import { loadImageElement } from '../services/samplePhotos';

export interface RenderOptions {
  originalDataUrl: string;
  width: number;
  height: number;
  activePreset: PresetDefinition | null;
  presetIntensity: number;
  manualAdjustments: Partial<PresetParameters>;
  layers: LayerItem[];
  crop: CropRect | null;
  maxPreviewDim?: number;
  applyEdits?: boolean; // false = render original before comparison
}

function isLayerEffectivelyVisible(layer: LayerItem, allLayers: LayerItem[]): boolean {
  if (!layer.visible) return false;
  if (!layer.parentId) return true;
  const parent = allLayers.find((l) => l.id === layer.parentId);
  return parent ? isLayerEffectivelyVisible(parent, allLayers) : true;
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
    maxPreviewDim = 1400,
    applyEdits = true,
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
    blitWithCrop(workCanvas, targetCanvas, crop, renderW, renderH);
    return;
  }

  // Merge adjustment layers into manual adjustments
  const combinedAdj: Partial<PresetParameters> = { ...manualAdjustments };
  for (const layer of layers) {
    if (layer.type === 'adjustment' && isLayerEffectivelyVisible(layer, layers) && layer.adjustmentParams) {
      const weight = layer.opacity / 100;
      for (const [k, v] of Object.entries(layer.adjustmentParams)) {
        if (typeof v === 'number') {
          const prev = (combinedAdj as Record<string, number>)[k] ?? 0;
          (combinedAdj as Record<string, number>)[k] = prev + v * weight;
        }
      }
    }
  }

  const effectiveParams = combineParameters(
    activePreset?.parameters,
    presetIntensity,
    combinedAdj
  );

  // Render layers bottom-to-top (layers array is top-to-bottom in UI like Photoshop, so iterate reverse)
  const ordered = [...layers].reverse();

  for (const layer of ordered) {
    if (layer.type === 'group' || layer.type === 'adjustment') continue;
    if (!isLayerEffectivelyVisible(layer, layers)) continue;

    const layerCanvas = document.createElement('canvas');
    layerCanvas.width = renderW;
    layerCanvas.height = renderH;
    const lCtx = layerCanvas.getContext('2d', { willReadFrequently: true });
    if (!lCtx) continue;

    if (layer.type === 'image') {
      const img = layer.rasterDataUrl ? await loadImageElement(layer.rasterDataUrl) : baseImg;
      lCtx.drawImage(img, 0, 0, renderW, renderH);
      const imgData = lCtx.getImageData(0, 0, renderW, renderH);
      const processed = applyPixelPipeline(imgData.data, renderW, renderH, effectiveParams);
      lCtx.putImageData(new ImageData(new Uint8ClampedArray(processed), renderW, renderH), 0, 0);
    } else if (layer.type === 'paint' && layer.rasterDataUrl) {
      const paintImg = await loadImageElement(layer.rasterDataUrl);
      lCtx.drawImage(paintImg, 0, 0, renderW, renderH);
    } else if (layer.type === 'shape') {
      const sx = (layer.x ?? 0.2) * renderW;
      const sy = (layer.y ?? 0.2) * renderH;
      const sw = (layer.width ?? 0.3) * renderW;
      const sh = (layer.height ?? 0.2) * renderH;
      lCtx.fillStyle = layer.fillColor ?? 'rgba(245, 158, 11, 0.85)';
      lCtx.strokeStyle = layer.strokeColor ?? '#ffffff';
      lCtx.lineWidth = (layer.strokeWidth ?? 2) * scale;
      if (layer.shapeKind === 'circle') {
        lCtx.beginPath();
        lCtx.ellipse(sx + sw / 2, sy + sh / 2, Math.abs(sw) / 2, Math.abs(sh) / 2, 0, 0, Math.PI * 2);
        lCtx.fill();
        if ((layer.strokeWidth ?? 0) > 0) lCtx.stroke();
      } else if (layer.shapeKind === 'line') {
        lCtx.beginPath();
        lCtx.moveTo(sx, sy);
        lCtx.lineTo(sx + sw, sy + sh);
        lCtx.stroke();
      } else if (layer.shapeKind === 'rounded' || layer.shapeKind === 'badge') {
        const r = Math.min(24 * scale, Math.abs(sw) / 4, Math.abs(sh) / 4);
        lCtx.beginPath();
        lCtx.roundRect(sx, sy, sw, sh, r);
        lCtx.fill();
        if ((layer.strokeWidth ?? 0) > 0) lCtx.stroke();
      } else {
        lCtx.fillRect(sx, sy, sw, sh);
        if ((layer.strokeWidth ?? 0) > 0) lCtx.strokeRect(sx, sy, sw, sh);
      }
    } else if (layer.type === 'text' && layer.textContent) {
      const tx = (layer.x ?? 0.5) * renderW;
      const ty = (layer.y ?? 0.5) * renderH;
      const fSize = Math.max(12, Math.round((layer.fontSize ?? 44) * scale));
      lCtx.font = `700 ${fSize}px "${layer.fontFamily ?? 'Plus Jakarta Sans'}", sans-serif`;
      lCtx.fillStyle = layer.textColor ?? '#ffffff';
      lCtx.textAlign = 'center';
      lCtx.textBaseline = 'middle';
      lCtx.shadowColor = 'rgba(0,0,0,0.45)';
      lCtx.shadowBlur = 10 * scale;
      lCtx.fillText(layer.textContent, tx, ty);
      lCtx.shadowBlur = 0;
    }

    // Apply layer mask if enabled
    if (layer.hasMask && layer.maskEnabled !== false && layer.maskDataUrl) {
      const maskImg = await loadImageElement(layer.maskDataUrl);
      lCtx.globalCompositeOperation = 'destination-in';
      lCtx.drawImage(maskImg, 0, 0, renderW, renderH);
      lCtx.globalCompositeOperation = 'source-over';
    }

    workCtx.save();
    workCtx.globalAlpha = Math.max(0, Math.min(1, layer.opacity / 100));
    workCtx.globalCompositeOperation = layer.blendMode;
    workCtx.drawImage(layerCanvas, 0, 0);
    workCtx.restore();
  }

  blitWithCrop(workCanvas, targetCanvas, crop, renderW, renderH);
}

function blitWithCrop(
  src: HTMLCanvasElement,
  dest: HTMLCanvasElement,
  crop: CropRect | null,
  renderW: number,
  renderH: number
) {
  const ctx = dest.getContext('2d');
  if (!ctx) return;

  if (!crop) {
    dest.width = renderW;
    dest.height = renderH;
    ctx.clearRect(0, 0, renderW, renderH);
    ctx.drawImage(src, 0, 0);
    return;
  }

  const sx = Math.max(0, Math.round(crop.x * renderW));
  const sy = Math.max(0, Math.round(crop.y * renderH));
  const sw = Math.max(1, Math.round(crop.width * renderW));
  const sh = Math.max(1, Math.round(crop.height * renderH));
  dest.width = sw;
  dest.height = sh;
  ctx.clearRect(0, 0, sw, sh);
  ctx.drawImage(src, sx, sy, sw, sh, 0, 0, sw, sh);
}
