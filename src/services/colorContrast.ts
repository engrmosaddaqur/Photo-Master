/**
 * Pure WCAG 2.1 luminance and contrast ratio calculator for graphic design
 * typography verification and accessible swatch suggestions.
 */

export interface RgbTuple {
  r: number;
  g: number;
  b: number;
}

export interface WcagContrastEvaluation {
  ratio: number;
  ratioLabel: string;
  aaNormal: boolean; // >= 4.5:1
  aaLarge: boolean; // >= 3.0:1
  aaaNormal: boolean; // >= 7.0:1
  aaaLarge: boolean; // >= 4.5:1
  grade: 'AAA' | 'AA' | 'AA Large' | 'Fail';
}

export function normalizeHex(hex: string, fallback = '#000000'): string {
  const cleaned = hex.trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{3}$/.test(cleaned)) {
    return `#${cleaned
      .split('')
      .map((c) => c + c)
      .join('')
      .toLowerCase()}`;
  }
  if (/^[0-9a-fA-F]{6}$/.test(cleaned)) {
    return `#${cleaned.toLowerCase()}`;
  }
  return fallback;
}

export function parseHexToRgb(hex: string): RgbTuple {
  const full = normalizeHex(hex).slice(1);
  return {
    r: parseInt(full.slice(0, 2), 16) || 0,
    g: parseInt(full.slice(2, 4), 16) || 0,
    b: parseInt(full.slice(4, 6), 16) || 0,
  };
}

function channelToLinear(byte: number): number {
  const s = Math.max(0, Math.min(255, byte)) / 255;
  return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
}

export function getRelativeLuminance(hex: string): number {
  const { r, g, b } = parseHexToRgb(hex);
  return (
    0.2126 * channelToLinear(r) +
    0.7152 * channelToLinear(g) +
    0.0722 * channelToLinear(b)
  );
}

export function getWcagContrastRatio(fgHex: string, bgHex: string): number {
  const l1 = getRelativeLuminance(fgHex);
  const l2 = getRelativeLuminance(bgHex);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

export function evaluateWcagContrast(fgHex: string, bgHex: string): WcagContrastEvaluation {
  const ratio = getWcagContrastRatio(fgHex, bgHex);
  const aaNormal = ratio >= 4.5;
  const aaLarge = ratio >= 3.0;
  const aaaNormal = ratio >= 7.0;
  const aaaLarge = ratio >= 4.5;
  const grade: WcagContrastEvaluation['grade'] = aaaNormal
    ? 'AAA'
    : aaNormal
      ? 'AA'
      : aaLarge
        ? 'AA Large'
        : 'Fail';

  return {
    ratio,
    ratioLabel: `${ratio.toFixed(2)}:1`,
    aaNormal,
    aaLarge,
    aaaNormal,
    aaaLarge,
    grade,
  };
}

/**
 * Picks high-contrast text color (#ffffff or #0b1623) against the given background.
 */
export function suggestAccessibleTextColor(bgHex: string): string {
  const whiteRatio = getWcagContrastRatio('#ffffff', bgHex);
  const darkRatio = getWcagContrastRatio('#0b1623', bgHex);
  return whiteRatio >= darkRatio ? '#ffffff' : '#0b1623';
}
