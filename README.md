# PHOTO MASTER

**One Photo. One Preset. Professional Results.**  
Developed by **Mosaddaq** · Version **1.0**

PHOTO MASTER is a preset-first, non-destructive AI photo editor and graphic design studio designed for Android (Capacitor APK) and Windows Desktop (Tauri EXE) from a unified React + TypeScript + Vite codebase.

## Highlights

- **112 Offline Built-In Presets** across 16 categories (Portrait, Cinematic, Landscape, Vintage & Film, Black & White, Wedding, Product, Food, Creative Effects, Street Photography, Architecture, Night Photography, Social Media, Fashion, Warm & Cool, Professional Retouching).
- **Signature Feature — "Recommend a Preset for My Photo"**: Analyzes your photograph's luminance, dynamic range, skin-tone distribution, sky/foliage ratios, and color balance to suggest the **5 most suitable presets** with intensity guidance (works 100% offline, with optional Gemini Vision enhancement online).
- **One-Tap Smart Auto Enhance**: Natural, Balanced, and Vibrant modes preserving natural skin tones.
- **4-Mode Before/After Comparison**: Split slider, Side-by-Side, Press-and-Hold Original, and Fullscreen comparison.
- **Non-Destructive Multi-Layer Engine**: Image, Adjustment, Paint, Text, Shape, and Group layers with opacity, 10 blend modes, masks, and full Undo/Redo history.
- **AI Photo Studio**: Offline background removal, background replacement, object removal/inpainting, sky replacement, and 2x detail upscaling—plus server-side Gemini Vision natural-language editing and assistant.
- **Native `.pmd` Project Format & Multi-Format Export**: Export to JPG, PNG (with transparency), WebP, BMP, TIFF, and PDF (with legacy `.pmaster` import support).

## Quick Start

```bash
npm install
npm run dev
```

Open `http://localhost:3000`.

## Testing & Verification

```bash
npm run lint
npm test
npm run build
```

## Downloadable Android APK & Windows EXE (GitHub Actions)

Every push to `main` / `master`, version tag (`v*`), or manual workflow dispatch builds native installers automatically on GitHub Actions:

- **Android APK (`PHOTO-MASTER.apk`)**: Built with Capacitor 7 + Java 21 + Android SDK 35 (`.github/workflows/build-android.yml` and `.github/workflows/release.yml`).
- **Windows 64-bit Installer (`PHOTO-MASTER-Setup.exe`) & Portable (`PHOTO-MASTER-Portable.exe`)**: Built with Tauri v2 + Rust MSVC + NSIS (`.github/workflows/build-windows.yml` and `.github/workflows/release.yml`).
- **One-Click Downloads**: Open **Releases → Latest** on GitHub (or download the `PHOTO-MASTER-APK-and-EXE`, `PHOTO-MASTER-Android`, or `PHOTO-MASTER-Windows` artifacts directly from any GitHub Actions run).
- **Optional Play Store / Release Keystore Secrets**: Set `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, and `ANDROID_KEY_PASSWORD` in GitHub Repository Secrets for production release signing; otherwise an installable APK is signed automatically.

