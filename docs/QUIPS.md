# Character animations and quick-quip chat cards

## What it is
- **Four animated states for every character** (`idle`, `taunt`, `shock`, `victory`): pure CSS transforms in `styles.css`
  (`.char-idle`, `.char-taunt`, `.char-shock`, `.char-victory`). `Avatar` and `Bust` (`components/ui.tsx`) take `mood` and `moodKey`
  (change the key to replay). No new image is needed: the same character image is animated, so the bundle does not grow.
  `prefers-reduced-motion` and the app's "reduce motion" setting switch them off.
- **Quip bank** `src/shared/quips.ts`: 40 default lines (10 per mood: `taunt`, `excuse`, `drama`, `flex`, 2-6 words each) plus
  per-character lines (`CHARACTER_QUIPS`, keyed by the character index). Every character gets its own lines first, then the defaults.
  Mood to animation: taunt to `taunt`, excuse to `idle`, drama to `shock`, flex to `victory`.
- **Quick-quip bar** (`room/QuipBar.tsx`) above the chat input: mood tabs, the player's own mini avatar + line on each button,
  4 s cooldown with a visible countdown.
- **Chat cards** (`room/QuipCard.tsx`): messages of kind `character_quip` render as a comic card with the character, name, a mood badge
  and the line. The animation plays only for new messages (younger than 8 s), not when history is replayed after a reconnect.

## Wire format (server and P2P host use the same code path)
Client to server: `room:chat { code, text: '', clientId, quipId }`.
The server looks `quipId` up for the sender's character (`findQuip`), enforces the cooldown (`RATE_LIMITED`, with the seconds left),
and broadcasts a normal `room:chat` message:

```ts
{ id, kind: 'character_quip', userId /* playerId */, name /* playerName */, avatar, characterId, mood, quipId, text, at }
```
Free text can never travel on this path. `system` and `user` messages are unchanged. The GitHub-Pages P2P host runs the same
`RoomManager.chat`, so nothing else is wired.

## Adding lines
Append to `DEFAULT_QUIPS` or `CHARACTER_QUIPS`. Keep 2-6 words and unique ids (`tests/quips.test.ts` checks both).

## Sticker pack / sprite sheet prompts (optional, not shipped)
Generate one sheet per character, 4 panels in a 2x2 grid, transparent background, 1024x1024, then export WebP (quality 80, about 40-80 KB)
and slice it to four 256x256 stickers. Name the files `<characterIndex>-taunt.webp`, `-excuse`, `-drama`, `-flex` and load them lazily only
inside a `QuipCard` (a plain `<img loading="lazy">`), never in the main bundle.

Base prompt: *"Flat 2D cartoon sticker sheet, bold ink outline, same style as the KHABSA characters (original Jordanian character
`<character name>`, same outfit, colours and proportions as the avatar), four panels in a 2x2 grid on a transparent background, no text."*
- `taunt`: *"smug sideways glance, one eyebrow raised, tilted head, tongue slightly out"*
- `excuse`: *"nervous sweat drop, awkward grin, hands raised in 'it wasn't me', eyes looking away"*
- `drama`: *"hand on chest, wide shocked eyes, mouth open, tiny tears, theatrical betrayal pose"*
- `flex`: *"proud chest-out pose, flexing arm, sparkle and a small golden glow, big confident smile"*
