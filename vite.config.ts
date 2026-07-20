import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      // 'prompt' (not 'autoUpdate') so field users mid-edit never get the
      // app silently swapped out from under them — they're asked via
      // main.tsx's registerSW callback instead (see UpdateAvailableToast).
      registerType: 'prompt',
      includeAssets: ['icons/favicon-32.png', 'icons/favicon-64.png', 'icons.svg', 'logo-icon.png'],
      manifest: {
        name: 'Scopgard — Estimation & Costing Platform',
        short_name: 'Scopgard',
        description: 'Professional coating, insulation & scaffolding cost estimation for oil and gas projects.',
        theme_color: '#071c4d',
        background_color: '#071c4d',
        display: 'standalone',
        orientation: 'any',
        start_url: '/',
        scope: '/',
        icons: [
          { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/icons/icon-512-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // Precache the built app shell (JS/CSS/HTML) so the app still
        // *loads* with zero connectivity — local data already persists via
        // IndexedDB regardless; this closes the "can't even open the app"
        // gap on a fresh/cold load with no network.
        globPatterns: ['**/*.{js,css,html,svg,png,ico,woff2}'],
        navigateFallback: '/index.html',
        runtimeCaching: [
          {
            // Never let the service worker cache Supabase API calls — cloud
            // data must always be live-or-fail, never served stale from the
            // cache, to avoid silent data-integrity surprises.
            urlPattern: ({ url }) => url.hostname.endsWith('supabase.co'),
            handler: 'NetworkOnly',
          },
        ],
      },
      devOptions: { enabled: false },
    }),
  ],
})
