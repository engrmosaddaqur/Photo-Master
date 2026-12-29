import React, { useEffect, useRef, useState } from 'react';
import { Download, Wifi, WifiOff } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWA';
import { BRAND_EMBLEM_URL } from '../services/samplePhotos';
import { translate } from '../i18n/translations';
import { AppLanguage } from '../types/editor';

export const PWAInstallButton: React.FC<{ compact?: boolean; language?: AppLanguage }> = ({
  compact = false,
  language = 'en',
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        title="Install PHOTO MASTER as a standalone offline app"
        className={
          compact
            ? 'px-2 py-1 rounded-xs bg-sky-600 hover:bg-sky-500 text-white text-[11px] font-semibold flex items-center gap-1 whitespace-nowrap shrink-0'
            : 'flex items-center justify-center gap-2 rounded-xl bg-sky-500 hover:bg-sky-400 px-3.5 py-2 text-xs font-semibold text-zinc-950 shadow-sm transition-colors'
        }
      >
        <Download className="w-3.5 h-3.5 shrink-0" />
        <span>{translate(language, 'pwa.installApp')}</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className={
            compact
              ? 'px-2 py-1 rounded-xs border border-zinc-300 dark:border-zinc-700 text-[11px] font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 whitespace-nowrap shrink-0'
              : 'flex items-center justify-center gap-2 rounded-xl border border-zinc-300 dark:border-zinc-700 px-3 py-2 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800'
          }
        >
          <Download className="w-3.5 h-3.5 shrink-0" />
          <span>{translate(language, 'pwa.installIos')}</span>
        </button>

        {showIOSGuide && (
          <div
            onClick={() => setShowIOSGuide(false)}
            className="fixed inset-0 z-[70] flex items-center justify-center bg-black/60 backdrop-blur-xs p-4"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-sm rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-5 shadow-2xl"
            >
              <div className="flex items-center gap-2.5">
                <img
                  src={BRAND_EMBLEM_URL}
                  alt=""
                  aria-hidden="true"
                  className="w-8 h-8 rounded-lg object-cover shrink-0 ring-1 ring-white/10"
                />
                <h3 className="text-sm font-display font-semibold text-zinc-900 dark:text-zinc-100">
                  {translate(language, 'pwa.iosTitle')}
                </h3>
              </div>
              <p className="mt-2 text-xs text-zinc-600 dark:text-zinc-300 leading-relaxed">
                1. Tap the <strong>Share</strong> icon in Safari&apos;s toolbar.<br />
                2. Scroll down and tap <strong>Add to Home Screen</strong> for full offline studio access.
              </p>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-4 w-full rounded-xl bg-sky-500 hover:bg-sky-400 py-2 text-xs font-semibold text-zinc-950"
              >
                {translate(language, 'pwa.gotIt')}
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};

export const OfflineIndicator: React.FC<{ language?: AppLanguage }> = ({ language = 'en' }) => {
  const isOnline = useOnlineStatus();
  const prevOnlineRef = useRef<boolean>(isOnline);
  const [showReconnected, setShowReconnected] = useState(false);

  useEffect(() => {
    const wasOnline = prevOnlineRef.current;
    prevOnlineRef.current = isOnline;
    if (!wasOnline && isOnline) {
      setShowReconnected(true);
      const timer = window.setTimeout(() => setShowReconnected(false), 3000);
      return () => window.clearTimeout(timer);
    }
    if (!isOnline) {
      setShowReconnected(false);
    }
    return undefined;
  }, [isOnline]);

  if (isOnline && !showReconnected) return null;

  if (showReconnected) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="fixed bottom-12 left-4 z-[60] flex items-center gap-2 rounded-xl border border-emerald-400/70 bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white shadow-lg"
      >
        <Wifi className="w-3.5 h-3.5 shrink-0" />
        <span>{translate(language, 'pwa.backOnline')}</span>
      </div>
    );
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-12 left-4 z-[60] flex items-center gap-2 rounded-xl border border-[#38bdf8]/70 bg-[#0284c7] px-3 py-1.5 text-xs font-semibold text-white shadow-lg"
    >
      <WifiOff className="w-3.5 h-3.5 shrink-0" />
      <span>{translate(language, 'pwa.offlineMode')}</span>
    </div>
  );
};
