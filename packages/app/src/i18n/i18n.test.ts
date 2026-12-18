import { describe, expect, it, vi } from 'vitest'
import { DEFAULT_SETTINGS, newMed } from '../lib/fields'
import { buildCycleModel } from '../lib/cycle'
import { createCsv } from '../lib/backup'
import { formatDayMonth, relativeDayLabel } from '../lib/date'
import { withDose } from '../lib/meds'
import type { DayEntry } from '../lib/types'
import en from '../locales/en.json'
import nl from '../locales/nl.json'
import { deviceLanguage, getLanguage, i18n, setLanguage } from '.'

/** All keys of a (nested) translation file, with the length of lists. Plural suffixes are kept. */
function keys(o: unknown, path = ''): string[] {
  if (Array.isArray(o)) return [`${path}[${o.length}]`]
  if (o && typeof o === 'object') return Object.entries(o).flatMap(([k, v]) => keys(v, path ? `${path}.${k}` : k))
  return [path]
}

/** {{variables}} used in each text. */
function variables(o: unknown, path = ''): string[] {
  if (typeof o === 'string') return [...o.matchAll(/\{\{\s*(\w+)\s*\}\}|<(\w+)>/g)].map((m) => `${path}:${m[1] ?? `<${m[2]}>`}`).sort()
  if (o && typeof o === 'object') return Object.entries(o).flatMap(([k, v]) => variables(v, path ? `${path}.${k}` : k))
  return []
}

describe('translation files', () => {
  it('have the same keys and list lengths in every language', () => {
    expect(keys(en).sort()).toEqual(keys(nl).sort())
  })

  it('use the same variables and tags in every language', () => {
    expect(variables(en)).toEqual(variables(nl))
  })

  it('have no empty texts (except the empty first score word)', () => {
    const empty = (o: unknown, path = ''): string[] =>
      typeof o === 'string'
        ? o.trim() || /\.words\[0\]$/.test(path)
          ? []
          : [path]
        : o && typeof o === 'object'
          ? Object.entries(o).flatMap(([k, v]) => empty(v, Array.isArray(o) ? `${path}[${k}]` : path ? `${path}.${k}` : k))
          : []
    expect([...empty(nl), ...empty(en)]).toEqual([])
  })
})

describe('switching language', () => {
  it('changes texts, plurals and date formats', () => {
    setLanguage('en')
    try {
      expect(getLanguage()).toBe('en')
      expect(i18n.t('nav.day')).toBe('Diary')
      expect(i18n.t('common.days', { count: 1 })).toBe('1 day')
      expect(i18n.t('common.days', { count: 3 })).toBe('3 days')
      expect(relativeDayLabel('2026-12-08', '2026-12-09')).toBe('Yesterday')
      expect(formatDayMonth('2026-12-09')).toBe('9 December')
    } finally {
      setLanguage('nl')
    }
    expect(i18n.t('nav.day')).toBe('Dagboek')
    expect(i18n.t('common.days', { count: 1 })).toBe('1 dag')
    expect(formatDayMonth('2026-12-09')).toBe('9 december')
  })
})

describe('deviceLanguage', () => {
  it('picks the first supported language, English otherwise', () => {
    const languages = (list: string[]) => Object.defineProperty(navigator, 'languages', { value: list, configurable: true })
    try {
      languages(['de-DE', 'nl-BE', 'en-US'])
      expect(deviceLanguage()).toBe('nl')
      languages(['en-GB', 'nl-NL'])
      expect(deviceLanguage()).toBe('en')
      languages(['fr-FR'])
      expect(deviceLanguage()).toBe('en')
    } finally {
      delete (navigator as { languages?: unknown }).languages
    }
  })
})

describe('CSV export', () => {
  const entries = new Map<string, DayEntry>([
    ['2026-11-20', { date: '2026-11-20', updatedAt: 0, periodStart: true, bleeding: 'hevig', meds: { 'med-tibolon': true }, weight: 68.6, notes: 'a, b' }],
  ])
  const settings = { ...DEFAULT_SETTINGS, meds: [newMed('med-tibolon', 'Tibolon', '2026-11-01')] }
  const rows = async (s = settings) => (await createCsv(entries, s, buildCycleModel(entries, s, '2026-11-20')).text()).replace('\uFEFF', '').split('\r\n')

  it('uses English headers, commas and ISO dates in English', async () => {
    setLanguage('en')
    try {
      const [header, row] = await rows()
      expect(header.split(',').slice(0, 7)).toEqual(['Date', 'Period started?', 'Cycle day', 'Phase (estimate)', 'Bleeding', 'Tibolon taken?', 'Tibolon dose'])
      expect(row).toMatch(/^2026-11-20,Yes,1,Period,Heavy,Yes,,/)
      expect(row).toMatch(/,68\.6,"a, b"$/)
    } finally {
      setLanguage('nl')
    }
  })

  it('exports the dose of each day, also after a dose change', async () => {
    // The export runs up to today.
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 11, 12, 12))
    try {
      const days = new Map<string, DayEntry>([
        ['2026-12-10', { date: '2026-12-10', updatedAt: 0, notes: 'before' }],
        ['2026-12-12', { date: '2026-12-12', updatedAt: 0, notes: 'after' }],
      ])
      const med = withDose(newMed('med-tibolon', 'Tibolon', '2026-11-01', '2,5 mg'), '5 mg', '2026-12-11')
      const s = { ...DEFAULT_SETTINGS, meds: [med] }
      const [header, ...lines] = (await createCsv(days, s, buildCycleModel(days, s, '2026-12-12')).text()).replace('\uFEFF', '').split('\r\n')
      const col = header.split(';').indexOf('Tibolon dosering')
      expect(lines.map((l) => l.split(';')[col])).toEqual(['2,5 mg', '', '5 mg'])
    } finally {
      vi.useRealTimers()
    }
  })

  it('leaves out the cycle columns when the cycle is not tracked', async () => {
    const [header] = await rows({ ...settings, trackCycle: false })
    expect(header.split(';').slice(0, 3)).toEqual(['Datum', 'Bloedverlies', 'Tibolon gebruikt?'])
  })
})
