# Eb & Vloed

App for daily tracking of the menstrual cycle, hormone use and symptoms. Based on the Excel sheet
"Cyclus- en hormoondagboek". The UI is in Dutch.

All data stays on the device. There is no account and no backend for the diary; the only server is an optional push
worker for the web app's daily reminder, and it never sees diary data.

## Repository

A pnpm workspace:

| Package                          | What                                                                                      |
| -------------------------------- | ----------------------------------------------------------------------------------------- |
| [`packages/app`](packages/app)   | `@eb-en-vloed/app`: all screens, logic and tests, plus the `Platform` interface            |
| [`apps/web`](apps/web)           | The PWA: IndexedDB, Web Push reminders, install hints, update prompt. [README](apps/web)  |
| [`apps/native`](apps/native)     | iOS and Android (Capacitor): SQLite, local notifications, share sheet, splash. [README](apps/native) |
| [`apps/worker`](apps/worker)     | Cloudflare Worker that sends the web app's push reminders ([setup](apps/web#daily-reminder-push-notifications)) |

The apps contain no screens of their own. They render `<App platform={…} />` from the shared package and pass a
`Platform` implementation (`packages/app/src/platform.ts`): storage, reminders, saving files, build info and optional
UI (install card and hint, update prompt). TypeScript checks that each app implements all of it.

Versions used by more than one package (React, Tailwind, Vite, TypeScript, …) are defined once in the `catalog` in
`pnpm-workspace.yaml`, so the web and native apps always bundle the same copies.

## Development

Requires Node 24 (`nvm use`) and pnpm (version pinned in `package.json`; `corepack enable` picks it up automatically).

```sh
pnpm install
pnpm dev              # web app dev server, also reachable from a phone on the same network
pnpm test             # unit tests of the shared package (cycle logic, medication schedule, Excel import)
pnpm check            # type check all packages + all tests (shared package and worker)
pnpm build            # web app: type check + production bundle in apps/web/dist/
pnpm preview          # serve the web build locally
pnpm run deploy       # upload the web build via FTP (see apps/web/.env.sample); `pnpm deploy` is a built-in pnpm command
pnpm native:sync      # build the native app and copy it into the iOS and Android projects
pnpm native:run:ios   # sync + run on a simulator/device (also native:run:android, native:ios / native:android to open the IDE)
pnpm worker:dev       # push worker locally (also worker:deploy, worker:test)
```

After changing shared code: `pnpm check`, then `pnpm native:sync` and a quick look on a simulator or emulator.

When the shared app needs something new from the platform (a new kind of storage call, a native capability), add it to
`Platform` in `packages/app/src/platform.ts`; the type check then points at the web and native implementations that
need it.

The Excel import test runs against the original sheet when it is available at
`~/Downloads/cyclus_en_hormoondagboek juiste versie.xlsx` (or set `CYCLUS_XLSX`).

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
