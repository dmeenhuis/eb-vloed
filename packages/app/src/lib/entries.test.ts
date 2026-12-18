import { describe, expect, it } from 'vitest'
import { normalizeSettings } from './entries'
import { DEFAULT_SETTINGS, LEGACY_MEDS, SETTINGS_VERSION } from './fields'
import { LEGACY_SYMPTOMS } from './symptoms'
import type { MedSchedule, Settings } from './types'

const dose = (s: Settings, id: string) => s.meds.find((m) => m.id === id)?.dose

/** Settings as stored by the first version: no version, no language, always its three medications. */
const v1 = (patch: Record<string, unknown> = {}) => ({
  meds: LEGACY_MEDS.map((m) => ({ ...m })),
  defaultCycleLength: 28,
  menstruationPhaseDays: 5,
  lutealPhaseDays: 14,
  symptoms: ['hoofdpijn', 'migraine'],
  customSymptoms: [{ id: 'eigen-rugpijn', label: 'Rugpijn' }],
  reminder: { enabled: true, time: '20:30', days: [1, 2, 3, 4, 5] },
  trackWeight: true,
  lastBackupAt: 1_700_000_000_000,
  ...patch,
})

describe('normalizeSettings: fresh install', () => {
  it('starts without medication and with the introduction', () => {
    const s = normalizeSettings()
    expect(s).toEqual(DEFAULT_SETTINGS)
    expect(s.meds).toEqual([])
    expect(s.onboarded).toBe(false)
    expect(s.language).toBeUndefined()
    expect(s.trackCycle).toBe(true)
  })
})

describe('normalizeSettings: settings of the first version', () => {
  it('keeps everything that was stored', () => {
    const s = normalizeSettings(v1() as Partial<Settings>, true)
    expect(s.meds.map((m) => [m.id, m.name, m.dose, m.type])).toEqual([
      ['progesteron', 'Progesteron', '100 mg', 'cyclic'],
      ['lenzetto', 'Lenzetto', '2 sprays', 'daily'],
      ['testosteron', 'Testosteron', '1 pompje (1% zalf)', 'daily'],
    ])
    expect(s.symptoms).toEqual(['hoofdpijn', 'migraine'])
    expect(s.customSymptoms).toEqual([{ id: 'eigen-rugpijn', label: 'Rugpijn' }])
    expect(s.reminder).toEqual({ enabled: true, time: '20:30', days: [1, 2, 3, 4, 5] })
    expect(s.lastBackupAt).toBe(1_700_000_000_000)
  })

  it('stays in Dutch, skips the introduction and keeps tracking the cycle', () => {
    const s = normalizeSettings(v1() as Partial<Settings>, true)
    expect(s.version).toBe(SETTINGS_VERSION)
    expect(s.language).toBe('nl')
    expect(s.onboarded).toBe(true)
    expect(s.trackCycle).toBe(true)
  })

  it('keeps her renamed or disabled medication and edited schedules', () => {
    const meds = LEGACY_MEDS.map((m) =>
      m.id === 'lenzetto' ? { ...m, name: 'Estradiol', dose: 'Lenzetto, 3 sprays' } : m.id === 'testosteron' ? { ...m, enabled: false } : { ...m, startDate: '2026-12-19' },
    )
    const s = normalizeSettings(v1({ meds }) as Partial<Settings>, true)
    expect(s.meds.find((m) => m.id === 'lenzetto')).toMatchObject({ name: 'Estradiol', dose: 'Lenzetto, 3 sprays' })
    expect(s.meds.find((m) => m.id === 'testosteron')?.enabled).toBe(false)
    expect(s.meds.find((m) => m.id === 'progesteron')?.startDate).toBe('2026-12-19')
  })

  it('fills in fields that did not exist yet when the settings were stored', () => {
    const s = normalizeSettings({ meds: [{ id: 'progesteron', dose: '200 mg' }] } as unknown as Partial<Settings>, true)
    expect(s.meds).toHaveLength(3)
    expect(dose(s, 'progesteron')).toBe('200 mg')
    expect(s.symptoms).toEqual(LEGACY_SYMPTOMS)
    expect(s.trackWeight).toBe(true)
  })

  it('replaces the old "Dagelijks" placeholder but keeps doses entered by the user', () => {
    const stored = (d: string) => v1({ meds: LEGACY_MEDS.map((m) => (m.id === 'testosteron' ? { ...m, dose: d } : m)) }) as Partial<Settings>
    expect(dose(normalizeSettings(stored('Dagelijks'), true), 'testosteron')).toBe('1 pompje (1% zalf)')
    expect(dose(normalizeSettings(stored('2 pompjes'), true), 'testosteron')).toBe('2 pompjes')
  })

  it('starts fresh after "Alles wissen" in the first version (its default settings, but no diary)', () => {
    expect(normalizeSettings(v1() as Partial<Settings>, false)).toEqual(DEFAULT_SETTINGS)
  })

  it('treats a diary without stored settings as the first version (it only saved settings after a change)', () => {
    const s = normalizeSettings(undefined, true)
    expect(s.onboarded).toBe(true)
    expect(s.language).toBe('nl')
    expect(s.meds.map((m) => m.id)).toEqual(['progesteron', 'lenzetto', 'testosteron'])
    expect(s.symptoms).toEqual(LEGACY_SYMPTOMS)
  })
})

