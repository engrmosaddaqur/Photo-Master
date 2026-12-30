/**
 * Color-Blindness Proofing Simulator presets using standard LMS-approximated
 * feColorMatrix 4x5 row matrices (pure non-destructive preview).
 */

export type VisionSimMode =
  | 'none'
  | 'protanopia'
  | 'deuteranopia'
  | 'tritanopia'
  | 'achromatopsia';

export interface VisionSimPreset {
  id: VisionSimMode;
  label: string;
  shortLabel: string;
  description: string;
  matrix: string | null;
}

export const VISION_SIM_PRESETS: VisionSimPreset[] = [
  {
    id: 'none',
    label: 'Normal Vision',
    shortLabel: 'Off',
    description: 'Standard full-spectrum color preview.',
    matrix: null,
  },
  {
    id: 'protanopia',
    label: 'Protanopia (Red-Blind)',
    shortLabel: 'Protan',
    description: 'Simulates missing long-wavelength (L) red cones.',
    matrix:
      '0.567 0.433 0 0 0  0.558 0.442 0 0 0  0 0.242 0.758 0 0  0 0 0 1 0',
  },
  {
    id: 'deuteranopia',
    label: 'Deuteranopia (Green-Blind)',
    shortLabel: 'Deutan',
    description: 'Simulates missing medium-wavelength (M) green cones.',
    matrix:
      '0.625 0.375 0 0 0  0.700 0.300 0 0 0  0 0.300 0.700 0 0  0 0 0 1 0',
  },
  {
    id: 'tritanopia',
    label: 'Tritanopia (Blue-Blind)',
    shortLabel: 'Tritan',
    description: 'Simulates missing short-wavelength (S) blue cones.',
    matrix:
      '0.950 0.050 0 0 0  0 0.433 0.567 0 0  0 0.475 0.525 0 0  0 0 0 1 0',
  },
  {
    id: 'achromatopsia',
    label: 'Achromatopsia (Grayscale)',
    shortLabel: 'Mono',
    description: 'Simulates luminance-only monochrome vision.',
    matrix:
      '0.2126 0.7152 0.0722 0 0  0.2126 0.7152 0.0722 0 0  0.2126 0.7152 0.0722 0 0  0 0 0 1 0',
  },
];

export function getVisionSimPreset(mode: VisionSimMode): VisionSimPreset {
  return VISION_SIM_PRESETS.find((p) => p.id === mode) ?? VISION_SIM_PRESETS[0];
}

export function getVisionSimFilterCss(mode: VisionSimMode): string {
  if (mode === 'none') return 'none';
  if (mode === 'achromatopsia') return 'grayscale(100%)';
  return `url(#pm-vision-${mode})`;
}
