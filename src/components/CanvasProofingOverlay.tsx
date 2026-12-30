import React, { useEffect, useState } from 'react';
import { Eye, Smartphone, X } from 'lucide-react';
import {
  VISION_SIM_PRESETS,
  VisionSimMode,
  getVisionSimFilterCss,
  getVisionSimPreset,
} from '../services/visionSim';
import {
  SOCIAL_SAFE_ZONE_PRESETS,
  SocialSafeZoneId,
  getSocialSafeZonePreset,
} from '../services/socialSafeZones';

/**
 * Non-destructive Canvas Proofing Overlay:
 * - Injects SVG LMS color-blindness simulation filters onto `<main>` / canvas preview
 * - Renders social media UI-chrome safe-zone guides centered over the viewport
 * - Controlled via custom events (`photomaster-set-vision-sim`, `photomaster-set-safe-zone`)
 */
export const CanvasProofingOverlay: React.FC = () => {
  const [visionMode, setVisionMode] = useState<VisionSimMode>('none');
  const [safeZoneId, setSafeZoneId] = useState<SocialSafeZoneId>('none');
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    const onVision = (ev: Event) => {
      const mode = (ev as CustomEvent<VisionSimMode>).detail;
      if (mode && VISION_SIM_PRESETS.some((p) => p.id === mode)) {
        setVisionMode(mode);
      }
    };
    const onSafeZone = (ev: Event) => {
      const id = (ev as CustomEvent<SocialSafeZoneId>).detail;
      if (id && SOCIAL_SAFE_ZONE_PRESETS.some((p) => p.id === id)) {
        setSafeZoneId(id);
      }
    };
    window.addEventListener('photomaster-set-vision-sim', onVision);
    window.addEventListener('photomaster-set-safe-zone', onSafeZone);
    return () => {
      window.removeEventListener('photomaster-set-vision-sim', onVision);
      window.removeEventListener('photomaster-set-safe-zone', onSafeZone);
    };
  }, []);

  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [menuOpen]);

  useEffect(() => {
    const css = getVisionSimFilterCss(visionMode);
    const targets = document.querySelectorAll<HTMLElement>('canvas');
    targets.forEach((canvas) => {
      if (visionMode === 'none') {
        canvas.style.removeProperty('filter');
      } else {
        canvas.style.filter = css;
      }
    });
    return () => {
      if (visionMode !== 'none') {
        document.querySelectorAll<HTMLElement>('canvas').forEach((c) => c.style.removeProperty('filter'));
      }
    };
  }, [visionMode]);

  const activeZone = getSocialSafeZonePreset(safeZoneId);
  const activeVision = getVisionSimPreset(visionMode);
  const hasOverlay = visionMode !== 'none' || safeZoneId !== 'none';

  return (
    <>
      {/* Hidden SVG filter matrix definitions for live LMS color-blindness proofing */}
      <svg
        aria-hidden="true"
        width="0"
        height="0"
        className="fixed top-0 left-0 pointer-events-none opacity-0"
      >
        <defs>
          {VISION_SIM_PRESETS.filter((p) => p.matrix).map((preset) => (
            <filter key={preset.id} id={`pm-vision-${preset.id}`}>
              <feColorMatrix type="matrix" values={preset.matrix ?? ''} />
            </filter>
          ))}
        </defs>
      </svg>

      {/* Non-destructive Social Media Safe-Zone Overlay */}
      {safeZoneId !== 'none' && (
        <div
          data-testid="social-safe-zone-overlay"
          aria-hidden="true"
          className="fixed inset-0 z-[45] pointer-events-none flex items-center justify-center p-12"
        >
          <div className="relative w-full max-w-[420px] aspect-[9/16] max-h-[75vh] border-2 border-dashed border-sky-400/80 rounded-lg overflow-hidden shadow-2xl"
            style={{
              aspectRatio:
                activeZone.aspectRatio === '9:16'
                  ? '9 / 16'
                  : activeZone.aspectRatio === '16:9'
                    ? '16 / 9'
                    : activeZone.aspectRatio === '4:1'
                      ? '4 / 1'
                      : '3 / 1',
              maxWidth:
                activeZone.aspectRatio === '9:16' ? '360px' : '780px',
            }}
          >
            {activeZone.blocked.map((rect) => (
              <div
                key={rect.label}
                style={{
                  left: `${rect.left}%`,
                  top: `${rect.top}%`,
                  width: `${rect.width}%`,
                  height: `${rect.height}%`,
                }}
                className="absolute bg-rose-500/20 border border-rose-400/60 flex items-center justify-center"
              >
                <span className="text-[9px] font-semibold uppercase tracking-wide text-rose-100 bg-[#050b12]/75 px-1.5 py-0.5 rounded">
                  {rect.label}
                </span>
              </div>
            ))}
            <div
              style={{
                left: `${activeZone.safeBox.left}%`,
                top: `${activeZone.safeBox.top}%`,
                width: `${activeZone.safeBox.width}%`,
                height: `${activeZone.safeBox.height}%`,
              }}
              className="absolute border-2 border-emerald-400/90 rounded-sm flex items-start justify-start p-1"
            >
              <span className="text-[9px] font-semibold text-emerald-200 bg-[#050b12]/80 px-1.5 py-0.5 rounded">
                Safe Zone · {activeZone.label}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Active Proofing Status Control Pill */}
      {hasOverlay && (
        <div
          data-testid="canvas-proofing-bar"
          className="fixed top-14 left-1/2 -translate-x-1/2 z-[55] flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#0b1623]/95 border border-[#1c334c] shadow-2xl text-[11px] text-slate-100 backdrop-blur-md"
        >
          {visionMode !== 'none' && (
            <span className="inline-flex items-center gap-1.5 text-sky-300 font-medium">
              <Eye className="w-3.5 h-3.5" />
              {activeVision.label}
              <button
                type="button"
                aria-label="Turn off color-blindness preview"
                onClick={() => setVisionMode('none')}
                className="p-0.5 rounded hover:bg-[#1c334c]"
              >
                <X className="w-3 h-3" />
              </button>
            </span>
          )}
          {visionMode !== 'none' && safeZoneId !== 'none' && (
            <span className="h-3.5 w-px bg-[#1c334c]" />
          )}
          {safeZoneId !== 'none' && (
            <span className="inline-flex items-center gap-1.5 text-emerald-300 font-medium">
              <Smartphone className="w-3.5 h-3.5" />
              {activeZone.label} ({activeZone.aspectRatio})
              <button
                type="button"
                aria-label="Hide social safe-zone overlay"
                onClick={() => setSafeZoneId('none')}
                className="p-0.5 rounded hover:bg-[#1c334c]"
              >
                <X className="w-3 h-3" />
              </button>
            </span>
          )}
        </div>
      )}

      {/* One-Click Canvas Proofing Popover (Desktop & Touch) */}
      <div className="fixed bottom-11 right-3 z-[54] flex flex-col items-end gap-1.5">
        {menuOpen && (
          <div
            data-testid="canvas-proofing-popover"
            role="dialog"
            aria-label="Canvas Proofing Options"
            className="w-64 rounded-xl bg-[#0b1623]/95 border border-[#1c334c] shadow-2xl p-3 space-y-2.5 text-[11px] text-slate-100 backdrop-blur-md"
          >
            <div className="flex items-center justify-between border-b border-[#1c334c] pb-1.5">
              <span className="font-semibold text-sky-400">Canvas Proofing</span>
              {hasOverlay && (
                <button
                  type="button"
                  onClick={() => {
                    setVisionMode('none');
                    setSafeZoneId('none');
                  }}
                  className="text-[10px] text-rose-300 hover:text-rose-200 font-medium"
                >
                  Reset All
                </button>
              )}
            </div>

            <div className="space-y-1">
              <div className="text-[10px] uppercase tracking-wide text-slate-400 font-semibold flex items-center gap-1">
                <Eye className="w-3 h-3" /> Color-Blindness Sim
              </div>
              <div className="grid grid-cols-2 gap-1">
                {VISION_SIM_PRESETS.map((preset) => {
                  const active = visionMode === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setVisionMode(preset.id)}
                      className={`px-2 py-1 rounded-md border text-[10px] font-medium text-left truncate transition-colors ${
                        active
                          ? 'bg-sky-600/30 border-sky-400 text-sky-100'
                          : 'bg-[#050b12]/70 border-[#1c334c] text-slate-300 hover:border-sky-500/60'
                      }`}
                    >
                      {preset.shortLabel}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-1 pt-1 border-t border-[#1c334c]">
              <div className="text-[10px] uppercase tracking-wide text-slate-400 font-semibold flex items-center gap-1">
                <Smartphone className="w-3 h-3" /> Social Safe-Zones
              </div>
              <div className="grid grid-cols-1 gap-1 max-h-36 overflow-y-auto">
                {SOCIAL_SAFE_ZONE_PRESETS.map((zone) => {
                  const active = safeZoneId === zone.id;
                  return (
                    <button
                      key={zone.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setSafeZoneId(zone.id)}
                      className={`px-2 py-1 rounded-md border text-[10px] font-medium flex items-center justify-between transition-colors ${
                        active
                          ? 'bg-emerald-600/25 border-emerald-400 text-emerald-100'
                          : 'bg-[#050b12]/70 border-[#1c334c] text-slate-300 hover:border-sky-500/60'
                      }`}
                    >
                      <span className="truncate">{zone.label}</span>
                      <span className="font-mono-nums text-[9px] text-slate-400">{zone.aspectRatio}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        <button
          type="button"
          aria-expanded={menuOpen}
          aria-label="Toggle canvas proofing menu"
          onClick={() => setMenuOpen((v) => !v)}
          className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border shadow-lg text-[11px] font-medium backdrop-blur-md transition-colors ${
            hasOverlay || menuOpen
              ? 'bg-[#0284c7]/30 border-sky-400 text-sky-100'
              : 'bg-[#0b1623]/90 border-[#1c334c] text-slate-200 hover:border-sky-400/70'
          }`}
        >
          <Eye className="w-3.5 h-3.5 text-sky-400" />
          <span>Proofing</span>
          {hasOverlay && (
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
          )}
        </button>
      </div>
    </>
  );
};
