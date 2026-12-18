import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Check, ChevronDown, ChevronLeft, ChevronRight, Copy, Droplet, HardDrive, ListChecks, Pencil, Sparkles } from 'lucide-react'
import { CycleCard } from '../components/CycleCard'
import { DatePickerSheet } from '../components/DatePickerSheet'
import { SymptomPicker } from '../components/SymptomPicker'
import { WeightCard } from '../components/WeightCard'
import { Button, Card, cx, Switch, useToast } from '../components/ui'
import { addDays, diffDays, formatDayMonth, formatDayMonthYear, formatWeekday, relativeDayLabel } from '../lib/date'
import { BLEEDING_OPTIONS, bleedingLabel, isBleeding, SCORE_COLORS, SCORE_IDS, scoreLabel, scoreWords, SYMPTOM_COLORS } from '../lib/fields'
import { symptomLabel } from '../lib/symptoms'
import { doseOn, medStatus, medTaken } from '../lib/meds'
import { dayPath, navigate } from '../lib/route'
import { useStore } from '../lib/store'
import { useBackup } from '../lib/useBackup'
import { useSwipe } from '../lib/useSwipe'
import { usePlatform } from '../platform'
import type { Bleeding, DayEntry, ISODate } from '../lib/types'

export function DayView({ date: requested }: { date?: ISODate }) {
  const { t } = useTranslation()
  const { today, entries, cycle, settings, updateEntry } = useStore()
  const { InstallHint } = usePlatform()
  const date = requested && requested <= today ? requested : today
  const entry = entries.get(date)
  const update = useCallback((fn: (e: DayEntry) => DayEntry) => updateEntry(date, fn), [date, updateEntry])
  const go = (d: ISODate) => navigate(d === today ? '/' : dayPath(d), true)

  // Swipe left/right to change day.
  const swipe = useSwipe<HTMLDivElement>({
    page: date,
    onPrev: () => go(addDays(date, -1)),
    onNext: date < today ? () => go(addDays(date, 1)) : undefined,
  })

  const prev = entries.get(addDays(date, -1))
  const info = cycle.infoFor(date)
  const { trackCycle } = settings
  const suggestStart = trackCycle && isBleeding(entry?.bleeding) && !entry?.periodStart && !isBleeding(prev?.bleeding) && (!info || info.cycleDay > 10)

  return (
    <div ref={swipe} className="space-y-4 touch-pan-y touch-pinch-zoom">
      <DayHeader date={date} today={today} onGo={go} />
      {date === today && InstallHint && <InstallHint />}
      {date === today && <BackupReminder />}
      {trackCycle && <CycleCard date={date} />}

      <Card title={<Title done={!!entry?.bleeding}>{t('day.bleeding')}</Title>}>
        <BleedingPicker value={entry?.bleeding} onChange={(bleeding) => update((e) => ({ ...e, bleeding }))} />
        {suggestStart && (
          <div className="animate-slide-up mt-3 flex items-center gap-3 rounded-2xl bg-rose-500/10 p-3">
            <Sparkles size={20} className="shrink-0 text-rose-500" />
            <p className="flex-1 text-sm leading-snug">{t('day.isFirstDay')}</p>
            <Button variant="primary" className="min-h-9 px-3" onClick={() => update((e) => ({ ...e, periodStart: true }))}>
              {t('day.yesDayOne')}
            </Button>
          </div>
        )}
        {trackCycle && (
          <label className="mt-3 flex items-center justify-between gap-3 rounded-2xl bg-sunken px-4 py-3">
            <span>
              <span className="block text-sm font-semibold">{t('day.periodStart')}</span>
              <span className="block text-xs text-muted">{t('day.periodStartHint')}</span>
            </span>
            <Switch label={t('day.periodStart')} checked={!!entry?.periodStart} onChange={(v) => update((e) => ({ ...e, periodStart: v || undefined }))} />
          </label>
        )}
      </Card>

      <MedsCard date={date} entry={entry} update={update} />

      <Card
        title={<Title done={SCORE_IDS.every((id) => entry?.scores?.[id] !== undefined)}>{t('day.howDoYouFeel')}</Title>}
        action={<CopyYesterday date={date} prev={prev} update={update} />}
      >
        <p className="-mt-1 mb-3 text-xs text-muted">{t('day.scoreScale')}</p>
        <div className="space-y-4">
          {SCORE_IDS.map((id) => (
            <ScoreRow
              key={id}
              label={scoreLabel(id)}
              value={entry?.scores?.[id]}
              words={scoreWords(id)}
              onChange={(v) => update((e) => ({ ...e, scores: { ...e.scores, [id]: v } }))}
            />
          ))}
        </div>
      </Card>

      <SymptomsCard entry={entry} update={update} />

      {(settings.trackWeight || entry?.weight !== undefined) && <WeightCard key={`weight-${date}`} date={date} />}

      <NotesCard key={`notes-${date}`} date={date} initial={entry?.notes ?? ''} />

      <p className="pb-2 text-center text-xs text-muted">{t('day.savedLocally')}</p>
    </div>
  )
}

