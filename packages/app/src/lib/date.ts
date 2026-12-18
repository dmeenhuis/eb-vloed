import { i18n, locale } from '../i18n'
import type { ISODate } from './types'

const pad = (n: number) => String(n).padStart(2, '0')

export function toISO(d: Date): ISODate {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

export function fromISO(iso: ISODate): Date {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(y, m - 1, d)
}

export function today(): ISODate {
  return toISO(new Date())
}

export function addDays(iso: ISODate, days: number): ISODate {
  const d = fromISO(iso)
  d.setDate(d.getDate() + days)
  return toISO(d)
}

/** Whole calendar days from a to b (b - a). DST-safe. */
export function diffDays(a: ISODate, b: ISODate): number {
  const [ay, am, ad] = a.split('-').map(Number)
  const [by, bm, bd] = b.split('-').map(Number)
  return Math.round((Date.UTC(by, bm - 1, bd) - Date.UTC(ay, am - 1, ad)) / 86_400_000)
}

/** 1 = Monday … 7 = Sunday */
export const isoWeekday = (iso: ISODate) => ((fromISO(iso).getDay() + 6) % 7) + 1

export function isValidISO(iso: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(iso) && toISO(fromISO(iso)) === iso
}

const formatters = new Map<string, Intl.DateTimeFormat>()
const fmt = (opts: Intl.DateTimeFormatOptions) => {
  const key = `${locale()}|${JSON.stringify(opts)}`
  let f = formatters.get(key)
  if (!f) formatters.set(key, (f = new Intl.DateTimeFormat(locale(), opts)))
  return f
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

export const formatWeekday = (iso: ISODate) => cap(fmt({ weekday: 'long' }).format(fromISO(iso)))
/** The weekday as written within a sentence: "Thursday", "donderdag". */
export const weekdayName = (iso: ISODate) => fmt({ weekday: 'long' }).format(fromISO(iso))
export const formatWeekdayShort = (iso: ISODate) => fmt({ weekday: 'short' }).format(fromISO(iso)).replace('.', '')
export const formatDayMonth = (iso: ISODate) => fmt({ day: 'numeric', month: 'long' }).format(fromISO(iso))
export const formatDayMonthShort = (iso: ISODate) => fmt({ day: 'numeric', month: 'short' }).format(fromISO(iso)).replace('.', '')
export const formatDayMonthYear = (iso: ISODate) => fmt({ day: 'numeric', month: 'long', year: 'numeric' }).format(fromISO(iso))
export const formatMonthYear = (d: Date) => cap(fmt({ month: 'long', year: 'numeric' }).format(d))
export const formatTime = (at: number | Date) => fmt({ hour: '2-digit', minute: '2-digit' }).format(at)
export const formatDateTime = (at: number | Date) =>
  fmt({ day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }).format(at).replace('.', '')

/** Number with the decimal separator of the current language. */
export const formatNumber = (n: number, decimals = 1) =>
  new Intl.NumberFormat(locale(), { minimumFractionDigits: 0, maximumFractionDigits: decimals }).format(n)

/** An average, always with one decimal: "2,5", "4,0". */
export const formatAverage = (n: number) => new Intl.NumberFormat(locale(), { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(n)

export function relativeDayLabel(iso: ISODate, ref: ISODate = today()): string | undefined {
  const d = diffDays(ref, iso)
  if (d === 0) return i18n.t('common.today')
  if (d === -1) return i18n.t('common.yesterday')
  if (d === -2) return i18n.t('common.dayBeforeYesterday')
  return undefined
}

/** Days of the calendar grid for a month, weeks starting on Monday. */
export function monthGrid(year: number, month: number): ISODate[] {
  const first = new Date(year, month, 1)
  const offset = (first.getDay() + 6) % 7
  const start = toISO(new Date(year, month, 1 - offset))
  const daysInMonth = new Date(year, month + 1, 0).getDate()
  const cells = Math.ceil((offset + daysInMonth) / 7) * 7
  return Array.from({ length: cells }, (_, i) => addDays(start, i))
}
