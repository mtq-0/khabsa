# KHABSA design system

Premium gaming on a dark foundation, with multicolour accents used on purpose. Two files hold every value:

- `src/client/styles.css` (`@theme`): the CSS tokens that Tailwind turns into classes (`bg-ink-850`, `text-volt-300`, `bg-gold-400`...).
- `src/client/design/tokens.ts`: the same palette for TypeScript (canvas confetti, inline SVG, per-game colours, notices).

## Colour

| Token | Role | Notes |
| --- | --- | --- |
| `ink-950 … ink-100` | Foundation: page, surfaces, borders, text | Indigo night. `ink-950` page, `ink-900` fields and tracks, `ink-850` cards, `ink-800/700` raised and hover, `ink-400…100` text |
| `brand-*` | Electric purple: primary actions, active navigation, brand moments | `bg-grad-brand` is the primary gradient (purple → indigo → blue) |
| `azure-*` | Vibrant blue | Second step of the brand gradient, team "الكهربائي" |
| `volt-*` | Cyan: focus rings, selection, links, live states, the countdown | `bg-grad-cyan` for the decisive in-game action (`Button variant="volt"`) |
| `coral-*` | Coral | Urgent countdown, errors |
| `sun-*` | Orange | Warnings, connection problems |
| `zing-*` | Pink | Danger, wrong answers, hot moments |
| `lime-*` | Green | Success, online, speaking, ready |
| `gold-*` | Yellow | Points, crowns, rewards, the room code, "your role" |
| `onaccent` | Dark text on bright fills (gold, cyan, paper) | Never changes with the theme |
| `paper`, `paper-2`, `paper-muted` | Prompt and playing cards (`paper-card`, `Cream`) | The one light material |

Shades: `-300` is for text and icons, and the day theme darkens it to keep contrast. `-400` / `-500` are fills and stay the same in both themes. So text uses `text-*-300` and fills use `bg-*-400/500`.

Gradients are for purpose only: `bg-grad-brand` (primary), `bg-grad-cyan` (decisive action), `bg-grad-danger`, `bg-grad-gold` (winner), `bg-grad-sunset`, and `text-gradient` for a short brand word inside a heading. A heading itself always keeps a solid colour, which the contrast test in `e2e/themeCheck.ts` checks.

## Game identities

Every game has one colour (`GAME_THEME` in `tokens.ts`, re-exported as `WORLD` from `art/index.tsx`), grouped into families:

- mystery (purples and indigo): مين برا السالفة، مين برا الرسمة، المهمة السرية، المتهم البريء، كذبة وصدّقوها
- brains (blues and cyans): مين برا الصورة، تحدي السرعة، خمس ثواني، نفس المخ
- creative: ارسم وخمّن (mint), خربط الرسمة (tangerine)
- party (warm, plus green and gold): مزاد المجانين، محكمة خبصة، مين غالباً، ممنوع تحكي، الكلمة الملعونة، اضحكني، الأطرش بالزفة

Each theme has `bg` (scene background), `deep`, `ink` (computed for contrast), `accent` (light, for the dark UI) and `textLight` (at least 4.5:1 on white, for the day theme). The game colour never floods a page. It lights things on the dark foundation:

- `style={gameVars(id)}` sets `--game`, `--game-deep`, `--game-accent`, `--game-ink`, `--game-text-light`.
- `.stage`: phase header, lobby table, results, game details hero.
- `.game-card`: the game tile (border and glow under the pointer).
- `.game-line`: the short colour line under a game's name.
- `.text-game`: text in the game's colour, readable in both themes.

## Surfaces and elevation

- `card`: the standard top-lit glass card (hairline border, `--shadow-raise`). `card-hover` lifts it 2 px.
- `glass`, `glass-bar`: opaque bars (bottom nav, sticky action bars).
- `field`, `chip`, `pill-on` (active tab, navigation item or filter).
- Shadows are soft and layered (`--shadow-raise`, `--shadow-float`, coloured glows under primary buttons). There are no hard drop edges.

## Motion

- One easing family (`--ease-out`, `--ease-spring`) and three speeds (`--duration-fast` 140 ms, `--duration-base` 220 ms, `--duration-slow` 360 ms).
- Pages fade and rise once (`.page-in`, 320 ms). Modals scale in (`animate-modal`) over a blurred backdrop. Cards and toasts rise (`animate-rise`). Buttons lift 1 px on hover and squeeze to 97.5 % on press.
- Backgrounds never move. The night "aurora" is three still radial glows.
- The ten quick-chat expressions keep their strong personalities (`quipNotMe` … `quipKing` in `styles.css`). Everything else stays balanced.
- Reduced motion (the system setting or the in-app setting) turns movement off. Faces and colours stay.

## Type and brand

- Readex Pro for text, Lalezar for display. Lalezar has no arrows, so arrows next to display text are icons.
- The wordmark is `<Wordmark gradient />` (purple → pink → orange). خبّوص keeps its tomato red: it is the mascot, and the red dot of خ links the logo to him.
- App icon and social preview: `public/icon.svg` and `scripts/og.svg`. Run `node scripts/brand.mjs` to render the PNGs.

## Day theme

Night is the default. The day theme (`html[data-theme='light']`) inverts the ink scale to a lavender-white, turns `white/…` overlays into soft dark overlays and darkens the `-300` text accents. Surfaces that must stay dark (secret cards, team cards, toasts, the big drawing board) carry `.theme-dark`.
