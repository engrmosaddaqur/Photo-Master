import { useModalEscape } from '../hooks/useModalEscape';
import { useAccessibleDialog } from '../hooks/useAccessibleDialog';
import React, { useMemo, useState } from 'react';
import { Check, ChevronRight, Sparkles, Wand2, X } from 'lucide-react';
import { useEditor } from '../state/EditorContext';
import { translate } from '../i18n/translations';
import { DESIGN_TEMPLATES } from '../templates/catalog';

export const WorkflowModal: React.FC = () => {
  const {
    workflowModalType,
    setWorkflowModalType,
    activeDoc,
    allPresets,
    applyPreset,
    setPresetIntensity,
    runAutoEnhance,
    performBackgroundRemoval,
    applyTemplateToDocument,
    setExportModalOpen,
    recommendPresetsForPhoto,
    recommendations,
    isRecommending,
    language,
  } = useEditor();
  useModalEscape(Boolean(workflowModalType), () => setWorkflowModalType(null));
  const dialogRef = useAccessibleDialog<HTMLDivElement>(Boolean(workflowModalType));


  const [step, setStep] = useState(1);

  const recommendedForWorkflow = useMemo(() => {
    if (!workflowModalType) return [];
    const targetCat =
      workflowModalType === 'portrait'
        ? 'Portrait'
        : workflowModalType === 'landscape'
          ? 'Landscape'
          : workflowModalType === 'product'
            ? 'Product'
            : 'Social Media';
    return allPresets.filter((p) => p.category === targetCat).slice(0, 6);
  }, [allPresets, workflowModalType]);

  if (!workflowModalType) return null;

  const titles = {
    portrait: 'Guided Portrait Workflow',
    landscape: 'Guided Landscape Workflow',
    product: 'Guided Product Photography Workflow',
    social: 'Guided Social Media Workflow',
  };

  return (
    <div ref={dialogRef} role="dialog"
      aria-modal="true"
      aria-label={translate(language, 'modal.workflow')}
      className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-xl rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-zinc-200 dark:border-zinc-800">
          <div>
            <h2 className="text-base font-display font-semibold text-zinc-900 dark:text-zinc-100">
              {titles[workflowModalType]}
            </h2>
            <p className="text-xs text-zinc-500 mt-0.5">
              Step {step} of 4 · Beginner-friendly guided editing
            </p>
          </div>
          <button
            onClick={() => {
              setStep(1);
              setWorkflowModalType(null);
            }}
            className="p-1.5 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-500"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {/* Step Indicator */}
          <div className="grid grid-cols-4 gap-2">
            {[1, 2, 3, 4].map((s) => (
              <button
                key={s}
                onClick={() => setStep(s)}
                className={`py-1.5 rounded-md text-xs font-medium transition-colors ${
                  step === s
                    ? 'bg-sky-600 text-white font-semibold'
                    : step > s
                      ? 'bg-zinc-200 dark:bg-zinc-800 text-sky-500'
                      : 'bg-zinc-100 dark:bg-zinc-800/50 text-zinc-500'
                }`}
              >
                Step {s}
              </button>
            ))}
          </div>

          {step === 1 && (
            <div className="space-y-3">
              <p className="text-sm text-zinc-700 dark:text-zinc-300">
                Active photo: <span className="font-medium">{activeDoc?.name ?? 'None'}</span>
              </p>
              <button
                onClick={() => recommendPresetsForPhoto(false)}
                disabled={isRecommending}
                className="w-full py-2.5 px-4 rounded-xl bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-sm font-medium flex items-center justify-center gap-2"
              >
                <Sparkles className="w-4 h-4 text-sky-500" />
                {isRecommending ? 'Analyzing Photo...' : 'Analyze Photo & Recommend 5 Presets'}
              </button>
              {recommendations.length > 0 && (
                <div className="space-y-1.5">
                  {recommendations.map((rec) => {
                    const p = allPresets.find((item) => item.id === rec.presetId);
                    if (!p) return null;
                    return (
                      <button
                        key={p.id}
                        onClick={() => applyPreset(p.id, rec.suggestedIntensity)}
                        className="w-full text-left px-3 py-2 rounded-lg bg-zinc-50 dark:bg-zinc-800/70 hover:border-sky-500 border border-transparent text-xs flex items-center justify-between"
                      >
                        <div>
                          <div className="font-medium text-zinc-900 dark:text-zinc-100">{p.name}</div>
                          <div className="text-zinc-500">{rec.reason}</div>
                        </div>
                        <span className="text-sky-500 font-medium">Apply</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {step === 2 && (
            <div className="space-y-3">
              <p className="text-sm text-zinc-700 dark:text-zinc-300">
                Select a curated {workflowModalType} preset to preview instantly:
              </p>
              <div className="grid grid-cols-2 gap-2">
                {recommendedForWorkflow.map((p) => (
                  <button
                    key={p.id}
                    onClick={() => applyPreset(p.id, 85)}
                    className={`p-3 rounded-xl text-left border transition-colors ${
                      activeDoc?.activePresetId === p.id
                        ? 'border-sky-500 bg-sky-500/10'
                        : 'border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-800/50 hover:border-zinc-400'
                    }`}
                  >
                    <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">{p.name}</div>
                    <div className="text-[11px] text-zinc-500 line-clamp-2 mt-0.5">{p.description}</div>
                  </button>
                ))}
              </div>
              {workflowModalType === 'social' && (
                <div className="pt-2">
                  <p className="text-xs font-medium text-zinc-500 mb-1.5">Or jump into a Social Template:</p>
                  <div className="grid grid-cols-2 gap-2">
                    {DESIGN_TEMPLATES.slice(0, 2).map((tpl) => (
                      <button
                        key={tpl.id}
                        onClick={() => applyTemplateToDocument(tpl)}
                        className="px-3 py-2 rounded-lg bg-zinc-100 dark:bg-zinc-800 text-xs text-left hover:bg-zinc-200 dark:hover:bg-zinc-700"
                      >
                        <div className="font-medium">{tpl.name}</div>
                        <div className="text-zinc-500">{tpl.aspectLabel}</div>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {step === 3 && (
            <div className="space-y-4">
              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span className="text-zinc-600 dark:text-zinc-400">Preset Intensity</span>
                  <span className="font-mono-nums text-sky-500">{activeDoc?.presetIntensity ?? 100}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={activeDoc?.presetIntensity ?? 100}
                  onChange={(e) => setPresetIntensity(Number(e.target.value))}
                  className="w-full studio-slider"
                />
              </div>

              <div className="flex gap-2">
                <button
                  onClick={() => runAutoEnhance('natural')}
                  className="flex-1 py-2 rounded-lg bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-xs font-medium flex items-center justify-center gap-1.5"
                >
                  <Wand2 className="w-3.5 h-3.5 text-sky-500" /> Smart Auto Balance
                </button>
                {workflowModalType === 'product' && (
                  <button
                    onClick={() => performBackgroundRemoval()}
                    className="flex-1 py-2 rounded-lg bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-xs font-medium"
                  >
                    Remove Background
                  </button>
                )}
              </div>
            </div>
          )}

          {step === 4 && (
            <div className="space-y-3 text-center py-3">
              <div className="w-11 h-11 rounded-full bg-sky-500/15 text-sky-500 flex items-center justify-center mx-auto">
                <Check className="w-5 h-5" />
              </div>
              <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                Your photograph is ready to export
              </h3>
              <p className="text-xs text-zinc-500 max-w-sm mx-auto">
                All edits remain non-destructive. Export in JPG, PNG, WebP, TIFF, or PDF with full resolution.
              </p>
              <button
                onClick={() => {
                  setWorkflowModalType(null);
                  setExportModalOpen(true);
                }}
                className="px-5 py-2.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold"
              >
                Open Export Studio
              </button>
            </div>
          )}
        </div>

        <div className="flex items-center justify-between px-5 py-3.5 border-t border-zinc-200 dark:border-zinc-800">
          <button
            onClick={() => setStep((s) => Math.max(1, s - 1))}
            disabled={step === 1}
            className="px-3 py-1.5 rounded-lg text-xs text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 disabled:opacity-40"
          >
            Back
          </button>
          {step < 4 ? (
            <button
              onClick={() => setStep((s) => Math.min(4, s + 1))}
              className="px-4 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold flex items-center gap-1"
            >
              Next <ChevronRight className="w-3.5 h-3.5" />
            </button>
          ) : (
            <button
              onClick={() => {
                setStep(1);
                setWorkflowModalType(null);
              }}
              className="px-4 py-1.5 rounded-lg bg-zinc-800 text-zinc-100 text-xs font-medium"
            >
              Finish
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
