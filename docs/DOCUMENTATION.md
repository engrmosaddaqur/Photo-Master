# PHOTO MASTER User & Developer Documentation

## 1. User Guide (Preset-First Workflow)

1. **Open a Photograph**: Drag and drop any JPG, PNG, WebP, BMP, GIF, TIFF, SVG, `.pmd`, or legacy `.pmaster` file onto the canvas, or select one of the built-in studio samples.
2. **Recommend a Preset for My Photo**: Click **Recommend a Preset for My Photo** in the Presets panel (top right) to receive 5 tailored preset matches with recommended intensity.
3. **Preview & Adjust Intensity**: Tap any preset thumbnail to preview it non-destructively. Drag the **Intensity** slider between `0%` (original) and `100%`.
4. **Compare Before & After**: Use **Split**, **Side by Side**, **Full**, or press-and-hold **Hold for Original** at any time.
5. **One-Tap Auto Enhance**: Choose **Natural**, **Balanced**, or **Vibrant** to automatically balance exposure, shadows, highlights, and white balance.
6. **Export**: Click **Export** (`Ctrl+E`) to save as JPG, PNG, WebP, TIFF, BMP, or PDF, or save your editable project as `.pmd`.

## 2. Documented `.pmd` & `.pmpreset` Formats

- **`.pmd` (legacy `.pmaster` supported)**: JSON archive (`format: "PHOTO_MASTER_PROJECT"`, `formatVersion: "1.0"`) preserving `originalDataUrl`, `activePresetId`, `presetIntensity`, `manualAdjustments`, `layers` (with masks, text, shapes, blend modes), `crop`, dimensions, and `history`.
- **`.pmpreset`**: JSON preset collection (`format: "PHOTO_MASTER_PRESETS"`, `formatVersion: "1.0"`) allowing custom presets to be shared, exported, and re-imported.

## 3. Developer Architecture

- `src/preset-engine/`: Pure TypeScript CPU pixel pipeline (`engine.ts`) and histogram/skin-tone/scene analyzer (`analyzer.ts`).
- `src/presets/library.ts`: 112 offline built-in presets.
- `src/layers/compositor.ts`: Multi-layer Canvas2D compositor.
- `src/services/pixelTools.ts`: Offline background removal, object removal inpainting, sky replacement, and 2x upscaling.
- `src/export/exporter.ts`: Binary BMP, TIFF, PDF, WebP, PNG, JPG, and `.pmd` encoders.
- `server.ts`: Express server hosting Vite in dev and `/api/ai/*` Gemini endpoints (`GEMINI_API_KEY` stays strictly server-side).
- `android/` & `capacitor.config.ts`: Android APK packaging.
- `src-tauri/`: Windows 64-bit Tauri desktop packaging.
- `.github/workflows/`: Automated Android APK, Windows EXE, and combined GitHub Release pipelines.
