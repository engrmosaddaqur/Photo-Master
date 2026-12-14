import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';
import { shouldRegisterServiceWorker } from './hooks/usePWA';

if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  const win = window as unknown as {
    __TAURI_INTERNALS__?: unknown;
    Capacitor?: { isNativePlatform?: () => boolean };
  };
  if (
    shouldRegisterServiceWorker(
      window.location.protocol,
      Boolean(win.__TAURI_INTERNALS__),
      Boolean(win.Capacitor?.isNativePlatform?.())
    )
  ) {
    registerSW({ immediate: true });
  }
}

createRoot(document.getElementById('root')!).render(<App />);
