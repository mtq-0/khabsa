import { memo, useEffect, useMemo, useRef } from 'react';
import { parseAvatar } from '../../shared/avatars.ts';
import { characterParts, characterUrl } from '../../shared/characters.ts';
import { asExpression, type Expression, type Reaction } from '../../shared/quips.ts';
import { GESTURES } from '../characters/gestures.ts';
import { QUICK_QUIPS } from '../characters/quickQuips.ts';
import { useExpressions } from '../lib/expressions.ts';
import { SPEAK_MIN, useVoice } from '../voice/voiceStore.ts';
import { mouthFor } from '../voice/voiceLevel.ts';
import { useVoiceLevel } from '../voice/useVoiceLevel.ts';
import { avatarTones, cx } from './ui.tsx';

/** the expression drawings are authored on one reference face; each character's rig places them on its own face */
const eyesFrame = (f: { cx: number; cy: number; s: number }) => `translate(${+(f.cx - 50 * f.s).toFixed(2)} ${+(f.cy - 48 * f.s).toFixed(2)}) scale(${f.s})`;
const mouthFrame = (f: { cx: number; cy: number; s: number }) => `translate(${+(f.cx - 50 * f.s).toFixed(2)} ${+(f.cy - 64 * f.s).toFixed(2)}) scale(${f.s})`;

/** the opening of the mouth: a dark cavity hanging from the top lip, a tongue in it. CSS scales it with `--voice-level`. */
const cavity = (y: number, w: number) =>
  `<g class="ra-vmouth"><ellipse cx="50" cy="${y + 5}" rx="${w / 2}" ry="5" fill="#4a1414" stroke="#2a1a16" stroke-width="1"/><ellipse cx="50" cy="${y + 8.4}" rx="${w / 3.4}" ry="2" fill="#f06292"/></g>`;

/**
 * A player's character that reacts. Every character (people, the camel and the cat) is built from the same layers, in this order:
 *   1. body and head
 *   2. the voice mouth: an opening that hangs from the top lip and follows the voice level (works on every mouth drawing)
 *   3. the character's own eyes, eyebrows and mouth (idle face)
 *   4. the expression face of the quick-chat line (eyes, eyebrows, cheeks, mouth) replacing the idle face, placed by the character's rig
 *   5. headwear, glasses, moustache and extras (above the face; dark glasses sit below the expression's eyes)
 *   6. the expression's FX accent (sweat drop, question mark, crown...)
 * inside the animation of that quip (its own named CSS keyframe). The voice level (`--voice-level`, written by useVoiceLevel straight on the
 * element, never through React state) opens the mouth, moves the jaw and bounces the head on top of ANY expression.
 * `level` forces a voice level (character check page); otherwise it follows the player's voice.
 *
 * Photo avatars (an uploaded picture of the player) are not characters: they get the idle body animation and a voice bounce.
 */
