// Public API of the shared app, used by apps/web and apps/native.
export { App } from './App'
export type { Platform, Reminders, ReminderStatus, ReminderSupport, Storage } from './platform'
export { Button, Card, cx } from './components/ui'
export { getLanguage, i18n, initialLanguage, type Lang } from './i18n'
export { Trans, useTranslation } from 'react-i18next'
export { navigate } from './lib/route'
export type { DayEntry, ISODate, ReminderSettings, Settings } from './lib/types'
