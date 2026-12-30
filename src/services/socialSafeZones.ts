/**
 * Non-destructive social media safe-zone and UI-chrome overlay presets.
 * Coordinates are percentages (0..100) relative to the target platform frame.
 */

export type SocialSafeZoneId =
  | 'none'
  | 'ig-reels'
  | 'ig-story'
  | 'tiktok'
  | 'youtube-thumb'
  | 'linkedin-banner'
  | 'x-header';

export interface SafeZoneBlockedRect {
  label: string;
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface SocialSafeZonePreset {
  id: SocialSafeZoneId;
  label: string;
  aspectRatio: string;
  safeBox: { left: number; top: number; width: number; height: number };
  blocked: SafeZoneBlockedRect[];
}

export const SOCIAL_SAFE_ZONE_PRESETS: SocialSafeZonePreset[] = [
  {
    id: 'none',
    label: 'None',
    aspectRatio: 'Free',
    safeBox: { left: 0, top: 0, width: 100, height: 100 },
    blocked: [],
  },
  {
    id: 'ig-reels',
    label: 'Instagram Reels',
    aspectRatio: '9:16',
    safeBox: { left: 6, top: 14, width: 76, height: 61 },
    blocked: [
      { label: 'Top Bar', left: 0, top: 0, width: 100, height: 13 },
      { label: 'Icons', left: 84, top: 45, width: 16, height: 35 },
      { label: 'Caption & Audio', left: 0, top: 76, width: 100, height: 24 },
    ],
  },
  {
    id: 'ig-story',
    label: 'Instagram Stories',
    aspectRatio: '9:16',
    safeBox: { left: 6, top: 14, width: 88, height: 70 },
    blocked: [
      { label: 'Profile / Progress', left: 0, top: 0, width: 100, height: 13 },
      { label: 'Reply Bar', left: 0, top: 85, width: 100, height: 15 },
    ],
  },
  {
    id: 'tiktok',
    label: 'TikTok Video',
    aspectRatio: '9:16',
    safeBox: { left: 6, top: 12, width: 74, height: 62 },
    blocked: [
      { label: 'Tabs', left: 0, top: 0, width: 100, height: 11 },
      { label: 'Actions', left: 82, top: 38, width: 18, height: 40 },
      { label: 'Caption', left: 0, top: 75, width: 100, height: 25 },
    ],
  },
  {
    id: 'youtube-thumb',
    label: 'YouTube Thumbnail',
    aspectRatio: '16:9',
    safeBox: { left: 5, top: 6, width: 90, height: 84 },
    blocked: [
      { label: 'Duration Badge', left: 82, top: 82, width: 16, height: 14 },
    ],
  },
  {
    id: 'linkedin-banner',
    label: 'LinkedIn Banner',
    aspectRatio: '4:1',
    safeBox: { left: 26, top: 12, width: 70, height: 76 },
    blocked: [
      { label: 'Avatar Overlap', left: 2, top: 45, width: 22, height: 55 },
    ],
  },
  {
    id: 'x-header',
    label: 'X / Twitter Header',
    aspectRatio: '3:1',
    safeBox: { left: 24, top: 18, width: 72, height: 64 },
    blocked: [
      { label: 'Profile Avatar', left: 3, top: 52, width: 20, height: 48 },
      { label: 'Top Crop', left: 0, top: 0, width: 100, height: 16 },
    ],
  },
];

export function getSocialSafeZonePreset(id: SocialSafeZoneId): SocialSafeZonePreset {
  return SOCIAL_SAFE_ZONE_PRESETS.find((p) => p.id === id) ?? SOCIAL_SAFE_ZONE_PRESETS[0];
}
