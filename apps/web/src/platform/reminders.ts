import { useSyncExternalStore } from 'react'
import type { ReminderSettings, Reminders, ReminderStatus, ReminderSupport } from '@eb-en-vloed/app'
import { isIOS, isStandalone } from './device'

const API = import.meta.env.VITE_PUSH_API_URL?.replace(/\/+$/, '')

function reminderSupport(): ReminderSupport {
  if (!API) return 'not-configured'
  if (isIOS() && !isStandalone()) return 'ios-install'
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return 'unsupported'
  return 'ok'
}

/** Shown below the reminder settings. */
const REMINDER_NOTE =
  'De melding wordt verstuurd door een kleine server. Die kent alleen het tijdstip, je tijdzone en een anonieme push-sleutel; je dagboek blijft op dit apparaat.'

const reminderPermission = (): NotificationPermission => ('Notification' in window ? Notification.permission : 'denied')

/** Call directly from the tap handler (before any await), otherwise browsers ignore the request. */
function requestReminderPermission(): Promise<NotificationPermission> {
  if (reminderPermission() === 'granted') return Promise.resolve('granted')
  return Notification.requestPermission()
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
const useReminderStatus = () => useSyncExternalStore(subscribe, () => status)

async function api<T>(path: string, method: string, body?: unknown): Promise<T> {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: body ? { 'content-type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  })
  const data = (await res.json().catch(() => ({}))) as T & { error?: string }
  if (!res.ok) throw new Error(data.error ?? `HTTP ${res.status}`)
  return data
}

let publicKey: Promise<string> | undefined
const serverKey = () => (publicKey ??= api<{ publicKey: string }>('/api/config', 'GET').then((c) => c.publicKey))

function base64UrlToBytes(value: string): Uint8Array<ArrayBuffer> {
  const base64 = value.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(value.length / 4) * 4, '=')
  return Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))
}

const sameKey = (a: ArrayBuffer | null | undefined, b: Uint8Array) => !!a && a.byteLength === b.byteLength && new Uint8Array(a).every((v, i) => v === b[i])

async function serviceWorker(): Promise<ServiceWorkerRegistration> {
  const timeout = new Promise<never>((_, reject) =>
    setTimeout(() => reject(new Error('De service worker is niet actief. Herinneringen werken alleen in de gebouwde app.')), 8000),
  )
  return Promise.race([navigator.serviceWorker.ready, timeout])
}

async function pushSubscription(reg: ServiceWorkerRegistration): Promise<PushSubscription> {
  const key = base64UrlToBytes(await serverKey())
  const existing = await reg.pushManager.getSubscription()
  if (existing && sameKey(existing.options.applicationServerKey, key)) return existing
  // Different server key (e.g. keys were rotated): start over.
  await existing?.unsubscribe()
  return reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key })
}

const currentTimeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone

/**
 * Brings the push subscription on the server in line with the settings. Runs at startup and after every change,
 * so a new time zone, a restored backup or a revoked subscription are picked up automatically.
 */
async function reconcile(reminder: ReminderSettings): Promise<void> {
  if (reminderSupport() !== 'ok') return
  const reg = await serviceWorker()

  if (!reminder.enabled) {
    const existing = await reg.pushManager.getSubscription()
    if (existing) {
      // If this fails (offline), the push service rejects future pushes and the server cleans up by itself.
      await api('/api/subscription', 'DELETE', { endpoint: existing.endpoint }).catch(() => {})
      await existing.unsubscribe()
    }
    setStatus({ state: 'off' })
    return
  }

  if (reminderPermission() !== 'granted') {
    setStatus({ state: 'blocked' })
    return
  }

  setStatus({ state: 'syncing' })
  const sub = await pushSubscription(reg)
  const { nextAt } = await api<{ nextAt: number }>('/api/subscription', 'PUT', {
    subscription: sub.toJSON(),
    time: reminder.time,
    timezone: currentTimeZone(),
    days: reminder.days,
  })
  setStatus({ state: 'active', nextAt })
}

let queue = Promise.resolve()

/** Serialized, so quick successive changes can't interleave subscribe/unsubscribe. */
function syncReminder(reminder: ReminderSettings): Promise<void> {
  queue = queue
    .then(() => reconcile(reminder))
    .catch((e: Error) => setStatus({ state: 'error', message: navigator.onLine ? e.message : 'Geen internetverbinding.' }))
  return queue
}

async function sendTestNotification(): Promise<void> {
  const reg = await serviceWorker()
  const sub = await reg.pushManager.getSubscription()
  if (!sub) throw new Error('Herinnering is nog niet actief.')
  const result = await api<{ ok: boolean; status?: number }>('/api/test', 'POST', { endpoint: sub.endpoint })
  if (!result.ok) throw new Error(`De pushdienst weigerde de melding (${result.status ?? 'onbekend'}).`)
}

/** Daily reminder via Web Push, sent by the push worker (apps/worker). */
export const reminders: Reminders = {
  support: reminderSupport,
  useStatus: useReminderStatus,
  requestPermission: requestReminderPermission,
  sync: syncReminder,
  sendTest: sendTestNotification,
  note: REMINDER_NOTE,
}
