import { createContext, useContext, type ComponentType } from 'react'
import type { DayEntry, ISODate, ReminderSettings, Settings } from './lib/types'

/**
 * Everything the shared app needs from the platform it runs on. The web app (apps/web) implements it with IndexedDB,
 * Web Push and downloads; the native app (apps/native) with SQLite, local notifications and the share sheet.
 */
export interface Platform {
  storage: Storage
  reminders: Reminders
  /** Saves or shares a file (backup, CSV export). Resolves to false when the user cancels. */
  saveFile(blob: Blob, filename: string): Promise<boolean>
  /** Shown in the settings footer. */
  build: { version: string; date: string; commit: string }
  /** Optional UI: rendered once on top of the app (e.g. the PWA update prompt). */
  Overlay?: ComponentType
  /** Optional UI: an "install the app" card in the settings. */
  InstallCard?: ComponentType
  /** Optional UI: a hint above today's diary page (e.g. how to install on iPhone). */
  InstallHint?: ComponentType
}

export interface Storage {
  loadAll(): Promise<{ entries: DayEntry[]; settings?: Partial<Settings> }>
  putEntry(entry: DayEntry): Promise<unknown>
  deleteEntry(date: ISODate): Promise<unknown>
  putEntries(entries: DayEntry[]): Promise<unknown>
  putSettings(settings: Settings): Promise<unknown>
  /** Replaces everything in a single transaction. */
  replaceAll(entries: DayEntry[], settings: Settings): Promise<unknown>
  /** Asks the platform not to evict the data; undefined when that's not a thing. */
  requestPersistence(): Promise<boolean | undefined>
  isPersisted(): Promise<boolean | undefined>
  /** Shown in the settings when the storage is persistent; called when rendering, in the current language. */
  persistedNote(): string
}

export type ReminderSupport = 'ok' | 'not-configured' | 'unsupported' | 'ios-install'

export type ReminderStatus =
  | { state: 'off' }
  | { state: 'syncing' }
  | { state: 'active'; nextAt: number }
  | { state: 'blocked' }
  | { state: 'error'; message: string }

export interface Reminders {
  support(): ReminderSupport
  /** React hook. */
  useStatus(): ReminderStatus
  /** Called directly from the tap handler (before any await), as browsers require for permission prompts. */
  requestPermission(): Promise<NotificationPermission>
  /**
   * Brings the scheduled reminder in line with the settings; called at startup, after every change and after a change
   * of language (texts in the current language: use `i18n.t`).
   */
  sync(reminder: ReminderSettings): Promise<void>
  sendTest(): Promise<void>
  /** Shown below the reminder settings (how reminders work, privacy); called when rendering. */
  note(): string
}

const PlatformContext = createContext<Platform | null>(null)
export const PlatformProvider = PlatformContext.Provider

export function usePlatform(): Platform {
  const platform = useContext(PlatformContext)
  if (!platform) throw new Error('usePlatform outside PlatformProvider')
  return platform
}
