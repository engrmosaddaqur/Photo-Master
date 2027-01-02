export interface ClippingPreviewOptions {
  shadows: boolean;
  highlights: boolean;
  shadowThreshold?: number;
  highlightThreshold?: number;
}

export interface ClippingStats {
  totalPixels: number;
  shadowClipped: number;
  highlightClipped: number;
  shadowPct: number;
  highlightPct: number;
}

export const DEFAULT_SHADOW_CLIP_THRESHOLD = 4;
export const DEFAULT_HIGHLIGHT_CLIP_THRESHOLD = 251;

/** Pure helper: computes crushed-shadow and blown-highlight percentages from RGBA pixels. */
export function computeClippingStats(
  rgba: Uint8ClampedArray,
  shadowThreshold = DEFAULT_SHADOW_CLIP_THRESHOLD,
  highlightThreshold = DEFAULT_HIGHLIGHT_CLIP_THRESHOLD
): ClippingStats {
  const totalPixels = Math.floor(rgba.length / 4);
  if (totalPixels === 0) {
    return { totalPixels: 0, shadowClipped: 0, highlightClipped: 0, shadowPct: 0, highlightPct: 0 };
  }
  let shadowClipped = 0;
  let highlightClipped = 0;
  for (let i = 0; i < rgba.length; i += 4) {
    const a = rgba[i + 3];
    if (a < 16) continue;
    const r = rgba[i];
    const g = rgba[i + 1];
    const b = rgba[i + 2];
    const maxC = r >= g && r >= b ? r : g >= b ? g : b;
    const minC = r <= g && r <= b ? r : g <= b ? g : b;
    if (maxC <= shadowThreshold) {
      shadowClipped++;
    } else if (minC >= highlightThreshold || (r >= highlightThreshold && g >= highlightThreshold && b >= highlightThreshold)) {
      highlightClipped++;
    }
  }
  return {
    totalPixels,
    shadowClipped,
    highlightClipped,
    shadowPct: Number(((shadowClipped / totalPixels) * 100).toFixed(2)),
    highlightPct: Number(((highlightClipped / totalPixels) * 100).toFixed(2)),
  };
}

/**
 * Pure helper: writes a live clipping mask into `dest` RGBA buffer.
 * - Blown highlights (>= highlightThreshold): vivid red [255, 45, 85, 210]
 * - Crushed shadows (<= shadowThreshold): electric sky-blue [56, 189, 248, 210]
 * - Normal midtones: transparent [0, 0, 0, 0]
 */
export function applyClippingOverlayToImageData(
  source: Uint8ClampedArray,
  dest: Uint8ClampedArray,
  options: ClippingPreviewOptions
): ClippingStats {
  const shadowThreshold = options.shadowThreshold ?? DEFAULT_SHADOW_CLIP_THRESHOLD;
  const highlightThreshold = options.highlightThreshold ?? DEFAULT_HIGHLIGHT_CLIP_THRESHOLD;
  const totalPixels = Math.floor(source.length / 4);
  let shadowClipped = 0;
  let highlightClipped = 0;

  for (let i = 0; i < source.length; i += 4) {
    const a = source[i + 3];
    if (a < 16) {
      dest[i] = 0;
      dest[i + 1] = 0;
      dest[i + 2] = 0;
      dest[i + 3] = 0;
      continue;
    }
    const r = source[i];
    const g = source[i + 1];
    const b = source[i + 2];
    const isShadow = r <= shadowThreshold && g <= shadowThreshold && b <= shadowThreshold;
    const isHighlight = r >= highlightThreshold && g >= highlightThreshold && b >= highlightThreshold;

    if (isShadow) {
      shadowClipped++;
      if (options.shadows) {
        dest[i] = 56;
        dest[i + 1] = 189;
        dest[i + 2] = 248;
        dest[i + 3] = 210;
        continue;
      }
    } else if (isHighlight) {
      highlightClipped++;
      if (options.highlights) {
        dest[i] = 255;
        dest[i + 1] = 45;
        dest[i + 2] = 85;
        dest[i + 3] = 210;
        continue;
      }
    }
    dest[i] = 0;
    dest[i + 1] = 0;
    dest[i + 2] = 0;
    dest[i + 3] = 0;
  }

  return {
    totalPixels,
    shadowClipped,
    highlightClipped,
    shadowPct: totalPixels > 0 ? Number(((shadowClipped / totalPixels) * 100).toFixed(2)) : 0,
    highlightPct: totalPixels > 0 ? Number(((highlightClipped / totalPixels) * 100).toFixed(2)) : 0,
  };
}
