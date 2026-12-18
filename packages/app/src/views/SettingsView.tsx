import { useEffect, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Bell, BellOff, ChevronDown, Download, FileSpreadsheet, FileText, HardDrive, ListChecks, Loader, Minus, Pencil, Plus, Send, ShieldCheck, Trash2, Upload, X } from 'lucide-react'
import { AddMedSheet } from '../components/AddMedSheet'
import { DoseChangeSheet } from '../components/DoseChangeSheet'
import { ReportSheet } from '../components/ReportSheet'
import { LanguagePicker } from '../components/LanguagePicker'
import { SymptomPicker } from '../components/SymptomPicker'
import { Button, Card, cx, Switch, useConfirm, useToast } from '../components/ui'
import { i18n } from '../i18n'
import { createCsv } from '../lib/backup'
import { addDays, formatDateTime, formatDayMonth, formatDayMonthYear, formatTime, formatWeekday, relativeDayLabel, toISO, weekdayName } from '../lib/date'
import { DEFAULT_SETTINGS, newMed, PHASE_IDS, phaseInfo } from '../lib/fields'
import { dosePlaceholder, medDoseChanges, medStatus, nextWeeklyDay, plannedDoseChange, withDose } from '../lib/meds'
import { useStore } from '../lib/store'
import { symptomLabel } from '../lib/symptoms'
import { useBackup, useRestoreBackup } from '../lib/useBackup'
import type { MedSchedule, Settings } from '../lib/types'
import { usePlatform } from '../platform'

export function SettingsView() {
  const { t } = useTranslation()
  const { InstallCard } = usePlatform()
  const { settings } = useStore()
  return (
    <div className="space-y-4">
      <h1 className="pt-1 text-2xl font-bold tracking-tight">{t('settings.title')}</h1>
      {InstallCard && <InstallCard />}
      <MedsSettings />
      <SymptomSettings />
      <WeightSettings />
      <ReminderSettings />
      <CycleSettings />
      {settings.trackCycle && <PhaseInfo />}
      <LanguageSettings />
      <DataSettings />
      <BuildInfo />
    </div>
  )
}

