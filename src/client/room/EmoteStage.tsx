import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ReactiveAvatar } from '../components/ReactiveAvatar.tsx';
import { cx } from '../components/ui.tsx';
import { EXPRESSION_MS, QUICK_CHAT, isQuipId, type QuipId, type Reaction } from '../../shared/quips.ts';
import type { ChatMessage } from '../../shared/protocol.ts';
import { QUICK_QUIPS } from '../characters/quickQuips.ts';
import { useRoomContext } from '../lib/room.ts';

/**
 * Quick-chat emotes, big, for everybody in the room: the SENDER's own character (the avatar on their account, taken from the
 * message, never the viewer's) pops up, makes the line's face and does its body reaction with its own hands, with the written
 * line in a bubble next to it, then floats away. Sound: fx/quickChatAudio.ts (non-verbal, played by lib/room.ts for others and by
 * the quick-chat bar for the sender). The chat keeps its smaller card as the history.
 *
 * Spam-proof on screen too: one emote per player at a time (a new one replaces theirs), at most MAX_ON_STAGE at once.
 */
export const EMOTE_MS = 3000;
const MAX_ON_STAGE = 3;

interface OnStage {
  key: string;
  userId: string;
  name: string;
  avatar: string;
  avatarUrl: string | null;
  quipId: QuipId;
  text: string;
  reaction: Reaction;
  mine: boolean;
  ms: number;
}

const REACTION_OF = new Map(QUICK_CHAT.map((q) => [q.id, q.reaction]));

export function EmoteStage() {
  const room = useRoomContext();
  const view = room.view;
  const [stage, setStage] = useState<OnStage[]>([]);
  const handled = useRef(new Set<string>());
  const first = useRef(true);
  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>());

  useEffect(() => {
    const quips = room.chat.filter((m): m is ChatMessage & { userId: string } => m.kind === 'character_quip' && !!m.userId && isQuipId(m.quipId));
    // the history that is already there when the room opens is not played again
    if (first.current) {
      first.current = false;
      for (const m of quips) handled.current.add(m.id);
    }
    const now = Date.now() + room.clockOffset;
    const fresh = quips.filter((m) => !handled.current.has(m.id) && now - m.at < EXPRESSION_MS);
    if (!fresh.length) return;
    for (const m of fresh) handled.current.add(m.id);
    const members = new Map((view?.members ?? []).map((x) => [x.id, x]));
    setStage((cur) => {
      let next = [...cur];
      for (const m of fresh) {
        const member = members.get(m.userId);
        const quipId = m.quipId as QuipId;
        const item: OnStage = {
          key: m.id,
          userId: m.userId,
          name: m.name,
          // the sender's character: what the server stamped on the message (their account's avatar), their photo if they use one
          avatar: m.avatar,
          avatarUrl: member?.avatarUrl ?? null,
          quipId,
          text: m.text,
          reaction: (m.reaction as Reaction | undefined) ?? REACTION_OF.get(quipId) ?? 'greet',
          mine: m.userId === view?.you,
          ms: Math.max(1200, EMOTE_MS - Math.max(0, now - m.at)),
        };
        next = next.filter((x) => x.userId !== m.userId);
        next.push(item);
      }
      return next.slice(-MAX_ON_STAGE);
    });
  }, [room.chat, room.clockOffset, view?.members, view?.you]);

  // each emote leaves by itself
  useEffect(() => {
    for (const e of stage) {
      if (timers.current.has(e.key)) continue;
      timers.current.set(
        e.key,
        setTimeout(() => {
          timers.current.delete(e.key);
          setStage((cur) => cur.filter((x) => x.key !== e.key));
        }, e.ms),
      );
    }
    for (const [k, t] of timers.current)
      if (!stage.some((x) => x.key === k)) {
        clearTimeout(t);
        timers.current.delete(k);
      }
  }, [stage]);
  useEffect(() => {
    const all = timers.current;
    return () => all.forEach((t) => clearTimeout(t));
  }, []);

  if (!stage.length) return null;
  return createPortal(
    <div className="pointer-events-none fixed inset-x-0 top-[18%] z-[60] flex justify-center gap-2 px-2 sm:gap-6" aria-live="polite" data-testid="emote-stage">
      {stage.map((e) => {
        const look = QUICK_QUIPS[e.quipId];
        return (
          <div key={e.key} className="emote flex w-36 flex-col items-center sm:w-48" style={{ ['--emote-ms' as string]: `${e.ms}ms` }} data-testid="emote" data-user={e.userId} data-quip={e.quipId} data-reaction={e.reaction} data-mine={e.mine ? '1' : undefined}>
            <div className={cx('relative', `emote-body-${e.reaction}`)}>
              <span className="absolute inset-x-3 bottom-1 h-4 rounded-[50%] bg-black/40 blur-md" aria-hidden />
              <ReactiveAvatar avatar={e.avatar} url={e.avatarUrl} playerId={e.userId} expression={e.quipId} reaction={e.reaction} size={132} variant="bust" name={e.name} className="relative drop-shadow-[0_10px_18px_rgb(0_0_0/0.55)] sm:!size-[168px]" />
            </div>
            <div
              className="emote-bubble relative -mt-2 max-w-full rounded-2xl border-[3px] border-onaccent px-3 py-1.5 text-center shadow-[var(--shadow-raise)]"
              style={{ backgroundColor: look.card.bg, color: look.card.ink }}
            >
              <span className="absolute -top-[8px] start-1/2 size-3 -translate-x-1/2 rotate-45 border-s-[3px] border-t-[3px] border-onaccent rtl:translate-x-1/2" style={{ backgroundColor: look.card.bg }} aria-hidden />
              <p className="font-display text-lg leading-tight sm:text-xl" data-testid="emote-text">
                {e.text}
              </p>
              <p className="truncate text-[10px] font-extrabold opacity-75">{e.mine ? 'إنت' : e.name}</p>
            </div>
          </div>
        );
      })}
    </div>,
    document.body,
  );
}
