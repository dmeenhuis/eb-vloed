import type { Platform } from '@eb-en-vloed/app'
import './i18n'
import { saveFile } from './files'
import { reminders } from './reminders'
import { storage } from './storage'

/** iOS and Android (Capacitor). Updates come through the stores, so there is no update prompt or install hint. */
export const nativePlatform: Platform = {
  storage,
  reminders,
  saveFile,
  build: { version: __APP_VERSION__, date: __BUILD_DATE__, commit: __GIT_COMMIT__ },
}
