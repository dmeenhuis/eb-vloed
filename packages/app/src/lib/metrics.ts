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
