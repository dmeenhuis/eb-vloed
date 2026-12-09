// The build constants and import.meta.env come from the web app's ../src/vite-env.d.ts (see tsconfig.app.json).
// The web UpdatePrompt imports virtual:pwa-register/react; it is replaced in the native app but still type checked.
/// <reference types="vite-plugin-pwa/react" />
