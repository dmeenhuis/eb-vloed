import { Capacitor } from '@capacitor/core'
import * as web from '@web/lib/platform'

/** iPhone/iPad. */
export const isIOS = () => Capacitor.getPlatform() === 'ios' || web.isIOS()

/** The native app counts as "installed": no install hints, reminders are available. */
export const isStandalone = () => Capacitor.isNativePlatform() || web.isStandalone()
