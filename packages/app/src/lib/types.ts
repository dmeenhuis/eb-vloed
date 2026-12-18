import type { Lang } from '../i18n'

/** Local calendar date in the form YYYY-MM-DD. */
export type ISODate = string

// Ids are stored in the user's data: never rename them (labels come from the i18n dictionaries).
export type Bleeding = 'geen' | 'spotting' | 'licht' | 'gemiddeld' | 'hevig'

/**
 * Stable key of a medication in `DayEntry.meds`. Presets have fixed ids; added medication gets `med-<slug>`.
 * 'lenzetto' is the estradiol of the first version and must keep working.
 */
export type MedId = string
export type ScoreId = 'energie' | 'stemming' | 'slaap'

export interface DayEntry {
  date: ISODate
  periodStart?: boolean
  bleeding?: Bleeding
  meds?: Partial<Record<MedId, boolean>>
  scores?: Partial<Record<ScoreId, number>>
  /** Severity 0-3, keyed by symptom id (see symptoms.ts). */
  symptoms?: Partial<Record<string, number>>
  notes?: string
  /** Body weight in kg. */
  weight?: number
  updatedAt: number
}

export interface DoseChangeRecord {
  /** First day of the new dose. */
  date: ISODate
  /** The dose before this change. */
  previous: string
  /** Why it changed, e.g. advice of the doctor. */
  note?: string
}

export interface MedSchedule {
  id: MedId
  /** Shown as entered by the user. */
  name: string
  /** The current dose. */
  dose: string
  /**
   * Dose changes, oldest first: from `date` on the dose changed; `previous` is the dose that applied before it.
   * Dates before the first change use its `previous`; see doseOn and the other dose functions in meds.ts.
   */
  doseChanges?: DoseChangeRecord[]
  enabled: boolean
  type: 'daily' | 'cyclic' | 'weekly'
  /** Anchor date of a cyclic schedule (first "on" day). */
  startDate: ISODate
  daysOn: number
  daysOff: number
  /** Days of a weekly schedule, e.g. twice a week. 1 = Monday … 7 = Sunday, sorted, at least one. */
  weekdays: number[]
}

export interface Settings {
  /** Version of the settings format; missing in settings stored by the first version. See normalizeSettings. */
  version: number
  /** Undefined: follow the device language. */
  language?: Lang
  /** False until a new user has gone through the introduction. */
  onboarded: boolean
  /** Cycle day, phase and period predictions. */
  trackCycle: boolean
  meds: MedSchedule[]
  /** Used for predictions until there is enough own data. */
  defaultCycleLength: number
  menstruationPhaseDays: number
  lutealPhaseDays: number
  /** Symptoms in the daily log, in display order. */
  symptoms: string[]
  customSymptoms: { id: string; label: string }[]
  reminder: ReminderSettings
  trackWeight: boolean
  lastBackupAt?: number
}

export type Phase = 'menstruatie' | 'folliculair' | 'ovulatie' | 'luteaal'

export interface ReminderSettings {
  enabled: boolean
  /** Local time, "HH:MM". */
  time: string
  /** 1 = Monday … 7 = Sunday */
  days: number[]
}
