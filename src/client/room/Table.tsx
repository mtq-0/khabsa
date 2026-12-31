import { Check, Crown } from 'lucide-react';
import type { RoomView } from '../../shared/protocol.ts';
import { GAMES } from '../../shared/games.ts';
import { Mascot, WORLD } from '../art/index.tsx';
import { ReactiveAvatar } from '../components/ReactiveAvatar.tsx';
import { cx } from '../components/ui.tsx';
import { gameVars } from '../design/tokens.ts';

/** القعدة: the lobby is one long table. Whoever joined is sitting at it, the rest are empty seats. */
export function Table({ view }: { view: RoomView }) {
  const game = GAMES[view.selectedGame];
  const w = WORLD[view.selectedGame];
  const seats = Math.max(view.capacity, view.members.length);
  const cols = seats <= 6 ? seats : Math.ceil(seats / 2);
  return (
    <section className="stage overflow-hidden rounded-[var(--radius-tile)]" style={gameVars(view.selectedGame)}>
      <div className="relative min-h-36 p-5 ps-36 sm:min-h-44 sm:p-7 sm:ps-52">
        <Mascot key={view.selectedGame} game={view.selectedGame} className="absolute start-1 top-2 size-32 animate-pop sm:start-4 sm:size-44" />
        <h2 className="font-display text-4xl leading-tight sm:text-6xl">{game.name}</h2>
        <p className="font-medium text-ink-300 sm:text-lg">{game.tagline}</p>
        <details className="mt-2 text-sm">
          <summary className="inline-flex min-h-9 cursor-pointer items-center font-bold underline decoration-2 underline-offset-4" style={{ textDecorationColor: w.bg }}>طريقة اللعب</summary>
          <ul className="mt-2 list-disc space-y-1 ps-5 font-medium text-ink-200">
            {game.rules.map((r) => (
              <li key={r}>{r}</li>
            ))}
          </ul>
        </details>
      </div>
      <ul className="flex flex-wrap justify-center" style={{ ['--cols' as string]: cols }} data-testid="table-seats" aria-label="القعدة">
        {Array.from({ length: seats }, (_, i) => {
          const m = view.members[i];
          return (
            <li key={m?.id ?? `seat-${i}`} className="flex w-1/4 flex-col sm:w-[calc(100%/var(--cols))]">
              <div className="relative flex h-24 flex-1 items-end justify-center">
                {m ? (
                  <>
                    <ReactiveAvatar avatar={m.avatar} url={m.avatarUrl} playerId={m.id} name={m.name} size={88} variant="bust" offline={!m.connected} className="seat-glow animate-rise" />
                    {(m.ready || m.isHost) && (
                      <span className={cx('absolute end-1 top-0 grid size-8 animate-pop place-items-center rounded-full text-[#fff] sm:end-3', m.isHost ? 'border border-gold-400/50 bg-ink-950' : 'bg-lime-500 shadow-[0_0_12px_rgb(62_224_143/0.6)]')} aria-hidden>
                        {m.isHost ? <Crown className="size-4 text-gold-400" /> : <Check className="size-5" strokeWidth={3.5} />}
                      </span>
                    )}
                  </>
                ) : (
                  // an empty stool behind the table
                  <svg viewBox="0 0 80 60" className="h-14 w-18 text-ink-500 opacity-60" aria-hidden>
                    <path d="M16 60V26Q16 6 40 6Q64 6 64 26V60" fill="none" stroke="currentColor" strokeWidth="4" strokeDasharray="8 8" strokeLinecap="round" />
                  </svg>
                )}
              </div>
              <div className="flex h-12 items-center justify-center border-t-2 bg-ink-950/50 px-1" style={{ borderColor: w.bg }}>
                {m && <span className="max-w-full truncate rounded-full border border-white/10 bg-white/[0.07] px-2.5 py-0.5 text-xs font-bold text-ink-100 sm:text-sm">{m.name}</span>}
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
