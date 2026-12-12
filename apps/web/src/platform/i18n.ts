import { i18n } from '@eb-en-vloed/app'
import en from '../locales/en.json'
import nl from '../locales/nl.json'

/** Texts of the web platform code, in namespace 'web' next to the shared app's texts (see packages/app/src/i18n). */
declare module 'i18next' {
  interface ResourceNamespaceMap {
    web: typeof nl
  }
}

i18n.addResourceBundle('nl', 'web', nl)
// `satisfies`: a key missing from en.json is a type error.
i18n.addResourceBundle('en', 'web', en satisfies typeof nl)
