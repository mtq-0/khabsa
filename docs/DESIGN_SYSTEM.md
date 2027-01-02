# KHABSA 2.0 design system: «ليالي السوق» (souk nights)

A new identity, not a re-skin: a deep night base lit like a souk after sunset, with 3D-feeling keys, collectible game cards
and an Amman skyline of our own. Values live in `src/client/styles.css` (`@theme` + `.k-*` classes) and in
`src/client/design/tokens.ts` (the same palette for TypeScript). Components are in `src/client/ui2/`.

## Brand
- **Wordmark** `<Wordmark2 />`: «خبصة» in Alexandria Black. It is lit with a gold → sunset → ember gradient and extruded like a neon sign (stacked shadows plus a glow), with the lime **signal spark** over the خ. Pure HTML/CSS, so it stays sharp at any size.
- **App mark** `<AppMark />`: a glossy 3D ember tile with the خ and the spark. It is used in the header, and the app icon follows it.
- **Skyline** `<Skyline />`: our own procedural Amman night: cube houses on two hills, water tanks, dishes, a minaret, and windows lit in ember and gold. It follows the theme.
- **Atmosphere** `<Atmosphere />`: slow drifting lights, a neon horizon grid in perspective, and the skyline. Decorative, and it stops under reduced motion.

## Type
- Display: **Alexandria** (variable, 100–900; headings use 800–900).
- Text: **IBM Plex Sans Arabic** (400–700).

## Colour (token names are stable, the values are new)
| Token | Role |
| --- | --- |
| `ink-*` | night base (deep indigo with a warm tint) and surfaces |
| `brand-*` | **ember** hot pink, the brand light: primary keys, logo, active navigation |
| `sun-*` | sunset orange: the other end of the ember gradient, hosts, warnings |
| `volt-*` | **signal** electric lime: focus, live, your turn, the join ticket |
| `azure` `coral` `zing` `lime` `gold` `violet` | jewels with one job each (info, error, danger/magenta, success/mint, points/crowns, variety) |
| `paper` | warm paper for prompt cards |

Game colours (`GAME_THEME`) come in four worlds: **mystery** (violet, indigo, royal blue, amethyst), **brains** (electric blue, cyan, acid lime, mint), **creative** (mint, tangerine) and **party** (souk lights: gold, amber, flame, red, ember, magenta, rose).

## Components (`src/client/ui2`)
- `Key`: a 3D key with a lit face, a darker base and a sheen, and it **sinks 4 px when pressed**. Tones: ember (primary), signal (decisive in-game action), glass, gold (PLUS), danger. The shared `Button` uses the same keys, so every screen gets them.
- `GameCard2`: a collectible portrait card. The art sits in a lit window, the frame glows in the game colour, badges float above the art (`translateZ`), and the card tilts in 3D under the pointer with a moving glare (`useTilt`; off for touch and reduced motion).
- `Rail` / `Scroller`: section with a lime eyebrow and a heavy title; snap-scrolling rows.
- Surfaces: `card` (thick glass with a lit top edge and a contact shadow), `stage` (lit from below by the game colour), `glass-bar`, `k-dock`.

## Shell
- Desktop: a **floating glass app bar** with the app mark, sections with icons, the PLUS key, and your player chip (name + level).
- Phones: **the dock**, a floating bar with the raised ember **play key** in the middle.
- Footer: the wordmark over an upside-down skyline.

## Motion
One easing family (`--ease-out`, `--ease-spring`). Pages enter with a short fade, rise and un-blur. Modals use a spring with a slight 3D tip. Keys sink on press. Cards tilt under the pointer. Backgrounds drift slowly and stop under reduced motion. The ten quick-chat expressions keep their strong personality.

## Rebuilt so far (KHABSA 2.0, PR "design/khabsa-2")
- Design system, brand, fonts, atmosphere, keys, cards.
- App shell: header, dock and footer.
- **Home**: spotlight fan of three cards (featured + most played), join ticket, live public rooms, your last games, friends online, four world portals, most played, all games.
- **Library**: worlds as tabs (also from `?family=`), search, tags, collectible grid, real shelves.

Every other screen still uses its old layout with the new tokens. Each one is rebuilt in the next PRs: rooms and lobby, then every game's own interface, then results, profiles, settings, PLUS and admin.
