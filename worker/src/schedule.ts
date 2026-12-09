/** 1 = Monday … 7 = Sunday */
export type Weekday = 1 | 2 | 3 | 4 | 5 | 6 | 7

export interface Schedule {
  /** Local wall-clock time, "HH:MM". */
  time: string
  /** IANA time zone, e.g. "Europe/Amsterdam". */
  timezone: string
  days: Weekday[]
}

export const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/

export function isValidTimeZone(timeZone: string): boolean {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone })
    return true
  } catch {
    return false
  }
}

/** Wall-clock parts of an instant in a time zone. */
function localParts(instant: number, timeZone: string) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
    second: 'numeric',
  }).formatToParts(new Date(instant))
  const get = (type: Intl.DateTimeFormatPartTypes) => Number(parts.find((p) => p.type === type)!.value)
  return { year: get('year'), month: get('month'), day: get('day'), hour: get('hour'), minute: get('minute'), second: get('second') }
}

/** Offset of the time zone at an instant, in ms (local time minus UTC). */
function offsetAt(instant: number, timeZone: string): number {
  const p = localParts(instant, timeZone)
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second)
  return asUtc - Math.floor(instant / 1000) * 1000
}

/** The instant at which the given local date and time occur in the time zone. */
export function zonedTimeToUtc(year: number, month: number, day: number, hour: number, minute: number, timeZone: string): number {
  const wallClock = Date.UTC(year, month - 1, day, hour, minute)
  let instant = wallClock - offsetAt(wallClock, timeZone)
  // Around DST changes the offset at the guess can differ from the offset at the result; correct once.
  const corrected = offsetAt(instant, timeZone)
  if (wallClock - corrected !== instant) instant = wallClock - corrected
  return instant
}

/** First moment strictly after `after` that matches the schedule. */
export function nextOccurrence(schedule: Schedule, after: number): number {
  const [hour, minute] = schedule.time.split(':').map(Number)
  const today = localParts(after, schedule.timezone)
  for (let i = 0; i <= 7; i++) {
    const date = new Date(Date.UTC(today.year, today.month - 1, today.day + i))
    const weekday = (((date.getUTCDay() + 6) % 7) + 1) as Weekday
    if (!schedule.days.includes(weekday)) continue
    const at = zonedTimeToUtc(date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate(), hour, minute, schedule.timezone)
    if (at > after) return at
  }
  throw new Error('Schedule has no days')
}
