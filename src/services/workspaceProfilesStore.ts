import { RightPanelTab, WorkspacePlatformMode } from '../types/editor';
import { VisionSimMode } from './visionSim';
import { SocialSafeZoneId } from './socialSafeZones';
import { readSafeStorageJson, writeSafeStorageJson } from './safeStorage';

export const WORKSPACE_PROFILES_STORAGE_KEY = 'photomaster_workspace_profiles_v1';
const MAX_CUSTOM_PROFILES = 20;

export interface WorkspaceProfile {
  id: string;
  name: string;
  description: string;
  builtin?: boolean;
  platformMode: WorkspacePlatformMode;
  showLeftToolbar: boolean;
  showBottomFilmstrip: boolean;
  rightPanelTab: RightPanelTab;
  visionMode?: VisionSimMode;
  safeZoneId?: SocialSafeZoneId;
}

export const BUILTIN_WORKSPACE_PROFILES: WorkspaceProfile[] = [
  {
    id: 'builtin-photography',
    name: 'Photography',
    description: 'Presets, filmstrip, and fast tone review',
    builtin: true,
    platformMode: 'desktop',
    showLeftToolbar: true,
    showBottomFilmstrip: true,
    rightPanelTab: 'presets',
    visionMode: 'none',
    safeZoneId: 'none',
  },
  {
    id: 'builtin-retouching',
    name: 'Retouching',
    description: 'Full adjustments & layers without filmstrip distraction',
    builtin: true,
    platformMode: 'desktop',
    showLeftToolbar: true,
    showBottomFilmstrip: false,
    rightPanelTab: 'adjustments',
    visionMode: 'none',
    safeZoneId: 'none',
  },
  {
    id: 'builtin-typography',
    name: 'Typography',
    description: 'Properties & layer layout ready for social posts',
    builtin: true,
    platformMode: 'desktop',
    showLeftToolbar: true,
    showBottomFilmstrip: false,
    rightPanelTab: 'properties',
    visionMode: 'none',
    safeZoneId: 'none',
  },
  {
    id: 'builtin-print',
    name: 'Print & Proofing',
    description: 'Info, EXIF privacy audit, and color swatch controls',
    builtin: true,
    platformMode: 'desktop',
    showLeftToolbar: true,
    showBottomFilmstrip: false,
    rightPanelTab: 'info',
    visionMode: 'none',
    safeZoneId: 'none',
  },
];

const VALID_PLATFORM_MODES: WorkspacePlatformMode[] = ['auto', 'desktop', 'android'];
const VALID_PANEL_TABS: RightPanelTab[] = [
  'presets',
  'ai-assistant',
  'adjustments',
  'layers',
  'properties',
  'history',
  'color',
  'navigator',
  'channels',
  'paths',
  'actions',
  'timeline',
  'info',
  'notes',
  'brush-settings',
  'clone-source',
];

function sanitizeProfile(raw: unknown): WorkspaceProfile | null {
  if (!raw || typeof raw !== 'object') return null;
  const p = raw as Partial<WorkspaceProfile>;
  if (typeof p.name !== 'string' || !p.name.trim()) return null;
  const platformMode = VALID_PLATFORM_MODES.includes(p.platformMode as WorkspacePlatformMode)
    ? (p.platformMode as WorkspacePlatformMode)
    : 'desktop';
  const rightPanelTab = VALID_PANEL_TABS.includes(p.rightPanelTab as RightPanelTab)
    ? (p.rightPanelTab as RightPanelTab)
    : 'presets';
  return {
    id:
      typeof p.id === 'string' && p.id.trim()
        ? p.id.trim()
        : `wp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    name: p.name.trim().slice(0, 48),
    description: typeof p.description === 'string' ? p.description.trim().slice(0, 96) : 'Custom studio layout',
    builtin: false,
    platformMode,
    showLeftToolbar: typeof p.showLeftToolbar === 'boolean' ? p.showLeftToolbar : true,
    showBottomFilmstrip: typeof p.showBottomFilmstrip === 'boolean' ? p.showBottomFilmstrip : true,
    rightPanelTab,
    visionMode: p.visionMode ?? 'none',
    safeZoneId: p.safeZoneId ?? 'none',
  };
}

export function loadCustomWorkspaceProfiles(storage?: Storage | null): WorkspaceProfile[] {
  const raw = readSafeStorageJson<unknown>(WORKSPACE_PROFILES_STORAGE_KEY, [], storage);
  if (!Array.isArray(raw)) return [];
  return raw.map(sanitizeProfile).filter((p): p is WorkspaceProfile => p !== null);
}

export function saveCustomWorkspaceProfile(
  input: Omit<WorkspaceProfile, 'id' | 'builtin'>,
  storage?: Storage | null
): { saved: WorkspaceProfile | null; list: WorkspaceProfile[] } {
  const cleanName = input.name.trim();
  if (!cleanName) {
    return { saved: null, list: loadCustomWorkspaceProfiles(storage) };
  }
  const existing = loadCustomWorkspaceProfiles(storage);
  const dup = existing.find((p) => p.name.toLowerCase() === cleanName.toLowerCase());
  const sanitized = sanitizeProfile({
    ...input,
    id: dup?.id ?? `wp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    name: cleanName,
  });
  if (!sanitized) return { saved: null, list: existing };

  const next = [sanitized, ...existing.filter((p) => p.id !== sanitized.id)].slice(0, MAX_CUSTOM_PROFILES);
  writeSafeStorageJson(WORKSPACE_PROFILES_STORAGE_KEY, next, storage);
  return { saved: sanitized, list: next };
}

export function deleteCustomWorkspaceProfile(
  id: string,
  storage?: Storage | null
): WorkspaceProfile[] {
  const existing = loadCustomWorkspaceProfiles(storage);
  const next = existing.filter((p) => p.id !== id);
  writeSafeStorageJson(WORKSPACE_PROFILES_STORAGE_KEY, next, storage);
  return next;
}
