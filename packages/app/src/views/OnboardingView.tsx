import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Check, ChevronLeft, Droplet, Moon, Pill, Plus, ShieldCheck, Upload } from 'lucide-react'
import { LanguagePicker } from '../components/LanguagePicker'
import { Button, Card, cx, Switch } from '../components/ui'
import { MED_PRESETS, newMed } from '../lib/fields'
import { dosePlaceholder, medIdFor } from '../lib/meds'
import { navigate } from '../lib/route'
import { useStore } from '../lib/store'
import { symptomLabel, SUGGESTED_SYMPTOMS } from '../lib/symptoms'
import type { MedSchedule } from '../lib/types'
import { useRestoreBackup } from '../lib/useBackup'

const STEPS = 4

/**
 * Introduction for a new install: language, cycle, medication and what to track. Nothing is saved until the last
 * step (except the language, which applies right away), so stopping halfway starts over next time.
 */
export function OnboardingView() {
  const { t } = useTranslation()
  const { settings, updateSettings, updateEntry, today } = useStore()
  const [step, setStep] = useState(0)
  const [trackCycle, setTrackCycle] = useState(settings.trackCycle)
  const [lastStart, setLastStart] = useState('')
  // Estradiol and progesterone are the most common combination, so they start checked (unless medication is set up already).
  const [meds, setMeds] = useState<MedSchedule[]>(() =>
    settings.meds.length
      ? settings.meds
      : (['estradiol', 'progesteron'] as const).map((id) => newMed(id, t(`meds.presets.${id}`), today)),
  )
  const [symptoms, setSymptoms] = useState<string[]>(settings.symptoms)
  const [trackWeight, setTrackWeight] = useState(settings.trackWeight)

  function finish() {
    if (trackCycle && lastStart && lastStart <= today) updateEntry(lastStart, (e) => ({ ...e, periodStart: true }))
    updateSettings((s) => ({ ...s, trackCycle, meds, symptoms, trackWeight, onboarded: true }))
    navigate('/', true)
    window.scrollTo({ top: 0 })
  }

  const go = (next: number) => {
    setStep(next)
    window.scrollTo({ top: 0 })
  }

  return (
    <div className="flex flex-1 flex-col">
      {step > 0 && (
        <header className="flex items-center gap-2 pt-1 pb-4">
          <button type="button" onClick={() => go(step - 1)} aria-label={t('onboarding.back')} className="grid size-10 place-items-center rounded-full bg-card shadow-sm">
            <ChevronLeft size={20} />
          </button>
          <div className="flex flex-1 justify-center gap-1.5" aria-label={t('onboarding.step', { current: step + 1, total: STEPS })}>
            {Array.from({ length: STEPS }, (_, i) => (
              <span key={i} className={cx('h-1.5 rounded-full transition-all', i === step ? 'w-6 bg-rose-500' : 'w-1.5 bg-ink/20')} />
            ))}
          </div>
          <div className="size-10" />
        </header>
      )}

      <div key={step} className="animate-fade-in flex-1 space-y-4">
        {step === 0 && <Welcome />}
        {step === 1 && <CycleStep trackCycle={trackCycle} setTrackCycle={setTrackCycle} lastStart={lastStart} setLastStart={setLastStart} today={today} />}
        {step === 2 && <MedsStep meds={meds} setMeds={setMeds} today={today} />}
        {step === 3 && <TrackingStep symptoms={symptoms} setSymptoms={setSymptoms} trackWeight={trackWeight} setTrackWeight={setTrackWeight} />}
      </div>

      <div className="sticky bottom-0 -mx-4 bg-bg px-4 pt-4 pb-1">
        {step < STEPS - 1 ? (
          <Button variant="primary" className="w-full" onClick={() => go(step + 1)}>
            {step === 0 ? t('onboarding.welcome.start') : t('onboarding.next')}
          </Button>
        ) : (
          <Button variant="primary" className="w-full" onClick={finish}>
            {t('onboarding.tracking.finish')}
          </Button>
        )}
      </div>
    </div>
  )
}

function StepTitle({ icon, title, body }: { icon: ReactNode; title: string; body?: string }) {
  return (
    <div className="pt-2">
      <span className="grid size-12 place-items-center rounded-2xl bg-rose-500/12 text-rose-500">{icon}</span>
      <h1 className="mt-4 text-2xl font-bold tracking-tight">{title}</h1>
      {body && <p className="mt-2 text-[15px] leading-relaxed text-muted">{body}</p>}
    </div>
  )
}

