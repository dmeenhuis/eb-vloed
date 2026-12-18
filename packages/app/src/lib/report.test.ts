import { describe, expect, it } from 'vitest'
import { setLanguage } from '../i18n'
import { buildCycleModel } from './cycle'
import { DEFAULT_SETTINGS, newMed } from './fields'
import { setDoseChange, withDose } from './meds'
import { dateRange } from './metrics'
import { createReport, reportDates } from './report'
import type { DayEntry, Settings } from './types'

const today = '2026-12-31'
const entries = new Map<string, DayEntry>(
  dateRange('2026-11-01', today).map((date) => [
    date,
    { date, updatedAt: 0, ...(date === '2026-11-03' ? { periodStart: true, bleeding: 'hevig' as const } : {}), scores: { energie: date < '2026-12-01' ? 2 : 4 }, symptoms: { opvliegers: date < '2026-12-01' ? 3 : 1 } },
  ]),
)
const med = setDoseChange(withDose(newMed('lenzetto', 'Lenzetto', '2026-01-01', '2 sprays'), '3 sprays', '2026-12-01'), 0, { note: 'Advies <b>arts</b>' })
const settings: Settings = { ...DEFAULT_SETTINGS, onboarded: true, symptoms: ['opvliegers'], meds: [med] }

const report = async (days: number, s = settings) => (await createReport({ entries, settings: s, cycle: buildCycleModel(entries, s, today), today, days })).text()

describe('report', () => {
  it('covers the chosen period, or everything since the first day', () => {
    expect(reportDates(entries, today, 30)[0]).toBe('2026-12-02')
    expect(reportDates(entries, today, 0)[0]).toBe('2026-11-01')
    expect(reportDates(new Map(), today, 0)).toHaveLength(30)
  })

  it('is a standalone page with medication, dose changes, averages, cycle and charts', async () => {
    const html = await report(90)
    expect(html).toMatch(/^<!doctype html>/)
    expect(html).toContain('<title>Eb &amp; Vloed – dagboekoverzicht</title>')
    expect(html).toContain('Lenzetto')
    expect(html).toContain('Lenzetto: 2 sprays → 3 sprays')
    // The note is text, never markup.
    expect(html).toContain('Advies &lt;b&gt;arts&lt;/b&gt;')
    // Energy before and after the change.
    expect(html).toMatch(/Energie<\/td><td class="num">2,0 <small>\(14 dagen\)<\/small><\/td><td class="num">4,0 <small>\(14 dagen\)/)
    expect(html).toContain('Cyclus')
    // Enough days on both sides of the change: no footnote.
    expect(html).not.toContain('te weinig om te vergelijken')
    // A chart for each metric with data: energy and hot flushes (mood and sleep were never filled in).
    expect(html.match(/<svg/g)?.length).toBe(2)
  })

  it('marks comparisons with too few days, with a footnote', async () => {
    const recent = withDose(newMed('lenzetto', 'Lenzetto', '2026-01-01', '2 sprays'), '3 sprays', '2026-12-30')
    const html = await report(90, { ...settings, meds: [recent] })
    expect(html).toContain('<small class="warn"> *</small>')
    expect(html).toContain('te weinig om te vergelijken')
  })

  it('is in the current language', async () => {
    setLanguage('en')
    try {
      const html = await report(90)
      expect(html).toContain('<html lang="en">')
      expect(html).toContain('Dose changes')
      expect(html).toMatch(/Energy<\/td><td class="num">2\.0/)
    } finally {
      setLanguage('nl')
    }
  })

  it('leaves out the cycle when it is not tracked', async () => {
    const html = await report(90, { ...settings, trackCycle: false })
    expect(html).not.toContain('<h2>Cyclus</h2>')
  })
})
