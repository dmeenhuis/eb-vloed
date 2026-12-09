import { describe, expect, it } from 'vitest'
import { isValidTimeZone, nextOccurrence, zonedTimeToUtc, type Schedule } from './schedule'

const AMS = 'Europe/Amsterdam'
const every: Schedule['days'] = [1, 2, 3, 4, 5, 6, 7]
const iso = (ms: number) => new Date(ms).toISOString()

describe('zonedTimeToUtc', () => {
  it('handles winter and summer time', () => {
    expect(iso(zonedTimeToUtc(2026, 11, 26, 21, 0, AMS))).toBe('2026-11-26T20:00:00.000Z') // CET, UTC+1
    expect(iso(zonedTimeToUtc(2026, 7, 1, 21, 0, AMS))).toBe('2026-07-01T19:00:00.000Z') // CEST, UTC+2
    expect(iso(zonedTimeToUtc(2026, 11, 26, 21, 0, 'America/New_York'))).toBe('2026-11-27T02:00:00.000Z')
  })
})

describe('nextOccurrence', () => {
  const schedule: Schedule = { time: '21:00', timezone: AMS, days: every }

  it('is later today when the time has not passed yet', () => {
    expect(iso(nextOccurrence(schedule, Date.parse('2026-11-26T10:00:00Z')))).toBe('2026-11-26T20:00:00.000Z')
  })

  it('is tomorrow when the time has passed (or is exactly now)', () => {
    expect(iso(nextOccurrence(schedule, Date.parse('2026-11-26T20:00:00Z')))).toBe('2026-11-27T20:00:00.000Z')
    expect(iso(nextOccurrence(schedule, Date.parse('2026-11-26T22:30:00Z')))).toBe('2026-11-27T20:00:00.000Z')
  })

  it('uses the local date, not the UTC date', () => {
    // 23:30 UTC on the 26th is already 00:30 on the 27th in Amsterdam.
    const early: Schedule = { ...schedule, time: '08:00' }
    expect(iso(nextOccurrence(early, Date.parse('2026-11-26T23:30:00Z')))).toBe('2026-11-27T07:00:00.000Z')
  })

  it('only fires on the selected weekdays', () => {
    // Thursday 26 Nov 2026; weekend only → Saturday 28 Nov.
    const weekend: Schedule = { ...schedule, days: [6, 7] }
    expect(iso(nextOccurrence(weekend, Date.parse('2026-11-26T10:00:00Z')))).toBe('2026-11-28T20:00:00.000Z')
    // After Sunday evening → next Saturday.
    expect(iso(nextOccurrence(weekend, Date.parse('2026-11-29T21:00:00Z')))).toBe('2026-12-05T20:00:00.000Z')
  })

  it('keeps the local time across a DST change', () => {
    // Clocks go back on Sunday 25 Oct 2026 in the Netherlands.
    const sat = nextOccurrence(schedule, Date.parse('2026-10-24T10:00:00Z'))
    const sun = nextOccurrence(schedule, sat)
    expect(iso(sat)).toBe('2026-10-24T19:00:00.000Z')
    expect(iso(sun)).toBe('2026-10-25T20:00:00.000Z')
  })

  it('throws without days', () => {
    expect(() => nextOccurrence({ ...schedule, days: [] }, Date.now())).toThrow()
  })
})

describe('isValidTimeZone', () => {
  it('accepts IANA zones and rejects garbage', () => {
    expect(isValidTimeZone(AMS)).toBe(true)
    expect(isValidTimeZone('Mars/Olympus')).toBe(false)
  })
})
