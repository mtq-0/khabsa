# The ten party games (خبصة الكبيرة)

Added on top of the original eight games, using the same rooms, lobby, chat, voice, scoring and XP.

| id | game | players | secret kept on the server |
|---|---|---|---|
| `innocent-suspect` | المتهم البريء | 3-12 | the truth (accused only), each player's clue cards |
| `believe-lie` | كذبة وصدّقوها | 3-12 | who wrote which answer until the reveal |
| `cursed-word` | الكلمة الملعونة | 3-12 | your own word is never sent to you |
| `drawing-chaos` | خربط الرسمة | 3-12 | every chain, except the one step you hold |
| `secret-mission` | المهمة السرية | 3-12 | missions, and who is an observer |
| `khabsa-court` | محكمة خبصة | 3-12 | the prosecutor's unshown evidence, votes |
| `crazy-auction` | مزاد المجانين | 3-12 | an item's value and effect until it is sold |
| `same-brain` | نفس المخ | 3-12 | answers until the simultaneous reveal |
| `make-laugh` | اضحكني إذا بتقدر | 3-12 | none (the target decides) |
| `five-seconds` | خمس ثواني | 3-12 | typed answers hidden during the countdown |

The room limit stays 12 (`room-settings` caps capacity at 12 for every game).

## Where things are
- Engines: `src/server/games/party/*.ts` (pure reducers, same `GameEngine` interface as the older games). Shared helpers: `party/kit.ts`.
- Content (all Arabic, 200+ entries per pool, kept in code so nothing in the database changes): `src/server/games/party/content/*.ts`.
  `quality.ts` keeps thin entries out of the playable pool.
- Matching for نفس المخ: `src/shared/matching.ts` (normalisation + strict / normal / loose rules, no AI service).
- Catalogue and settings: `src/shared/partyGames.ts` (merged into `GAMES`).
- Screens: `src/client/games/party/*.tsx`, lazy-loaded per game from `pages/Room.tsx`.
- Art: new mascots in `art/kit.tsx`, colour worlds and scenes in `art/index.tsx`.

## Engine additions (backward compatible)
- `GameEngine.staticContent`, `usedKeys()`: the content lives in code; the room remembers the keys already played per game (`room.usedStatic`, snapshotted with the room) so nothing repeats from one game to the next.
- `GameEngine.onChat()`: lets a game watch room chat (الكلمة الملعونة catches a typed forbidden word).
- Sub-deadlines (reports, claims, laugh backing) use the existing `nextWake()`.

## Database
No migration. Content is not in the database, the `games` table gets its ten rows from the existing idempotent seed, and
match results use the existing `matches` / `match_players` tables.

## Adding content
Append to the arrays in `party/content/`. Keep the tuple shapes; `partyGames.test.ts` checks size, uniqueness and Arabic.

## Tests
`tests/partyGames.test.ts` (engines, secrecy, scoring, matching, content), the generic end-to-end loop in `tests/multiplayer.test.ts`
(every game over real sockets) and `e2e/party-games.spec.ts` (browser, three devices; screenshots go to `.tmp/shots`).
