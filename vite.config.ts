import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';
import {VitePWA} from 'vite-plugin-pwa';

export default defineConfig(() => {
  return {
    base: process.env.VITE_BASE_PATH || '/',
    plugins: [
      react(),
      tailwindcss(),
      VitePWA({
        registerType: 'autoUpdate',
        injectRegister: false,
        includeAssets: [
          'favicon-32x32.png',
          'apple-touch-icon.png',
          'sw-share-target.js',
          'assets/aistudio/Photo_Master_Neon_Lens_Icon_eea1fce2.png',
        ],
        manifest: {
          id: '/',
          name: 'PHOTO MASTER — Preset-First AI Photo Studio',
          short_name: 'PHOTO MASTER',
          description:
            'Preset-first AI photo editor & professional graphic design studio by Mosaddaq — One Photo. One Preset. Professional Results.',
          theme_color: '#0b1623',
          background_color: '#050b12',
          display: 'standalone',
          start_url: '/',
          scope: '/',
          icons: [
            {
              src: '/pwa-192x192.png',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-maskable-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
          file_handlers: [
            {
              action: '/',
              accept: {
                'application/x-photomaster-project': ['.pmd', '.pmaster', '.pmdroplet'],
                'image/vnd.adobe.photoshop': ['.psd'],
              },
              icons: [
                {
                  src: '/pwa-192x192.png',
                  sizes: '192x192',
                  type: 'image/png',
                },
                {
                  src: '/pwa-512x512.png',
                  sizes: '512x512',
                  type: 'image/png',
                },
              ],
            },
          ] as Array<{
            action: string;
            accept: Record<string, string[]>;
            icons?: Array<{src: string; sizes: string; type: string}>;
          }>,
          share_target: {
            action: '/?share-target=1',
            method: 'POST',
            enctype: 'multipart/form-data',
            params: {
              title: 'title',
              text: 'text',
              url: 'url',
              files: [
                {
                  name: 'media',
                  accept: ['image/*', '.pmd', '.pmaster', '.psd'],
                },
              ],
            },
          },
        },
        workbox: {
          importScripts: ['/sw-share-target.js'],
          globPatterns: ['**/*.{js,css,html,ico,png,svg,woff2,webmanifest}'],
          maximumFileSizeToCacheInBytes: 10 * 1024 * 1024,
          navigateFallbackDenylist: [/^\/api\//],
          runtimeCaching: [
            {
              urlPattern: /^\/api\/.*/i,
              handler: 'NetworkOnly',
            },
          ],
        },
        devOptions: {
          enabled: true,
          type: 'classic',
        },
      }),
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(import.meta.dirname, 'dist');
          const srcAssets = path.resolve(import.meta.dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(import.meta.dirname, '.'),
      },
    },
    build: {
      rollupOptions: {
        output: {
          manualChunks(id: string) {
            if (id.includes('node_modules')) {
              if (id.includes('three')) return 'vendor-3d';
              if (id.includes('ag-psd')) return 'vendor-psd';
              if (id.includes('utif2') || id.includes('/utif/')) return 'vendor-tiff';
              if (id.includes('pica')) return 'vendor-pica';
              if (id.includes('react') || id.includes('scheduler')) return 'vendor-react';
              if (id.includes('lucide-react')) return 'vendor-icons';
              if (id.includes('motion')) return 'vendor-motion';
            }
            if (id.includes('/src/presets/')) {
              return 'data-presets';
            }
            if (id.includes('/src/services/pixelTools') || id.includes('/src/services/selectEngine') || id.includes('/src/services/filterPipeline')) {
              return 'engine-pixel';
            }
            if (id.includes('/src/services/rawDecoder')) {
              return 'engine-raw';
            }
            if (id.includes('/src/services/printEngine')) {
              return 'engine-print';
            }
            if (id.includes('/src/services/exrTiffIccFormats') || id.includes('/src/services/bmpEncoder')) {
              return 'engine-exr-tiff';
            }
            if (id.includes('/src/services/proFormats')) {
              return 'engine-formats';
            }
            if (id.includes('/src/workspace/photoshopToolCatalog')) {
              return 'ui-tool-catalog';
            }
            if (id.includes('/src/workspace/ToolOptionsToolbar')) {
              return 'ui-tool-options';
            }
            if (id.includes('/src/workspace/workspaceEngine')) {
              return 'ui-workspace-engine';
            }
            if (id.includes('/src/state/EditorContext')) {
              return 'studio-context';
            }
            if (id.includes('/src/workspace/ToolbarSystem')) {
              return 'ui-toolbar-system';
            }
            return undefined;
          },
        },
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
    test: {
      exclude: ['**/node_modules/**', '**/dist/**', '**/e2e/**', '**/.git/**'],
    },
  };
});
