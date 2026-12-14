import {
  AiResolutionAnalysis,
  AutoCropSuggestion,
  AutoEnhanceMode,
  CropRect,
  ImageMetadata,
  ImageMetrics,
  PresetDefinition,
  PresetParameters,
  PresetRecommendation,
} from '../types/editor';

export function extractImageMetadata(fileName: string, width: number, height: number): ImageMetadata {
  const safeW = Math.max(1, width);
  const safeH = Math.max(1, height);
  const ratio = Number((safeW / safeH).toFixed(2));
  const orientation: ImageMetadata['orientation'] =
    ratio > 1.08 ? 'landscape' : ratio < 0.92 ? 'portrait' : 'square';
  const megapixels = Number(((safeW * safeH) / 1_000_000).toFixed(2));
  return {
    fileName,
    width: safeW,
    height: safeH,
    aspectRatio: ratio,
    orientation,
    megapixels,
  };
}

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
 * Analyzes image metadata (orientation, resolution, filename cues) plus brightness/contrast/color
 * metrics and scores all presets to return the top 5 most suitable matches.
 */
export function recommendPresetsOffline(
  metrics: ImageMetrics,
  presets: PresetDefinition[],
  metadata?: ImageMetadata
): {
  detectedSubject: string;
  sceneSummary: string;
  brightnessLabel: string;
  contrastLabel: string;
  recommendations: PresetRecommendation[];
} {
  let detectedSubject = 'General Photography';
  let sceneSummary = 'Balanced exposure with moderate dynamic range and natural color distribution.';

  const brightnessLabel =
    metrics.avgLuminance < 80
      ? 'Low-Key / Dark'
      : metrics.avgLuminance > 165
        ? 'High-Key / Bright'
        : 'Balanced Exposure';
  const contrastLabel =
    metrics.contrastSpread < 38
      ? 'Soft / Flat Contrast'
      : metrics.contrastSpread > 62
        ? 'High / Punchy Contrast'
        : 'Moderate Contrast';

  const nameLower = metadata?.fileName.toLowerCase() ?? '';
  const hasKeyword = (...words: string[]) => words.some((w) => nameLower.includes(w));

  const isPortrait =
    metrics.skinToneRatio > 0.18 ||
    hasKeyword('portrait', 'face', 'selfie', 'headshot', 'bride', 'wedding') ||
    (metadata?.orientation === 'portrait' && metrics.skinToneRatio > 0.08);
  const isWedding = hasKeyword('wedding', 'bride', 'groom', 'ceremony');
  const isFood = hasKeyword('food', 'espresso', 'coffee', 'meal', 'dish', 'cafe', 'cake');
  const isProduct = hasKeyword('product', 'watch', 'bottle', 'shoe', 'studio', 'minimal');
  const isLandscape =
    !isPortrait &&
    (metrics.greenRatio + metrics.blueSkyRatio > 0.22 ||
      hasKeyword('landscape', 'mountain', 'alpine', 'lake', 'sunset', 'forest', 'beach') ||
      (metadata?.orientation === 'landscape' && metrics.blueSkyRatio > 0.1));
  const isLowLight = metrics.avgLuminance < 85 || hasKeyword('night', 'evening', 'rain', 'neon', 'street');
  const isBrightMinimal =
    (metrics.avgLuminance > 155 && metrics.avgSaturation < 0.22) || isProduct;
  const isWarmFoodOrInterior =
    isFood || (metrics.warmthBalance > 18 && metrics.avgSaturation > 0.25 && !isPortrait);

  if (isWedding) {
    detectedSubject = 'Wedding & Celebration';
    sceneSummary = `Romantic skin tones with ${brightnessLabel.toLowerCase()} and ${contrastLabel.toLowerCase()}; airy highlights and timeless film roll-off fit best.`;
  } else if (isPortrait) {
    detectedSubject = 'Portrait & People';
    sceneSummary = `Detected natural skin tones (${metadata?.orientation ?? 'framed'}) with ${brightnessLabel.toLowerCase()}; softer highlights and flattering color balance are ideal.`;
  } else if (isLandscape) {
    detectedSubject = 'Landscape & Nature';
    sceneSummary = `Rich sky and terrain tones (${metadata ? `${metadata.width}×${metadata.height}` : 'widescreen'}) with ${contrastLabel.toLowerCase()}; crisp clarity and sky depth elevate the scene.`;
  } else if (isLowLight) {
    detectedSubject = 'Night & Moody Street';
    sceneSummary = `${brightnessLabel} exposure with ${contrastLabel.toLowerCase()}; cinematic contrast and shadow detail recovery will shine here.`;
  } else if (isBrightMinimal) {
    detectedSubject = 'Product & Studio';
    sceneSummary = `Clean ${brightnessLabel.toLowerCase()} tones with neutral surfaces; crisp studio contrast and commercial clarity are recommended.`;
  } else if (isWarmFoodOrInterior) {
    detectedSubject = 'Culinary & Warm Editorial';
    sceneSummary = `Warm amber tones with ${contrastLabel.toLowerCase()}; appetizing midtone warmth and subtle micro-contrast fit best.`;
  }

  const scored: PresetRecommendation[] = presets.map((preset) => {
    let score = 40;
    let reason = preset.description;
    let suggestedIntensity = 80;

    if (isWedding) {
      if (preset.category === 'Wedding') {
        score += 50;
        reason = 'Crafted for luminous wedding whites and natural, glowing skin tones.';
        suggestedIntensity = 82;
      } else if (preset.category === 'Portrait') {
        score += 38;
        reason = 'Preserves natural complexion while softening contrast.';
        suggestedIntensity = 76;
      } else if (preset.category === 'Vintage & Film') {
        score += 28;
      }
    } else if (isPortrait) {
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

    // Metadata aspect-ratio boost (square -> Social/Product, widescreen -> Cinematic/Landscape, vertical -> Portrait/Fashion)
    if (metadata) {
      if (metadata.orientation === 'landscape' && (preset.category === 'Cinematic' || preset.category === 'Landscape')) {
        score += 6;
      } else if (metadata.orientation === 'portrait' && (preset.category === 'Portrait' || preset.category === 'Fashion')) {
        score += 6;
      } else if (metadata.orientation === 'square' && (preset.category === 'Product' || preset.category === 'Social Media')) {
        score += 6;
      }
    }

    // Dynamic adjustment fit based on brightness & contrast metrics
    if (metrics.avgLuminance < 100 && (preset.parameters.exposure ?? 0) > 4) {
      score += 12;
      suggestedIntensity = Math.min(92, suggestedIntensity + 5);
    }
    if (metrics.avgLuminance > 165 && (preset.parameters.highlights ?? 0) < -8) {
      score += 10;
    }
    if (metrics.contrastSpread < 42 && (preset.parameters.contrast ?? 0) > 8) {
      score += 12;
    }
    if (metrics.contrastSpread > 64 && (preset.parameters.fade ?? 0) > 8) {
      score += 8;
    }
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
    brightnessLabel,
    contrastLabel,
    recommendations: top5,
  };
}

function buildAspectCropAroundPoint(
  imgWidth: number,
  imgHeight: number,
  targetRatio: number,
  centerX: number,
  centerY: number,
  fillScale = 0.94
): CropRect {
  const safeW = Math.max(1, imgWidth);
  const safeH = Math.max(1, imgHeight);
  const currentRatio = safeW / safeH;

  let normW: number;
  let normH: number;
  if (currentRatio > targetRatio) {
    // Source is wider than target -> fit height, shrink width
    normH = fillScale;
    normW = Math.min(1, (normH * safeH * targetRatio) / safeW);
  } else {
    // Source is taller than target -> fit width, shrink height
    normW = fillScale;
    normH = Math.min(1, (normW * safeW) / (targetRatio * safeH));
  }

  const x = Math.max(0, Math.min(1 - normW, centerX - normW / 2));
  const y = Math.max(0, Math.min(1 - normH, centerY - normH / 2));

  return {
    x: Number(x.toFixed(4)),
    y: Number(y.toFixed(4)),
    width: Number(normW.toFixed(4)),
    height: Number(normH.toFixed(4)),
  };
}

/**
 * Composition-Aware Auto-Crop Analyzer:
 * Detects subject saliency (skin tones, local edge energy, saturation contrast)
 * to locate the primary subject's center of mass and suggest ranked standard aspect ratios.
 */
export function computeAutoCropSuggestions(
  pixels: Uint8ClampedArray,
  width: number,
  height: number,
  originalWidth = width,
  originalHeight = height
): {
  subjectType: string;
  subjectCenter: { x: number; y: number };
  suggestions: AutoCropSuggestion[];
} {
  const safeW = Math.max(2, width);
  const safeH = Math.max(2, height);
  let totalWeight = 0;
  let sumX = 0;
  let sumY = 0;
  let skinWeightSum = 0;
  let upperHalfEnergy = 0;
  let lowerHalfEnergy = 0;
  let horizonSpread = 0;

  const strideY = Math.max(1, Math.floor(safeH / 64));
  const strideX = Math.max(1, Math.floor(safeW / 64));

  for (let y = 0; y < safeH; y += strideY) {
    for (let x = 0; x < safeW; x += strideX) {
      const i = (y * safeW + x) * 4;
      if (pixels[i + 3] < 20) continue;
      const r = pixels[i];
      const g = pixels[i + 1];
      const b = pixels[i + 2];
      const maxC = Math.max(r, g, b);
      const minC = Math.min(r, g, b);
      const sat = maxC > 0 ? (maxC - minC) / maxC : 0;

      // Local edge detail
      const nx = Math.min(safeW - 1, x + strideX);
      const ni = (y * safeW + nx) * 4;
      const edge =
        (Math.abs(r - pixels[ni]) + Math.abs(g - pixels[ni + 1]) + Math.abs(b - pixels[ni + 2])) / 765;

      const isSkin = r > 95 && g > 40 && b > 20 && r > g && r > b && Math.abs(r - g) > 15 && maxC - minC > 15;
      const skinBoost = isSkin ? 2.4 : 0;

      // Center bias (avoid edge vignetting dominating)
      const dx = x / safeW - 0.5;
      const dy = y / safeH - 0.5;
      const centerWeight = 1 - Math.min(0.65, Math.sqrt(dx * dx + dy * dy));

      const w = Math.max(0.05, (edge * 1.8 + sat * 0.9 + skinBoost) * centerWeight);
      totalWeight += w;
      sumX += (x / safeW) * w;
      sumY += (y / safeH) * w;
      if (isSkin) skinWeightSum += w;
      if (y < safeH * 0.5) upperHalfEnergy += edge;
      else lowerHalfEnergy += edge;
      if (Math.abs(y / safeH - 0.5) < 0.22) horizonSpread += edge;
    }
  }

  const cx = totalWeight > 0 ? Math.max(0.2, Math.min(0.8, sumX / totalWeight)) : 0.5;
  const cy = totalWeight > 0 ? Math.max(0.2, Math.min(0.8, sumY / totalWeight)) : 0.5;
  const skinShare = totalWeight > 0 ? skinWeightSum / totalWeight : 0;
  const isPortraitSubject = skinShare > 0.22;
  const origRatio = originalWidth / Math.max(1, originalHeight);
  const isWideScene = origRatio >= 1.25 || horizonSpread > (upperHalfEnergy + lowerHalfEnergy) * 0.35;

  const candidates: Array<{
    id: string;
    aspectRatio: AutoCropSuggestion['aspectRatio'];
    ratioNum: number;
    label: string;
    platformHint: string;
    baseScore: number;
    reason: string;
  }> = [
    {
      id: 'autocrop-4-5',
      aspectRatio: '4:5',
      ratioNum: 4 / 5,
      label: '4:5 Instagram Portrait',
      platformHint: 'Instagram Feed',
      baseScore: isPortraitSubject ? 94 : origRatio < 1.1 ? 88 : 78,
      reason: isPortraitSubject
        ? 'Frames portrait subject vertically along the upper-third focal plane for Instagram.'
        : 'Tall vertical crop that maximizes mobile screen real estate around your main subject.',
    },
    {
      id: 'autocrop-16-9',
      aspectRatio: '16:9',
      ratioNum: 16 / 9,
      label: '16:9 Cinematic Frame',
      platformHint: 'Cinema & YouTube',
      baseScore: !isPortraitSubject && isWideScene ? 93 : origRatio > 1.3 ? 86 : 72,
      reason:
        'Widescreen theatrical crop anchored on horizon depth and horizontal subject balance.',
    },
    {
      id: 'autocrop-1-1',
      aspectRatio: '1:1',
      ratioNum: 1,
      label: '1:1 Square Composition',
      platformHint: 'Product & Profile',
      baseScore: Math.abs(origRatio - 1) < 0.2 ? 91 : 83,
      reason: 'Symmetrical square frame centered cleanly on the detected focal mass.',
    },
    {
      id: 'autocrop-3-4',
      aspectRatio: '3:4',
      ratioNum: 3 / 4,
      label: '3:4 Classic Editorial',
      platformHint: 'Portrait Print',
      baseScore: isPortraitSubject ? 89 : 75,
      reason: 'Balanced classic magazine portrait framing preserving headroom.',
    },
    {
      id: 'autocrop-3-2',
      aspectRatio: '3:2',
      ratioNum: 3 / 2,
      label: '3:2 DSLR Standard',
      platformHint: '35mm Print',
      baseScore: origRatio > 1.2 ? 84 : 74,
      reason: 'Traditional 35mm photography framing around the Rule-of-Thirds focal center.',
    },
  ];

  const suggestions: AutoCropSuggestion[] = candidates
    .map((c) => ({
      id: c.id,
      aspectRatio: c.aspectRatio,
      label: c.label,
      platformHint: c.platformHint,
      reason: c.reason,
      confidence: Math.min(98, Math.round(c.baseScore)),
      crop: buildAspectCropAroundPoint(originalWidth, originalHeight, c.ratioNum, cx, cy),
      subjectCenter: { x: Number(cx.toFixed(3)), y: Number(cy.toFixed(3)) },
    }))
    .sort((a, b) => b.confidence - a.confidence);

  return {
    subjectType: isPortraitSubject
      ? 'Portrait / Subject-Focused'
      : isWideScene
        ? 'Landscape / Wide Composition'
        : 'Centered Editorial',
    subjectCenter: { x: Number(cx.toFixed(3)), y: Number(cy.toFixed(3)) },
    suggestions,
  };
}

/**
 * Offline pixel-metrics resolution & sharpness analyzer recommending super-resolution scale and preset.
 */
export function analyzeResolutionLocally(
  metrics: ImageMetrics,
  width: number,
  height: number
): AiResolutionAnalysis {
  const longEdge = Math.max(width, height);
  const sharpnessScore = Math.max(
    12,
    Math.min(96, Math.round(metrics.edgeDetail * 2.4 + metrics.contrastSpread * 0.35))
  );

  let recommendedScale: AiResolutionAnalysis['recommendedScale'] = '2x';
  if (longEdge < 720) recommendedScale = '4x';
  else if (longEdge < 1800) recommendedScale = '2x';
  else if (longEdge < 3200) recommendedScale = '4k';
  else recommendedScale = '1x';

  const isPortrait = metrics.skinToneRatio > 0.14;
  const isSoft = sharpnessScore < 42;
  const isHighContrastGraphic = metrics.edgeDetail > 26 && metrics.avgSaturation < 0.18;

  let recommendedPresetId: AiResolutionAnalysis['recommendedPresetId'] = 'hd-clarity';
  let detailBoost = 62;
  let denoisePrepass = 26;
  let haloSuppression = 74;
  let microContrast = 38;
  let subjectFocus = 'General Photography';
  let artifactSeverity = isSoft ? 'Moderate Softness / Compression' : 'Clean Source Detail';

  if (isHighContrastGraphic) {
    recommendedPresetId = 'text-crisp';
    detailBoost = 82;
    denoisePrepass = 18;
    haloSuppression = 86;
    microContrast = 52;
    subjectFocus = 'Typography / Graphics';
  } else if (isPortrait) {
    recommendedPresetId = 'portrait-recover';
    detailBoost = isSoft ? 56 : 46;
    denoisePrepass = metrics.avgLuminance < 95 ? 56 : 42;
    haloSuppression = 84;
    microContrast = 24;
    subjectFocus = 'Portrait / Skin & Eyes';
  } else if (isSoft && longEdge >= 1600) {
    recommendedPresetId = 'photo-restore';
    detailBoost = 70;
    denoisePrepass = 58;
    haloSuppression = 78;
    microContrast = 34;
    subjectFocus = 'Soft Focus Restoration';
    artifactSeverity = 'Soft Focus / Compression Halo';
  } else if (recommendedScale === '4k') {
    recommendedPresetId = 'ultra-4k-cinema';
    detailBoost = 72;
    denoisePrepass = 30;
    haloSuppression = 74;
    microContrast = 44;
    subjectFocus = 'High-Res UHD Mastering';
  }

  return {
    recommendedScale,
    recommendedPresetId,
    detailBoost,
    denoisePrepass,
    haloSuppression,
    microContrast,
    sharpnessScore,
    artifactSeverity,
    subjectFocus,
    explanation: `Detected ${width}×${height} source (${sharpnessScore}/100 acuity, ${subjectFocus.toLowerCase()}). Recommended ${recommendedScale.toUpperCase()} Catmull-Rom super-resolution with ${denoisePrepass}% pre-denoise and ${haloSuppression}% anti-ringing guard.`,
    source: 'local',
  };
}

