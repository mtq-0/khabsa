import { Check, Crown, Mic, WifiOff } from 'lucide-react';
import type { RoomView } from '../../shared/protocol.ts';
import { ReactiveAvatar } from '../components/ReactiveAvatar.tsx';
import { cx } from '../components/ui.tsx';
import { useVoice } from '../voice/voiceStore.ts';

/** The lobby's player cards: the living character, name, level and a clear status (host, ready, talking, in voice, offline). */
export function PlayerCards({ view }: { view: RoomView }) {
  const speaking = useVoice((s) => s.speaking);
  const inVoice = useVoice((s) => s.inVoice);
  return (
    <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4" data-testid="lobby-player-cards" aria-label="اللاعبين">
      {view.members.map((m) => {
        const talk = !!speaking[m.id];
        return (
          <li key={m.id} className="player-card card flex flex-col items-center gap-1.5 p-3 text-center" data-speaking={talk ? '1' : undefined} data-testid={`player-card-${m.id}`}>
            <ReactiveAvatar avatar={m.avatar} url={m.avatarUrl} playerId={m.id} name={m.name} size={64} offline={!m.connected} />
            <p className="flex max-w-full items-center gap-1 truncate text-sm font-bold">
              {m.isHost && <Crown className="size-3.5 shrink-0 text-sun-400" aria-label="المضيف" />}
              <span className="truncate">{m.name}</span>
            </p>
            <div className="flex flex-wrap items-center justify-center gap-1">
              <span className="chip">المستوى <bdi dir="ltr">{m.level}</bdi></span>
              {!m.connected ? (
                <span className="chip text-zing-400"><WifiOff className="size-3" aria-hidden /> منقطع</span>
              ) : m.isHost ? (
                <span className="chip text-sun-400">المضيف</span>
              ) : (
                <span className={cx('chip', m.ready ? 'text-lime-400' : 'text-ink-300')}>{m.ready ? <><Check className="size-3" aria-hidden /> جاهز</> : 'مش جاهز'}</span>
              )}
              {inVoice[m.id] && <span className={cx('chip', talk ? 'text-lime-400' : 'text-ink-300')}><Mic className="size-3" aria-hidden /> {talk ? 'عم يحكي' : 'بالصوت'}</span>}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
