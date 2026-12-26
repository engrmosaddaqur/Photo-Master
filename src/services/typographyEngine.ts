/**
 * Multi-script Typography & Text-on-Path Engine
 * Provides Unicode script detection (Latin, Bangla, Arabic, CJK, Mixed),
 * RTL directionality detection, arc/path glyph placement math, and
 * paragraph line-metric calculation for accurate cross-script rendering.
 */

export type TextScript = 'latin' | 'bangla' | 'arabic' | 'cjk' | 'mixed';

export interface TextOnPathOptions {
  /** Circle/arc radius in document pixels. */
  radius: number;
  /** Starting angle in degrees (0 = 3 o'clock, -90 = top 12 o'clock). */
  startAngleDeg: number;
  /** Extra letter spacing (tracking) in document pixels between glyphs. */
  trackingPx?: number;
  /** Optional total arc span in degrees. When omitted, uses estimated glyph advance width. */
  arcSpanDeg?: number;
  /** Base font size used to approximate advance width when arcSpanDeg is omitted. */
  fontSize?: number;
  /** Reverse glyph traversal (useful for bottom-arc upright text). */
  reverse?: boolean;
}

export interface PlacedGlyph {
  char: string;
  index: number;
  x: number;
  y: number;
  /** Tangent rotation angle in degrees for upright radial placement. */
  angleDeg: number;
}

export interface ParagraphMetrics {
  lines: string[];
  lineCount: number;
  lineHeightPx: number;
  totalHeightPx: number;
  estimatedMaxWidthPx: number;
  script: TextScript;
  direction: 'ltr' | 'rtl';
}

const BANGLA_RE = /[\u0980-\u09FF]/;
const ARABIC_RE = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/;
const CJK_RE = /[\u3040-\u30FF\u3400-\u4DBF\u4E00-\u9FFF\uAC00-\uD7AF]/;
const LATIN_RE = /[A-Za-z\u00C0-\u024F]/;

/**
 * Splits a string into user-perceived grapheme clusters when Intl.Segmenter is
 * available so Bangla conjuncts/matras stay intact during arc placement.
 */
export function splitGraphemes(text: string): string[] {
  if (!text) return [];
  try {
    if (typeof Intl !== 'undefined' && typeof Intl.Segmenter === 'function') {
      const seg = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
      return Array.from(seg.segment(text), (s) => s.segment);
    }
  } catch {
    // Fall back to Unicode code point array
  }
  return Array.from(text);
}

/**
 * Detects the dominant script class present in a text run.
 */
export function detectTextScript(text: string): TextScript {
  if (!text) return 'latin';
  const hasBangla = BANGLA_RE.test(text);
  const hasArabic = ARABIC_RE.test(text);
  const hasCjk = CJK_RE.test(text);
  const hasLatin = LATIN_RE.test(text);

  const count =
    (hasBangla ? 1 : 0) +
    (hasArabic ? 1 : 0) +
    (hasCjk ? 1 : 0) +
    (hasLatin ? 1 : 0);

  if (count > 1) return 'mixed';
  if (hasBangla) return 'bangla';
  if (hasArabic) return 'arabic';
  if (hasCjk) return 'cjk';
  return 'latin';
}

/**
 * Returns true when the string contains right-to-left (Arabic/Hebrew) code points
 * as its first strong directional character or predominant script.
 */
export function isRtlScript(text: string): boolean {
  if (!text) return false;
  const hebrewRe = /[\u0590-\u05FF]/;
  for (const ch of Array.from(text)) {
    if (ARABIC_RE.test(ch) || hebrewRe.test(ch)) return true;
    if (LATIN_RE.test(ch) || BANGLA_RE.test(ch) || CJK_RE.test(ch)) return false;
  }
  return false;
}

/**
 * Computes per-glyph Cartesian coordinates (relative to circle center 0,0) and
 * tangent rotation angle for placing text along a circular arc.
 */
export function computeTextOnPathLayout(
  text: string,
  options: TextOnPathOptions
): PlacedGlyph[] {
  const glyphs = splitGraphemes(text);
  if (glyphs.length === 0) return [];

  const radius = Math.max(1, options.radius);
  const trackingPx = options.trackingPx ?? 0;
  const fontSize = Math.max(6, options.fontSize ?? 24);
  const startRad = (options.startAngleDeg * Math.PI) / 180;
  const dir = options.reverse ? -1 : 1;

  // Estimate per-glyph angular step
  let angleSteps: number[] = [];
  if (typeof options.arcSpanDeg === 'number' && Number.isFinite(options.arcSpanDeg)) {
    const spanRad = (options.arcSpanDeg * Math.PI) / 180;
    const perStep = glyphs.length > 1 ? spanRad / (glyphs.length - 1) : 0;
    angleSteps = glyphs.map((_, i) => (i === 0 ? 0 : perStep));
  } else {
    angleSteps = glyphs.map((g, i) => {
      if (i === 0) return 0;
      const isWide = CJK_RE.test(g) || BANGLA_RE.test(g);
      const isSpace = /\s/.test(g);
      const approxWidth = (isSpace ? 0.34 : isWide ? 0.88 : 0.62) * fontSize + trackingPx;
      return approxWidth / radius;
    });
  }

  let currentAngle = startRad;
  return glyphs.map((char, index) => {
    if (index > 0) {
      currentAngle += dir * angleSteps[index];
    }
    const x = Math.cos(currentAngle) * radius;
    const y = Math.sin(currentAngle) * radius;
    const tangentDeg = (currentAngle * 180) / Math.PI + (options.reverse ? -90 : 90);
    return {
      char,
      index,
      x: Math.round(x * 1000) / 1000,
      y: Math.round(y * 1000) / 1000,
      angleDeg: Math.round(tangentDeg * 1000) / 1000,
    };
  });
}

/**
 * Estimates multi-line paragraph metrics (line count, total block height,
 * estimated widest line width, dominant script, and reading direction).
 */
export function computeParagraphMetrics(
  text: string,
  fontSize: number,
  lineHeight = 1.25,
  trackingPx = 0
): ParagraphMetrics {
  const safeSize = Math.max(1, fontSize);
  const safeLineHeight = Math.max(0.6, lineHeight);
  const lines = (text ?? '').split(/\r?\n/);
  const lineHeightPx = Math.round(safeSize * safeLineHeight * 100) / 100;
  const totalHeightPx = Math.round(lines.length * lineHeightPx * 100) / 100;
  const script = detectTextScript(text);
  const direction: 'ltr' | 'rtl' = isRtlScript(text) ? 'rtl' : 'ltr';

  let maxLineWidth = 0;
  for (const line of lines) {
    const clusters = splitGraphemes(line);
    let w = 0;
    for (let i = 0; i < clusters.length; i++) {
      const ch = clusters[i];
      const factor = /\s/.test(ch) ? 0.32 : CJK_RE.test(ch) ? 0.96 : BANGLA_RE.test(ch) ? 0.72 : 0.58;
      w += safeSize * factor;
      if (i < clusters.length - 1) w += trackingPx;
    }
    if (w > maxLineWidth) maxLineWidth = w;
  }

  return {
    lines,
    lineCount: lines.length,
    lineHeightPx,
    totalHeightPx,
    estimatedMaxWidthPx: Math.round(maxLineWidth * 100) / 100,
    script,
    direction,
  };
}
