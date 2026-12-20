# PHOTO MASTER v1.0 — Production Release Checklist

## Offline & Privacy Verification
- **Zero Cloud Sync**: All projects, vaults, history blobs, and `.pmpack` bundles persist strictly on-device (`localStorage` + `IndexedDB` + `OPFS`).
- **Zero Paid API Keys**: All image grading, RAW demosaicing, ICC embedding, video extraction, and localretouch tools run 100% locally in-browser/native WebView.
- **Content Security Policy**: Enforced in `index.html` with `worker-src 'self' blob:` and no third-party analytics/trackers.

## Windows Desktop EXE (Tauri)
1. Configure optional GitHub Secrets for signed releases:
   - `WINDOWS_CERT_PFX_BASE64` (base64-encoded Authenticode `.pfx`)
   - `WINDOWS_CERT_PASSWORD`
   - `TAURI_SIGNING_PRIVATE_KEY` & `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` (for auto-updater `.sig` files)
2. Push to `main` or run **Actions → Build Windows Desktop EXE**.
3. On a clean Windows 10/11 machine, verify:
   - `.pmd` (and legacy `.pmaster`), `.png`, `.jpg`, `.psd` file-association double-click launch
   - Native Save / Export with embedded sRGB / Display P3 / AdobeRGB / SWOP ICC profile
   - Offline cold launch with airplane mode enabled

## Android APK (Capacitor)
1. Configure optional GitHub Secrets for persistent Play/sideload signing:
   - `ANDROID_KEYSTORE_BASE64`
   - `ANDROID_KEYSTORE_PASSWORD`
   - `ANDROID_KEY_ALIAS`
   - `ANDROID_KEY_PASSWORD`
2. Run **Actions → Build Android APK** (`release` variant).
3. On a physical Android device, verify:
   - Camera Viewfinder permissions (Zebra, Focus Peaking, 3-Shot HDR Bracket)
   - Android Share Sheet target opens images directly into the editor
   - Two-finger pinch-to-zoom, stylus pressure/tilt, and mobile bottom-bar ergonomics

## Real-Browser Visual QA
1. Install Playwright locally/CI: `npm i -D @playwright/test && npx playwright install chromium`
2. Run `npm run build && npx playwright test`
3. Verify desktop (`1440×900`) and mobile (`Pixel 7`) suites pass with zero console/page errors.
