import { i18n } from '../i18n'
import { addDays, diffDays, formatWeekdayShort, isoWeekday, isValidISO, weekdayName } from './date'
import { MED_PRESETS, type MedPreset } from './fields'
import { slugify } from './symptoms'
import type { DayEntry, DoseChangeRecord, ISODate, MedId, MedSchedule } from './types'

export interface MedStatus {
  scheduled: boolean
  /** e.g. "Kuurdag 3/14", "Stopdag 2/14" or "Weer op donderdag" */
  hint?: string
  /** Days until the next change (start or stop) of a cyclic schedule. */
  daysUntilChange?: number
}

export function medStatus(med: MedSchedule, date: ISODate): MedStatus {
  if (!med.enabled) return { scheduled: false }
  if (med.type === 'daily') return { scheduled: true }
  if (med.type === 'weekly') {
    if (med.weekdays.includes(isoWeekday(date))) return { scheduled: true }
    const next = nextWeeklyDay(med, addDays(date, 1))
    return { scheduled: false, hint: next && i18n.t('meds.nextOn', { day: weekdayName(next) }) }
  }
  const period = med.daysOn + med.daysOff
  const diff = diffDays(med.startDate, date)
  if (diff < 0 || period <= 0) return { scheduled: false, hint: i18n.t('meds.notStarted') }
  const pos = diff % period
  if (pos < med.daysOn) {
    return { scheduled: true, hint: i18n.t('meds.onDay', { day: pos + 1, total: med.daysOn }), daysUntilChange: med.daysOn - pos }
  }
  return { scheduled: false, hint: i18n.t('meds.offDay', { day: pos - med.daysOn + 1, total: med.daysOff }), daysUntilChange: period - pos }
}

/** The first day of a weekly schedule on or after `from`. */
export function nextWeeklyDay(med: MedSchedule, from: ISODate): ISODate | undefined {
  for (let i = 0; i < 7; i++) {
    const date = addDays(from, i)
    if (med.weekdays.includes(isoWeekday(date))) return date
  }
  return undefined
}

/** The days of a weekly schedule in short form: "Mon, Thu", "ma, do". */
export function weekdaysLabel(weekdays: number[]): string {
  // 2026-01-05 is a Monday.
  return weekdays.map((d) => formatWeekdayShort(addDays('2026-01-05', d - 1))).join(', ')
}

/** What was (or should be) taken: explicit value if logged, otherwise the schedule. */
export function medTaken(med: MedSchedule, date: ISODate, entry?: DayEntry): boolean {
  return entry?.meds?.[med.id] ?? medStatus(med, date).scheduled
}

export function scheduledMeds(meds: MedSchedule[], date: ISODate): Partial<Record<MedId, boolean>> {
  return Object.fromEntries(meds.filter((m) => m.enabled).map((m) => [m.id, medStatus(m, date).scheduled]))
}

/** The dose that applied on a date: a change applies from its date on, earlier days keep their dose. */
export function doseOn(med: MedSchedule, date: ISODate): string {
  return med.doseChanges?.find((c) => date < c.date)?.previous ?? med.dose
}

export interface DoseChange {
  medId: MedId
  name: string
  /** Position in the medication's `doseChanges`. */
  index: number
  /** First day of the new dose. */
  date: ISODate
  from: string
  to: string
  note?: string
}

/** The dose changes of one medication, oldest first, with the dose before and after. */
export function medDoseChanges(med: MedSchedule): DoseChange[] {
  const changes = med.doseChanges ?? []
  return changes.map((c, index) => ({
    medId: med.id,
    name: med.name,
    index,
    date: c.date,
    from: c.previous,
    to: changes[index + 1]?.previous ?? med.dose,
    ...(c.note ? { note: c.note } : {}),
  }))
}

/** All dose changes of all medication, oldest first. */
export function doseChanges(meds: MedSchedule[]): DoseChange[] {
  return meds.flatMap(medDoseChanges).sort((a, b) => a.date.localeCompare(b.date))
}

const withChanges = (med: MedSchedule, changes: DoseChangeRecord[], dose = med.dose): MedSchedule => {
  const { doseChanges: _, ...rest } = med
  return changes.length ? { ...rest, dose, doseChanges: changes } : { ...rest, dose }
}

/**
 * Changes the latest dose: from today on (the date can be changed afterwards with setDoseChange). When the last change
 * is from today or planned, that change is updated (typing), or undone when it's back to the dose before it. An empty
 * dose (not filled in yet) is not kept as history.
 */
export function withDose(med: MedSchedule, dose: string, today: ISODate): MedSchedule {
  const changes = med.doseChanges ?? []
  const last = changes.at(-1)
  if (last && last.date >= today) return withChanges(med, dose === last.previous ? changes.slice(0, -1) : changes, dose)
  if (!med.dose.trim() || med.dose === dose) return withChanges(med, changes, dose)
  return withChanges(med, [...changes, { date: today, previous: med.dose }], dose)
}

/** The dates a change can move to: after the previous change and before the next one. The last change may be planned (in the future). */
export function doseChangeRange(med: MedSchedule, index: number): { min?: ISODate; max?: ISODate } {
  const changes = med.doseChanges ?? []
  const prev = changes[index - 1]
  const next = changes[index + 1]
  return { min: prev && addDays(prev.date, 1), max: next && addDays(next.date, -1) }
}

/** The last change, when it's planned (starts after today): the dose field then edits that planned dose. */
export function plannedDoseChange(med: MedSchedule, today: ISODate): DoseChangeRecord | undefined {
  const last = med.doseChanges?.at(-1)
  return last && last.date > today ? last : undefined
}

/** Changes the date or note of a dose change. A date outside doseChangeRange is ignored. */
export function setDoseChange(med: MedSchedule, index: number, patch: { date?: ISODate; note?: string }): MedSchedule {
  const changes = [...(med.doseChanges ?? [])]
  const change = changes[index]
  if (!change) return med
  const { min, max } = doseChangeRange(med, index)
  const date = patch.date !== undefined && isValidISO(patch.date) && (!min || patch.date >= min) && (!max || patch.date <= max) ? patch.date : change.date
  const note = patch.note !== undefined ? patch.note : change.note
  changes[index] = { date, previous: change.previous, ...(note?.trim() ? { note } : {}) }
  return withChanges(med, changes)
}

/**
 * Removes a dose change, as if it never happened: the dose before it continues until the next change (or becomes the
 * current dose again). A next change that would then not change anything is removed too.
 */
export function removeDoseChange(med: MedSchedule, index: number): MedSchedule {
  const changes = med.doseChanges ?? []
  const change = changes[index]
  if (!change) return med
  if (index === changes.length - 1) return withChanges(med, changes.slice(0, -1), change.previous)
  const next = { ...changes[index + 1], previous: change.previous }
  const after = changes[index + 2]?.previous ?? med.dose
  const rest = [...changes.slice(0, index), ...(next.previous === after ? [] : [next]), ...changes.slice(index + 2)]
  return withChanges(med, rest)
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
