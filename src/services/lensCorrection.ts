import { ExifMetadata, LensCorrectionParams } from '../types/editor';

export interface ExifLensCorrectionResult extends LensCorrectionParams {
  summary: string;
  detectedFocalMm: number | null;
  detectedFStop: number | null;
  hasExifData: boolean;
}

export interface LowLightNoiseProfile {
  shadowNoiseScore: number; // 0-100
  suggestedDenoise: number; // 0-100
  lightingLabel: string;
  isoNumber: number | null;
}

function parseFocalLengthMm(raw?: string): number | null {
  if (!raw) return null;
  const match = raw.match(/(\d+(?:\.\d+)?)\s*mm/i) ?? raw.match(/^(\d+(?:\.\d+)?)$/);
  if (!match) return null;
  const val = parseFloat(match[1]);
  return Number.isFinite(val) && val > 0 ? val : null;
}

function parseApertureFStop(raw?: string): number | null {
  if (!raw) return null;
  const match = raw.match(/f\s*\/?\s*(\d+(?:\.\d+)?)/i) ?? raw.match(/(\d+(?:\.\d+)?)/);
  if (!match) return null;
  const val = parseFloat(match[1]);
  return Number.isFinite(val) && val > 0 ? val : null;
}

function parseIsoValue(raw?: string): number | null {
  if (!raw) return null;
  const match = raw.match(/(\d{2,6})/);
  if (!match) return null;
  const val = parseInt(match[1], 10);
  return Number.isFinite(val) && val > 0 ? val : null;
}

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

/**
 * Computes optical lens correction values (geometric distortion, lateral chromatic
 * aberration removal, and corner vignette illumination recovery) from EXIF camera metadata.
 */
export function computeExifLensCorrection(exif?: ExifMetadata): ExifLensCorrectionResult {
  const focalMm = parseFocalLengthMm(exif?.focalLength) ?? parseFocalLengthMm(exif?.lens);
  const fStop = parseApertureFStop(exif?.aperture);
  const lensStr = (exif?.lens ?? '').toLowerCase();
  const cameraStr = (exif?.cameraMakeModel ?? '').toLowerCase();

  const hasExifData = Boolean(
    exif && (exif.cameraMakeModel || exif.lens || exif.focalLength || exif.aperture)
  );

  // Base optical characteristics by focal length
  let distortion = 8;
  let chromaticAberration = 32;
  let vignetteCorrection = 36;

  if (focalMm !== null) {
    if (focalMm <= 24) {
      // Ultra-wide lenses exhibit barrel distortion and strong corner light falloff
      distortion = 22;
      chromaticAberration = 56;
      vignetteCorrection = 58;
    } else if (focalMm <= 38) {
      // Wide-angle primes/zooms (e.g. 28mm Summilux, 35mm f/1.8)
      distortion = 14;
      chromaticAberration = 44;
      vignetteCorrection = 46;
    } else if (focalMm <= 65) {
      // Standard 50mm range
      distortion = 5;
      chromaticAberration = 28;
      vignetteCorrection = 32;
    } else {
      // Telephoto / portrait (85mm, 120mm) exhibits mild pincushion distortion & low CA
      distortion = -6;
      chromaticAberration = 18;
      vignetteCorrection = 24;
    }
  }

  // Aperture optical falloff: wide-open apertures show greater corner vignetting & lateral CA
  if (fStop !== null) {
    if (fStop <= 1.8) {
      vignetteCorrection += 22;
      chromaticAberration += 16;
    } else if (fStop <= 2.8) {
      vignetteCorrection += 12;
      chromaticAberration += 10;
    } else if (fStop >= 5.6) {
      vignetteCorrection -= 12;
      chromaticAberration -= 8;
    }
  }

  // Lens construction heuristics (macro / zoom / compact)
  if (lensStr.includes('macro')) {
    distortion = Math.round(distortion * 0.25);
    chromaticAberration -= 6;
  } else if (lensStr.includes('24-70') || lensStr.includes('24-105') || lensStr.includes('zoom')) {
    distortion += focalMm !== null && focalMm < 40 ? 4 : -2;
    chromaticAberration += 8;
  }

  if (cameraStr.includes('device camera') || cameraStr.includes('phone') || cameraStr.includes('iphone') || cameraStr.includes('pixel')) {
    distortion = Math.max(distortion, 12);
    chromaticAberration = Math.max(chromaticAberration, 40);
    vignetteCorrection = Math.max(vignetteCorrection, 34);
  }

  distortion = clamp(Math.round(distortion), -50, 50);
  chromaticAberration = clamp(Math.round(chromaticAberration), 0, 100);
  vignetteCorrection = clamp(Math.round(vignetteCorrection), 0, 100);

  const labelParts = [
    exif?.cameraMakeModel,
    exif?.lens,
    exif?.focalLength,
    exif?.aperture,
  ].filter(Boolean);
  const profileLabel = labelParts.length > 0 ? labelParts.join(' · ') : 'Generic Optical Profile';

  const distortionDesc =
    distortion > 4
      ? `Barrel fix (+${distortion})`
      : distortion < -4
        ? `Pincushion fix (${distortion})`
        : 'Neutral geometry';

  const summary = hasExifData
    ? `${distortionDesc}, CA suppression ${chromaticAberration}%, corner light recovery ${vignetteCorrection}%.`
    : `Applied balanced standard optical correction (${distortionDesc}, CA ${chromaticAberration}%, Vignette +${vignetteCorrection}%).`;

  return {
    enabled: true,
    distortion,
    chromaticAberration,
    vignetteCorrection,
    profileLabel,
    summary,
    detectedFocalMm: focalMm,
    detectedFStop: fStop,
    hasExifData,
  };
}

