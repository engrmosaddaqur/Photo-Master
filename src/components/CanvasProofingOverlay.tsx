import React, { useEffect, useRef, useState } from 'react';
import { Contrast, Eye, Maximize2, Smartphone, X } from 'lucide-react';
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
import { applyClippingOverlayToImageData } from '../services/exposureClipping';
import { readSafeStorageJson, writeSafeStorageJson } from '../services/safeStorage';
import { translate } from '../i18n/translations';
import { AppLanguage } from '../types/editor';

function readDocumentLang(): AppLanguage {
  if (typeof document === 'undefined') return 'en';
  const raw = document.documentElement.lang?.toLowerCase();
  if (raw === 'bn' || raw === 'es' || raw === 'ar' || raw === 'en') return raw;
  return 'en';
}

export const PROOFING_PREFS_STORAGE_KEY = 'photomaster_proofing_prefs_v1';

export interface ProofingPrefs {
  visionMode: VisionSimMode;
  safeZoneId: SocialSafeZoneId;
  matchDocFrame: boolean;
}

const DEFAULT_PREFS: ProofingPrefs = {
  visionMode: 'none',
  safeZoneId: 'none',
  matchDocFrame: false,
};

function loadProofingPrefs(): ProofingPrefs {
  const raw = readSafeStorageJson<Partial<ProofingPrefs>>(PROOFING_PREFS_STORAGE_KEY, DEFAULT_PREFS);
  const visionMode = VISION_SIM_PRESETS.some((p) => p.id === raw?.visionMode)
    ? (raw.visionMode as VisionSimMode)
    : 'none';
  const safeZoneId = SOCIAL_SAFE_ZONE_PRESETS.some((p) => p.id === raw?.safeZoneId)
    ? (raw.safeZoneId as SocialSafeZoneId)
    : 'none';
  return {
    visionMode,
    safeZoneId,
    matchDocFrame: Boolean(raw?.matchDocFrame),
  };
}

/**
 * Non-destructive Canvas Proofing Overlay:
 * - Injects SVG LMS color-blindness simulation filters onto canvas preview
 * - Renders social media UI-chrome safe-zone guides (viewport-centered or matched to canvas frame)
 * - Persists proofing preferences locally via safeStorage
 * - Controlled via custom events (`photomaster-set-vision-sim`, `photomaster-set-safe-zone`)
 *   and the compact one-click Proofing popover
 */
