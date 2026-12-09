import { App } from '@capacitor/app'
import { Capacitor } from '@capacitor/core'
import { Haptics, ImpactStyle } from '@capacitor/haptics'
import { Keyboard } from '@capacitor/keyboard'

/** Controls that toggle a state get a light tick, like native switches and segmented controls. */
const TOGGLES = 'button[role=switch], button[role=checkbox], button[aria-pressed]'

/** Native behavior on top of the shared web app. Styling hooks are in native.css. */
export function setupNative() {
  if (!Capacitor.isNativePlatform()) return
  const html = document.documentElement
  html.classList.add('native', `native-${Capacitor.getPlatform()}`)

  document.addEventListener(
    'click',
    (e) => {
      const toggle = (e.target as Element | null)?.closest<HTMLButtonElement>(TOGGLES)
      if (toggle && !toggle.disabled) void Haptics.impact({ style: ImpactStyle.Light })
    },
    { capture: true },
  )

  // The tab bar would otherwise sit on top of the keyboard (the web view shrinks to the space above it).
  void Keyboard.addListener('keyboardWillShow', () => html.classList.add('keyboard-open'))
  void Keyboard.addListener('keyboardWillHide', () => html.classList.remove('keyboard-open'))

  // Fields that save on blur (notes, weight) are written before the app may be suspended.
  void App.addListener('pause', () => (document.activeElement as HTMLElement | null)?.blur())
}
