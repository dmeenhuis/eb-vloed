import { i18n } from '../i18n'
import { addDays, diffDays, formatDayMonthShort } from './date'
import { SCORE_IDS, scoreLabel } from './fields'
import { symptomLabel } from './symptoms'
import { hasWeightData } from './weight'
import type { DayEntry, ISODate, Settings } from './types'

export interface Metric {
  id: string
  label: string
  kind: 'score' | 'symptom' | 'weight'
  /** Fixed scale for scores and symptoms; weight scales to the data (see valueDomain). */
  min: number
  max: number
  get(e?: DayEntry): number | undefined
}

/** Tracked symptoms first (in their order), then untracked ones that still have recorded values. */
export function reportedSymptoms(settings: Settings, entries: Map<ISODate, DayEntry>): string[] {
  const withData = new Set<string>()
  for (const e of entries.values()) for (const [id, v] of Object.entries(e.symptoms ?? {})) if (v !== undefined) withData.add(id)
  const extra = [...withData].filter((id) => !settings.symptoms.includes(id)).sort((a, b) => symptomLabel(a, settings).localeCompare(symptomLabel(b, settings)))
  return [...settings.symptoms, ...extra]
}

export const WEIGHT_METRIC: Metric = {
  id: 'gewicht',
  get label() {
    return i18n.t('weight')
  },
  kind: 'weight',
  min: 0,
  max: 0,
  get: (e) => e?.weight,
}

export function getMetrics(settings: Settings, entries: Map<ISODate, DayEntry>): Metric[] {
  const weight = settings.trackWeight || hasWeightData(entries) ? [WEIGHT_METRIC] : []
  return [
    ...SCORE_IDS.map((id): Metric => ({ id, label: scoreLabel(id), kind: 'score', min: 1, max: 5, get: (e) => e?.scores?.[id] })),
    ...reportedSymptoms(settings, entries).map(
      (id): Metric => ({ id, label: symptomLabel(id, settings), kind: 'symptom', min: 0, max: 3, get: (e) => e?.symptoms?.[id] }),
    ),
    ...weight,
  ]
}

export interface Domain {
  min: number
  max: number
  step: number
}

/** Y-axis range: fixed for scores/symptoms, otherwise a padded range with a "nice" step (1, 2, 5, 10 …). */
export function valueDomain(metric: Metric, values: number[]): Domain {
  if (metric.kind !== 'weight') return { min: metric.min, max: metric.max, step: 1 }
  if (!values.length) return { min: 60, max: 70, step: 2 }
  const lo = Math.min(...values)
  const hi = Math.max(...values)
  const span = Math.max(hi - lo, 2)
  const step = [0.5, 1, 2, 5, 10, 20].find((s) => span / s <= 4) ?? 50
  const min = Math.floor((lo - span * 0.15) / step) * step
  const max = Math.ceil((hi + span * 0.15) / step) * step
  return { min, max: max > min ? max : min + step, step }
}

export const dateRange = (from: string, to: string) => Array.from({ length: Math.max(diffDays(from, to) + 1, 0) }, (_, i) => addDays(from, i))

export const shortDate = formatDayMonthShort

/** Days before and after a dose change that are compared. */
export const COMPARE_DAYS = 14
/** Fewer filled-in days than this on either side: too little to compare. */
export const COMPARE_MIN_DAYS = 3

export interface Average {
  avg?: number
  /** Days with a value. */
  days: number
}

export function averageOf(metric: Metric, entries: Map<ISODate, DayEntry>, dates: ISODate[]): Average {
  const values = dates.flatMap((d) => {
    const v = metric.get(entries.get(d))
    return v === undefined ? [] : [v]
  })
  return { avg: values.length ? values.reduce((a, b) => a + b, 0) / values.length : undefined, days: values.length }
}

/**
 * Average of a metric in the COMPARE_DAYS before a date and from that date on (up to today), e.g. around a dose change.
 * `enough` is false when either side has fewer than COMPARE_MIN_DAYS filled-in days.
 */
export function compareAround(metric: Metric, entries: Map<ISODate, DayEntry>, date: ISODate, today: ISODate) {
  const before = averageOf(metric, entries, dateRange(addDays(date, -COMPARE_DAYS), addDays(date, -1)))
  const lastAfter = addDays(date, COMPARE_DAYS - 1)
  const after = averageOf(metric, entries, dateRange(date, lastAfter < today ? lastAfter : today))
  return { before, after, enough: before.days >= COMPARE_MIN_DAYS && after.days >= COMPARE_MIN_DAYS }
}
