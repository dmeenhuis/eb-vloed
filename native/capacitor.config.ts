/// <reference types="@capacitor/keyboard" />
/// <reference types="@capacitor/local-notifications" />
/// <reference types="@capacitor/splash-screen" />
/// <reference types="@capacitor-community/sqlite" />

import type { CapacitorConfig } from '@capacitor/cli'
import { KeyboardResize } from '@capacitor/keyboard'

const config: CapacitorConfig = {
  appId: 'net.qualicode.ebenvloed',
  appName: 'Eb & Vloed',
  webDir: 'dist',
  ios: {
    // The app is a full screen web view; the web app handles the safe areas with env(safe-area-inset-*).
    contentInset: 'never',
  },
  plugins: {
    SystemBars: {
      // Edge to edge: env(safe-area-inset-*) works in the web view (on WebView < 140 Capacitor pads the web view instead).
      insetsHandling: 'native',
      initialViewportFitValueHint: 'cover',
      // Light icons on the splash; switched to follow the theme once the app is visible.
      style: 'DARK',
    },
    SplashScreen: {
      // Hidden by the web splash once it has painted, so the two blend into each other.
      launchAutoHide: false,
      launchFadeOutDuration: 250,
      backgroundColor: '#e11d48',
    },
    Keyboard: {
      // iOS: the web view shrinks to the space above the keyboard. On Android the SystemBars handling does the same.
      resize: KeyboardResize.Native,
    },
    LocalNotifications: {
      smallIcon: 'ic_stat_notification',
      iconColor: '#e11d48',
      // Also show the reminder (and the test notification) while the app is open.
      presentationOptions: ['banner', 'list', 'sound'],
    },
    CapacitorSQLite: {
      iosDatabaseLocation: 'Library/CapacitorDatabase',
      iosIsEncryption: false,
      androidIsEncryption: false,
    },
  },
}

export default config
