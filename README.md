# Eb & Vloed

App for daily tracking of the menstrual cycle, hormone use and symptoms, aimed at (peri)menopause and hormone therapy.
Originally based on the Excel sheet "Cyclus- en hormoondagboek". The UI is in Dutch and English.

All data stays on the device. There is no account and no backend for the diary; the only server is an optional push
worker for the web app's daily reminder, and it never sees diary data.

## Repository

A pnpm workspace:

| Package                        | What                                                                                                            |
| ------------------------------ | --------------------------------------------------------------------------------------------------------------- |
| [`packages/app`](packages/app) | `@eb-en-vloed/app`: all screens, logic and tests, plus the `Platform` interface                                 |
| [`apps/web`](apps/web)         | The PWA: IndexedDB, Web Push reminders, install hints, update prompt. [README](apps/web)                        |
| [`apps/native`](apps/native)   | iOS and Android (Capacitor): SQLite, local notifications, share sheet, splash. [README](apps/native)            |
| [`apps/worker`](apps/worker)   | Cloudflare Worker that sends the web app's push reminders ([setup](apps/web#daily-reminder-push-notifications)) |

The apps contain no screens of their own. They render `<App platform={…} />` from the shared package and pass a
`Platform` implementation (`packages/app/src/platform.ts`): storage, reminders, saving files, build info and optional
UI (install card and hint, update prompt). TypeScript checks that each app implements all of it.

Versions used by more than one package (React, Tailwind, Vite, TypeScript, …) are defined once in the `catalog` in
`pnpm-workspace.yaml`, so the web and native apps always bundle the same copies.

## Development

Requires Node 24 (`nvm use`) and pnpm (version pinned in `package.json`; `corepack enable` picks it up automatically).

```sh
pnpm install
pnpm app:dev              # web app dev server, also reachable from a phone on the same network
pnpm app:test             # unit tests of the shared package (cycle logic, medication schedule, settings migration, texts)
pnpm app:build            # web app: type check + production bundle in apps/web/dist/
pnpm check                # type check all packages + all tests (shared package and worker)
pnpm app:preview          # serve the web build locally
pnpm app:deploy           # upload the web build via FTP (see apps/web/.env.sample)
pnpm native:sync          # build the native app and copy it into the iOS and Android projects
pnpm native:run:ios       # sync + run on a simulator/device (also native:run:android, native:ios / native:android to open the IDE)
pnpm worker:dev           # push worker locally (also worker:deploy, worker:test)
```

After changing shared code: `pnpm check`, then `pnpm native:sync` and a quick look on a simulator or emulator.

When the shared app needs something new from the platform (a new kind of storage call, a native capability), add it to
`Platform` in `packages/app/src/platform.ts`; the type check then points at the web and native implementations that
need it.

## How it works

- **Daily log** (`packages/app/src/views/DayView.tsx`): every tap is saved immediately. Medication is prefilled from
  the schedule in the settings; the state of that day is snapshotted when the day is edited, so later schedule changes
  don't rewrite history. Swipe left/right to change day.
- **Cycle and phase** (`packages/app/src/lib/cycle.ts`): the cycle day counts from the last "Eerste dag menstruatie".
  The average cycle length comes from the last 6 completed cycles (or the default from the settings). Ovulation is
  estimated at `cycle length - luteal phase (14)`; for completed cycles the actual length is used.
- **Data** (`packages/app/src/lib/store.tsx`): kept in memory and written through the platform's storage (web:
  IndexedDB, native: SQLite). Backups (JSON) and a CSV export are in the settings; the app reminds you to make a backup
  every 14 days. Backups move between the web and native apps.
- **Introduction** (`packages/app/src/views/OnboardingView.tsx`): a new install starts with a few steps (language,
  cycle tracking and last period, medication, symptoms). Restoring a backup from the first screen skips it.
- **Medication**: a list the user manages (presets estradiol, progesterone, testosterone, or any name; the brand goes
  in the dose). Each medication has a stable id that keys `DayEntry.meds`: presets have fixed ids, others
  `med-<slug of the name>`, so removing and re-adding one reconnects its history.
  Dose changes are kept per medication (`doseChanges`: date, previous dose, optional note; see `lib/meds.ts`), so past
  days keep the dose they had. A change starts today; its date (also a planned date in the future) and note can be
  edited in the settings. The CSV export
  has a dose column per medication; the trend chart in the overview marks changes with a dotted line and compares the
  selected metric in the 14 days before and after each change (`compareAround` in `lib/metrics.ts`).
- **Report for the doctor** (`lib/report.ts`, `components/Report.tsx`): a standalone HTML page with medication, dose
  changes (before/after averages), averages, cycle and charts over a chosen period, shared like the CSV and printable
  from any browser. Rendered with `react-dom/server`, which is only loaded when a report is made.
- **Cycle tracking** can be turned off (e.g. after menopause): no cycle day, phases or predictions; bleeding can still
  be logged.
- **Languages** ([i18next](https://www.i18next.com) + react-i18next, set up in `packages/app/src/i18n/`): the texts are
  in `packages/app/src/locales/nl.json` and `en.json`, including the symptom catalog (`symptoms.<id>`). Platform code
  has its own namespace and files: `apps/web/src/locales/*.json` (`web:`) and `apps/native/src/locales/*.json`
  (`native:`), registered in `src/platform/i18n.ts`. Keys are type-checked against `nl.json`, and a key missing from an
  `en.json` is a type error; a test also compares list lengths, `{{variables}}` and tags. Plurals use `_one`/`_other`
  with `count`, rich text uses `<Trans>` with `<b>` in the text. Components use `useTranslation()`, plain functions
  `i18n.t()`. The language follows the device unless chosen in the settings; on a change everything below
  `<Localized>` (`App.tsx`) remounts, so components don't subscribe to language changes. Ids of stored data (symptoms,
  bleeding, scores, phases, routes) stay Dutch: never rename them.

### Settings and backwards compatibility

Settings are stored as one JSON object and always pass through `normalizeSettings` (`lib/entries.ts`), also when
restoring a backup. `Settings.version` (`SETTINGS_VERSION` in `lib/fields.ts`) tells the formats apart:

- no stored settings and no diary: a fresh install (`DEFAULT_SETTINGS`, starts with the introduction);
- no `version` (or no stored settings but a diary): the first version, which was set up for a single user. Its defaults
  are kept in `LEGACY_SETTINGS` (her medication including 'lenzetto', symptoms, Dutch), so nothing changes for her;
- otherwise the current format.

Migrated settings are written back once at startup. When changing the settings format, bump `SETTINGS_VERSION`, add a
step to `normalizeSettings` and a test in `entries.test.ts`.
