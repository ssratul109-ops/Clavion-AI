import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      tailwindcss(),
      VitePWA({
        registerType: 'autoUpdate',
        includeAssets: [
          'favicon.ico',
          'favicon.svg',
          'icon.svg',
          'apple-touch-icon.png',
          'pwa-192x192.png',
          'pwa-512x512.png',
          'pwa-maskable-512x512.png',
        ],
        manifest: {
          id: '/',
          name: 'Clavion AI',
          short_name: 'Clavion',
          description:
            'An intelligent, structured all-in-one AI assistant with deep analysis, live web research, memory, and multimodal reasoning.',
          lang: 'en',
          dir: 'ltr',
          theme_color: '#FFFFFF',
          background_color: '#FFFFFF',
          display: 'standalone',
          display_override: ['standalone'],
          prefer_related_applications: false,
          orientation: 'any',
          start_url: '/',
          scope: '/',
          categories: ['productivity', 'utilities'],
          shortcuts: [
            {
              name: 'New Chat',
              short_name: 'New Chat',
              url: '/',
              icons: [{ src: '/pwa-192x192.png?v=20261227', sizes: '192x192', type: 'image/png' }],
            },
            {
              name: 'Web Research',
              short_name: 'Research',
              url: '/?mode=research',
              icons: [{ src: '/pwa-192x192.png?v=20261227', sizes: '192x192', type: 'image/png' }],
            },
            {
              name: 'Live Voice Studio',
              short_name: 'Live Studio',
              url: '/?studio=1',
              icons: [{ src: '/pwa-192x192.png?v=20261227', sizes: '192x192', type: 'image/png' }],
            },
          ],
          icons: [
            {
              src: '/pwa-192x192.png?v=20261227',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-512x512.png?v=20261227',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-maskable-512x512.png?v=20261227',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
        },
        workbox: {
          maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
          cleanupOutdatedCaches: true,
          clientsClaim: true,
          skipWaiting: true,
          navigateFallback: '/index.html',
          globPatterns: [
            'index.html',
            'manifest.webmanifest',
            'pwa-*.png',
            'apple-touch-icon.png',
            'icon.svg',
            'favicon.ico',
            'favicon.svg',
            'assets/index-*.{js,css}',
            'assets/ui-vendor-*.js',
            'assets/rolldown-runtime-*.js',
            'assets/MarkdownRenderer-*.js',
          ],
          globIgnores: ['**/assets/aistudio/**', '**/downloads/**'],
          navigateFallbackDenylist: [
            /^\/api\//,
            /^\/vendor\//,
            /^\/downloads\//,
            /^\/\.well-known\//,
            /^\/__\//,
          ],
          runtimeCaching: [
            {
              urlPattern: /\/assets\/.*\.(?:js|css)$/i,
              handler: 'StaleWhileRevalidate',
              options: {
                cacheName: 'clavion-lazy-chunks',
                expiration: {
                  maxEntries: 80,
                  maxAgeSeconds: 60 * 60 * 24 * 30,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'google-fonts-cache',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'gstatic-fonts-cache',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /\/vendor\/.*/i,
              handler: 'StaleWhileRevalidate',
              options: {
                cacheName: 'clavion-vendor-cache',
                expiration: {
                  maxEntries: 40,
                  maxAgeSeconds: 60 * 60 * 24 * 30,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
          ],
        },
        devOptions: {
          enabled: false,
          type: 'classic',
        },
      }),
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." still resolve in production builds.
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
            fs.cpSync(srcAssets, distAssets, { recursive: true, force: true });
          }
        },
      },
    ],
    build: {
      target: 'es2022',
      cssCodeSplit: true,
      rolldownOptions: {
        output: {
          codeSplitting: {
            groups: [
              {
                name: 'three-vendor',
                test: /node_modules[\\/]three/,
                priority: 25,
              },
              {
                name: 'firebase',
                test: /node_modules[\\/]@?firebase/,
                priority: 20,
              },
              {
                name: 'markdown-highlight',
                test: /node_modules[\\/](highlight\.js|react-markdown|remark-gfm|micromark|mdast|hast|unified|unist|vfile)/,
                priority: 15,
              },
              {
                name: 'ui-vendor',
                test: /node_modules[\\/](react|react-dom|lucide-react|motion)/,
                priority: 10,
              },
            ],
          },
        },
      },
    },
    resolve: {
      alias: {
        '@': path.resolve(import.meta.dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio preview environments.
      hmr: false as const,
      ws: false as const,
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
