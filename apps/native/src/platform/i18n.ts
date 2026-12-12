import { i18n } from '@eb-en-vloed/app'
import en from '../locales/en.json'
import nl from '../locales/nl.json'

/** Texts of the native platform code, in namespace 'native' next to the shared app's texts (see packages/app/src/i18n). */
declare module 'i18next' {
  interface ResourceNamespaceMap {
    native: typeof nl
  }
}

i18n.addResourceBundle('nl', 'native', nl)
// `satisfies`: a key missing from en.json is a type error.
i18n.addResourceBundle('en', 'native', en satisfies typeof nl)
