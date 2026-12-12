import type { Platform } from '@eb-en-vloed/app'
import './i18n'
import { saveFile } from './files'
import { InstallCard, IOSInstallCard } from './InstallCard'
import { reminders } from './reminders'
import { storage } from './storage'
import { UpdatePrompt } from './UpdatePrompt'

/** The browser / installed PWA. */
export const webPlatform: Platform = {
  storage,
  reminders,
  saveFile,
  build: { version: __APP_VERSION__, date: __BUILD_DATE__, commit: __GIT_COMMIT__ },
  Overlay: UpdatePrompt,
  InstallCard,
  InstallHint: IOSInstallCard,
}
