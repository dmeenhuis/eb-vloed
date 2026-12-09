import { execSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

const { version } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'))

const git = (args: string) => {
  try {
    return execSync(`git ${args}`, { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim()
  } catch {
    return ''
  }
}
const commit = git('rev-parse --short HEAD')
// "-dirty": built from a working tree with uncommitted changes.
const gitCommit = commit ? `${commit}${git('status --porcelain') ? '-dirty' : ''}` : 'onbekend'

export default defineConfig({
  // Relative base so the bundle can be uploaded to any (sub)directory.
  base: './',
  define: {
    __APP_VERSION__: JSON.stringify(version),
    __BUILD_DATE__: JSON.stringify(new Date().toISOString()),
    __GIT_COMMIT__: JSON.stringify(gitCommit),
  },
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      // A new version waits until the user confirms (see UpdatePrompt).
      registerType: 'prompt',
      pwaAssets: { config: true, injectThemeColor: false },
      manifest: {
        name: 'Eb & Vloed',
        short_name: 'Eb & Vloed',
        description: 'Dagelijks je cyclus, hormonen en klachten bijhouden.',
        lang: 'nl',
        start_url: './',
        scope: './',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#fbf7f5',
        theme_color: '#fbf7f5',
      },
      workbox: {
        // Push notification handlers (public/push-sw.js).
        importScripts: ['push-sw.js'],
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        navigateFallback: 'index.html',
      },
    }),
  ],
  test: {
    environment: 'jsdom',
    // The push worker has its own tests (pnpm worker:test); native/ is the Capacitor app.
    exclude: ['**/node_modules/**', 'worker/**', 'native/**'],
  },
})
