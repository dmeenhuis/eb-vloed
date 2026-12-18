import { i18n } from '../i18n'
import { DEFAULT_SYMPTOMS, LEGACY_SYMPTOMS } from './symptoms'
import type { Bleeding, MedSchedule, Phase, ScoreId, Settings } from './types'

export const BLEEDING_OPTIONS: { id: Bleeding; level: number }[] = [
  { id: 'geen', level: 0 },
  { id: 'spotting', level: 1 },
  { id: 'licht', level: 2 },
  { id: 'gemiddeld', level: 3 },
  { id: 'hevig', level: 4 },
]

export const bleedingLevel = (b?: Bleeding) => BLEEDING_OPTIONS.find((o) => o.id === b)?.level ?? 0
export const bleedingLabel = (b?: Bleeding) => (b ? i18n.t(`bleeding.${b}`) : '')
/** Real bleeding (not spotting) — counts towards period length. */
export const isBleeding = (b?: Bleeding) => bleedingLevel(b) >= 2

export const SCORE_IDS: ScoreId[] = ['energie', 'stemming', 'slaap']
export const scoreLabel = (id: ScoreId) => i18n.t(`scores.${id}.label`)
/** Word for each value 1-5 (index 0 is empty). */
export const scoreWords = (id: ScoreId) => i18n.t(`scores.${id}.words`, { returnObjects: true })

/** Colour scales modelled on the conditional formatting of the original sheet. */
export const SCORE_COLORS = ['', '#fb7185', '#fdba74', '#fcd34d', '#a3e635', '#34d399']
export const SYMPTOM_COLORS = ['#34d399', '#fcd34d', '#fb923c', '#f43f5e']

export const PHASE_IDS: Phase[] = ['menstruatie', 'folliculair', 'ovulatie', 'luteaal']

const PHASE_COLORS: Record<Phase, string> = {
  menstruatie: '#f43f5e',
  folliculair: '#14b8a6',
  ovulatie: '#f59e0b',
  luteaal: '#8b5cf6',
}

/** Colour and texts (in the current language) of a phase. */
export const phaseInfo = (phase: Phase) => ({ color: PHASE_COLORS[phase], ...i18n.t(`phases.${phase}`, { returnObjects: true }) })

/** Offered when adding medication. Ids are fixed, so removing and re-adding one reconnects its history. */
export const MED_PRESETS = ['estradiol', 'progesteron', 'testosteron'] as const
export type MedPreset = (typeof MED_PRESETS)[number]

/** Days of a new weekly schedule: Monday and Thursday, the usual days for a twice-weekly patch. */
export const DEFAULT_WEEKDAYS = [1, 4]

export function newMed(id: string, name: string, today: string, dose = ''): MedSchedule {
  return { id, name, dose, enabled: true, type: 'daily', startDate: today, daysOn: 14, daysOff: 14, weekdays: DEFAULT_WEEKDAYS }
}

/** The medication of the first version, which was set up for a single user. Only used to migrate her settings. */
export const LEGACY_MEDS: MedSchedule[] = [
  { id: 'progesteron', name: 'Progesteron', dose: '100 mg', enabled: true, type: 'cyclic', startDate: '2026-11-21', daysOn: 14, daysOff: 14, weekdays: DEFAULT_WEEKDAYS },
  { id: 'lenzetto', name: 'Lenzetto', dose: '2 sprays', enabled: true, type: 'daily', startDate: '2026-01-01', daysOn: 14, daysOff: 14, weekdays: DEFAULT_WEEKDAYS },
  { id: 'testosteron', name: 'Testosteron', dose: '1 pompje (1% zalf)', enabled: true, type: 'daily', startDate: '2026-01-01', daysOn: 14, daysOff: 14, weekdays: DEFAULT_WEEKDAYS },
]

export const SETTINGS_VERSION = 2

/** A fresh install: nothing set up yet, the introduction fills it in. */
export const DEFAULT_SETTINGS: Settings = {
  version: SETTINGS_VERSION,
  onboarded: false,
  trackCycle: true,
  meds: [],
  defaultCycleLength: 28,
  menstruationPhaseDays: 5,
  lutealPhaseDays: 14,
  symptoms: DEFAULT_SYMPTOMS,
  customSymptoms: [],
  reminder: { enabled: false, time: '21:00', days: [1, 2, 3, 4, 5, 6, 7] },
  trackWeight: false,
}

/** What the first version (without a settings version) used as defaults. */
export const LEGACY_SETTINGS: Settings = {
  ...DEFAULT_SETTINGS,
  language: 'nl',
  onboarded: true,
  meds: LEGACY_MEDS,
  symptoms: LEGACY_SYMPTOMS,
  trackWeight: true,
}