function Welcome() {
  const { t } = useTranslation()
  const { settings, updateSettings } = useStore()
  const restore = useRestoreBackup()
  return (
    <>
      <div className="pt-8 pb-2 text-center">
        <span className="mx-auto grid size-16 place-items-center rounded-3xl bg-gradient-to-br from-rose-400 to-rose-600 text-white shadow-lg shadow-rose-500/30">
          <Moon size={30} />
        </span>
        <h1 className="mt-5 text-3xl font-bold tracking-tight">{t('onboarding.welcome.title')}</h1>
        <p className="mt-3 text-[15px] leading-relaxed text-muted">{t('onboarding.welcome.body')}</p>
      </div>
      <Card title={t('settings.language')}>
        <LanguagePicker value={settings.language} onChange={(language) => updateSettings((s) => ({ ...s, language }))} />
      </Card>
      <div className="flex items-start gap-3 rounded-3xl bg-emerald-500/10 p-4 text-sm leading-snug">
        <ShieldCheck size={20} className="shrink-0 text-emerald-600 dark:text-emerald-400" />
        <p>{t('onboarding.welcome.privacy')}</p>
      </div>
      <p className="text-center text-sm text-muted">
        {t('onboarding.welcome.haveBackup')}{' '}
        <button type="button" onClick={restore.choose} className="inline-flex items-center gap-1 font-semibold text-rose-500">
          <Upload size={14} /> {t('onboarding.welcome.restore')}
        </button>
      </p>
      {restore.input}
    </>
  )
}

function Choice({ selected, onClick, title, sub }: { selected: boolean; onClick: () => void; title: string; sub: string }) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      onClick={onClick}
      className={cx('flex w-full items-start gap-3 rounded-3xl p-4 text-left transition', selected ? 'bg-rose-500/10 ring-2 ring-rose-500' : 'bg-card')}
    >
      <span className={cx('mt-0.5 grid size-6 shrink-0 place-items-center rounded-full', selected ? 'bg-rose-500 text-white' : 'border-2 border-line')}>
        {selected && <Check size={14} strokeWidth={3} />}
      </span>
      <span>
        <span className="block text-[15px] font-semibold">{title}</span>
        <span className="mt-0.5 block text-sm leading-snug text-muted">{sub}</span>
      </span>
    </button>
  )
}

function CycleStep({
  trackCycle,
  setTrackCycle,
  lastStart,
  setLastStart,
  today,
}: {
  trackCycle: boolean
  setTrackCycle: (v: boolean) => void
  lastStart: string
  setLastStart: (v: string) => void
  today: string
}) {
  const { t } = useTranslation()
  return (
    <>
      <StepTitle icon={<Droplet size={24} />} title={t('onboarding.cycle.title')} body={t('onboarding.cycle.question')} />
      <div role="radiogroup" className="space-y-2">
        <Choice selected={trackCycle} onClick={() => setTrackCycle(true)} title={t('onboarding.cycle.yes')} sub={t('onboarding.cycle.yesSub')} />
        <Choice selected={!trackCycle} onClick={() => setTrackCycle(false)} title={t('onboarding.cycle.no')} sub={t('onboarding.cycle.noSub')} />
      </div>
      {trackCycle && (
        <Card className="animate-fade-in">
          <label className="block">
            <span className="block text-sm font-semibold">{t('onboarding.cycle.lastStart')}</span>
            <input
              type="date"
              value={lastStart}
              max={today}
              onChange={(e) => setLastStart(e.target.value)}
              className="mt-2 w-full rounded-xl bg-sunken px-3 py-2.5 text-base outline-none focus:ring-2 focus:ring-rose-500/50"
            />
          </label>
          <p className="mt-2 text-xs text-muted">{t('onboarding.cycle.lastStartHint')}</p>
        </Card>
      )}
    </>
  )
}

