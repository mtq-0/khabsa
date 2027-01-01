# KHABSA 2.0: product structure and navigation

The old site was organised like a website: a top menu of pages (home, games, friends, leaderboard, achievements, settings), separate pages for create, join and quick play, and a room page under the same header. KHABSA 2.0 is organised like a game: **four destinations and one action**, sheets for quick tasks, and a full-screen arena for play.

## Map
```
الساحة  /                  play hub: quick match · new room · room code (ticket) · invitations · live rooms · last games · friends online · worlds · most played
  ├ /play                  sheet: quick match (public rooms)
  ├ /create                sheet: new room
  └ /join                  sheet: join with a code
اكتشف   /discover          library: collections ("tonight's mood"), worlds as tabs, search, tags, shelves
  └ /discover/:id          a game's page
الشلة   /crew              hub: الأصحاب (?tab=friends) · المتصدرين (?tab=leaderboard)
أنا     /me                player card (living character, rank, level, XP bar) + hub: أرقامي · إنجازاتي · آخر ألعابي
  ├ /me/settings           account and settings
  └ /plus                  KHABSA PLUS
/u/:username               another player's card
/r/:code                   the arena: full screen, no app navigation
/admin/*                   admin console
```
Old addresses redirect and keep their query: `/games` → `/discover`, `/games/:id` → `/discover/:id`, `/friends` → `/crew`, `/leaderboard` → `/crew?tab=leaderboard`, `/achievements` → `/me?tab=achievements`, `/settings` → `/me/settings`.

## Navigation
- **Desktop: the rail.** A fixed vertical glass rail on the reading-start side (right in Arabic). From top to bottom: the app mark, the **play key**, the four destinations, then PLUS, admin (if you are one), sound, quick-chat voice, theme and your avatar.
- **Phones: the dock.** A floating bar with الساحة, اكتشف, the raised **play key**, الشلة, أنا. A slim top strip holds the brand and the toggles.
- **The play key** goes straight to quick match (GitHub edition: a new room).
- **Sheets** (create, join, quick match) open over the hub with their own URL: a bottom sheet on phones, a panel on desktop. Esc, the ✕ and a click outside close them.
- **Hub tabs** (crew, me) are kept in `?tab=`, so each tab has its own link and the back button works.
- **The arena** (`/r/:code`) has no app navigation: the room owns the whole screen.

## Discovery
- **Collections** by the night you are having, built from real game metadata: لاثنين (2+ players), سريعة (≤ 8 min), مين الكذّاب؟, ضحك مضمون, بالرسم, بالصوت, مخ وسرعة, فرق ضد فرق (`src/client/design/collections.ts`).
- **Worlds**: mystery, brains, creative, party.
- **Shelves**: most played (finished matches, 30 days), new, and picks for you from the worlds of your favourite games. A shelf without data is not shown.

## Status (this PR)
Built and working: the rail and dock, the new route map with redirects, the play hub (with invitations), the sheets, Discover with collections, the Crew hub, and the Me hub (player card, stats with animated numbers, per-game stats, history, achievements).

Still old inside (next PRs): the room arena and lobby, each game's screen, results, the create form's content, friends and leaderboard lists, settings, PLUS and the admin console.
