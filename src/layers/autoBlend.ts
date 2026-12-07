import { BlendMode, LayerItem, PresetParameters } from '../types/editor';
import { loadImageElement } from '../services/samplePhotos';
import { applyPixelPipeline, combineParameters } from '../preset-engine/engine';

export interface LayerPixelStats {
  avgLuminance: number; // 0..1
  contrastSpread: number; // 0..1 std-dev style spread
  avgSaturation: number; // 0..1
  alphaCoverage: number; // 0..1 fraction of visible pixels (alpha > 12)
  edgeOpacityRatio: number; // 0..1 fraction of pixels along border that are transparent
}

export interface AutoBlendSuggestion {
  layerId: string;
  blendMode: BlendMode;
  opacity: number;
  reason: string;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

/**
 * Computes luminance, contrast, saturation, and alpha coverage from an RGBA pixel buffer.
 */
export function computeLayerPixelStats(
  pixels: Uint8ClampedArray,
  width: number,
  height: number
): LayerPixelStats {
  const totalPixels = Math.max(1, Math.floor(pixels.length / 4));
  let lumSum = 0;
  let lumSqSum = 0;
  let satSum = 0;
  let opaqueCount = 0;
  let borderTotal = 0;
  let borderTransparent = 0;

  for (let i = 0; i < totalPixels; i++) {
    const idx = i * 4;
    const a = pixels[idx + 3] / 255;
    const x = i % width;
    const y = Math.floor(i / width);
    const isBorder = x === 0 || y === 0 || x === width - 1 || y === height - 1;
    if (isBorder) {
      borderTotal++;
      if (a < 0.08) borderTransparent++;
    }

    if (a <= 0.05) continue;
    opaqueCount++;

    const r = pixels[idx] / 255;
    const g = pixels[idx + 1] / 255;
    const b = pixels[idx + 2] / 255;

    const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    const maxC = Math.max(r, g, b);
    const minC = Math.min(r, g, b);
    const sat = maxC > 0 ? (maxC - minC) / maxC : 0;

    lumSum += lum;
    lumSqSum += lum * lum;
    satSum += sat;
  }

  const count = Math.max(1, opaqueCount);
  const avgLuminance = opaqueCount > 0 ? lumSum / count : 0.5;
  const variance = opaqueCount > 0 ? Math.max(0, lumSqSum / count - avgLuminance * avgLuminance) : 0;
  const contrastSpread = Math.sqrt(variance);
  const avgSaturation = opaqueCount > 0 ? satSum / count : 0;
  const alphaCoverage = opaqueCount / totalPixels;
  const edgeOpacityRatio = borderTotal > 0 ? borderTransparent / borderTotal : 0;

  return {
    avgLuminance,
    contrastSpread,
    avgSaturation,
    alphaCoverage,
    edgeOpacityRatio,
  };
}

/**
 * Computes optimal blend mode and opacity for an individual layer against the underlying base content.
 */
export function suggestAutoBlendForLayer(params: {
  layer: LayerItem;
  layerStats: LayerPixelStats;
  baseStats: LayerPixelStats;
  isBottomBaseLayer: boolean;
}): AutoBlendSuggestion {
  const { layer, layerStats, baseStats, isBottomBaseLayer } = params;

  if (isBottomBaseLayer) {
    return {
      layerId: layer.id,
      blendMode: 'source-over',
      opacity: 100,
      reason: 'Base canvas anchor kept at Normal 100%',
    };
  }

  if (layer.type === 'group') {
    return {
      layerId: layer.id,
      blendMode: 'source-over',
      opacity: clamp(Math.round(92 - baseStats.contrastSpread * 12), 80, 100),
      reason: 'Group container balanced for nested blend pass-through',
    };
  }

  if (layer.type === 'adjustment') {
    // High-contrast bases need gentler adjustment opacity to prevent clipping
    const opacity = clamp(Math.round(88 - baseStats.contrastSpread * 70), 45, 92);
    return {
      layerId: layer.id,
      blendMode: 'source-over',
      opacity,
      reason: 'Adjustment strength scaled to base tonal range',
    };
  }

  const lumDelta = layerStats.avgLuminance - baseStats.avgLuminance;

  if (layer.type === 'text') {
    if (baseStats.avgLuminance < 0.42 && layerStats.avgLuminance > 0.65) {
      return {
        layerId: layer.id,
        blendMode: 'screen',
        opacity: 92,
        reason: 'Luminous text blended cleanly over low-key backdrop',
      };
    }
    if (baseStats.avgLuminance > 0.68 && layerStats.avgLuminance < 0.35) {
      return {
        layerId: layer.id,
        blendMode: 'multiply',
        opacity: 90,
        reason: 'Dark typography anchored seamlessly onto bright frame',
      };
    }
    return {
      layerId: layer.id,
      blendMode: 'source-over',
      opacity: 92,
      reason: 'Typography opacity balanced for crisp legibility',
    };
  }

  if (layer.type === 'shape') {
    if (layerStats.avgLuminance > 0.62 && lumDelta > 0.12) {
      return {
        layerId: layer.id,
        blendMode: 'soft-light',
        opacity: clamp(Math.round(72 - Math.abs(lumDelta) * 20), 48, 80),
        reason: 'Bright graphic softened into scene lighting',
      };
    }
    if (layerStats.avgLuminance < 0.38) {
      return {
        layerId: layer.id,
        blendMode: 'multiply',
        opacity: clamp(Math.round(68 - layerStats.contrastSpread * 25), 45, 78),
        reason: 'Deep graphic shape multiplied for natural shadow integration',
      };
    }
    return {
      layerId: layer.id,
      blendMode: 'overlay',
      opacity: 64,
      reason: 'Shape harmonized with underlying midtones',
    };
  }

  if (layer.type === 'paint') {
    if (layerStats.alphaCoverage < 0.01) {
      return {
        layerId: layer.id,
        blendMode: 'soft-light',
        opacity: 75,
        reason: 'Empty/light paint layer primed with Soft Light 75%',
      };
    }
    if (layerStats.avgLuminance > 0.66) {
      return {
        layerId: layer.id,
        blendMode: 'screen',
        opacity: clamp(Math.round(74 - layerStats.avgSaturation * 18), 50, 82),
        reason: 'Bright strokes blended as additive atmospheric light',
      };
    }
    if (layerStats.avgLuminance < 0.34) {
      return {
        layerId: layer.id,
        blendMode: 'multiply',
        opacity: clamp(Math.round(72 - layerStats.contrastSpread * 20), 48, 80),
        reason: 'Dark brushwork blended into natural shadow depth',
      };
    }
    return {
      layerId: layer.id,
      blendMode: layerStats.avgSaturation > 0.35 ? 'soft-light' : 'overlay',
      opacity: clamp(Math.round(76 - Math.abs(lumDelta) * 25), 52, 84),
      reason: 'Color brushwork feathered seamlessly via Soft Light',
    };
  }

  // Stacked 'image' layer
  // 1) Transparent cutout / isolated subject (alpha coverage < 85% or transparent borders)
  if (layerStats.alphaCoverage < 0.85 || layerStats.edgeOpacityRatio > 0.35) {
    const opacity = clamp(Math.round(98 - Math.abs(lumDelta) * 18), 84, 100);
    return {
      layerId: layer.id,
      blendMode: 'source-over',
      opacity,
      reason: 'Cutout subject preserved in Normal mode with tone-matched opacity',
    };
  }

  // 2) Full-frame dark/moody texture or light-leak image
  if (layerStats.avgLuminance < 0.36 && lumDelta < -0.1) {
    const opacity = clamp(Math.round(78 - layerStats.contrastSpread * 30), 48, 84);
    return {
      layerId: layer.id,
      blendMode: 'screen',
      opacity,
      reason: 'Dark-key overlay screened so highlights shine through cleanly',
    };
  }

  // 3) Full-frame bright/paper/sky image
  if (layerStats.avgLuminance > 0.68 && lumDelta > 0.1) {
    const opacity = clamp(Math.round(72 - layerStats.contrastSpread * 25), 42, 78);
    return {
      layerId: layer.id,
      blendMode: 'multiply',
      opacity,
      reason: 'High-key overlay multiplied to melt bright areas seamlessly',
    };
  }

  // 4) Balanced double-exposure / texture / atmospheric overlay
  const blendMode: BlendMode =
    layerStats.contrastSpread > 0.24 ? 'soft-light' : 'overlay';
  const opacity = clamp(
    Math.round(68 - Math.abs(lumDelta) * 28 - layerStats.avgSaturation * 14),
    38,
    76
  );

  return {
    layerId: layer.id,
    blendMode,
    opacity,
    reason:
      blendMode === 'soft-light'
        ? 'High-contrast texture balanced via Soft Light double-exposure'
        : 'Midtone layer fused cleanly with Overlay',
  };
}

/**
 * Pure batch optimizer for a layer stack given precomputed LayerPixelStats keyed by layer.id.
 */
export function autoBlendLayerStack(
  layers: LayerItem[],
  statsByLayerId: Record<string, LayerPixelStats>,
  baseStats: LayerPixelStats
): { layers: LayerItem[]; suggestions: AutoBlendSuggestion[] } {
  const bottomImageIdx = (() => {
    for (let i = layers.length - 1; i >= 0; i--) {
      if (layers[i].type === 'image' && layers[i].visible) return i;
    }
    return layers.length - 1;
  })();

  const suggestions: AutoBlendSuggestion[] = [];
  const nextLayers = layers.map((layer, index) => {
    const layerStats = statsByLayerId[layer.id] ?? baseStats;
    const suggestion = suggestAutoBlendForLayer({
      layer,
      layerStats,
      baseStats,
      isBottomBaseLayer: index === bottomImageIdx,
    });
    suggestions.push(suggestion);
    return {
      ...layer,
      blendMode: suggestion.blendMode,
      opacity: suggestion.opacity,
    };
  });

  return { layers: nextLayers, suggestions };
}

/**
 * Samples actual layer canvases in browser Canvas2D to compute content-aware Auto-Blend settings.
 */
export async function computeAutoBlendForDocument(params: {
  originalDataUrl: string;
  layers: LayerItem[];
  activePresetParameters?: Partial<PresetParameters>;
  presetIntensity: number;
  manualAdjustments: Partial<PresetParameters>;
}): Promise<{ layers: LayerItem[]; suggestions: AutoBlendSuggestion[] }> {
  const sampleW = 160;
  const baseImg = await loadImageElement(params.originalDataUrl);
  const sampleH = Math.max(90, Math.round((baseImg.height / Math.max(1, baseImg.width)) * sampleW));

  const sampleCanvas = document.createElement('canvas');
  sampleCanvas.width = sampleW;
  sampleCanvas.height = sampleH;
  const ctx = sampleCanvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) {
    return { layers: params.layers, suggestions: [] };
  }