function Title({ children, done }: { children: ReactNode; done?: boolean }) {
  return (
    <span className="flex items-center gap-2">
      {children}
      {done && (
        <span className="animate-pop grid size-5 place-items-center rounded-full bg-emerald-500 text-white">
          <Check size={13} strokeWidth={3} />
        </span>
      )}
    </span>
  )
}

function DayHeader({ date, today, onGo }: { date: ISODate; today: ISODate; onGo: (d: ISODate) => void }) {
  const { t } = useTranslation()
  const [picking, setPicking] = useState(false)
  const rel = relativeDayLabel(date, today)
  const navBtn = 'grid size-11 place-items-center rounded-full bg-card text-ink shadow-sm disabled:opacity-30'
  return (
    <header className="flex items-center gap-2 pt-1">
      <button type="button" className={navBtn} onClick={() => onGo(addDays(date, -1))} aria-label={t('day.prevDay')}>
        <ChevronLeft size={22} />
      </button>
      <button
        type="button"
        onClick={() => setPicking(true)}
        aria-haspopup="dialog"
        aria-label={t('day.chooseDay', { label: `${formatWeekday(date)} ${formatDayMonthYear(date)}` })}
        className="min-w-0 flex-1 rounded-2xl py-0.5 text-center transition active:bg-sunken"
      >
        <span className="block text-xs font-semibold tracking-wide text-rose-500 uppercase">{rel ?? t('common.daysAgo', { count: diffDays(date, today) })}</span>
        <span className="flex items-center justify-center gap-1 text-xl font-bold tracking-tight">
          <span className="truncate">
            {formatWeekday(date)} {date.slice(0, 4) === today.slice(0, 4) ? formatDayMonth(date) : formatDayMonthYear(date)}
          </span>
          <ChevronDown size={18} className="shrink-0 text-muted" />
        </span>
      </button>
      <DatePickerSheet
        open={picking}
        onClose={() => setPicking(false)}
        value={date}
        onSelect={(d) => {
          onGo(d)
          setPicking(false)
        }}
      />
      {date < today ? (
        <button type="button" className={navBtn} onClick={() => onGo(addDays(date, 1))} aria-label={t('day.nextDay')}>
          <ChevronRight size={22} />
        </button>
      ) : (
        <div className="size-11" />
      )}
    </header>
  )
}

function BackupReminder() {
  const { t } = useTranslation()
  const { makeBackup, daysSinceBackup, backupDue } = useBackup()
  if (!backupDue) return null
  return (
    <div className="flex items-center gap-3 rounded-3xl bg-amber-400/15 p-4">
      <HardDrive size={22} className="shrink-0 text-amber-600 dark:text-amber-400" />
      <p className="flex-1 text-sm leading-snug">
        {daysSinceBackup === undefined ? t('day.noBackupYet') : t('day.lastBackup', { count: daysSinceBackup })}
        <span className="block text-xs text-muted">{t('day.onlyOnDevice')}</span>
      </p>
      <Button variant="primary" className="min-h-9 px-3" onClick={makeBackup}>
        {t('day.backup')}
      </Button>
    </div>
  )
}

function BleedingPicker({ value, onChange }: { value?: Bleeding; onChange: (b?: Bleeding) => void }) {
  return (
    <div className="grid grid-cols-5 gap-1.5">
      {BLEEDING_OPTIONS.map((o) => {
        const selected = value === o.id
        return (
          <button
            key={o.id}
            type="button"
            aria-pressed={selected}
            onClick={() => onChange(selected ? undefined : o.id)}
            className={cx(
              'flex flex-col items-center gap-1.5 rounded-2xl px-1 py-3 text-[11px] font-semibold transition active:scale-95',
              selected ? 'animate-pop bg-rose-500 text-white shadow-md shadow-rose-500/30' : 'bg-sunken text-muted',
            )}
          >
            <BleedingIcon level={o.level} selected={selected} />
            {bleedingLabel(o.id)}
          </button>
        )
      })}
    </div>
  )
}

