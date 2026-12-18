import { createElement } from 'react'
import { getLanguage, i18n } from '../i18n'
import type { ReportData } from '../components/Report'
import type { CycleModel } from './cycle'
import { addDays } from './date'
import { dateRange, getMetrics } from './metrics'
import type { DayEntry, ISODate, Settings } from './types'

/** Report periods in days; 0 = everything since the first filled-in day. */
export const REPORT_PERIODS = [30, 90, 180, 365, 0] as const

export function reportDates(entries: Map<ISODate, DayEntry>, today: ISODate, days: number): ISODate[] {
  const first = [...entries.keys()].sort()[0]
  const from = days ? addDays(today, -(days - 1)) : first && first < today ? first : addDays(today, -29)
  return dateRange(from, today)
}

const escapeHtml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

/** Light theme colours used by the charts, plus a layout that prints on A4. */
const CSS = `
:root { --ink: #2a1f24; --muted: #8a7a80; --line: #ece3df; --card: #ffffff; color-scheme: light; }
* { box-sizing: border-box; }
body { margin: 0; background: #fff; color: var(--ink); font: 14px/1.5 -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif; }
main { max-width: 820px; margin: 0 auto; padding: 32px 24px; }
h1 { font-size: 24px; margin: 0; }
h2 { font-size: 17px; margin: 28px 0 8px; padding-bottom: 4px; border-bottom: 2px solid #f43f5e; }
h3 { font-size: 14px; margin: 16px 0 4px; }
.period { margin: 4px 0 0; color: var(--muted); }
.hint, .legend, footer { color: var(--muted); font-size: 12px; }
.note { margin: 0 0 6px; font-style: italic; }
table { width: 100%; border-collapse: collapse; }
th, td { text-align: left; padding: 5px 8px 5px 0; border-bottom: 1px solid var(--line); vertical-align: top; }
th { font-size: 12px; color: var(--muted); font-weight: 600; }
.num { text-align: right; white-space: nowrap; }
small { color: var(--muted); }
.warn { color: #c2410c; }
.charts { display: grid; grid-template-columns: 1fr 1fr; gap: 12px 20px; }
figure { margin: 0; break-inside: avoid; }
figcaption { font-weight: 600; font-size: 13px; }
svg { width: 100%; height: auto; }
section, .change { break-inside: avoid; }
footer { margin-top: 32px; border-top: 1px solid var(--line); padding-top: 8px; }
footer p { margin: 2px 0; }
@media (max-width: 600px) { .charts { grid-template-columns: 1fr; } main { padding: 20px 16px; } }
@page { size: A4; margin: 14mm; }
@media print { main { padding: 0; max-width: none; } h2 { break-after: avoid; } }
`

/** A standalone HTML page that can be shared, opened in any browser and printed (or saved as PDF from there). */
export async function createReport(params: {
  entries: Map<ISODate, DayEntry>
  settings: Settings
  cycle: CycleModel
  today: ISODate
  days: number
}): Promise<Blob> {
  // Only needed here: loaded on demand, so it's not part of the app's startup code.
  const [{ renderToStaticMarkup }, { Report }] = await Promise.all([import('react-dom/server'), import('../components/Report')])
  const { entries, settings, today } = params
  const dates = reportDates(entries, today, params.days)
  const metrics = getMetrics(settings, entries).filter((m) => dates.some((d) => m.get(entries.get(d)) !== undefined))
  const data: ReportData = { ...params, dates, metrics }
  const body = renderToStaticMarkup(createElement(Report, { data }))
  const title = escapeHtml(i18n.t('report.title'))
  const html = `<!doctype html>
<html lang="${getLanguage()}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title>
<style>${CSS}</style>
</head>
<body>${body}</body>
</html>
`
  return new Blob([html], { type: 'text/html;charset=utf-8' })
}