export const ReactiveAvatar = memo(function ReactiveAvatar({ avatar, url, playerId, size = 40, expression, voice = true, level: forced, offline, className, name, variant = 'circle', reaction }: { avatar: string; url?: string | null; playerId: string; size?: number; /** force an expression (chat cards); default: the player's current one */ expression?: Expression; voice?: boolean; /** force a voice level 0..1 instead of listening to the voice chat */ level?: number; offline?: boolean; className?: string; name?: string; /** `bust`: no circle, so FX can reach outside (lobby seats) */ variant?: 'circle' | 'bust'; /** an emote's body reaction: the character's own hands doing it (see characters/gestures.ts) */ reaction?: Reaction }) {
  const a = parseAvatar(avatar);
  const live = useExpressions((s) => s.byPlayer[playerId]?.expression);
  const expr: Expression = asExpression(expression ?? live);
  const wrap = useRef<HTMLSpanElement>(null);
  const { isSpeaking } = useVoiceLevel(playerId, wrap, voice && forced === undefined);
  const storeLevel = useVoice((s) => (voice ? (s.levels[playerId] ?? 0) : 0));
  const level = forced ?? storeLevel;
  useEffect(() => {
    const el = wrap.current;
    if (!el || forced === undefined) return;
    el.style.setProperty('--voice-level', forced.toFixed(2));
    el.dataset.mouth = mouthFor(forced);
  }, [forced]);
  const talking = (forced ?? 0) >= SPEAK_MIN || isSpeaking || level >= SPEAK_MIN;
  const tones = avatarTones(avatar);
  const parts = useMemo(() => characterParts(a.index), [a.index]);
  const rig = parts.rig;
  const look = expr === 'idle' ? null : QUICK_QUIPS[expr];
  const circle = variant === 'circle';
  const gesture = reaction ? GESTURES[reaction] : null;
  const boxShadow = circle && talking ? `0 0 0 ${2 + level * 4}px rgb(34 197 94), 0 0 ${6 + level * 20}px ${level * 8}px rgb(34 197 94 / ${0.35 + level * 0.45})` : undefined;
  const cls = cx('ra', look ? `ra-x-${expr}` : 'ra-idle', look && 'ra-has-face');
  const vm = look ? look.voice : rig.voice;
  const eyesHtml = look ? look.cheeks + look.eyes + look.brows : '';
  const above = rig.eyesAbovePost;
  return (
    <span
      ref={wrap}
      className={cx('ra-wrap relative inline-grid shrink-0 place-items-center transition-shadow duration-100', circle ? 'overflow-hidden rounded-full' : 'ra-bust', offline && 'opacity-45 grayscale', className)}
      style={{ width: size, height: size, ...(circle ? { background: `radial-gradient(circle at 50% 112%, ${tones.to} 58%, ${tones.from} 59%)`, boxShadow } : {}) }}
      data-expression={expr}
      data-mouth="closed"
      data-character={a.index}
      data-speaking={talking ? '1' : undefined}
      title={name ?? a.name}
      role="img"
      aria-label={name ?? 'avatar'}
    >
      {url ? (
        <img src={url} alt="" className={cx(cls, 'ra-photo size-full object-cover')} draggable={false} />
      ) : (
        <svg viewBox="0 0 100 100" className={cls} style={{ ['--ra-skin' as string]: rig.skin }} aria-hidden>
          <g dangerouslySetInnerHTML={{ __html: `${parts.defs}<g class="ra-pre">${parts.pre}</g>` }} />
          <g transform={mouthFrame(rig.mouth)} dangerouslySetInnerHTML={{ __html: cavity(vm.y, vm.w) }} />
          <g dangerouslySetInnerHTML={{ __html: `<g class="ra-eyes">${parts.eyes}</g><g class="ra-brows">${parts.brows}</g><g class="ra-mouth">${parts.mouth}</g>` }} />
          {look && !above && <g className="ra-xeyes" transform={eyesFrame(rig.eyes)} dangerouslySetInnerHTML={{ __html: eyesHtml }} />}
          {look && <g className="ra-xface" transform={mouthFrame(rig.mouth)}><g className="ra-xmouth" dangerouslySetInnerHTML={{ __html: look.mouth }} /></g>}
          <g className="ra-post" dangerouslySetInnerHTML={{ __html: parts.post }} />
          {look && above && <g className="ra-xeyes" transform={eyesFrame(rig.eyes)} dangerouslySetInnerHTML={{ __html: eyesHtml }} />}
          {look && <g className="ra-fx" dangerouslySetInnerHTML={{ __html: look.fxMarkup }} />}
          {gesture && <g className={`ge ge-${gesture.reaction}`} data-reaction={gesture.reaction} transform={gesture.frame === 'face' ? eyesFrame(rig.eyes) : undefined} dangerouslySetInnerHTML={{ __html: gesture.markup }} />}
        </svg>
      )}
    </span>
  );
});

/** the same character as a plain image, for old chat history and big lists (no animation, no extra DOM) */
export function StillCharacter({ avatar, url, size }: { avatar: string; url?: string | null; size: number }) {
  return <img src={url || characterUrl(parseAvatar(avatar).index)} alt="" draggable={false} style={{ width: size, height: size }} className="block object-cover" />;
}