describe('normalizeSettings: current version', () => {
  it('keeps its own medication list, including removals and additions', () => {
    const stored: Settings = {
      ...DEFAULT_SETTINGS,
      onboarded: true,
      meds: [
        { id: 'lenzetto', name: 'Estradiol', dose: 'Lenzetto, 2 sprays', enabled: true, type: 'daily', startDate: '2026-01-01', daysOn: 14, daysOff: 14, weekdays: [1, 4] },
        { id: 'med-tibolon', name: 'Tibolon', dose: '2,5 mg', enabled: true, type: 'daily', startDate: '2026-12-01', daysOn: 14, daysOff: 14, weekdays: [1, 4] },
        { id: 'med-estradot', name: 'Estradot', dose: '50 µg', enabled: true, type: 'weekly', startDate: '2026-12-01', daysOn: 14, daysOff: 14, weekdays: [2, 5] },
      ],
    }
    expect(normalizeSettings(stored, true).meds).toEqual(stored.meds)
  })

  it('gives medication without (valid) weekdays the default days', () => {
    const meds = [
      { id: 'a', name: 'A', dose: '', enabled: true, type: 'weekly', startDate: '2026-12-01', daysOn: 14, daysOff: 14 },
      { id: 'b', name: 'B', dose: '', enabled: true, type: 'weekly', startDate: '2026-12-01', daysOn: 14, daysOff: 14, weekdays: [] },
      { id: 'c', name: 'C', dose: '', enabled: true, type: 'weekly', startDate: '2026-12-01', daysOn: 14, daysOff: 14, weekdays: [7, 3, 3, 9, 'x'] },
    ] as unknown as MedSchedule[]
    expect(normalizeSettings({ ...DEFAULT_SETTINGS, meds }, true).meds.map((m) => m.weekdays)).toEqual([[1, 4], [1, 4], [3, 7]])
  })

  it('round-trips without changes', () => {
    const stored: Settings = { ...DEFAULT_SETTINGS, onboarded: true, language: 'en', trackCycle: false, trackWeight: true }
    expect(normalizeSettings(normalizeSettings(stored, true), true)).toEqual(stored)
  })

  it('keeps an unfinished introduction and the automatic language', () => {
    const s = normalizeSettings({ ...DEFAULT_SETTINGS, language: undefined }, false)
    expect(s.onboarded).toBe(false)
    expect(s.language).toBeUndefined()
  })

  it('keeps the dose changes: valid items only, oldest first, one per date', () => {
    const med = (doseChanges: unknown, pastDoses?: unknown) =>
      normalizeSettings({ ...DEFAULT_SETTINGS, meds: [{ ...LEGACY_MEDS[1], dose: '4 sprays', doseChanges, pastDoses }] } as unknown as Settings).meds[0]
    const changes = [
      { date: '2026-12-12', previous: '3 sprays', note: 'Advies arts' },
      { date: '2026-12-01', previous: '2 sprays', note: '  ' },
      { date: 'not a date', previous: 'x' },
      { date: '2026-12-05' },
      { date: '2026-12-12', previous: '3 sprays (fixed)' },
    ]
    expect(med(changes).doseChanges).toEqual([
      { date: '2026-12-01', previous: '2 sprays' },
      { date: '2026-12-12', previous: '3 sprays (fixed)' },
    ])
    expect(med('nonsense')).not.toHaveProperty('doseChanges')
    // The format of an unreleased development version.
    expect(med(undefined, [{ dose: '2 sprays', until: '2026-11-30' }]).doseChanges).toEqual([{ date: '2026-12-01', previous: '2 sprays' }])
    expect(med(undefined, [{ dose: '2 sprays', until: '2026-11-30' }])).not.toHaveProperty('pastDoses')
  })

  it('drops invalid medication and duplicate ids', () => {
    const meds = [{ id: 'a', name: 'A' }, { id: 'a', name: 'B' }, { name: 'no id' }, null, 'x', { id: 'b', type: 'weird', enabled: false }]
    const s = normalizeSettings({ ...DEFAULT_SETTINGS, meds } as unknown as Settings)
    expect(s.meds.map((m) => [m.id, m.name, m.type, m.enabled])).toEqual([
      ['a', 'A', 'daily', true],
      ['b', 'b', 'daily', false],
    ])
  })

  it('ignores an unknown language', () => {
    expect(normalizeSettings({ ...DEFAULT_SETTINGS, language: 'de' } as unknown as Settings).language).toBeUndefined()
  })
})
