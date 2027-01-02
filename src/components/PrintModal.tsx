import { useModalEscape } from '../hooks/useModalEscape';
import { useAccessibleDialog } from '../hooks/useAccessibleDialog';
import { translate } from '../i18n/translations';
import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckSquare,
  Download,
  FileText,
  Grid,
  Printer,
  RotateCcw,
  Sliders,
  Sparkles,
  Square,
  X,
} from 'lucide-react';
import { useEditor } from '../state/EditorContext';
import {
  computePrintLayoutCells,
  DEFAULT_PRINT_SETTINGS,
  dispatchSystemPrint,
  evaluatePrintQuality,
  exportPrintSheetPdfBlob,
  formatPhysicalLength,
  inchesToMm,
  loadSavedPrintSettings,
  mmToInches,
  PRINT_PAPER_PRESETS,
  PrintColorProfile,
  PrintLayoutMode,
  PrintMarginPreset,
  PrintMediaFinish,
  PrintOrientation,
  PrintPaperStandard,
  PrintScaleMode,
  PrintSettings,
  PrintUnit,
  renderPrintSheetCanvas,
  resolveGridDimensions,
  resolvePrintSheetDimensions,
  savePrintSettings,
} from '../services/printEngine';
import { encodeCanvasToTiff, exportDocumentBlob, triggerBlobDownload } from '../export/exporter';
import { canvasToDataUrlAsync } from '../services/samplePhotos';

type InspectorSection = 'paper' | 'prepress';

