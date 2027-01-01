# KHABSA 2.0: Stage 1 audit and Cloudflare migration plan

Status: proposal for review. Nothing is deployed, migrated or shut down by this document.

## 1. What exists today

### 1a. Production: this repository (`mtq-0/khabsa`, Render)
| Area | Implementation | Size |
| --- | --- | --- |
| Server | Node 24, Fastify 5, Socket.IO, `RoomManager` (in-memory rooms, persisted to the DB, timers with `setTimeout`) | ~34k lines TS total (client + server) |
| Database | Postgres (Neon, per `render.yaml`), PGlite for tests/dev; 6 SQL migrations; `content-revisions` for built-in content | ~6,400 content items, 225 photo pairs (28 MB WebP in the repo), admin edits in `content_items` |
| Auth | HttpOnly session cookie, CSRF header + Origin check; passwords **scrypt N=16384, r=8** (`node:crypto`) | guests + registered accounts |
| Games | 18 server-authoritative engines (`src/server/games`) + screens (`src/client/games`) | tests: 293 vitest, 41 Playwright, Pages suite |
| Realtime extras | voice: LiveKit (server SDK) or P2P mesh, quick-chat quips with 10 audio clips, 32 animated characters | |
| Payments | KHABSA PLUS, MyFatoorah v2 (server-side verification, recurring with fallback, webhooks, reconcile timer) | sales off |
| Admin | games, content, images (upload via `sharp` → WebP), TMDB posters, categories, reports, users, settings, PLUS, audit | |
| Second edition | GitHub Pages (P2P, the host's browser runs `RoomManager`) | |

### 1b. An existing Cloudflare rebuild: `mtq-0/khabsa-party`, branch `khabsa-2.0`
Found during this audit. It is **already** a "KHABSA 2.0" on Cloudflare, live at `https://khabsa.mtq974410.workers.dev` (checked: HTTP 200, new home screen with a moonlit Amman skyline and a new logo).
- Worker + one Durable Object per room (hibernating WebSockets, alarms as timers), D1, static assets, a `LimiterDO`.
- React 19 + Vite, hand-written CSS, its own art: new logo, 12 characters × 10 expressions, 20 game covers, scenes.
- 20 games (the 18 here under different ids, e.g. `outsider` / `court` / `auction`, plus `my-people` and `eyewitness`), party playlists, XP, friends, leaderboards. PROGRESS.md reports 96 tests and a socket simulator.
- **Missing compared with production:** admin dashboard (its own PROGRESS.md says so), KHABSA PLUS / MyFatoorah, the content-revisions system and admin content edits, image uploads, TMDB admin, quick-chat quips and their audio, the 32 player characters, password reset (neither has it), the GitHub Pages edition. It uses **PBKDF2**, so production scrypt hashes would need a verifier.

This is the most important decision of the project (section 4).

## 2. Cloudflare compatibility of the current server
| Piece | Works on Workers? | Plan |
| --- | --- | --- |
| Fastify, `@fastify/*` | No (binds a Node HTTP server) | Routes are thin. Port them to a small router (Hono or plain `fetch`) and keep the zod schemas. |
| Socket.IO | No (it needs a long-lived Node server) | One Durable Object per room with plain WebSockets (hibernation API). The client transport swaps `socket.io-client` for a WebSocket. `socketTransport.ts` already abstracts it (the Pages edition uses it). |
| `RoomManager` | Partly | Its logic is pure TS, but it owns many rooms, uses `setTimeout` and writes to Postgres. Make it one room per instance, use DO alarms as the timers and DO storage for snapshots. Match results go to D1. |
| Game engines (`src/server/games`) | Yes | Pure TS: reuse unchanged. |
| Postgres / PGlite SQL | Needs conversion | D1 is SQLite. Convert `uuid`, `jsonb`, `timestamptz`, `text[]`, partial indexes (supported), row-level security (drop it, D1 has none), `now()`, `interval` and `numeric`. About 25 tables. |
| scrypt passwords | Yes with `nodejs_compat` (`node:crypto` scrypt). **CPU cost:** about 50–100 ms per login. | Needs the **Workers Paid plan** (30 s CPU; Free allows 10 ms). Alternative: verify scrypt once at login and re-hash to PBKDF2-SHA256 (WebCrypto). Still above 10 ms on Free. |
| `sharp` (image upload → WebP) | No | Cloudflare Images (paid) or client-side resize/encode in the admin browser (canvas → WebP), then store in R2. |
| Photos (28 MB in the repo) | | Move to R2, or Static Assets (25 MiB per file limit, fine). |
| LiveKit server SDK | Partly (token signing is JWT, doable with WebCrypto) | Keep P2P mesh as the default; LiveKit tokens via a small JWT signer. Cloudflare Realtime TURN for hard networks. |
| MyFatoorah client | Yes (it is `fetch`) | Reuse `src/server/plus/*` almost as is. Replace the reconcile `setInterval` with a Cron Trigger. |
| Sessions, rate limits | Yes | D1 + a limiter DO or KV (as khabsa-party does). |
| Cron jobs (session purge, PLUS reconcile) | Yes | Cron Triggers. |
| Static client | Yes | Workers Static Assets with SPA fallback. |

## 3. Data migration (Neon Postgres → D1), no data loss
1. **Backup first:** `pg_dump` of Neon (custom format) plus a plain SQL copy, stored outside Render and checked by restoring into a scratch Postgres and comparing row counts. This needs your Neon connection string or a dump you make.
2. An export script maps each table to D1's schema. uuid → text, jsonb → text JSON, arrays → JSON, timestamps → ISO or epoch ms. It keeps ids, so sessions, friends, matches, achievements, content items with admin edits, PLUS subscriptions and payments all stay linked.
3. Import into a **staging** D1. Verify row counts and checksums per table, log in with a real account (scrypt verifier), and compare a sample of content items and admin edits.
4. Cut-over only with your approval: freeze writes on Render (maintenance flag), run a final delta export, import, switch DNS or the route, watch, and keep Render running and read-only for rollback.

## 4. The decision I need from you
**A. Build 2.0 on this repository (production) and move it to Cloudflare.**
- It keeps every working system with its tests: admin, PLUS, content revisions, 18 engines, quips, characters and the Pages edition.
- Work: port the server layer (section 2), then build the new design system and rebuild each game screen.
- Risk: lowest for data and features. The new visual identity is designed fresh.

**B. Build 2.0 on `khabsa-party` (already on Cloudflare, already redesigned).**
- Infrastructure and a new look already exist.
- Work: port everything it lacks (admin, PLUS/MyFatoorah, content revisions and admin edits, uploads, TMDB, quips and audio, characters). Reconcile game ids and rules between the two code bases (18 vs 20 games, different engines). Verify scrypt hashes on login.
- Risk: two different engine sets and content stores to merge, with high regression risk on the games players use today.

**C. Hybrid (my recommendation).**
- Use **A's code** (engines, content, admin, PLUS, tests) as the functional base.
- Take **B's proven Cloudflare patterns**: the DO room adapter, hibernation, alarms, the limiter and the deploy workflow. Reuse its code where it fits.
- Design the new identity fresh, using B's art only where you want it.
- The two games only B has (`my-people`, `eyewitness`) can be ported later as new games, which could also be the first PLUS exclusives.

Please also tell me: have you seen `khabsa-party` live, and do you want its visual style, or a new one?

## 5. What I need from you to run stages 2–5 and 12
- A Cloudflare API token and account id (Workers, D1, R2, KV, DO edit rights) as GitHub secrets (`CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`) in this repository. `khabsa-party` already has them, but I cannot read secrets.
- Confirmation that you will use the **Workers Paid plan** ($5/month), for scrypt logins and DO limits, or acceptance of the re-hash approach.
- Neon access for the backup (connection string as a secret), or a dump you make.
- For payments: MyFatoorah test key as a Worker secret on staging. Later, the live key and the webhook URL on the new domain.

## 6. Stages and PRs (each one reviewed and merged only with your approval)
| # | PR | Content | Done when |
| --- | --- | --- | --- |
| 1 | this | audit and plan | you choose A/B/C |
| 2 | `cf/infrastructure` | `wrangler.jsonc`, Worker entry, static assets, D1 schema (converted migrations), R2 bucket for photos/uploads, KV, staging deploy workflow | staging URL serves the current client; `wrangler dev` tests run in CI |
| 3 | `cf/api` | auth (scrypt verifier), profile, friends, invites, leaderboards, achievements, admin, content + content revisions, categories, uploads (R2), TMDB, reports | the existing API tests run against the Worker (same HTTP contract) |
| 4 | `cf/rooms` | RoomDO: one room per DO, WebSockets (hibernation), alarms as timers, reconnection, dedupe, quips, drawing relay, voice signalling; match results to D1 | all 18 engines finish over real sockets; the current Playwright room suites pass against staging |
| 5 | `cf/plus` | MyFatoorah on Workers (secrets), callback, webhook, Cron reconcile; data migration script + verified dry run | sandbox payment e2e passes on staging; dry-run import row counts match |
| 6 | `design/system-2` | new tokens, type, components, motion and sound kit, built fresh | component gallery page, a11y and contrast checks |
| 7 | `ui/home-library` | new home (intro, featured, categories, trending, recently played, friends activity), navigation, library | e2e of every navigation path, mobile + desktop |
| 8 | `ui/rooms` | create, join, lobby (animated players, status, host controls, teams where the game has teams) | multiplayer e2e with join/leave/reconnect |
| 9a–9f | `games/<family>` | each game rebuilt around its mechanics, in groups of 3–4 games per PR: (a) outsider family, (b) quiz/speed, (c) drawing, (d) voting/social, (e) party games, (f) the rest | each game's e2e plays to results; screenshots reviewed |
| 10 | `ui/flow-results` | round prep, transitions, results, winner, sounds | e2e + reduced-motion checks |
| 11 | `qa/regression` | full regression, performance (Lighthouse, long session), security review, load test of a DO room | report with numbers |
| 12 | `deploy/cutover` | production deploy, data migration, controlled traffic switch, Render kept for rollback | your go-ahead at each step |

Content review of the remaining 16 games continues in parallel PRs through `content-revisions`.

## 7. Honest scope notes
- This is a multi-week programme. Stages 2–5 and 12 need the access listed in section 5. Without it I can still build and test everything locally with `wrangler dev` (local D1, DO and R2), but not deploy.
- Render stays up until you approve the cut-over, and after it as a rollback.
- The GitHub Pages edition (P2P, no server) can keep working from the same client code, or be retired. Your choice.
