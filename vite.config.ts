import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'
import { runtimeCache } from './src/photo/runtimeCache.ts'

export default defineConfig({
  base: './',
  build: {
    license: { fileName: 'licenses.md' },
    // The PWA can reuse this content hash across UI and styling changes.
    // Keep it a static import so every core screen is ready offline.
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: 'react', test: /[\\/]node_modules[\\/](?:react|react-dom|scheduler)[\\/]/ },
          ],
        },
      },
    },
  },
  worker: { format: 'es' },
  plugins: [
    react(),
    VitePWA({
      injectRegister: 'script-defer',
      // The image glob already includes the install icons. The plugin adds
      // the manifest itself, so each URL appears once in the precache.
      includeManifestIcons: false,
      manifest: {
        id: './',
        name: 'ATELIER — Personal Lookbook',
        short_name: 'ATELIER',
        description: 'A private wardrobe for matching and saving outfits on this device.',
        lang: 'en',
        display: 'standalone',
        start_url: './',
        scope: './',
        theme_color: '#ffffff',
        background_color: '#ffffff',
        icons: [
          { src: 'icons/192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        cleanupOutdatedCaches: true,
        clientsClaim: true,
        navigateFallback: 'index.html',
        globPatterns: ['**/*.{js,css,html,woff2,png,webp,jpg,svg}'],
        // Optional photo helpers have content hashes, so a new version
        // can coexist with an open tab using the previous one.
        globIgnores: ['assets/cutout.worker-*.js', 'assets/webp.worker-*.js'],
        runtimeCaching: [
          {
            urlPattern: ({ sameOrigin, url }) =>
              sameOrigin &&
              /\/assets\/(?:(?:cutout|webp)\.worker-[\w-]+\.js|(?:ort-wasm-simd-threaded|webp_enc)-[\w-]+\.wasm|u2netp-[\w-]+\.onnx)$/.test(
                url.pathname,
              ),
            handler: 'CacheFirst',
            options: {
              cacheName: runtimeCache,
              cacheableResponse: { statuses: [200] },
              expiration: { maxEntries: 10, purgeOnQuotaError: true },
            },
          },
        ],
      },
    }),
  ],
})
