import React, { useState } from 'react';
import {
  AlertCircle,
  Aperture,
  CheckCircle2,
  CloudSun,
  Cpu,
  Download,
  Eraser,
  Layers,
  Maximize2,
  Scissors,
  Send,
  Sparkles,
  Trash2,
  Wand2,
} from 'lucide-react';
import { useEditor } from '../state/EditorContext';
import { translate } from '../i18n/translations';
import {
  getInstalledLocalModels,
  installLocalNeuralModel,
  LOCAL_NEURAL_MODELS,
  LocalNeuralModelId,
  removeLocalNeuralModel,
} from '../services/localNeuralModels';

const QUICK_PROMPTS = [
  'Make this photo brighter',
  'Give this image a cinematic look',
  'Improve the lighting naturally',
  'Create a professional product photo',
  'Apply a warm vintage look',
];

export const AiAssistantPanel: React.FC = React.memo(() => {
  const {
    activeDoc,
    isProcessingAi,
    aiStatusMessage,
    aiError,
    clearAiError,
    performBackgroundRemoval,
    performBackgroundReplacement,
    performObjectRemoval,
    performSkyReplacement,
    performResolutionEnhance,
    setResolutionModalOpen,
    performAiInstruction,
    performAiDescribe,
    askAiAssistant,
    performAiVisionSubjectMask,
    runAutoEnhance,
    runNeuralPortraitRetouch,
    runOldPhotoRestoration,
    runGenerativePatchFill,
    runGenerativeCanvasExpand,
    runDepthPortraitBokeh,
    runHairEdgeMatting,
    showToast,
    language,
  } = useEditor();

  const [instruction, setInstruction] = useState('');
  const [skinSmooth, setSkinSmooth] = useState(55);
  const [eyeClarity, setEyeClarity] = useState(45);
  const [teethWhiten, setTeethWhiten] = useState(40);
  const [glareReduce, setGlareReduce] = useState(35);
  const [genPrompt, setGenPrompt] = useState('');
  const [describeData, setDescribeData] = useState<{
    description: string;
    lightingAssessment: string;
    dominantMood: string;
    suggestions: Array<{ title: string; instruction: string }>;
  } | null>(null);
  const [chatHistory, setChatHistory] = useState<Array<{ role: 'user' | 'assistant'; text: string }>>([]);
  const [chatInput, setChatInput] = useState('');
  const [bokehAperture, setBokehAperture] = useState(68);
  const [installedModels, setInstalledModels] = useState<LocalNeuralModelId[]>(() =>
    getInstalledLocalModels()
  );
  const [installingModelId, setInstallingModelId] = useState<LocalNeuralModelId | null>(null);

  const handleInstallModel = async (id: LocalNeuralModelId) => {
    setInstallingModelId(id);
    await installLocalNeuralModel(id);
    setInstalledModels(getInstalledLocalModels());
    setInstallingModelId(null);
    showToast('Cached local neural weights in OPFS');
  };

  const handleRemoveModel = async (id: LocalNeuralModelId) => {
    await removeLocalNeuralModel(id);
    setInstalledModels(getInstalledLocalModels());
    showToast('Removed cached local neural model');
  };

  const handleInstruction = async (promptText: string) => {
    if (!promptText.trim()) return;
    await performAiInstruction(promptText);
  };

  const handleDescribe = async () => {
    const res = await performAiDescribe();
    if (res) setDescribeData(res);
  };

  const handleChatSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = chatInput.trim();
    if (!q) return;
    setChatInput('');
    setChatHistory((prev) => [...prev, { role: 'user', text: q }]);
    const res = await askAiAssistant(q);
    setChatHistory((prev) => [
      ...prev,
      { role: 'assistant', text: res.applied ? `${res.reply} (Adjustments applied)` : res.reply },
    ]);
  };

  return (
    <div className="ps-panel flex flex-col h-full overflow-y-auto p-3 space-y-4 text-xs">
      {/* Processing / Error State */}
      {isProcessingAi && aiStatusMessage && (
        <div className="p-2.5 rounded-lg bg-sky-500/15 border border-sky-400/30 text-sky-400 font-medium">
          {aiStatusMessage}
        </div>
      )}

      {aiError && (
        <div className="p-2.5 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-400 flex items-start justify-between gap-2">
          <div className="flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{aiError}</span>
          </div>
          <button onClick={clearAiError} className="text-[11px] underline shrink-0">
            {translate(language, 'panel.dismiss')}
          </button>
        </div>
      )}

      {/* Offline Pixel AI Tools */}
      <div className="space-y-2">
        <div className="font-semibold text-zinc-900 dark:text-zinc-100">
          {translate(language, 'panel.aiOfflineTools')}
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          <button
            onClick={performBackgroundRemoval}
            disabled={!activeDoc || isProcessingAi}
            className="p-2 rounded-lg bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-left flex items-center gap-2 disabled:opacity-40"
          >
            <Layers className="w-3.5 h-3.5 text-sky-400 shrink-0" />
            <span>{translate(language, 'panel.removeBg')}</span>
          </button>
          <button
            onClick={performObjectRemoval}
            disabled={!activeDoc || isProcessingAi}
            className="p-2 rounded-lg bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-left flex items-center gap-2 disabled:opacity-40"
          >
            <Eraser className="w-3.5 h-3.5 text-sky-400 shrink-0" />
            <span>{translate(language, 'panel.removeObj')}</span>
          </button>
          <button
            onClick={() => setResolutionModalOpen(true)}
            disabled={!activeDoc || isProcessingAi}
            className="p-2 rounded-lg bg-sky-500/15 border border-sky-400/30 hover:bg-sky-500/25 text-left flex items-center gap-2 disabled:opacity-40"
          >
            <Maximize2 className="w-3.5 h-3.5 text-sky-400 shrink-0" />
            <span className="font-semibold text-sky-400">AI Resolution Studio…</span>
          </button>
          <button
            onClick={() => runAutoEnhance('balanced')}
            disabled={!activeDoc || isProcessingAi}
            className="p-2 rounded-lg bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-left flex items-center gap-2 disabled:opacity-40"
          >
            <Wand2 className="w-3.5 h-3.5 text-sky-400 shrink-0" />
            <span>{translate(language, 'panel.aiColorBalance')}</span>
          </button>
        </div>

        {/* Quick Resolution Presets */}
        <div className="pt-1">
          <div className="text-[11px] text-zinc-500 mb-1">Quick Super-Resolution</div>
          <div className="grid grid-cols-3 gap-1">
            {([
              { label: '2× HD', opts: { scale: '2x', presetId: 'hd-clarity' } },
              { label: '4× Ultra', opts: { scale: '4x', presetId: 'ultra-4k-cinema' } },
              { label: 'Portrait HD', opts: { scale: '2x', presetId: 'portrait-recover' } },
            ] as const).map((item) => (
              <button
                key={item.label}
                type="button"
                onClick={() => performResolutionEnhance(item.opts)}
                disabled={!activeDoc || isProcessingAi}
                className="py-1.5 rounded bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-[11px] font-medium disabled:opacity-40"
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        {/* Background Replacement */}
        <div className="pt-1">
          <div className="text-[11px] text-zinc-500 mb-1">Background Replacement</div>
          <div className="grid grid-cols-4 gap-1">
            {([
              ['studio-white', 'White'],
              ['obsidian-dark', 'Obsidian'],
              ['sunset-gradient', 'Sunset'],
              ['ocean-slate', 'Ocean'],
            ] as const).map(([key, label]) => (
              <button
                key={key}
                onClick={() => performBackgroundReplacement(key)}
                disabled={!activeDoc || isProcessingAi}
                className="py-1.5 rounded bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-[11px]"
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* Sky Replacement */}
        <div className="pt-1">
          <div className="text-[11px] text-zinc-500 mb-1 flex items-center gap-1">
            <CloudSun className="w-3 h-3" /> Sky Replacement
          </div>
          <div className="grid grid-cols-3 gap-1">
            {([
              ['golden-sunset', 'Golden'],
              ['azure-day', 'Azure'],
              ['dramatic-dusk', 'Dusk'],
            ] as const).map(([key, label]) => (
              <button
                key={key}
                onClick={() => performSkyReplacement(key)}
                disabled={!activeDoc || isProcessingAi}
                className="py-1.5 rounded bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-[11px]"
              >
                {label}
              </button>
            ))}
          </div>
        </div>
        {/* Neural Portrait & Old-Photo Restoration */}
        <div className="pt-2 border-t border-zinc-200 dark:border-zinc-800 space-y-2">
          <div className="font-semibold text-zinc-900 dark:text-zinc-100">
            Neural Portrait &amp; Old-Photo Restoration
          </div>
          <div className="grid grid-cols-2 gap-2">
            <label className="text-[11px] text-zinc-500">
              Skin Smooth ({skinSmooth}%)
              <input
                type="range"
                aria-label="Skin Smooth"
                min={0}
                max={100}
                value={skinSmooth}
                onChange={(e) => setSkinSmooth(Number(e.target.value))}
                className="w-full studio-slider mt-0.5"
              />
            </label>
            <label className="text-[11px] text-zinc-500">
              Eye Clarity ({eyeClarity}%)
              <input
                type="range"
                aria-label="Eye Clarity"
                min={0}
                max={100}
                value={eyeClarity}
                onChange={(e) => setEyeClarity(Number(e.target.value))}
                className="w-full studio-slider mt-0.5"
              />
            </label>
            <label className="text-[11px] text-zinc-500">
              Teeth Whiten ({teethWhiten}%)
              <input
                type="range"
                aria-label="Teeth Whiten"
                min={0}
                max={100}
                value={teethWhiten}
                onChange={(e) => setTeethWhiten(Number(e.target.value))}
                className="w-full studio-slider mt-0.5"
              />
            </label>
            <label className="text-[11px] text-zinc-500">
              Glare Reduce ({glareReduce}%)
              <input
                type="range"
                aria-label="Glare Reduce"
                min={0}
                max={100}
                value={glareReduce}
                onChange={(e) => setGlareReduce(Number(e.target.value))}
                className="w-full studio-slider mt-0.5"
              />
            </label>
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              disabled={!activeDoc || isProcessingAi}
              onClick={() =>
                void runNeuralPortraitRetouch({
                  skinSmooth,
                  eyeClarity,
                  teethWhiten,
                  glareReduce,
                })
              }
              className="py-1.5 px-2 rounded-lg bg-sky-500 hover:bg-sky-400 text-white font-semibold text-[11px] disabled:opacity-40 whitespace-nowrap"
            >
              Portrait Retouch
            </button>
            <button
              type="button"
              disabled={!activeDoc || isProcessingAi}
              onClick={() => void runOldPhotoRestoration()}
              className="py-1.5 px-2 rounded-lg bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 font-medium text-[11px] disabled:opacity-40 whitespace-nowrap"
            >
              Restore Old Photo
            </button>
          </div>
        </div>

        {/* Local Prompt-Guided Patch Fill & Canvas Outpaint Expand */}
        <div className="pt-2 border-t border-zinc-200 dark:border-zinc-800 space-y-2">
          <div className="font-semibold text-zinc-900 dark:text-zinc-100">
            Local Fill &amp; Outpaint Expand
          </div>
          <input
            type="text"
            value={genPrompt}
            onChange={(e) => setGenPrompt(e.target.value)}
            placeholder="e.g. warm golden sunset or misty sky..."
            className="w-full px-2.5 py-1.5 rounded-lg bg-zinc-100 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-xs"
          />
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              disabled={!activeDoc || isProcessingAi}
              onClick={() => void runGenerativePatchFill(genPrompt)}
              className="py-1.5 px-2 rounded-lg bg-zinc-100 dark:bg-zinc-800 hover:bg-sky-500 hover:text-white font-medium text-[11px] disabled:opacity-40 whitespace-nowrap"
            >
              Fill Selection
            </button>
            <button
              type="button"
              disabled={!activeDoc || isProcessingAi}
              onClick={() => void runGenerativeCanvasExpand(15, genPrompt)}
              className="py-1.5 px-2 rounded-lg bg-zinc-100 dark:bg-zinc-800 hover:bg-sky-500 hover:text-white font-medium text-[11px] disabled:opacity-40 whitespace-nowrap"
            >
              Expand Canvas +15%
            </button>
          </div>
        </div>

        {/* Depth Map Bokeh & Hair-Edge Matting */}
        <div className="pt-2 border-t border-zinc-200 dark:border-zinc-800 space-y-2">
          <div className="font-semibold text-zinc-900 dark:text-zinc-100 flex items-center gap-1.5">
            <Aperture className="w-3.5 h-3.5 text-sky-400" />
            <span>Depth Lens Blur &amp; Hair-Edge Matting</span>
          </div>
          <label className="block text-[11px] text-zinc-500">
            Aperture Depth Bokeh ({bokehAperture}%)
            <input
              type="range"
              aria-label="Aperture Depth Bokeh"
              min={15}
              max={100}
              value={bokehAperture}
              onChange={(e) => setBokehAperture(Number(e.target.value))}
              className="w-full studio-slider mt-0.5"
            />
          </label>
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              disabled={!activeDoc || isProcessingAi}
              onClick={() => void runDepthPortraitBokeh({ apertureStrength: bokehAperture })}
              className="py-1.5 px-2 rounded-lg bg-zinc-100 dark:bg-zinc-800 hover:bg-sky-500 hover:text-white font-medium text-[11px] flex items-center justify-center gap-1 disabled:opacity-40 whitespace-nowrap"
            >
              <Aperture className="w-3 h-3" /> Depth Bokeh
            </button>
            <button
              type="button"
              disabled={!activeDoc || isProcessingAi}
              onClick={() => void runHairEdgeMatting(0.5, 75)}
              className="py-1.5 px-2 rounded-lg bg-zinc-100 dark:bg-zinc-800 hover:bg-sky-500 hover:text-white font-medium text-[11px] flex items-center justify-center gap-1 disabled:opacity-40 whitespace-nowrap"
            >
              <Scissors className="w-3 h-3" /> Refine Hair Edge
            </button>
          </div>
        </div>

        {/* Local On-Device Neural Model Cache (OPFS / IndexedDB) */}
        <div className="pt-2 border-t border-zinc-200 dark:border-zinc-800 space-y-2">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-zinc-900 dark:text-zinc-100 flex items-center gap-1.5">
              <Cpu className="w-3.5 h-3.5 text-sky-400" /> On-Device Model Weights
            </span>
            <span className="text-[10px] font-mono-nums text-zinc-500">
              {installedModels.length}/{LOCAL_NEURAL_MODELS.length} Cached
            </span>
          </div>
          <div className="space-y-1.5">
            {LOCAL_NEURAL_MODELS.map((model) => {
              const isInstalled = installedModels.includes(model.id);
              const isBusy = installingModelId === model.id;
              return (
                <div
                  key={model.id}
                  className="p-2 rounded-lg bg-zinc-100 dark:bg-zinc-800/60 border border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="font-medium text-[11px] text-zinc-900 dark:text-zinc-100 truncate">
                      {model.name}
                    </div>
                    <div className="text-[10px] text-zinc-500 truncate">
                      {model.runtime} · {model.sizeLabel}
                    </div>
                  </div>
                  {isInstalled ? (
                    <div className="flex items-center gap-1 shrink-0">
                      <span className="text-[10px] text-emerald-500 flex items-center gap-0.5 font-medium">
                        <CheckCircle2 className="w-3 h-3" /> Ready
                      </span>
                      <button
                        type="button"
                        aria-label={`Remove ${model.name}`}
                        onClick={() => void handleRemoveModel(model.id)}
                        className="p-1 rounded hover:bg-rose-500/20 text-zinc-500 hover:text-rose-400"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleInstallModel(model.id)}
                      className="px-2 py-1 rounded bg-sky-500 hover:bg-sky-400 text-white font-semibold text-[10px] flex items-center gap-1 shrink-0 disabled:opacity-50"
                    >
                      <Download className="w-3 h-3" /> {isBusy ? 'Caching…' : 'Cache'}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Gemini Cloud AI Quick Instructions */}
      <div className="space-y-2 pt-2 border-t border-zinc-200 dark:border-zinc-800">
        <div className="flex items-center justify-between">
          <span className="font-semibold text-zinc-900 dark:text-zinc-100 flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-sky-400" /> AI Studio Prompts
          </span>
          <span className="text-[10px] text-zinc-500">Requires Internet</span>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {QUICK_PROMPTS.map((q) => (
            <button
              key={q}
              onClick={() => handleInstruction(q)}
              disabled={!activeDoc || isProcessingAi}
              className="px-2.5 py-1 rounded-md bg-zinc-100 dark:bg-zinc-800 hover:bg-sky-500/20 hover:text-sky-400 text-[11px] transition-colors text-left"
            >
              {q}
            </button>
          ))}
        </div>

        <div className="flex gap-1.5">
          <input
            type="text"
            value={instruction}
            onChange={(e) => setInstruction(e.target.value)}
            placeholder="Describe any edit look..."
            className="flex-1 px-2.5 py-1.5 rounded-lg bg-zinc-100 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-xs"
          />
          <button
            onClick={() => handleInstruction(instruction)}
            disabled={!activeDoc || isProcessingAi || !instruction.trim()}
            className="px-3 py-1.5 rounded-lg bg-sky-500 text-white font-semibold disabled:opacity-40"
          >
            Apply
          </button>
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          <button
            onClick={() => runAutoEnhance('natural', true)}
            disabled={!activeDoc || isProcessingAi}
            className="py-1.5 px-2 rounded-lg bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-[11px]"
          >
            AI Portrait / Restore
          </button>
          <button
            onClick={handleDescribe}
            disabled={!activeDoc || isProcessingAi}
            className="py-1.5 px-2 rounded-lg bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-[11px]"
          >
            Describe &amp; Suggest
          </button>
          <button
            type="button"
            onClick={() => performAiVisionSubjectMask(instruction)}
            disabled={!activeDoc || isProcessingAi}
            data-testid="ai-vision-subject-mask-btn"
            className="col-span-2 py-1.5 px-2 rounded-lg bg-sky-500/15 border border-sky-400/30 hover:bg-sky-500/25 text-sky-400 font-medium text-[11px] disabled:opacity-40"
          >
            AI Vision Subject Mask
          </button>
        </div>

        {describeData && (
          <div className="p-2.5 rounded-lg bg-zinc-100 dark:bg-zinc-800/80 space-y-2">
            <div className="font-medium text-zinc-900 dark:text-zinc-100">{describeData.dominantMood}</div>
            <p className="text-[11px] text-zinc-600 dark:text-zinc-300">{describeData.description}</p>
            <p className="text-[11px] text-zinc-500">{describeData.lightingAssessment}</p>
            <div className="space-y-1">
              {describeData.suggestions.map((s) => (
                <button
                  key={s.title}
                  onClick={() => handleInstruction(s.instruction)}
                  className="w-full text-left px-2 py-1.5 rounded bg-white dark:bg-zinc-900 hover:border-sky-400 border border-transparent text-[11px]"
                >
                  <span className="font-medium text-sky-400">{s.title}: </span>
                  <span className="text-zinc-500">{s.instruction}</span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* AI Editing Assistant Chat */}
      <div className="space-y-2 pt-2 border-t border-zinc-200 dark:border-zinc-800">
        <div className="font-semibold text-zinc-900 dark:text-zinc-100">AI Editing Assistant</div>
        {chatHistory.length > 0 && (
          <div className="space-y-1.5 max-h-40 overflow-y-auto p-2 rounded-lg bg-zinc-100 dark:bg-zinc-800/50">
            {chatHistory.map((m, idx) => (
              <div
                key={idx}
                className={`p-2 rounded-md text-[11px] ${
                  m.role === 'user'
                    ? 'bg-sky-500/15 text-zinc-900 dark:text-zinc-100 ml-4'
                    : 'bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 mr-4'
                }`}
              >
                {m.text}
              </div>
            ))}
          </div>
        )}
        <form onSubmit={handleChatSubmit} className="flex gap-1.5">
          <input
            type="text"
            value={chatInput}
            onChange={(e) => setChatInput(e.target.value)}
            placeholder="Ask how to improve this photo..."
            className="flex-1 px-2.5 py-1.5 rounded-lg bg-zinc-100 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-xs"
          />
          <button
            type="submit"
            disabled={isProcessingAi || !chatInput.trim()}
            className="p-2 rounded-lg bg-sky-500 text-white disabled:opacity-40"
          >
            <Send className="w-3.5 h-3.5" />
          </button>
        </form>
      </div>
    </div>
  );
});
