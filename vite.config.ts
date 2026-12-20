import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { type ManifestOptions, VitePWA } from 'vite-plugin-pwa'
import {
  type Language,
  languageCodes,
  languages,
  manifestFile,
  preferenceKey,
} from './src/i18n/index.ts'
import { runtimeCache } from './src/photo/runtimeCache.ts'

function manifest(code: Language): Partial<ManifestOptions> {
  const { messages } = languages[code]
  return {
    id: './',
    name: messages['boot.title'],
    short_name: 'ATELIER',
    description: messages['boot.manifest'],
    lang: code,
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
  }
}

// Recovery is available before React, even if the app bundle fails to load.
// Treat catalog values as plain text in both element and attribute contexts.
function escapeHtml(value: string) {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
}

function localizeShell(html: string) {
  const recovery: string[] = []
  const noScript: string[] = []
  for (const code of languageCodes) {
    const { messages } = languages[code]
    const title = escapeHtml(messages['boot.title'])
    const description = escapeHtml(messages['boot.description'])
    recovery.push(
      `<div class="boot-retry" lang="${code}" data-title="${title}" data-description="${description}" hidden>` +
        `<p>${escapeHtml(messages['boot.slow'])}</p>` +
        `<a href="./" class="button outline">${escapeHtml(messages['boot.reload'])}</a></div>`,
    )
    noScript.push(`<p lang="${code}">${escapeHtml(messages['boot.javascript'])}</p>`)
  }
  return html
    .replace('%ATELIER_TITLE%', () => escapeHtml(languages.en.messages['boot.title']))
    .replace('%ATELIER_DESCRIPTION%', () => escapeHtml(languages.en.messages['boot.description']))
    .replace('<!-- recovery -->', () => recovery.join(''))
    .replace('<!-- javascript -->', () => noScript.join(''))
    .replace('%LANGUAGE_KEY%', preferenceKey)
}

export default defineConfig({
  base: './',
  build: {
    license: { fileName: 'licenses.md' },
    // Reuse unchanged code across UI updates. Keep these static imports so an
    // older tab can still switch language and back up after cache cleanup.
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: 'react', test: /[\\/]node_modules[\\/](?:react|react-dom|scheduler)[\\/]/ },
            { name: 'messages', test: /[\\/]src[\\/]i18n[\\/]/ },
            { name: 'storage', test: /[\\/]node_modules[\\/](?:fflate|valibot|idb)[\\/]/ },
          ],
        },
      },
    },
  },
  worker: { format: 'es' },
  plugins: [
    react(),
    {
      name: 'atelier-languages',
      transformIndexHtml: { order: 'pre', handler: localizeShell },
      generateBundle() {
        for (const code of languageCodes) {
          if (code === 'en') continue
          this.emitFile({
            type: 'asset',
            fileName: manifestFile(code),
            source: JSON.stringify(manifest(code)),
          })
        }
      },
    },
    VitePWA({
      injectRegister: 'script-defer',
      // The image glob already includes the install icons. The plugin adds
      // the manifest itself, so each URL appears once in the precache.
      includeManifestIcons: false,
      manifest: manifest('en'),
      workbox: {
        cleanupOutdatedCaches: true,
        clientsClaim: true,
        navigateFallback: 'index.html',
        globPatterns: ['**/*.{js,css,html,woff2,png,webp,jpg,svg}', 'manifest.*.webmanifest'],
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
