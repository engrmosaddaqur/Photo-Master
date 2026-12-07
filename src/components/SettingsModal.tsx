import React from 'react';
import { Keyboard, Laptop, Monitor, Moon, Settings, Smartphone, Sun, X } from 'lucide-react';
import { useEditor } from '../state/EditorContext';
import { ThemeMode, WorkspacePlatformMode } from '../types/editor';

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
    setShortcutsModalOpen,
  } = useEditor();

  if (!settingsModalOpen) return null;

  const isSystemTheme = theme === 'system';

  return (
    <div
      onClick={() => setSettingsModalOpen(false)}
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 shadow-2xl overflow-hidden text-zinc-900 dark:text-zinc-100"
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-amber-500/15 text-amber-500 flex items-center justify-center">
              <Settings className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-display font-semibold">Studio Settings</h2>
              <p className="text-xs text-zinc-500">Appearance, theme sync & workspace layout</p>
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

        <div className="p-5 space-y-5 text-xs">
          {/* Appearance & System Theme */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <div className="font-semibold text-sm">Appearance</div>
                <div className="text-[11px] text-zinc-500">
                  Active look: <span className="text-amber-500 font-medium capitalize">{resolvedTheme}</span>
                  {isSystemTheme && ` (OS prefers ${systemPrefersDark ? 'Dark' : 'Light'})`}
                </div>
              </div>
            </div>

            {/* Dedicated System Theme Toggle Row */}
            <label className="flex items-center justify-between gap-3 p-3 rounded-xl bg-zinc-50 dark:bg-zinc-800/50 border border-zinc-200 dark:border-zinc-800 cursor-pointer">
              <div className="flex items-center gap-2.5">
                <Laptop className="w-4 h-4 text-amber-500 shrink-0" />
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
                onClick={() =>
                  setThemeMode(isSystemTheme ? resolvedTheme : 'system')
                }
                className={`w-10 h-5 rounded-full transition-colors p-0.5 shrink-0 ${
                  isSystemTheme ? 'bg-amber-500' : 'bg-zinc-300 dark:bg-zinc-700'
                }`}
              >
                <span
                  className={`block w-4 h-4 rounded-full bg-white shadow transition-transform ${
                    isSystemTheme ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </label>

            {/* Light / Dark / System Mode Cards */}
            <div className="grid grid-cols-3 gap-2">
              {([
                { id: 'light', label: 'Light', icon: <Sun className="w-4 h-4" /> },
                { id: 'dark', label: 'Dark', icon: <Moon className="w-4 h-4" /> },
                { id: 'system', label: 'System', icon: <Laptop className="w-4 h-4" /> },
              ] as Array<{ id: ThemeMode; label: string; icon: React.ReactNode }>).map((opt) => {
                const active = theme === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setThemeMode(opt.id)}
                    className={`py-2.5 px-2 rounded-xl border flex flex-col items-center gap-1.5 font-medium transition-colors ${
                      active
                        ? 'border-amber-500 bg-amber-500/12 text-amber-500 font-semibold'
                        : 'border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950/40 text-zinc-600 dark:text-zinc-300 hover:border-zinc-400'
                    }`}
                  >
                    {opt.icon}
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Workspace Mode */}
          <div className="pt-4 border-t border-zinc-200 dark:border-zinc-800 space-y-2.5">
            <div className="font-semibold text-sm">Interface Layout</div>
            <div className="grid grid-cols-3 gap-2">
              {([
                { id: 'auto', label: 'Auto', icon: <Laptop className="w-3.5 h-3.5" /> },
                { id: 'desktop', label: 'Desktop', icon: <Monitor className="w-3.5 h-3.5" /> },
                { id: 'android', label: 'Mobile', icon: <Smartphone className="w-3.5 h-3.5" /> },
              ] as Array<{ id: WorkspacePlatformMode; label: string; icon: React.ReactNode }>).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setPlatformMode(m.id)}
                  className={`py-2 px-2 rounded-xl border flex items-center justify-center gap-1.5 font-medium transition-colors ${
                    platformMode === m.id
                      ? 'border-amber-500 bg-amber-500/12 text-amber-500 font-semibold'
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
                  className="accent-amber-500"
                />
              </label>
              <label className="flex items-center justify-between p-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-800/40 border border-zinc-200 dark:border-zinc-800 cursor-pointer">
                <span>Preset Strip</span>
                <input
                  type="checkbox"
                  checked={showBottomFilmstrip}
                  onChange={(e) => setShowBottomFilmstrip(e.target.checked)}
                  className="accent-amber-500"
                />
              </label>
            </div>
          </div>

          {/* Footer Quick Action */}
          <div className="pt-3 border-t border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
            <button
              type="button"
              onClick={() => {
                setSettingsModalOpen(false);
                setShortcutsModalOpen(true);
              }}
              className="text-zinc-500 hover:text-amber-500 flex items-center gap-1.5 font-medium"
            >
              <Keyboard className="w-3.5 h-3.5" /> View Keyboard Shortcuts (?)
            </button>
            <button
              type="button"
              onClick={() => setSettingsModalOpen(false)}
              className="px-4 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-zinc-950 font-semibold"
            >
              Done
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