function MedsSettings() {
  const { t } = useTranslation()
  const { settings, updateSettings, today } = useStore()
  const confirm = useConfirm()
  const [adding, setAdding] = useState(false)
  const [editing, setEditing] = useState<{ medId: string; index: number }>()
  const setMed = (id: MedSchedule['id'], patch: Partial<MedSchedule>) =>
    updateSettings((s) => ({ ...s, meds: s.meds.map((m) => (m.id === id ? { ...m, ...patch } : m)) }))
  // Takes effect from today; days before keep the dose they had (see withDose).
  const setDose = (id: MedSchedule['id'], dose: string) =>
    updateSettings((s) => ({ ...s, meds: s.meds.map((m) => (m.id === id ? withDose(m, dose, today) : m)) }))

  async function remove(med: MedSchedule) {
    const ok = await confirm({
      title: t('settings.meds.removeTitle', { name: med.name }),
      message: t('settings.meds.removeMessage'),
      confirmLabel: t('settings.meds.remove'),
      danger: true,
    })
    if (ok) updateSettings((s) => ({ ...s, meds: s.meds.filter((m) => m.id !== med.id) }))
  }

  return (
    <Card title={t('meds.title')}>
      <p className="-mt-1 mb-3 text-xs text-muted">{t('settings.meds.intro')}</p>
      <div className="space-y-3">
        {settings.meds.length === 0 && <p className="rounded-2xl bg-sunken p-3 text-sm text-muted">{t('settings.meds.none')}</p>}
        {settings.meds.map((m) => {
          const status = medStatus(m, today)
          const planned = plannedDoseChange(m, today)
          return (
            <div key={m.id} className="rounded-2xl bg-sunken p-3">
              <div className="flex items-center gap-3">
                <input
                  value={m.name}
                  onChange={(e) => setMed(m.id, { name: e.target.value })}
                  aria-label={t('settings.meds.name')}
                  className="min-w-0 flex-1 bg-transparent text-base font-semibold outline-none"
                />
                <Switch label={t('settings.meds.use', { name: m.name })} checked={m.enabled} onChange={(enabled) => setMed(m.id, { enabled })} />
              </div>
              {m.enabled && (
                <div className="mt-3 space-y-3">
                  <Field
                    label={t('settings.meds.dose')}
                    hint={planned ? t('settings.meds.dosePlanned', { date: formatDayMonth(planned.date) }) : t('settings.meds.doseFromToday')}
                  >
                    <input
                      value={m.dose}
                      onChange={(e) => setDose(m.id, e.target.value)}
                      placeholder={dosePlaceholder(m.id)}
                      aria-label={t('settings.meds.doseOf', { name: m.name })}
                      className="w-full max-w-56 min-w-0 rounded-xl bg-card px-3 py-2 text-right text-base outline-none focus:ring-2 focus:ring-rose-500/50"
                    />
                  </Field>
                  {m.doseChanges && (
                    <ul className="-mt-1 space-y-1">
                      {medDoseChanges(m)
                        .reverse()
                        .map((c) => (
                          <li key={c.date}>
                            <button
                              type="button"
                              onClick={() => setEditing({ medId: m.id, index: c.index })}
                              className="flex w-full items-start gap-2 rounded-xl bg-card px-3 py-2 text-left text-xs"
                            >
                              <span className="min-w-0 flex-1">
                                <span className="block">
                                  <b>{t('settings.meds.doseChange.since', { date: formatDayMonthYear(c.date) })}</b> · {c.from || '–'} → {c.to || '–'}
                                  {c.date > today && <span className="ml-1.5 rounded-full bg-amber-400/20 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700 dark:text-amber-300">{t('settings.meds.doseChange.planned')}</span>}
                                </span>
                                {c.note && <span className="mt-0.5 block text-muted italic">{c.note}</span>}
                              </span>
                              <Pencil size={13} className="mt-0.5 shrink-0 text-muted" />
                            </button>
                          </li>
                        ))}
                    </ul>
                  )}
                  <Field label={t('settings.meds.schedule')}>
                    <Segmented
                      value={m.type}
                      options={[
                        { value: 'daily', label: t('settings.meds.daily') },
                        { value: 'cyclic', label: t('settings.meds.cyclic') },
                        { value: 'weekly', label: t('settings.meds.weekly') },
                      ]}
                      onChange={(type) => setMed(m.id, { type })}
                    />
                  </Field>
                  {m.type === 'weekly' && <WeeklySchedule med={m} onChange={(weekdays) => setMed(m.id, { weekdays })} />}
                  {m.type === 'cyclic' && (
                    <>
                      <Field label={t('settings.meds.firstDay')}>
                        <input
                          type="date"
                          value={m.startDate}
                          onChange={(e) => e.target.value && setMed(m.id, { startDate: e.target.value })}
                          className="rounded-xl bg-card px-3 py-2 text-base outline-none"
                        />
                      </Field>
                      <Field label={t('settings.meds.daysOn')}>
                        <Stepper value={m.daysOn} min={1} max={60} onChange={(daysOn) => setMed(m.id, { daysOn })} />
                      </Field>
                      <Field label={t('settings.meds.daysOff')}>
                        <Stepper value={m.daysOff} min={0} max={60} onChange={(daysOff) => setMed(m.id, { daysOff })} />
                      </Field>
                      <p className="rounded-xl bg-card px-3 py-2 text-xs text-muted">
                        {t('settings.meds.today')} <b className="text-ink">{status.hint}</b>
                        {status.daysUntilChange !== undefined &&
                          (status.scheduled
                            ? t('settings.meds.lastDay', { date: formatDayMonth(addDays(today, status.daysUntilChange - 1)) })
                            : t('settings.meds.nextStart', { date: formatDayMonth(addDays(today, status.daysUntilChange)) }))}
                      </p>
                    </>
                  )}
                </div>
              )}
              <div className="mt-2 flex justify-end">
                <button type="button" onClick={() => void remove(m)} className="-mr-1 flex items-center gap-1.5 rounded-full px-2 py-1 text-xs font-semibold text-muted">
                  <Trash2 size={14} /> {t('settings.meds.remove')}
                </button>
              </div>
            </div>
          )
        })}
      </div>
      <Button className="mt-3 w-full" onClick={() => setAdding(true)}>
        <Plus size={18} /> {t('settings.meds.add')}
      </Button>
      <AddMedSheet
        open={adding}
        onClose={() => setAdding(false)}
        meds={settings.meds}
        onAdd={(id, name) => updateSettings((s) => ({ ...s, meds: [...s.meds, newMed(id, name, today)] }))}
      />
      <DoseChangeSheet medId={editing?.medId ?? ''} index={editing?.index} onClose={() => setEditing(undefined)} />
    </Card>
  )
}

