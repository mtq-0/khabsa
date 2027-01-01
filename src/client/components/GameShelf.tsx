import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { ArrowLeft, Clock, Play, Users } from 'lucide-react';
import { GAME_IDS, GAMES, type GameId } from '../../shared/games.ts';
import { WORLD } from '../art/index.tsx';
import { GAME_THEME, gameVars, type GameFamily } from '../design/tokens.ts';
import { GameArt, cx } from './ui.tsx';

/** the four game families of the library (their colours come from the games in them) */
export const FAMILIES: Record<GameFamily, { name: string; blurb: string; color: string }> = {
  mystery: { name: 'ألغاز وخداع', blurb: 'في واحد بيكذب... اكشفه', color: '#7c4dff' },
  brains: { name: 'مخ وسرعة', blurb: 'مين أسرع وأشطر بالشلة', color: '#00c2e8' },
  creative: { name: 'رسم وإبداع', blurb: 'ارسم، خرب، وخلّيهم يخمّنوا', color: '#2fd39a' },
  party: { name: 'ضحك وسهرة', blurb: 'أسئلة محرجة وضحك للصبح', color: '#ff5a5f' },
};
export const FAMILY_ORDER: GameFamily[] = ['mystery', 'brains', 'creative', 'party'];
/** Arabic number agreement: لعبة / لعبتين / ٣ ألعاب / ١١ لعبة */
export const gamesCount = (n: number) => (n === 1 ? 'لعبة وحدة' : n === 2 ? 'لعبتين' : n <= 10 ? `${n} ألعاب` : `${n} لعبة`);
export const gamesOf = (f: GameFamily) => GAME_IDS.filter((id) => GAME_THEME[id].family === f);

/** A compact game card for horizontal shelves. */
export function ShelfCard({ id, badge, off }: { id: GameId; badge?: string; off?: boolean }) {
  const g = GAMES[id];
  const w = WORLD[id];
  return (
    <Link
      to={`/games/${id}`}
      data-testid={`shelf-card-${id}`}
      className={cx('still game-card group relative flex w-60 shrink-0 snap-start flex-col overflow-hidden rounded-[var(--radius-tile)] sm:w-64', off && 'opacity-50 saturate-50')}
      style={gameVars(id)}
    >
      <GameArt gameId={id} className="game-card-art aspect-[1.6]" />
      <div className="relative -mt-5 px-4 pt-1 pb-4">
        <span className="game-line mb-2 block h-1 w-10 rounded-full" aria-hidden />
        <h3 className="truncate font-display text-2xl leading-tight text-ink-100">{g.name}</h3>
        <p className="mt-0.5 line-clamp-1 text-sm text-ink-300">{g.tagline}</p>
        <p className="mt-2 flex items-center gap-3 text-xs font-semibold text-ink-200">
          <span className="flex items-center gap-1"><Users className="text-game size-3.5" aria-hidden /> <bdi dir="ltr">{g.minPlayers}-{g.maxPlayers}</bdi></span>
          <span className="flex items-center gap-1"><Clock className="text-game size-3.5" aria-hidden /> ~{g.durationMin} د</span>
          {badge && <span className="ms-auto rounded-full px-2 py-0.5 text-[11px] font-bold" style={{ background: w.bg, color: w.ink }}>{badge}</span>}
        </p>
      </div>
      <span className="absolute end-3 top-3 grid size-9 scale-90 place-items-center rounded-full bg-ink-950/70 text-[#fff] opacity-0 backdrop-blur transition duration-200 group-hover:scale-100 group-hover:opacity-100" aria-hidden>
        <Play className="size-4" />
      </span>
    </Link>
  );
}