export const CanvasProofingOverlay: React.FC = () => {
  const [prefs, setPrefs] = useState<ProofingPrefs>(() => loadProofingPrefs());
  const { visionMode, safeZoneId, matchDocFrame } = prefs;
  const [menuOpen, setMenuOpen] = useState(false);
  const [docRect, setDocRect] = useState<{ left: number; top: number; width: number; height: number } | null>(null);
  const [clipShadows, setClipShadows] = useState(false);
  const [clipHighlights, setClipHighlights] = useState(false);
  const [language, setLanguage] = useState<AppLanguage>(() => readDocumentLang());
  const clipCanvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    setLanguage(readDocumentLang());
    const observer = new MutationObserver(() => setLanguage(readDocumentLang()));
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
    return () => observer.disconnect();
  }, []);

  const emitClipping = (shadows: boolean, highlights: boolean) => {
    setClipShadows(shadows);
    setClipHighlights(highlights);
    window.dispatchEvent(
      new CustomEvent('photomaster-set-clipping-preview', {
        detail: { shadows, highlights },
      })
    );
  };

  const setVisionMode = (mode: VisionSimMode) => {
    setPrefs((prev) => ({ ...prev, visionMode: mode }));
  };
  const setSafeZoneId = (id: SocialSafeZoneId) => {
    setPrefs((prev) => ({ ...prev, safeZoneId: id }));
  };
  const setMatchDocFrame = (next: boolean) => {
    setPrefs((prev) => ({ ...prev, matchDocFrame: next }));
  };

  useEffect(() => {
    writeSafeStorageJson(PROOFING_PREFS_STORAGE_KEY, prefs);
  }, [prefs]);

  useEffect(() => {
    if (!matchDocFrame || safeZoneId === 'none') {
      setDocRect(null);
      return;
    }
    const measure = () => {
      const canvases = Array.from(document.querySelectorAll<HTMLCanvasElement>('canvas'));
      let best: { left: number; top: number; width: number; height: number; area: number } | null = null;
      for (const c of canvases) {
        const r = c.getBoundingClientRect();
        const area = r.width * r.height;
        if (r.width >= 40 && r.height >= 40 && (!best || area > best.area)) {
          best = { left: r.left, top: r.top, width: r.width, height: r.height, area };
        }
      }
      setDocRect(best ? { left: best.left, top: best.top, width: best.width, height: best.height } : null);
    };
    measure();
    window.addEventListener('resize', measure);
    const id = window.setInterval(measure, 600);
    return () => {
      window.removeEventListener('resize', measure);
      window.clearInterval(id);
    };
  }, [matchDocFrame, safeZoneId]);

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
    const onClipping = (ev: Event) => {
      const detail = (ev as CustomEvent<{ shadows?: boolean; highlights?: boolean }>).detail;
      if (!detail) return;
      if (typeof detail.shadows === 'boolean') setClipShadows(detail.shadows);
      if (typeof detail.highlights === 'boolean') setClipHighlights(detail.highlights);
    };
    window.addEventListener('photomaster-set-vision-sim', onVision);
    window.addEventListener('photomaster-set-safe-zone', onSafeZone);
    window.addEventListener('photomaster-set-clipping-preview', onClipping);
    return () => {
      window.removeEventListener('photomaster-set-vision-sim', onVision);
      window.removeEventListener('photomaster-set-safe-zone', onSafeZone);
      window.removeEventListener('photomaster-set-clipping-preview', onClipping);
    };
  }, []);

  useEffect(() => {
    if (!clipShadows && !clipHighlights) {
      return;
    }
    const sampleCanvas = document.createElement('canvas');
    const sampleCtx = sampleCanvas.getContext('2d', { willReadFrequently: true });
    if (!sampleCtx) return;

    const renderOverlay = () => {
      const overlay = clipCanvasRef.current;
      if (!overlay) return;
      const canvases = Array.from(document.querySelectorAll<HTMLCanvasElement>('canvas')).filter(
        (c) => c !== overlay && !c.dataset.testid?.includes('exposure-clipping')
      );
      let best: { el: HTMLCanvasElement; rect: DOMRect; area: number } | null = null;
      for (const c of canvases) {
        const r = c.getBoundingClientRect();
        const area = r.width * r.height;
        if (r.width >= 40 && r.height >= 40 && c.width > 0 && c.height > 0 && (!best || area > best.area)) {
          best = { el: c, rect: r, area };
        }
      }
      if (!best) {
        overlay.style.opacity = '0';
        return;
      }
      const maxDim = 320;
      const scale = Math.min(1, maxDim / Math.max(best.el.width, best.el.height));
      const sw = Math.max(1, Math.round(best.el.width * scale));
      const sh = Math.max(1, Math.round(best.el.height * scale));
      if (sampleCanvas.width !== sw || sampleCanvas.height !== sh) {
        sampleCanvas.width = sw;
        sampleCanvas.height = sh;
      }
      if (overlay.width !== sw || overlay.height !== sh) {
        overlay.width = sw;
        overlay.height = sh;
      }
      overlay.style.left = `${best.rect.left}px`;
      overlay.style.top = `${best.rect.top}px`;
      overlay.style.width = `${best.rect.width}px`;
      overlay.style.height = `${best.rect.height}px`;
      overlay.style.opacity = '1';

      try {
        sampleCtx.clearRect(0, 0, sw, sh);
        sampleCtx.drawImage(best.el, 0, 0, sw, sh);
        const src = sampleCtx.getImageData(0, 0, sw, sh);
        const outCtx = overlay.getContext('2d');
        if (!outCtx) return;
        const dst = outCtx.createImageData(sw, sh);
        applyClippingOverlayToImageData(src.data, dst.data, {
          shadows: clipShadows,
          highlights: clipHighlights,
        });
        outCtx.putImageData(dst, 0, 0);
      } catch {
        overlay.style.opacity = '0';
      }
    };

    renderOverlay();
    window.addEventListener('resize', renderOverlay);
    const id = window.setInterval(renderOverlay, 450);
    return () => {
      window.removeEventListener('resize', renderOverlay);
      window.clearInterval(id);
    };
  }, [clipShadows, clipHighlights]);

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
  const hasClipping = clipShadows || clipHighlights;
  const hasOverlay = visionMode !== 'none' || safeZoneId !== 'none' || hasClipping;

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
          data-match-doc={matchDocFrame ? 'true' : 'false'}
          aria-hidden="true"
          className={
            docRect && matchDocFrame
              ? 'fixed z-[45] pointer-events-none'
              : 'fixed inset-0 z-[45] pointer-events-none flex items-center justify-center p-12'
          }
          style={
            docRect && matchDocFrame
              ? {
                  left: `${docRect.left}px`,
                  top: `${docRect.top}px`,
                  width: `${docRect.width}px`,
                  height: `${docRect.height}px`,
                }
              : undefined
          }
        >
          <div
            className={
              docRect && matchDocFrame
                ? 'relative w-full h-full border-2 border-dashed border-sky-400/80 rounded-sm overflow-hidden shadow-2xl'
                : 'relative w-full max-w-[420px] aspect-[9/16] max-h-[75vh] border-2 border-dashed border-sky-400/80 rounded-lg overflow-hidden shadow-2xl'
            }
            style={
              docRect && matchDocFrame
                ? undefined
                : {
                    aspectRatio:
                      activeZone.aspectRatio === '9:16'
                        ? '9 / 16'
                        : activeZone.aspectRatio === '16:9'
                          ? '16 / 9'
                          : activeZone.aspectRatio === '4:1'
                            ? '4 / 1'
                            : '3 / 1',
                    maxWidth: activeZone.aspectRatio === '9:16' ? '360px' : '780px',
                  }
            }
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

      {/* Live Exposure Clipping Warning Overlay */}
      {hasClipping && (
        <canvas
          ref={clipCanvasRef}
          data-testid="exposure-clipping-overlay"
          aria-hidden="true"
          className="fixed z-[46] pointer-events-none transition-opacity duration-150"
          style={{ opacity: 0 }}
        />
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
                aria-label={translate(language, 'proofing.turnOffVision')}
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
                aria-label={translate(language, 'proofing.hideSafeZone')}
                onClick={() => setSafeZoneId('none')}
                className="p-0.5 rounded hover:bg-[#1c334c]"
              >
                <X className="w-3 h-3" />
              </button>
            </span>
          )}
          {hasClipping && (
            <>
              {(visionMode !== 'none' || safeZoneId !== 'none') && (
                <span className="h-3.5 w-px bg-[#1c334c]" />
              )}
              <span className="inline-flex items-center gap-1.5 text-rose-300 font-medium">
                <Contrast className="w-3.5 h-3.5" />
                {[clipShadows ? 'Shadows' : '', clipHighlights ? 'Highlights' : '']
                  .filter(Boolean)
                  .join(' + ')}
                <button
                  type="button"
                  aria-label={translate(language, 'proofing.turnOffClipping')}
                  onClick={() => emitClipping(false, false)}
                  className="p-0.5 rounded hover:bg-[#1c334c]"
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            </>
          )}
        </div>
      )}

      {/* One-Click Canvas Proofing Popover (Desktop & Touch) */}
      <div className="fixed bottom-11 right-3 z-[54] flex flex-col items-end gap-1.5">
        {menuOpen && (
          <div
            data-testid="canvas-proofing-popover"
            role="dialog"
            aria-label={translate(language, 'proofing.title')}
            className="w-64 rounded-xl bg-[#0b1623]/95 border border-[#1c334c] shadow-2xl p-3 space-y-2.5 text-[11px] text-slate-100 backdrop-blur-md"
          >
            <div className="flex items-center justify-between border-b border-[#1c334c] pb-1.5">
              <span className="font-semibold text-sky-400">{translate(language, 'proofing.title')}</span>
              {hasOverlay && (
                <button
                  type="button"
                  onClick={() => {
                    setPrefs((prev) => ({ ...prev, visionMode: 'none', safeZoneId: 'none' }));
                    emitClipping(false, false);
                  }}
                  className="text-[10px] text-rose-300 hover:text-rose-200 font-medium"
                >
                  {translate(language, 'proofing.resetAll')}
                </button>
              )}
            </div>

            <div className="space-y-1">
              <div className="text-[10px] uppercase tracking-wide text-slate-400 font-semibold flex items-center gap-1">
                <Eye className="w-3 h-3" /> {translate(language, 'proofing.visionSim')}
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
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] uppercase tracking-wide text-slate-400 font-semibold flex items-center gap-1">
                  <Smartphone className="w-3 h-3" /> {translate(language, 'proofing.safeZones')}
                </span>
                <label className="inline-flex items-center gap-1 text-[9px] text-sky-300 cursor-pointer">
                  <input
                    type="checkbox"
                    aria-label="Match document frame"
                    checked={matchDocFrame}
                    onChange={(e) => setMatchDocFrame(e.target.checked)}
                    className="accent-sky-400 w-3 h-3"
                  />
                  <Maximize2 className="w-2.5 h-2.5" />
                  {translate(language, 'proofing.matchDoc')}
                </label>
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

            <div className="space-y-1 pt-1 border-t border-[#1c334c]">
              <div className="text-[10px] uppercase tracking-wide text-slate-400 font-semibold flex items-center gap-1">
                <Contrast className="w-3 h-3" /> {translate(language, 'proofing.clipping')}
              </div>
              <div className="grid grid-cols-2 gap-1">
                <button
                  type="button"
                  aria-pressed={clipShadows}
                  onClick={() => emitClipping(!clipShadows, clipHighlights)}
                  className={`px-2 py-1 rounded-md border text-[10px] font-medium transition-colors ${
                    clipShadows
                      ? 'bg-sky-500/30 border-sky-400 text-sky-100'
                      : 'bg-[#050b12]/70 border-[#1c334c] text-slate-300 hover:border-sky-500/60'
                  }`}
                >
                  {translate(language, 'proofing.shadowsBlue')}
                </button>
                <button
                  type="button"
                  aria-pressed={clipHighlights}
                  onClick={() => emitClipping(clipShadows, !clipHighlights)}
                  className={`px-2 py-1 rounded-md border text-[10px] font-medium transition-colors ${
                    clipHighlights
                      ? 'bg-rose-500/30 border-rose-400 text-rose-100'
                      : 'bg-[#050b12]/70 border-[#1c334c] text-slate-300 hover:border-rose-500/60'
                  }`}
                >
                  {translate(language, 'proofing.highlightsRed')}
                </button>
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
          <span>{translate(language, 'proofing.button')}</span>
          {hasOverlay && (
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
          )}
        </button>
      </div>
    </>
  );
};
