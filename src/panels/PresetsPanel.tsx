import React, { useMemo, useRef, useState } from 'react';
import { translate } from '../i18n/translations';
import {
  BookmarkPlus,
  Check,
  Copy,
  Download,
  Images,
  Pin,
  RotateCcw,
  Search,
  Sparkles,
  Star,
  Trash2,
  Upload,
  Wand2,
  X,
} from 'lucide-react';
import { useEditor } from '../state/EditorContext';
import { PRESET_CATEGORIES } from '../presets/library';
import { serializePresetPackage, triggerBlobDownload } from '../export/exporter';
import {
  createPmPackBundle,
  downloadPmPackBundle,
  parsePmPackBundle,
} from '../services/bundlePackager';
import { PresetCategory, PresetDefinition } from '../types/editor';

export const PresetsPanel: React.FC = React.memo(() => {
  const {
    allPresets,
    customPresets,
    favoritePresetIds,
    recentPresetIds,
    presetThumbnails,
    selectedPresetCategory,
    setSelectedPresetCategory,
    presetSearch,
    setPresetSearch,
    activeDoc,
    activePreset,
    applyPreset,
    setPresetIntensity,
    commitAdjustmentHistory,
    setIsPreviewDragging,
    resetAllEdits,
    toggleFavoritePreset,
    saveCustomPreset,
    duplicatePreset,
    renameCustomPreset,
    deleteCustomPreset,
    importPresetsJson,
    importCubeLut,
    exportCurrentCubeLut,
    restoreBuiltinPresets,
    recommendations,
    recommendationSummary,
    isRecommending,
    recommendPresetsForPhoto,
    runAutoEnhance,
    isProcessingAi,
    openBatchModal,
    showToast,
    language,
  } = useEditor();

  const [filterMode, setFilterMode] = useState<'library' | 'favorites' | 'recent' | 'mine'>('library');
  const [favoriteCategoryFilter, setFavoriteCategoryFilter] = useState<'All' | 'Cinematic' | 'Portrait' | 'Other'>('All');
  const [showSaveForm, setShowSaveForm] = useState(false);
  const [customName, setCustomName] = useState('');
  const [customDesc, setCustomDesc] = useState('');
  const [customCat, setCustomCat] = useState<PresetDefinition['category']>('My Presets');
  const [customCollection, setCustomCollection] = useState('Personal');
  const [useCloudRecommend, setUseCloudRecommend] = useState(false);
  const [renamingPresetId, setRenamingPresetId] = useState<string | null>(null);
  const [renamingValue, setRenamingValue] = useState('');
  const importInputRef = useRef<HTMLInputElement | null>(null);
  const lutInputRef = useRef<HTMLInputElement | null>(null);
  const packInputRef = useRef<HTMLInputElement | null>(null);

  const filteredPresets = useMemo(() => {
    let list = allPresets;
    if (filterMode === 'favorites') {
      list = favoritePresetIds
        .map((id) => allPresets.find((p) => p.id === id))
        .filter((p): p is PresetDefinition => Boolean(p));
      if (favoriteCategoryFilter === 'Cinematic') {
        list = list.filter((p) => p.category === 'Cinematic');
      } else if (favoriteCategoryFilter === 'Portrait') {
        list = list.filter((p) => p.category === 'Portrait');
      } else if (favoriteCategoryFilter === 'Other') {
        list = list.filter((p) => p.category !== 'Cinematic' && p.category !== 'Portrait');
      }
    } else if (filterMode === 'recent') {
      list = recentPresetIds
        .map((id) => allPresets.find((p) => p.id === id))
        .filter((p): p is PresetDefinition => Boolean(p));
    } else if (filterMode === 'mine') {
      list = customPresets;
    } else if (selectedPresetCategory !== 'All') {
      list = allPresets.filter((p) => p.category === selectedPresetCategory);
    }

    const q = presetSearch.trim().toLowerCase();
    if (q) {
      list = list.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.category.toLowerCase().includes(q) ||
          p.description.toLowerCase().includes(q) ||
          p.tags.some((t) => t.toLowerCase().includes(q))
      );
    }
    return list;
  }, [
    allPresets,
    customPresets,
    favoriteCategoryFilter,
    favoritePresetIds,
    filterMode,
    presetSearch,
    recentPresetIds,
    selectedPresetCategory,
  ]);

  const handleSavePreset = (e: React.FormEvent) => {
    e.preventDefault();
    saveCustomPreset(customName, customCat, customDesc, customCollection);
    setCustomName('');
    setCustomDesc('');
    setShowSaveForm(false);
    setFilterMode('mine');
  };

  const handleExportPresets = () => {
    const list = customPresets.length > 0 ? customPresets : allPresets.slice(0, 10);
    const json = serializePresetPackage(list);
    triggerBlobDownload(new Blob([json], { type: 'application/json' }), 'photo-master-presets.pmpreset');
    showToast(`Exported ${list.length} presets`);
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      importPresetsJson(text);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Invalid preset file');
    }
    e.target.value = '';
  };

  const handleImportCubeFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      importCubeLut(text, file.name);
      setFilterMode('mine');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Invalid .cube LUT file');
    }
    e.target.value = '';
  };

  return (
    <div className="ps-panel flex flex-col h-full overflow-hidden text-xs">
      {/* Signature Feature: Recommend a Preset for My Photo */}
      <div className="p-3 border-b border-zinc-200 dark:border-zinc-800 space-y-2.5 bg-zinc-50 dark:bg-zinc-900/50">
        <div className="flex items-center justify-between gap-2">
          <button
            onClick={() => recommendPresetsForPhoto(useCloudRecommend)}
            disabled={isRecommending || !activeDoc}
            className="flex-1 py-2 px-3 rounded-lg bg-sky-500 hover:bg-sky-400 text-white font-semibold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap disabled:opacity-50"
          >
            <Sparkles className="w-3.5 h-3.5" />
            {isRecommending ? 'Analyzing...' : 'Recommend a Preset for My Photo'}
          </button>
        </div>

        <label className="flex items-center justify-between text-[11px] text-zinc-500 cursor-pointer">
          <span>Offline instant analysis (toggle for Gemini Vision)</span>
          <input
            type="checkbox"
            checked={useCloudRecommend}
            onChange={(e) => setUseCloudRecommend(e.target.checked)}
            className="accent-sky-400"
          />
        </label>

        {recommendations.length > 0 && recommendationSummary && (
          <div className="space-y-1.5 pt-1">
            <div className="text-[11px] text-zinc-500 space-y-0.5">
              <div>
                <span className="font-semibold text-sky-400">{recommendationSummary.subject}</span>
                {' · '}
                <span>{recommendationSummary.summary}</span>
              </div>
              {(recommendationSummary.brightnessLabel || recommendationSummary.orientation) && (
                <div className="text-[10px] text-zinc-400 font-mono-nums">
                  {[
                    recommendationSummary.orientation,
                    recommendationSummary.brightnessLabel,
                    recommendationSummary.contrastLabel,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </div>
              )}
            </div>
            <div className="space-y-1">
              {recommendations.map((rec) => {
                const p = allPresets.find((item) => item.id === rec.presetId);
                if (!p) return null;
                const isActive = activeDoc?.activePresetId === p.id;
                return (
                  <button
                    key={p.id}
                    draggable
                    onDragStart={(e) => {
                      e.dataTransfer.setData('application/x-pm-preset', p.id);
                      e.dataTransfer.setData('text/plain', p.id);
                      e.dataTransfer.effectAllowed = 'copy';
                    }}
                    onClick={() => applyPreset(p.id, rec.suggestedIntensity)}
                    className={`w-full text-left p-2 rounded-lg border transition-colors flex items-center gap-2.5 ${
                      isActive
                        ? 'border-sky-400 bg-sky-500/10'
                        : 'border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 hover:border-zinc-400 dark:hover:border-zinc-700'
                    }`}
                  >
                    {presetThumbnails[p.id] && (
                      <img
                        src={presetThumbnails[p.id]}
                        alt={p.name}
                        className="w-10 h-10 rounded object-cover shrink-0"
                      />
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                        {p.name} <span className="text-zinc-500 font-normal">· {rec.suggestedIntensity}%</span>
                      </div>
                      <div className="text-[11px] text-zinc-500 line-clamp-1">{rec.reason}</div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* One-Tap Smart Auto Enhance Modes */}
        <div className="pt-1">
          <div className="flex items-center justify-between text-[11px] text-zinc-500 mb-1.5">
            <span className="font-medium flex items-center gap-1">
              <Wand2 className="w-3 h-3 text-sky-400" /> One-Tap Auto Enhance
            </span>
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            {(['natural', 'balanced', 'vibrant'] as const).map((mode) => (
              <button
                key={mode}
                onClick={() => runAutoEnhance(mode)}
                disabled={isProcessingAi || !activeDoc}
                className="py-1.5 rounded-md bg-white dark:bg-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-700 border border-zinc-200 dark:border-zinc-700 text-zinc-800 dark:text-zinc-200 font-medium capitalize transition-colors"
              >
                {mode}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Active Preset Intensity & Actions */}
      {activeDoc && (
        <div className="px-3 py-2.5 border-b border-zinc-200 dark:border-zinc-800 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="font-medium text-zinc-800 dark:text-zinc-200 truncate">
              {activePreset ? activePreset.name : 'No Preset Active'}
            </span>
            <div className="flex items-center gap-2 shrink-0">
              {activePreset && (
                <button
                  onClick={() => {
                    const wasPinned = favoritePresetIds.includes(activePreset.id);
                    toggleFavoritePreset(activePreset.id);
                    showToast(wasPinned ? `Unpinned "${activePreset.name}"` : `Pinned "${activePreset.name}" to Favorites`);
                  }}
                  title={favoritePresetIds.includes(activePreset.id) ? 'Unpin from Favorites' : 'Pin to Favorites'}
                  className={`p-1 rounded transition-colors ${
                    favoritePresetIds.includes(activePreset.id)
                      ? 'text-sky-400 bg-sky-500/10'
                      : 'text-zinc-400 hover:text-sky-400'
                  }`}
                >
                  <Star className="w-3.5 h-3.5" fill={favoritePresetIds.includes(activePreset.id) ? 'currentColor' : 'none'} />
                </button>
              )}
              <span className="font-mono-nums text-sky-400 font-semibold">
                {activeDoc.presetIntensity}%
              </span>
            </div>
          </div>
          <input
            type="range"
            aria-label="Preset Intensity"
            min={0}
            max={100}
            value={activeDoc.presetIntensity}
            onPointerDown={() => setIsPreviewDragging(true)}
            onChange={(e) => setPresetIntensity(Number(e.target.value))}
            onPointerUp={() => {
              setIsPreviewDragging(false);
              commitAdjustmentHistory('Adjust Preset Intensity');
            }}
            disabled={!activePreset}
            className="w-full studio-slider disabled:opacity-40"
          />
          <div className="flex items-center justify-between gap-1.5 pt-0.5 flex-wrap">
            <button
              onClick={resetAllEdits}
              className="px-2 py-1 rounded bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-300 flex items-center gap-1"
            >
              <RotateCcw className="w-3 h-3" /> Reset
            </button>
            <button
              onClick={() => setShowSaveForm((v) => !v)}
              className="px-2 py-1 rounded bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-300 flex items-center gap-1"
            >
              <BookmarkPlus className="w-3 h-3" /> Save Preset
            </button>
            {activePreset && (
              <button
                onClick={() => duplicatePreset(activePreset.id)}
                className="px-2 py-1 rounded bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-300 flex items-center gap-1"
              >
                <Copy className="w-3 h-3" /> Copy
              </button>
            )}
            <button
              onClick={() => openBatchModal()}
              title="Apply preset or AI auto-enhance to multiple Gallery photos"
              className="px-2 py-1 rounded bg-sky-500/15 hover:bg-sky-500/25 text-sky-600 dark:text-sky-400 font-medium flex items-center gap-1"
            >
              <Images className="w-3 h-3" /> Batch
            </button>
          </div>

          {showSaveForm && (
            <form onSubmit={handleSavePreset} className="p-2.5 rounded-lg bg-zinc-100 dark:bg-zinc-800/80 space-y-2">
              <input
                type="text"
                required
                placeholder="Preset name..."
                value={customName}
                onChange={(e) => setCustomName(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-700 text-xs"
              />
              <input
                type="text"
                placeholder="Short description..."
                value={customDesc}
                onChange={(e) => setCustomDesc(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-700 text-xs"
              />
              <div className="grid grid-cols-2 gap-1.5">
                <select
                  value={customCat}
                  onChange={(e) => setCustomCat(e.target.value as PresetDefinition['category'])}
                  className="px-2 py-1.5 rounded bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-700 text-xs"
                >
                  <option value="My Presets">My Presets</option>
                  {PRESET_CATEGORIES.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
                <input
                  type="text"
                  placeholder="Collection"
                  value={customCollection}
                  onChange={(e) => setCustomCollection(e.target.value)}
                  className="px-2 py-1.5 rounded bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-700 text-xs"
                />
              </div>
              <button
                type="submit"
                className="w-full py-1.5 rounded bg-sky-500 text-white font-semibold"
              >
                Save to My Presets
              </button>
            </form>
          )}
        </div>
      )}

      {/* Search & Library Filter Tabs */}
      <div className="p-3 border-b border-zinc-200 dark:border-zinc-800 space-y-2">
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={presetSearch}
            onChange={(e) => setPresetSearch(e.target.value)}
            placeholder={translate(language, 'panel.presetsSearch')}
            className="w-full pl-8 pr-2.5 py-1.5 rounded-lg bg-zinc-100 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-xs focus:outline-none focus:border-sky-400"
          />
        </div>

        <div className="grid grid-cols-4 gap-1 p-0.5 rounded-lg bg-zinc-100 dark:bg-zinc-800">
          {([
            ['library', 'Library'],
            ['favorites', `Favorites (${favoritePresetIds.length})`],
            ['recent', 'Recent'],
            ['mine', 'Custom'],
          ] as const).map(([key, label]) => (
            <button
              key={key}
              onClick={() => setFilterMode(key)}
              className={`py-1 px-1 rounded-md text-[11px] font-medium transition-colors truncate ${
                filterMode === key
                  ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 shadow-sm'
                  : 'text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {filterMode === 'library' && (
          <select
            value={selectedPresetCategory}
            onChange={(e) => setSelectedPresetCategory(e.target.value as PresetCategory)}
            className="w-full px-2.5 py-1.5 rounded-lg bg-zinc-100 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-xs"
          >
            <option value="All">All Categories ({allPresets.length})</option>
            {PRESET_CATEGORIES.map((c) => {
              const count = allPresets.filter((p) => p.category === c).length;
              return (
                <option key={c} value={c}>
                  {c} ({count})
                </option>
              );
            })}
          </select>
        )}

        {filterMode === 'favorites' && (
          <div className="flex items-center justify-between gap-1">
            {(['All', 'Cinematic', 'Portrait', 'Other'] as const).map((sub) => (
              <button
                key={sub}
                onClick={() => setFavoriteCategoryFilter(sub)}
                className={`flex-1 py-1 rounded-md text-[11px] font-medium transition-colors ${
                  favoriteCategoryFilter === sub
                    ? 'bg-sky-500 text-white font-semibold'
                    : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200'
                }`}
              >
                {sub}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Preset Grid (accepts .pmpreset / .cube drops & supports dragging presets onto Canvas) */}
      <div
        onDragOver={(e) => {
          if (e.dataTransfer.types.includes('Files')) e.preventDefault();
        }}
        onDrop={async (e) => {
          const files = Array.from(e.dataTransfer.files ?? []);
          if (files.length === 0) return;
          e.preventDefault();
          for (const f of files) {
            try {
              const text = await f.text();
              if (/\.cube$/i.test(f.name)) {
                importCubeLut(text, f.name);
                setFilterMode('mine');
              } else {
                importPresetsJson(text);
              }
            } catch (err) {
              showToast(err instanceof Error ? err.message : 'Invalid preset or LUT file');
            }
          }
        }}
        className="flex-1 overflow-y-auto p-3 space-y-2"
      >
        {filteredPresets.length === 0 ? (
          <div className="text-center py-6 px-3 space-y-3 text-zinc-500">
            <div>
              {filterMode === 'favorites'
                ? 'No pinned favorites in this group yet. Pin your go-to Cinematic or Portrait looks for instant access.'
                : 'No presets match your filter.'}
            </div>
            {filterMode === 'favorites' && (
              <div className="flex flex-wrap justify-center gap-1.5 pt-1">
                {['cinema-teal-orange', 'cinema-hollywood', 'portrait-natural', 'portrait-soft-glow']
                  .map((id) => allPresets.find((p) => p.id === id))
                  .filter((p): p is PresetDefinition => Boolean(p))
                  .map((p) => (
                    <button
                      key={p.id}
                      onClick={() => toggleFavoritePreset(p.id)}
                      className="px-2.5 py-1 rounded-lg bg-zinc-100 dark:bg-zinc-800 hover:bg-sky-500 hover:text-white text-[11px] font-medium flex items-center gap-1 transition-colors"
                    >
                      <Pin className="w-3 h-3" /> Pin {p.name}
                    </button>
                  ))}
              </div>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2">
            {filteredPresets.map((preset) => {
              const isActive = activeDoc?.activePresetId === preset.id;
              const isFav = favoritePresetIds.includes(preset.id);
              const thumb = presetThumbnails[preset.id];
              return (
                <div
                  key={preset.id}
                  draggable
                  onDragStart={(e) => {
                    e.dataTransfer.setData('application/x-pm-preset', preset.id);
                    e.dataTransfer.setData('text/plain', preset.id);
                    e.dataTransfer.effectAllowed = 'copy';
                  }}
                  onClick={() => applyPreset(preset.id, 100)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') applyPreset(preset.id, 100);
                  }}
                  title="Click or drag onto Canvas to apply preset"
                  className={`group rounded-xl overflow-hidden border text-left cursor-pointer transition-colors ${
                    isActive
                      ? 'border-sky-400 bg-sky-500/10'
                      : 'border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 hover:border-zinc-400 dark:hover:border-zinc-700'
                  }`}
                >
                  <div className="relative aspect-[16/10] bg-zinc-200 dark:bg-zinc-800 overflow-hidden">
                    {thumb ? (
                      <img
                        src={thumb}
                        alt={preset.name}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-[10px] text-zinc-500">
                        Preview
                      </div>
                    )}
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        const wasFav = isFav;
                        toggleFavoritePreset(preset.id);
                        showToast(wasFav ? `Unpinned "${preset.name}"` : `Pinned "${preset.name}" to Favorites`);
                      }}
                      title={isFav ? 'Unpin from Favorites' : 'Pin to Favorites'}
                      className={`absolute top-1.5 right-1.5 p-1 rounded-md backdrop-blur-sm transition-all ${
                        isFav
                          ? 'bg-zinc-950/75 text-sky-400 opacity-100'
                          : 'bg-zinc-950/45 text-zinc-200 opacity-70 sm:opacity-0 group-hover:opacity-100'
                      }`}
                    >
                      <Star className="w-3 h-3" fill={isFav ? 'currentColor' : 'none'} />
                    </button>
                  </div>
                  <div className="p-2">
                    <div className="flex items-center justify-between gap-1">
                      {renamingPresetId === preset.id ? (
                        <div
                          className="flex items-center gap-1 flex-1 min-w-0"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <input
                            type="text"
                            autoFocus
                            value={renamingValue}
                            aria-label={`Rename ${preset.name}`}
                            onChange={(e) => setRenamingValue(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' && renamingValue.trim()) {
                                renameCustomPreset(preset.id, renamingValue.trim());
                                setRenamingPresetId(null);
                              } else if (e.key === 'Escape') {
                                setRenamingPresetId(null);
                              }
                            }}
                            className="flex-1 min-w-0 px-1 py-0.5 text-[11px] rounded border border-sky-500 bg-zinc-900 text-zinc-100 focus:outline-none"
                          />
                          <button
                            type="button"
                            aria-label="Save preset name"
                            onClick={() => {
                              if (renamingValue.trim()) {
                                renameCustomPreset(preset.id, renamingValue.trim());
                              }
                              setRenamingPresetId(null);
                            }}
                            className="text-emerald-400 hover:text-emerald-300"
                          >
                            <Check className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            aria-label="Cancel preset rename"
                            onClick={() => setRenamingPresetId(null)}
                            className="text-zinc-400 hover:text-zinc-200"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      ) : (
                        <>
                          <span className="font-semibold text-[11px] text-zinc-900 dark:text-zinc-100 truncate">
                            {preset.name}
                          </span>
                          {preset.isCustom && (
                            <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                              <button
                                type="button"
                                onClick={() => {
                                  setRenamingPresetId(preset.id);
                                  setRenamingValue(preset.name);
                                }}
                                className="text-[10px] text-zinc-400 hover:text-zinc-200"
                                title="Rename preset"
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                onClick={() => deleteCustomPreset(preset.id)}
                                className="text-zinc-400 hover:text-rose-400"
                                title="Delete preset"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            </div>
                          )}
                        </>
                      )}
                    </div>
                    <p className="text-[10px] text-zinc-500 line-clamp-1 mt-0.5">{preset.description}</p>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Footer Preset & 3D LUT Library Management */}
      <div className="px-3 py-2 border-t border-zinc-200 dark:border-zinc-800 space-y-1.5 text-[11px] text-zinc-500">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => importInputRef.current?.click()}
              className="hover:text-zinc-900 dark:hover:text-zinc-200 flex items-center gap-1"
            >
              <Upload className="w-3 h-3" /> Import
            </button>
            <button
              type="button"
              onClick={handleExportPresets}
              className="hover:text-zinc-900 dark:hover:text-zinc-200 flex items-center gap-1"
            >
              <Download className="w-3 h-3" /> Export
            </button>
          </div>
          <button
            type="button"
            onClick={restoreBuiltinPresets}
            className="hover:text-sky-400"
          >
            Restore Library
          </button>
        </div>

        <div className="flex items-center justify-between gap-2 pt-1 border-t border-zinc-200/70 dark:border-zinc-800/70">
          <button
            type="button"
            onClick={() => lutInputRef.current?.click()}
            className="hover:text-sky-400 flex items-center gap-1 font-medium"
            title="Import an Adobe/DaVinci .cube 3D LUT as an interactive preset"
          >
            <Upload className="w-3 h-3" /> Import .cube LUT
          </button>
          <button
            type="button"
            onClick={exportCurrentCubeLut}
            disabled={!activeDoc}
            className="hover:text-sky-400 flex items-center gap-1 font-medium disabled:opacity-45"
            title="Export the current color grade as a universal 17x17x17 .cube 3D LUT"
          >
            <Download className="w-3 h-3" /> Export .cube LUT
          </button>
        </div>

        <div className="flex items-center justify-between gap-2 pt-1 border-t border-zinc-200/70 dark:border-zinc-800/70">
          <button
            type="button"
            onClick={() => packInputRef.current?.click()}
            className="hover:text-violet-400 flex items-center gap-1 font-medium"
            title="Import an offline .pmpack studio bundle"
          >
            <Upload className="w-3 h-3" /> Import .pmpack
          </button>
          <button
            type="button"
            onClick={() => {
              const bundle = createPmPackBundle({
                name: 'my-presets-pack',
                customPresets: customPresets as unknown as Array<Record<string, unknown>>,
              });
              downloadPmPackBundle(bundle);
              showToast(`Exported ${customPresets.length} custom preset(s) to .pmpack`);
            }}
            className="hover:text-emerald-400 flex items-center gap-1 font-medium"
            title="Export custom presets as a portable offline .pmpack bundle"
          >
            <Download className="w-3 h-3" /> Export .pmpack
          </button>
        </div>

        <input
          ref={packInputRef}
          type="file"
          accept=".pmpack,.json"
          className="hidden"
          onChange={async (e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (!f) return;
            try {
              const pack = parsePmPackBundle(await f.text());
              if (pack.customPresets.length > 0) {
                importPresetsJson(
                  JSON.stringify({ version: 1, presets: pack.customPresets })
                );
              }
              showToast(
                `Imported .pmpack "${pack.name}" (${pack.customPresets.length} presets)`
              );
            } catch (err) {
              showToast(err instanceof Error ? err.message : 'Invalid .pmpack bundle');
            }
          }}
        />

        <input
          ref={importInputRef}
          type="file"
          accept=".pmpreset,.json"
          onChange={handleImportFile}
          className="hidden"
        />
        <input
          ref={lutInputRef}
          type="file"
          accept=".cube"
          onChange={handleImportCubeFile}
          className="hidden"
        />
      </div>
    </div>
  );
});