/**
 * Estimates shadow/low-light sensor noise vs structural edge detail from a pixel buffer
 * and optional EXIF ISO metadata.
 */
export function analyzeLowLightNoiseProfile(
  pixels: Uint8ClampedArray,
  width: number,
  height: number,
  isoRaw?: string
): LowLightNoiseProfile {
  const isoNumber = parseIsoValue(isoRaw);
  let darkPixels = 0;
  let lumSum = 0;
  let chromaDiffSum = 0;
  let flatJitterSum = 0;
  let flatCount = 0;

  const step = Math.max(1, Math.floor(Math.min(width, height) / 90));
  for (let y = 1; y < height - 1; y += step) {
    for (let x = 1; x < width - 1; x += step) {
      const idx = (y * width + x) * 4;
      const rightIdx = (y * width + x + 1) * 4;
      const downIdx = ((y + 1) * width + x) * 4;

      const r = pixels[idx];
      const g = pixels[idx + 1];
      const b = pixels[idx + 2];
      const yVal = 0.299 * r + 0.587 * g + 0.114 * b;
      lumSum += yVal;
      if (yVal < 88) darkPixels++;

      const ry = 0.299 * pixels[rightIdx] + 0.587 * pixels[rightIdx + 1] + 0.114 * pixels[rightIdx + 2];
      const dy = 0.299 * pixels[downIdx] + 0.587 * pixels[downIdx + 1] + 0.114 * pixels[downIdx + 2];

      const lGrad = Math.max(Math.abs(yVal - ry), Math.abs(yVal - dy));
      const cDiff =
        Math.abs((r - b) - (pixels[rightIdx] - pixels[rightIdx + 2])) +
        Math.abs((r - g) - (pixels[downIdx] - pixels[downIdx + 1]));

      chromaDiffSum += cDiff;
      if (lGrad < 18) {
        flatJitterSum += lGrad;
        flatCount++;
      }
    }
  }

  const sampledCount = Math.max(1, Math.ceil((height - 2) / step) * Math.ceil((width - 2) / step));
  const avgLum = lumSum / sampledCount;
  const darkRatio = darkPixels / sampledCount;
  const avgChromaJitter = chromaDiffSum / sampledCount;
  const avgFlatNoise = flatCount > 0 ? flatJitterSum / flatCount : 0;

  const isoBoost = isoNumber ? clamp((isoNumber - 200) / 36, 0, 32) : 0;
  const lowLightBoost = avgLum < 95 ? (95 - avgLum) * 0.45 : darkRatio * 24;
  const rawScore = avgChromaJitter * 1.15 + avgFlatNoise * 2.2 + isoBoost + lowLightBoost;
  const shadowNoiseScore = clamp(Math.round(rawScore), 4, 98);

  const suggestedDenoise = clamp(Math.round(shadowNoiseScore * 0.72), 8, 86);
  const lightingLabel =
    avgLum < 72 || (isoNumber !== null && isoNumber >= 800)
      ? 'Low-Light / High-ISO Scene'
      : avgLum < 120
        ? 'Evening / Indoor Contrast'
        : 'Well-Lit Daylight Scene';

  return {
    shadowNoiseScore,
    suggestedDenoise,
    lightingLabel,
    isoNumber,
  };
}
