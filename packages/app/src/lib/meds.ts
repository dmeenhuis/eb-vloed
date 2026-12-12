import { i18n } from '../i18n'
import { diffDays } from './date'
import { MED_PRESETS, type MedPreset } from './fields'
import { slugify } from './symptoms'
import type { DayEntry, ISODate, MedId, MedSchedule } from './types'

export interface MedStatus {
  scheduled: boolean
  /** e.g. "Kuurdag 3/14" or "Stopdag 2/14" */
  hint?: string
  /** Days until the next change (start or stop) of a cyclic schedule. */
  daysUntilChange?: number
}

export function medStatus(med: MedSchedule, date: ISODate): MedStatus {
  if (!med.enabled) return { scheduled: false }
  if (med.type === 'daily') return { scheduled: true }
  const period = med.daysOn + med.daysOff
  const diff = diffDays(med.startDate, date)
  if (diff < 0 || period <= 0) return { scheduled: false, hint: i18n.t('meds.notStarted') }
  const pos = diff % period
  if (pos < med.daysOn) {
    return { scheduled: true, hint: i18n.t('meds.onDay', { day: pos + 1, total: med.daysOn }), daysUntilChange: med.daysOn - pos }
  }
  return { scheduled: false, hint: i18n.t('meds.offDay', { day: pos - med.daysOn + 1, total: med.daysOff }), daysUntilChange: period - pos }
}

/** What was (or should be) taken: explicit value if logged, otherwise the schedule. */
export function medTaken(med: MedSchedule, date: ISODate, entry?: DayEntry): boolean {
  return entry?.meds?.[med.id] ?? medStatus(med, date).scheduled
}

export function scheduledMeds(meds: MedSchedule[], date: ISODate): Partial<Record<MedId, boolean>> {
  return Object.fromEntries(meds.filter((m) => m.enabled).map((m) => [m.id, medStatus(m, date).scheduled]))
}

/** Id for medication added by name. The same name gives the same id, so removing and re-adding it keeps its history. */
export function medIdFor(name: string, existing: Pick<MedSchedule, 'id'>[]): MedId {
  const base = `med-${slugify(name) || 'x'}`
  let id = base
  for (let i = 2; existing.some((m) => m.id === id); i++) id = `${base}-${i}`
  return id
}

/** Presets that are not in the list yet, with their name in the current language. */
export function availablePresets(meds: Pick<MedSchedule, 'id'>[]): { id: MedPreset; name: string }[] {
  return MED_PRESETS.filter((id) => !meds.some((m) => m.id === id)).map((id) => ({ id, name: i18n.t(`meds.presets.${id}`) }))
}

export const dosePlaceholder = (id: MedId) =>
  (MED_PRESETS as readonly string[]).includes(id) ? i18n.t(`meds.dosePlaceholders.${id as MedPreset}`) : i18n.t('meds.dosePlaceholder')
