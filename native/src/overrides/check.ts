/**
 * Compile-time check that every override (see vite.config.ts) provides all exports of the web module it replaces,
 * with compatible types. TypeScript checks the shared web source against the web modules, so a missing or changed
 * export would otherwise only show up at runtime.
 */
import type * as WebBackup from '@web/lib/backup'
import type * as WebDb from '@web/lib/db'
import type * as WebPlatform from '@web/lib/platform'
import type * as WebReminder from '@web/lib/reminder'
import type * as WebUpdatePrompt from '@web/components/UpdatePrompt'
import type * as Backup from './backup'
import type * as Db from './db'
import type * as Platform from './platform'
import type * as Reminder from './reminder'
import type * as UpdatePrompt from './UpdatePrompt'

type Assert<T extends true> = T
type Implements<Override, Web> = Override extends Web ? true : false

export type Checks = [
  Assert<Implements<typeof Backup, typeof WebBackup>>,
  Assert<Implements<typeof Db, typeof WebDb>>,
  Assert<Implements<typeof Platform, typeof WebPlatform>>,
  Assert<Implements<typeof Reminder, typeof WebReminder>>,
  Assert<Implements<typeof UpdatePrompt, typeof WebUpdatePrompt>>,
]
