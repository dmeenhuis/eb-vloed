import { buildPushPayload, type PushSubscription } from '@block65/webcrypto-web-push'
import { isValidTimeZone, nextOccurrence, TIME_PATTERN, type Schedule, type Weekday } from './schedule'

export interface Env {
  DB: D1Database
  VAPID_PUBLIC_KEY: string
  VAPID_PRIVATE_KEY: string
  /** "mailto:" or https URL push services can use to contact the sender. */
  VAPID_SUBJECT: string
  /** Comma-separated origins of the app, e.g. "https://example.com". */
  ALLOWED_ORIGINS: string
}

interface Row {
  id: string
  endpoint: string
  p256dh: string
  auth: string
  time: string
  timezone: string
  days: string
  next_at: number
  last_test_at: number | null
  lang: Lang
}

type Lang = 'nl' | 'en'
const LANGS: Lang[] = ['nl', 'en']

interface Notification {
  title: string
  body: string
  url: string
  tag: string
  lang: Lang
}

const REMINDER: Record<Lang, Notification> = {
  nl: { title: 'Eb & Vloed', body: 'Hoe was je dag? Vul je dagboek even in.', url: './#/', tag: 'daily-reminder', lang: 'nl' },
  en: { title: 'Eb & Vloed', body: 'How was your day? Take a moment to fill in your diary.', url: './#/', tag: 'daily-reminder', lang: 'en' },
}
const TEST: Record<Lang, Notification> = {
  nl: { title: 'Eb & Vloed', body: 'Testmelding: je herinneringen werken!', url: './#/instellingen', tag: 'test', lang: 'nl' },
  en: { title: 'Eb & Vloed', body: 'Test notification: your reminders work!', url: './#/instellingen', tag: 'test', lang: 'en' },
}

const langOf = (row: Row): Lang => (LANGS.includes(row.lang) ? row.lang : 'nl')

/** Reminders that are more than this late (e.g. after an outage) are skipped instead of sent. */
const MAX_LATENESS_MS = 2 * 60 * 60 * 1000
/** Undelivered reminders expire after this (phone off / offline). */
const REMINDER_TTL_S = 4 * 60 * 60
/** Stay well below the subrequest limit of a single (free plan) invocation; the rest goes in the next run. */
const BATCH_SIZE = 40
const MAX_SUBSCRIPTIONS = 1000
const TEST_COOLDOWN_MS = 10_000

/** Only real push services, so the worker can't be used to send requests to arbitrary URLs. */
const PUSH_HOSTS = ['fcm.googleapis.com', 'push.services.mozilla.com', 'notify.windows.com', 'push.apple.com']

export default {
  async fetch(request, env) {
    const cors = corsHeaders(request, env)
    if (request.method === 'OPTIONS') return new Response(null, { status: cors ? 204 : 403, headers: cors ?? {} })
    if (request.headers.has('Origin') && !cors) return json({ error: 'Origin not allowed' }, 403)

    try {
      const response = await route(request, env)
      for (const [k, v] of Object.entries(cors ?? {})) response.headers.set(k, v)
      return response
    } catch (e) {
      if (e instanceof HttpError) return json({ error: e.message }, e.status, cors)
      console.error(e)
      return json({ error: 'Internal error' }, 500, cors)
    }
  },

  async scheduled(controller, env, ctx) {
    ctx.waitUntil(sendDueReminders(env, controller.scheduledTime))
  },
} satisfies ExportedHandler<Env>

async function route(request: Request, env: Env): Promise<Response> {
  const { pathname } = new URL(request.url)
  const key = `${request.method} ${pathname}`
  switch (key) {
    case 'GET /api/config':
      return json({ publicKey: env.VAPID_PUBLIC_KEY })
    case 'PUT /api/subscription':
      return json(await saveSubscription(env, await request.json()))
    case 'DELETE /api/subscription': {
      const { endpoint } = (await request.json()) as { endpoint?: unknown }
      if (typeof endpoint !== 'string') throw new HttpError(400, 'endpoint missing')
      await env.DB.prepare('DELETE FROM subscriptions WHERE id = ?').bind(await idFor(endpoint)).run()
      return json({ ok: true })
    }
    case 'POST /api/test':
      return json(await sendTest(env, await request.json()))
    default:
      throw new HttpError(404, 'Not found')
  }
}