function BleedingIcon({ level, selected }: { level: number; selected: boolean }) {
  if (level === 0) return <span className={cx('grid size-6 place-items-center text-lg leading-none', selected ? 'text-white' : 'text-muted')}>–</span>
  if (level === 1) return <span className={cx('my-2 size-2 rounded-full', selected ? 'bg-white' : 'bg-rose-400')} />
  const n = level - 1
  return (
    <span className="flex h-6 items-end">
      {Array.from({ length: n }, (_, i) => (
        <Droplet key={i} size={n === 1 ? 20 : n === 2 ? 16 : 13} className={cx(selected ? 'fill-white text-white' : 'fill-rose-400 text-rose-400', i > 0 && '-ml-1')} />
      ))}
    </span>
  )
}

function MedsCard({ date, entry, update }: { date: ISODate; entry?: DayEntry; update: (fn: (e: DayEntry) => DayEntry) => void }) {
  const { t } = useTranslation()
  const { settings } = useStore()
  const meds = settings.meds.filter((m) => m.enabled)
  if (!meds.length) return null
  return (
    <Card title={t('meds.title')} action={!entry?.meds && <span className="text-xs text-muted">{t('meds.bySchedule')}</span>}>
      <div className={cx('grid gap-2', meds.length % 3 === 0 ? 'grid-cols-3' : 'grid-cols-2')}>
        {meds.map((m) => {
          const taken = medTaken(m, date, entry)
          const status = medStatus(m, date)
          const deviates = taken !== status.scheduled
          return (
            <button
              key={m.id}
              type="button"
              aria-pressed={taken}
              onClick={() => update((e) => ({ ...e, meds: { ...e.meds, [m.id]: !taken } }))}
              className={cx(
                'relative flex flex-col items-start rounded-2xl p-3 text-left transition active:scale-95',
                taken ? 'bg-rose-500/10 ring-2 ring-rose-500' : 'bg-sunken',
              )}
            >
              <span
                className={cx(
                  'mb-2 grid size-6 place-items-center rounded-full transition',
                  taken ? 'animate-pop bg-rose-500 text-white' : 'border-2 border-line bg-card',
                )}
              >
                {taken && <Check size={14} strokeWidth={3} />}
              </span>
              <span className="w-full truncate text-sm font-semibold">{m.name}</span>
              <span className="line-clamp-2 w-full text-[11px] leading-snug text-muted">{status.hint ?? doseOn(m, date)}</span>
              {deviates && <span className="mt-1 text-[10px] font-semibold text-amber-600 dark:text-amber-400">{taken ? t('meds.extra') : t('meds.skipped')}</span>}
            </button>
          )
        })}
      </div>
    </Card>
  )
}

function CopyYesterday({ date, prev, update }: { date: ISODate; prev?: DayEntry; update: (fn: (e: DayEntry) => DayEntry) => void }) {
  const { t } = useTranslation()
  const toast = useToast()
  const hasData = !!(prev?.scores || prev?.symptoms)
  if (!hasData) return null
  return (
    <button
      type="button"
      className="flex items-center gap-1.5 rounded-full bg-sunken px-3 py-1.5 text-xs font-semibold text-muted"
      onClick={() => {
        update((e) => ({ ...e, scores: { ...prev!.scores }, symptoms: { ...prev!.symptoms } }))
        toast(t('day.copiedScores', { date: formatDayMonth(addDays(date, -1)) }))
      }}
    >
      <Copy size={13} /> {t('day.likeYesterday')}
    </button>
  )
}

function ScoreRow({ label, value, words, onChange }: { label: string; value?: number; words: string[]; onChange: (v?: number) => void }) {
  return (
    <div>
      <div className="mb-1.5 flex items-baseline justify-between">
        <span className="text-sm font-semibold">{label}</span>
        <span className="text-xs text-muted">{value ? words[value] : ''}</span>
      </div>
      <div className="grid grid-cols-5 gap-1.5">
        {[1, 2, 3, 4, 5].map((n) => {
          const selected = value === n
          return (
            <button
              key={n}
              type="button"
              aria-pressed={selected}
              aria-label={`${label} ${n}: ${words[n]}`}
              onClick={() => onChange(selected ? undefined : n)}
              className={cx('h-11 rounded-xl text-base font-semibold transition active:scale-95', selected ? 'animate-pop text-[#2a1f24] shadow-sm' : 'bg-sunken text-muted')}
              style={selected ? { background: SCORE_COLORS[n] } : undefined}
            >
              {n}
            </button>
          )
        })}
      </div>
    </div>
  )
}

