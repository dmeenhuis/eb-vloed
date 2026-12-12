import i18next from 'i18next'
import { initReactI18next } from 'react-i18next'
import en from '../locales/en.json'
import nl from '../locales/nl.json'

/**
 * Translations live in `src/locales/<lang>.json` (namespace `translation`); `nl.json` is the reference and
 * `en.json` must have the same keys (checked by a test). Plurals use i18next's `_one` / `_other` suffixes with `count`.
 * Platform apps add their own namespace with `i18n.addResourceBundle` (see apps/web and apps/native).
 */
declare module 'i18next' {
  interface CustomTypeOptions {
    defaultNS: 'translation'
  }
  interface ResourceNamespaceMap {
    translation: typeof nl
  }
}

export type Lang = 'nl' | 'en'

export const LANGUAGES: { id: Lang; label: string }[] = [
  { id: 'nl', label: 'Nederlands' },
  { id: 'en', label: 'English' },
]

const LOCALES: Record<Lang, string> = { nl: 'nl-NL', en: 'en-GB' }
/** Remembers the last used language, for what is shown before the settings are loaded (e.g. the native splash). */
const HINT_KEY = 'eb-en-vloed:lang'

export const isLang = (v: unknown): v is Lang => v === 'nl' || v === 'en'

export const i18n = i18next.createInstance()

void i18n.use(initReactI18next).init({
  // `satisfies`: a key missing from en.json is a type error (the test also compares list lengths and variables).
  resources: { nl: { translation: nl }, en: { translation: en satisfies typeof nl } },
  lng: 'nl',
  fallbackLng: 'nl',
  supportedLngs: ['nl', 'en'],
  // Resources are bundled: initialise synchronously, so `t` works right after import.
  initAsync: false,
  // React escapes text itself.
  interpolation: { escapeValue: false },
  // The app remounts everything below <Localized> on a language change (see App.tsx), so components don't need to
  // subscribe to language changes; that also allows switching during render without updating other components.
  react: { bindI18n: false, useSuspense: false },
})

export function setLanguage(lang: Lang) {
  if (i18n.language === lang) return
  void i18n.changeLanguage(lang)
  try {
    localStorage.setItem(HINT_KEY, lang)
  } catch {
    // Storage unavailable (private mode): only the splash falls back to the device language.
  }
}

export const getLanguage = (): Lang => (isLang(i18n.language) ? i18n.language : 'nl')
export const locale = (): string => LOCALES[getLanguage()]

/** The first supported language in the device's preferences; English when none matches. */
export function deviceLanguage(): Lang {
  const prefs = typeof navigator === 'undefined' ? [] : navigator.languages?.length ? navigator.languages : [navigator.language]
  for (const pref of prefs) {
    const lang = pref?.slice(0, 2).toLowerCase()
    if (isLang(lang)) return lang
  }
  return 'en'
}

/** Best guess before the settings are loaded: the language used last time, otherwise the device language. */
export function initialLanguage(): Lang {
  try {
    const hint = localStorage.getItem(HINT_KEY)
    if (isLang(hint)) return hint
  } catch {
    // ignore
  }
  return deviceLanguage()
}
