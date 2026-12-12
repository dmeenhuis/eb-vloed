import { describe, expect, it } from 'vitest'
import { setLanguage } from '../i18n'
import { LEGACY_MEDS, newMed } from './fields'
import { availablePresets, medIdFor, medStatus } from './meds'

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
