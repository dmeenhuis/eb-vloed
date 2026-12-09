# Eb & Vloed

Mobile-first PWA for daily tracking of the menstrual cycle, hormone use and symptoms. Based on the Excel sheet
"Cyclus- en hormoondagboek". The UI is in Dutch.

All data stays on the device (IndexedDB). There is no backend.

## Development

Requires Node 24 (`nvm use`) and pnpm (version pinned in `package.json`; `corepack enable` picks it up automatically).

```sh
pnpm install
pnpm dev           # dev server, also reachable from a phone on the same network
pnpm test          # unit tests (cycle logic, medication schedule, Excel import)
pnpm check         # type check web, native and worker + all tests
pnpm build         # type check + production bundle in dist/
pnpm preview       # serve dist/ locally
pnpm run deploy    # upload dist/ via FTP (see .env.sample); `pnpm deploy` is a built-in pnpm command
```

The Excel import test runs against the original sheet when it is available at
`~/Downloads/cyclus_en_hormoondagboek juiste versie.xlsx` (or set `CYCLUS_XLSX`).

## Deploying

`pnpm build` and upload the contents of `dist/` to any static host (or use `pnpm run deploy`). The bundle uses relative paths, so it can
live in a subdirectory. It must be served over **HTTPS** for the PWA (install + offline) to work.

### iOS

Works in Safari (and on iOS 16.4+ also in Chrome/Edge). Differences from Android:

- There is no install prompt; the app shows "Deel → Zet op beginscherm" instructions instead (in the browser only).
- The installed home screen app has **its own storage, separate from Safari**. Install first, then start logging or
  import data. Safari tabs may lose their data after 7 days without use; the installed app is exempt.
- Backups and CSV exports use the share sheet ("Bewaar in Bestanden"), because downloads are unreliable in home screen apps.
- Inputs use a 16px font size, otherwise Safari zooms in on focus.

## Daily reminder (push notifications)

Reminders are sent by a small Cloudflare Worker in [`worker/`](worker) (free plan is plenty). It only stores the push
subscription, the reminder time, weekdays and time zone; no diary data. Every minute a cron trigger sends the reminders
that are due. Without `VITE_PUSH_API_URL` the reminder settings are hidden.

One-time setup:

```sh
cd worker
npx wrangler login
npx wrangler d1 create eb-en-vloed-push       # copy the database_id into wrangler.jsonc
# In wrangler.jsonc, set ALLOWED_ORIGINS (where the app is hosted) and VAPID_SUBJECT (mailto: address).
pnpm run vapid-keys                            # prints a key pair
npx wrangler secret put VAPID_PUBLIC_KEY       # paste the public key
npx wrangler secret put VAPID_PRIVATE_KEY      # paste the private key
pnpm run db:migrate:remote
cd .. && pnpm worker:deploy                    # prints the worker URL
```

Then set `VITE_PUSH_API_URL` in `.env` to the worker URL and rebuild/deploy the app.

Local development: copy `worker/.dev.vars.example` to `worker/.dev.vars` (keys from `pnpm run vapid-keys`), run
`pnpm run db:migrate:local` in `worker/`, then `pnpm worker:dev` and build the app with `VITE_PUSH_API_URL=http://127.0.0.1:8787`.
Trigger the cron manually with `curl "http://127.0.0.1:8787/__scheduled?cron=*+*+*+*+*"`.

Notes:
- iPhone: only works in the app installed on the home screen (iOS 16.4+).
- Reminders that are more than 2 hours late (e.g. after an outage) are skipped. Subscriptions that the push service
  reports as gone (app removed, permission revoked) are deleted automatically.
- The app re-syncs its subscription on every start, so a changed time zone, a restored backup or rotated VAPID keys
  are picked up automatically.

## Native apps

The iOS and Android apps in [`native/`](native) (Capacitor) build this `src/` directly; see its README. They replace
`lib/db.ts`, `lib/reminder.ts`, `lib/platform.ts`, `lib/backup.ts` (`saveFile`) and `components/UpdatePrompt.tsx`
with native versions that must keep the same exports (their type check fails otherwise). `src/theme.css` is shared
too; `src/index.css` only adds the Tailwind and font imports.

Dependencies used by both (React, Tailwind, Vite, …) are versioned once in the `catalog` in `pnpm-workspace.yaml`.
After changing the web app, run `pnpm check` (type checks of all packages and all tests) and `pnpm native:sync`.

## How it works

- **Daily log** (`src/views/DayView.tsx`): every tap is saved immediately. Medication is prefilled from the schedule
  in the settings; the state of that day is snapshotted when the day is edited, so later schedule changes don't rewrite history.
- **Cycle and phase** (`src/lib/cycle.ts`): the cycle day counts from the last "Eerste dag menstruatie". The average
  cycle length comes from the last 6 completed cycles (or the default from the settings). Ovulation is estimated at
  `cycle length - luteal phase (14)`; for completed cycles the actual length is used.
- **Storage** (`src/lib/db.ts`): IndexedDB, with a request for persistent storage. Backups (JSON) and a CSV export
  are in the settings. The app reminds you to make a backup every 14 days.
- **Updates** (`src/components/UpdatePrompt.tsx`): the app checks for a new version when it comes back to the foreground
  (at most every 30 s), every 15 minutes while open and when the connection returns. A new version waits until the
  user taps "Vernieuwen"; pending writes are flushed before reloading.
