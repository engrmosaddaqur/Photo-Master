import { useModalEscape } from '../hooks/useModalEscape';
import { useAccessibleDialog } from '../hooks/useAccessibleDialog';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Camera, Focus, Grid3X3, Layers, RefreshCw, SunMedium, Upload, X } from 'lucide-react';
import { useEditor } from '../state/EditorContext';
import { fileToDataUrl } from '../services/samplePhotos';

export type ViewfinderAspect = 'free' | '3:2' | '4:5' | '16:9';

export function buildCapturedPhotoFilename(now: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  const stamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(
    now.getHours()
  )}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
  return `camera-${stamp}.jpg`;
}

export function computeCameraCaptureDimensions(
  videoW: number,
  videoH: number,
  maxDim = 2200
): { width: number; height: number } {
  const w = Math.max(1, Math.round(videoW));
  const h = Math.max(1, Math.round(videoH));
  const scale = Math.max(w, h) > maxDim ? maxDim / Math.max(w, h) : 1;
  return {
    width: Math.max(1, Math.round(w * scale)),
    height: Math.max(1, Math.round(h * scale)),
  };
}

export function computeAspectGuideBox(
  containerW: number,
  containerH: number,
  aspect: ViewfinderAspect
): { x: number; y: number; width: number; height: number } | null {
  if (aspect === 'free' || containerW <= 0 || containerH <= 0) return null;
  const targetRatio =
    aspect === '3:2' ? 3 / 2 : aspect === '4:5' ? 4 / 5 : 16 / 9;
  const currentRatio = containerW / containerH;
  if (currentRatio > targetRatio) {
    const height = containerH;
    const width = Math.round(height * targetRatio);
    return { x: Math.round((containerW - width) / 2), y: 0, width, height };
  }
  const width = containerW;
  const height = Math.round(width / targetRatio);
  return { x: 0, y: Math.round((containerH - height) / 2), width, height };
}

