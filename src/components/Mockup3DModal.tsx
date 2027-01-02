import { useModalEscape } from '../hooks/useModalEscape';
import { useAccessibleDialog } from '../hooks/useAccessibleDialog';
import { translate } from '../i18n/translations';
import React, { useEffect, useRef, useState } from 'react';
import {
  Box,
  Download,
  Layers,
  RotateCcw,
  RotateCw,
  SlidersHorizontal,
  Sun,
  X,
} from 'lucide-react';
import { useEditor } from '../state/EditorContext';
import { renderDocumentToCanvas } from '../layers/compositor';
import {
  createMockupSceneController,
  MOCKUP_FINISH_OPTIONS,
  MOCKUP_MODEL_OPTIONS,
  MockupFinishId,
  MockupModelId,
} from '../services/mockup3dEngine';

export interface Mockup3DModalProps {
  open: boolean;
  onClose: () => void;
}

export const Mockup3DModal: React.FC<Mockup3DModalProps> = ({ open, onClose }) => {
  const {
    activeDoc,
    activePreset,
    brushColor,
    addLayer,
    showToast,
    language,
  } = useEditor();
  useModalEscape(open, onClose);
  const dialogRef = useAccessibleDialog<HTMLDivElement>(open);


  const stageRef = useRef<HTMLDivElement | null>(null);
  const controllerRef = useRef<ReturnType<typeof createMockupSceneController> | null>(null);

  const [modelId, setModelId] = useState<MockupModelId>('framed-print');
  const [finishId, setFinishId] = useState<MockupFinishId>('satin-print');
  const [lightAngleDeg, setLightAngleDeg] = useState<number>(42);
  const [lightIntensity, setLightIntensity] = useState<number>(1.85);
  const [envIntensity, setEnvIntensity] = useState<number>(1.1);
  const [autoRotate, setAutoRotate] = useState<boolean>(false);
  const [hudCollapsed, setHudCollapsed] = useState<boolean>(false);
  const [webglUnavailable, setWebglUnavailable] = useState<boolean>(false);
  const [artworkPreviewUrl, setArtworkPreviewUrl] = useState<string>('');

  useEffect(() => {
    if (!open || !activeDoc) return;
    let cancelled = false;
    const offscreen = document.createElement('canvas');
    renderDocumentToCanvas(offscreen, {
      originalDataUrl: activeDoc.originalDataUrl,
      width: activeDoc.width,
      height: activeDoc.height,
      activePreset,
      presetIntensity: activeDoc.presetIntensity,
      manualAdjustments: activeDoc.manualAdjustments,
      layers: activeDoc.layers,
      crop: activeDoc.crop,
      transform: activeDoc.transform,
      savedPaths: activeDoc.savedPaths,
      maxPreviewDim: 1024,
      applyEdits: true,
    })
      .then(() => {
        if (cancelled) return;
        const dataUrl = offscreen.toDataURL('image/png');
        setArtworkPreviewUrl(dataUrl);
      })
      .catch(() => {
        if (!cancelled) {
          setArtworkPreviewUrl(activeDoc.originalDataUrl);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [open, activeDoc, activePreset]);

  useEffect(() => {
    if (!open || !stageRef.current || !artworkPreviewUrl || !activeDoc) return;
    const aspect = activeDoc.width / Math.max(1, activeDoc.height);
    const ctrl = createMockupSceneController(stageRef.current, artworkPreviewUrl, aspect, {
      modelId,
      finishId,
      lightAngleDeg,
      lightIntensity,
      envIntensity,
      accentColor: brushColor || '#1e2430',
      autoRotate,
    });
    if (!ctrl) {
      setWebglUnavailable(true);
      return;
    }
    setWebglUnavailable(false);
    controllerRef.current = ctrl;
    return () => {
      ctrl.dispose();
      controllerRef.current = null;
    };
  }, [open, artworkPreviewUrl, activeDoc?.id]);

  useEffect(() => {
    controllerRef.current?.updateConfig({
      modelId,
      finishId,
      lightAngleDeg,
      lightIntensity,
      envIntensity,
      accentColor: brushColor || '#1e2430',
      autoRotate,
    });
  }, [modelId, finishId, lightAngleDeg, lightIntensity, envIntensity, brushColor, autoRotate]);

  if (!open || !activeDoc) return null;

  const captureDataUrl = (): string | null => {
    const snap = controllerRef.current?.capturePngDataUrl();
    if (snap) return snap;
    return artworkPreviewUrl || null;
  };

  const handleImportAsLayer = () => {
    const dataUrl = captureDataUrl();
    if (!dataUrl) return;
    addLayer('image', {
      name: `3D Mockup (${modelId})`,
      rasterDataUrl: dataUrl,
      x: 0.08,
      y: 0.08,
      width: 0.84,
      height: 0.84,
    });
    showToast('3D render placed as new composite layer');
    onClose();
  };

  const handleDownloadPng = () => {
    const dataUrl = captureDataUrl();
    if (!dataUrl) return;
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `${activeDoc.name.replace(/\.[^.]+$/, '')}-3d-${modelId}.png`;
    a.click();
    showToast('Exported 3D studio render PNG');
  };

  return (
    <div
      ref={dialogRef}
      className="fixed inset-0 z-50 flex flex-col bg-[#0c0f15] text-zinc-100 select-none"
      role="dialog"
      aria-modal="true"
      aria-label={translate(language, 'modal.mockup3d')}
    >
      {/* Top Studio Bar */}
      <div className="flex items-center justify-between gap-3 px-4 py-2.5 bg-[#12161f] border-b border-zinc-800 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-7 h-7 rounded bg-sky-500/15 border border-sky-400/35 flex items-center justify-center text-sky-300 shrink-0">
            <Box className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h2 className="text-xs font-semibold tracking-wide text-zinc-100 truncate">
              {translate(language, 'modal.mockup3d')}
            </h2>
            <p className="text-[11px] text-zinc-400 truncate">
              Local physically-based WebGL studio · Drag to orbit · Scroll to zoom
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto">
          {MOCKUP_MODEL_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setModelId(opt.id)}
              title={opt.subtitle}
              className={`px-2.5 py-1.5 rounded text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors border ${
                modelId === opt.id
                  ? 'bg-sky-500/20 text-sky-200 border-sky-400/50'
                  : 'bg-zinc-900 text-zinc-400 border-zinc-800 hover:text-zinc-200 hover:border-zinc-700'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleImportAsLayer}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded bg-sky-600 hover:bg-sky-500 text-white font-semibold text-xs whitespace-nowrap shrink-0"
          >
            <Layers className="w-3.5 h-3.5" />
            Place as Layer
          </button>
          <button
            type="button"
            onClick={handleDownloadPng}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded bg-zinc-800 hover:bg-zinc-700 text-zinc-200 border border-zinc-700 text-xs whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            Download PNG
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label={translate(language, 'modal.close')}
            className="p-1.5 rounded bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-400 hover:text-zinc-100 shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Unobstructed 3D Viewport */}
      <div className="relative flex-1 min-h-0 overflow-hidden bg-[#0c0f15]">
        <div ref={stageRef} className="w-full h-full" />

        {webglUnavailable && (
          <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center bg-[#0c0f15]">
            {artworkPreviewUrl && (
              <img
                src={artworkPreviewUrl}
                alt="Artwork preview"
                className="max-h-56 rounded border border-zinc-800 mb-3 shadow-lg"
              />
            )}
            <p className="text-xs font-medium text-zinc-300">
              WebGL preview unavailable in this headless environment.
            </p>
            <p className="text-[11px] text-zinc-500 mt-1">
              Model preset ({modelId}) and finish ({finishId}) remain selectable.
            </p>
          </div>
        )}

        {/* Collapsible Bottom Studio Dock (z-10, crisp border, no backdrop-blur over WebGL) */}
        <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-10 w-[min(92vw,760px)] bg-[#141821] border border-zinc-700/80 rounded-lg shadow-2xl">
          <div className="flex items-center justify-between px-3 py-1.5 border-b border-zinc-800/80">
            <button
              type="button"
              onClick={() => setHudCollapsed((v) => !v)}
              className="flex items-center gap-1.5 text-[11px] font-medium text-zinc-300 hover:text-white whitespace-nowrap shrink-0"
            >
              <SlidersHorizontal className="w-3.5 h-3.5 text-sky-400" />
              {hudCollapsed ? 'Show Studio Lighting & Finish' : 'Studio Lighting & Surface'}
            </button>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setAutoRotate((v) => !v)}
                className={`flex items-center gap-1 px-2 py-0.5 rounded text-[11px] border whitespace-nowrap shrink-0 ${
                  autoRotate
                    ? 'bg-sky-500/20 text-sky-200 border-sky-400/50'
                    : 'bg-zinc-900 text-zinc-400 border-zinc-700 hover:text-zinc-200'
                }`}
              >
                <RotateCw className="w-3 h-3" />
                Turntable
              </button>
              <button
                type="button"
                onClick={() => controllerRef.current?.resetCamera()}
                className="flex items-center gap-1 px-2 py-0.5 rounded text-[11px] bg-zinc-900 text-zinc-400 hover:text-zinc-200 border border-zinc-700 whitespace-nowrap shrink-0"
              >
                <RotateCcw className="w-3 h-3" />
                Reset View
              </button>
            </div>
          </div>

          {!hudCollapsed && (
            <div className="grid grid-cols-1 md:grid-cols-4 gap-3 px-3.5 py-2.5 text-[11px]">
              <div>
                <div className="text-zinc-400 mb-1 font-medium">Surface Finish</div>
                <select
                  aria-label="Surface Finish"
                  value={finishId}
                  onChange={(e) => setFinishId(e.target.value as MockupFinishId)}
                  className="w-full bg-zinc-900 border border-zinc-700 rounded px-2 py-1 text-xs text-zinc-100"
                >
                  {MOCKUP_FINISH_OPTIONS.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <div className="flex items-center justify-between text-zinc-400 mb-1">
                  <span className="flex items-center gap-1">
                    <Sun className="w-3 h-3 text-sky-400" />
                    Key Azimuth
                  </span>
                  <span className="font-mono-nums text-zinc-200">{lightAngleDeg}°</span>
                </div>
                <input
                  type="range"
                  aria-label="Key Light Azimuth"
                  min={0}
                  max={360}
                  value={lightAngleDeg}
                  onChange={(e) => setLightAngleDeg(Number(e.target.value))}
                  className="w-full accent-sky-500"
                />
              </div>

              <div>
                <div className="flex items-center justify-between text-zinc-400 mb-1">
                  <span>Key Intensity</span>
                  <span className="font-mono-nums text-zinc-200">{lightIntensity.toFixed(2)}</span>
                </div>
                <input
                  type="range"
                  aria-label="Key Light Intensity"
                  min={0.2}
                  max={3.5}
                  step={0.05}
                  value={lightIntensity}
                  onChange={(e) => setLightIntensity(Number(e.target.value))}
                  className="w-full accent-sky-500"
                />
              </div>

              <div>
                <div className="flex items-center justify-between text-zinc-400 mb-1">
                  <span>Environment IBL</span>
                  <span className="font-mono-nums text-zinc-200">{envIntensity.toFixed(2)}</span>
                </div>
                <input
                  type="range"
                  aria-label="Environment IBL Intensity"
                  min={0.1}
                  max={2.4}
                  step={0.05}
                  value={envIntensity}
                  onChange={(e) => setEnvIntensity(Number(e.target.value))}
                  className="w-full accent-sky-500"
                />
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
