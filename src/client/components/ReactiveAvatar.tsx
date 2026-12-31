import { memo, useMemo, useRef } from 'react';
import { parseAvatar } from '../../shared/avatars.ts';
import { characterParts, characterUrl } from '../../shared/characters.ts';
import { asExpression, type Expression } from '../../shared/quips.ts';
import { QUICK_QUIPS } from '../characters/quickQuips.ts';
import { useExpressions } from '../lib/expressions.ts';
import { SPEAK_MIN, useVoice } from '../voice/voiceStore.ts';
import { useVoiceLevel } from '../voice/useVoiceLevel.ts';
import { avatarTones, cx } from './ui.tsx';

/**
 * A player's character that reacts. It is built from separate SVG layers:
 *   1. head and body (+ the character's own eyes, eyebrows and mouth while idle)
 *   2. the expression face (eyes, eyebrows, cheeks, mouth) of the quick-chat line the player just sent, replacing the idle face
 *   3. headwear, glasses, moustache and extras (always above the face)
 *   4. the expression's FX accent (sweat drop, question mark, crown...)
 * wrapped in the animation of that quip (its own named CSS keyframe). The mouth is its own group: the voice level (`--voice-level`,
 * written by useVoiceLevel straight on the element, never through React state) opens it, moves the jaw and bounces the head on top of
 * ANY expression, so a smug character keeps its smirk while talking.
 * The expression comes from lib/expressions.ts (the sender's latest quip, back to idle after 3.5 s) or from the `expression` prop.
 *
 * Photo avatars and the two one-piece characters (camel, cat) have no separate face: they get the body animation and a voice bounce.
 */
export const ReactiveAvatar = memo(function ReactiveAvatar({ avatar, url, playerId, size = 40, expression, voice = true, offline, className, name, variant = 'circle' }: { avatar: string; url?: string | null; playerId: string; size?: number; /** force an expression (chat cards); default: the player's current one */ expression?: Expression; voice?: boolean; offline?: boolean; className?: string; name?: string; /** `bust`: no circle, so FX can reach outside (lobby seats) */ variant?: 'circle' | 'bust' }) {
  const a = parseAvatar(avatar);
  const live = useExpressions((s) => s.byPlayer[playerId]?.expression);
  const expr: Expression = asExpression(expression ?? live);
  const wrap = useRef<HTMLSpanElement>(null);
  const { isSpeaking } = useVoiceLevel(playerId, wrap, voice);
  const level = useVoice((s) => (voice ? (s.levels[playerId] ?? 0) : 0));
  const talking = isSpeaking || level >= SPEAK_MIN;
  const tones = avatarTones(avatar);
  const parts = useMemo(() => characterParts(a.index), [a.index]);
  const look = expr === 'idle' ? null : QUICK_QUIPS[expr];
  const circle = variant === 'circle';
  const boxShadow = circle && talking ? `0 0 0 ${2 + level * 4}px rgb(34 197 94), 0 0 ${6 + level * 20}px ${level * 8}px rgb(34 197 94 / ${0.35 + level * 0.45})` : undefined;
  const cls = cx('ra', look ? `ra-x-${expr}` : 'ra-idle', look && parts.layered && 'ra-has-face');
  return (
    <span
      ref={wrap}
      className={cx('ra-wrap relative inline-grid shrink-0 place-items-center transition-shadow duration-100', circle ? 'overflow-hidden rounded-full' : 'ra-bust', offline && 'opacity-45 grayscale', className)}
      style={{ width: size, height: size, ...(circle ? { background: `radial-gradient(circle at 50% 112%, ${tones.to} 58%, ${tones.from} 59%)`, boxShadow } : {}) }}
      data-expression={expr}
      data-mouth="closed"
      data-speaking={talking ? '1' : undefined}
      title={name ?? a.name}
      role="img"
      aria-label={name ?? 'avatar'}
    >
      {url ? (
        <img src={url} alt="" className={cx(cls, 'ra-photo size-full object-cover')} draggable={false} />
      ) : (
        <svg viewBox="0 0 100 100" className={cls} style={{ ['--ra-skin' as string]: parts.skin }} aria-hidden>
          <g dangerouslySetInnerHTML={{ __html: parts.defs + (parts.layered ? `<g class="ra-pre">${parts.base}</g><g class="ra-eyes">${parts.face.eyes}</g><g class="ra-brows">${parts.face.brows}</g><g class="ra-mouth">${parts.face.mouth}</g>` : `<g class="ra-whole">${parts.base}</g>`) }} />
          {look && parts.layered && <g className="ra-xface" dangerouslySetInnerHTML={{ __html: look.cheeks + look.eyes + look.brows + `<g class="ra-xmouth">${look.mouth}</g>` }} />}
          {parts.layered && <g className="ra-post" dangerouslySetInnerHTML={{ __html: parts.post }} />}
          {look && <g className="ra-fx" dangerouslySetInnerHTML={{ __html: look.fxMarkup }} />}
        </svg>
      )}
    </span>
  );
});

/** the same character as a plain image, for old chat history and big lists (no animation, no extra DOM) */
export function StillCharacter({ avatar, url, size }: { avatar: string; url?: string | null; size: number }) {
  return <img src={url || characterUrl(parseAvatar(avatar).index)} alt="" draggable={false} style={{ width: size, height: size }} className="block object-cover" />;
}
