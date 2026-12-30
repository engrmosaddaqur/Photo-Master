import React from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  Film,
  Pause,
  Play,
  Plus,
  Repeat,
  RotateCcw,
  SkipBack,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useEditor } from '../state/EditorContext';
import { translate } from '../i18n/translations';
import {
  DEFAULT_ANIMATION_CONFIG,
  evaluateLayerAtFrame,
  MOTION_PRESETS,
  solveCubicBezierEasing,
} from '../services/animationEngine';
import { AnimationEasing } from '../types/editor';

const FPS_OPTIONS = [12, 24, 30, 60];
const EASING_OPTIONS: Array<{ value: AnimationEasing; label: string }> = [
  { value: 'ease-in-out', label: 'Ease In-Out' },
  { value: 'ease-out', label: 'Ease Out' },
  { value: 'ease-in', label: 'Ease In' },
  { value: 'linear', label: 'Linear' },
  { value: 'bounce', label: 'Bounce' },
  { value: 'bezier', label: 'Cubic Bezier' },
];

const BEZIER_PRESETS: Array<{ label: string; bezier: [number, number, number, number] }> = [
  { label: 'Snappy', bezier: [0.16, 1, 0.3, 1] },
  { label: 'Smooth', bezier: [0.42, 0, 0.58, 1] },
  { label: 'Overshoot', bezier: [0.34, 1.35, 0.64, 1] },
  { label: 'Decel', bezier: [0.05, 0.7, 0.1, 1] },
];

