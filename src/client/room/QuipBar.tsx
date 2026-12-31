import { useEffect, useMemo, useState } from 'react';
import { Avatar, cx, toast } from '../components/ui.tsx';
import { parseAvatar } from '../../shared/avatars.ts';
import { MOOD_LABEL, QUIP_COOLDOWN_MS, QUIP_MOODS, quipsFor, type QuipMood } from '../../shared/quips.ts';
import { useRoomContext } from '../lib/room.ts';

/**
 * Quick-quip bar above the chat input: the player's own character + a short funny line per button, one tap sends it.
 * A cooldown (the same one the server enforces) greys the buttons and counts down, so nobody can spam.
 */
export function QuipBar({ avatar, avatarUrl }: { avatar: string; avatarUrl: string | null }) {
  const room = useRoomContext();
  const [mood, setMood] = useState<QuipMood | 'all'>('all');
  const [until, setUntil] = useState(0);
  const [now, setNow] = useState(Date.now());
  const quips = useMemo(() => quipsFor(parseAvatar(avatar).index), [avatar]);
  const shown = mood === 'all' ? quips : quips.filter((x) => x.mood === mood);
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
    setNow(Date.now());
    setUntil(Date.now() + QUIP_COOLDOWN_MS);
    const r = await room.sendQuip(id);
    if (!r.ok) {
      // the server's cooldown is the truth: show its message and stop the local timer
      setUntil(0);
      toast.error(r.message);
    }
  };

  return (
    <div className="mt-2 rounded-2xl bg-white/5 p-2" data-testid="quip-bar">
      <div className="mb-1.5 flex items-center gap-1 overflow-x-auto" role="tablist" aria-label="نوع الجملة">
        {(['all', ...QUIP_MOODS] as const).map((m) => (
          <button
            key={m}
            role="tab"
            aria-selected={mood === m}
            onClick={() => setMood(m)}
            data-testid={`quip-tab-${m}`}
            className={cx('shrink-0 rounded-full px-2.5 py-1 text-xs font-bold', mood === m ? 'bg-[#ffc42e] text-[#1d1518]' : 'bg-white/8 text-ink-200 hover:bg-white/12')}
          >
            {m === 'all' ? 'الكل' : `${MOOD_LABEL[m].emoji} ${MOOD_LABEL[m].label}`}
          </button>
        ))}
        {cooling && (
          <span className="ms-auto shrink-0 text-xs font-bold text-ink-300" data-testid="quip-cooldown" aria-live="polite">
            استنى <bdi dir="ltr">{Math.ceil(left / 1000)}</bdi>ث
          </span>
        )}
      </div>
      <div className="scrollbar-thin flex max-h-28 flex-wrap gap-1.5 overflow-y-auto" data-testid="quip-list">
        {shown.map((x) => (
          <button
            key={x.id}
            disabled={cooling}
            onClick={() => void send(x.id)}
            data-testid={`quip-${x.id}`}
            className={cx('press flex max-w-full items-center gap-1.5 rounded-xl bg-ink-700 py-1 ps-1 pe-2.5 text-sm font-semibold shadow-[0_3px_0_rgb(0_0_0/0.25)]', cooling ? 'opacity-45' : 'hover:bg-ink-600')}
          >
            <Avatar avatar={avatar} url={avatarUrl} size={24} />
            <span className="truncate">{x.text}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
