import { Link } from 'react-router';
import { RotateCcw, LayoutGrid } from 'lucide-react';
import { GAMES } from '../../shared/games.ts';
import type { RoomView } from '../../shared/protocol.ts';
import { useRoomContext } from '../lib/room.ts';
import { useSession } from '../lib/session.ts';
import { PAGES } from '../lib/mode.ts';
import { Mascot, WORLD } from '../art/index.tsx';
import { Bust, Button, cx, toast } from '../components/ui.tsx';
import { useMembers } from './common.tsx';

const ACH_NAMES: Record<string, string> = {
  'first-game': '🎮 أول خبصة',
  'first-win': '🥇 طعم الفوز',
  'games-10': '🔟 لعّيب دايم',
  'games-50': '🏠 ساكن بالخبصة',
  'wins-10': '💪 ما بينغلب',
  'wins-25': '🐐 أسطورة',
  'all-games': '🌈 جرّب كل إشي',
  'host-5': '🎉 صاحب العزيمة',
  'friends-5': '🤝 اجتماعي',
  'level-5': '⭐ مستوى 5',
  'level-10': '🌟 مستوى 10',
  'streak-5': '⚡ مخ سريع',
  'big-room': '👨‍👩‍👧‍👦 لمّة كبيرة',
};
const TEAM = ['البنفسجي', 'الكهربائي'];

