import { describe, expect, it } from 'vitest'
import { setLanguage } from '../i18n'
import { DEFAULT_SETTINGS, LEGACY_MEDS, newMed } from './fields'
import { availablePresets, doseChangeRange, doseChanges, doseOn, medIdFor, medStatus, nextWeeklyDay, plannedDoseChange, removeDoseChange, setDoseChange, weekdaysLabel, withDose } from './meds'
import { compareAround, dateRange, getMetrics } from './metrics'
import type { DayEntry } from './types'

describe('medStatus', () => {
  const progesteron = LEGACY_MEDS.find((m) => m.id === 'progesteron')!

  it('follows a 14 on / 14 off schedule', () => {
    expect(medStatus(progesteron, '2026-11-20').scheduled).toBe(false)
    expect(medStatus(progesteron, '2026-11-21')).toMatchObject({ scheduled: true, hint: 'Kuurdag 1/14' })
    expect(medStatus(progesteron, '2026-12-04')).toMatchObject({ scheduled: true, hint: 'Kuurdag 14/14' })
    expect(medStatus(progesteron, '2026-12-05')).toMatchObject({ scheduled: false, hint: 'Stopdag 1/14' })
    expect(medStatus(progesteron, '2026-12-19')).toMatchObject({ scheduled: true, hint: 'Kuurdag 1/14' })
  })

  it('describes the schedule in the current language', () => {
    setLanguage('en')
    try {
      expect(medStatus(progesteron, '2026-11-21').hint).toBe('Day 1/14 on')
      expect(medStatus(progesteron, '2026-12-05').hint).toBe('Day 1/14 off')
    } finally {
      setLanguage('nl')
    }
  })

  it('follows a weekly schedule on fixed days', () => {
    // Monday and Thursday; 2026-12-14 is a Monday.
    const patch = { ...newMed('med-estradot', 'Estradot', '2026-12-01'), type: 'weekly' as const, weekdays: [1, 4] }
    expect(medStatus(patch, '2026-12-14')).toEqual({ scheduled: true })
    expect(medStatus(patch, '2026-12-15')).toEqual({ scheduled: false, hint: 'Weer op donderdag' })
    expect(medStatus(patch, '2026-12-17')).toEqual({ scheduled: true })
    expect(medStatus(patch, '2026-12-18')).toEqual({ scheduled: false, hint: 'Weer op maandag' })
    expect(nextWeeklyDay(patch, '2026-12-18')).toBe('2026-12-21')
    expect(nextWeeklyDay(patch, '2026-12-17')).toBe('2026-12-17')
    expect(weekdaysLabel(patch.weekdays)).toBe('ma, do')
    setLanguage('en')
    try {
      expect(medStatus(patch, '2026-12-15').hint).toBe('Next on Thursday')
      expect(weekdaysLabel(patch.weekdays)).toBe('Mon, Thu')
    } finally {
      setLanguage('nl')
    }
  })
})

describe('adding medication', () => {
  it('derives a stable id from the name, unique within the list', () => {
    expect(medIdFor('Tibolon', [])).toBe('med-tibolon')
    expect(medIdFor(' Duphaston 10 mg ', [])).toBe('med-duphaston-10-mg')
    expect(medIdFor('Tibolon', [{ id: 'med-tibolon' }])).toBe('med-tibolon-2')
    expect(medIdFor('!!!', [])).toBe('med-x')
  })

  it('offers the presets that are not in the list yet', () => {
    const meds = [newMed('progesteron', 'Progesteron', '2026-12-01')]
    expect(availablePresets(meds).map((p) => p.id)).toEqual(['estradiol', 'testosteron'])
    expect(availablePresets(LEGACY_MEDS).map((p) => p.id)).toEqual(['estradiol'])
  })
})

describe('dose history', () => {
  const lenzetto = LEGACY_MEDS.find((m) => m.id === 'lenzetto')!

  it('applies a change from today on; earlier days keep their dose', () => {
    const med = withDose(lenzetto, '3 sprays', '2026-12-12')
    expect(med.dose).toBe('3 sprays')
    expect(med.doseChanges).toEqual([{ date: '2026-12-12', previous: '2 sprays' }])
    expect(['2026-11-01', '2026-12-11', '2026-12-12', '2027-01-01'].map((d) => doseOn(med, d))).toEqual(['2 sprays', '2 sprays', '3 sprays', '3 sprays'])
  })

  it('treats edits on the same day as one change (typing), and undoes it when back to the old dose', () => {
    let med = withDose(lenzetto, '3', '2026-12-12')
    med = withDose(med, '3 spr', '2026-12-12')
    med = withDose(med, '3 sprays', '2026-12-12')
    expect(med.doseChanges).toEqual([{ date: '2026-12-12', previous: '2 sprays' }])
    med = withDose(med, '2 sprays', '2026-12-12')
    expect(med).toEqual(lenzetto)
  })

  it('keeps a timeline over several changes', () => {
    const med = withDose(withDose(lenzetto, '3 sprays', '2026-12-01'), '4 sprays', '2026-12-20')
    expect(med.doseChanges).toEqual([
      { date: '2026-12-01', previous: '2 sprays' },
      { date: '2026-12-20', previous: '3 sprays' },
    ])
    expect(['2026-11-30', '2026-12-01', '2026-12-19', '2026-12-20'].map((d) => doseOn(med, d))).toEqual(['2 sprays', '3 sprays', '3 sprays', '4 sprays'])
  })

  it('does not keep a dose that was never filled in', () => {
    const med = withDose(newMed('med-tibolon', 'Tibolon', '2026-12-01'), '2,5 mg', '2026-12-12')
    expect(med.doseChanges).toBeUndefined()
    expect(doseOn(med, '2026-12-01')).toBe('2,5 mg')
  })

  it('starts a new change today when the last one was moved to an earlier day', () => {
    const moved = setDoseChange(withDose(lenzetto, '3 sprays', '2026-12-12'), 0, { date: '2026-12-08' })
    const med = withDose(moved, '4 sprays', '2026-12-12')
    expect(med.doseChanges?.map((c) => [c.date, c.previous])).toEqual([
      ['2026-12-08', '2 sprays'],
      ['2026-12-12', '3 sprays'],
    ])
  })
})

