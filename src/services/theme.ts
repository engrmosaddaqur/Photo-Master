import { ThemeMode } from '../types/editor';

/**
 * Resolves a ThemeMode ('light' | 'dark' | 'system') to an explicit 'light' or 'dark'
 * value using the OS prefers-color-scheme preference when 'system' is active.
 */
export function resolveThemeMode(mode: ThemeMode, systemPrefersDark: boolean): 'dark' | 'light' {
  if (mode === 'system') {
    return systemPrefersDark ? 'dark' : 'light';
  }
  if (mode === 'midnight') {
    return 'dark';
  }
  return mode;
}

export function getSystemPrefersDark(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return true;
  }
  return window.matchMedia('(prefers-color-scheme: dark)').matches;
}