function MedsStep({ meds, setMeds, today }: { meds: MedSchedule[]; setMeds: (m: MedSchedule[]) => void; today: string }) {
  const { t } = useTranslation()
  const [name, setName] = useState('')
  const presetIds: readonly string[] = MED_PRESETS
  const rows = [
    ...MED_PRESETS.map((id) => meds.find((m) => m.id === id) ?? newMed(id, t(`meds.presets.${id}`), today)),
    ...meds.filter((m) => !presetIds.includes(m.id)),
  ]
  const selected = (id: string) => meds.some((m) => m.id === id)
  const toggle = (med: MedSchedule) => setMeds(selected(med.id) ? meds.filter((m) => m.id !== med.id) : [...meds, med])
  const setDose = (id: string, dose: string) => setMeds(meds.map((m) => (m.id === id ? { ...m, dose } : m)))
  const addOwn = () => {
    const label = name.trim()
    if (!label) return
    setMeds([...meds, newMed(medIdFor(label, meds), label, today)])
    setName('')
  }

  return (
    <>
      <StepTitle icon={<Pill size={24} />} title={t('onboarding.meds.title')} body={t('onboarding.meds.body')} />
      <div className="space-y-2">
        {rows.map((m) => {
          const on = selected(m.id)
          const current = meds.find((x) => x.id === m.id) ?? m
          return (
            <div key={m.id} className={cx('rounded-3xl p-3 transition', on ? 'bg-rose-500/10 ring-2 ring-rose-500' : 'bg-card')}>
              <button type="button" role="checkbox" aria-checked={on} onClick={() => toggle(m)} className="flex w-full items-center gap-3 text-left">
                <span className={cx('grid size-6 shrink-0 place-items-center rounded-lg', on ? 'bg-rose-500 text-white' : 'border-2 border-line')}>
                  {on && <Check size={15} strokeWidth={3} />}
                </span>
                <span className="text-[15px] font-semibold">{m.name}</span>
              </button>
              {on && (
                <input
                  value={current.dose}
                  onChange={(e) => setDose(m.id, e.target.value)}
                  placeholder={dosePlaceholder(m.id)}
                  aria-label={t('settings.meds.doseOf', { name: m.name })}
                  className="animate-fade-in mt-3 w-full rounded-xl bg-card px-3 py-2 text-base outline-none focus:ring-2 focus:ring-rose-500/50"
                />
              )}
            </div>
          )
        })}
      </div>
      <div className="flex gap-2">
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && addOwn()}
          placeholder={t('settings.meds.ownPlaceholder')}
          aria-label={t('settings.meds.own')}
          enterKeyHint="done"
          className="min-w-0 flex-1 rounded-2xl bg-card px-3 text-base outline-none focus:ring-2 focus:ring-rose-500/50"
        />
        <Button onClick={addOwn} disabled={!name.trim()}>
          <Plus size={16} /> {t('settings.meds.addButton')}
        </Button>
      </div>
      <p className="text-xs leading-relaxed text-muted">
        {t('settings.meds.brandHint')} {t('onboarding.meds.scheduleHint')} {meds.length > 0 && t('onboarding.meds.none')}
      </p>
    </>
  )
}

function TrackingStep({
  symptoms,
  setSymptoms,
  trackWeight,
  setTrackWeight,
}: {
  symptoms: string[]
  setSymptoms: (s: string[]) => void
  trackWeight: boolean
  setTrackWeight: (v: boolean) => void
}) {
  const { t } = useTranslation()
  const { settings } = useStore()
  const options = [...SUGGESTED_SYMPTOMS, ...symptoms.filter((id) => !SUGGESTED_SYMPTOMS.includes(id))]
  const toggle = (id: string) => setSymptoms(symptoms.includes(id) ? symptoms.filter((x) => x !== id) : [...symptoms, id])

  return (
    <>
      <StepTitle icon={<Check size={24} />} title={t('onboarding.tracking.title')} body={t('onboarding.tracking.body')} />
      <div className="flex flex-wrap gap-2">
        {options.map((id) => {
          const on = symptoms.includes(id)
          return (
            <button
              key={id}
              type="button"
              aria-pressed={on}
              onClick={() => toggle(id)}
              className={cx(
                'flex items-center gap-1.5 rounded-full px-3.5 py-2 text-sm font-semibold transition active:scale-95',
                on ? 'bg-rose-500 text-white' : 'bg-card text-ink',
              )}
            >
              {on && <Check size={14} strokeWidth={3} />}
              {symptomLabel(id, settings)}
            </button>
          )
        })}
      </div>
      <p className="text-xs text-muted">{t('onboarding.tracking.more')}</p>
      <Card>
        <label className="flex items-center justify-between gap-3">
          <span>
            <span className="block text-[15px] font-semibold">{t('settings.weight.title')}</span>
            <span className="block text-xs text-muted">{t('settings.weight.sub')}</span>
          </span>
          <Switch label={t('settings.weight.title')} checked={trackWeight} onChange={setTrackWeight} />
        </label>
      </Card>
    </>
  )
}