// --- API ---

async function saveSubscription(env: Env, body: unknown): Promise<{ nextAt: number }> {
  const { subscription, schedule, lang } = parseSubscriptionRequest(body)
  const id = await idFor(subscription.endpoint)
  const now = Date.now()
  const nextAt = nextOccurrence(schedule, now)

  const existing = await env.DB.prepare('SELECT 1 FROM subscriptions WHERE id = ?').bind(id).first()
  if (!existing) {
    const count = await env.DB.prepare('SELECT COUNT(*) AS n FROM subscriptions').first<number>('n')
    if ((count ?? 0) >= MAX_SUBSCRIPTIONS) throw new HttpError(429, 'Too many subscriptions')
  }

  await env.DB.prepare(
    `INSERT INTO subscriptions (id, endpoint, p256dh, auth, time, timezone, days, next_at, created_at, updated_at, lang)
     VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?9, ?10)
     ON CONFLICT (id) DO UPDATE SET p256dh = ?3, auth = ?4, time = ?5, timezone = ?6, days = ?7, next_at = ?8, updated_at = ?9, lang = ?10`,
  )
    .bind(id, subscription.endpoint, subscription.keys.p256dh, subscription.keys.auth, schedule.time, schedule.timezone, schedule.days.join(','), nextAt, now, lang)
    .run()

  return { nextAt }
}

async function sendTest(env: Env, body: unknown): Promise<{ ok: boolean; status?: number }> {
  const endpoint = (body as { endpoint?: unknown })?.endpoint
  if (typeof endpoint !== 'string') throw new HttpError(400, 'endpoint missing')
  const row = await env.DB.prepare('SELECT * FROM subscriptions WHERE id = ?').bind(await idFor(endpoint)).first<Row>()
  if (!row) throw new HttpError(404, 'Subscription not found')
  const now = Date.now()
  if (row.last_test_at && now - row.last_test_at < TEST_COOLDOWN_MS) throw new HttpError(429, 'Wait a moment before sending another test')
  await env.DB.prepare('UPDATE subscriptions SET last_test_at = ? WHERE id = ?').bind(now, row.id).run()

  const result = await sendPush(env, row, TEST[langOf(row)], 60)
  if (result.gone) await env.DB.prepare('DELETE FROM subscriptions WHERE id = ?').bind(row.id).run()
  return { ok: result.ok, status: result.status }
}

// --- Cron ---

export async function sendDueReminders(env: Env, now: number): Promise<{ sent: number; skipped: number; removed: number; failed: number }> {
  const { results } = await env.DB.prepare('SELECT * FROM subscriptions WHERE next_at <= ? ORDER BY next_at LIMIT ?').bind(now, BATCH_SIZE).all<Row>()
  const stats = { sent: 0, skipped: 0, removed: 0, failed: 0 }
  const updates: D1PreparedStatement[] = []

  await Promise.all(
    results.map(async (row) => {
      if (now - row.next_at > MAX_LATENESS_MS) {
        stats.skipped++
      } else {
        const result = await sendPush(env, row, REMINDER[langOf(row)], REMINDER_TTL_S)
        if (result.gone) {
          stats.removed++
          updates.push(env.DB.prepare('DELETE FROM subscriptions WHERE id = ?').bind(row.id))
          return
        }
        if (result.ok) stats.sent++
        else stats.failed++
      }
      const next = nextOccurrence(scheduleOf(row), Math.max(now, row.next_at))
      updates.push(env.DB.prepare('UPDATE subscriptions SET next_at = ? WHERE id = ?').bind(next, row.id))
    }),
  )

  if (updates.length) await env.DB.batch(updates)
  if (results.length) console.log('reminders', stats)
  return stats
}

