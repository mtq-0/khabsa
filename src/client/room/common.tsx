import type { ReactNode } from 'react';
import { CountUp } from '../components/motion.tsx';
import { Crown } from 'lucide-react';
import type { GameViewBase, MemberView, RoomView } from '../../shared/protocol.ts';
import type { GameId } from '../../shared/games.ts';
import { Mascot, type Mood } from '../art/index.tsx';
import { Avatar, Bust, Countdown, avatarTones, cx } from '../components/ui.tsx';
import { useRoomContext } from '../lib/room.ts';
import { toast } from '../components/ui.tsx';
import { gameVars } from '../design/tokens.ts';

export function useMembers(view: RoomView) {
  const byId = new Map(view.members.map((m) => [m.id, m]));
  const name = (id: string | null | undefined) => (id ? (byId.get(id)?.name ?? (view.game as { names?: Record<string, string> })?.names?.[id] ?? 'لاعب') : '');
  return { byId, name };
}

export function PlayerTag({ m, size = 28, sub, highlight }: { m: MemberView | undefined; size?: number; sub?: ReactNode; highlight?: boolean }) {
  if (!m) return <span className="text-ink-400">لاعب طلع</span>;
  return (
    <span className={cx('inline-flex min-w-0 items-center gap-2', highlight && 'font-bold text-volt-300')}>
      <Avatar avatar={m.avatar} url={m.avatarUrl} size={size} offline={!m.connected} voiceId={m.id} />
      <span className="min-w-0">
        <span className="flex items-center gap-1 truncate">
          {m.name}
          {m.isHost && <Crown className="size-3.5 shrink-0 text-sun-300" aria-label="المضيف" />}
        </span>
        {sub && <span className="block text-xs font-normal text-ink-400">{sub}</span>}
      </span>
    </span>
  );
}

/** Title band of a game phase: flooded with the game's own colour, its mascot reacting, and the server-synced countdown. */
export function PhaseHeader({ game, title, subtitle, total }: { game: GameViewBase; title: ReactNode; subtitle?: ReactNode; total?: number }) {
  const { clockOffset } = useRoomContext();
  const mood: Mood = game.phase === 'vote' ? 'sly' : /verdict|reveal|results|roundEnd|turnEnd/.test(game.phase) ? 'shock' : /discuss|guess|answer|choose/.test(game.phase) ? 'think' : 'happy';
  return (
    <div key={game.phaseKey} className="stage stage-sweep relative mb-5 flex min-h-24 animate-rise items-center gap-3 overflow-hidden rounded-[var(--radius-tile)] py-3 ps-24 pe-4 sm:min-h-28 sm:ps-32" style={gameVars(game.gameId)}>
      <span className="absolute -bottom-3 start-1 sm:start-3" key={game.phaseKey}>
        <Mascot game={game.gameId} mood={mood} className="size-24 animate-pop sm:size-28" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-game text-xs font-bold">
          الجولة {Math.max(1, game.round)} من {game.totalRounds}
        </p>
        <h2 className="font-display text-3xl leading-tight sm:text-5xl">{title}</h2>
        {subtitle && <p className="mt-0.5 text-sm font-medium text-ink-300">{subtitle}</p>}
      </div>
      <Countdown deadline={game.deadline} offset={clockOffset} total={game.phaseSeconds || total} />
    </div>
  );
}

/** Wraps room actions with consistent error toasts and the current phase key. */
export function useGameAction() {
  const room = useRoomContext();
  return async (type: string, payload?: unknown) => {
    const r = await room.act(`game:${type}`, payload, { phaseKey: room.view?.game?.phaseKey });
    if (!r.ok && r.code !== 'STALE_ACTION') toast.error(r.message);
    return r;
  };
}

