import {
  AutoEnhanceMode,
  ImageMetrics,
  PresetDefinition,
  PresetParameters,
  PresetRecommendation,
} from '../types/editor';

export function analyzeImageMetrics(
  pixels: Uint8ClampedArray,
  width: number,
  height: number
): ImageMetrics {
  const totalPixels = Math.max(1, width * height);
  // Sample stride for fast large-image analysis
  const stride = Math.max(1, Math.floor(totalPixels / 15000));
  let count = 0;
  let sumLum = 0;
  let sumLumSq = 0;
  let clippedHigh = 0;
  let crushedShadow = 0;
  let warmthSum = 0;
  let satSum = 0;
  let skinCount = 0;
  let greenCount = 0;
  let blueSkyCount = 0;
  let edgeSum = 0;

  for (let idx = 0; idx < totalPixels; idx += stride) {
    const i = idx * 4;
    if (pixels[i + 3] < 20) continue;
    const r = pixels[i];
    const g = pixels[i + 1];
    const b = pixels[i + 2];
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;

    sumLum += lum;
    sumLumSq += lum * lum;
    if (lum > 240) clippedHigh++;
    if (lum < 18) crushedShadow++;
    warmthSum += r - b;

    const maxC = Math.max(r, g, b);
    const minC = Math.min(r, g, b);
    const sat = maxC > 0 ? (maxC - minC) / maxC : 0;
    satSum += sat;

    // Heuristic skin-tone detection (YCbCr-inspired RGB bounds)
    if (r > 95 && g > 40 && b > 20 && r > g && r > b && Math.abs(r - g) > 15 && maxC - minC > 15) {
      skinCount++;
    }
    // Foliage green detection
    if (g > r + 10 && g > b + 8 && g > 45) {
      greenCount++;
    }
    // Sky / ocean blue detection
    if (b > r + 15 && b >= g && lum > 70) {
      blueSkyCount++;
    }

    // Horizontal edge detail estimate
    if (idx + 1 < totalPixels) {
      const ni = (idx + 1) * 4;
      const nLum = 0.299 * pixels[ni] + 0.587 * pixels[ni + 1] + 0.114 * pixels[ni + 2];
      edgeSum += Math.abs(lum - nLum);
    }

    count++;
  }

  const n = Math.max(1, count);
  const avgLum = sumLum / n;
  const variance = Math.max(0, sumLumSq / n - avgLum * avgLum);

  return {
    avgLuminance: avgLum,
    contrastSpread: Math.sqrt(variance),
    highlightClipRatio: clippedHigh / n,
    shadowCrushRatio: crushedShadow / n,
    warmthBalance: warmthSum / n,
    avgSaturation: satSum / n,
    skinToneRatio: skinCount / n,
    greenRatio: greenCount / n,
    blueSkyRatio: blueSkyCount / n,
    edgeDetail: edgeSum / n,
  };
}

/**
 * Intelligent offline Smart Auto-Enhance preserving skin tones and natural color balance
 */
export function computeAutoEnhance(
  metrics: ImageMetrics,
  mode: AutoEnhanceMode
): Partial<PresetParameters> {
  const modeGain = mode === 'natural' ? 0.65 : mode === 'balanced' ? 1.0 : 1.35;

  // Target average luminance around 126
  const lumDelta = (126 - metrics.avgLuminance) / 3.2;
  const exposure = Math.round(Math.max(-24, Math.min(24, lumDelta * 0.65 * modeGain)));

  // Contrast recovery when histogram is flat (< 48 std dev)
  const contrastDelta = metrics.contrastSpread < 50 ? (50 - metrics.contrastSpread) * 0.55 : -4;
  const contrast = Math.round(Math.max(-12, Math.min(26, contrastDelta * modeGain)));

  // Highlight and shadow recovery
  const highlights = metrics.highlightClipRatio > 0.04 ? Math.round(-22 * modeGain) : Math.round(-8 * modeGain);
  const shadows = metrics.shadowCrushRatio > 0.08 ? Math.round(24 * modeGain) : Math.round(10 * modeGain);

  // Subtle white balance neutralization (gentle so sunset/warm scenes stay intentional)
  const rawTempCorrection = -metrics.warmthBalance * 0.16;
  const temperature = Math.round(Math.max(-12, Math.min(12, rawTempCorrection)));

  // Protect skin tones from aggressive saturation
  const hasSkin = metrics.skinToneRatio > 0.16;
  const vibranceBase = metrics.avgSaturation < 0.28 ? 20 : 11;
  const vibrance = Math.round((hasSkin ? vibranceBase * 0.72 : vibranceBase) * modeGain);
  const saturation = mode === 'vibrant' ? (hasSkin ? 6 : 12) : mode === 'balanced' ? (hasSkin ? 2 : 5) : 0;

  const clarity = Math.round((hasSkin ? 5 : 12) * modeGain);
  const sharpen = Math.round((metrics.edgeDetail < 14 ? 18 : 10) * modeGain);
  const denoise = metrics.avgLuminance < 85 ? 14 : 6;

  return {
    exposure,
    contrast,
    highlights,
    shadows,
    temperature,
    vibrance,
    saturation,
    clarity,
    sharpen,
    denoise,
  };
}

/**
 * Signature Feature (Offline Engine): "Recommend a Preset for My Photo"
 * Analyzes image metrics and scores all presets to return the top 5 most suitable matches.
 */
