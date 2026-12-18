import { useTranslation } from 'react-i18next'
import type { CycleModel } from '../lib/cycle'
import { addDays, diffDays, formatAverage, formatDateTime, formatDayMonthYear } from '../lib/date'
import { isBleeding } from '../lib/fields'
import { doseChanges, doseOn, plannedDoseChange, weekdaysLabel, type DoseChange } from '../lib/meds'
import { averageOf, compareAround, COMPARE_DAYS, COMPARE_MIN_DAYS, type Metric } from '../lib/metrics'
import type { DayEntry, ISODate, MedSchedule, Settings } from '../lib/types'
import { formatWeight } from '../lib/weight'
import { TrendChart } from './Charts'

export interface ReportData {
  entries: Map<ISODate, DayEntry>
  settings: Settings
  cycle: CycleModel
  today: ISODate
  dates: ISODate[]
  /** Metrics with at least one value in the period. */
  metrics: Metric[]
}

const formatValue = (metric: Metric, v: number) => (metric.kind === 'weight' ? `${formatWeight(v)} kg` : formatAverage(v))

/**
 * The report for a doctor: medication and dose changes, averages, cycle and charts over a period. Rendered to a
 * standalone HTML page (see lib/report.ts), so it has no interaction and uses only the CSS in that page.
 */
export function Report({ data }: { data: ReportData }) {
  const { t } = useTranslation()
  const { entries, settings, dates, metrics } = data
  const from = dates[0]
  const to = dates.at(-1)!
  const logged = dates.filter((d) => entries.has(d)).length
  const changes = doseChanges(settings.meds).filter((c) => c.date >= from && c.date <= to)

  return (
    <main>
      <header>
        <h1>{t('report.title')}</h1>
        <p className="period">
          {t('report.period', { from: formatDayMonthYear(from), to: formatDayMonthYear(to), days: dates.length, logged })}
        </p>
      </header>

      <Medication meds={settings.meds.filter((m) => m.enabled)} today={data.today} />
      {changes.length > 0 && <DoseChanges changes={changes} data={data} />}
      {metrics.length > 0 && <Averages data={data} />}
      {settings.trackCycle && <Cycle data={data} />}
      {metrics.length > 0 && (
        <section>
          <h2>{t('report.charts')}</h2>
          <div className="charts">
            {metrics.map((m) => (
              <figure key={m.id}>
                <figcaption>{m.label}</figcaption>
                <TrendChart dates={dates} metric={m} entries={entries} infoFor={data.cycle.infoFor} markers={changes.map((c) => c.date)} />
              </figure>
            ))}
          </div>
          <p className="legend">
            {t('report.chartLegend')} {settings.trackCycle ? t('overview.backgroundLegend') : t('overview.backgroundLegendNoCycle')}{' '}
            {changes.length > 0 && t('overview.doseLegend')}
          </p>
        </section>
      )}

      <footer>
        <p>{t('report.scales')}</p>
        <p>{t('report.generated', { date: formatDateTime(new Date()) })}</p>
      </footer>
    </main>
  )
}

