import { useModalEscape } from '../hooks/useModalEscape';
import { useAccessibleDialog } from '../hooks/useAccessibleDialog';
import React, { useMemo, useRef, useState } from 'react';
import {
  Cpu,
  Download,
  Globe,
  Keyboard,
  Laptop,
  LayoutGrid,
  Monitor,
  Moon,
  Package,
  PenTool,
  Plus,
  RefreshCw,
  Settings,
  Smartphone,
  Sparkles,
  Sun,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useEditor } from '../state/EditorContext';
import { RecoveryBackupsSection } from './RecoveryBackupsSection';
import {
  AppLanguage,
  PressureCurveMode,
  ThemeMode,
  WorkspacePlatformMode,
} from '../types/editor';
import { LANGUAGE_OPTIONS, translate } from '../i18n/translations';
import { detectGpuCapabilities } from '../preset-engine/webglEngine';
import {
  GpuComputeCapabilities,
  isWebGpuPreferred,
  probeGpuComputeCapabilities,
  setWebGpuPreferred,
} from '../preset-engine/webgpuEngine';
import { triggerBlobDownload } from '../export/exporter';
import { getBinaryHistoryStats } from '../services/binaryHistoryStore';
import { getCompositorWorkerStats } from '../layers/compositorWorkerClient';
import { BenchmarkReport, runStudioPerfBenchmark } from '../services/perfBenchmark';
import {
  downloadStudioToolkitPack,
  importStudioToolkitPackJson,
} from '../services/studioToolkitPack';
import {
  BUILTIN_WORKSPACE_PROFILES,
  WorkspaceProfile,
  deleteCustomWorkspaceProfile,
  loadCustomWorkspaceProfiles,
  saveCustomWorkspaceProfile,
} from '../services/workspaceProfilesStore';
import { PWAInstallButton } from './PWAPrompts';

