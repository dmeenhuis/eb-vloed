import { isLang } from '../i18n'
import { addDays, isValidISO } from './date'
import { scheduledMeds } from './meds'
import type { DayEntry, DoseChangeRecord, MedSchedule, Settings } from './types'
import { DEFAULT_SETTINGS, DEFAULT_WEEKDAYS, LEGACY_MEDS, LEGACY_SETTINGS, SETTINGS_VERSION } from './fields'

const hasValues = (o?: object) => !!o && Object.values(o).some((v) => v !== undefined)

/** An entry is worth keeping if it holds anything besides the default medication schedule. */
export function isMeaningful(e: DayEntry, meds: MedSchedule[]): boolean {
  if (e.periodStart || e.bleeding || e.notes?.trim() || e.weight !== undefined || hasValues(e.scores) || hasValues(e.symptoms)) return true
  const planned = scheduledMeds(meds, e.date)
  return Object.entries(e.meds ?? {}).some(([id, v]) => v !== undefined && v !== (planned[id as keyof typeof planned] ?? false))
}

/** Strip undefined keys so stored objects stay small and comparisons are simple. */
export function clean(e: DayEntry): DayEntry {
  const strip = <T extends object>(o?: T) => {
    if (!o) return undefined
    const r = Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as T
    return Object.keys(r).length ? r : undefined
  }
  const out: DayEntry = { date: e.date, updatedAt: e.updatedAt }
  if (e.periodStart) out.periodStart = true
  if (e.bleeding) out.bleeding = e.bleeding
  const meds = strip(e.meds)
  if (meds) out.meds = meds
  const scores = strip(e.scores)
  if (scores) out.scores = scores
  const symptoms = strip(e.symptoms)
  if (symptoms) out.symptoms = symptoms
  if (e.notes?.trim()) out.notes = e.notes
  if (typeof e.weight === 'number' && Number.isFinite(e.weight)) out.weight = e.weight
  return out
}

/** Fields present in `incoming` win; everything else is kept. */
export function mergeEntry(existing: DayEntry | undefined, incoming: DayEntry): DayEntry {
  if (!existing) return incoming
  return clean({
    ...existing,
    ...Object.fromEntries(Object.entries(incoming).filter(([, v]) => v !== undefined)),
    meds: { ...existing.meds, ...incoming.meds },
    scores: { ...existing.scores, ...incoming.scores },
    symptoms: { ...existing.symptoms, ...incoming.symptoms },
    updatedAt: Date.now(),
  })
}

/** Placeholder doses from the first version that should be replaced by its default. */
const LEGACY_DOSES: Partial<Record<string, string>> = { testosteron: 'Dagelijks' }

const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)

/** The first version always had exactly its three medications; stored values override their defaults. */
function migrateLegacyMeds(stored: unknown): MedSchedule[] {
  const list = Array.isArray(stored) ? stored.filter(isObject) : []
  return LEGACY_MEDS.map((def) => {
    const med = { ...def, ...list.find((m) => m.id === def.id) } as MedSchedule
    if (med.dose === LEGACY_DOSES[med.id]) med.dose = def.dose
    return med
  })
}

function normalizeMeds(stored: unknown): MedSchedule[] {
  if (!Array.isArray(stored)) return []
  const seen = new Set<string>()
  return stored.filter(isObject).flatMap((m) => {
    if (typeof m.id !== 'string' || !m.id || seen.has(m.id)) return []
    seen.add(m.id)
    const med = m as unknown as Partial<MedSchedule>
    const doseChanges = normalizeDoseChanges(med.doseChanges, m.pastDoses)
    return [
      {
        id: m.id,
        name: typeof med.name === 'string' ? med.name : m.id,
        dose: typeof med.dose === 'string' ? med.dose : '',
        ...(doseChanges.length ? { doseChanges } : {}),
        enabled: med.enabled !== false,
        type: med.type === 'cyclic' || med.type === 'weekly' ? med.type : 'daily',
        startDate: typeof med.startDate === 'string' ? med.startDate : '2026-01-01',
        daysOn: typeof med.daysOn === 'number' ? med.daysOn : 14,
        daysOff: typeof med.daysOff === 'number' ? med.daysOff : 14,
        weekdays: normalizeWeekdays(med.weekdays),
      },
    ]
  })
}

function normalizeWeekdays(stored: unknown): number[] {
  const days = Array.isArray(stored) ? stored.filter((d): d is number => Number.isInteger(d) && d >= 1 && d <= 7) : []
  return days.length ? [...new Set(days)].sort() : DEFAULT_WEEKDAYS
}

/**
 * Valid changes only, oldest first, one per date. Also reads `pastDoses` ({ dose, until }: the dose up to and including
 * `until`), the format of an unreleased development version.
 */
function normalizeDoseChanges(stored: unknown, legacy: unknown): DoseChangeRecord[] {
  const byDate = new Map<string, DoseChangeRecord>()
  if (Array.isArray(legacy)) {
    for (const p of legacy.filter(isObject)) {
      if (typeof p.dose === 'string' && typeof p.until === 'string' && isValidISO(p.until)) {
        const date = addDays(p.until, 1)
        byDate.set(date, { date, previous: p.dose })
      }
    }
  }
  if (Array.isArray(stored)) {
    for (const c of stored.filter(isObject)) {
      if (typeof c.previous !== 'string' || typeof c.date !== 'string' || !isValidISO(c.date)) continue
      byDate.set(c.date, { date: c.date, previous: c.previous, ...(typeof c.note === 'string' && c.note.trim() ? { note: c.note } : {}) })
    }
  }
  return [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date))
}

/**
 * Brings stored settings (from storage or a backup) to the current format.
 * - Nothing stored, no diary: a fresh install, which starts with the introduction.
 * - Nothing stored but there is a diary: the first version, used with its defaults (it only saved settings once
 *   something was changed).
 * - Stored without `version`: the first version. Its defaults (her medication, symptoms, Dutch) are the base, so
 *   nothing changes for its user.
 */
export function normalizeSettings(s?: Partial<Settings>, hasEntries = false): Settings {
  const stored = isObject(s) && Object.keys(s).length > 0 ? s : undefined
  if (!stored) return hasEntries ? { ...LEGACY_SETTINGS } : { ...DEFAULT_SETTINGS }

  const legacy = typeof stored.version !== 'number'
  // A first-version install without a diary is effectively new: its settings are then the first version's defaults
  // (that's what its "Alles wissen" stored), not choices of a user, so start fresh with the introduction.
  if (legacy && !hasEntries) return { ...DEFAULT_SETTINGS }
  const base = legacy ? LEGACY_SETTINGS : DEFAULT_SETTINGS
  return {
    ...base,
    ...stored,
    version: SETTINGS_VERSION,
    language: isLang(stored.language) ? stored.language : legacy ? 'nl' : undefined,
    onboarded: legacy || stored.onboarded !== false,
    trackCycle: stored.trackCycle !== false,
    meds: legacy ? migrateLegacyMeds(stored.meds) : normalizeMeds(stored.meds),
    symptoms: Array.isArray(stored.symptoms) ? stored.symptoms : base.symptoms,
    customSymptoms: Array.isArray(stored.customSymptoms) ? stored.customSymptoms : [],
    reminder: { ...base.reminder, ...stored.reminder },
  }
}