/** A titled, horizontally scrolling row of games (snap-scrolls on phones, wraps into view on desktop). */
export function GameShelf({ title, subtitle, ids, badge, action, testId, off }: { title: string; subtitle?: string; ids: GameId[]; badge?: (id: GameId) => string | undefined; action?: ReactNode; testId?: string; off?: (id: GameId) => boolean }) {
  if (!ids.length) return null;
  return (
    <section className="mt-10" data-testid={testId}>
      <div className="mb-4 flex items-end justify-between gap-4">
        <div>
          <h2 className="font-display text-3xl leading-none sm:text-4xl">{title}</h2>
          {subtitle && <p className="mt-1 text-sm text-ink-400">{subtitle}</p>}
        </div>
        {action}
      </div>
      <div className="scrollbar-thin -mx-4 flex snap-x snap-mandatory gap-4 overflow-x-auto px-4 pt-1 pb-4 [scroll-padding-inline:1rem]">
        {ids.map((id) => <ShelfCard key={id} id={id} badge={badge?.(id)} off={off?.(id)} />)}
      </div>
    </section>
  );
}

/** A big spotlight card for one game (featured / game of the day). */
export function Spotlight({ id, label, off }: { id: GameId; label: string; off?: boolean }) {
  const g = GAMES[id];
  return (
    <Link to={`/games/${id}`} data-testid="spotlight" className={cx('stage group relative grid overflow-hidden rounded-[var(--radius-tile)] md:grid-cols-[1fr_1.15fr]', off && 'opacity-60')} style={gameVars(id)}>
      <div className="relative z-10 order-2 flex flex-col justify-center p-6 md:order-1 md:p-9">
        <span className="chip text-game mb-3 w-fit px-3 py-1">{label}</span>
        <h2 className="font-display text-5xl leading-none text-ink-100 sm:text-6xl">{g.name}</h2>
        <p className="mt-3 max-w-md text-ink-200">{g.description}</p>
        <p className="mt-4 flex flex-wrap gap-2 text-sm">
          <span className="chip px-3 py-1.5 text-sm"><bdi dir="ltr">{g.minPlayers}-{g.maxPlayers}</bdi> لاعبين</span>
          <span className="chip px-3 py-1.5 text-sm">~{g.durationMin} دقيقة</span>
        </p>
        <span className="mt-6 inline-flex h-12 w-fit items-center gap-2 rounded-xl bg-grad-brand px-5 font-bold text-[#fff] shadow-[0_10px_26px_-12px_rgb(124_58_237/0.85)] transition group-hover:brightness-110">
          يلا نلعبها <ArrowLeft className="size-4" aria-hidden />
        </span>
      </div>
      <GameArt gameId={id} live className="order-1 h-56 md:order-2 md:h-full md:min-h-80 md:[mask-image:linear-gradient(to_left,#000_70%,transparent)] max-md:[mask-image:linear-gradient(to_bottom,#000_70%,transparent)]" />
    </Link>
  );
}

/** One family card: its colour, how many games, their mascots' scenes stacked. */
export function FamilyCard({ family, active, onClick }: { family: GameFamily; active: boolean; onClick: () => void }) {
  const f = FAMILIES[family];
  const ids = gamesOf(family);
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      data-testid={`family-${family}`}
      className={cx('card card-hover press relative flex min-h-32 flex-col justify-end overflow-hidden p-4 text-start', active && 'ring-3 ring-volt-400 ring-offset-2 ring-offset-ink-950')}
      style={{ backgroundImage: `radial-gradient(110% 120% at 100% 0%, color-mix(in srgb, ${f.color} 45%, transparent), transparent 70%)` }}
    >
      <span className="absolute end-3 top-3 flex -space-x-3 rtl:space-x-reverse" aria-hidden>
        {ids.slice(0, 3).map((id) => (
          <span key={id} className="size-10 overflow-hidden rounded-full border-2 border-ink-850">
            <GameArt gameId={id} className="size-full" />
          </span>
        ))}
      </span>
      <span className="font-display text-2xl leading-tight text-ink-100">{f.name}</span>
      <span className="text-sm text-ink-300">{f.blurb}</span>
      <span className="mt-1 text-xs font-bold text-ink-400">{gamesCount(ids.length)}</span>
    </button>
  );
}