export const TimelinePanel: React.FC = React.memo(() => {
  const {
    activeDoc,
    activeAnimationFrame,
    setActiveAnimationFrame,
    isPlayingAnimation,
    setIsPlayingAnimation,
    updateAnimationConfig,
    toggleLayerKeyframe,
    updateLayerKeyframe,
    deleteLayerKeyframe,
    applyLayerMotionPreset,
    clearLayerAnimationTrack,
    exportAnimatedGif,
    setExportModalOpen,
    setVideoExtractModalOpen,
    language,
  } = useEditor();

  if (!activeDoc) return null;

  const anim = activeDoc.animation ?? DEFAULT_ANIMATION_CONFIG;
  const totalFrames = Math.max(2, anim.totalFrames);
  const selectedLayer =
    activeDoc.layers.find((l) => l.id === activeDoc.selectedLayerId) ?? activeDoc.layers[0];
  const selectedTrack = selectedLayer
    ? anim.tracks.find((tr) => tr.layerId === selectedLayer.id)
    : undefined;
  const activeKeyframe = selectedTrack?.keyframes.find((kf) => kf.frame === activeAnimationFrame);
  const hasKeyframeHere = Boolean(activeKeyframe);
  const evaluatedSelected =
    selectedLayer && selectedTrack?.keyframes.length
      ? evaluateLayerAtFrame(selectedLayer, selectedTrack.keyframes, activeAnimationFrame)
      : selectedLayer;
  const timeSec = (activeAnimationFrame / Math.max(1, anim.fps)).toFixed(2);

  return (
    <div className="ps-panel flex flex-col h-full overflow-y-auto p-3 space-y-3 text-xs">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 font-semibold text-zinc-900 dark:text-zinc-100">
          <Film className="w-3.5 h-3.5 text-sky-400" />
          <span>Motion Timeline</span>
        </div>
        <span className="font-mono-nums text-[11px] text-sky-400 font-semibold">
          Frame {activeAnimationFrame + 1} / {totalFrames} · {timeSec}s
        </span>
      </div>

      {/* Transport Bar */}
      <div className="p-2 rounded-lg bg-zinc-100 dark:bg-zinc-800/70 border border-zinc-200 dark:border-zinc-700/70 space-y-2">
        <div className="flex items-center justify-between gap-1.5">
          <div className="flex items-center gap-1">
            <button
              type="button"
              aria-label="Jump to Start Frame"
              onClick={() => {
                setIsPlayingAnimation(false);
                setActiveAnimationFrame(0);
              }}
              className="p-1.5 rounded bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 hover:border-sky-400"
            >
              <SkipBack className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              aria-label="Previous Frame"
              onClick={() => {
                setIsPlayingAnimation(false);
                setActiveAnimationFrame((prev) => Math.max(0, prev - 1));
              }}
              className="p-1.5 rounded bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 hover:border-sky-400"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              aria-label={isPlayingAnimation ? 'Pause Animation' : 'Play Animation'}
              onClick={() => setIsPlayingAnimation(!isPlayingAnimation)}
              className={`px-2.5 py-1.5 rounded font-semibold flex items-center gap-1 whitespace-nowrap transition-transform active:scale-[0.97] ${
                isPlayingAnimation
                  ? 'bg-rose-500 text-white'
                  : 'bg-sky-500 text-white hover:bg-sky-400'
              }`}
            >
              {isPlayingAnimation ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              <span>{isPlayingAnimation ? translate(language, 'panel.pause') : translate(language, 'panel.play')}</span>
            </button>
            <button
              type="button"
              aria-label="Next Frame"
              onClick={() => {
                setIsPlayingAnimation(false);
                setActiveAnimationFrame((prev) => Math.min(totalFrames - 1, prev + 1));
              }}
              className="p-1.5 rounded bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 hover:border-sky-400"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              aria-label="Toggle Loop Playback"
              onClick={() => updateAnimationConfig({ loop: !anim.loop })}
              title="Loop Playback"
              className={`p-1.5 rounded border ${
                anim.loop
                  ? 'border-sky-400 bg-sky-500/15 text-sky-400'
                  : 'border-zinc-200 dark:border-zinc-700 text-zinc-500'
              }`}
            >
              <Repeat className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              aria-label="Toggle Onion Skin"
              onClick={() => updateAnimationConfig({ onionSkin: !anim.onionSkin })}
              title="Onion Skin Ghost Frames"
              className={`p-1.5 rounded border ${
                anim.onionSkin
                  ? 'border-sky-500 bg-sky-500/15 text-sky-400'
                  : 'border-zinc-200 dark:border-zinc-700 text-zinc-500'
              }`}
            >
              <Eye className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Scrubber */}
        <div>
          <input
            type="range"
            aria-label="Timeline Frame Scrubber"
            min={0}
            max={totalFrames - 1}
            value={Math.min(totalFrames - 1, activeAnimationFrame)}
            onChange={(e) => {
              setIsPlayingAnimation(false);
              setActiveAnimationFrame(Number(e.target.value));
            }}
            className="w-full studio-slider"
          />
        </div>

        {/* FPS & Total Frames */}
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="block text-[10px] text-zinc-500 mb-0.5">Frame Rate</label>
            <select
              aria-label="Animation FPS"
              value={anim.fps}
              onChange={(e) =>
                updateAnimationConfig({ fps: Number(e.target.value) as 12 | 24 | 30 | 60 })
              }
              className="w-full px-2 py-1 rounded bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-[11px] font-mono-nums"
            >
              {FPS_OPTIONS.map((fps) => (
                <option key={fps} value={fps}>
                  {fps} fps
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[10px] text-zinc-500 mb-0.5">Duration (Frames)</label>
            <input
              type="number"
              aria-label="Total Frames"
              min={4}
              max={120}
              value={totalFrames}
              onChange={(e) =>
                updateAnimationConfig({
                  totalFrames: Math.max(4, Math.min(120, Number(e.target.value) || 24)),
                })
              }
              className="w-full px-2 py-1 rounded bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-[11px] font-mono-nums"
            />
          </div>
        </div>
      </div>

      {/* Selected Layer 1-Click Motion Presets & Keyframes */}
      {selectedLayer && (
        <div className="p-2.5 rounded-lg bg-zinc-100 dark:bg-zinc-800/50 border border-zinc-200 dark:border-zinc-700/70 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="font-medium truncate">Layer: {selectedLayer.name}</span>
            <div className="flex items-center gap-1.5 shrink-0">
              <span className="text-[10px] font-mono-nums text-zinc-500">
                {selectedTrack?.keyframes.length ?? 0} keys
              </span>
              {(selectedTrack?.keyframes.length ?? 0) > 0 && (
                <button
                  type="button"
                  title="Clear Track"
                  aria-label="Clear Layer Track"
                  onClick={() => clearLayerAnimationTrack(selectedLayer.id)}
                  className="p-1 rounded hover:bg-rose-500/20 text-zinc-500 hover:text-rose-400"
                >
                  <RotateCcw className="w-3 h-3" />
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => toggleLayerKeyframe(selectedLayer.id, activeAnimationFrame)}
              className="py-1.5 px-2 rounded bg-sky-500 hover:bg-sky-400 text-white font-semibold text-[11px] flex items-center justify-center gap-1 whitespace-nowrap"
            >
              <Plus className="w-3 h-3" /> {hasKeyframeHere ? 'Update Key' : '+ Keyframe'}
            </button>
            <button
              type="button"
              disabled={!hasKeyframeHere}
              onClick={() => deleteLayerKeyframe(selectedLayer.id, activeAnimationFrame)}
              className="py-1.5 px-2 rounded bg-zinc-200 dark:bg-zinc-700 hover:bg-rose-500 hover:text-white text-[11px] font-medium flex items-center justify-center gap-1 whitespace-nowrap disabled:opacity-40"
            >
              <Trash2 className="w-3 h-3" /> Delete Key
            </button>
          </div>

          {/* 1-Click Motion Choreography Presets */}
          <div className="space-y-1">
            <div className="flex items-center gap-1 text-[10px] font-medium text-zinc-500">
              <Sparkles className="w-3 h-3 text-sky-400" />
              <span>One-Click Motion Presets</span>
            </div>
            <div className="grid grid-cols-3 gap-1">
              {MOTION_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  title={preset.hint}
                  onClick={() => applyLayerMotionPreset(selectedLayer.id, preset.id)}
                  className="py-1 px-1.5 rounded bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 hover:border-sky-400 hover:text-sky-400 text-[10px] font-medium truncate whitespace-nowrap"
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          {/* Frame Transform & Easing Inspector */}
          {evaluatedSelected && (
            <div className="pt-2 border-t border-zinc-200 dark:border-zinc-700/70 space-y-1.5">
              <div className="grid grid-cols-2 gap-1.5">
                <div>
                  <label className="block text-[10px] text-zinc-500 mb-0.5">Easing Curve</label>
                  <select
                    aria-label="Keyframe Easing"
                    value={activeKeyframe?.easing ?? 'ease-in-out'}
                    onChange={(e) =>
                      updateLayerKeyframe(selectedLayer.id, activeAnimationFrame, {
                        easing: e.target.value as AnimationEasing,
                      })
                    }
                    className="w-full px-1.5 py-1 rounded bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-[10px]"
                  >
                    {EASING_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] text-zinc-500 mb-0.5">Scale (%)</label>
                  <input
                    type="number"
                    aria-label="Keyframe Scale"
                    min={10}
                    max={300}
                    step={5}
                    value={Math.round((activeKeyframe?.scale ?? 1) * 100)}
                    onChange={(e) =>
                      updateLayerKeyframe(selectedLayer.id, activeAnimationFrame, {
                        scale: Math.max(0.1, Math.min(3, (Number(e.target.value) || 100) / 100)),
                      })
                    }
                    className="w-full px-1.5 py-1 rounded bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-[10px] font-mono-nums"
                  />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                <div>
                  <label className="block text-[10px] text-zinc-500 mb-0.5">Opacity (%)</label>
                  <input
                    type="number"
                    aria-label="Keyframe Opacity"
                    min={0}
                    max={100}
                    value={evaluatedSelected.opacity}
                    onChange={(e) =>
                      updateLayerKeyframe(selectedLayer.id, activeAnimationFrame, {
                        opacity: Math.max(0, Math.min(100, Number(e.target.value) || 0)),
                      })
                    }
                    className="w-full px-1.5 py-1 rounded bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-[10px] font-mono-nums"
                  />
                </div>
                <div>
                  <label className="block text-[10px] text-zinc-500 mb-0.5">Rotation (°)</label>
                  <input
                    type="number"
                    aria-label="Keyframe Rotation"
                    min={-720}
                    max={720}
                    value={Math.round(evaluatedSelected.rotation ?? 0)}
                    onChange={(e) =>
                      updateLayerKeyframe(selectedLayer.id, activeAnimationFrame, {
                        rotation: Number(e.target.value) || 0,
                      })
                    }
                    className="w-full px-1.5 py-1 rounded bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-[10px] font-mono-nums"
                  />
                </div>
                <div>
                  <label className="block text-[10px] text-zinc-500 mb-0.5">Blur (px)</label>
                  <input
                    type="number"
                    aria-label="Keyframe Blur"
                    min={0}
                    max={25}
                    step={0.5}
                    value={activeKeyframe?.blurAmount ?? 0}
                    onChange={(e) =>
                      updateLayerKeyframe(selectedLayer.id, activeAnimationFrame, {
                        blurAmount: Math.max(0, Math.min(25, Number(e.target.value) || 0)),
                      })
                    }
                    className="w-full px-1.5 py-1 rounded bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-[10px] font-mono-nums"
                  />
                </div>
              </div>

              {(activeKeyframe?.easing ?? 'ease-in-out') === 'bezier' && (() => {
                const bez: [number, number, number, number] = activeKeyframe?.bezier ?? [0.16, 1, 0.3, 1];
                const samplePts = Array.from({ length: 17 }, (_, idx) => {
                  const u = idx / 16;
                  const yVal = solveCubicBezierEasing(u, bez[0], bez[1], bez[2], bez[3]);
                  const px = 6 + u * 88;
                  const py = 54 - yVal * 44;
                  return `${px.toFixed(1)},${py.toFixed(1)}`;
                }).join(' ');
                return (
                  <div className="p-2 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 space-y-1.5">
                    <div className="flex items-center justify-between text-[10px] font-medium text-zinc-500">
                      <span>Cubic-Bezier Speed Curve</span>
                      <span className="font-mono-nums text-sky-400">
                        [{bez.map((v) => v.toFixed(2)).join(', ')}]
                      </span>
                    </div>
                    <svg viewBox="0 0 100 62" className="w-full h-14 bg-zinc-950 rounded border border-zinc-800">
                      <line x1="6" y1="54" x2="94" y2="10" stroke="#3f3f46" strokeDasharray="2 2" strokeWidth="1" />
                      <polyline fill="none" stroke="#f59e0b" strokeWidth="2" points={samplePts} />
                    </svg>
                    <div className="grid grid-cols-4 gap-1">
                      {BEZIER_PRESETS.map((bp) => (
                        <button
                          key={bp.label}
                          type="button"
                          onClick={() =>
                            updateLayerKeyframe(selectedLayer.id, activeAnimationFrame, {
                              easing: 'bezier',
                              bezier: bp.bezier,
                            })
                          }
                          className="py-0.5 px-1 rounded bg-zinc-100 dark:bg-zinc-800 hover:bg-sky-500 hover:text-white text-[9px] font-medium"
                        >
                          {bp.label}
                        </button>
                      ))}
                    </div>
                    <div className="grid grid-cols-4 gap-1">
                      {(['x1', 'y1', 'x2', 'y2'] as const).map((axis, idx) => (
                        <label key={axis} className="text-[9px] text-zinc-500">
                          {axis.toUpperCase()}
                          <input
                            type="number"
                            aria-label={`Bezier ${axis.toUpperCase()}`}
                            min={idx % 2 === 0 ? 0.01 : -0.35}
                            max={idx % 2 === 0 ? 0.99 : 1.35}
                            step={0.05}
                            value={bez[idx]}
                            onChange={(e) => {
                              const next: [number, number, number, number] = [...bez] as [number, number, number, number];
                              next[idx] = Number(e.target.value) || 0;
                              updateLayerKeyframe(selectedLayer.id, activeAnimationFrame, {
                                easing: 'bezier',
                                bezier: next,
                              });
                            }}
                            className="w-full px-1 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-[9px] font-mono-nums"
                          />
                        </label>
                      ))}
                    </div>
                  </div>
                );
              })()}
            </div>
          )}
        </div>
      )}

      {/* Tracks List */}
      <div className="space-y-1.5 flex-1">
        <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
          Layer Keyframe Tracks
        </div>
        {activeDoc.layers.map((layer) => {
          const track = anim.tracks.find((t) => t.layerId === layer.id);
          const keyframes = track?.keyframes ?? [];
          return (
            <div
              key={layer.id}
              className="p-2 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/60 space-y-1.5"
            >
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-medium truncate">{layer.name}</span>
                <span className="font-mono-nums text-[10px] text-zinc-500">
                  {keyframes.length} kf
                </span>
              </div>
              <div className="relative h-4 rounded bg-zinc-100 dark:bg-zinc-800 overflow-hidden">
                <div
                  className="absolute top-0 bottom-0 w-0.5 bg-sky-500 z-10"
                  style={{ left: `${(activeAnimationFrame / Math.max(1, totalFrames - 1)) * 100}%` }}
                />
                {keyframes.map((kf) => (
                  <button
                    key={`${layer.id}-${kf.frame}`}
                    type="button"
                    title={`Jump to Frame ${kf.frame + 1}`}
                    onClick={() => {
                      setIsPlayingAnimation(false);
                      setActiveAnimationFrame(kf.frame);
                    }}
                    style={{ left: `${(kf.frame / Math.max(1, totalFrames - 1)) * 100}%` }}
                    className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-2.5 h-2.5 rotate-45 bg-sky-400 border border-zinc-950 hover:bg-sky-400"
                  />
                ))}
              </div>
            </div>
          );
        })}
      </div>

      <div className="grid grid-cols-2 gap-1.5">
        <button
          type="button"
          onClick={() => void exportAnimatedGif()}
          className="py-2 px-2 rounded-lg bg-sky-500 hover:bg-sky-400 text-white font-semibold flex items-center justify-center gap-1 whitespace-nowrap transition-transform active:scale-[0.98]"
        >
          <Download className="w-3.5 h-3.5" /> Export GIF
        </button>
        <button
          type="button"
          onClick={() => setExportModalOpen(true)}
          className="py-2 px-2 rounded-lg bg-zinc-200 dark:bg-zinc-800 hover:bg-zinc-300 dark:hover:bg-zinc-700 text-zinc-900 dark:text-zinc-100 font-semibold flex items-center justify-center gap-1 whitespace-nowrap transition-transform active:scale-[0.98]"
        >
          <Film className="w-3.5 h-3.5 text-sky-400" /> APNG / Video…
        </button>
      </div>
      <button
        type="button"
        onClick={() => setVideoExtractModalOpen(true)}
        className="w-full py-1.5 px-2 rounded-lg border border-zinc-300 dark:border-zinc-700 hover:border-sky-500 text-zinc-700 dark:text-zinc-300 font-medium flex items-center justify-center gap-1.5 text-[11px]"
      >
        <Plus className="w-3 h-3 text-sky-400" /> Extract Video / Cinemagraph Layers…
      </button>
    </div>
  );
});