describe('editing a dose change', () => {
  const lenzetto = LEGACY_MEDS.find((m) => m.id === 'lenzetto')!
  const today = '2026-12-20'
  const twoChanges = withDose(withDose(lenzetto, '3 sprays', '2026-12-01'), '4 sprays', '2026-12-10')

  it('moves the date within the previous and next change', () => {
    expect(doseChangeRange(twoChanges, 0)).toEqual({ min: undefined, max: '2026-12-09' })
    expect(doseChangeRange(twoChanges, 1)).toEqual({ min: '2026-12-02', max: undefined })
    const moved = setDoseChange(twoChanges, 0, { date: '2026-11-25' })
    expect(doseOn(moved, '2026-11-25')).toBe('3 sprays')
    expect(doseOn(moved, '2026-11-24')).toBe('2 sprays')
    for (const date of ['2026-12-10', 'nonsense']) expect(setDoseChange(twoChanges, 1, { date })).toEqual(twoChanges)
    expect(setDoseChange(twoChanges, 0, { date: '2026-12-10' })).toEqual(twoChanges)
  })

  it('can plan the last change in the future', () => {
    const planned = setDoseChange(twoChanges, 1, { date: '2027-01-05' })
    expect(plannedDoseChange(planned, today)).toEqual({ date: '2027-01-05', previous: '3 sprays' })
    expect(plannedDoseChange(twoChanges, today)).toBeUndefined()
    expect(['2026-12-20', '2027-01-04', '2027-01-05'].map((d) => doseOn(planned, d))).toEqual(['3 sprays', '3 sprays', '4 sprays'])
    // The dose field then edits the planned dose, and undoes the plan when set back.
    expect(withDose(planned, '5 sprays', today).doseChanges?.at(-1)).toEqual({ date: '2027-01-05', previous: '3 sprays' })
    expect(withDose(planned, '3 sprays', today).doseChanges).toHaveLength(1)
  })

  it('keeps a note, and drops an empty one', () => {
    const noted = setDoseChange(twoChanges, 1, { note: 'Advies gynaecoloog' })
    expect(noted.doseChanges?.[1]).toEqual({ date: '2026-12-10', previous: '3 sprays', note: 'Advies gynaecoloog' })
    expect(doseChanges([noted]).map((c) => c.note)).toEqual([undefined, 'Advies gynaecoloog'])
    expect(setDoseChange(noted, 1, { note: '  ' })).toEqual(twoChanges)
  })

  it('removes the last change: the dose before it is the current dose again', () => {
    const med = removeDoseChange(twoChanges, 1)
    expect(med.dose).toBe('3 sprays')
    expect(med.doseChanges).toEqual([{ date: '2026-12-01', previous: '2 sprays' }])
  })

  it('removes an earlier change: the dose before it continues until the next change', () => {
    const med = removeDoseChange(twoChanges, 0)
    expect(med.dose).toBe('4 sprays')
    expect(['2026-12-05', '2026-12-10'].map((d) => doseOn(med, d))).toEqual(['2 sprays', '4 sprays'])
  })

  it('also removes a next change that would no longer change anything', () => {
    // 2 → 3 → 2: removing the first leaves "2 → 2".
    const backAndForth = withDose(withDose(lenzetto, '3 sprays', '2026-12-01'), '2 sprays', '2026-12-10')
    expect(removeDoseChange(backAndForth, 0)).toEqual(lenzetto)
  })
})

describe('doseChanges', () => {
  it('lists the changes of all medication by date, with the dose before and after', () => {
    const lenzetto = withDose(withDose(LEGACY_MEDS[1], '3 sprays', '2026-12-01'), '4 sprays', '2026-12-20')
    const progesteron = withDose(LEGACY_MEDS[0], '200 mg', '2026-12-10')
    expect(doseChanges([lenzetto, progesteron, LEGACY_MEDS[2]]).map(({ medId, date, from, to }) => [medId, date, from, to])).toEqual([
      ['lenzetto', '2026-12-01', '2 sprays', '3 sprays'],
      ['progesteron', '2026-12-10', '100 mg', '200 mg'],
      ['lenzetto', '2026-12-20', '3 sprays', '4 sprays'],
    ])
  })
})

describe('compareAround', () => {
  const metric = getMetrics(DEFAULT_SETTINGS, new Map())[0]
  const entries = new Map<string, DayEntry>(
    dateRange('2026-11-01', '2026-12-31').map((date) => [date, { date, updatedAt: 0, scores: { energie: date < '2026-12-01' ? 2 : 4 } }]),
  )

  it('averages the days before and from the change on', () => {
    expect(compareAround(metric, entries, '2026-12-01', '2026-12-31')).toEqual({ before: { avg: 2, days: 14 }, after: { avg: 4, days: 14 }, enough: true })
  })

  it('stops at today, and needs a few days on both sides', () => {
    expect(compareAround(metric, entries, '2026-12-01', '2026-12-02')).toEqual({ before: { avg: 2, days: 14 }, after: { avg: 4, days: 2 }, enough: false })
  })
})