function Medication({ meds, today }: { meds: MedSchedule[]; today: ISODate }) {
  const { t } = useTranslation()
  const planned = (m: MedSchedule) => plannedDoseChange(m, today)
  return (
    <section>
      <h2>{t('report.medication')}</h2>
      {meds.length ? (
        <table>
          <thead>
            <tr>
              <th>{t('settings.meds.name')}</th>
              <th>{t('report.currentDose')}</th>
              <th>{t('settings.meds.schedule')}</th>
            </tr>
          </thead>
          <tbody>
            {meds.map((m) => (
              <tr key={m.id}>
                <td>{m.name}</td>
                <td>
                  {doseOn(m, today) || '–'}
                  {planned(m) && <small> ({t('report.plannedDose', { date: formatDayMonthYear(planned(m)!.date), dose: m.dose || '–' })})</small>}
                </td>
                <td>
                  {m.type === 'daily'
                    ? t('settings.meds.daily')
                    : m.type === 'weekly'
                      ? t('report.weekly', { days: weekdaysLabel(m.weekdays) })
                      : t('report.cyclic', { on: m.daysOn, off: m.daysOff })}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p>{t('report.noMedication')}</p>
      )}
    </section>
  )
}

function DoseChanges({ changes, data }: { changes: DoseChange[]; data: ReportData }) {
  const { t } = useTranslation()
  // Shown as "*" in the table: fewer than COMPARE_MIN_DAYS filled-in days on one side.
  const tooLittle = (m: Metric, c: DoseChange) => {
    const { before, after, enough } = compareAround(m, data.entries, c.date, data.today)
    return !enough && before.days + after.days > 0
  }
  const anyTooLittle = changes.some((c) => data.metrics.some((m) => tooLittle(m, c)))
  return (
    <section>
      <h2>{t('report.doseChanges')}</h2>
      <p className="hint">{t('report.doseChangesHint', { days: COMPARE_DAYS })}</p>
      {changes.map((c) => (
        <div key={`${c.medId}-${c.date}`} className="change">
          <h3>
            {formatDayMonthYear(c.date)} · {t('overview.doseChange', { name: c.name, from: c.from || '–', to: c.to || '–' })}
          </h3>
          {c.note && <p className="note">{c.note}</p>}
          <table>
            <thead>
              <tr>
                <th />
                <th className="num">{t('report.before')}</th>
                <th className="num">{t('report.after')}</th>
              </tr>
            </thead>
            <tbody>
              {data.metrics.map((m) => {
                const { before, after } = compareAround(m, data.entries, c.date, data.today)
                return (
                  <tr key={m.id}>
                    <td>{m.label}</td>
                    <td className="num">{before.avg !== undefined ? formatValue(m, before.avg) : '–'} <small>({t('report.nDays', { count: before.days })})</small></td>
                    <td className="num">
                      {after.avg !== undefined ? formatValue(m, after.avg) : '–'} <small>({t('report.nDays', { count: after.days })})</small>
                      {tooLittle(m, c) && <small className="warn"> *</small>}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      ))}
      {anyTooLittle && <p className="hint">{t('report.tooLittleHint', { min: COMPARE_MIN_DAYS })}</p>}
    </section>
  )
}

function Averages({ data }: { data: ReportData }) {
  const { t } = useTranslation()
  return (
    <section>
      <h2>{t('report.averages')}</h2>
      <table>
        <thead>
          <tr>
            <th />
            <th className="num">{t('report.average')}</th>
            <th className="num">{t('report.daysFilledIn')}</th>
          </tr>
        </thead>
        <tbody>
          {data.metrics.map((m) => {
            const { avg, days } = averageOf(m, data.entries, data.dates)
            return (
              <tr key={m.id}>
                <td>{m.label}</td>
                <td className="num">{avg !== undefined ? formatValue(m, avg) : '–'}</td>
                <td className="num">{days}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </section>
  )
}

function Cycle({ data }: { data: ReportData }) {
  const { t } = useTranslation()
  const { cycle, dates, entries, today } = data
  const from = dates[0]
  const cycles = cycle.cycles.filter((c) => (c.end ?? today) >= from)
  const bleedingDays = dates.filter((d) => isBleeding(entries.get(d)?.bleeding)).length
  const { stats } = cycle
  return (
    <section>
      <h2>{t('report.cycle')}</h2>
      <p>
        {stats.cycleLengthFromData
          ? t('report.cycleStats', { length: stats.avgCycleLength, count: stats.sampleSize })
          : t('report.cycleStatsDefault', { length: stats.avgCycleLength })}
        {stats.avgPeriodLength !== undefined && ` ${t('report.periodStats', { days: formatAverage(stats.avgPeriodLength) })}`}{' '}
        {t('report.bleedingDays', { count: bleedingDays })}
      </p>
      {cycles.length > 0 && (
        <table>
          <thead>
            <tr>
              <th>{t('report.cycleStart')}</th>
              <th className="num">{t('report.cycleLength')}</th>
              <th className="num">{t('report.periodLength')}</th>
            </tr>
          </thead>
          <tbody>
            {cycles.map((c) => (
              <tr key={c.start}>
                <td>{formatDayMonthYear(c.start)}</td>
                <td className="num">{c.length ?? t('report.ongoing', { day: diffDays(c.start, addDays(today, 1)) })}</td>
                <td className="num">{c.periodDays ?? '–'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  )
}
