import { useModalEscape } from '../hooks/useModalEscape';
import { useAccessibleDialog } from '../hooks/useAccessibleDialog';
import React from 'react';
import { X } from 'lucide-react';
import { useEditor } from '../state/EditorContext';
import { translate } from '../i18n/translations';
import { BRAND_EMBLEM_URL } from '../services/samplePhotos';

export const AboutModal: React.FC = () => {
  const { aboutModalOpen, setAboutModalOpen, allPresets, language } = useEditor();
  useModalEscape(aboutModalOpen, () => setAboutModalOpen(false));
  const dialogRef = useAccessibleDialog<HTMLDivElement>(aboutModalOpen);

  if (!aboutModalOpen) return null;

  return (
    <div ref={dialogRef} role="dialog"
      aria-modal="true"
      aria-label={translate(language, 'modal.about')}
      className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-zinc-200 dark:border-zinc-800">
          <span className="text-sm font-display font-semibold">{translate(language, 'modal.about')}</span>
          <button
            onClick={() => setAboutModalOpen(false)}
            className="p-1.5 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-500"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-6 text-center space-y-4">
          <img
            src={BRAND_EMBLEM_URL}
            alt="PHOTO MASTER emblem"
            referrerPolicy="no-referrer"
            className="w-20 h-20 rounded-2xl mx-auto object-cover border border-zinc-200 dark:border-zinc-700"
          />
          <div>
            <h2 className="text-xl font-display font-bold tracking-tight">PHOTO MASTER</h2>
            <p className="text-xs text-sky-500 font-medium mt-0.5">
              One Photo. One Preset. Professional Results.
            </p>
          </div>
          <div className="text-xs text-zinc-500 space-y-1">
            <p>Developer: Mosaddaq · Version 1.0</p>
            <p>{allPresets.length} Offline Presets · Non-Destructive Layer Engine</p>
            <p>Android APK (PHOTO-MASTER.apk) · Windows EXE (Setup &amp; Portable)</p>
          </div>
          <div className="text-left bg-zinc-100 dark:bg-zinc-800/70 rounded-xl p-3.5 text-xs space-y-1.5 text-zinc-600 dark:text-zinc-300">
            <div className="font-semibold text-zinc-900 dark:text-zinc-100">Keyboard Shortcuts</div>
            <div className="flex justify-between"><span>Undo / Redo</span><span className="font-mono-nums">Ctrl+Z / Ctrl+Y</span></div>
            <div className="flex justify-between"><span>Save Project</span><span className="font-mono-nums">Ctrl+S</span></div>
            <div className="flex justify-between"><span>Export Image</span><span className="font-mono-nums">Ctrl+E</span></div>
            <div className="flex justify-between"><span>Zoom In / Out</span><span className="font-mono-nums">Ctrl+Plus / Minus</span></div>
            <div className="flex justify-between"><span>Before / After Split</span><span className="font-mono-nums">\\</span></div>
          </div>
        </div>
      </div>
    </div>
  );
};
