import { CalendarDays, ChartLine, NotebookPen, Settings as SettingsIcon } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { cx, FeedbackProvider, useToast } from './components/ui'
import { deviceLanguage, initialLanguage, setLanguage } from './i18n'
import { DayView } from './views/DayView'
import { CalendarView } from './views/CalendarView'
import { OnboardingView } from './views/OnboardingView'
import { OverviewView } from './views/OverviewView'
import { SettingsView } from './views/SettingsView'
import { StoreProvider, useStore } from './lib/store'
import { navigate, useRoute, type Route } from './lib/route'
import { PlatformProvider, usePlatform, type Platform } from './platform'

export function App({ platform }: { platform: Platform }) {
  // Until the settings are loaded: the language used last time (or the device's), so nothing flips after loading.
  useState(() => setLanguage(initialLanguage()))
  return (
    <PlatformProvider value={platform}>
      <FeedbackProvider>
        <WithStore />
      </FeedbackProvider>
    </PlatformProvider>
  )
}

function WithStore() {
  const toast = useToast()
  return (
    <StoreProvider onError={toast}>
      <Localized />
    </StoreProvider>
  )
}

/**
 * Applies the language from the settings. Everything below remounts when it changes, so all texts follow, also those
 * from plain functions (dates, CSV, …) that read `i18n` directly. Components therefore don't subscribe to language
 * changes (`bindI18n: false` in i18n/index.ts).
 */
function Localized() {
  const { loaded, settings } = useStore()
  const lang = loaded ? (settings.language ?? deviceLanguage()) : initialLanguage()
  setLanguage(lang)

  useEffect(() => {
    document.documentElement.lang = lang
  }, [lang])

  return <Shell key={lang} />
}

function Shell() {
  const { t } = useTranslation()
  const { loaded, error, settings } = useStore()
  const { reminders, Overlay } = usePlatform()
  const route = useRoute()
  const onboarding = loaded && !settings.onboarded

  // Keep the scheduled reminder in sync (at startup and after changes; debounced for e.g. the time picker).
  // Remounts on a language change too, so the notification text follows.
  useEffect(() => {
    if (!loaded) return
    const timer = window.setTimeout(() => void reminders.sync(settings.reminder), 600)
    return () => window.clearTimeout(timer)
  }, [loaded, settings.reminder, reminders])

  return (
    <div
      className={cx(
        'mx-auto min-h-dvh max-w-md px-4 pt-[max(1rem,env(safe-area-inset-top))]',
        // The introduction fills the screen exactly (button at the bottom); the other screens leave room for the nav.
        onboarding ? 'flex flex-col pb-[max(1.5rem,env(safe-area-inset-bottom))]' : 'pb-[calc(6rem+env(safe-area-inset-bottom))]',
      )}
    >
      {error ? (
        <div className="mt-20 rounded-3xl bg-card p-6 text-center">
          <p className="font-semibold">{t('app.storageErrorTitle')}</p>
          <p className="mt-2 text-sm text-muted">{t('app.storageErrorBody', { details: error })}</p>
        </div>
      ) : !loaded ? null : onboarding ? (
        <OnboardingView />
      ) : (
        <Screen route={route} />
      )}
      {Overlay && <Overlay />}
      {!onboarding && <BottomNav route={route} />}
    </div>
  )
}

function Screen({ route }: { route: Route }) {
  switch (route.tab) {
    case 'kalender':
      return <CalendarView />
    case 'overzicht':
      return <OverviewView />
    case 'instellingen':
      return <SettingsView />
    default:
      return <DayView date={route.date} />
  }
}

const TABS = [
  { tab: 'dag', label: 'nav.day', icon: <NotebookPen size={22} />, path: '/' },
  { tab: 'kalender', label: 'nav.calendar', icon: <CalendarDays size={22} />, path: '/kalender' },
  { tab: 'overzicht', label: 'nav.overview', icon: <ChartLine size={22} />, path: '/overzicht' },
  { tab: 'instellingen', label: 'nav.settings', icon: <SettingsIcon size={22} />, path: '/instellingen' },
] as const satisfies { tab: Route['tab']; label: string; icon: ReactNode; path: string }[]

function BottomNav({ route }: { route: Route }) {
  const { t } = useTranslation()
  return (
    <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-bg/85 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl">
      <div className="mx-auto grid max-w-md grid-cols-4">
        {TABS.map((tab) => {
          const active = route.tab === tab.tab
          return (
            <button
              key={tab.tab}
              type="button"
              onClick={() => {
                navigate(tab.path)
                window.scrollTo({ top: 0 })
              }}
              className={cx('flex flex-col items-center gap-1 pt-2.5 pb-2 text-[11px] font-medium transition-colors', active ? 'text-rose-500' : 'text-muted')}
              aria-current={active ? 'page' : undefined}
            >
              <span className={cx('grid h-8 w-14 place-items-center rounded-full transition-colors', active && 'bg-rose-500/12')}>{tab.icon}</span>
              {t(tab.label)}
            </button>
          )
        })}
      </div>
    </nav>
  )
}