function SymptomsCard({ entry, update }: { entry?: DayEntry; update: (fn: (e: DayEntry) => DayEntry) => void }) {
  const { t } = useTranslation()
  const { settings } = useStore()
  const [picking, setPicking] = useState(false)
  const tracked = settings.symptoms
  // Values recorded earlier for symptoms that are no longer tracked stay visible on that day.
  const extra = Object.keys(entry?.symptoms ?? {}).filter((id) => !tracked.includes(id))
  const shown = [...tracked, ...extra]

  return (
    <Card
      title={<Title done={shown.length > 0 && shown.every((id) => entry?.symptoms?.[id] !== undefined)}>{t('day.symptoms')}</Title>}
      action={
        tracked.length > 0 && (
          <button
            type="button"
            className="rounded-full bg-emerald-500/12 px-3 py-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400"
            onClick={() => update((e) => ({ ...e, symptoms: { ...e.symptoms, ...Object.fromEntries(tracked.map((id) => [id, 0])) } }))}
          >
            {t('day.noSymptoms')}
          </button>
        )
      }
    >
      {shown.length > 0 ? (
        <div className="space-y-4">
          {shown.map((id) => (
            <SymptomRow
              key={id}
              label={symptomLabel(id, settings)}
              value={entry?.symptoms?.[id]}
              onChange={(v) => update((e) => ({ ...e, symptoms: { ...e.symptoms, [id]: v } }))}
            />
          ))}
        </div>
      ) : (
        <p className="text-sm text-muted">{t('day.noSymptomsTracked')}</p>
      )}
      <button
        type="button"
        onClick={() => setPicking(true)}
        className="mt-4 flex w-full items-center justify-center gap-1.5 rounded-2xl py-2 text-sm font-semibold text-rose-500 active:bg-sunken"
      >
        {shown.length > 0 ? <Pencil size={15} /> : <ListChecks size={16} />}
        {shown.length > 0 ? t('day.editSymptoms') : t('day.chooseSymptoms')}
      </button>
      <SymptomPicker open={picking} onClose={() => setPicking(false)} />
    </Card>
  )
}

function SymptomRow({ label, value, onChange }: { label: string; value?: number; onChange: (v?: number) => void }) {
  const { t } = useTranslation()
  return (
    <div>
      <div className="mb-1.5 text-sm font-semibold">{label}</div>
      <div className="grid grid-cols-4 gap-1.5">
        {t('symptomLevels', { returnObjects: true }).map((word, n) => {
          const selected = value === n
          return (
            <button
              key={n}
              type="button"
              aria-pressed={selected}
              aria-label={`${label}: ${word}`}
              onClick={() => onChange(selected ? undefined : n)}
              className={cx('h-10 rounded-xl text-xs font-semibold transition active:scale-95', selected ? 'animate-pop text-[#2a1f24] shadow-sm' : 'bg-sunken text-muted')}
              style={selected ? { background: SYMPTOM_COLORS[n] } : undefined}
            >
              {word}
            </button>
          )
        })}
      </div>
    </div>
  )
}

function NotesCard({ date, initial }: { date: ISODate; initial: string }) {
  const { t } = useTranslation()
  const { updateEntry } = useStore()
  const [text, setText] = useState(initial)
  const pending = useRef<string | null>(null)

  const flush = useCallback(() => {
    if (pending.current === null) return
    const notes = pending.current
    pending.current = null
    updateEntry(date, (e) => ({ ...e, notes: notes || undefined }))
  }, [date, updateEntry])

  useEffect(() => {
    const t = window.setTimeout(flush, 600)
    return () => window.clearTimeout(t)
  }, [text, flush])
  useEffect(() => flush, [flush])

  return (
    <Card title={<Title done={!!initial.trim()}>{t('day.notes')}</Title>}>
      <textarea
        value={text}
        onChange={(e) => {
          pending.current = e.target.value
          setText(e.target.value)
        }}
        onBlur={flush}
        rows={3}
        placeholder={t('day.notesPlaceholder')}
        className="min-h-24 w-full resize-none rounded-2xl bg-sunken p-3 text-base leading-relaxed outline-none placeholder:text-muted/70 focus:ring-2 focus:ring-rose-500/50 [field-sizing:content]"
      />
    </Card>
  )
}