export const CameraCaptureModal: React.FC = () => {
  const {
    cameraModalOpen,
    setCameraModalOpen,
    openCapturedPhoto,
    openHdrBracketInMerge,
    showToast,
  } = useEditor();

  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [showGrid, setShowGrid] = useState<boolean>(true);
  const [zebraEnabled, setZebraEnabled] = useState<boolean>(false);
  const [focusPeakingEnabled, setFocusPeakingEnabled] = useState<boolean>(false);
  const [aspectGuide, setAspectGuide] = useState<ViewfinderAspect>('free');
  const [isReady, setIsReady] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isCapturing, setIsCapturing] = useState<boolean>(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const overlayCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fallbackInputRef = useRef<HTMLInputElement | null>(null);

  const stopStream = useCallback(() => {
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setIsReady(false);
  }, []);

  const dialogRef = useAccessibleDialog<HTMLDivElement>(cameraModalOpen);
  useModalEscape(cameraModalOpen, () => {
    stopStream();
    setCameraModalOpen(false);
  });

  const startCamera = useCallback(
    async (mode: 'environment' | 'user') => {
      stopStream();
      setErrorMessage(null);

      if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
        setErrorMessage('Live camera stream is unavailable in this browser. Use native camera capture below.');
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: mode },
            width: { ideal: 1920 },
            height: { ideal: 1080 },
          },
          audio: false,
        });
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
          setIsReady(true);
        }
      } catch (err) {
        const msg =
          err instanceof Error && err.name === 'NotAllowedError'
            ? 'Camera access was denied. Enable camera permission or capture via device picker below.'
            : 'No live camera detected. You can still take or import a photo using your device camera below.';
        setErrorMessage(msg);
      }
    },
    [stopStream]
  );

  useEffect(() => {
    if (!cameraModalOpen) {
      stopStream();
      return;
    }
    startCamera(facingMode);
    return () => {
      stopStream();
    };
  }, [cameraModalOpen, facingMode, startCamera, stopStream]);

  // Live Studio Viewfinder Zebra (>95% luma) + Focus Peaking (Sobel green edges)
  useEffect(() => {
    if (!cameraModalOpen || !isReady || (!zebraEnabled && !focusPeakingEnabled)) {
      const overlay = overlayCanvasRef.current;
      if (overlay) {
        const octx = overlay.getContext('2d');
        octx?.clearRect(0, 0, overlay.width, overlay.height);
      }
      return;
    }

    let rafId = 0;
    const analysisW = 240;
    const analysisH = 135;
    const workCanvas = document.createElement('canvas');
    workCanvas.width = analysisW;
    workCanvas.height = analysisH;
    const workCtx = workCanvas.getContext('2d', { willReadFrequently: true });
    let phase = 0;

    const tick = () => {
      const video = videoRef.current;
      const overlay = overlayCanvasRef.current;
      if (
        video &&
        overlay &&
        workCtx &&
        video.videoWidth > 0 &&
        video.videoHeight > 0 &&
        video.readyState >= 2
      ) {
        if (overlay.width !== analysisW || overlay.height !== analysisH) {
          overlay.width = analysisW;
          overlay.height = analysisH;
        }
        const octx = overlay.getContext('2d');
        if (octx) {
          workCtx.save();
          workCtx.clearRect(0, 0, analysisW, analysisH);
          if (facingMode === 'user') {
            workCtx.translate(analysisW, 0);
            workCtx.scale(-1, 1);
          }
          workCtx.drawImage(video, 0, 0, analysisW, analysisH);
          workCtx.restore();

          const src = workCtx.getImageData(0, 0, analysisW, analysisH);
          const out = octx.createImageData(analysisW, analysisH);
          const s = src.data;
          const d = out.data;
          phase = (phase + 1) % 8;

          for (let y = 1; y < analysisH - 1; y++) {
            for (let x = 1; x < analysisW - 1; x++) {
              const idx = (y * analysisW + x) * 4;
              const luma = 0.299 * s[idx] + 0.587 * s[idx + 1] + 0.114 * s[idx + 2];

              if (zebraEnabled && luma > 242 && ((x + y + phase) % 6 < 3)) {
                d[idx] = 244;
                d[idx + 1] = 63;
                d[idx + 2] = 94;
                d[idx + 3] = 205;
                continue;
              }

              if (focusPeakingEnabled) {
                const lLeft = 0.299 * s[idx - 4] + 0.587 * s[idx - 3] + 0.114 * s[idx - 2];
                const lRight = 0.299 * s[idx + 4] + 0.587 * s[idx + 5] + 0.114 * s[idx + 6];
                const up = idx - analysisW * 4;
                const dn = idx + analysisW * 4;
                const lUp = 0.299 * s[up] + 0.587 * s[up + 1] + 0.114 * s[up + 2];
                const lDn = 0.299 * s[dn] + 0.587 * s[dn + 1] + 0.114 * s[dn + 2];
                const edge = Math.abs(lRight - lLeft) + Math.abs(lDn - lUp);
                if (edge > 78) {
                  d[idx] = 34;
                  d[idx + 1] = 211;
                  d[idx + 2] = 102;
                  d[idx + 3] = 225;
                }
              }
            }
          }
          octx.putImageData(out, 0, 0);
        }
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [cameraModalOpen, isReady, zebraEnabled, focusPeakingEnabled, facingMode]);

  if (!cameraModalOpen) return null;

  const renderSnapshotCanvas = (): HTMLCanvasElement | null => {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) return null;
    const { width, height } = computeCameraCaptureDimensions(video.videoWidth, video.videoHeight, 2200);
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    if (facingMode === 'user') {
      ctx.translate(width, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(video, 0, 0, width, height);
    return canvas;
  };

  const handleCaptureFrame = async () => {
    const canvas = renderSnapshotCanvas();
    if (!canvas) return;
    setIsCapturing(true);
    try {
      const dataUrl = canvas.toDataURL('image/jpeg', 0.92);
      const filename = buildCapturedPhotoFilename();
      stopStream();
      setCameraModalOpen(false);
      await openCapturedPhoto(dataUrl, canvas.width, canvas.height, filename);
    } catch {
      showToast('Failed to capture camera frame');
    } finally {
      setIsCapturing(false);
    }
  };

  const handleCaptureHdrBracket = async () => {
    const baseCanvas = renderSnapshotCanvas();
    if (!baseCanvas) return;
    setIsCapturing(true);
    try {
      const scale = Math.min(1, 960 / Math.max(baseCanvas.width, baseCanvas.height));
      const w = Math.max(32, Math.round(baseCanvas.width * scale));
      const h = Math.max(32, Math.round(baseCanvas.height * scale));
      const makeEv = (gain: number, label: string, idx: number) => {
        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        const ctx = c.getContext('2d', { willReadFrequently: true });
        if (ctx) {
          ctx.drawImage(baseCanvas, 0, 0, w, h);
          const id = ctx.getImageData(0, 0, w, h);
          const d = id.data;
          for (let i = 0; i < d.length; i += 4) {
            d[i] = Math.max(0, Math.min(255, Math.round(d[i] * gain)));
            d[i + 1] = Math.max(0, Math.min(255, Math.round(d[i + 1] * gain)));
            d[i + 2] = Math.max(0, Math.min(255, Math.round(d[i + 2] * gain)));
          }
          ctx.putImageData(id, 0, 0);
        }
        return {
          id: `cam-hdr-${Date.now()}-${idx}`,
          label,
          dataUrl: c.toDataURL('image/png'),
        };
      };
      const frames = [
        makeEv(0.62, 'Camera Bracket (-1.0 EV)', 0),
        makeEv(1.0, 'Camera Bracket (0.0 EV)', 1),
        makeEv(1.42, 'Camera Bracket (+1.0 EV)', 2),
      ];
      stopStream();
      openHdrBracketInMerge(frames);
    } catch {
      showToast('Failed to capture HDR bracket');
    } finally {
      setIsCapturing(false);
    }
  };

  const handleFallbackFile = async (files: FileList | null) => {
    const file = files?.[0];
    if (!file) return;
    try {
      const loaded = await fileToDataUrl(file, 2200);
      stopStream();
      setCameraModalOpen(false);
      await openCapturedPhoto(
        loaded.dataUrl,
        loaded.width,
        loaded.height,
        loaded.name || buildCapturedPhotoFilename()
      );
    } catch {
      showToast('Unable to load captured photograph');
    }
  };

  return (
    <div
      onClick={() => {
        stopStream();
        setCameraModalOpen(false);
      }}
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-label="Camera Capture"
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl rounded-2xl bg-zinc-950 border border-zinc-800 shadow-2xl overflow-hidden text-zinc-100 flex flex-col"
      >
        {/* Top Bar */}
        <div className="px-4 py-3 border-b border-zinc-800 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Camera className="w-4 h-4 text-sky-500" />
            <h2 className="text-sm font-display font-semibold">Studio Viewfinder</h2>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setZebraEnabled((z) => !z)}
              aria-label="Toggle Zebra Exposure Warning"
              title="Toggle Zebra Highlight Warning (>95%)"
              className={`px-2 py-1 rounded-lg text-[11px] font-medium flex items-center gap-1 transition-colors ${
                zebraEnabled ? 'bg-rose-500/20 text-rose-300 border border-rose-500/40' : 'text-zinc-400 hover:bg-zinc-800'
              }`}
            >
              <SunMedium className="w-3.5 h-3.5" /> Zebra
            </button>
            <button
              type="button"
              onClick={() => setFocusPeakingEnabled((f) => !f)}
              aria-label="Toggle Focus Peaking"
              title="Toggle Live Focus Peaking Edges"
              className={`px-2 py-1 rounded-lg text-[11px] font-medium flex items-center gap-1 transition-colors ${
                focusPeakingEnabled
                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                  : 'text-zinc-400 hover:bg-zinc-800'
              }`}
            >
              <Focus className="w-3.5 h-3.5" /> Peaking
            </button>
            <select
              aria-label="Viewfinder Aspect Guide"
              value={aspectGuide}
              onChange={(e) => setAspectGuide(e.target.value as ViewfinderAspect)}
              className="px-2 py-1 rounded-lg bg-zinc-900 border border-zinc-700 text-[11px] text-zinc-200"
            >
              <option value="free">Guide: Free</option>
              <option value="3:2">Guide: 3:2</option>
              <option value="4:5">Guide: 4:5</option>
              <option value="16:9">Guide: 16:9</option>
            </select>
            <button
              type="button"
              onClick={() => setShowGrid((g) => !g)}
              title="Toggle Rule-of-Thirds Grid"
              className={`p-1.5 rounded-lg transition-colors ${
                showGrid ? 'bg-sky-500/20 text-sky-400' : 'text-zinc-400 hover:bg-zinc-800'
              }`}
            >
              <Grid3X3 className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setFacingMode((m) => (m === 'environment' ? 'user' : 'environment'))}
              title="Switch Front / Rear Camera"
              className="p-1.5 rounded-lg text-zinc-300 hover:bg-zinc-800 flex items-center gap-1 text-xs"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">
                {facingMode === 'environment' ? 'Rear' : 'Front'}
              </span>
            </button>
            <button
              type="button"
              onClick={() => {
                stopStream();
                setCameraModalOpen(false);
              }}
              className="p-1.5 rounded-lg text-zinc-400 hover:bg-zinc-800"
              aria-label="Close camera"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Live Viewfinder */}
        <div className="relative aspect-[4/3] sm:aspect-video bg-black flex items-center justify-center overflow-hidden">
          <video
            ref={videoRef}
            playsInline
            muted
            autoPlay
            className={`w-full h-full object-cover ${facingMode === 'user' ? '-scale-x-100' : ''}`}
          />

          {/* Zebra & Focus Peaking Overlay Canvas */}
          {(zebraEnabled || focusPeakingEnabled) && (
            <canvas
              ref={overlayCanvasRef}
              className="pointer-events-none absolute inset-0 w-full h-full object-cover"
            />
          )}

          {/* Aspect Ratio Framing Guide */}
          {aspectGuide !== 'free' && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <div
                className="border-2 border-sky-400/80 shadow-[0_0_0_9999px_rgba(0,0,0,0.45)]"
                style={{
                  aspectRatio:
                    aspectGuide === '3:2' ? '3 / 2' : aspectGuide === '4:5' ? '4 / 5' : '16 / 9',
                  height: aspectGuide === '4:5' ? '92%' : undefined,
                  width: aspectGuide !== '4:5' ? '92%' : undefined,
                  maxHeight: '92%',
                  maxWidth: '92%',
                }}
              >
                <span className="m-1.5 inline-block px-1.5 py-0.5 rounded bg-black/70 text-[10px] font-mono-nums text-sky-300">
                  {aspectGuide}
                </span>
              </div>
            </div>
          )}

          {/* Rule-of-Thirds Composition Grid */}
          {isReady && showGrid && (
            <div className="pointer-events-none absolute inset-0 grid grid-cols-3 grid-rows-3">
              {Array.from({ length: 9 }).map((_, idx) => (
                <div key={idx} className="border border-white/15" />
              ))}
            </div>
          )}

          {errorMessage && (
            <div className="absolute inset-0 bg-zinc-950/95 flex flex-col items-center justify-center p-6 text-center space-y-4">
              <div className="w-12 h-12 rounded-2xl bg-sky-500/15 text-sky-500 flex items-center justify-center">
                <Camera className="w-6 h-6" />
              </div>
              <p className="text-xs sm:text-sm text-zinc-300 max-w-sm leading-relaxed">
                {errorMessage}
              </p>
              <button
                type="button"
                onClick={() => fallbackInputRef.current?.click()}
                className="px-4 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold flex items-center gap-2"
              >
                <Upload className="w-4 h-4" />
                Open Device Camera / Select Photo
              </button>
            </div>
          )}
        </div>

        {/* Shutter Controls */}
        <div className="px-5 py-4 bg-zinc-900 border-t border-zinc-800 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => fallbackInputRef.current?.click()}
            className="px-3 py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-xs font-medium text-zinc-200 flex items-center gap-1.5"
          >
            <Upload className="w-3.5 h-3.5" /> Native Camera
          </button>

          <div className="flex items-center gap-3">
            <button
              type="button"
              disabled={!isReady || isCapturing}
              onClick={handleCaptureFrame}
              aria-label="Capture Photo"
              className="w-14 h-14 rounded-full border-4 border-white/80 bg-sky-500 hover:bg-sky-400 disabled:opacity-40 transition-transform active:scale-95 flex items-center justify-center shadow-lg"
            >
              <Camera className="w-5 h-5 text-zinc-950" />
            </button>
            <button
              type="button"
              disabled={!isReady || isCapturing}
              onClick={handleCaptureHdrBracket}
              aria-label="Capture 3-Shot HDR Bracket"
              title="Capture 3-Shot HDR Bracket (-1, 0, +1 EV) into Merge"
              className="px-3 py-2 rounded-xl bg-sky-500/20 border border-sky-500/40 hover:bg-sky-500/30 disabled:opacity-40 text-xs font-semibold text-sky-300 flex items-center gap-1.5"
            >
              <Layers className="w-3.5 h-3.5" />
              3-Shot HDR
            </button>
          </div>

          <div className="text-[11px] text-zinc-400 w-24 text-right">
            {isReady ? 'Ready to shoot' : errorMessage ? 'Fallback ready' : 'Starting...'}
          </div>
        </div>

        <input
          ref={fallbackInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          onChange={(e) => {
            handleFallbackFile(e.target.files);
            e.target.value = '';
          }}
          className="hidden"
        />
      </div>
    </div>
  );
};