export function Results({ view }: { view: RoomView }) {
  const room = useRoomContext();
  const user = useSession((s) => s.user);
  const res = view.game?.results;
  const { byId, name } = useMembers(view);
  if (!res) return null;
  const isHost = view.hostId === view.you;
  const podium = res.ranking.slice(0, 3);
  const order = [1, 0, 2].filter((i) => podium[i]);
  const w = WORLD[view.game!.gameId];
  const iWon = res.winners.includes(view.you);

  return (
    <div className="space-y-5" data-testid="results">
      {/* the stage: rays, crown, characters on their blocks */}
      <section className="relative overflow-hidden rounded-[2rem]" style={{ backgroundColor: w.bg, color: w.ink }}>
        <div className="rays absolute start-1/2 top-1/2 aspect-square w-[180%] -translate-y-1/2 translate-x-1/2" aria-hidden />
        <div className="relative px-4 pt-6 text-center">
          <h2 className="font-display text-5xl leading-none sm:text-7xl">{iWon ? 'مبروك! إنت الفايز' : 'خلصت اللعبة!'}</h2>
          <p className="mt-1 font-bold">{GAMES[view.game!.gameId].name}</p>
          <div className="mt-6 flex items-end justify-center gap-2 sm:gap-3">
            <Mascot game={view.game!.gameId} mood="laugh" className="hidden size-36 shrink-0 md:block" />
            {order.map((i) => {
              const r = podium[i];
              const m = byId.get(r.playerId);
              return (
                <div key={r.playerId} className="flex w-28 min-w-0 animate-rise flex-col items-center sm:w-36" style={{ animationDelay: `${(2 - i) * 220}ms` }}>
                  {i === 0 && (
                    <svg viewBox="0 0 70 40" className="art-pop -mb-1 w-14" aria-hidden>
                      <path d="M6 36L2 8L20 20L35 3L50 20L68 8L64 36Z" fill="#ffe27a" stroke="#1d1518" strokeWidth="4.500" strokeLinejoin="round" />
                    </svg>
                  )}
                  {m ? <Bust avatar={m.avatar} url={m.avatarUrl} size={i === 0 ? 124 : 96} /> : <span className="size-20" />}
                  <div className={cx('flex w-full flex-col items-center rounded-t-2xl px-2 pt-2 text-[#1d1518]', ['h-44 bg-[#fff6e3]', 'h-34 bg-[#d6e4ea]', 'h-26 bg-[#e8b88a]'][i])}>
                    <p className="w-full truncate text-center text-sm font-bold sm:text-base">{name(r.playerId)}</p>
                    <span className="font-display text-4xl leading-none" aria-label={`المركز ${r.place}`}>{r.place}</span>
                    <p className="text-sm font-bold">
                      <bdi dir="ltr">{r.score}</bdi> نقطة
                    </p>
                  </div>
                </div>
              );
            })}
            <Mascot mood={iWon ? 'laugh' : 'dizzy'} className="hidden size-36 shrink-0 md:block" />
          </div>
        </div>
      </section>

      {res.teamScores && (
        <div className="grid grid-cols-2 gap-3">
          {res.teamScores.map((t) => (
            <div key={t.team} className={cx('rounded-3xl p-4 text-center text-[#fff]', t.team === 0 ? 'bg-[#6d3f94]' : 'bg-[#1273b8]', res.winningTeam === t.team && 'ring-4 ring-[#ffc42e]')}>
              <p className="font-bold">الفريق {TEAM[t.team]}</p>
              <p className="font-display text-5xl">
                <bdi dir="ltr">{t.score}</bdi>
              </p>
              {res.winningTeam === t.team && <p className="font-bold text-[#ffd766]">الفايز</p>}
            </div>
          ))}
          {res.winningTeam == null && <p className="col-span-2 text-center text-ink-300">تعادل! 🤝</p>}
        </div>
      )}

      <div className="card p-4">
        <ol className="space-y-1.5">
          {res.ranking.map((r) => (
            <li key={r.playerId} className={cx('flex items-center gap-3 rounded-xl px-3 py-2', r.playerId === view.you ? 'bg-brand-500/20' : 'bg-white/5')}>
              <span className="shrink-0 whitespace-nowrap text-xs font-bold text-ink-400">
                المركز <bdi dir="ltr">{r.place}</bdi>
              </span>
              <span className="min-w-0 flex-1 truncate">{name(r.playerId)}</span>
              {res.winners.includes(r.playerId) && <span>👑</span>}
              <span className="shrink-0 whitespace-nowrap font-bold tabular-nums text-volt-300">
                <bdi dir="ltr">{r.score}</bdi> نقطة
              </span>
            </li>
          ))}
        </ol>
        {!!res.awards?.length && (
          <div className="mt-4 flex flex-wrap gap-2">
            {res.awards.map((a) => (
              <span key={a.playerId + a.title} className="chip text-sun-400">
                {a.emoji} {name(a.playerId)}: {a.title}
              </span>
            ))}
          </div>
        )}
      </div>

      {PAGES ? null : view.awards ? (
        <div className="card flex flex-wrap items-center justify-center gap-3 p-4 text-center">
          <span className="chip text-lime-400">
            <bdi dir="ltr">+{view.awards.xp} XP</bdi>
          </span>
          <span className="chip">
            المستوى <bdi dir="ltr">{view.awards.level}</bdi>
          </span>
          {view.awards.unlocked.map((a) => (
            <span key={a} className="chip animate-pop text-sun-400">
              🏅 إنجاز جديد: {ACH_NAMES[a] ?? a}
            </span>
          ))}
          {user?.isGuest && (
            <Link to="/register" className="flex min-h-10 w-full items-center justify-center text-xs text-volt-300 underline">
              سجّل حساب لتحفظ نقاطك وتظهر بالمتصدرين
            </Link>
          )}
        </div>
      ) : (
        <p className="text-center text-xs text-ink-400">عم نحسب النقاط...</p>
      )}

      {isHost ? (
        <div className="glass-bar sticky bottom-0 z-20 -mx-4 grid grid-cols-2 gap-3 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:static sm:mx-0 sm:bg-transparent sm:p-0">
          <Button
            size="lg"
            icon={<RotateCcw className="size-5" />}
            onClick={async () => {
              const r = await room.act('rematch');
              if (!r.ok) toast.error(r.message);
            }}
            className="whitespace-nowrap px-2 text-base sm:px-7 sm:text-lg"
            data-testid="rematch"
          >
            جولة ثانية!
          </Button>
          <Button size="lg" variant="secondary" className="whitespace-nowrap px-2 text-base sm:px-7 sm:text-lg" icon={<LayoutGrid className="size-5" />} onClick={() => void room.act('back-to-lobby')} data-testid="back-to-lobby">
            غيّر اللعبة
          </Button>
        </div>
      ) : (
        <p className="text-center text-sm text-ink-300">المضيف بيقرر شو بعدين...</p>
      )}
    </div>
  );
}