export const PrintModal: React.FC = () => {
  const {
    printModalOpen,
    setPrintModalOpen,
    printPreselectedDocIds,
    activeDoc,
    documents,
    allPresets,
    setResolutionModalOpen,
    showToast,
    language,
  } = useEditor();
  useModalEscape(printModalOpen, () => setPrintModalOpen(false));
  const dialogRef = useAccessibleDialog<HTMLDivElement>(printModalOpen);


  const [settings, setSettings] = useState<PrintSettings>(() => loadSavedPrintSettings());
  const [paperStandard, setPaperStandard] = useState<PrintPaperStandard>(() => {
    const saved = loadSavedPrintSettings();
    if (saved.paperId === 'custom') return 'custom';
    return PRINT_PAPER_PRESETS.find((p) => p.id === saved.paperId)?.standard ?? 'iso';
  });
  const [activeTab, setActiveTab] = useState<InspectorSection>('paper');
  const [selectedDocIds, setSelectedDocIds] = useState<string[]>([]);
  const [previewDataUrl, setPreviewDataUrl] = useState<string | null>(null);
  const [isGeneratingPreview, setIsGeneratingPreview] = useState(false);
  const [isBusyAction, setIsBusyAction] = useState<string | null>(null);
  const [showSafeGuides, setShowSafeGuides] = useState(true);

  // Sync selected documents when modal opens
  useEffect(() => {
    if (!printModalOpen) return;
    if (printPreselectedDocIds.length > 0) {
      setSelectedDocIds(printPreselectedDocIds);
    } else if (activeDoc) {
      setSelectedDocIds([activeDoc.id]);
    } else if (documents.length > 0) {
      setSelectedDocIds([documents[0].id]);
    }
  }, [printModalOpen, printPreselectedDocIds, activeDoc, documents]);

  // Persist user print settings cleanly
  useEffect(() => {
    savePrintSettings(settings);
  }, [settings]);

  const targetDocs = useMemo(() => {
    const picked = documents.filter((d) => selectedDocIds.includes(d.id));
    if (picked.length > 0) return picked;
    if (activeDoc) return [activeDoc];
    return documents.slice(0, 1);
  }, [documents, selectedDocIds, activeDoc]);

  const primaryDoc = targetDocs[0] ?? null;

  const sheet = useMemo(
    () =>
      resolvePrintSheetDimensions(
        settings,
        primaryDoc?.width ?? 1200,
        primaryDoc?.height ?? 1600,
        3600
      ),
    [settings, primaryDoc]
  );

  const cells = useMemo(
    () => computePrintLayoutCells(targetDocs, settings, sheet),
    [targetDocs, settings, sheet]
  );

  const quality = useMemo(() => {
    if (!primaryDoc || cells.length === 0) return null;
    const first = cells[0];
    return evaluatePrintQuality(
      primaryDoc.width,
      primaryDoc.height,
      first.printedWidthIn,
      first.printedHeightIn
    );
  }, [primaryDoc, cells]);

  const gridDims = useMemo(
    () =>
      resolveGridDimensions(
        settings.layoutMode,
        sheet.effectiveOrientation,
        settings.customRows,
        settings.customCols
      ),
    [settings.layoutMode, sheet.effectiveOrientation, settings.customRows, settings.customCols]
  );

  // Render live composite sheet preview when settings/documents change
  useEffect(() => {
    if (!printModalOpen || targetDocs.length === 0) {
      setPreviewDataUrl(null);
      return;
    }

    let cancelled = false;
    setIsGeneratingPreview(true);

    const timer = window.setTimeout(async () => {
      try {
        const { canvas } = await renderPrintSheetCanvas({
          docs: targetDocs,
          allPresets,
          settings,
          previewMaxDim: 1100,
        });
        if (!cancelled) {
          try {
            const url = await canvasToDataUrlAsync(canvas, 'image/jpeg', 0.86);
            if (!cancelled) {
              setPreviewDataUrl(url && url !== 'data:,' ? url : primaryDoc?.originalDataUrl ?? null);
            }
          } catch {
            if (!cancelled) setPreviewDataUrl(primaryDoc?.originalDataUrl ?? null);
          }
        }
      } catch {
        if (!cancelled) {
          setPreviewDataUrl(primaryDoc?.originalDataUrl ?? null);
        }
      } finally {
        if (!cancelled) setIsGeneratingPreview(false);
      }
    }, 60);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [printModalOpen, targetDocs, allPresets, settings, primaryDoc]);

  if (!printModalOpen) return null;

  const patchSettings = (patch: Partial<PrintSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  };

  const handleSelectStandard = (std: PrintPaperStandard) => {
    setPaperStandard(std);
    if (std === 'custom') {
      patchSettings({ paperId: 'custom' });
      return;
    }
    const firstMatch = PRINT_PAPER_PRESETS.find((p) => p.standard === std);
    if (firstMatch) {
      patchSettings({ paperId: firstMatch.id });
    }
  };

  const toggleDocInContactSheet = (docId: string) => {
    setSelectedDocIds((prev) => {
      if (prev.includes(docId)) {
        return prev.length > 1 ? prev.filter((id) => id !== docId) : prev;
      }
      return [...prev, docId];
    });
  };

  const buildStemName = () => {
    const base = (primaryDoc?.name || 'photomaster')
      .replace(/\.[^.]+$/, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-');
    return `${base}-print-${settings.paperId}`;
  };

  const handleSystemPrint = async () => {
    if (targetDocs.length === 0) {
      showToast('Open at least one photo to print.');
      return;
    }
    setIsBusyAction('print');
    try {
      const { canvas } = await renderPrintSheetCanvas({
        docs: targetDocs,
        allPresets,
        settings,
        previewMaxDim: 3800,
      });
      let sheetUrl = '';
      try {
        sheetUrl = await canvasToDataUrlAsync(canvas, 'image/png');
      } catch {
        sheetUrl = primaryDoc?.originalDataUrl ?? '';
      }
      if (!sheetUrl || sheetUrl === 'data:,') {
        sheetUrl = primaryDoc?.originalDataUrl ?? '';
      }
      await dispatchSystemPrint({
        sheetDataUrl: sheetUrl,
        widthMm: sheet.widthMm + sheet.bleedMm * 2,
        heightMm: sheet.heightMm + sheet.bleedMm * 2,
        copies: settings.copies,
        title: primaryDoc?.name ?? 'PHOTO MASTER Print Sheet',
      });
      showToast(`Sent ${settings.copies} × ${sheet.paperLabel} print job to system dialog`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to launch system print dialog.');
    } finally {
      setIsBusyAction(null);
    }
  };

  const handleExportPdf = async () => {
    if (targetDocs.length === 0) return;
    setIsBusyAction('pdf');
    try {
      const { canvas, sheet: outSheet } = await renderPrintSheetCanvas({
        docs: targetDocs,
        allPresets,
        settings,
        previewMaxDim: 3600,
      });
      const blob = await exportPrintSheetPdfBlob(
        canvas,
        outSheet.widthPt,
        outSheet.heightPt,
        settings.copies,
        0.95,
        {
          bleedMm: settings.bleedMm,
          cropMarks: settings.cropMarks,
          registrationMarks: settings.registrationMarks,
          colorCalibrationBar: settings.colorCalibrationBar,
          captionText: settings.includeCaption && primaryDoc
            ? `${primaryDoc.name} | ${outSheet.paperLabel} | ${settings.dpi} DPI | ${settings.iccProfile.toUpperCase()}`
            : undefined,
          iccProfile: settings.iccProfile,
        }
      );
      triggerBlobDownload(blob, `${buildStemName()}.pdf`);
      showToast(`Saved print-ready PDF (${outSheet.paperLabel} · ${settings.dpi} DPI)`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to build print PDF.');
    } finally {
      setIsBusyAction(null);
    }
  };

  const handleExportPdfX1a = async () => {
    if (!primaryDoc) return;
    setIsBusyAction('pdfx1a');
    try {
      const preset = primaryDoc.activePresetId
        ? allPresets.find((p) => p.id === primaryDoc.activePresetId) ?? null
        : null;
      const res = await exportDocumentBlob(primaryDoc, preset, {
        format: 'pdfx1a',
        quality: 96,
        dpi: settings.dpi,
        iccProfile: settings.iccProfile === 'grayscale' ? 'cmyk-fogra39' : settings.iccProfile,
        bleedMm: settings.bleedMm,
        cropMarks: settings.cropMarks,
        presetName: preset?.name,
      });
      triggerBlobDownload(res.blob, res.filename);
      showToast(`Exported PDF/X-1a Print Master: ${res.filename}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'PDF/X-1a export failed.');
    } finally {
      setIsBusyAction(null);
    }
  };

  const handleExportPressSheet = async (format: 'tiff' | 'png') => {
    if (targetDocs.length === 0) return;
    setIsBusyAction(format);
    try {
      const { canvas, sheet: outSheet } = await renderPrintSheetCanvas({
        docs: targetDocs,
        allPresets,
        settings,
        previewMaxDim: 3600,
      });
      let blob: Blob;
      if (format === 'tiff') {
        blob = encodeCanvasToTiff(canvas);
      } else {
        blob = await new Promise((resolve, reject) =>
          canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('PNG encode failed'))), 'image/png')
        );
      }
      triggerBlobDownload(blob, `${buildStemName()}.${format}`);
      showToast(`Exported ${outSheet.pixelWidth}×${outSheet.pixelHeight}px ${format.toUpperCase()} press sheet`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : `Failed to export ${format.toUpperCase()} sheet.`);
    } finally {
      setIsBusyAction(null);
    }
  };

  const filteredPresets = PRINT_PAPER_PRESETS.filter(
    (p) => paperStandard === 'custom' || p.standard === paperStandard
  );

  const displayCustomW =
    settings.unit === 'in'
      ? Number(mmToInches(settings.customWidthMm).toFixed(2))
      : Math.round(settings.customWidthMm);
  const displayCustomH =
    settings.unit === 'in'
      ? Number(mmToInches(settings.customHeightMm).toFixed(2))
      : Math.round(settings.customHeightMm);

  const marginLeftPct = ((sheet.bleedMm + sheet.marginMm) / (sheet.widthMm + sheet.bleedMm * 2)) * 100;
  const marginTopPct = ((sheet.bleedMm + sheet.marginMm) / (sheet.heightMm + sheet.bleedMm * 2)) * 100;
  const bleedPctX = (sheet.bleedMm / (sheet.widthMm + sheet.bleedMm * 2)) * 100;
  const bleedPctY = (sheet.bleedMm / (sheet.heightMm + sheet.bleedMm * 2)) * 100;

  return (
    <div
      onClick={() => setPrintModalOpen(false)}
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4"
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label={translate(language, 'modal.print')}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-5xl max-h-[92vh] rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 shadow-2xl overflow-hidden flex flex-col text-zinc-900 dark:text-zinc-100 studio-modal-enter"
      >
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-sky-500/15 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0">
              <Printer className="w-4.5 h-4.5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-display font-semibold truncate">
                {translate(language, 'modal.print')}
              </h2>
              <p className="text-xs text-zinc-500 truncate">
                ISO, ANSI &amp; Photo lab sizes · Contact sheets · ICC press output · System Print &amp; PDF
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                setSettings({ ...DEFAULT_PRINT_SETTINGS });
                setPaperStandard('iso');
                showToast('Print settings reset to defaults');
              }}
              className="px-2.5 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 text-xs text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center gap-1"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Reset
            </button>
            <button
              type="button"
              aria-label={translate(language, 'modal.close')}
              onClick={() => setPrintModalOpen(false)}
              className="p-2 rounded-lg text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Main 2-Column Body */}
        <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
          {/* LEFT: Live Interactive Sheet Preview */}
          <div className="flex-1 min-h-[260px] lg:min-h-0 bg-zinc-100 dark:bg-zinc-950 p-4 sm:p-6 flex flex-col justify-between overflow-auto border-b lg:border-b-0 lg:border-r border-zinc-200 dark:border-zinc-800">
            <div className="flex items-center justify-between gap-3 text-xs text-zinc-500 mb-3">
              <span className="font-mono-nums text-zinc-700 dark:text-zinc-300">
                {sheet.paperLabel} · {formatPhysicalLength(sheet.widthMm, settings.unit)} ×{' '}
                {formatPhysicalLength(sheet.heightMm, settings.unit)} ·{' '}
                {sheet.effectiveOrientation === 'landscape' ? 'Landscape' : 'Portrait'}
              </span>
              <button
                type="button"
                onClick={() => setShowSafeGuides((v) => !v)}
                className="text-xs font-medium text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 whitespace-nowrap"
              >
                {showSafeGuides ? 'Hide Guides' : 'Show Guides'}
              </button>
            </div>

            {/* Physical Sheet Frame */}
            <div className="flex-1 flex items-center justify-center min-h-[200px]">
              {!primaryDoc ? (
                <div className="text-center max-w-xs space-y-2 text-xs text-zinc-500">
                  <Printer className="w-8 h-8 mx-auto text-zinc-400" />
                  <p>No active photograph loaded. Open or capture a photo to prepare a print sheet.</p>
                </div>
              ) : (
                <div
                  className="relative shadow-xl border border-zinc-300 dark:border-zinc-700 transition-all duration-200 flex items-center justify-center overflow-hidden"
                  style={{
                    aspectRatio: `${sheet.widthMm + sheet.bleedMm * 2} / ${sheet.heightMm + sheet.bleedMm * 2}`,
                    maxHeight: '420px',
                    maxWidth: '100%',
                    width: sheet.effectiveOrientation === 'landscape' ? '440px' : 'auto',
                    height: sheet.effectiveOrientation === 'portrait' ? '400px' : 'auto',
                    backgroundColor: settings.backgroundHex,
                  }}
                >
                  {previewDataUrl ? (
                    <img
                      src={previewDataUrl}
                      alt="Print Sheet Preview"
                      className="w-full h-full object-contain select-none"
                    />
                  ) : (
                    <div className="text-[11px] font-mono-nums text-zinc-400 p-4 text-center">
                      {gridDims.rows}×{gridDims.cols} Sheet ({targetDocs.length} photo{targetDocs.length > 1 ? 's' : ''})
                    </div>
                  )}

                  {showSafeGuides && (
                    <>
                      {/* Safe printable margin dotted box */}
                      {sheet.marginMm > 0 && (
                        <div
                          aria-hidden="true"
                          className="pointer-events-none absolute border border-dashed border-sky-500/65"
                          style={{
                            left: `${marginLeftPct}%`,
                            right: `${marginLeftPct}%`,
                            top: `${marginTopPct}%`,
                            bottom: `${marginTopPct}%`,
                          }}
                        />
                      )}
                      {/* Bleed trim line */}
                      {sheet.bleedMm > 0 && (
                        <div
                          aria-hidden="true"
                          className="pointer-events-none absolute border border-rose-500/70"
                          style={{
                            left: `${bleedPctX}%`,
                            right: `${bleedPctX}%`,
                            top: `${bleedPctY}%`,
                            bottom: `${bleedPctY}%`,
                          }}
                        />
                      )}
                    </>
                  )}

                  {isGeneratingPreview && (
                    <div className="absolute bottom-2 right-2 px-2 py-0.5 rounded bg-zinc-900/75 text-white text-[10px] font-mono-nums">
                      Updating sheet...
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Bottom Readout & Resolution Bridge */}
            {primaryDoc && (
              <div className="mt-3 pt-3 border-t border-zinc-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="space-y-0.5 min-w-0">
                  <div className="font-mono-nums text-zinc-700 dark:text-zinc-300">
                    {sheet.pixelWidth} × {sheet.pixelHeight} px @ {settings.dpi} DPI ·{' '}
                    <span
                      className={
                        quality?.rating === 'optimal'
                          ? 'text-emerald-600 dark:text-emerald-400 font-semibold'
                          : quality?.rating === 'good'
                            ? 'text-sky-600 dark:text-sky-400 font-semibold'
                            : 'text-rose-600 dark:text-rose-400 font-semibold'
                      }
                    >
                      {quality?.label ?? '—'}
                    </span>
                  </div>
                  <div className="text-[11px] text-zinc-500 truncate">
                    {quality?.recommendation}
                  </div>
                </div>

                {quality?.needsUpscale && (
                  <button
                    type="button"
                    onClick={() => {
                      setPrintModalOpen(false);
                      setResolutionModalOpen(true);
                    }}
                    className="px-3 py-1.5 rounded-lg bg-sky-500/15 hover:bg-sky-500/25 text-sky-700 dark:text-sky-300 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0"
                  >
                    <Sparkles className="w-3.5 h-3.5" /> Enhance Resolution
                  </button>
                )}
              </div>
            )}
          </div>

          {/* RIGHT: Controls Inspector */}
          <div className="w-full lg:w-[390px] flex flex-col min-h-0 bg-white dark:bg-zinc-900">
            {/* Sub-tabs */}
            <div className="grid grid-cols-2 border-b border-zinc-200 dark:border-zinc-800 shrink-0">
              <button
                type="button"
                onClick={() => setActiveTab('paper')}
                className={`py-2.5 text-xs font-semibold flex items-center justify-center gap-1.5 border-b-2 transition-colors ${
                  activeTab === 'paper'
                    ? 'border-sky-500 text-sky-600 dark:text-sky-400'
                    : 'border-transparent text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200'
                }`}
              >
                <Grid className="w-3.5 h-3.5" /> Paper &amp; Grid
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('prepress')}
                className={`py-2.5 text-xs font-semibold flex items-center justify-center gap-1.5 border-b-2 transition-colors ${
                  activeTab === 'prepress'
                    ? 'border-sky-500 text-sky-600 dark:text-sky-400'
                    : 'border-transparent text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200'
                }`}
              >
                <Sliders className="w-3.5 h-3.5" /> Color &amp; Prepress
              </button>
            </div>

            {/* Scrollable Controls Body */}
            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              {activeTab === 'paper' ? (
                <>
                  {/* Unit Switch & Standard */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                        Paper Standard
                      </span>
                      <div className="inline-flex rounded-lg border border-zinc-200 dark:border-zinc-700 overflow-hidden">
                        {(['mm', 'in'] as PrintUnit[]).map((u) => (
                          <button
                            key={u}
                            type="button"
                            onClick={() => patchSettings({ unit: u })}
                            className={`px-2.5 py-1 text-[11px] font-mono-nums font-medium ${
                              settings.unit === u
                                ? 'bg-sky-600 text-white font-semibold'
                                : 'bg-zinc-50 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300'
                            }`}
                          >
                            {u}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="grid grid-cols-4 gap-1.5">
                      {(
                        [
                          ['iso', 'ISO'],
                          ['ansi', 'US / ANSI'],
                          ['photo', 'Photo'],
                          ['custom', 'Custom'],
                        ] as Array<[PrintPaperStandard, string]>
                      ).map(([std, label]) => (
                        <button
                          key={std}
                          type="button"
                          onClick={() => handleSelectStandard(std)}
                          className={`py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                            paperStandard === std
                              ? 'border-sky-500 bg-sky-500/15 text-sky-700 dark:text-sky-300'
                              : 'border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-50 dark:hover:bg-zinc-800'
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>

                    {paperStandard === 'custom' ? (
                      <div className="grid grid-cols-2 gap-2 pt-1">
                        <label className="text-[11px] text-zinc-500 space-y-1">
                          <span>Width ({settings.unit})</span>
                          <input
                            type="number"
                            aria-label="Custom Paper Width"
                            step={settings.unit === 'in' ? 0.1 : 1}
                            value={displayCustomW}
                            onChange={(e) => {
                              const raw = Number(e.target.value) || 0;
                              patchSettings({
                                paperId: 'custom',
                                customWidthMm: settings.unit === 'in' ? inchesToMm(raw) : raw,
                              });
                            }}
                            className="w-full px-2.5 py-1.5 rounded-lg bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-xs font-mono-nums"
                          />
                        </label>
                        <label className="text-[11px] text-zinc-500 space-y-1">
                          <span>Height ({settings.unit})</span>
                          <input
                            type="number"
                            aria-label="Custom Paper Height"
                            step={settings.unit === 'in' ? 0.1 : 1}
                            value={displayCustomH}
                            onChange={(e) => {
                              const raw = Number(e.target.value) || 0;
                              patchSettings({
                                paperId: 'custom',
                                customHeightMm: settings.unit === 'in' ? inchesToMm(raw) : raw,
                              });
                            }}
                            className="w-full px-2.5 py-1.5 rounded-lg bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-xs font-mono-nums"
                          />
                        </label>
                      </div>
                    ) : (
                      <select
                        aria-label="Paper Size Preset"
                        value={settings.paperId}
                        onChange={(e) => patchSettings({ paperId: e.target.value })}
                        className="w-full px-3 py-2 rounded-lg bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-xs"
                      >
                        {filteredPresets.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name} — {formatPhysicalLength(p.widthMm, settings.unit)} ×{' '}
                            {formatPhysicalLength(p.heightMm, settings.unit)} ({p.regionHint})
                          </option>
                        ))}
                      </select>
                    )}
                  </div>

                  {/* Orientation */}
                  <div className="space-y-1.5">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                      Orientation
                    </span>
                    <div className="grid grid-cols-3 gap-1.5">
                      {(
                        [
                          ['auto', 'Auto-Match'],
                          ['portrait', 'Portrait'],
                          ['landscape', 'Landscape'],
                        ] as Array<[PrintOrientation, string]>
                      ).map(([o, lbl]) => (
                        <button
                          key={o}
                          type="button"
                          onClick={() => patchSettings({ orientation: o })}
                          className={`py-1.5 rounded-lg text-xs font-medium border ${
                            settings.orientation === o
                              ? 'border-sky-500 bg-sky-500/15 text-sky-700 dark:text-sky-300'
                              : 'border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-400'
                          }`}
                        >
                          {lbl}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Layout & Contact Sheet */}
                  <div className="space-y-2">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                      Sheet Layout &amp; Contact Grid
                    </span>
                    <div className="grid grid-cols-3 gap-1.5">
                      {(
                        [
                          ['single', '1-Up Single'],
                          ['contact-2up', '2-Up Sheet'],
                          ['contact-4up', '4-Up Grid'],
                          ['contact-6up', '6-Up Grid'],
                          ['contact-9up', '9-Up Wallet'],
                          ['contact-custom', 'Custom Grid'],
                        ] as Array<[PrintLayoutMode, string]>
                      ).map(([mode, lbl]) => (
                        <button
                          key={mode}
                          type="button"
                          onClick={() => patchSettings({ layoutMode: mode })}
                          className={`py-1.5 px-2 rounded-lg text-xs font-medium border truncate ${
                            settings.layoutMode === mode
                              ? 'border-sky-500 bg-sky-500/15 text-sky-700 dark:text-sky-300'
                              : 'border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-400'
                          }`}
                        >
                          {lbl}
                        </button>
                      ))}
                    </div>

                    {settings.layoutMode === 'contact-custom' && (
                      <div className="grid grid-cols-3 gap-2 pt-1">
                        <label className="text-[11px] text-zinc-500 space-y-1">
                          <span>Rows</span>
                          <input
                            type="number"
                            min={1}
                            max={8}
                            value={settings.customRows}
                            onChange={(e) =>
                              patchSettings({
                                customRows: Math.max(1, Math.min(8, Number(e.target.value) || 1)),
                              })
                            }
                            className="w-full px-2 py-1 rounded bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-xs font-mono-nums"
                          />
                        </label>
                        <label className="text-[11px] text-zinc-500 space-y-1">
                          <span>Columns</span>
                          <input
                            type="number"
                            min={1}
                            max={8}
                            value={settings.customCols}
                            onChange={(e) =>
                              patchSettings({
                                customCols: Math.max(1, Math.min(8, Number(e.target.value) || 1)),
                              })
                            }
                            className="w-full px-2 py-1 rounded bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-xs font-mono-nums"
                          />
                        </label>
                        <label className="text-[11px] text-zinc-500 space-y-1">
                          <span>Gap (mm)</span>
                          <input
                            type="number"
                            min={0}
                            max={25}
                            value={settings.cellGapMm}
                            onChange={(e) =>
                              patchSettings({
                                cellGapMm: Math.max(0, Math.min(25, Number(e.target.value) || 0)),
                              })
                            }
                            className="w-full px-2 py-1 rounded bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-xs font-mono-nums"
                          />
                        </label>
                      </div>
                    )}

                    {/* Multi-photo Contact Sheet Picker when > 1 open doc */}
                    {documents.length > 1 && settings.layoutMode !== 'single' && (
                      <div className="p-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-800/50 border border-zinc-200 dark:border-zinc-800 space-y-1.5">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="font-medium text-zinc-700 dark:text-zinc-300">
                            Photos on Contact Sheet ({targetDocs.length}/{documents.length})
                          </span>
                          <button
                            type="button"
                            onClick={() => setSelectedDocIds(documents.map((d) => d.id))}
                            className="text-sky-600 dark:text-sky-400 font-medium"
                          >
                            Include All Open
                          </button>
                        </div>
                        <div className="max-h-24 overflow-y-auto space-y-1">
                          {documents.map((doc) => {
                            const checked = selectedDocIds.includes(doc.id);
                            return (
                              <button
                                key={doc.id}
                                type="button"
                                onClick={() => toggleDocInContactSheet(doc.id)}
                                className="w-full flex items-center gap-2 text-left text-xs py-0.5 text-zinc-700 dark:text-zinc-300"
                              >
                                {checked ? (
                                  <CheckSquare className="w-3.5 h-3.5 text-sky-500 shrink-0" />
                                ) : (
                                  <Square className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                                )}
                                <span className="truncate">{doc.name}</span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Scaling & Margins */}
                  <div className="grid grid-cols-2 gap-3">
                    <label className="space-y-1 text-xs">
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 block">
                        Scaling
                      </span>
                      <select
                        aria-label="Scale Mode"
                        value={settings.scaleMode}
                        onChange={(e) => patchSettings({ scaleMode: e.target.value as PrintScaleMode })}
                        className="w-full px-2.5 py-1.5 rounded-lg bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-xs"
                      >
                        <option value="fit">Fit Inside Margins</option>
                        <option value="fill">Fill Frame (Crop)</option>
                        <option value="actual">Actual Size @ DPI</option>
                        <option value="custom">Custom Scale %</option>
                      </select>
                    </label>

                    <label className="space-y-1 text-xs">
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 block">
                        Margins
                      </span>
                      <select
                        aria-label="Print Margin Preset"
                        value={settings.marginPreset}
                        onChange={(e) =>
                          patchSettings({ marginPreset: e.target.value as PrintMarginPreset })
                        }
                        className="w-full px-2.5 py-1.5 rounded-lg bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-xs"
                      >
                        <option value="standard">Standard (10 mm)</option>
                        <option value="narrow">Narrow (5 mm)</option>
                        <option value="borderless">Borderless (0 mm)</option>
                        <option value="custom">Custom Margin</option>
                      </select>
                    </label>
                  </div>

                  {settings.scaleMode === 'custom' && (
                    <div className="space-y-1">
                      <div className="flex justify-between text-xs">
                        <span className="text-zinc-500">Custom Image Scale</span>
                        <span className="font-mono-nums">{settings.customScalePct}%</span>
                      </div>
                      <input
                        type="range"
                        min={25}
                        max={200}
                        value={settings.customScalePct}
                        onChange={(e) => patchSettings({ customScalePct: Number(e.target.value) })}
                        className="w-full studio-slider"
                      />
                    </div>
                  )}

                  {settings.marginPreset === 'custom' && (
                    <label className="block space-y-1 text-xs">
                      <div className="flex justify-between">
                        <span className="text-zinc-500">Custom Sheet Margin (mm)</span>
                        <span className="font-mono-nums">{settings.customMarginMm} mm</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={50}
                        value={settings.customMarginMm}
                        onChange={(e) => patchSettings({ customMarginMm: Number(e.target.value) })}
                        className="w-full studio-slider"
                      />
                    </label>
                  )}
                </>
              ) : (
                <>
                  {/* Print DPI & Media Finish */}
                  <div className="grid grid-cols-2 gap-3">
                    <label className="space-y-1 text-xs">
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 block">
                        Print Resolution
                      </span>
                      <select
                        aria-label="Print DPI"
                        value={settings.dpi}
                        onChange={(e) => patchSettings({ dpi: Number(e.target.value) as 150 | 300 | 600 })}
                        className="w-full px-2.5 py-1.5 rounded-lg bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-xs font-mono-nums"
                      >
                        <option value={150}>150 DPI (Draft)</option>
                        <option value={300}>300 DPI (Photo Lab)</option>
                        <option value={600}>600 DPI (Fine Art)</option>
                      </select>
                    </label>

                    <label className="space-y-1 text-xs">
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 block">
                        Media Finish
                      </span>
                      <select
                        aria-label="Media Finish"
                        value={settings.mediaFinish}
                        onChange={(e) =>
                          patchSettings({ mediaFinish: e.target.value as PrintMediaFinish })
                        }
                        className="w-full px-2.5 py-1.5 rounded-lg bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-xs"
                      >
                        <option value="glossy">Glossy Photo Paper</option>
                        <option value="matte">Matte / Luster Paper</option>
                        <option value="fine-art">Fine Art Cotton Canvas</option>
                      </select>
                    </label>
                  </div>

                  {/* Color Profile & Bleed */}
                  <div className="grid grid-cols-2 gap-3">
                    <label className="space-y-1 text-xs">
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 block">
                        ICC Color Space
                      </span>
                      <select
                        aria-label="ICC Color Profile"
                        value={settings.iccProfile}
                        onChange={(e) =>
                          patchSettings({ iccProfile: e.target.value as PrintColorProfile })
                        }
                        className="w-full px-2.5 py-1.5 rounded-lg bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-xs"
                      >
                        <option value="srgb">sRGB IEC61966 (Universal)</option>
                        <option value="display-p3">Display P3 Wide</option>
                        <option value="adobe-rgb">Adobe RGB (1998)</option>
                        <option value="cmyk-fogra39">CMYK FOGRA39 Press</option>
                        <option value="grayscale">Monochrome Grayscale</option>
                      </select>
                    </label>

                    <label className="space-y-1 text-xs">
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 block">
                        Press Bleed
                      </span>
                      <select
                        aria-label="Press Bleed"
                        value={settings.bleedMm}
                        onChange={(e) =>
                          patchSettings({ bleedMm: Number(e.target.value) as 0 | 3 | 5 })
                        }
                        className="w-full px-2.5 py-1.5 rounded-lg bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-xs font-mono-nums"
                      >
                        <option value={0}>No Bleed (0 mm)</option>
                        <option value={3}>Standard 3 mm</option>
                        <option value={5}>Wide 5 mm</option>
                      </select>
                    </label>
                  </div>

                  {/* Paper Canvas Tone */}
                  <div className="space-y-1.5">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                      Sheet Background Color
                    </span>
                    <div className="grid grid-cols-3 gap-1.5">
                      {[
                        { hex: '#ffffff', label: 'Paper White' },
                        { hex: '#f4f1ea', label: 'Warm Rag' },
                        { hex: '#09090b', label: 'Gallery Black' },
                      ].map((bg) => (
                        <button
                          key={bg.hex}
                          type="button"
                          onClick={() => patchSettings({ backgroundHex: bg.hex })}
                          className={`py-1.5 px-2 rounded-lg border text-xs flex items-center gap-1.5 ${
                            settings.backgroundHex === bg.hex
                              ? 'border-sky-500 font-semibold'
                              : 'border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-400'
                          }`}
                        >
                          <span
                            className="w-3 h-3 rounded-sm border border-zinc-400/50 shrink-0"
                            style={{ backgroundColor: bg.hex }}
                          />
                          <span className="truncate">{bg.label}</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Prepress Marks & Labels */}
                  <div className="p-3 rounded-xl bg-zinc-50 dark:bg-zinc-800/40 border border-zinc-200 dark:border-zinc-800 space-y-2.5 text-xs">
                    <label className="flex items-center justify-between cursor-pointer">
                      <span>Output Print Sharpening ({settings.mediaFinish})</span>
                      <input
                        type="checkbox"
                        checked={settings.outputSharpen}
                        onChange={(e) => patchSettings({ outputSharpen: e.target.checked })}
                        className="accent-sky-500 w-4 h-4"
                      />
                    </label>
                    <label className="flex items-center justify-between cursor-pointer">
                      <span>Corner Crop &amp; Trim Marks</span>
                      <input
                        type="checkbox"
                        checked={settings.cropMarks}
                        onChange={(e) => patchSettings({ cropMarks: e.target.checked })}
                        className="accent-sky-500 w-4 h-4"
                      />
                    </label>
                    <label className="flex items-center justify-between cursor-pointer">
                      <span>Press Registration Targets</span>
                      <input
                        type="checkbox"
                        checked={settings.registrationMarks}
                        onChange={(e) => patchSettings({ registrationMarks: e.target.checked })}
                        className="accent-sky-500 w-4 h-4"
                      />
                    </label>
                    <label className="flex items-center justify-between cursor-pointer">
                      <span>CMYK / Grayscale Calibration Strip</span>
                      <input
                        type="checkbox"
                        checked={settings.colorCalibrationBar}
                        onChange={(e) => patchSettings({ colorCalibrationBar: e.target.checked })}
                        className="accent-sky-500 w-4 h-4"
                      />
                    </label>
                    <label className="flex items-center justify-between cursor-pointer">
                      <span>Footer Caption &amp; EXIF Metadata</span>
                      <input
                        type="checkbox"
                        checked={settings.includeCaption}
                        onChange={(e) => patchSettings({ includeCaption: e.target.checked })}
                        className="accent-sky-500 w-4 h-4"
                      />
                    </label>
                  </div>
                </>
              )}
            </div>

            {/* Copies & Destination Actions */}
            <div className="p-4 border-t border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/70 space-y-2.5 shrink-0">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-zinc-600 dark:text-zinc-300">Copies</span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    aria-label="Decrease Copies"
                    onClick={() => patchSettings({ copies: Math.max(1, settings.copies - 1) })}
                    className="w-7 h-7 rounded-lg border border-zinc-300 dark:border-zinc-700 font-semibold hover:bg-zinc-200 dark:hover:bg-zinc-800"
                  >
                    −
                  </button>
                  <span className="font-mono-nums w-7 text-center font-semibold">{settings.copies}</span>
                  <button
                    type="button"
                    aria-label="Increase Copies"
                    onClick={() => patchSettings({ copies: Math.min(99, settings.copies + 1) })}
                    className="w-7 h-7 rounded-lg border border-zinc-300 dark:border-zinc-700 font-semibold hover:bg-zinc-200 dark:hover:bg-zinc-800"
                  >
                    +
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-1.5">
                <button
                  type="button"
                  disabled={!primaryDoc || isBusyAction !== null}
                  onClick={handleExportPdf}
                  className="min-h-[40px] px-2 rounded-xl border border-zinc-300 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-[11px] font-semibold flex items-center justify-center gap-1 disabled:opacity-45 whitespace-nowrap"
                >
                  <FileText className="w-3.5 h-3.5 text-sky-500" />
                  {isBusyAction === 'pdf' ? 'Building...' : 'Print PDF'}
                </button>
                <button
                  type="button"
                  disabled={!primaryDoc || isBusyAction !== null}
                  onClick={handleExportPdfX1a}
                  className="min-h-[40px] px-2 rounded-xl border border-zinc-300 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-[11px] font-semibold flex items-center justify-center gap-1 disabled:opacity-45 whitespace-nowrap"
                >
                  <FileText className="w-3.5 h-3.5 text-emerald-500" />
                  {isBusyAction === 'pdfx1a' ? 'Prepress...' : 'PDF/X-1a'}
                </button>
                <button
                  type="button"
                  disabled={!primaryDoc || isBusyAction !== null}
                  onClick={() => handleExportPressSheet('tiff')}
                  className="min-h-[40px] px-2 rounded-xl border border-zinc-300 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-[11px] font-semibold flex items-center justify-center gap-1 disabled:opacity-45 whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5 text-sky-500" />
                  {isBusyAction === 'tiff' ? 'Encoding...' : 'TIFF Sheet'}
                </button>
              </div>

              <button
                type="button"
                disabled={!primaryDoc || isBusyAction !== null}
                onClick={handleSystemPrint}
                className="w-full min-h-[42px] px-4 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold flex items-center justify-center gap-2 disabled:opacity-45 whitespace-nowrap"
              >
                <Printer className="w-4 h-4" />
                {isBusyAction === 'print'
                  ? 'Preparing Print Sheet...'
                  : `Print Now (${settings.copies} ${settings.copies === 1 ? 'copy' : 'copies'})`}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
