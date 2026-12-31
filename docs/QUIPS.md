# Living characters, mic lip-sync and the 10 quick-chat buttons

## Pieces
- **`src/shared/quips.ts`**: the ten Jordanian phrases (`QUICK_CHAT`) with id, text and their own expression, `checkQuipRequest()` (the one validation every transport uses),
  `QUIP_COOLDOWN_MS` (3.5 s, per player) and `EXPRESSION_MS` (3.5 s).
  | id | phrase | face | FX | keyframe |
  |---|---|---|---|---|
  | not_me | مش أنا! | panic eyes, tilted brows, zigzag mouth | sweat drop | quipNotMe |
  | what_chaos | شو الخبصة هاي؟ | spiral eyes, asymmetric brows, lopsided mouth | floating ? | quipWhatChaos |
  | ya_zalameh | يا زلمة | heavy lids, side-eye, slanted mouth | sigh puff | quipYaZalameh |
  | nice_cheat | أحلى غش | narrow eyes, one raised brow, smirk with a fang | glint | quipNiceCheat |
  | scandal | فضيحة! | giant eyes, jaw wide open | burst + speed lines | quipScandal |
  | chill | عادي عادي | relaxed squint, calm brows, small smile | lazy waves | quipChill |
  | respect | كفو والله | bright eyes with stars, broad grin, warm cheeks | sparkles + glow | quipRespect |
  | dont_believe | لا تصدّقوا | pleading eyes, steep brows, pout | urgent !! | quipDontBelieve |
  | gotcha | تعيش وتوكل غيرها | laughing eyes, raised cheeks, big laugh, tears | laugh marks | quipGotcha |
  | king | أنا الملك | dominant eyes, thick brows, grin with a gold tooth | crown + rays | quipKing |
- **`src/client/characters/quickQuips.ts`**: the look of each (SVG eyes / brows / mouth / cheeks, FX markup, card colours and entrance), as `Record<QuipId, QuipVisual>`.
- **`src/shared/characters.ts`**: `characterParts()` splits each character into body, its own eyes / brows / mouth, and headwear. The camel and the cat are one piece (animation and FX, no face).
- **`src/client/components/ReactiveAvatar.tsx`**: layers (body, expression face, headwear above it, FX) inside the quip's animation, CSS in `styles.css`.
  The expression comes from `lib/expressions.ts` (the sender's latest quip, back to idle after 3.5 s; a new quip replaces the old one) or the `expression` prop.
- **`src/client/voice/useVoiceLevel.ts`** (+ pure maths in `voiceLevel.ts`): an `AnalyserNode` on the player's `MediaStream`, read in a ~30 fps `requestAnimationFrame` loop, written to `--voice-level` / `data-mouth` on the element (no React re-render).
  Streams are registered by `voiceP2p.ts` in `voice/voiceStreams.ts` (our microphone and the remote WebRTC audio, never the playback element). 0 when muted, not in voice, disconnected or denied.
  The mouth is its own group, so it moves on top of any expression.
- **`room/QuipBar.tsx`** (the ten buttons, cooldown, sound), **`room/QuipCard.tsx`** (the comic card, entrance per quip).
- Reduced motion (`prefers-reduced-motion` and the app setting): no shaking, zooming or FX motion; the faces stay and an opacity fade replaces the animation.

## Wire format (server and P2P host share it)
Client to server: `room:chat { code, text, clientId, quipId, expression }`. The server checks the id against the bank (a text or expression that does not match is refused, never corrected), takes the sender from the authenticated connection, enforces the per-player cooldown (`RATE_LIMITED`), and broadcasts
```ts
{ id, kind: 'character_quip', userId /* playerId */, name /* playerName */, avatar, characterId, quipId, text, expression /* = the quip id */, at }
```
Every client turns that message into the sender's expression (`lib/room.ts` onChat), and the sender's own screen switches at the tap, before the answer arrives.
Free text can never travel on this path; `user` and `system` messages are unchanged. The GitHub Pages host runs the same `RoomManager.chat`.

## Two-client checklist
1. Open a room in tab A, join from tab B (or a phone). Both: join voice (allow the microphone).
2. Talk in A: on B, A's mouth in the player list opens and closes with the voice; the green ring shows. Mute A: the mouth closes on both screens.
3. In A tap `كفو والله`: A's character flexes at once, B sees the green flex card and A's face change; after about 3.5 s both go back to idle. Keep talking: the mouth keeps moving meanwhile.
4. Tap again within 3.5 s: the buttons are greyed with a countdown. B taps `شو الخبصة هاي؟`: A sees the red drama card (own cooldown, separate).
5. Refresh B: the history shows still cards (no animation). Turn on reduced motion: no body motion, faces still change.
6. Pages edition: same steps through the host's browser (`e2e/pages-quips.spec.ts`).

## Sticker pack / sprite sheet prompts (optional, not shipped)
One 2x2 sheet per character, transparent background, 1024x1024, export WebP (quality 80, about 40-80 KB), slice to four 256x256 files named
`<characterIndex>-taunt.webp`, `-excuse`, `-drama`, `-flex`; load them lazily inside a `QuipCard` only (`<img loading="lazy">`), never in the main bundle.
Base prompt: *"Flat 2D cartoon sticker sheet, bold ink outline, same style as the KHABSA characters (original Jordanian character `<name>`, same outfit, colours and proportions as the avatar), four panels in a 2x2 grid on a transparent background, no text."*
- `taunt`: smug sideways glance, one eyebrow raised, tilted head, tongue slightly out
- `excuse`: nervous sweat drop, awkward grin, hands up in "it wasn't me", eyes looking away
- `drama`: hand on chest, wide shocked eyes, mouth open, tiny tears, theatrical betrayal pose
- `flex`: proud chest-out pose, flexing arm, sparkle and a small golden glow, big confident smile

## No background music
Removed on purpose: `public/music/theme.mp3`, `fx/music.ts`, the music toggle, the setting and every reference. Sound effects stay (`fx/sound.ts`, `useGameFx.ts`).
