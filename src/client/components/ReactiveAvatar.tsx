import { memo, useRef } from 'react';
import { parseAvatar } from '../../shared/avatars.ts';
import { characterLayerHtml, characterUrl } from '../../shared/characters.ts';
import type { Expression } from '../../shared/quips.ts';
import { useExpressions } from '../lib/expressions.ts';
import { SPEAK_MIN, useVoice } from '../voice/voiceStore.ts';
import { useVoiceLevel } from '../voice/useVoiceLevel.ts';
import { avatarTones, cx } from './ui.tsx';

/**
 * A player's character that reacts: it makes the expression of the player's latest quick-chat line (idle / taunt / excuse / drama / flex,
 * back to idle after 3.5 s) and its mouth follows the player's voice. The drawing is split into layers (body, eyebrows, eyes, mouth,
 * headwear) so the face and the talking layer on top of each other. Everything is CSS on one inline SVG: no extra image, no per-frame React.
 *
 * Photo avatars (uploaded pictures) and the two one-piece characters (camel, cat) have no separate face: they get the body animation and a
 * voice bounce instead of a mouth.
 *
 * Use it where a player is "alive" (player list, chat cards, the quick-chat bar), not in 100-item lists.
 */
export const ReactiveAvatar = memo(function ReactiveAvatar({ avatar, url, playerId, size = 40, expression, voice = true, offline, className, name }: { avatar: string; url?: string | null; playerId: string; size?: number; /** force an expression (chat cards); default: the player's current one */ expression?: Expression; voice?: boolean; offline?: boolean; className?: string; name?: string }) {
  const a = parseAvatar(avatar);
  const live = useExpressions((s) => s.byPlayer[playerId]?.expression);
  const expr: Expression = expression ?? live ?? 'idle';
  const wrap = useRef<HTMLSpanElement>(null);
  const { isSpeaking } = useVoiceLevel(playerId, wrap, voice);
  const level = useVoice((s) => (voice ? (s.levels[playerId] ?? 0) : 0));
  const talking = isSpeaking || level >= SPEAK_MIN;
  const boxShadow = talking ? `0 0 0 ${2 + level * 4}px rgb(34 197 94), 0 0 ${6 + level * 20}px ${level * 8}px rgb(34 197 94 / ${0.35 + level * 0.45})` : undefined;
  const tones = avatarTones(avatar);
  return (
    <span
      ref={wrap}
      className={cx('ra-wrap relative inline-grid shrink-0 place-items-center overflow-hidden rounded-full transition-shadow duration-100', offline && 'opacity-45 grayscale', className)}
      style={{ width: size, height: size, background: `radial-gradient(circle at 50% 112%, ${tones.to} 58%, ${tones.from} 59%)`, boxShadow }}
      data-expression={expr}
      data-mouth="closed"
      data-speaking={talking ? '1' : undefined}
      title={name ?? a.name}
      role="img"
      aria-label={name ?? 'avatar'}
    >
      {url ? (
        <img src={url} alt="" className={cx('ra ra-photo size-full object-cover', `ra-${expr}`)} draggable={false} />
      ) : (
        <svg viewBox="0 0 100 100" className={cx('ra', `ra-${expr}`)} aria-hidden dangerouslySetInnerHTML={{ __html: characterLayerHtml(a.index) }} />
      )}
    </span>
  );
});

/** the same character as a plain image, for old chat history and big lists (no animation, no extra DOM) */
export function StillCharacter({ avatar, url, size }: { avatar: string; url?: string | null; size: number }) {
  return <img src={url || characterUrl(parseAvatar(avatar).index)} alt="" draggable={false} style={{ width: size, height: size }} className="block object-cover" />;
}
