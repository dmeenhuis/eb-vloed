import { Pill } from 'lucide-react'
import { useMemo, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { CycleBar } from '../components/CycleCard'
import { CycleCompareChart, TrendChart, type CycleSeries } from '../components/Charts'
import { Heatmap } from '../components/Heatmap'
import { Card, cx } from '../components/ui'
import { i18n } from '../i18n'
import { addDays, diffDays, formatAverage, formatDayMonth, formatDayMonthShort, formatNumber } from '../lib/date'
import { isBleeding } from '../lib/fields'
import { doseChanges, type DoseChange } from '../lib/meds'
import { compareAround, dateRange, getMetrics, type Metric } from '../lib/metrics'
import { useStore } from '../lib/store'
import type { DayEntry } from '../lib/types'
import { formatWeight, formatWeightDelta } from '../lib/weight'

const RANGES = [
  { label: () => i18n.t('overview.ranges.d30'), days: 30 },
  { label: () => i18n.t('overview.ranges.d90'), days: 90 },
  { label: () => i18n.t('overview.ranges.all'), days: 0 },
]

export function OverviewView() {
  const { t } = useTranslation()
  const { today, entries, cycle, settings } = useStore()
  const metrics = useMemo(() => getMetrics(settings, entries), [settings, entries])
  const [metricId, setMetricId] = useState(metrics[0].id)
  const [range, setRange] = useState(30)
  const metric = metrics.find((m) => m.id === metricId) ?? metrics[0]
  const { stats, cycles } = cycle

  const firstDate = useMemo(() => [...entries.keys()].sort()[0] ?? today, [entries, today])
  const trendDates = useMemo(() => {
    const from = range ? addDays(today, -(range - 1)) : firstDate < today ? firstDate : addDays(today, -29)
    return dateRange(from, today)
  }, [range, firstDate, today])
  const changesInRange = useMemo(
    () => doseChanges(settings.meds).filter((c) => c.date >= trendDates[0] && c.date <= trendDates.at(-1)!),
    [settings.meds, trendDates],
  )
  const heatDates = useMemo(() => dateRange(firstDate < addDays(today, -27) ? firstDate : addDays(today, -27), today), [firstDate, today])

  const series: CycleSeries[] = useMemo(
    () =>
      cycles
        .slice(-4)
        .reverse()
        .map((c) => {
          const end = c.end ?? today
          return {
            start: c.start,
            current: !c.end,
            values: dateRange(c.start, end).map((d) => metric.get(entries.get(d))),
          }
        }),
    [cycles, entries, metric, today],
  )
  const maxDay = Math.max(stats.avgCycleLength, ...series.map((s) => s.values.length))

  const last30 = dateRange(addDays(today, -29), today)
  const logged30 = last30.filter((d) => entries.has(d)).length
  const bleeding30 = last30.filter((d) => isBleeding(entries.get(d)?.bleeding)).length
  const { trackCycle } = settings
  const daysUntil = stats.nextPeriod ? diffDays(today, stats.nextPeriod) : undefined

  return (
    <div className="space-y-4">
      <h1 className="pt-1 text-2xl font-bold tracking-tight">{t('overview.title')}</h1>

      <div className="grid grid-cols-2 gap-3">
        {trackCycle ? (
          <>
            <Stat
              label={t('overview.avgCycle')}
              value={t('common.days', { count: stats.avgCycleLength })}
              sub={
                stats.cycleLengthFromData
                  ? stats.sampleSize > 1
                    ? t('overview.cycleRange', { min: stats.minLength!, max: stats.maxLength!, cycles: stats.sampleSize })
                    : t('overview.basedOnOneCycle')
                  : t('overview.defaultValue')
              }
            />
            <Stat
              label={t('overview.avgPeriod')}
              value={stats.avgPeriodLength ? t('overview.avgPeriodValue', { count: stats.avgPeriodLength, value: formatNumber(stats.avgPeriodLength) }) : '–'}
              sub={t('overview.bleedingDays')}
            />
            <Stat
              label={t('overview.nextPeriod')}
              value={stats.nextPeriod ? formatDayMonth(stats.nextPeriod) : '–'}
              sub={daysUntil !== undefined ? (daysUntil <= 1 ? t('overview.aroundTomorrow') : t('overview.inDays', { days: daysUntil })) : t('overview.noStartYet')}
            />
          </>
        ) : (
          <Stat label={t('overview.bleedingLast30')} value={`${bleeding30} / 30`} sub={t('overview.bleedingLast30Sub')} />
        )}
        <Stat label={t('overview.logged')} value={`${logged30} / 30`} sub={t('overview.loggedSub')} />
      </div>

      <Card title={t('overview.trend')}>
        <Chips>
          {metrics.map((m) => (
            <Chip key={m.id} active={m.id === metric.id} onClick={() => setMetricId(m.id)}>
              {m.label}
            </Chip>
          ))}
        </Chips>
        <div className="mt-3 mb-1 flex justify-end">
          <div className="inline-flex rounded-full bg-sunken p-0.5">
            {RANGES.map((r) => (
              <button
                key={r.days}
                type="button"
                onClick={() => setRange(r.days)}
                className={cx('rounded-full px-3 py-1 text-xs font-semibold', range === r.days ? 'bg-card text-ink shadow-sm' : 'text-muted')}
              >
                {r.label()}
              </button>
            ))}
          </div>
        </div>
        <TrendChart dates={trendDates} metric={metric} entries={entries} infoFor={cycle.infoFor} markers={changesInRange.map((c) => c.date)} />
        <p className="mt-1 text-xs text-muted">
          {metric.kind === 'weight' ? weightSummary(trendDates, entries) : metric.kind === 'score' ? t('overview.scoreLegend') : t('overview.symptomLegend')}{' '}
          {trackCycle ? t('overview.backgroundLegend') : t('overview.backgroundLegendNoCycle')}
          {changesInRange.length > 0 && ` ${t('overview.doseLegend')}`}
        </p>
        {changesInRange.length > 0 && (
          <ul className="mt-3 space-y-2.5 text-xs">
            {changesInRange.map((c) => (
              <DoseChangeItem key={`${c.medId}-${c.date}`} change={c} metric={metric} />
            ))}
          </ul>
        )}
      </Card>

      {series.length > 0 && (
        <Card title={t('overview.perCycle', { label: metric.label })}>
          <p className="-mt-1 mb-2 text-xs text-muted">{t('overview.perCycleHint')}</p>
          <CycleCompareChart series={series} metric={metric} maxDay={maxDay} />
        </Card>
      )}

      <Card title={t('overview.dayOverview')}>
        <p className="-mt-1 mb-3 text-xs text-muted">{t('overview.dayOverviewHint')}</p>
        <Heatmap dates={heatDates} />
      </Card>

      {cycles.length > 0 && (
        <Card title={t('overview.cycles')}>
          <ul className="space-y-4">
            {[...cycles].reverse().map((c) => {
              const current = !c.end
              const length = c.length ?? diffDays(c.start, today) + 1
              const barLength = current ? Math.max(stats.avgCycleLength, length) : length
              return (
                <li key={c.start}>
                  <div className="mb-1.5 flex items-baseline justify-between gap-2">
                    <span className="text-sm font-semibold">
                      {formatDayMonthShort(c.start)} – {c.end ? formatDayMonthShort(c.end) : t('overview.now')}
                    </span>
                    <span className="text-xs text-muted">
                      {current ? t('overview.dayN', { day: length }) : t('common.days', { count: length })}
                      {c.periodDays ? t('overview.periodDays', { days: c.periodDays }) : ''}
                    </span>
                  </div>
                  <CycleBar thin length={barLength} menstruationDays={Math.max(settings.menstruationPhaseDays, c.periodDays ?? 0)} marker={current ? length : undefined} />
                </li>
              )
            })}
          </ul>
        </Card>
      )}
    </div>
  )
}

/** A dose change with its note and the average of the selected metric before and after it. */
function DoseChangeItem({ change, metric }: { change: DoseChange; metric: Metric }) {
  const { t } = useTranslation()
  const { entries, today } = useStore()
  const { before, after, enough } = compareAround(metric, entries, change.date, today)
  const value = (v: number) => (metric.kind === 'weight' ? `${formatWeight(v)} kg` : formatAverage(v))
  return (
    <li className="flex items-start gap-2">
      <Pill size={13} className="mt-px shrink-0 text-muted" />
      <span className="min-w-0">
        <span className="block">
          <b>{formatDayMonthShort(change.date)}</b> · {t('overview.doseChange', { name: change.name, from: change.from || '–', to: change.to || '–' })}
        </span>
        {change.note && <span className="block text-muted italic">{change.note}</span>}
        <span className="block text-muted">
          {enough
            ? t('overview.compare', { metric: metric.label, before: value(before.avg!), after: value(after.avg!), daysBefore: before.days, daysAfter: after.days })
            : t('overview.compareTooLittle', { metric: metric.label })}
        </span>
      </span>
    </li>
  )
}

function weightSummary(dates: string[], entries: Map<string, DayEntry>): string {
  const weighed = dates.flatMap((d) => {
    const w = entries.get(d)?.weight
    return w === undefined ? [] : [{ date: d, weight: w }]
  })
  if (!weighed.length) return i18n.t('overview.noWeightInPeriod')
  const first = weighed[0]
  const last = weighed.at(-1)!
  const delta = weighed.length > 1 ? i18n.t('overview.weightDelta', { delta: formatWeightDelta(last.weight - first.weight), since: formatDayMonthShort(first.date) }) : ''
  return `${i18n.t('overview.weightSummary', { weight: formatWeight(last.weight), date: formatDayMonthShort(last.date) })}${delta}.`
}

function Stat({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-3xl bg-card p-4 shadow-[0_1px_2px_rgba(60,20,40,0.04),0_4px_16px_rgba(60,20,40,0.04)]">
      <div className="text-xs font-medium text-muted">{label}</div>
      <div className="mt-1 text-xl font-bold tracking-tight">{value}</div>
      {sub && <div className="mt-0.5 text-[11px] text-muted">{sub}</div>}
    </div>
  )
}

function Chips({ children }: { children: ReactNode }) {
  return <div className="no-scrollbar -mx-4 flex gap-1.5 overflow-x-auto px-4">{children}</div>
}

function Chip({ children, active, onClick }: { children: ReactNode; active: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cx('shrink-0 rounded-full px-3.5 py-2 text-xs font-semibold whitespace-nowrap transition', active ? 'bg-ink text-bg' : 'bg-sunken text-muted')}
    >
      {children}
    </button>
  )
}