function WeeklySchedule({ med, onChange }: { med: MedSchedule; onChange: (weekdays: number[]) => void }) {
  const { t } = useTranslation()
  const { today } = useStore()
  const next = nextWeeklyDay(med, today)

  function toggle(day: number) {
    const days = med.weekdays.includes(day) ? med.weekdays.filter((d) => d !== day) : [...med.weekdays, day].sort()
    if (days.length) onChange(days)
  }

  return (
    <>
      <WeekdayPicker label={t('settings.meds.weekdays')} days={med.weekdays} onToggle={toggle} />
      {next && (
        <p className="rounded-xl bg-card px-3 py-2 text-xs text-muted">
          {t('settings.meds.nextDose')}{' '}
          <b className="text-ink">{relativeDayLabel(next, today)?.toLowerCase() ?? (next === addDays(today, 1) ? t('common.tomorrow') : `${weekdayName(next)} ${formatDayMonth(next)}`)}</b>
        </p>
      )}
    </>
  )
}

function WeekdayPicker({ label, days, onToggle, onCard }: { label: string; days: number[]; onToggle: (day: number) => void; onCard?: boolean }) {
  const { t } = useTranslation()
  return (
    <div>
      <span className="mb-1.5 block text-sm">{label}</span>
      <div className="grid grid-cols-7 gap-1">
        {t('weekdaysShort', { returnObjects: true }).map((name, i) => {
          const day = i + 1
          const on = days.includes(day)
          return (
            <button
              key={day}
              type="button"
              aria-pressed={on}
              onClick={() => onToggle(day)}
              className={cx('h-10 rounded-xl text-xs font-semibold transition', on ? 'bg-rose-500 text-white' : onCard ? 'bg-sunken text-muted' : 'bg-card text-muted')}
            >
              {name}
            </button>
          )
        })}
      </div>
    </div>
  )
}

