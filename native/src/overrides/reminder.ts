import { useSyncExternalStore } from 'react'
import { App } from '@capacitor/app'
import { Capacitor } from '@capacitor/core'
import { LocalNotifications, type LocalNotificationSchema } from '@capacitor/local-notifications'
import { navigate } from '@web/lib/route'
import type { ReminderStatus, ReminderSupport } from '@web/lib/reminder'
import type { ReminderSettings } from '@web/lib/types'

export type { ReminderStatus, ReminderSupport } from '@web/lib/reminder'

/**
 * Native reminders are local notifications: the OS fires them at the chosen time and weekdays, also when the app
 * hasn't been opened in a while, after a reboot and without internet. No server is involved.
 * One repeating notification per weekday (iOS: a repeating calendar trigger; Android: an alarm that reschedules itself).
 */

const native = Capacitor.isNativePlatform()

const CHANNEL = 'herinnering'
const TEST_ID = 1000
/** 1 = Monday … 7 = Sunday */
const reminderId = (day: number) => 1000 + day
const REMINDER_IDS = [1, 2, 3, 4, 5, 6, 7].map(reminderId)

const TITLE = 'Eb & Vloed'
const BODY = 'Hoe was je dag? Vul je dagboek even in.'

export const REMINDER_NOTE = 'De herinnering wordt door je telefoon zelf ingepland. Er komt geen server aan te pas en je dagboek blijft op dit apparaat.'

export function reminderSupport(): ReminderSupport {
  return native ? 'ok' : 'unsupported'
}

let status: ReminderStatus = { state: 'off' }
const listeners = new Set<() => void>()
const setStatus = (s: ReminderStatus) => {
  status = s
  listeners.forEach((l) => l())
}
const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => listeners.delete(l)
}
export const useReminderStatus = () => useSyncExternalStore(subscribe, () => status)

export const currentTimeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone

export async function requestReminderPermission(): Promise<NotificationPermission> {
  const { display } = await LocalNotifications.requestPermissions()
  return display === 'granted' ? 'granted' : display === 'denied' ? 'denied' : 'default'
}

/** Capacitor counts weekdays from Sunday = 1. */
const capacitorWeekday = (day: number) => (day % 7) + 1

/** First moment after `now` that matches the schedule, in local time. */
function nextOccurrence({ time, days }: Pick<ReminderSettings, 'time' | 'days'>, now = new Date()): number | undefined {
  const [hour, minute] = time.split(':').map(Number)
  for (let i = 0; i <= 7; i++) {
    const at = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i, hour, minute)
    const weekday = ((at.getDay() + 6) % 7) + 1
    if (days.includes(weekday) && at > now) return at.getTime()
  }
  return undefined
}

const notification = (id: number, extra: Partial<LocalNotificationSchema> = {}): LocalNotificationSchema => ({
  id,
  title: TITLE,
  body: BODY,
  channelId: CHANNEL,
  smallIcon: 'ic_stat_notification',
  iconColor: '#e11d48',
  extra: { url: '/' },
  isExactNotification: false,
  ...extra,
})

/**
 * Android: exact alarms need "Alarms & reminders" access (granted by default up to Android 13, opt-in in the system
 * settings from Android 14). Without it the OS may deliver a reminder up to an hour late. Never prompts: asking would
 * open a settings screen on every sync.
 */
async function exactAlarms(): Promise<boolean> {
  if (Capacitor.getPlatform() !== 'android') return false
  const { exact_alarm } = await LocalNotifications.checkExactNotificationSetting().catch(() => ({ exact_alarm: 'denied' }))
  return exact_alarm === 'granted'
}

let setupDone: Promise<void> | undefined

function setup(): Promise<void> {
  setupDone ??= (async () => {
    if (Capacitor.getPlatform() === 'android') {
      await LocalNotifications.createChannel({
        id: CHANNEL,
        name: 'Dagelijkse herinnering',
        description: 'Een melding om je dagboek in te vullen',
        importance: 4,
        visibility: 1,
      })
    }
    // Tapping a reminder opens today's diary page.
    await LocalNotifications.addListener('localNotificationActionPerformed', ({ notification }) => {
      navigate((notification.extra as { url?: string } | undefined)?.url ?? '/')
    })
    // Permission may have changed in the system settings, or the time zone after travelling.
    await App.addListener('resume', () => {
      if (last) void syncReminder(last)
    })
  })()
  return setupDone
}

let last: ReminderSettings | undefined

/**
 * Brings the scheduled notifications in line with the settings. Runs at startup, after every change and whenever
 * the app returns to the foreground.
 */
async function reconcile(reminder: ReminderSettings): Promise<void> {
  if (!native) return
  await setup()
  // Opening the app counts as having seen the reminder.
  await LocalNotifications.removeAllDeliveredNotifications().catch(() => {})

  const pending = await LocalNotifications.getPending()
  const ours = pending.notifications.filter((n) => REMINDER_IDS.includes(n.id))
  if (ours.length) await LocalNotifications.cancel({ notifications: ours.map(({ id }) => ({ id })) })

  if (!reminder.enabled) {
    setStatus({ state: 'off' })
    return
  }
  if ((await LocalNotifications.checkPermissions()).display !== 'granted') {
    setStatus({ state: 'blocked' })
    return
  }

  setStatus({ state: 'syncing' })
  const [hour, minute] = reminder.time.split(':').map(Number)
  const isExactNotification = await exactAlarms()
  await LocalNotifications.schedule({
    notifications: reminder.days.map((day) =>
      notification(reminderId(day), {
        schedule: { on: { weekday: capacitorWeekday(day), hour, minute, second: 0 }, allowWhileIdle: true },
        isExactNotification,
      }),
    ),
  })
  const nextAt = nextOccurrence(reminder)
  setStatus(nextAt ? { state: 'active', nextAt } : { state: 'off' })
}

let queue = Promise.resolve()

/** Serialized, so quick successive changes can't interleave cancel/schedule. */
export function syncReminder(reminder: ReminderSettings): Promise<void> {
  last = reminder
  queue = queue.then(() => reconcile(reminder)).catch((e: Error) => setStatus({ state: 'error', message: e.message }))
  return queue
}

export async function sendTestNotification(): Promise<void> {
  await setup()
  await LocalNotifications.schedule({
    notifications: [
      notification(TEST_ID, {
        body: 'Testmelding: je herinneringen werken!',
        extra: { url: '/instellingen' },
        schedule: { at: new Date(Date.now() + 3000), allowWhileIdle: true },
      }),
    ],
  })
}
