/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/client" />

declare const __APP_VERSION__: string
/** ISO timestamp of the build. */
declare const __BUILD_DATE__: string
/** Short git commit hash, with "-dirty" when built with uncommitted changes. */
declare const __GIT_COMMIT__: string

interface ImportMetaEnv {
  /** URL of the push worker (see worker/). Reminders are hidden when not set. */
  readonly VITE_PUSH_API_URL?: string
}