function SymptomSettings() {
  const { t } = useTranslation()
  const { settings, updateSettings } = useStore()
  const [picking, setPicking] = useState(false)
  const remove = (id: string) => updateSettings((s) => ({ ...s, symptoms: s.symptoms.filter((x) => x !== id) }))

  return (
    <Card title={t('settings.symptoms.title')}>
      <p className="-mt-1 mb-3 text-xs text-muted">{t('settings.symptoms.intro')}</p>
      {settings.symptoms.length > 0 ? (
        <ul className="mb-3 flex flex-wrap gap-1.5">
          {settings.symptoms.map((id) => (
            <li key={id} className="flex items-center gap-0.5 rounded-full bg-sunken py-1 pr-1 pl-3 text-sm">
              {symptomLabel(id, settings)}
              <button
                type="button"
                onClick={() => remove(id)}
                aria-label={t('settings.symptoms.stopTracking', { label: symptomLabel(id, settings) })}
                className="grid size-7 place-items-center rounded-full text-muted"
              >
                <X size={14} />
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mb-3 rounded-2xl bg-sunken p-3 text-sm text-muted">{t('settings.symptoms.none')}</p>
      )}
      <Button className="w-full" onClick={() => setPicking(true)}>
        <ListChecks size={18} /> {t('settings.symptoms.choose')}
      </Button>
      <SymptomPicker open={picking} onClose={() => setPicking(false)} />
    </Card>
  )
}

function BuildInfo() {
  const { t } = useTranslation()
  const { build } = usePlatform()
  return (
    <footer className="space-y-0.5 pb-2 text-center text-xs text-muted">
      <p>{t('settings.footer', { version: build.version })}</p>
      <p className="tabular-nums opacity-80">
        {t('settings.build')} {formatDateTime(new Date(build.date))} · {build.commit}
      </p>
    </footer>
  )
}

function ToggleRow({ title, sub, checked, onChange }: { title: string; sub: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex items-center justify-between gap-3">
      <span>
        <span className="block text-[15px] font-semibold">{title}</span>
        <span className="block text-xs text-muted">{sub}</span>
      </span>
      <Switch label={title} checked={checked} onChange={onChange} />
    </label>
  )
}

function WeightSettings() {
  const { t } = useTranslation()
  const { settings, updateSettings } = useStore()
  return (
    <Card>
      <ToggleRow
        title={t('settings.weight.title')}
        sub={t('settings.weight.sub')}
        checked={settings.trackWeight}
        onChange={(trackWeight) => updateSettings((s) => ({ ...s, trackWeight }))}
      />
    </Card>
  )
}

function formatNextReminder(at: number, today: string): string {
  const date = toISO(new Date(at))
  const day =
    date === addDays(today, 1)
      ? i18n.t('common.tomorrow')
      : (relativeDayLabel(date, today)?.toLowerCase() ?? `${formatWeekday(date).toLowerCase()} ${formatDayMonth(date)}`)
  return i18n.t('settings.reminder.at', { day, time: formatTime(at) })
}

function ReminderSettings() {
  const { t } = useTranslation()
  const { settings, updateSettings, today } = useStore()
  const { reminders } = usePlatform()
  const status = reminders.useStatus()
  const toast = useToast()
  const [testing, setTesting] = useState(false)
  const support = reminders.support()
  if (support === 'not-configured') return null

  const reminder = settings.reminder
  const set = (patch: Partial<Settings['reminder']>) => updateSettings((s) => ({ ...s, reminder: { ...s.reminder, ...patch } }))

  async function toggle(on: boolean) {
    if (on) {
      // Must happen directly in the tap handler, otherwise browsers ignore the request.
      const result = await reminders.requestPermission()
      if (result !== 'granted') {
        toast(result === 'denied' ? t('settings.reminder.blocked') : t('settings.reminder.noPermission'))
        return
      }
    }
    set({ enabled: on })
  }

  function toggleDay(day: number) {
    const days = reminder.days.includes(day) ? reminder.days.filter((d) => d !== day) : [...reminder.days, day].sort()
    if (days.length) set({ days })
  }

  async function test() {
    setTesting(true)
    try {
      await reminders.sendTest()
      toast(t('settings.reminder.testSent'))
    } catch (e) {
      toast((e as Error).message)
    } finally {
      setTesting(false)
    }
  }

  return (
    <Card title={t('settings.reminder.title')}>
      <label className="flex items-center justify-between gap-3">
        <span>
          <span className="block text-sm font-semibold">{t('settings.reminder.daily')}</span>
          <span className="block text-xs text-muted">{t('settings.reminder.dailySub')}</span>
        </span>
        {support === 'ok' && <Switch label={t('settings.reminder.daily')} checked={reminder.enabled} onChange={(v) => void toggle(v)} />}
      </label>

      {support === 'ios-install' && <p className="mt-3 rounded-2xl bg-sunken p-3 text-sm text-muted">{t('settings.reminder.iosInstall')}</p>}
      {support === 'unsupported' && <p className="mt-3 rounded-2xl bg-sunken p-3 text-sm text-muted">{t('settings.reminder.unsupported')}</p>}

      {support === 'ok' && reminder.enabled && (
        <div className="mt-4 space-y-3">
          <Field label={t('settings.reminder.time')}>
            <input
              type="time"
              value={reminder.time}
              onChange={(e) => /^\d{2}:\d{2}$/.test(e.target.value) && set({ time: e.target.value })}
              className="rounded-xl bg-sunken px-3 py-2 text-base outline-none focus:ring-2 focus:ring-rose-500/50"
            />
          </Field>
          <WeekdayPicker label={t('settings.reminder.days')} days={reminder.days} onToggle={toggleDay} onCard />

          <div className="flex items-start gap-2 rounded-2xl bg-sunken p-3 text-sm">
            {status.state === 'active' && (
              <>
                <Bell size={18} className="mt-0.5 shrink-0 text-emerald-500" />
                <span>
                  {t('settings.reminder.next')} <b>{formatNextReminder(status.nextAt, today)}</b>
                </span>
              </>
            )}
            {(status.state === 'syncing' || status.state === 'off') && (
              <>
                <Loader size={18} className="mt-0.5 shrink-0 animate-spin text-muted" />
                <span className="text-muted">{t('settings.reminder.syncing')}</span>
              </>
            )}
            {status.state === 'blocked' && (
              <>
                <BellOff size={18} className="mt-0.5 shrink-0 text-amber-500" />
                <span className="text-muted">{t('settings.reminder.blockedLong')}</span>
              </>
            )}
            {status.state === 'error' && (
              <>
                <BellOff size={18} className="mt-0.5 shrink-0 text-red-500" />
                <span className="flex-1 text-muted">
                  {t('settings.reminder.failed', { message: status.message })}{' '}
                  <button type="button" className="font-semibold text-rose-500" onClick={() => void reminders.sync(reminder)}>
                    {t('settings.reminder.retry')}
                  </button>
                </span>
              </>
            )}
          </div>

          <Button className="w-full" onClick={() => void test()} disabled={testing || status.state !== 'active'}>
            <Send size={16} /> {t('settings.reminder.sendTest')}
          </Button>
        </div>
      )}

      {support === 'ok' && <p className="mt-3 text-xs text-muted">{reminders.note()}</p>}
    </Card>
  )
}

function CycleSettings() {
  const { t } = useTranslation()
  const { settings, updateSettings, cycle } = useStore()
  const set = (patch: Partial<Settings>) => updateSettings((s) => ({ ...s, ...patch }))
  const ovulationDay = Math.max(cycle.stats.avgCycleLength - settings.lutealPhaseDays, settings.menstruationPhaseDays + 1)
  return (
    <Card title={settings.trackCycle ? t('settings.cycle.title') : undefined}>
      <ToggleRow
        title={t('settings.cycleTracking.title')}
        sub={t('settings.cycleTracking.sub')}
        checked={settings.trackCycle}
        onChange={(trackCycle) => set({ trackCycle })}
      />
      {settings.trackCycle && (
        <>
          <p className="mt-4 mb-3 text-xs leading-relaxed text-muted">
            {t('settings.cycle.explanation', {
              luteal: settings.lutealPhaseDays,
              length: cycle.stats.avgCycleLength,
              ovulationDay,
              cycles: cycle.stats.sampleSize > 1 ? t('settings.cycle.nCycles', { count: cycle.stats.sampleSize }) : t('settings.cycle.cycles'),
            })}
          </p>
          <div className="space-y-3">
            <Field label={t('settings.cycle.defaultLength')} hint={cycle.stats.cycleLengthFromData ? t('settings.cycle.notInUse') : t('settings.cycle.inUse')}>
              <Stepper onCard value={settings.defaultCycleLength} min={15} max={60} onChange={(v) => set({ defaultCycleLength: v })} />
            </Field>
            <Field label={t('settings.cycle.menstruationPhase')} hint={t('settings.cycle.numberOfDays')}>
              <Stepper onCard value={settings.menstruationPhaseDays} min={1} max={10} onChange={(v) => set({ menstruationPhaseDays: v })} />
            </Field>
            <Field label={t('settings.cycle.lutealPhase')} hint={t('settings.cycle.numberOfDays')}>
              <Stepper onCard value={settings.lutealPhaseDays} min={8} max={18} onChange={(v) => set({ lutealPhaseDays: v })} />
            </Field>
          </div>
        </>
      )}
    </Card>
  )
}

function PhaseInfo() {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  return (
    <Card>
      <button type="button" className="flex w-full items-center justify-between text-left" onClick={() => setOpen(!open)}>
        <span className="text-[15px] font-semibold">{t('settings.phaseInfo.title')}</span>
        <ChevronDown size={18} className={cx('text-muted transition-transform', open && 'rotate-180')} />
      </button>
      {open && (
        <div className="animate-fade-in mt-3 space-y-3">
          {PHASE_IDS.map(phaseInfo).map((p) => (
            <div key={p.label} className="rounded-2xl bg-sunken p-3 text-sm leading-relaxed">
              <div className="mb-1 flex items-center gap-2 font-semibold">
                <span className="size-2.5 rounded-full" style={{ background: p.color }} />
                {p.label}
              </div>
              <p className="text-muted">
                <b className="text-ink">{t('settings.phaseInfo.hormones')}</b> {p.hormones}
              </p>
              <p className="mt-1 text-muted">
                <b className="text-ink">{t('settings.phaseInfo.symptoms')}</b> {p.body}
              </p>
            </div>
          ))}
          <p className="text-xs text-muted">{t('phaseCaveat')}</p>
        </div>
      )}
    </Card>
  )
}

function LanguageSettings() {
  const { t } = useTranslation()
  const { settings, updateSettings } = useStore()
  return (
    <Card title={t('settings.language')}>
      <LanguagePicker value={settings.language} onChange={(language) => updateSettings((s) => ({ ...s, language }))} />
    </Card>
  )
}

function DataSettings() {
  const { t } = useTranslation()
  const { entries, settings, cycle, today, replaceAll } = useStore()
  const { storage, saveFile } = usePlatform()
  const { makeBackup, daysSinceBackup } = useBackup()
  const restore = useRestoreBackup()
  const confirm = useConfirm()
  const toast = useToast()
  const [persisted, setPersisted] = useState<boolean>()
  const [reporting, setReporting] = useState(false)

  useEffect(() => {
    void storage.isPersisted().then(setPersisted)
  }, [storage])

  async function clearAll() {
    const ok = await confirm({
      title: t('settings.data.clearTitle'),
      message: t('settings.data.clearMessage', { count: entries.size }),
      confirmLabel: t('settings.data.clearConfirm'),
      danger: true,
    })
    if (!ok) return
    // Starts over with the introduction, in the same language.
    await replaceAll([], { ...DEFAULT_SETTINGS, language: settings.language })
    toast(t('settings.data.cleared'))
  }

  const lastBackup =
    daysSinceBackup === undefined ? t('settings.data.never') : daysSinceBackup === 0 ? t('settings.data.today') : t('common.daysAgo', { count: daysSinceBackup })

  return (
    <Card title={t('settings.data.title')}>
      <div className="mb-3 flex items-start gap-3 rounded-2xl bg-sunken p-3 text-sm">
        {persisted ? <ShieldCheck size={20} className="shrink-0 text-emerald-500" /> : <HardDrive size={20} className="shrink-0 text-amber-500" />}
        <div className="flex-1">
          <p className="font-semibold">{t('settings.data.stored', { count: entries.size })}</p>
          <p className="text-xs text-muted">
            {persisted ? storage.persistedNote() : t('settings.data.notPersisted')} {t('settings.data.lastBackup', { when: lastBackup })}
          </p>
          {!persisted && (
            <button type="button" className="mt-1 text-xs font-semibold text-rose-500" onClick={() => void storage.requestPersistence().then(setPersisted)}>
              {t('settings.data.requestPersistence')}
            </button>
          )}
        </div>
      </div>

      <div className="space-y-2">
        <ActionRow icon={<Download size={20} />} title={t('settings.data.makeBackup')} sub={t('settings.data.makeBackupSub')} onClick={makeBackup} />
        <ActionRow icon={<Upload size={20} />} title={t('settings.data.restore')} sub={t('settings.data.restoreSub')} onClick={restore.choose} />
        <ActionRow
          icon={<FileSpreadsheet size={20} />}
          title={t('settings.data.exportCsv')}
          sub={t('settings.data.exportCsvSub')}
          onClick={() => void saveFile(createCsv(entries, settings, cycle), `eb-en-vloed-${today}.csv`)}
        />
        <ActionRow icon={<FileText size={20} />} title={t('settings.data.report')} sub={t('settings.data.reportSub')} onClick={() => setReporting(true)} />
        <ActionRow icon={<Trash2 size={20} />} title={t('settings.data.clear')} danger onClick={clearAll} />
      </div>
      {restore.input}
      <ReportSheet open={reporting} onClose={() => setReporting(false)} />
    </Card>
  )
}

function ActionRow({ icon, title, sub, onClick, danger }: { icon: ReactNode; title: string; sub?: string; onClick: () => void; danger?: boolean }) {
  return (
    <button type="button" onClick={onClick} className="flex w-full items-center gap-3 rounded-2xl px-1 py-2 text-left transition active:bg-sunken">
      <span className={cx('grid size-10 shrink-0 place-items-center rounded-xl', danger ? 'bg-red-500/10 text-red-500' : 'bg-rose-500/10 text-rose-500')}>{icon}</span>
      <span className="min-w-0">
        <span className={cx('block text-sm font-semibold', danger && 'text-red-600 dark:text-red-400')}>{title}</span>
        {sub && <span className="block text-xs text-muted">{sub}</span>}
      </span>
    </button>
  )
}

function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="min-w-0">
        <span className="block text-sm">{label}</span>
        {hint && <span className="block text-[11px] text-muted">{hint}</span>}
      </span>
      {children}
    </div>
  )
}

function Stepper({ value, min, max, onChange, onCard }: { value: number; min: number; max: number; onChange: (v: number) => void; onCard?: boolean }) {
  const { t } = useTranslation()
  const btn = cx('grid size-9 place-items-center rounded-xl text-ink disabled:opacity-30', onCard ? 'bg-sunken' : 'bg-card')
  return (
    <div className="flex items-center gap-1">
      <button type="button" className={btn} disabled={value <= min} onClick={() => onChange(value - 1)} aria-label={t('common.less')}>
        <Minus size={16} />
      </button>
      <span className="w-9 text-center text-sm font-semibold tabular-nums">{value}</span>
      <button type="button" className={btn} disabled={value >= max} onClick={() => onChange(value + 1)} aria-label={t('common.more')}>
        <Plus size={16} />
      </button>
    </div>
  )
}

function Segmented<T extends string>({ value, options, onChange }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <div className="inline-flex rounded-xl bg-card p-0.5">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          onClick={() => onChange(o.value)}
          className={cx('rounded-lg px-3 py-1.5 text-xs font-semibold', value === o.value ? 'bg-rose-500 text-white' : 'text-muted')}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}
