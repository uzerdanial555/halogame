import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

const sha = process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 5) ?? 'local';

export default defineConfig({
  define: { __VERSION__: JSON.stringify(sha) },
  build: { target: 'es2022', chunkSizeWarningLimit: 1100 },
  plugins: [VitePWA({
    registerType: 'prompt',
    includeAssets: ['icon.svg', 'apple-touch-icon.png', 'fonts/*.woff2'],
    workbox: { skipWaiting: true, clientsClaim: true, globPatterns: ['**/*.{js,css,html,svg,png,woff2}'], navigateFallback: null, directoryIndex: null, cleanupOutdatedCaches: true,
      // the page itself always comes from the network when there is one; the saved copy is only for being offline
      runtimeCaching: [{ urlPattern: ({ request }) => request.mode === 'navigate', handler: 'NetworkFirst', options: { cacheName: 'page', networkTimeoutSeconds: 4, fetchOptions: { cache: 'no-store' }, matchOptions: { ignoreSearch: true }, precacheFallback: { fallbackURL: 'index.html' } } }] },
    manifest: {
      id: '/', name: 'Saltrunner', short_name: 'Saltrunner', description: 'A co-op endless runner across a sea that dried out.', start_url: '/', scope: '/',
      display: 'fullscreen', display_override: ['fullscreen', 'standalone'], orientation: 'landscape', background_color: '#0e2a31', theme_color: '#0e2a31', categories: ['games'],
      icons: [{ src: 'icon-192.png', sizes: '192x192', type: 'image/png' }, { src: 'icon-512.png', sizes: '512x512', type: 'image/png' }, { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }],
    },
  })],
});