export const SettingsModal: React.FC = () => {
  const {
    settingsModalOpen,
    setSettingsModalOpen,
    theme,
    resolvedTheme,
    systemPrefersDark,
    setThemeMode,
    platformMode,
    setPlatformMode,
    showLeftToolbar,
    setShowLeftToolbar,
    showBottomFilmstrip,
    setShowBottomFilmstrip,
    rightPanelTab,
    setRightPanelTab,
    setShortcutsModalOpen,
    language,
    setLanguage,
    gpuAccelerationEnabled,
    setGpuAccelerationEnabled,
    pressureCurve,
    setPressureCurve,
    exportWorkspaceSync,
    importWorkspaceSync,
    showToast,
  } = useEditor();
  useModalEscape(settingsModalOpen, () => setSettingsModalOpen(false));
  const dialogRef = useAccessibleDialog<HTMLDivElement>(settingsModalOpen);


  const syncImportRef = useRef<HTMLInputElement | null>(null);
  const toolkitImportRef = useRef<HTMLInputElement | null>(null);
  const [customProfiles, setCustomProfiles] = useState<WorkspaceProfile[]>(() => loadCustomWorkspaceProfiles());
  const [newProfileName, setNewProfileName] = useState('');

  const applyWorkspaceProfile = (profile: WorkspaceProfile) => {
    setPlatformMode(profile.platformMode);
    setShowLeftToolbar(profile.showLeftToolbar);
    setShowBottomFilmstrip(profile.showBottomFilmstrip);
    setRightPanelTab(profile.rightPanelTab);
    if (profile.visionMode) {
      window.dispatchEvent(new CustomEvent('photomaster-set-vision-sim', { detail: profile.visionMode }));
    }
    if (profile.safeZoneId) {
      window.dispatchEvent(new CustomEvent('photomaster-set-safe-zone', { detail: profile.safeZoneId }));
    }
    showToast(`Applied workspace profile "${profile.name}"`);
  };

  const handleSaveCurrentProfile = (e: React.FormEvent) => {
    e.preventDefault();
    const label = newProfileName.trim();
    if (!label) return;
    const res = saveCustomWorkspaceProfile({
      name: label,
      description: `${platformMode} · ${rightPanelTab}`,
      platformMode,
      showLeftToolbar,
      showBottomFilmstrip,
      rightPanelTab,
    });
    setCustomProfiles(res.list);
    setNewProfileName('');
    if (res.saved) {
      showToast(`Saved workspace profile "${res.saved.name}"`);
    }
  };
  const gpuInfo = useMemo(() => detectGpuCapabilities(), [settingsModalOpen]);
  const [webGpuEnabled, setWebGpuEnabled] = React.useState<boolean>(() => isWebGpuPreferred());
  const [webGpuCaps, setWebGpuCaps] = React.useState<GpuComputeCapabilities | null>(null);

  React.useEffect(() => {
    if (!settingsModalOpen) return;
    let cancelled = false;
    void probeGpuComputeCapabilities().then((caps) => {
      if (!cancelled) setWebGpuCaps(caps);
    });
    return () => {
      cancelled = true;
    };
  }, [settingsModalOpen, webGpuEnabled]);

  if (!settingsModalOpen) return null;

  const isSystemTheme = theme === 'system';

  const handleExportSync = () => {
    const json = exportWorkspaceSync();
    const blob = new Blob([json], { type: 'application/json' });
    triggerBlobDownload(blob, `photomaster-sync-${new Date().toISOString().slice(0, 10)}.pmsync`);
    showToast('Exported portable .pmsync workspace backup');
  };

  const handleImportSync = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      importWorkspaceSync(text);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Invalid .pmsync file');
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-label={translate(language, 'settings.title')}
      onClick={() => setSettingsModalOpen(false)}
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 shadow-2xl overflow-hidden text-zinc-900 dark:text-zinc-100 flex flex-col max-h-[90vh] studio-modal-enter"
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-sky-500/15 text-sky-500 flex items-center justify-center">
              <Settings className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-display font-semibold">{translate(language, 'settings.title')}</h2>
              <p className="text-xs text-zinc-500">
                Performance, language, stylus response & cross-device sync
              </p>
            </div>
          </div>
          <button
            onClick={() => setSettingsModalOpen(false)}
            className="p-1.5 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-500"
            aria-label="Close settings"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-5 text-xs overflow-y-auto flex-1">
          {/* Appearance & System Theme */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <div className="font-semibold text-sm">Appearance</div>
                <div className="text-[11px] text-zinc-500">
                  Active look:{' '}
                  <span className="text-sky-500 font-medium capitalize">{resolvedTheme}</span>
                  {isSystemTheme && ` (OS prefers ${systemPrefersDark ? 'Dark' : 'Light'})`}
                </div>
              </div>
            </div>

            <label className="flex items-center justify-between gap-3 p-3 rounded-xl bg-zinc-50 dark:bg-zinc-800/50 border border-zinc-200 dark:border-zinc-800 cursor-pointer">
              <div className="flex items-center gap-2.5">
                <Laptop className="w-4 h-4 text-sky-500 shrink-0" />
                <div>
                  <div className="font-semibold">System Theme</div>
                  <div className="text-[11px] text-zinc-500">
                    Automatically match your device Light or Dark mode
                  </div>
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={isSystemTheme}
                onClick={() => setThemeMode(isSystemTheme ? resolvedTheme : 'system')}
                className={`w-10 h-5 rounded-full transition-colors p-0.5 shrink-0 ${
                  isSystemTheme ? 'bg-sky-500' : 'bg-zinc-300 dark:bg-zinc-700'
                }`}
              >
                <span
                  className={`block w-4 h-4 rounded-full bg-white shadow transition-transform ${
                    isSystemTheme ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </label>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {(
                [
                  { id: 'light', label: 'Light Pro', icon: <Sun className="w-4 h-4" /> },
                  { id: 'dark', label: 'Dark Pro', icon: <Moon className="w-4 h-4" /> },
                  { id: 'midnight', label: 'CAD Blueprint', icon: <Sparkles className="w-4 h-4 text-sky-400" /> },
                  { id: 'system', label: 'System Default', icon: <Laptop className="w-4 h-4" /> },
                ] as Array<{ id: ThemeMode; label: string; icon: React.ReactNode }>
              ).map((opt) => {
                const active = theme === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setThemeMode(opt.id)}
                    className={`py-2.5 px-2 rounded-md border flex flex-col items-center gap-1.5 font-medium transition-colors ${
                      active
                        ? opt.id === 'midnight'
                          ? 'border-sky-400 bg-sky-500/18 text-sky-300 font-semibold'
                          : 'border-sky-500 bg-sky-500/12 text-sky-500 font-semibold'
                        : 'border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950/40 text-zinc-600 dark:text-zinc-300 hover:border-zinc-400'
                    }`}
                  >
                    {opt.icon}
                    <span className="text-[11px]">{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Language & RTL */}
          <div className="pt-4 border-t border-zinc-200 dark:border-zinc-800 space-y-2.5">
            <div className="flex items-center gap-2 font-semibold text-sm">
              <Globe className="w-4 h-4 text-sky-500" />
              <span>Studio Language & Script Direction</span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {LANGUAGE_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setLanguage(opt.id as AppLanguage)}
                  className={`py-2 px-2.5 rounded-xl border flex items-center justify-between font-medium ${
                    language === opt.id
                      ? 'border-sky-500 bg-sky-500/12 text-sky-500 font-semibold'
                      : 'border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300 hover:border-zinc-400'
                  }`}
                >
                  <span>{opt.nativeLabel}</span>
                  <span className="text-[10px] uppercase text-zinc-400">{opt.dir}</span>
                </button>
              ))}
            </div>
          </div>

          {/* GPU Acceleration & Stylus Curve */}
          <div className="pt-4 border-t border-zinc-200 dark:border-zinc-800 space-y-3">
            <div className="flex items-center gap-2 font-semibold text-sm">
              <Cpu className="w-4 h-4 text-sky-500" />
              <span>Graphics & Stylus Engine</span>
            </div>
            <label className="flex items-center justify-between gap-3 p-3 rounded-xl bg-zinc-50 dark:bg-zinc-800/50 border border-zinc-200 dark:border-zinc-800 cursor-pointer">
              <div>
                <div className="font-semibold">WebGL2 GPU Shader Pipeline</div>
                <div className="text-[11px] text-zinc-500 truncate max-w-[300px]">
                  {gpuInfo.webgl2Supported
                    ? `Active: ${gpuInfo.rendererLabel} (Max ${gpuInfo.maxTextureSize}px)`
                    : 'CPU 16-bit precision fallback active'}
                </div>
              </div>
              <input
                type="checkbox"
                aria-label="WebGL2 GPU Shader Pipeline"
                checked={gpuAccelerationEnabled}
                onChange={(e) => setGpuAccelerationEnabled(e.target.checked)}
                className="accent-sky-500 w-4 h-4"
              />
            </label>

            <label className="flex items-center justify-between gap-3 p-3 rounded-xl bg-zinc-50 dark:bg-zinc-800/50 border border-zinc-200 dark:border-zinc-800 cursor-pointer">
              <div>
                <div className="font-semibold">WebGPU Compute Shaders (WGSL)</div>
                <div className="text-[11px] text-zinc-500 truncate max-w-[300px]">
                  {webGpuCaps?.hasWebGpu
                    ? `Active: ${webGpuCaps.adapterName} (${webGpuCaps.maxStorageBufferMb} MB storage)`
                    : 'Auto-fallback active (WebGL2 / Worker CPU)'}
                </div>
              </div>
              <input
                type="checkbox"
                aria-label="WebGPU Compute Shaders"
                checked={webGpuEnabled}
                onChange={(e) => {
                  const next = e.target.checked;
                  setWebGpuPreferred(next);
                  setWebGpuEnabled(next);
                }}
                className="accent-sky-500 w-4 h-4"
              />
            </label>

            <div>
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-zinc-500 mb-1.5">
                <PenTool className="w-3.5 h-3.5" />
                <span>Apple Pencil / Wacom Stylus Pressure Curve</span>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    ['linear', 'Linear (1:1)'],
                    ['soft', 'Soft (Light)'],
                    ['firm', 'Firm (Heavy)'],
                  ] as Array<[PressureCurveMode, string]>
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setPressureCurve(id)}
                    className={`py-1.5 px-2 rounded-lg border font-medium ${
                      pressureCurve === id
                        ? 'border-sky-500 bg-sky-500/12 text-sky-500 font-semibold'
                        : 'border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Workspace Mode */}
          <div className="pt-4 border-t border-zinc-200 dark:border-zinc-800 space-y-2.5">
            <div className="font-semibold text-sm">Interface Layout</div>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: 'auto', label: 'Auto', icon: <Laptop className="w-3.5 h-3.5" /> },
                  { id: 'desktop', label: 'Desktop', icon: <Monitor className="w-3.5 h-3.5" /> },
                  { id: 'android', label: 'Mobile', icon: <Smartphone className="w-3.5 h-3.5" /> },
                ] as Array<{ id: WorkspacePlatformMode; label: string; icon: React.ReactNode }>
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setPlatformMode(m.id)}
                  className={`py-2 px-2 rounded-xl border flex items-center justify-center gap-1.5 font-medium transition-colors ${
                    platformMode === m.id
                      ? 'border-sky-500 bg-sky-500/12 text-sky-500 font-semibold'
                      : 'border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300 hover:border-zinc-400'
                  }`}
                >
                  {m.icon}
                  <span>{m.label}</span>
                </button>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-2 pt-1">
              <label className="flex items-center justify-between p-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-800/40 border border-zinc-200 dark:border-zinc-800 cursor-pointer">
                <span>Left Toolbar</span>
                <input
                  type="checkbox"
                  checked={showLeftToolbar}
                  onChange={(e) => setShowLeftToolbar(e.target.checked)}
                  className="accent-sky-500"
                />
              </label>
              <label className="flex items-center justify-between p-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-800/40 border border-zinc-200 dark:border-zinc-800 cursor-pointer">
                <span>Preset Strip</span>
                <input
                  type="checkbox"
                  checked={showBottomFilmstrip}
                  onChange={(e) => setShowBottomFilmstrip(e.target.checked)}
                  className="accent-sky-500"
                />
              </label>
            </div>
          </div>

          {/* Cross-Device Portable Workspace Sync */}
          <div className="pt-4 border-t border-zinc-200 dark:border-zinc-800 space-y-2.5">
            <div className="flex items-center gap-2 font-semibold text-sm">
              <RefreshCw className="w-4 h-4 text-sky-500" />
              <span>Cross-Device Workspace Sync (.pmsync)</span>
            </div>
            <p className="text-[11px] text-zinc-500">
              Move custom presets, .abr brushes, macros, settings & saved projects between Windows, macOS, and Android.
            </p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={handleExportSync}
                className="py-2 px-3 rounded-xl bg-zinc-100 dark:bg-zinc-800 hover:bg-sky-500 hover:text-zinc-950 font-medium flex items-center justify-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" /> Export .pmsync
              </button>
              <button
                type="button"
                onClick={() => syncImportRef.current?.click()}
                className="py-2 px-3 rounded-xl bg-zinc-100 dark:bg-zinc-800 hover:bg-sky-500 hover:text-zinc-950 font-medium flex items-center justify-center gap-1.5"
              >
                <Upload className="w-3.5 h-3.5" /> Import .pmsync
              </button>
              <input
                ref={syncImportRef}
                type="file"
                accept=".pmsync,.json"
                onChange={handleImportSync}
                className="hidden"
              />
            </div>
          </div>

          {/* Named Workspace Profiles (Offline Local Layouts) */}
          <div className="pt-4 border-t border-zinc-200 dark:border-zinc-800 space-y-2.5">
            <div className="flex items-center gap-2 font-semibold text-sm">
              <LayoutGrid className="w-4 h-4 text-sky-500" />
              <span>{translate(language, 'profiles.title')}</span>
            </div>
            <p className="text-[11px] text-zinc-500">
              {translate(language, 'profiles.description')}
            </p>
            <div className="grid grid-cols-2 gap-1.5">
              {[...BUILTIN_WORKSPACE_PROFILES, ...customProfiles].map((profile) => (
                <div
                  key={profile.id}
                  className="flex items-center gap-1 rounded-xl bg-zinc-100 dark:bg-zinc-800/80 border border-transparent hover:border-sky-500/60 pr-1"
                >
                  <button
                    type="button"
                    onClick={() => applyWorkspaceProfile(profile)}
                    className="flex-1 min-w-0 text-left px-2.5 py-2"
                  >
                    <div className="text-xs font-semibold truncate">{profile.name}</div>
                    <div className="text-[10px] text-zinc-500 truncate">{profile.description}</div>
                  </button>
                  {!profile.builtin && (
                    <button
                      type="button"
                      aria-label={`Delete workspace profile ${profile.name}`}
                      onClick={() => setCustomProfiles(deleteCustomWorkspaceProfile(profile.id))}
                      className="p-1.5 rounded-lg text-zinc-400 hover:text-rose-400 hover:bg-zinc-900/20 shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>
            <form onSubmit={handleSaveCurrentProfile} className="flex items-center gap-1.5">
              <input
                type="text"
                value={newProfileName}
                onChange={(e) => setNewProfileName(e.target.value)}
                placeholder={translate(language, 'profiles.savePlaceholder')}
                aria-label="New workspace profile name"
                className="flex-1 px-2.5 py-1.5 rounded-lg bg-zinc-100 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-xs focus:outline-none focus:border-sky-500"
              />
              <button
                type="submit"
                disabled={!newProfileName.trim()}
                className="px-2.5 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 disabled:opacity-40 text-white text-xs font-medium inline-flex items-center gap-1 shrink-0"
              >
                <Plus className="w-3.5 h-3.5" /> Save
              </button>
            </form>
          </div>

          {/* Portable Studio Toolkit Pack (.json) */}
          <div className="pt-4 border-t border-zinc-200 dark:border-zinc-800 space-y-2.5">
            <div className="flex items-center gap-2 font-semibold text-sm">
              <Package className="w-4 h-4 text-sky-500" />
              <span>Portable Studio Toolkit Pack (.json)</span>
            </div>
            <p className="text-[11px] text-zinc-500">
              Share or back up custom swatches, export presets, typography styles, and workspace profiles in a single offline .json file.
            </p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  downloadStudioToolkitPack();
                  showToast('Exported Studio Toolkit Pack (.json)');
                }}
                className="py-2 px-3 rounded-xl bg-zinc-100 dark:bg-zinc-800 hover:bg-sky-500 hover:text-zinc-950 font-medium flex items-center justify-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" /> Export Toolkit .json
              </button>
              <button
                type="button"
                onClick={() => toolkitImportRef.current?.click()}
                className="py-2 px-3 rounded-xl bg-zinc-100 dark:bg-zinc-800 hover:bg-sky-500 hover:text-zinc-950 font-medium flex items-center justify-center gap-1.5"
              >
                <Upload className="w-3.5 h-3.5" /> Import Toolkit .json
              </button>
              <input
                ref={toolkitImportRef}
                type="file"
                accept=".json"
                aria-label="Import Studio Toolkit Pack JSON"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  if (!file) return;
                  const text = await file.text();
                  const res = importStudioToolkitPackJson(text);
                  if (!res.ok) {
                    showToast(res.error ?? 'Failed to import toolkit pack');
                    return;
                  }
                  setCustomProfiles(loadCustomWorkspaceProfiles());
                  showToast(
                    `Imported ${res.importedSwatches} swatches, ${res.importedExportPresets} export presets, ${res.importedTextStyles} text styles, ${res.importedWorkspaceProfiles ?? 0} profiles`
                  );
                }}
                className="hidden"
              />
            </div>
          </div>

          {/* Diagnostics & Performance Benchmark */}
          <DiagnosticsBenchmarkSection />

          {/* Footer Quick Action */}
          <div className="pt-3 border-t border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
            <button
              type="button"
              onClick={() => {
                setSettingsModalOpen(false);
                setShortcutsModalOpen(true);
              }}
              className="text-zinc-500 hover:text-sky-500 flex items-center gap-1.5 font-medium"
            >
              <Keyboard className="w-3.5 h-3.5" /> View Keyboard Shortcuts (?)
            </button>
            <div className="flex items-center gap-2">
              <PWAInstallButton />
              <button
                type="button"
                onClick={() => setSettingsModalOpen(false)}
                className="px-4 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white font-semibold"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

const DiagnosticsBenchmarkSection: React.FC = () => {
  const { restoreRecoveryCheckpoint, language } = useEditor();
  const [report, setReport] = React.useState<BenchmarkReport | null>(null);
  const workerStats = getCompositorWorkerStats();
  const binStats = getBinaryHistoryStats();

  return (
    <div className="pt-4 border-t border-zinc-200 dark:border-zinc-800 space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 font-semibold text-sm">
          <Cpu className="w-4 h-4 text-sky-500" />
          <span>Engine Diagnostics & Benchmark</span>
        </div>
        <button
          type="button"
          onClick={() => setReport(runStudioPerfBenchmark(256, 256))}
          className="px-2.5 py-1 rounded-lg bg-sky-500/15 hover:bg-sky-500/25 text-sky-500 text-[11px] font-semibold"
        >
          Run Benchmark
        </button>
      </div>
      <div className="grid grid-cols-3 gap-2 text-[10px]">
        <div className="p-2 rounded-lg bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
          <div className="text-zinc-500">Offscreen Worker</div>
          <div className="font-semibold text-zinc-900 dark:text-zinc-100">
            {workerStats.offscreenSupported ? 'Supported' : 'CPU Fallback'}
          </div>
        </div>
        <div className="p-2 rounded-lg bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
          <div className="text-zinc-500">Binary History</div>
          <div className="font-semibold text-zinc-900 dark:text-zinc-100 font-mono-nums">
            {binStats.snapshotCount} ({Math.round(binStats.totalBytes / 1024)} KB)
          </div>
        </div>
        <div className="p-2 rounded-lg bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
          <div className="text-zinc-500">OPFS Storage</div>
          <div className="font-semibold text-zinc-900 dark:text-zinc-100">
            {binStats.opfsAvailable ? 'Active' : 'LRU RAM'}
          </div>
        </div>
      </div>
      {report && (
        <div className="p-2.5 rounded-lg bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 space-y-1 text-[10px] font-mono-nums">
          {report.metrics.map((m) => (
            <div key={m.name} className="flex items-center justify-between gap-2">
              <span className="text-zinc-500">{m.name}</span>
              <span className="text-emerald-500 font-semibold">{m.durationMs} ms</span>
            </div>
          ))}
          <div className="pt-1 border-t border-zinc-200 dark:border-zinc-800 flex items-center justify-between font-semibold">
            <span>Total</span>
            <span className="text-sky-500">{report.totalMs} ms</span>
          </div>
        </div>
      )}
      <RecoveryBackupsSection onRestoreCheckpoint={restoreRecoveryCheckpoint} language={language} />
    </div>
  );
};

