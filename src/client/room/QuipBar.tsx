import { parseAvatar } from '../../shared/avatars.ts';
import { useEffect, useState } from 'react';
import { ReactiveAvatar } from '../components/ReactiveAvatar.tsx';
import { Avatar, cx, toast } from '../components/ui.tsx';
import { QUICK_CHAT, QUIP_COOLDOWN_MS } from '../../shared/quips.ts';
import { QUICK_QUIPS } from '../characters/quickQuips.ts';
import { sfx } from '../fx/sound.ts';
import { playQuickChatAudio } from '../fx/quickChatAudio.ts';
import { setExpression } from '../lib/expressions.ts';
import { useRoomContext } from '../lib/room.ts';

/**
 * The ten Jordanian quick-chat buttons above the chat input: one scrollable row, the player's own mini character + the phrase on each.
 * Next to them the player's own living character (it makes the face the moment you tap, and its mouth follows your mic).
 * The cooldown (the same one the server enforces, per player) greys the buttons and counts down, so nobody can spam.
 */
export function QuipBar({ playerId, avatar, avatarUrl }: { playerId: string; avatar: string; avatarUrl: string | null }) {
  const room = useRoomContext();
  const [until, setUntil] = useState(0);
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (until <= Date.now()) return;
    const t = setInterval(() => {
      setNow(Date.now());
      if (Date.now() >= until) clearInterval(t);
    }, 100);
    return () => clearInterval(t);
  }, [until]);
  const left = Math.max(0, until - now);
  const cooling = left > 0;

  const send = async (index: number) => {
    if (cooling) return;
    const quip = QUICK_CHAT[index];
    setNow(Date.now());
    setUntil(Date.now() + QUIP_COOLDOWN_MS);
    // the emote's sound at once (no wait for the server; never speech); when it is off or blocked, the small tap blip keeps the tap audible
    void playQuickChatAudio(quip.id, 'local', parseAvatar(avatar).index).then((ok) => ok || sfx.quip(index));
    setExpression(playerId, quip.expression); // at once, before the server's answer comes back
    const r = await room.sendQuip(quip.id);
    if (!r.ok) {
      // the server's cooldown is the truth: show its message and stop the local timer
      setUntil(0);
      toast.error(r.message);
    }
  };

  return (
    <div className="mt-2 flex items-center gap-2 rounded-2xl border border-white/10 bg-white/5 p-2 backdrop-blur" data-testid="quip-bar">
      <ReactiveAvatar avatar={avatar} url={avatarUrl} playerId={playerId} size={52} className="hidden min-[420px]:inline-grid" name="شخصيتك" />
      <div className="min-w-0 flex-1">
        <div className="mb-1 flex h-4 items-center justify-between gap-2 text-[11px] font-bold text-ink-300">
          <span>جمل سريعة</span>
          {cooling && (
            <span data-testid="quip-cooldown" aria-live="polite" className="tabular-nums text-volt-300">
              استنى <bdi dir="ltr">{Math.ceil(left / 1000)}</bdi>ث
            </span>
          )}
        </div>
        <div className="scrollbar-thin relative flex gap-1.5 overflow-x-auto pb-1" data-testid="quip-list" role="group" aria-label="جمل سريعة">
          {QUICK_CHAT.map((x, i) => (
            <button
              key={x.id}
              disabled={cooling}
              onClick={() => void send(i)}
              data-testid={`quip-${x.id}`}
              data-expression={x.expression}
              data-sfx="none"
              style={{ ['--accent' as string]: QUICK_QUIPS[x.id].card.bg }}
              className={cx('quip-btn press flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl border border-white/10 py-1 ps-1 pe-3 text-sm font-bold shadow-[var(--shadow-raise)]', cooling ? 'opacity-45' : '')}
            >
              <Avatar avatar={avatar} url={avatarUrl} size={26} />
              <span className="whitespace-nowrap">{x.text}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