// --- Push ---

async function sendPush(env: Env, row: Row, notification: Notification, ttl: number): Promise<{ ok: boolean; gone: boolean; status?: number }> {
  const subscription: PushSubscription = { endpoint: row.endpoint, expirationTime: null, keys: { p256dh: row.p256dh, auth: row.auth } }
  const vapid = { subject: env.VAPID_SUBJECT, publicKey: env.VAPID_PUBLIC_KEY, privateKey: env.VAPID_PRIVATE_KEY }
  try {
    const payload = await buildPushPayload({ data: { ...notification }, options: { ttl, urgency: 'normal', topic: notification.tag } }, subscription, vapid)
    const res = await fetch(row.endpoint, payload)
    // 404/410: the subscription expired or the user revoked permission.
    if (res.status === 404 || res.status === 410) return { ok: false, gone: true, status: res.status }
    if (!res.ok) console.warn('push failed', res.status, await res.text().catch(() => ''))
    return { ok: res.ok, gone: false, status: res.status }
  } catch (e) {
    console.error('push error', e)
    return { ok: false, gone: false }
  }
}

// --- Helpers ---

class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message)
  }
}

function json(data: unknown, status = 200, headers: Record<string, string> | null = null): Response {
  return new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json', ...headers } })
}

function corsHeaders(request: Request, env: Env): Record<string, string> | null {
  const origin = request.headers.get('Origin')
  const allowed = env.ALLOWED_ORIGINS.split(',').map((o) => o.trim())
  if (!origin || !allowed.includes(origin)) return null
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'GET, PUT, POST, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'content-type',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  }
}

async function idFor(endpoint: string): Promise<string> {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(endpoint))
  return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

function scheduleOf(row: Row): Schedule {
  return { time: row.time, timezone: row.timezone, days: row.days.split(',').map(Number) as Weekday[] }
}

const BASE64URL = /^[A-Za-z0-9_-]+={0,2}$/

export function parseSubscriptionRequest(body: unknown): { subscription: PushSubscription; schedule: Schedule; lang: Lang } {
  const b = body as {
    subscription?: { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } }
    time?: unknown
    timezone?: unknown
    days?: unknown
    lang?: unknown
  }
  const endpoint = b?.subscription?.endpoint
  const p256dh = b?.subscription?.keys?.p256dh
  const auth = b?.subscription?.keys?.auth
  if (typeof endpoint !== 'string' || endpoint.length > 1000 || !isPushEndpoint(endpoint)) throw new HttpError(400, 'Invalid endpoint')
  if (typeof p256dh !== 'string' || !BASE64URL.test(p256dh) || p256dh.length > 200) throw new HttpError(400, 'Invalid p256dh key')
  if (typeof auth !== 'string' || !BASE64URL.test(auth) || auth.length > 100) throw new HttpError(400, 'Invalid auth key')
  if (typeof b.time !== 'string' || !TIME_PATTERN.test(b.time)) throw new HttpError(400, 'Invalid time')
  if (typeof b.timezone !== 'string' || !isValidTimeZone(b.timezone)) throw new HttpError(400, 'Invalid timezone')
  const days = Array.isArray(b.days) ? [...new Set(b.days)] : []
  if (!days.length || !days.every((d) => Number.isInteger(d) && d >= 1 && d <= 7)) throw new HttpError(400, 'Invalid days')

  return {
    subscription: { endpoint, expirationTime: null, keys: { p256dh, auth } },
    schedule: { time: b.time, timezone: b.timezone, days: (days as Weekday[]).sort() },
    // Optional: older app versions don't send it.
    lang: LANGS.includes(b.lang as Lang) ? (b.lang as Lang) : 'nl',
  }
}

export function isPushEndpoint(endpoint: string): boolean {
  try {
    const url = new URL(endpoint)
    return url.protocol === 'https:' && PUSH_HOSTS.some((host) => url.hostname === host || url.hostname.endsWith(`.${host}`))
  } catch {
    return false
  }
}
