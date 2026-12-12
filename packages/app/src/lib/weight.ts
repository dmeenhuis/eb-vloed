import { locale } from '../i18n'
import type { DayEntry, ISODate } from './types'

export const WEIGHT_MIN = 20
export const WEIGHT_MAX = 350
export const WEIGHT_STEP = 0.1

const round1 = (n: number) => Math.round(n * 10) / 10

/** Decimal separators keyboards may produce: comma, Arabic decimal separator/comma, low quote that looks like a comma. */
const SEPARATORS = /[,\u066b\u060c\u201a]/g

/**
 * Parses "68,4", "68.4" or "68" to kg. Undefined when empty or out of range.
 * Tolerant of what mobile keyboards produce: spaces around the comma (e.g. Gboard's auto-space after punctuation),
 * full-width or look-alike characters and a trailing "kg".
 */
export function parseWeight(text: string): number | undefined {
  const s = text
    .normalize('NFKC') // full-width digits and punctuation → ASCII
    .toLowerCase()
    .replace(/\s+/g, '')
    .replace(/kg$/, '')
    .replace(SEPARATORS, '.')
  if (!/^\d{1,3}(\.\d*)?$/.test(s)) return undefined
  const n = round1(Number(s))
  return n >= WEIGHT_MIN && n <= WEIGHT_MAX ? n : undefined
}

const formatters = new Map<string, Intl.NumberFormat>()
const formatter = () => {
  const loc = locale()
  let f = formatters.get(loc)
  if (!f) formatters.set(loc, (f = new Intl.NumberFormat(loc, { minimumFractionDigits: 1, maximumFractionDigits: 1 })))
  return f
}

export const formatWeight = (kg: number) => formatter().format(kg)

/** "+0,3" / "−0,3" / "±0,0" (with the decimal separator of the current language) */
export function formatWeightDelta(kg: number): string {
  const d = round1(kg)
  if (d === 0) return `±${formatter().format(0)}`
  return `${d > 0 ? '+' : '−'}${formatter().format(Math.abs(d))}`
}

export function stepWeight(kg: number, direction: 1 | -1): number {
  return Math.min(WEIGHT_MAX, Math.max(WEIGHT_MIN, round1(kg + direction * WEIGHT_STEP)))
}

/** Most recent weighing strictly before the date. */
export function previousWeight(entries: Map<ISODate, DayEntry>, date: ISODate): { date: ISODate; weight: number } | undefined {
  let best: { date: ISODate; weight: number } | undefined
  for (const e of entries.values()) {
    if (e.weight !== undefined && e.date < date && (!best || e.date > best.date)) best = { date: e.date, weight: e.weight }
  }
  return best
}

export const hasWeightData = (entries: Map<ISODate, DayEntry>) => [...entries.values()].some((e) => e.weight !== undefined)
