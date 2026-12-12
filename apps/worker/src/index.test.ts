import { describe, expect, it } from 'vitest'
import { parseSubscriptionRequest } from './index'

const request = (extra: Record<string, unknown> = {}) => ({
  subscription: { endpoint: 'https://fcm.googleapis.com/fcm/send/abc', keys: { p256dh: 'BPx-key_1', auth: 'auth_1' } },
  time: '21:00',
  timezone: 'Europe/Amsterdam',
  days: [3, 1, 1],
  ...extra,
})

describe('parseSubscriptionRequest', () => {
  it('reads the schedule', () => {
    expect(parseSubscriptionRequest(request()).schedule).toEqual({ time: '21:00', timezone: 'Europe/Amsterdam', days: [1, 3] })
  })

  it('takes the language, Dutch when missing (older app versions) or unknown', () => {
    expect(parseSubscriptionRequest(request({ lang: 'en' })).lang).toBe('en')
    expect(parseSubscriptionRequest(request()).lang).toBe('nl')
    expect(parseSubscriptionRequest(request({ lang: 'de' })).lang).toBe('nl')
  })

  it('rejects endpoints that are not push services', () => {
    const bad = request({ subscription: { endpoint: 'https://example.com/x', keys: { p256dh: 'a', auth: 'b' } } })
    expect(() => parseSubscriptionRequest(bad)).toThrow('Invalid endpoint')
  })
})
