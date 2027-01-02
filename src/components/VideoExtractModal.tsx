import { useModalEscape } from '../hooks/useModalEscape';
import { useAccessibleDialog } from '../hooks/useAccessibleDialog';
import React, { useEffect, useRef, useState } from 'react';
import { Film, Layers, Lock, Play, Sparkles, Upload, X } from 'lucide-react';
import { useEditor } from '../state/EditorContext';
import { translate } from '../i18n/translations';

export interface ExtractedVideoFrame {
  id: string;
  label: string;
  timeSec: number;
  dataUrl: string;
  width: number;
  height: number;
}

export function buildFrameSampleTimestamps(
  startSec: number,
  endSec: number,
  count: number
): number[] {
  const safeCount = Math.max(2, Math.min(24, Math.round(count)));
  const start = Math.max(0, startSec);
  const end = Math.max(start + 0.05, endSec);
  const step = (end - start) / Math.max(1, safeCount - 1);
  return Array.from({ length: safeCount }, (_, i) => Number((start + i * step).toFixed(3)));
}

export const VideoExtractModal: React.FC = () => {
  const {
    videoExtractModalOpen,
    setVideoExtractModalOpen,
    activeDoc,
    openCapturedPhoto,
    importImagesAsLayers,
    updateAnimationConfig,
    setRightPanelCollapsed,
    setRightPanelTab,
    showToast,
    language,
  } = useEditor();
  useModalEscape(videoExtractModalOpen, () => setVideoExtractModalOpen(false));
  const dialogRef = useAccessibleDialog<HTMLDivElement>(videoExtractModalOpen);


  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [duration, setDuration] = useState<number>(4);
  const [startSec, setStartSec] = useState<number>(0);
  const [endSec, setEndSec] = useState<number>(3);
  const [frameCount, setFrameCount] = useState<number>(8);
  const [cinemagraphEnabled, setCinemagraphEnabled] = useState<boolean>(false);
  const [freezeRect, setFreezeRect] = useState<{ x: number; y: number; w: number; h: number }>({
    x: 0.1,
    y: 0.55,
    w: 0.8,
    h: 0.35,
  });
  const [isExtracting, setIsExtracting] = useState<boolean>(false);
  const [extractedFrames, setExtractedFrames] = useState<ExtractedVideoFrame[]>([]);
  const [previewTime, setPreviewTime] = useState<number>(0);
  const [isDraggingFreeze, setIsDraggingFreeze] = useState<boolean>(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const freezeDragStartRef = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    return () => {
      if (videoUrl) {
        URL.revokeObjectURL(videoUrl);
      }
    };
  }, [videoUrl]);

  if (!videoExtractModalOpen) return null;

  const handleSelectVideo = (files: FileList | null) => {
    const file = files?.[0];
    if (!file) return;
    if (videoUrl) URL.revokeObjectURL(videoUrl);
    const url = URL.createObjectURL(file);
    setVideoFile(file);
    setVideoUrl(url);
    setExtractedFrames([]);
    setStartSec(0);
    setPreviewTime(0);
  };

  const seekVideoTo = (video: HTMLVideoElement, timeSec: number): Promise<void> =>
    new Promise((resolve) => {
      let settled = false;
      const done = () => {
        if (settled) return;
        settled = true;
        video.removeEventListener('seeked', done);
        resolve();
      };
      video.addEventListener('seeked', done);
      try {
        video.currentTime = Math.max(0, Math.min(duration || 10, timeSec));
      } catch {
        done();
      }
      setTimeout(done, 450);
    });

  const handleExtractFrames = async () => {
    const video = videoRef.current;
    if (!video || !videoUrl) {
      showToast('Select a local video file (.mp4, .webm, .mov) first');
      return;
    }
    setIsExtracting(true);
    try {
      const timestamps = buildFrameSampleTimestamps(startSec, endSec, frameCount);
      const vw = Math.max(320, Math.min(960, video.videoWidth || 640));
      const aspect = video.videoWidth && video.videoHeight ? video.videoHeight / video.videoWidth : 9 / 16;
      const vh = Math.max(180, Math.round(vw * aspect));

      const workCanvas = document.createElement('canvas');
      workCanvas.width = vw;
      workCanvas.height = vh;
      const ctx = workCanvas.getContext('2d');
      if (!ctx) return;

      // Capture reference freeze frame at start timestamp if Cinemagraph Freeze Mask is enabled
      let freezeCanvas: HTMLCanvasElement | null = null;
      if (cinemagraphEnabled) {
        await seekVideoTo(video, timestamps[0]);
        freezeCanvas = document.createElement('canvas');
        freezeCanvas.width = vw;
        freezeCanvas.height = vh;
        const fctx = freezeCanvas.getContext('2d');
        if (fctx) {
          fctx.drawImage(video, 0, 0, vw, vh);
        }
      }

      const frames: ExtractedVideoFrame[] = [];
      for (let i = 0; i < timestamps.length; i += 1) {
        const t = timestamps[i];
        await seekVideoTo(video, t);
        ctx.clearRect(0, 0, vw, vh);
        ctx.drawImage(video, 0, 0, vw, vh);

        if (cinemagraphEnabled && freezeCanvas && i > 0) {
          const rx = Math.round(freezeRect.x * vw);
          const ry = Math.round(freezeRect.y * vh);
          const rw = Math.max(4, Math.round(freezeRect.w * vw));
          const rh = Math.max(4, Math.round(freezeRect.h * vh));
          ctx.drawImage(freezeCanvas, rx, ry, rw, rh, rx, ry, rw, rh);
        }

        frames.push({
          id: `vid-frame-${i}-${Date.now()}`,
          label: `Frame ${i + 1} (${t.toFixed(2)}s)`,
          timeSec: t,
          dataUrl: workCanvas.toDataURL('image/png'),
          width: vw,
          height: vh,
        });
      }

      setExtractedFrames(frames);
      showToast(
        cinemagraphEnabled
          ? `Extracted ${frames.length} cinemagraph frames with frozen still region`
          : `Extracted ${frames.length} video frames offline`
      );
    } catch {
      showToast('Unable to decode video frames in this browser');
    } finally {
      setIsExtracting(false);
    }
  };

  const handleApplyToWorkspace = async () => {
    if (extractedFrames.length === 0) return;
    const files: File[] = [];
    for (let i = 0; i < extractedFrames.length; i += 1) {
      const f = extractedFrames[i];
      const res = await fetch(f.dataUrl);
      const blob = await res.blob();
      files.push(
        new File([blob], `${(videoFile?.name || 'clip').replace(/\.[^.]+$/, '')}-f${i + 1}.png`, {
          type: 'image/png',
        })
      );
    }

    if (!activeDoc) {
      const first = extractedFrames[0];
      await openCapturedPhoto(
        first.dataUrl,
        first.width,
        first.height,
        `${(videoFile?.name || 'video').replace(/\.[^.]+$/, '')}-cinemagraph.png`
      );
    }
    await importImagesAsLayers(files);
    updateAnimationConfig({
      totalFrames: Math.max(extractedFrames.length, 12),
      fps: 12,
      loop: true,
    });
    setRightPanelCollapsed(false);
    setRightPanelTab('timeline');
    setVideoExtractModalOpen(false);
    showToast(`Stacked ${files.length} video layers and configured Motion Timeline`);
  };

  return (
    <div
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-label={translate(language, 'modal.videoExtract')}
      onClick={() => setVideoExtractModalOpen(false)}
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-3xl max-h-[90vh] rounded-2xl bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 shadow-2xl overflow-hidden flex flex-col text-zinc-900 dark:text-zinc-100"
      >
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Film className="w-4 h-4 text-sky-500" />
            <h2 className="text-sm font-display font-semibold">
              {translate(language, 'modal.videoExtract')}
            </h2>
          </div>
          <button
            type="button"
            aria-label={translate(language, 'modal.close')}
            onClick={() => setVideoExtractModalOpen(false)}
            className="p-1.5 rounded-lg text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {!videoUrl ? (
            <div className="rounded-xl border-2 border-dashed border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900/60 p-8 text-center space-y-3">
              <Film className="w-9 h-9 text-sky-500 mx-auto" />
              <div className="text-sm font-semibold">
                Extract frame stacks & cinemagraph loops offline
              </div>
              <p className="text-xs text-zinc-500 max-w-md mx-auto">
                Choose a local MP4, WebM, or MOV clip. Every frame is sampled directly on-device with an optional frozen still mask for cinemagraphs.
              </p>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold inline-flex items-center gap-2"
              >
                <Upload className="w-4 h-4" />
                Select Local Video File
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Video Player + Cinemagraph Freeze Box */}
              <div className="space-y-2">
                <div
                  className="relative aspect-video rounded-lg overflow-hidden bg-black border border-zinc-700 select-none"
                  onPointerDown={(e) => {
                    if (!cinemagraphEnabled) return;
                    const rect = e.currentTarget.getBoundingClientRect();
                    const x = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
                    const y = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
                    freezeDragStartRef.current = { x, y };
                    setIsDraggingFreeze(true);
                  }}
                  onPointerMove={(e) => {
                    if (!isDraggingFreeze || !freezeDragStartRef.current) return;
                    const rect = e.currentTarget.getBoundingClientRect();
                    const cx = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
                    const cy = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
                    const sx = freezeDragStartRef.current.x;
                    const sy = freezeDragStartRef.current.y;
                    setFreezeRect({
                      x: Math.min(sx, cx),
                      y: Math.min(sy, cy),
                      w: Math.max(0.05, Math.abs(cx - sx)),
                      h: Math.max(0.05, Math.abs(cy - sy)),
                    });
                  }}
                  onPointerUp={() => setIsDraggingFreeze(false)}
                >
                  <video
                    ref={videoRef}
                    src={videoUrl}
                    controls={!cinemagraphEnabled}
                    muted
                    playsInline
                    onLoadedMetadata={(e) => {
                      const d = e.currentTarget.duration || 4;
                      setDuration(d);
                      setEndSec(Math.min(d, 4));
                    }}
                    className="w-full h-full object-contain"
                  />
                  {cinemagraphEnabled && (
                    <div
                      className="absolute border-2 border-sky-400 bg-sky-500/20 pointer-events-none flex items-start justify-start p-1"
                      style={{
                        left: `${freezeRect.x * 100}%`,
                        top: `${freezeRect.y * 100}%`,
                        width: `${freezeRect.w * 100}%`,
                        height: `${freezeRect.h * 100}%`,
                      }}
                    >
                      <span className="px-1.5 py-0.5 rounded bg-sky-500 text-white text-[9px] font-semibold flex items-center gap-1">
                        <Lock className="w-2.5 h-2.5" /> Frozen Still Zone
                      </span>
                    </div>
                  )}
                </div>

                <div>
                  <div className="flex items-center justify-between text-[11px] text-zinc-500 mb-1">
                    <span>Scrub Preview</span>
                    <span className="font-mono-nums">{previewTime.toFixed(2)}s / {duration.toFixed(2)}s</span>
                  </div>
                  <input
                    type="range"
                    aria-label="Scrub Video Time"
                    min={0}
                    max={Math.max(0.5, duration)}
                    step={0.05}
                    value={previewTime}
                    onChange={(e) => {
                      const t = Number(e.target.value);
                      setPreviewTime(t);
                      if (videoRef.current) videoRef.current.currentTime = t;
                    }}
                    className="w-full studio-slider"
                  />
                </div>
              </div>

              {/* Extraction Controls */}
              <div className="space-y-3 p-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold truncate">{videoFile?.name}</span>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="text-[11px] text-sky-500 hover:underline shrink-0"
                  >
                    Change video
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2.5 text-xs">
                  <label className="space-y-1">
                    <span className="text-[11px] text-zinc-500">Start (s)</span>
                    <input
                      type="number"
                      aria-label="Clip Start Seconds"
                      min={0}
                      max={Math.max(0, endSec - 0.1)}
                      step={0.1}
                      value={startSec}
                      onChange={(e) => setStartSec(Math.max(0, Number(e.target.value) || 0))}
                      className="w-full px-2 py-1 rounded bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-700 font-mono-nums"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[11px] text-zinc-500">End (s)</span>
                    <input
                      type="number"
                      aria-label="Clip End Seconds"
                      min={startSec + 0.1}
                      max={duration}
                      step={0.1}
                      value={endSec}
                      onChange={(e) => setEndSec(Math.min(duration, Number(e.target.value) || duration))}
                      className="w-full px-2 py-1 rounded bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-700 font-mono-nums"
                    />
                  </label>
                </div>

                <div>
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span>Frames to Extract</span>
                    <span className="font-mono-nums font-semibold text-sky-500">{frameCount} frames</span>
                  </div>
                  <input
                    type="range"
                    aria-label="Extracted Frame Count"
                    min={4}
                    max={16}
                    step={1}
                    value={frameCount}
                    onChange={(e) => setFrameCount(Number(e.target.value))}
                    className="w-full studio-slider"
                  />
                </div>

                <label className="flex items-start gap-2 p-2.5 rounded-lg bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={cinemagraphEnabled}
                    onChange={(e) => setCinemagraphEnabled(e.target.checked)}
                    className="mt-0.5"
                  />
                  <div className="text-[11px]">
                    <div className="font-semibold flex items-center gap-1">
                      <Sparkles className="w-3 h-3 text-sky-400" />
                      Cinemagraph Freeze Mask
                    </div>
                    <div className="text-zinc-500">
                      Drag over the video to freeze a stationary still zone across all extracted frames.
                    </div>
                  </div>
                </label>

                <button
                  type="button"
                  disabled={isExtracting}
                  onClick={handleExtractFrames}
                  className="w-full py-2 rounded-lg bg-sky-500 hover:bg-sky-400 disabled:opacity-50 text-zinc-950 text-xs font-semibold flex items-center justify-center gap-1.5"
                >
                  <Play className="w-3.5 h-3.5" />
                  {isExtracting ? 'Extracting Frames...' : `Sample ${frameCount} Frames`}
                </button>
              </div>
            </div>
          )}

          {/* Extracted Filmstrip */}
          {extractedFrames.length > 0 && (
            <div className="space-y-2">
              <div className="text-xs font-semibold flex items-center justify-between">
                <span>Extracted Frame Stack ({extractedFrames.length})</span>
                <span className="text-[11px] text-zinc-500">Ready to stack as editable layers</span>
              </div>
              <div className="grid grid-cols-4 sm:grid-cols-8 gap-2">
                {extractedFrames.map((f) => (
                  <div
                    key={f.id}
                    className="rounded border border-zinc-200 dark:border-zinc-800 overflow-hidden bg-zinc-900"
                  >
                    <img src={f.dataUrl} alt={f.label} className="w-full aspect-video object-cover" />
                    <div className="px-1 py-0.5 text-[9px] font-mono-nums text-zinc-300 truncate text-center">
                      {f.timeSec.toFixed(1)}s
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="px-3 py-1.5 rounded-lg border border-zinc-300 dark:border-zinc-700 text-xs font-medium hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center gap-1.5"
          >
            <Upload className="w-3.5 h-3.5" /> Browse Video…
          </button>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setVideoExtractModalOpen(false)}
              className="px-3 py-1.5 rounded-lg text-xs text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={extractedFrames.length === 0}
              onClick={handleApplyToWorkspace}
              className="px-4 py-1.5 rounded-lg bg-sky-500 hover:bg-sky-400 disabled:opacity-40 text-white text-xs font-semibold flex items-center gap-1.5"
            >
              <Layers className="w-3.5 h-3.5" />
              Add {extractedFrames.length || ''} Layers to Canvas
            </button>
          </div>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          aria-label="Choose video file"
          accept="video/mp4,video/webm,video/quicktime,video/*"
          onChange={(e) => {
            handleSelectVideo(e.target.files);
            e.target.value = '';
          }}
          className="hidden"
        />
      </div>
    </div>
  );
};