  const effectiveParams = combineParameters(
    params.activePresetParameters,
    params.presetIntensity,
    params.manualAdjustments
  );

  ctx.clearRect(0, 0, sampleW, sampleH);
  ctx.drawImage(baseImg, 0, 0, sampleW, sampleH);
  const baseImgData = ctx.getImageData(0, 0, sampleW, sampleH);
  const processedBase = applyPixelPipeline(baseImgData.data, sampleW, sampleH, effectiveParams);
  const baseStats = computeLayerPixelStats(processedBase, sampleW, sampleH);

  const statsByLayerId: Record<string, LayerPixelStats> = {};

  for (const layer of params.layers) {
    ctx.clearRect(0, 0, sampleW, sampleH);

    if (layer.type === 'image') {
      const img = layer.rasterDataUrl ? await loadImageElement(layer.rasterDataUrl) : baseImg;
      ctx.drawImage(img, 0, 0, sampleW, sampleH);
      const data = ctx.getImageData(0, 0, sampleW, sampleH).data;
      statsByLayerId[layer.id] = computeLayerPixelStats(data, sampleW, sampleH);
    } else if (layer.type === 'paint' && layer.rasterDataUrl) {
      const img = await loadImageElement(layer.rasterDataUrl);
      ctx.drawImage(img, 0, 0, sampleW, sampleH);
      const data = ctx.getImageData(0, 0, sampleW, sampleH).data;
      statsByLayerId[layer.id] = computeLayerPixelStats(data, sampleW, sampleH);
    } else if (layer.type === 'shape') {
      const sx = (layer.x ?? 0.2) * sampleW;
      const sy = (layer.y ?? 0.2) * sampleH;
      const sw = (layer.width ?? 0.3) * sampleW;
      const sh = (layer.height ?? 0.2) * sampleH;
      ctx.fillStyle = layer.fillColor ?? 'rgba(245, 158, 11, 0.85)';
      ctx.fillRect(sx, sy, sw, sh);
      const data = ctx.getImageData(0, 0, sampleW, sampleH).data;
      statsByLayerId[layer.id] = computeLayerPixelStats(data, sampleW, sampleH);
    } else if (layer.type === 'text' && layer.textContent) {
      ctx.fillStyle = layer.textColor ?? '#ffffff';
      ctx.fillRect(sampleW * 0.25, sampleH * 0.4, sampleW * 0.5, sampleH * 0.2);
      const data = ctx.getImageData(0, 0, sampleW, sampleH).data;
      statsByLayerId[layer.id] = computeLayerPixelStats(data, sampleW, sampleH);
    } else {
      statsByLayerId[layer.id] = baseStats;
    }
  }

  return autoBlendLayerStack(params.layers, statsByLayerId, baseStats);
}
