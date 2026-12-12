import { ChevronLeft, ChevronRight, MessageSquareText } from 'lucide-react'
import { Trans, useTranslation } from 'react-i18next'
import { MonthGrid, monthOf, monthPrefix, useMonth } from '../components/MonthCalendar'
import { Card } from '../components/ui'
import { formatDayMonth, formatMonthYear, formatWeekdayShort } from '../lib/date'
import { PHASE_IDS, phaseInfo } from '../lib/fields'
import { dayPath, navigate } from '../lib/route'
import { useStore } from '../lib/store'

export function CalendarView() {
  const { t } = useTranslation()
  const { today, entries, cycle, settings } = useStore()
  const { month, setMonth, shift } = useMonth(today)
  const prefix = monthPrefix(month)
  const isCurrentMonth = today.startsWith(prefix)

  const notes = [...entries.values()].filter((e) => e.date.startsWith(prefix) && e.notes?.trim()).sort((a, b) => b.date.localeCompare(a.date))

  return (
    <div className="space-y-4">
      <header className="flex items-center justify-between pt-1">
        <h1 className="text-2xl font-bold tracking-tight">{formatMonthYear(new Date(month.y, month.m, 1))}</h1>
        <div className="flex items-center gap-1.5">
          {!isCurrentMonth && (
            <button
              type="button"
              className="mr-1 rounded-full bg-rose-500/12 px-3 py-2 text-xs font-semibold text-rose-600 dark:text-rose-400"
              onClick={() => setMonth(monthOf(today))}
            >
              {t('common.today')}
            </button>
          )}
          <button type="button" onClick={() => shift(-1)} aria-label={t('common.prevMonth')} className="grid size-10 place-items-center rounded-full bg-card shadow-sm">
            <ChevronLeft size={20} />
          </button>
          <button type="button" onClick={() => shift(1)} aria-label={t('common.nextMonth')} className="grid size-10 place-items-center rounded-full bg-card shadow-sm">
            <ChevronRight size={20} />
          </button>
        </div>
      </header>

      <Card className="px-2.5">
        <MonthGrid month={month} onShift={shift} onSelect={(d) => navigate(dayPath(d))} />
      </Card>

      <Legend trackCycle={settings.trackCycle} />

      {cycle.stats.nextPeriod && (
        <p className="px-1 text-sm text-muted">
          <Trans
            i18nKey="calendar.nextPeriod"
            values={{ date: formatDayMonth(cycle.stats.nextPeriod), length: cycle.stats.avgCycleLength }}
            components={{ b: <b className="text-ink" /> }}
          />
        </p>
      )}

      {notes.length > 0 && (
        <Card title={t('calendar.notesThisMonth')}>
          <ul className="divide-y divide-line">
            {notes.map((e) => (
              <li key={e.date}>
                <button type="button" onClick={() => navigate(dayPath(e.date))} className="flex w-full gap-3 py-3 text-left">
                  <MessageSquareText size={18} className="mt-0.5 shrink-0 text-rose-400" />
                  <span className="min-w-0">
                    <span className="block text-xs font-semibold text-muted">
                      {formatWeekdayShort(e.date)} {formatDayMonth(e.date)}
                    </span>
                    <span className="line-clamp-2 text-sm">{e.notes}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  )
}

function Legend({ trackCycle }: { trackCycle: boolean }) {
  const { t } = useTranslation()
  return (
    <div className="grid grid-cols-2 gap-x-4 gap-y-2 px-1 text-xs text-muted">
      <span className="flex items-center gap-2">
        <span className="flex">
          <span className="size-3.5 rounded-full bg-rose-200 dark:bg-rose-500/35" />
          <span className="-ml-1 size-3.5 rounded-full bg-rose-400" />
          <span className="-ml-1 size-3.5 rounded-full bg-rose-600" />
        </span>
        {t('calendar.legendBleeding')}
      </span>
      {trackCycle && (
        <>
          <span className="flex items-center gap-2">
            <span className="size-3.5 rounded-full border-2 border-dashed border-rose-400" /> {t('calendar.legendExpected')}
          </span>
          {PHASE_IDS.map(phaseInfo).map((p) => (
            <span key={p.label} className="flex items-center gap-2">
              <span className="h-1 w-4 rounded-full" style={{ background: p.color }} /> {p.short}
            </span>
          ))}
        </>
      )}
      <span className="flex items-center gap-2">
        <span className="size-1.5 rounded-full bg-ink/60" /> {t('calendar.legendLogged')}
      </span>
    </div>
  )
}
