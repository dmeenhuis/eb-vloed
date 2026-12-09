# Eb & Vloed – native apps (iOS and Android)

The iOS and Android apps for [Eb & Vloed](..). They are built with [Capacitor 8](https://capacitorjs.com): the
web app's React UI runs in a native web view, so the apps look and behave exactly like the web app, with native
storage, reminders, sharing, haptics and launch screen on top.

All data stays on the device. There is no backend and no account; the apps don't even request internet access on
Android.

## How it is put together

The native app has no copy of the UI: it builds the web app's `../src` directly. It is a package in the repository's
pnpm workspace; the versions it shares with the web app (React, Tailwind, Vite, …) are defined once in the `catalog` of
`../pnpm-workspace.yaml`, so both always use the same installed copy.
A handful of web modules are swapped for native versions at build time (`vite.config.ts`, `OVERRIDES`):

| Web module                       | Native version (`src/overrides/`) |                                                           |
| -------------------------------- | --------------------------------- | --------------------------------------------------------- |
| `lib/db.ts` (IndexedDB)          | `db.ts`                           | SQLite database                                           |
| `lib/reminder.ts` (Web Push)     | `reminder.ts`                     | local notifications                                       |
| `lib/backup.ts` (`saveFile`)     | `backup.ts`                       | native share sheet; everything else is the web code       |
| `lib/platform.ts`                | `platform.ts`                     | counts as "installed", so no install hints                |
| `components/UpdatePrompt.tsx`    | `UpdatePrompt.tsx`                | nothing: updates come through the stores                  |

`src/overrides/check.ts` makes the type check fail when an override no longer provides every export of the web
module it replaces, so a change in the web app can't silently break the native app. Run `pnpm check` in the repository
root to type check all packages and run all tests.

Native-only additions live in `src/native/`: the animated splash (`Splash.tsx`), haptics on toggles, hiding the tab
bar while the keyboard is open and saving open fields when the app goes to the background (`setup.ts`). `src/native.css`
adds a frosted backdrop under the status bar, rubber-band scrolling on iOS and disables text selection outside fields.

### Storage

Following [Capacitor's storage guidance](https://capacitorjs.com/docs/guides/storage): IndexedDB and localStorage in a
web view can be evicted by the OS (on iOS) when space runs low, so the native apps use SQLite
([`@capacitor-community/sqlite`](https://github.com/capacitor-community/sqlite)). The database lives in the app's
private data directory (iOS: `Library/CapacitorDatabase`, Android: the app's `databases` directory):

- `entries`: one row per diary day (`date` primary key, the entry as JSON, `updated_at`)
- `meta`: key/value, currently only `settings`
- schema changes: add a step to `UPGRADES` in `src/overrides/db.ts` (tracked with `PRAGMA user_version`)

Writes are queued in order; restoring a backup replaces everything in one transaction.

The database is included in the phone's own backups (iCloud/Finder backup on iOS, Android Auto Backup to Google
Drive, end-to-end encrypted when the phone has a screen lock), so it survives switching phones. Disable that with
`android:allowBackup="false"` / by excluding the folder from backup if that's not wanted. The JSON backup and CSV
export in the settings work as in the web app, through the share sheet ("Bewaar in Bestanden", Drive, mail, …).

Moving from the web app: make a backup in the web app and restore it in the native app (Instellingen → Gegevens).

### Reminders

The daily reminder is a local notification: one repeating notification per selected weekday, scheduled by the OS
(iOS: calendar trigger, Android: alarm that reschedules itself and survives reboots). It needs no server and no
internet, and doesn't depend on the app being opened. The schedule is re-applied at startup, after changes and when
the app returns to the foreground (picks up permission changes and time zone changes). Android uses inexact alarms
(may be a few minutes late in deep sleep) to avoid the "Alarms & reminders" permission.

Limits: Focus/Do Not Disturb can silence it; on Android a *Force stop* in the system settings, app hibernation after
months without use, or aggressive battery savers on some brands can stop it until the app is opened again.

The Cloudflare push worker in `../worker` is only used by the web app. Remote push for the native apps would
need APNs (iOS) and FCM (Android) support in the worker; the reminder module is a single swap-in place for that.

### Launch screen

The native launch screen (iOS storyboard image / Android 12 splash screen API) shows the app's mark (crescent moon above
the waves) on rose, or deep wine in dark mode. The web splash (`src/native/Splash.tsx`) starts pixel-identical to it,
so the handover is invisible, then lets the tide come in while the diary loads, and fades into the app. It respects
"reduce motion".

## Development

Requires Node 24 (`nvm use`), pnpm, Xcode (iOS 16.4+ deployment target; Tailwind 4 needs Safari 16.4) and Android
Studio (SDK 36, minimum Android 7). Install once in the repository root (`pnpm install`); the commands below run in
`native/`, or from the root as `pnpm native:sync`, `pnpm native:ios`, `pnpm native:run:android`, etc.

```sh
pnpm dev            # the shared UI in a browser (uses the web storage and has no reminders)
pnpm typecheck
pnpm sync           # build + copy into ios/ and android/ (run after every change, also to the web source)
pnpm ios            # sync + open Xcode
pnpm android        # sync + open Android Studio
pnpm run:ios        # sync + run on a simulator/device (also run:android)
pnpm assets         # regenerate icons, launch screens and the notification icon (scripts/generate-assets.mjs)
```

Live reload on a device: `pnpm dev`, then `npx cap run ios -l --external` (or `android`).

The artwork (mark, colors, splash sizes) is defined once in `src/native/brand.ts` and used by both the splash and
`pnpm assets`. The generator writes the iOS app icon (with dark and tinted variants), the launch images, Android
adaptive/monochrome/legacy icons, the Android 12 splash icon and the status bar notification icon.

## Releasing

- Version: `version` in `package.json` (shown in the app), `MARKETING_VERSION`/`CURRENT_PROJECT_VERSION` in Xcode,
  `versionName`/`versionCode` in `android/app/build.gradle`.
- iOS: set the signing team in Xcode, then Product → Archive. `PrivacyInfo.xcprivacy` declares no tracking and no data
  collection; `ITSAppUsesNonExemptEncryption` is `false`.
- Android: `cd android && ./gradlew bundleRelease` with a signing config; test the release build (R8 is a good idea to
  enable before Play requires it).
- Bundle ID / application ID: `net.qualicode.ebenvloed`.
