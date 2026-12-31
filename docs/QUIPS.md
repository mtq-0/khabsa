# Living characters, mic lip-sync and the 10 quick-chat buttons

## Pieces
- **`src/shared/quips.ts`**: the ten Jordanian phrases (`QUICK_CHAT`, ids `qc-1`..`qc-10`) with their expression, `QUIP_COOLDOWN_MS` (3.5 s), `EXPRESSION_MS` (3.5 s).
  | id | phrase | expression |
  |---|---|---|
  | qc-1 | مش أنا! | excuse |
  | qc-2 | شو الخبصة هاي؟ | drama |
  | qc-3 | يا زلمة | drama |
  | qc-4 | أحلى غش | taunt |
  | qc-5 | فضيحة! | drama |
  | qc-6 | عادي عادي | excuse |
  | qc-7 | كفو والله | flex |
  | qc-8 | لا تصدّقوا | excuse |
  | qc-9 | تعيش وتوكل غيرها | taunt |
  | qc-10 | أنا الملك | flex |
- **`src/shared/characters.ts`**: `characterLayers()` / `characterLayerHtml()` split each character into body, eyebrows, eyes, mouth and headwear
  (`.ra-pre/.ra-brows/.ra-eyes/.ra-mouth/.ra-post`). The camel and the cat are one piece (`.ra-whole`).
- **`src/client/components/ReactiveAvatar.tsx`**: one inline SVG per avatar, five expressions (`ra-idle/-taunt/-excuse/-drama/-flex`, CSS in `styles.css`).
  The expression comes from `lib/expressions.ts` (a small store, set for the sender when a quip arrives, back to idle after 3.5 s) or from the `expression` prop.
  Uploaded photos keep the photo and get the body animation and the voice bounce.
- **`src/client/voice/useVoiceLevel.ts`**: an `AnalyserNode` on the player's `MediaStream` (our microphone and the remote WebRTC audio, registered by
  `voiceP2p.ts` in `voice/voiceStreams.ts`), read in a ~30 fps `requestAnimationFrame` loop. It writes `--voice-level` (0..1, smoothed) and
  `data-mouth` (`closed` / `half` / `open`) straight on the element, so React does not re-render per frame; only `isSpeaking` is state.
  It is 0 when you are muted, nobody is in voice, the stream ended or the microphone was denied. Without a stream (LiveKit / relay) it follows the level
  the voice engine publishes. The mouth is a separate layer, so it keeps moving on top of any expression.
- **`room/QuipBar.tsx`** (ten buttons in one scrollable row + your own living character + the cooldown), **`room/QuipCard.tsx`** (the comic card).
- Reduced motion (`prefers-reduced-motion` and the app setting): no body motion, no head bounce; the face still changes and the mouth still follows the voice.

## Wire format (server and P2P host share it)
Client to server: `room:chat { code, text: '', clientId, quipId }`. The server checks the id against the bank, enforces the cooldown (`RATE_LIMITED`), and broadcasts
```ts
{ id, kind: 'character_quip', userId /* playerId */, name /* playerName */, avatar, characterId, quipId, text, expression, at }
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
