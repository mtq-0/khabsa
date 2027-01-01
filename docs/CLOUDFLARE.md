# KHABSA on Cloudflare: stage 2 (infrastructure and staging)

Production stays on Render. This stage adds the Cloudflare side next to it, deploys only a **staging** Worker, and
touches no production data.

## Live staging (deployed 2027-01-01 from this branch)
- URL: https://khabsa-staging.mtq974410.workers.dev. `/api/health`: D1 ok, KV ok, Durable Objects ok, **R2 skipped** (R2 is not enabled on the account yet). The client, deep links and the quick-chat mp3 are served; `/api/*` answers NOT_MIGRATED.
- Resources on the account: D1 `khabsa-staging` (schema applied), KV `khabsa-staging-cache`, Worker `khabsa-staging`.
- **Name clash avoided:** the account already has a Worker and a D1 called `khabsa` (the khabsa-party deployment). This project's production names are therefore `khabsa-web` / `khabsa-web-media`, so a future production deploy can never overwrite khabsa-party.
- **R2:** Cloudflare answers "Please enable R2 through the Cloudflare Dashboard". It has to be switched on once (R2 → Enable; the free tier is 10 GB, and Cloudflare asks for a payment method). Until then the provisioning deploys staging without the MEDIA binding and the health check reports it as skipped. R2 is needed from stage 3 (uploaded files and photos).

## What is here
| Piece | File | Status |
| --- | --- | --- |
| Worker entry | `src/worker/index.ts` | Serves the built client (Static Assets, SPA fallback) and `/api/health`. Every other `/api/*` and `/socket.io/*` answers **503 NOT_MIGRATED** (stages 3–4), never a fake answer. |
| Room Durable Object | `src/worker/roomDO.ts` | Binding and SQLite storage proven by the health check. The room logic comes in stage 4. |
| D1 schema | `migrations-d1/0001_schema.sql` | All 26 Postgres tables, columns, keys, unique indexes, foreign keys and checks, converted to SQLite. |
| R2 | binding `MEDIA` | Will hold the bytes of the `files` table under the same keys (stage 3). |
| KV | binding `CACHE` | For cached settings and popular games (stage 3). |
| Config | `wrangler.jsonc` | Top level = production (not deployed before stage 12). `env.staging` = `khabsa-staging`. |
| Provisioning | `scripts/cf-provision.mjs staging` | Creates the staging D1, KV and R2 if missing, reuses them if they exist, and writes their ids into the staging block. Refuses production. |
| Deploy | `.github/workflows/staging.yml` | On push to `cf/**` or by hand: build, provision, D1 migrations, deploy staging, smoke test (`/api/health`, `/`, a deep link). Stops with a warning if the secrets are missing. |

## Tests (run in CI on every PR, no Cloudflare account needed: local workerd)
- `tests/d1Schema.test.ts`: the D1 schema equals the Postgres schema (same tables, columns, nullability, primary keys, named unique indexes, inline unique constraints, foreign keys). It also checks that the rules still hold: uuid default format, ISO timestamps, username format, case-insensitive unique email, registered accounts need email + password, JSON validity, enums, one friendship per unordered pair, cascades, content dedupe without a pack, one live PLUS subscription, file key format. The one intended difference: `files.data` (bytes) moves to R2.
- `tests/worker.test.ts`: the real Worker in workerd. Health is OK for D1, R2, KV and the DO. It checks the client, assets (mp3 content type) and deep links, and that unmigrated APIs say NOT_MIGRATED.
- `tests/passwordCompat.test.ts`: see below.

## Passwords: existing accounts keep working
- Render stores `scrypt$16384$<salt>$<key>` (N=16384, r=8, p=1, 64-byte key, `node:crypto`).
- With `nodejs_compat`, workerd has `node:crypto` scrypt. The test runs **the same `src/server/auth/auth.ts`** inside workerd. A hash made on Render verifies in the Worker, a wrong password fails, and a hash made in the Worker verifies on Render. So **nobody has to reset a password**, and Render stays a working fallback even after someone changes their password on Cloudflare.
- Cost, **measured on Cloudflare**: a temporary probe Worker ran the same verify code on the account (it was deleted after the test). Workers Analytics reported **CPU time p50 = 45 ms, p99 = 67 ms** per password check (29 requests, 0 errors). The account is on the **Free plan** (no subscriptions), whose limit is 10 ms CPU per request. Cloudflare tolerated the overrun in this short test, but it is not guaranteed and fails under steady use. So the **Workers Paid plan ($5/month, 30 s CPU) is needed** before accounts log in on Cloudflare (stage 3). Lowering the scrypt cost would weaken every account and is not recommended.

## Costs (only what is used)
- Staging uses Workers, Static Assets, D1, R2, KV and SQLite Durable Objects. All of them have free quotas, and staging traffic stays well inside them.
- Paid: only the Workers Paid plan, when we confirm the login CPU time (above). No Cloudflare Images, Queues, Hyperdrive or anything else is enabled.

## Run it yourself
```bash
npm run build
npm run cf:migrate:local          # local D1 with the schema
npm run cf:dev                    # http://localhost:8787 (local D1/R2/KV/DO)
curl localhost:8787/api/health
```
Staging needs the repository secrets `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`. The token needs these permissions: Workers Scripts (edit), D1 (edit), Workers KV Storage (edit), R2 (edit), Account Settings (read). Then push to a `cf/**` branch, or run "Cloudflare staging" from the Actions tab.
