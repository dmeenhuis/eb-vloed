import { execSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

const root = path.dirname(fileURLToPath(import.meta.url))

const { version } = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8'))
const git = (args: string) => {
  try {
    return execSync(`git -C "${root}" ${args}`, { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim()
  } catch {
    return ''
  }
}
const commit = git('rev-parse --short HEAD')
// "-dirty": built with uncommitted changes in this app or the shared package.
const gitCommit = commit ? `${commit}${git('status --porcelain -- . ../../packages/app') ? '-dirty' : ''}` : 'onbekend'

export default defineConfig({
  base: './',
  define: {
    __APP_VERSION__: JSON.stringify(version),
    __BUILD_DATE__: JSON.stringify(new Date().toISOString()),
    __GIT_COMMIT__: JSON.stringify(gitCommit),
  },
  build: {
    // iOS: the WKWebView is as old as the OS; Tailwind 4 needs Safari 16.4+ (see the deployment target in ios/).
    // Android: the WebView updates through the Play Store.
    target: ['es2022', 'safari16.4', 'chrome111'],
  },
  plugins: [react(), tailwindcss()],
})