export function recommendPresetsOffline(
  metrics: ImageMetrics,
  presets: PresetDefinition[]
): {
  detectedSubject: string;
  sceneSummary: string;
  recommendations: PresetRecommendation[];
} {
  let detectedSubject = 'General Photography';
  let sceneSummary = 'Balanced exposure with moderate dynamic range and natural color distribution.';

  const isPortrait = metrics.skinToneRatio > 0.18;
  const isLandscape = metrics.greenRatio + metrics.blueSkyRatio > 0.22;
  const isLowLight = metrics.avgLuminance < 85;
  const isBrightMinimal = metrics.avgLuminance > 155 && metrics.avgSaturation < 0.22;
  const isWarmFoodOrInterior = metrics.warmthBalance > 18 && metrics.avgSaturation > 0.25 && !isPortrait;

  if (isPortrait) {
    detectedSubject = 'Portrait & People';
    sceneSummary = 'Detected natural skin tones and subject-focused framing; softer highlights and flattering color balance are ideal.';
  } else if (isLandscape) {
    detectedSubject = 'Landscape & Nature';
    sceneSummary = 'Rich sky and foliage hues detected; crisp clarity, sky depth, and balanced dynamic range will elevate the scene.';
  } else if (isLowLight) {
    detectedSubject = 'Night & Moody Street';
    sceneSummary = 'Low-key ambient exposure with deep shadows; cinematic contrast and shadow detail lift will shine here.';
  } else if (isBrightMinimal) {
    detectedSubject = 'Product & Studio';
    sceneSummary = 'Clean high-key luminance with neutral tones; crisp studio contrast and commercial clarity are recommended.';
  } else if (isWarmFoodOrInterior) {
    detectedSubject = 'Culinary & Warm Editorial';
    sceneSummary = 'Warm amber tones and rich textures detected; appetizing midtone warmth and subtle micro-contrast fit best.';
  }

  const scored: PresetRecommendation[] = presets.map((preset) => {
    let score = 40;
    let reason = preset.description;
    let suggestedIntensity = 80;

    if (isPortrait) {
      if (preset.category === 'Portrait') {
        score += 45;
        reason = 'Tailored for natural skin tones while gently lifting facial shadow detail.';
        suggestedIntensity = 78;
      } else if (preset.category === 'Wedding' || preset.category === 'Fashion') {
        score += 34;
        reason = 'Adds flattering editorial highlights without over-saturating skin.';
        suggestedIntensity = 75;
      } else if (preset.category === 'Black & White') {
        score += 24;
        reason = 'Transforms the portrait into a timeless tonal monochrome study.';
        suggestedIntensity = 85;
      }
    } else if (isLandscape) {
      if (preset.category === 'Landscape') {
        score += 48;
        reason = 'Enhances sky depth, foliage richness, and horizon clarity.';
        suggestedIntensity = 82;
      } else if (preset.category === 'Cinematic') {
        score += 30;
        reason = 'Introduces dramatic cinematic color separation across terrain and sky.';
        suggestedIntensity = 72;
      } else if (preset.category === 'Warm & Cool') {
        score += 22;
      }
    } else if (isLowLight) {
      if (preset.category === 'Night Photography' || preset.category === 'Street Photography') {
        score += 46;
        reason = 'Designed for evening reflections, shadow recovery, and atmospheric street contrast.';
        suggestedIntensity = 84;
      } else if (preset.category === 'Cinematic') {
        score += 38;
        reason = 'Shapes deep shadows and warm highlights into a filmic night mood.';
        suggestedIntensity = 80;
      }
    } else if (isBrightMinimal) {
      if (preset.category === 'Product' || preset.category === 'Architecture') {
        score += 46;
        reason = 'Preserves neutral studio whites while sharpening surface texture and micro-contrast.';
        suggestedIntensity = 80;
      } else if (preset.category === 'Social Media') {
        score += 32;
      }
    } else if (isWarmFoodOrInterior) {
      if (preset.category === 'Food') {
        score += 48;
        reason = 'Brings out natural golden culinary warmth and crisp surface textures.';
        suggestedIntensity = 85;
      } else if (preset.category === 'Vintage & Film') {
        score += 30;
        reason = 'Complements warm ambient tones with subtle analog film roll-off.';
        suggestedIntensity = 75;
      }
    } else {
      if (preset.category === 'Cinematic' || preset.category === 'Social Media' || preset.category === 'Vintage & Film') {
        score += 32;
      }
    }

    // Dynamic adjustment fit based on contrast & brightness
    if (metrics.avgLuminance < 100 && (preset.parameters.exposure ?? 0) > 4) score += 10;
    if (metrics.contrastSpread < 42 && (preset.parameters.contrast ?? 0) > 8) score += 10;
    if (metrics.highlightClipRatio > 0.05 && (preset.parameters.highlights ?? 0) < -10) score += 8;

    return {
      presetId: preset.id,
      reason,
      suggestedIntensity,
      score,
    };
  });

  scored.sort((a, b) => b.score - a.score);

  // Ensure diverse categories in top 5 while keeping highest relevance
  const top5: PresetRecommendation[] = [];
  const categoryCount = new Map<string, number>();

  for (const item of scored) {
    const preset = presets.find((p) => p.id === item.presetId);
    if (!preset) continue;
    const count = categoryCount.get(preset.category) ?? 0;
    if (count < 2) {
      top5.push(item);
      categoryCount.set(preset.category, count + 1);
    }
    if (top5.length === 5) break;
  }

  return {
    detectedSubject,
    sceneSummary,
    recommendations: top5,
  };
}
