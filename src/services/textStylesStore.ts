import { readSafeStorageJson, writeSafeStorageJson } from './safeStorage';

export interface TextStylePreset {
  id: string;
  name: string;
  role: 'heading' | 'subhead' | 'body' | 'caption';
  fontFamily: string;
  fontSize: number;
  fontWeight: number;
  letterSpacing: number;
  color: string;
  shadow: boolean;
  builtIn?: boolean;
}

export interface FontPairingSuggestion {
  id: string;
  label: string;
  headingFont: string;
  bodyFont: string;
  vibe: string;
}

export const TEXT_STYLES_STORAGE_KEY = 'photomaster_text_styles_v1';
const MAX_CUSTOM_TEXT_STYLES = 24;

export const BUILTIN_TEXT_STYLES: TextStylePreset[] = [
  {
    id: 'builtin-hero-title',
    name: 'Hero Display',
    role: 'heading',
    fontFamily: 'Bricolage Grotesque, sans-serif',
    fontSize: 72,
    fontWeight: 700,
    letterSpacing: -1,
    color: '#ffffff',
    shadow: true,
    builtIn: true,
  },
  {
    id: 'builtin-editorial-sub',
    name: 'Editorial Subhead',
    role: 'subhead',
    fontFamily: 'Plus Jakarta Sans, sans-serif',
    fontSize: 34,
    fontWeight: 600,
    letterSpacing: 1,
    color: '#38bdf8',
    shadow: false,
    builtIn: true,
  },
  {
    id: 'builtin-clean-body',
    name: 'Clean Body',
    role: 'body',
    fontFamily: 'Inter, sans-serif',
    fontSize: 22,
    fontWeight: 400,
    letterSpacing: 0,
    color: '#e2e8f0',
    shadow: false,
    builtIn: true,
  },
  {
    id: 'builtin-mono-caption',
    name: 'Tech Caption',
    role: 'caption',
    fontFamily: 'JetBrains Mono, monospace',
    fontSize: 16,
    fontWeight: 500,
    letterSpacing: 2,
    color: '#94a3b8',
    shadow: false,
    builtIn: true,
  },
];

export const CURATED_FONT_PAIRINGS: FontPairingSuggestion[] = [
  {
    id: 'pair-editorial',
    label: 'Modern Studio',
    headingFont: 'Bricolage Grotesque, sans-serif',
    bodyFont: 'Inter, sans-serif',
    vibe: 'Crisp posters & social cards',
  },
  {
    id: 'pair-minimal',
    label: 'Clean Product',
    headingFont: 'Outfit, sans-serif',
    bodyFont: 'DM Sans, sans-serif',
    vibe: 'Minimal tech & SaaS visuals',
  },
  {
    id: 'pair-blueprint',
    label: 'CAD Technical',
    headingFont: 'Plus Jakarta Sans, sans-serif',
    bodyFont: 'JetBrains Mono, monospace',
    vibe: 'Spec sheets & diagrams',
  },
];

function isValidTextStyle(value: unknown): value is TextStylePreset {
  if (!value || typeof value !== 'object') return false;
  const v = value as Partial<TextStylePreset>;
  return (
    typeof v.id === 'string' &&
    typeof v.name === 'string' &&
    v.name.trim().length > 0 &&
    typeof v.fontFamily === 'string' &&
    typeof v.fontSize === 'number' &&
    Number.isFinite(v.fontSize) &&
    typeof v.color === 'string'
  );
}

export function loadCustomTextStyles(storage?: Storage | null): TextStylePreset[] {
  const raw = readSafeStorageJson<unknown>(TEXT_STYLES_STORAGE_KEY, [], storage);
  if (!Array.isArray(raw)) return [];
  return raw.filter(isValidTextStyle).slice(0, MAX_CUSTOM_TEXT_STYLES);
}

export function saveCustomTextStyle(
  input: Omit<TextStylePreset, 'id' | 'builtIn'>,
  storage?: Storage | null
): { styles: TextStylePreset[]; saved: TextStylePreset | null; error?: string } {
  const name = input.name.trim();
  if (!name) {
    return {
      styles: loadCustomTextStyles(storage),
      saved: null,
      error: 'Enter a style name first.',
    };
  }
  const existing = loadCustomTextStyles(storage);
  const matchIdx = existing.findIndex((s) => s.name.toLowerCase() === name.toLowerCase());
  const saved: TextStylePreset = {
    ...input,
    name,
    id: matchIdx >= 0 ? existing[matchIdx].id : `ts-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    builtIn: false,
  };
  const next =
    matchIdx >= 0
      ? existing.map((item, i) => (i === matchIdx ? saved : item))
      : [saved, ...existing].slice(0, MAX_CUSTOM_TEXT_STYLES);

  const res = writeSafeStorageJson(TEXT_STYLES_STORAGE_KEY, next, storage);
  if (!res.ok) {
    return { styles: existing, saved: null, error: res.error ?? 'Could not save text style.' };
  }
  return { styles: next, saved };
}

export function deleteCustomTextStyle(id: string, storage?: Storage | null): TextStylePreset[] {
  const next = loadCustomTextStyles(storage).filter((s) => s.id !== id);
  writeSafeStorageJson(TEXT_STYLES_STORAGE_KEY, next, storage);
  return next;
}
