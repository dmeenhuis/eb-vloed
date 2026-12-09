import { strToU8, zipSync } from 'fflate'
import { describe, expect, it } from 'vitest'
import { createCsv } from './backup'
import { buildCycleModel } from './cycle'
import { clean, isMeaningful } from './entries'
import { parseWorkbook } from './excelImport'
import { DEFAULT_SETTINGS } from './fields'
import { getMetrics, valueDomain, WEIGHT_METRIC } from './metrics'
import type { DayEntry } from './types'
import { formatWeight, formatWeightDelta, parseWeight, previousWeight, stepWeight } from './weight'

const entry = (date: string, extra: Partial<DayEntry> = {}): [string, DayEntry] => [date, { date, updatedAt: 0, ...extra }]

describe('parseWeight', () => {
  it('accepts comma and point decimals and rounds to 0.1', () => {
    expect(parseWeight('68,4')).toBe(68.4)
    expect(parseWeight(' 68.45 ')).toBe(68.5)
    expect(parseWeight('70')).toBe(70)
    expect(parseWeight('70,')).toBe(70)
  })

  it('accepts what Android keyboards produce', () => {
    const variants = {
      'auto-space after comma (Gboard)': '68, 4',
      'space before comma': '68 ,4',
      'no-break spaces': '\u00a068,4\u00a0',
      'Arabic decimal separator': '68\u066b4',
      'full-width comma': '68\uff0c4',
      'low quote that looks like a comma': '68\u201a4',
      'full-width digits': '\uff16\uff18,\uff14',
      'with unit': '68,4 kg',
      'with unit, capitals': '68,4KG',
    }
    for (const [name, value] of Object.entries(variants)) expect(parseWeight(value), name).toBe(68.4)
  })

  it('rejects empty, garbage and implausible values', () => {
    for (const v of ['', 'abc', '68,4,1', '68,,4', '6 8,4x', '-5', '12', '400', '1e2', 'kg']) expect(parseWeight(v), v).toBeUndefined()
  })
})

describe('formatting and stepping', () => {
  it('formats with a Dutch comma', () => {
    expect(formatWeight(68.4)).toBe('68,4')
    expect(formatWeight(70)).toBe('70,0')
    expect(formatWeightDelta(-0.6000001)).toBe('−0,6')
    expect(formatWeightDelta(1.2)).toBe('+1,2')
    expect(formatWeightDelta(0.01)).toBe('±0,0')
  })

  it('steps by 0.1 kg without floating point noise', () => {
    expect(stepWeight(68.4, 1)).toBe(68.5)
    expect(stepWeight(68.4, -1)).toBe(68.3)
    expect(stepWeight(0.3, -1)).toBe(20)
  })
})

describe('previousWeight', () => {
  const entries = new Map([entry('2026-11-10', { weight: 69.1 }), entry('2026-11-20', { weight: 68.6 }), entry('2026-11-24', { notes: 'x' })])

  it('finds the most recent weighing before the date', () => {
    expect(previousWeight(entries, '2026-11-25')).toEqual({ date: '2026-11-20', weight: 68.6 })
    expect(previousWeight(entries, '2026-11-20')).toEqual({ date: '2026-11-10', weight: 69.1 })
    expect(previousWeight(entries, '2026-11-10')).toBeUndefined()
  })
})

describe('weight in entries', () => {
  it('counts as content and survives cleaning', () => {
    const e: DayEntry = { date: '2026-11-27', updatedAt: 1, weight: 68.4 }
    expect(isMeaningful(e, DEFAULT_SETTINGS.meds)).toBe(true)
    expect(clean(e).weight).toBe(68.4)
    expect('weight' in clean({ ...e, weight: undefined })).toBe(false)
    expect(isMeaningful({ ...e, weight: undefined }, DEFAULT_SETTINGS.meds)).toBe(false)
  })
})

describe('weight metric', () => {
  it('is listed when tracking is on, or when there is data', () => {
    const none = new Map<string, DayEntry>()
    const some = new Map([entry('2026-11-20', { weight: 68.6 })])
    const ids = (s: typeof DEFAULT_SETTINGS, e: Map<string, DayEntry>) => getMetrics(s, e).map((m) => m.id)
    expect(ids(DEFAULT_SETTINGS, none)).toContain('gewicht')
    expect(ids({ ...DEFAULT_SETTINGS, trackWeight: false }, none)).not.toContain('gewicht')
    expect(ids({ ...DEFAULT_SETTINGS, trackWeight: false }, some)).toContain('gewicht')
  })

  it('scales the axis to the data with a round step', () => {
    const d = valueDomain(WEIGHT_METRIC, [68.4, 69.1, 67.8])
    expect(d.min).toBeLessThan(67.8)
    expect(d.max).toBeGreaterThan(69.1)
    expect([0.5, 1, 2, 5]).toContain(d.step)
    expect(((d.max - d.min) / d.step) % 1).toBeCloseTo(0)
    expect((d.max - d.min) / d.step).toBeLessThanOrEqual(6)
    // A single value still gives a usable range.
    const single = valueDomain(WEIGHT_METRIC, [70])
    expect(single.min).toBeLessThan(70)
    expect(single.max).toBeGreaterThan(70)
    // Scores keep their fixed scale.
    expect(valueDomain(getMetrics(DEFAULT_SETTINGS, new Map())[0], [])).toEqual({ min: 1, max: 5, step: 1 })
  })
})

describe('weight in exports and imports', () => {
  it('adds a weight column to the CSV export', async () => {
    const entries = new Map([entry('2026-11-20', { weight: 68.6, notes: 'ok' })])
    const csv = await createCsv(entries, DEFAULT_SETTINGS, buildCycleModel(entries, DEFAULT_SETTINGS, '2026-11-20')).text()
    const [header, row] = csv.replace('\uFEFF', '').split('\r\n')
    const cols = header.split(';')
    expect(row.split(';')[cols.indexOf('Gewicht (kg)')]).toBe('68,6')
  })

  it('reads an optional "Gewicht" column from Excel', () => {
    const cell = (ref: string, v: string | number) =>
      typeof v === 'number' ? `<c r="${ref}"><v>${v}</v></c>` : `<c r="${ref}" t="inlineStr"><is><t>${v}</t></is></c>`
    const sheet = `<worksheet><sheetData>
      <row r="1">${cell('A1', 'Datum')}${cell('B1', 'Bloedverlies')}${cell('C1', 'Gewicht (kg)')}</row>
      <row r="2">${cell('A2', 46346)}${cell('B2', 'Geen')}${cell('C2', '68,4')}</row>
      <row r="3">${cell('A3', 46347)}${cell('C3', 68.2)}</row>
    </sheetData></worksheet>`
    const xlsx = zipSync({ 'xl/worksheets/sheet1.xml': strToU8(sheet) })
    const { entries } = parseWorkbook(xlsx, '2026-11-25')
    expect(entries.map((e) => [e.date, e.weight])).toEqual([
      ['2026-11-20', 68.4],
      ['2026-11-21', 68.2],
    ])
  })
})
