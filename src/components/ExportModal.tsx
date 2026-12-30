import React, { useEffect, useState } from 'react';
import { BookmarkPlus, Download, Film, Printer, ShieldCheck, AlertTriangle, Sparkles, Trash2, X } from 'lucide-react';
import { useModalEscape } from '../hooks/useModalEscape';
import { useAccessibleDialog } from '../hooks/useAccessibleDialog';
import { auditDocumentMetadata } from '../services/metadataAudit';
import { useEditor } from '../state/EditorContext';
import { translate } from '../i18n/translations';
import { BRAND_EMBLEM_URL } from '../services/samplePhotos';
import {
  ExportFormat,
  SOCIAL_EXPORT_PRESETS,
  exportDocumentBlob,
  formatExportFilename,
  triggerBlobDownload,
} from '../export/exporter';
import {
  BUILTIN_EXPORT_PRESETS,
  SavedExportPreset,
  deleteCustomExportPreset,
  loadCustomExportPresets,
  saveCustomExportPreset,
} from '../services/exportPresetsStore';
import { PrintIccProfile } from '../services/proFormats';

const TEMPLATE_TOKENS = ['{name}', '{preset}', '{w}', '{h}', '{date}'];

export const ExportModal: React.FC = () => {
  const {
    activeDoc,
    activePreset,
    exportModalOpen,
    setExportModalOpen,
    setPrintModalOpen,
    exportPmasterFile,
    applyLayerMotionPreset,
    language,
    showToast,
  } = useEditor();
  const [format, setFormat] = useState<ExportFormat>('jpeg');
  const [quality, setQuality] = useState<number>(92);
  const [dimPresetId, setDimPresetId] = useState<string>('original');
  const [customWidth, setCustomWidth] = useState<number>(0);
  const [customHeight, setCustomHeight] = useState<number>(0);
  const [dpi, setDpi] = useState<number>(300);
  const [iccProfile, setIccProfile] = useState<PrintIccProfile>('srgb');
  const [bleedMm, setBleedMm] = useState<number>(0);
  const [cropMarks, setCropMarks] = useState<boolean>(false);
  const [selectedArtboardId, setSelectedArtboardId] = useState<string>('');
  const [transparentBg, setTransparentBg] = useState<boolean>(false);
  const [preserveExif, setPreserveExif] = useState<boolean>(true);
  const [filenameTemplate, setFilenameTemplate] = useState<string>('{name}-photomaster');
  const [outputSharpen, setOutputSharpen] = useState<boolean>(false);
  const [watermarkEnabled, setWatermarkEnabled] = useState<boolean>(false);
  const [watermarkText, setWatermarkText] = useState<string>('© PHOTO MASTER');
  const [watermarkOpacity, setWatermarkOpacity] = useState<number>(45);
  const [watermarkPosition, setWatermarkPosition] = useState<'bottom-right' | 'bottom-left' | 'center'>('bottom-right');
  const [estimatedSizeKb, setEstimatedSizeKb] = useState<number | null>(null);
  const [isExporting, setIsExporting] = useState<boolean>(false);
  const [gifFps, setGifFps] = useState<12 | 24 | 30 | 60>(activeDoc?.animation?.fps ?? 24);
  const [gifFrames, setGifFrames] = useState<number>(activeDoc?.animation?.totalFrames ?? 24);
  const [gifLoop, setGifLoop] = useState<boolean>(activeDoc?.animation?.loop ?? true);
  const [customExportPresets, setCustomExportPresets] = useState<SavedExportPreset[]>(() =>
    loadCustomExportPresets()
  );
  const [exportPresetName, setExportPresetName] = useState<string>('');
  const [savingExportPreset, setSavingExportPreset] = useState<boolean>(false);

  const applyExportPreset = (preset: SavedExportPreset) => {
    setFormat(preset.format);
    setQuality(preset.quality);
    setDimPresetId(preset.dimPresetId);
    setFilenameTemplate(preset.filenameTemplate);
    setDpi(preset.dpi);
    setTransparentBg(preset.transparentBg);
    setOutputSharpen(preset.outputSharpen);
    showToast(`Applied export preset "${preset.name}"`);
  };

  useModalEscape(exportModalOpen, () => setExportModalOpen(false));
  const dialogRef = useAccessibleDialog<HTMLDivElement>(exportModalOpen);

  useEffect(() => {
    if (!activeDoc) return;
    if (dimPresetId === 'original') {
      setCustomWidth(activeDoc.width);
      setCustomHeight(activeDoc.height);
    } else {
      const found = SOCIAL_EXPORT_PRESETS.find((p) => p.id === dimPresetId);
      if (found) {
        setCustomWidth(found.width);
        setCustomHeight(found.height);
      }
    }
  }, [dimPresetId, activeDoc]);

  const isAnimatedFormat =
    format === 'gif' || format === 'apng' || format === 'webm' || format === 'mp4';

  useEffect(() => {
    if (!exportModalOpen || !activeDoc) return;
    const pixels = (customWidth || activeDoc.width) * (customHeight || activeDoc.height);
    const frameFactor = isAnimatedFormat ? Math.max(1, Math.round(gifFrames * 0.32)) : 1;
    const bytesPerPixel =
      format === 'hdr' || format === 'exr'
        ? 4
        : format === 'tiff16'
          ? 6
          : format === 'bmp' || format === 'tiff' || format === 'psd'
            ? 3
            : format === 'apng'
              ? 1.9
              : format === 'png' || format === 'gif'
                ? 1.4
                : format === 'webm' || format === 'mp4'
                  ? 0.25
                  : format === 'svg' || format === 'dxf' || format === 'pdf' || format === 'pdfx1a'
                    ? 0.45
                    : (quality / 100) * 0.48;
    setEstimatedSizeKb(Math.max(12, Math.round((pixels * bytesPerPixel * frameFactor) / 1024)));
  }, [exportModalOpen, activeDoc, customWidth, customHeight, format, quality, isAnimatedFormat, gifFrames]);

  if (!exportModalOpen || !activeDoc) return null;

  const resolvedFilename = formatExportFilename(filenameTemplate, {
    docName: activeDoc.name,
    presetName: activePreset?.name,
    width: customWidth || activeDoc.width,
    height: customHeight || activeDoc.height,
    format,
  });

  const handleExport = async () => {
    setIsExporting(true);
    try {
      const result = await exportDocumentBlob(activeDoc, activePreset, {
        format,
        quality,
        targetWidth: customWidth,
        targetHeight: customHeight,
        transparentBackground: transparentBg,
        filenameTemplate,
        presetName: activePreset?.name,
        sharpen: outputSharpen,
        iccProfile,
        bleedMm,
        cropMarks,
        dpi,
        artboardId: selectedArtboardId || undefined,
        preserveExif,
        animationFps: isAnimatedFormat ? gifFps : undefined,
        animationFrames: isAnimatedFormat ? gifFrames : undefined,
        animationLoop: isAnimatedFormat ? gifLoop : undefined,
        watermark: watermarkEnabled
          ? {
              enabled: true,
              text: watermarkText,
              opacity: watermarkOpacity / 100,
              position: watermarkPosition,
            }
          : undefined,
      });
      triggerBlobDownload(result.blob, result.filename);
      showToast(`Exported ${result.filename} (${result.width}×${result.height})`);
      setExportModalOpen(false);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Export failed');
    } finally {
      setIsExporting(false);
    }
  };

  const handleSavePmaster = () => {
    const json = exportPmasterFile();
    if (!json) return;
    const blob = new Blob([json], { type: 'application/json' });
    const baseName = activeDoc.name.replace(/\.[^.]+$/, '');
    triggerBlobDownload(blob, `${baseName}.pmd`);
    showToast(`Saved ${baseName}.pmd`);
  };

  const metaAudit = auditDocumentMetadata(activeDoc);

  return (
    <div ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-label={translate(language, 'export.title')}
      className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-lg rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 shadow-2xl overflow-hidden flex flex-col max-h-[92vh] studio-modal-enter">
        <div className="flex items-center justify-between px-5 py-4 border-b border-zinc-200 dark:border-zinc-800 shrink-0">
          <div>
            <h2 className="text-base font-display font-semibold text-zinc-900 dark:text-zinc-100">
              {translate(language, 'export.title')}
            </h2>
            <p className="text-xs text-zinc-500 mt-0.5">
              {activeDoc.name} · {activePreset ? activePreset.name : 'Manual Grade'}
            </p>
          </div>
          <button
            type="button"
            aria-label={translate(language, 'export.close')}
            onClick={() => setExportModalOpen(false)}
            className="p-1.5 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-500"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 text-sm overflow-y-auto flex-1">
          {/* Saved Export Presets */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label className="text-xs font-medium text-zinc-600 dark:text-zinc-400">
                {translate(language, 'export.presets')}
              </label>
              <button
                type="button"
                onClick={() => setSavingExportPreset((v) => !v)}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-sky-400 hover:text-sky-300"
              >
                <BookmarkPlus className="w-3 h-3" />
                {savingExportPreset
                  ? translate(language, 'export.cancel')
                  : translate(language, 'export.saveCurrent')}
              </button>
            </div>
            {savingExportPreset && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const res = saveCustomExportPreset({
                    name: exportPresetName,
                    format,
                    quality,
                    dimPresetId,
                    filenameTemplate,
                    dpi,
                    transparentBg,
                    outputSharpen,
                  });
                  if (res.saved) {
                    setCustomExportPresets(res.presets);
                    setExportPresetName('');
                    setSavingExportPreset(false);
                    showToast(`Saved export preset "${res.saved.name}"`);
                  } else if (res.error) {
                    showToast(res.error);
                  }
                }}
                className="flex items-center gap-1.5"
              >
                <input
                  type="text"
                  value={exportPresetName}
                  onChange={(e) => setExportPresetName(e.target.value)}
                  placeholder={translate(language, 'export.presetPlaceholder')}
                  aria-label="Export Preset Name"
                  className="flex-1 px-2.5 py-1.5 rounded-lg bg-zinc-100 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-xs text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-sky-500"
                />
                <button
                  type="submit"
                  className="px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold shrink-0"
                >
                  {translate(language, 'export.save')}
                </button>
              </form>
            )}
            <div className="flex flex-wrap gap-1.5">
              {[...BUILTIN_EXPORT_PRESETS, ...customExportPresets].map((preset) => (
                <div
                  key={preset.id}
                  className="inline-flex items-center rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-100 dark:bg-zinc-800/80 overflow-hidden"
                >
                  <button
                    type="button"
                    onClick={() => applyExportPreset(preset)}
                    className="px-2 py-1 text-[11px] font-medium text-zinc-700 dark:text-zinc-200 hover:bg-sky-500/15 hover:text-sky-300 transition-colors"
                  >
                    {preset.name}
                  </button>
                  {!preset.builtIn && (
                    <button
                      type="button"
                      aria-label={`Delete export preset ${preset.name}`}
                      onClick={() => {
                        setCustomExportPresets(deleteCustomExportPreset(preset.id));
                        showToast(`Removed export preset "${preset.name}"`);
                      }}
                      className="px-1.5 py-1 border-l border-zinc-200 dark:border-zinc-700 text-zinc-400 hover:text-rose-400 hover:bg-rose-500/10"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Format Grid */}
          <div>
            <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1.5">
              File Format
            </label>
            <div className="grid grid-cols-5 gap-1.5">
              {(['jpeg', 'png', 'webp', 'tiff', 'tiff16', 'bmp', 'pdf', 'pdfx1a', 'psd', 'svg', 'dxf', 'hdr', 'exr', 'gif', 'apng', 'webm', 'mp4'] as ExportFormat[]).map((f) => (
                <button
                  type="button"
                  key={f}
                  onClick={() => setFormat(f)}
                  className={`py-2 rounded-lg text-[11px] font-medium uppercase transition-colors ${
                    format === f
                      ? 'bg-sky-600 text-white font-semibold'
                      : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-zinc-700'
                  }`}
                >
                  {f === 'jpeg'
                    ? 'JPG'
                    : f === 'tiff16'
                      ? 'TIFF 16'
                      : f === 'pdfx1a'
                        ? 'PDF/X-1a'
                        : f.toUpperCase()}
                </button>
              ))}
            </div>
          </div>

          {(activeDoc.artboards?.length ?? 0) > 0 && (
            <div>
              <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                Target Artboard
              </label>
              <select
                aria-label="Target Artboard"
                value={selectedArtboardId}
                onChange={(e) => {
                  const id = e.target.value;
                  setSelectedArtboardId(id);
                  const found = activeDoc.artboards?.find((ab) => ab.id === id);
                  if (found) {
                    const isNorm = found.width <= 1 && found.height <= 1;
                    setCustomWidth(Math.max(16, Math.round(isNorm ? found.width * activeDoc.width : found.width)));
                    setCustomHeight(Math.max(16, Math.round(isNorm ? found.height * activeDoc.height : found.height)));
                  } else {
                    setCustomWidth(activeDoc.width);
                    setCustomHeight(activeDoc.height);
                  }
                }}
                className="w-full px-3 py-2 rounded-lg bg-zinc-100 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-zinc-900 dark:text-zinc-100 text-xs"
              >
                <option value="">Entire Document ({activeDoc.width}×{activeDoc.height})</option>
                {activeDoc.artboards?.map((ab) => {
                  const isNorm = ab.width <= 1 && ab.height <= 1;
                  const aw = isNorm ? Math.round(ab.width * activeDoc.width) : Math.round(ab.width);
                  const ah = isNorm ? Math.round(ab.height * activeDoc.height) : Math.round(ab.height);
                  return (
                    <option key={ab.id} value={ab.id}>
                      {ab.name} ({aw}×{ah})
                    </option>
                  );
                })}
              </select>
            </div>
          )}

          {/* Filename Token Template */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-medium text-zinc-600 dark:text-zinc-400">
                Filename Template
              </label>
              <div className="flex items-center gap-1">
                {TEMPLATE_TOKENS.map((tok) => (
                  <button
                    type="button"
                    key={tok}
                    onClick={() =>
                      setFilenameTemplate((prev) => (prev ? `${prev}-${tok}` : tok))
                    }
                    className="px-1.5 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 hover:bg-sky-500 hover:text-zinc-950 text-[10px] font-mono-nums text-zinc-500"
                  >
                    {tok}
                  </button>
                ))}
              </div>
            </div>
            <input
              type="text"
              aria-label="Filename Template"
              value={filenameTemplate}
              onChange={(e) => setFilenameTemplate(e.target.value)}
              className="w-full px-3 py-1.5 rounded-lg bg-zinc-100 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-xs font-mono-nums"
            />
            <div className="text-[11px] text-zinc-500 truncate">
              Output: <span className="font-mono-nums text-sky-500">{resolvedFilename}</span>
            </div>
          </div>

          {/* Social Dimension Preset */}
          <div>
            <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1.5">
              Dimension Preset
            </label>
            <select
              value={dimPresetId}
              onChange={(e) => setDimPresetId(e.target.value)}
              className="w-full px-3 py-2 rounded-lg bg-zinc-100 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-zinc-900 dark:text-zinc-100 text-xs"
            >
              {SOCIAL_EXPORT_PRESETS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </select>
          </div>

          {/* Width / Height / Resolution */}
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs text-zinc-500 mb-1">Width (px)</label>
              <input
                type="number"
                min={16}
                max={20000}
                value={customWidth}
                onChange={(e) => setCustomWidth(Math.max(16, Math.min(20000, Number(e.target.value) || 16)))}
                className="w-full px-2.5 py-1.5 rounded-lg bg-zinc-100 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-xs font-mono-nums"
              />
            </div>
            <div>
              <label className="block text-xs text-zinc-500 mb-1">Height (px)</label>
              <input
                type="number"
                min={16}
                max={20000}
                value={customHeight}
                onChange={(e) => setCustomHeight(Math.max(16, Math.min(20000, Number(e.target.value) || 16)))}
                className="w-full px-2.5 py-1.5 rounded-lg bg-zinc-100 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-xs font-mono-nums"
              />
            </div>
            <div>
              <label className="block text-xs text-zinc-500 mb-1">Print DPI</label>
              <select
                value={dpi}
                onChange={(e) => setDpi(Number(e.target.value))}
                className="w-full px-2.5 py-1.5 rounded-lg bg-zinc-100 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-xs font-mono-nums"
              >
                <option value={72}>72 DPI</option>
                <option value={150}>150 DPI</option>
                <option value={300}>300 DPI</option>
              </select>
            </div>
          </div>

          {/* Quality Slider */}
          {(format === 'jpeg' || format === 'webp' || format === 'pdf' || format === 'pdfx1a') && (
            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="text-zinc-600 dark:text-zinc-400">Quality</span>
                <span className="font-mono-nums text-sky-500">{quality}%</span>
              </div>
              <input
                type="range"
                min={10}
                max={100}
                value={quality}
                onChange={(e) => setQuality(Number(e.target.value))}
                className="w-full studio-slider"
              />
            </div>
          )}

          {/* Output Sharpening & Transparency */}
          <div className="space-y-2">
            <label className="flex items-center justify-between text-xs text-zinc-700 dark:text-zinc-300 cursor-pointer">
              <span>Output Sharpen (Screen / Print Crispness)</span>
              <input
                type="checkbox"
                checked={outputSharpen}
                onChange={(e) => setOutputSharpen(e.target.checked)}
                className="accent-sky-500 w-4 h-4"
              />
            </label>

            {(format === 'png' || format === 'webp') && (
              <label className="flex items-center justify-between text-xs text-zinc-700 dark:text-zinc-300 cursor-pointer">
                <span>Preserve Transparent Background</span>
                <input
                  type="checkbox"
                  checked={transparentBg}
                  onChange={(e) => setTransparentBg(e.target.checked)}
                  className="accent-sky-500 w-4 h-4"
                />
              </label>
            )}

            {format === 'jpeg' && (
              <div
                data-testid="export-privacy-control"
                className={`p-2.5 rounded-xl border space-y-1.5 ${
                  metaAudit.riskLevel === 'sensitive' && preserveExif
                    ? 'bg-rose-500/10 border-rose-500/40'
                    : 'bg-zinc-100/70 dark:bg-zinc-800/40 border-zinc-200 dark:border-zinc-700/70'
                }`}
              >
                <label className="flex items-center justify-between text-xs text-zinc-700 dark:text-zinc-200 cursor-pointer gap-2">
                  <span className="inline-flex items-center gap-1.5 font-medium">
                    {metaAudit.riskLevel === 'sensitive' && preserveExif ? (
                      <AlertTriangle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                    ) : (
                      <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    )}
                    Strip EXIF &amp; GPS Metadata
                  </span>
                  <input
                    type="checkbox"
                    aria-label="Strip EXIF and GPS Metadata"
                    checked={!preserveExif}
                    onChange={(e) => setPreserveExif(!e.target.checked)}
                    className="accent-sky-500 w-4 h-4"
                  />
                </label>
                <div className="text-[10px] text-zinc-500 dark:text-zinc-400 flex items-center justify-between gap-2">
                  <span>
                    {metaAudit.riskLevel === 'sensitive'
                      ? `GPS / location detected (${metaAudit.sensitiveCount} sensitive tag${metaAudit.sensitiveCount === 1 ? '' : 's'})`
                      : metaAudit.riskLevel === 'info'
                        ? `${metaAudit.sensitiveCount} camera/date tag${metaAudit.sensitiveCount === 1 ? '' : 's'} detected`
                        : 'No sensitive camera or GPS tags found'}
                  </span>
                  <span className="font-mono-nums uppercase text-[9px] font-semibold">
                    {preserveExif ? 'Keeping' : 'Stripped'}
                  </span>
                </div>
              </div>
            )}
            {isAnimatedFormat && (
              <div className="p-3 rounded-xl bg-sky-500/10 border border-sky-500/30 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-sky-500">
                    <Film className="w-3.5 h-3.5" />
                    <span>
                      {format === 'apng'
                        ? 'Full-Color APNG Animation Settings'
                        : format === 'webm'
                          ? 'WebM Video Loop Settings'
                          : format === 'mp4'
                            ? 'MP4 Motion Video Settings'
                            : 'Animated GIF89a Settings'}
                    </span>
                  </div>
                  <span className="text-[10px] font-mono-nums text-zinc-500">
                    {(activeDoc.animation?.tracks.length ?? 0)} track(s)
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="block text-[10px] text-zinc-500 mb-0.5">FPS</label>
                    <select
                      aria-label="GIF Export FPS"
                      value={gifFps}
                      onChange={(e) => setGifFps(Number(e.target.value) as 12 | 24 | 30 | 60)}
                      className="w-full px-2 py-1 rounded bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-xs font-mono-nums"
                    >
                      <option value={12}>12 fps</option>
                      <option value={24}>24 fps</option>
                      <option value={30}>30 fps</option>
                      <option value={60}>60 fps</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[10px] text-zinc-500 mb-0.5">Frames</label>
                    <input
                      type="number"
                      aria-label="GIF Export Frames"
                      min={2}
                      max={48}
                      value={gifFrames}
                      onChange={(e) =>
                        setGifFrames(Math.max(2, Math.min(48, Number(e.target.value) || 24)))
                      }
                      className="w-full px-2 py-1 rounded bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-xs font-mono-nums"
                    />
                  </div>
                  <label className="flex items-center justify-between px-2 py-1 rounded bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-xs cursor-pointer self-end">
                    <span>Loop</span>
                    <input
                      type="checkbox"
                      aria-label="Loop GIF Forever"
                      checked={gifLoop}
                      onChange={(e) => setGifLoop(e.target.checked)}
                      className="accent-sky-500 w-3.5 h-3.5"
                    />
                  </label>
                </div>
                {(activeDoc.animation?.tracks.length ?? 0) === 0 && activeDoc.layers[0] && (
                  <button
                    type="button"
                    onClick={() => {
                      const target =
                        activeDoc.layers.find((l) => l.id === activeDoc.selectedLayerId) ??
                        activeDoc.layers[0];
                      if (target) applyLayerMotionPreset(target.id, 'ken-burns');
                    }}
                    className="w-full py-1.5 px-2.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-[11px] font-semibold flex items-center justify-center gap-1.5"
                  >
                    <Sparkles className="w-3.5 h-3.5" /> Add Ken Burns Motion to Active Layer
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Print & Color Prep */}
          {format !== 'psd' && format !== 'svg' && !isAnimatedFormat && (
            <div className="p-3 rounded-xl bg-zinc-100/80 dark:bg-zinc-800/50 border border-zinc-200 dark:border-zinc-800 space-y-2.5">
              <div className="text-xs font-medium text-zinc-800 dark:text-zinc-200">
                Print & Color Space Prep
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] text-zinc-500 mb-1">ICC Color Profile</label>
                  <select
                    aria-label="ICC Color Profile"
                    value={iccProfile}
                    onChange={(e) => setIccProfile(e.target.value as PrintIccProfile)}
                    className="w-full px-2 py-1.5 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-xs"
                  >
                    <option value="srgb">sRGB IEC61966-2.1</option>
                    <option value="display-p3">Display P3 Wide Gamut</option>
                    <option value="adobe-rgb">Adobe RGB (1998)</option>
                    <option value="prophoto-rgb">ProPhoto RGB (ROMM)</option>
                    <option value="cmyk-fogra39">Coated CMYK FOGRA39</option>
                    <option value="cmyk-swop">US Web Coated (SWOP) v2</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] text-zinc-500 mb-1">Bleed Margin</label>
                  <select
                    aria-label="Bleed Margin"
                    value={bleedMm}
                    onChange={(e) => setBleedMm(Number(e.target.value))}
                    className="w-full px-2 py-1.5 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-xs font-mono-nums"
                  >
                    <option value={0}>0 mm (No Bleed)</option>
                    <option value={3}>3 mm (Standard Print)</option>
                    <option value={5}>5 mm (Heavy Press)</option>
                  </select>
                </div>
              </div>
              <label className="flex items-center justify-between text-xs text-zinc-700 dark:text-zinc-300 cursor-pointer">
                <span>Include Trim & Crop Marks</span>
                <input
                  type="checkbox"
                  checked={cropMarks}
                  onChange={(e) => setCropMarks(e.target.checked)}
                  className="accent-sky-500 w-4 h-4"
                />
              </label>
            </div>
          )}

          {/* Watermark Overlay */}
          <div className="p-3 rounded-xl bg-zinc-100/80 dark:bg-zinc-800/50 border border-zinc-200 dark:border-zinc-800 space-y-2">
            <label className="flex items-center justify-between text-xs font-medium text-zinc-800 dark:text-zinc-200 cursor-pointer">
              <span>Watermark Signature Overlay</span>
              <input
                type="checkbox"
                checked={watermarkEnabled}
                onChange={(e) => setWatermarkEnabled(e.target.checked)}
                className="accent-sky-500 w-4 h-4"
              />
            </label>
            {watermarkEnabled && (
              <div className="space-y-2 pt-1">
                <input
                  type="text"
                  value={watermarkText}
                  onChange={(e) => setWatermarkText(e.target.value)}
                  placeholder="Watermark text..."
                  className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-xs"
                />
                <div className="grid grid-cols-2 gap-2 items-center">
                  <select
                    value={watermarkPosition}
                    onChange={(e) =>
                      setWatermarkPosition(e.target.value as 'bottom-right' | 'bottom-left' | 'center')
                    }
                    className="px-2 py-1 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-xs"
                  >
                    <option value="bottom-right">Bottom Right</option>
                    <option value="bottom-left">Bottom Left</option>
                    <option value="center">Center</option>
                  </select>
                  <div>
                    <div className="flex justify-between text-[10px] text-zinc-500">
                      <span>Opacity</span>
                      <span className="font-mono-nums">{watermarkOpacity}%</span>
                    </div>
                    <input
                      type="range"
                      min={10}
                      max={100}
                      value={watermarkOpacity}
                      onChange={(e) => setWatermarkOpacity(Number(e.target.value))}
                      className="w-full studio-slider"
                    />
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* File Size Estimate */}
          <div className="flex items-center justify-between px-3 py-2 rounded-lg bg-zinc-100 dark:bg-zinc-800/70 text-xs text-zinc-500">
            <span>Estimated File Size</span>
            <span className="font-mono-nums text-zinc-900 dark:text-zinc-200">
              {estimatedSizeKb !== null
                ? estimatedSizeKb > 1024
                  ? `${(estimatedSizeKb / 1024).toFixed(2)} MB`
                  : `${estimatedSizeKb} KB`
                : '—'}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-4 border-t border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/60 shrink-0">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleSavePmaster}
              className="px-3 py-2 rounded-lg border border-zinc-300 dark:border-zinc-700 text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center gap-1.5 whitespace-nowrap"
            >
              <img
                src={BRAND_EMBLEM_URL}
                alt=""
                aria-hidden="true"
                className="w-3.5 h-3.5 rounded-xs object-cover shrink-0"
              />{' '}
              Save .pmd
            </button>
            <button
              type="button"
              onClick={() => {
                setExportModalOpen(false);
                setPrintModalOpen(true);
              }}
              className="px-3 py-2 rounded-lg border border-zinc-300 dark:border-zinc-700 text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center gap-1.5 whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5 text-sky-500" /> Print Studio...
            </button>
          </div>
          <button
            type="button"
            onClick={handleExport}
            disabled={isExporting}
            className="px-5 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5" />
            {isExporting ? 'Rendering...' : 'Export Image'}
          </button>
        </div>
      </div>
    </div>
  );
};
