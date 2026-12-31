import { useEffect, useState } from 'react';
import { ReactiveAvatar } from '../components/ReactiveAvatar.tsx';
import { Avatar, cx, toast } from '../components/ui.tsx';
import { QUICK_CHAT, QUIP_COOLDOWN_MS } from '../../shared/quips.ts';
import { setExpression } from '../lib/expressions.ts';
import { useRoomContext } from '../lib/room.ts';

/**
 * The ten Jordanian quick-chat buttons above the chat input, in one scrollable row: the player's own mini character + the phrase.
 * Next to them the player's own living character (it makes the expression the moment you tap, and its mouth follows your mic).
 * A cooldown (the same one the server enforces) greys the buttons and counts down, so nobody can spam.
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

  const send = async (id: string) => {
    if (cooling) return;
    const quip = QUICK_CHAT.find((x) => x.id === id)!;
    setNow(Date.now());
    setUntil(Date.now() + QUIP_COOLDOWN_MS);
    setExpression(playerId, quip.expression); // immediately, before the server's answer comes back
    const r = await room.sendQuip(id);
    if (!r.ok) {
      // the server's cooldown is the truth: show its message and stop the local timer
      setUntil(0);
      toast.error(r.message);
    }
  };

  return (
    <div className="mt-2 flex items-center gap-2 rounded-2xl bg-white/5 p-2" data-testid="quip-bar">
      <ReactiveAvatar avatar={avatar} url={avatarUrl} playerId={playerId} size={52} className="hidden sm:inline-grid" name="شخصيتك" />
      <div className="min-w-0 flex-1">
        {cooling && (
          <p className="mb-1 text-xs font-bold text-ink-300" data-testid="quip-cooldown" aria-live="polite">
            استنى <bdi dir="ltr">{Math.ceil(left / 1000)}</bdi> ثواني للجملة الجاية
          </p>
        )}
        <div className="scrollbar-thin flex gap-1.5 overflow-x-auto pb-1" data-testid="quip-list" role="group" aria-label="جمل سريعة">
          {QUICK_CHAT.map((x) => (
            <button
              key={x.id}
              disabled={cooling}
              onClick={() => void send(x.id)}
              data-testid={`quip-${x.id}`}
              data-expression={x.expression}
              className={cx('press flex shrink-0 items-center gap-1.5 rounded-xl bg-ink-700 py-1 ps-1 pe-2.5 text-sm font-semibold shadow-[0_3px_0_rgb(0_0_0/0.25)]', cooling ? 'opacity-45' : 'hover:bg-ink-600')}
            >
              <Avatar avatar={avatar} url={avatarUrl} size={24} />
              <span className="whitespace-nowrap">{x.text}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
