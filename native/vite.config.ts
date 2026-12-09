import { execSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

const root = path.dirname(fileURLToPath(import.meta.url))
/** The web app's source (the repository root), shared with the native app. */
const webSrc = path.resolve(root, '../src')
const overridesDir = path.join(root, 'src/overrides')

/**
 * Web modules that are replaced by a native implementation. The overrides keep the same exports (checked in
 * src/overrides/check.ts) and may import the web module themselves, e.g. as a fallback in the browser.
 */
const OVERRIDES: Record<string, string> = {
  'lib/db.ts': 'db.ts',
  'lib/reminder.ts': 'reminder.ts',
  'lib/platform.ts': 'platform.ts',
  'lib/backup.ts': 'backup.ts',
  'components/UpdatePrompt.tsx': 'UpdatePrompt.tsx',
}
const overrideFor = new Map(Object.entries(OVERRIDES).map(([web, native]) => [path.join(webSrc, web), path.join(overridesDir, native)]))

function nativeOverrides(): Plugin {
  return {
    name: 'native-overrides',
    enforce: 'pre',
    async resolveId(source, importer, options) {
      if (!importer || importer.startsWith(overridesDir)) return null
      const resolved = await this.resolve(source, importer, { ...options, skipSelf: true })
      return (resolved && overrideFor.get(resolved.id)) ?? null
    },
  }
}

const { version } = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8'))
const git = (args: string) => {
  try {
    return execSync(`git -C "${root}" ${args}`, { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim()
  } catch {
    return ''
  }
}
const commit = git('rev-parse --short HEAD')
// "-dirty": built with uncommitted changes in the shared source or the native app.
const gitCommit = commit ? `${commit}${git('status --porcelain -- ../src .') ? '-dirty' : ''}` : 'onbekend'

export default defineConfig({
  base: './',
  define: {
    __APP_VERSION__: JSON.stringify(version),
    __BUILD_DATE__: JSON.stringify(new Date().toISOString()),
    __GIT_COMMIT__: JSON.stringify(gitCommit),
  },
  resolve: {
    // The pnpm catalog (../pnpm-workspace.yaml) keeps React etc. on the same version as the web app, so the shared
    // source and this app resolve to the same installed copy.
    alias: [{ find: /^@web\//, replacement: `${webSrc}/` }],
  },
  server: {
    fs: { allow: [root, webSrc] },
  },
  build: {
    // iOS: the WKWebView is as old as the OS; Tailwind 4 needs Safari 16.4+ (see the deployment target in ios/).
    // Android: the WebView updates through the Play Store.
    target: ['es2022', 'safari16.4', 'chrome111'],
  },
  plugins: [nativeOverrides(), react(), tailwindcss()],
})
