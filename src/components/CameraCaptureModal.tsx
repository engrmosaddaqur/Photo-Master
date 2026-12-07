import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Camera, Grid3X3, RefreshCw, Upload, X } from 'lucide-react';
import { useEditor } from '../state/EditorContext';
import { fileToDataUrl } from '../services/samplePhotos';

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

export const CameraCaptureModal: React.FC = () => {
  const { cameraModalOpen, setCameraModalOpen, openCapturedPhoto, showToast } = useEditor();
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [showGrid, setShowGrid] = useState<boolean>(true);
  const [isReady, setIsReady] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isCapturing, setIsCapturing] = useState<boolean>(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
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

  if (!cameraModalOpen) return null;

  const handleCaptureFrame = async () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) return;
    setIsCapturing(true);
    try {
      const { width, height } = computeCameraCaptureDimensions(
        video.videoWidth,
        video.videoHeight,
        2200
      );
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      if (facingMode === 'user') {
        ctx.translate(width, 0);
        ctx.scale(-1, 1);
      }
      ctx.drawImage(video, 0, 0, width, height);

      const dataUrl = canvas.toDataURL('image/jpeg', 0.92);
      const filename = buildCapturedPhotoFilename();
      stopStream();
      setCameraModalOpen(false);
      await openCapturedPhoto(dataUrl, width, height, filename);
    } catch {
      showToast('Failed to capture camera frame');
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
      await openCapturedPhoto(loaded.dataUrl, loaded.width, loaded.height, loaded.name || buildCapturedPhotoFilename());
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
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl rounded-2xl bg-zinc-950 border border-zinc-800 shadow-2xl overflow-hidden text-zinc-100 flex flex-col"
      >
        {/* Top Bar */}
        <div className="px-4 py-3 border-b border-zinc-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Camera className="w-4 h-4 text-amber-500" />
            <h2 className="text-sm font-display font-semibold">Camera Capture</h2>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setShowGrid((g) => !g)}
              title="Toggle Rule-of-Thirds Grid"
              className={`p-1.5 rounded-lg transition-colors ${
                showGrid ? 'bg-amber-500/20 text-amber-400' : 'text-zinc-400 hover:bg-zinc-800'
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
              <div className="w-12 h-12 rounded-2xl bg-amber-500/15 text-amber-500 flex items-center justify-center">
                <Camera className="w-6 h-6" />
              </div>
              <p className="text-xs sm:text-sm text-zinc-300 max-w-sm leading-relaxed">
                {errorMessage}
              </p>
              <button
                type="button"
                onClick={() => fallbackInputRef.current?.click()}
                className="px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-zinc-950 text-xs font-semibold flex items-center gap-2"
              >
                <Upload className="w-4 h-4" />
                Open Device Camera / Select Photo
              </button>
            </div>
          )}
        </div>

        {/* Shutter Controls */}
        <div className="px-5 py-4 bg-zinc-900 border-t border-zinc-800 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => fallbackInputRef.current?.click()}
            className="px-3 py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-xs font-medium text-zinc-200 flex items-center gap-1.5"
          >
            <Upload className="w-3.5 h-3.5" /> Native Camera
          </button>

          <button
            type="button"
            disabled={!isReady || isCapturing}
            onClick={handleCaptureFrame}
            aria-label="Capture Photo"
            className="w-14 h-14 rounded-full border-4 border-white/80 bg-amber-500 hover:bg-amber-400 disabled:opacity-40 transition-transform active:scale-95 flex items-center justify-center shadow-lg"
          >
            <Camera className="w-5 h-5 text-zinc-950" />
          </button>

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