export function VoteGrid({ candidates, view, voted, onVote, disabledIds = [], counts, highlight }: { candidates: string[]; view: RoomView; voted: string | null; onVote?: (id: string) => void; disabledIds?: string[]; counts?: Record<string, number>; highlight?: string[] }) {
  const { byId, name } = useMembers(view);
  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
      {candidates.map((id) => {
        const m = byId.get(id);
        const disabled = !onVote || disabledIds.includes(id);
        return (
          <button
            key={id}
            disabled={disabled}
            onClick={() => onVote?.(id)}
            data-testid={`vote-${id}`}
            aria-pressed={voted === id}
            className={cx(
              'press group relative flex flex-col overflow-hidden rounded-2xl border border-white/[0.08] bg-ink-800 shadow-[var(--shadow-raise)]',
              voted === id && 'ring-3 ring-volt-400 ring-offset-2 ring-offset-ink-900',
              highlight?.includes(id) && 'ring-3 ring-zing-500 ring-offset-2 ring-offset-ink-900',
              !disabled && 'hover:-translate-y-1',
              disabled && voted !== id && 'opacity-60 saturate-50',
            )}
          >
            <span className="relative flex h-24 w-full items-end justify-center overflow-hidden sm:h-28" style={{ background: m ? avatarTones(m.avatar).from : 'var(--color-ink-600)' }}>
              {m && <span className="absolute -bottom-10 size-28 rounded-full" style={{ background: avatarTones(m.avatar).to }} aria-hidden />}
              {m && <Bust avatar={m.avatar} url={m.avatarUrl} size={92} offline={!m.connected} className={cx('relative transition-transform duration-200', !disabled && 'group-hover:scale-110 group-hover:-rotate-3')} />}
              {voted === id && (
                <span className="stamp absolute start-2 top-2 rounded-lg bg-grad-cyan px-2 py-0.5 font-display text-lg text-onaccent shadow-[0_4px_14px_-4px_rgb(34_211_238/0.9)]" aria-hidden>
                  صوتي
                </span>
              )}
              {counts && <span className="absolute end-2 top-2 rounded-lg bg-[#0d0c20]/85 px-2 py-0.5 text-sm font-bold text-[#fff] tabular-nums backdrop-blur">{counts[id] ?? 0}</span>}
            </span>
            <span className="w-full truncate px-2 py-2 text-center text-sm font-bold">{name(id)}</span>
          </button>
        );
      })}
    </div>
  );
}

export function Scoreboard({ view, scores, teams }: { view: RoomView; scores: Record<string, number>; teams?: Record<string, number> | null }) {
  const { byId } = useMembers(view);
  const rows = Object.entries(scores).sort((a, b) => b[1] - a[1]);
  return (
    <ol className="space-y-1.5">
      {rows.map(([id, s], i) => (
        <li key={id} className="flex items-center gap-3 rounded-xl border border-white/[0.06] bg-white/[0.04] px-3 py-2">
          <span className="w-6 text-center font-display text-xl text-ink-300">{i + 1}</span>
          <PlayerTag m={byId.get(id)} size={26} />
          {teams && <span className={cx('size-2.5 rounded-full', teams[id] === 0 ? 'bg-brand-400' : 'bg-volt-400')} />}
          <CountUp value={s} className="ms-auto font-bold tabular-nums text-volt-300" />
        </li>
      ))}
    </ol>
  );
}

export function SecretCard({ children, tone = 'brand', testId, mascot }: { children: ReactNode; tone?: 'brand' | 'zing' | 'volt'; testId?: string; mascot?: GameId }) {
  // a secret is a dark card with a gradient frame: brand purple, pink-purple or cyan-blue
  const tones = { brand: ['#8b5cf6', '#3d7bff'], zing: ['#ff5fa8', '#7c3aed'], volt: ['#22d3ee', '#2459e0'] };
  const [a, b] = tones[tone];
  return (
    <div data-testid={testId} className="theme-dark relative mx-auto max-w-md animate-flip rounded-[1.75rem] p-[2px] text-center text-[#fff] shadow-[0_24px_50px_-24px_var(--glow)]" style={{ backgroundImage: `linear-gradient(135deg, ${a}, ${b})`, ['--glow' as string]: a }}>
      <div className="relative overflow-hidden rounded-[calc(1.75rem-2px)] px-6 py-7" style={{ background: `radial-gradient(120% 90% at 50% 0%, color-mix(in srgb, ${a} 45%, transparent), transparent 70%), radial-gradient(90% 80% at 100% 100%, color-mix(in srgb, ${b} 35%, transparent), transparent 70%), #100e26` }}>
        {/* playing-card pips: the dot of خ */}
        {['start-3 top-3', 'end-3 top-3', 'start-3 bottom-3', 'end-3 bottom-3'].map((c) => (
          <span key={c} className={cx('absolute size-2.5 rotate-45 rounded-[3px] bg-[#fff]/70', c)} aria-hidden />
        ))}
        {mascot && <Mascot game={mascot} className="mx-auto mb-1 size-32" />}
        <div className="relative">{children}</div>
      </div>
    </div>
  );
}
