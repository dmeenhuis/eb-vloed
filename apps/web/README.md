# Eb & Vloed – web app (PWA)

The browser / installed PWA version. The screens come from [`@eb-en-vloed/app`](../../packages/app); this package adds
the web platform (`src/platform/`): IndexedDB storage, Web Push reminders via the [push worker](../worker), downloads
and the share sheet, the install card and hint, and the update prompt. Commands: see the [root README](../../README.md)
(`pnpm dev`, `pnpm build`, `pnpm run deploy`), or run them in this folder.

## Deploying

`pnpm build` and upload the contents of `dist/` to any static host (or use `pnpm run deploy`, configured in `.env`; see
`.env.sample`). The bundle uses relative paths, so it can live in a subdirectory. It must be served over **HTTPS** for
the PWA (install + offline) to work.

### iOS

Works in Safari (and on iOS 16.4+ also in Chrome/Edge). Differences from Android:

- There is no install prompt; the app shows "Deel → Zet op beginscherm" instructions instead (in the browser only).
- The installed home screen app has **its own storage, separate from Safari**. Install first, then start logging or
  import data. Safari tabs may lose their data after 7 days without use; the installed app is exempt.
- Backups and CSV exports use the share sheet ("Bewaar in Bestanden"), because downloads are unreliable in home screen apps.
- Inputs use a 16px font size, otherwise Safari zooms in on focus.

## Storage

IndexedDB (`src/platform/storage.ts`), with a request for persistent storage. The database name is still the app's
original name, `cyclusdagboek`, so existing data is kept.

## Updates

`src/platform/UpdatePrompt.tsx`: the app checks for a new version when it comes back to the foreground (at most every
30 s), every 15 minutes while open and when the connection returns. A new version waits until the user taps
"Vernieuwen"; pending writes are flushed before reloading.

## Daily reminder (push notifications)

Reminders are sent by a small Cloudflare Worker in [`apps/worker`](../worker) (free plan is plenty). It only stores the
push subscription, the reminder time, weekdays, time zone and language (of the notification text); no diary data. Every minute a cron trigger sends the
reminders that are due. Without `VITE_PUSH_API_URL` the reminder settings are hidden. (The native apps don't use the
worker: they schedule local notifications.)

One-time setup:

```sh
cd apps/worker
npx wrangler login
npx wrangler d1 create eb-en-vloed-push       # copy the database_id into wrangler.jsonc
# In wrangler.jsonc, set ALLOWED_ORIGINS (where the app is hosted) and VAPID_SUBJECT (mailto: address).
pnpm run vapid-keys                            # prints a key pair
npx wrangler secret put VAPID_PUBLIC_KEY       # paste the public key
npx wrangler secret put VAPID_PRIVATE_KEY      # paste the private key
pnpm run db:migrate:remote
pnpm run deploy                                # prints the worker URL
```

Then set `VITE_PUSH_API_URL` in `apps/web/.env` to the worker URL and rebuild/deploy the app.

Local development: copy `apps/worker/.dev.vars.example` to `apps/worker/.dev.vars` (keys from `pnpm run vapid-keys`),
run `pnpm run db:migrate:local` in `apps/worker`, then `pnpm worker:dev` and build the app with
`VITE_PUSH_API_URL=http://127.0.0.1:8787`. Trigger the cron manually with
`curl "http://127.0.0.1:8787/__scheduled?cron=*+*+*+*+*"`.

Updating an existing worker: apply new migrations first (`pnpm run db:migrate:remote`), then `pnpm run deploy`. For
example `0002_lang.sql` adds the language column the new code writes to; existing subscriptions default to Dutch until
the app re-syncs them (on its next start).

Notes:
- iPhone: only works in the app installed on the home screen (iOS 16.4+).
- Reminders that are more than 2 hours late (e.g. after an outage) are skipped. Subscriptions that the push service
  reports as gone (app removed, permission revoked) are deleted automatically.
- The app re-syncs its subscription on every start, so a changed time zone, a restored backup or rotated VAPID keys
  are picked up automatically.
