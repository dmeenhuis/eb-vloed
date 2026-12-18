import { getLanguage, i18n } from '../i18n'
import { addDays, isValidISO, today } from './date'
import type { CycleModel } from './cycle'
import { bleedingLabel, phaseInfo, SCORE_IDS, scoreLabel } from './fields'
import { reportedSymptoms } from './metrics'
import { symptomLabel } from './symptoms'
import { formatWeight } from './weight'
import { doseOn, medTaken } from './meds'
import type { DayEntry, ISODate, Settings } from './types'

// Original app name, kept so existing backup files stay valid.
const APP_ID = 'cyclusdagboek'

export interface Backup {
  app: typeof APP_ID
  version: 1
  exportedAt: string
  settings: Settings
  entries: DayEntry[]
}

export function createBackup(entries: Map<ISODate, DayEntry>, settings: Settings): Blob {
  const backup: Backup = {
    app: APP_ID,
    version: 1,
    exportedAt: new Date().toISOString(),
    settings,
    entries: [...entries.values()].sort((a, b) => a.date.localeCompare(b.date)),
  }
  return new Blob([JSON.stringify(backup, null, 1)], { type: 'application/json' })
}

export function parseBackup(text: string): Backup {
  let data: Partial<Backup>
  try {
    data = JSON.parse(text)
  } catch {
    throw new Error(i18n.t('backup.invalidFile'))
  }
  if (data.app !== APP_ID || !Array.isArray(data.entries)) throw new Error(i18n.t('backup.notOurs'))
  const entries = data.entries.filter((e): e is DayEntry => !!e && typeof e.date === 'string' && isValidISO(e.date))
  return { ...(data as Backup), entries }
}

export function createCsv(entries: Map<ISODate, DayEntry>, settings: Settings, cycle: CycleModel): Blob {
  const dates = [...entries.keys()].sort()
  const meds = settings.meds.filter((m) => m.enabled)
  const symptoms = reportedSymptoms(settings, entries)
  const cycleColumns = settings.trackCycle
  const yesNo = (v: boolean) => (v ? i18n.t('common.yes') : i18n.t('common.no'))
  const header = [
    i18n.t('csv.date'),
    ...(cycleColumns ? [i18n.t('csv.periodStart'), i18n.t('csv.cycleDay'), i18n.t('csv.phase')] : []),
    i18n.t('csv.bleeding'),
    ...meds.flatMap((m) => [i18n.t('csv.medTaken', { name: m.name }), i18n.t('csv.medDose', { name: m.name })]),
    ...SCORE_IDS.map((id) => `${scoreLabel(id)} (1-5)`),
    ...symptoms.map((id) => `${symptomLabel(id, settings)} (0-3)`),
    i18n.t('csv.weight'),
    i18n.t('csv.notes'),
  ]
  const dutch = getLanguage() === 'nl'
  const rows: string[][] = [header]
  if (dates.length) {
    const last = dates.at(-1)! > today() ? dates.at(-1)! : today()
    for (let d = dates[0]; d <= last; d = addDays(d, 1)) {
      const e = entries.get(d)
      const info = cycle.infoFor(d)
      const [y, m, day] = d.split('-')
      rows.push([
        dutch ? `${day}-${m}-${y}` : d,
        ...(cycleColumns ? [e?.periodStart ? i18n.t('common.yes') : '', info ? String(info.cycleDay) : '', info ? phaseInfo(info.phase).short : ''] : []),
        bleedingLabel(e?.bleeding),
        ...meds.flatMap((med) => (e ? [yesNo(medTaken(med, d, e)), doseOn(med, d)] : ['', ''])),
        ...SCORE_IDS.map((id) => String(e?.scores?.[id] ?? '')),
        ...symptoms.map((id) => String(e?.symptoms?.[id] ?? '')),
        e?.weight !== undefined ? formatWeight(e.weight) : '',
        e?.notes ?? '',
      ])
    }
  }
  // Dutch Excel expects semicolons (the comma is the decimal separator); a BOM so it reads UTF-8.
  const sep = dutch ? ';' : ','
  const escape = (v: string) => (v.includes(sep) || /["\n\r]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v)
  const csv = '\uFEFF' + rows.map((r) => r.map(escape).join(sep)).join('\r\n')
  return new Blob([csv], { type: 'text/csv;charset=utf-8' })
}
