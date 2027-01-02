import { Link } from 'react-router';
import { Clock, Users } from 'lucide-react';
import { GAMES, type GameId } from '../../shared/games.ts';
import { WORLD } from '../art/index.tsx';
import { gameVars } from '../design/tokens.ts';
import { GameArt, cx } from './ui.tsx';

/** One game = one card on the dark foundation: its scene on top, its own colour on the border, the glow and the line under the title. */
export function GameTile({ id, className, off, tags, badge }: { id: GameId; className?: string; off?: boolean; tags?: boolean; badge?: string }) {
  const g = GAMES[id];
  const w = WORLD[id];
  return (
    <Link
      to={`/discover/${id}`}
      data-testid={`game-card-${id}`}
      className={cx('still game-card group relative flex min-h-72 flex-col overflow-hidden rounded-[var(--radius-tile)] focus-visible:outline-2 focus-visible:outline-offset-3', off && 'opacity-50 saturate-50', className)}
      style={gameVars(id)}
    >
      <GameArt gameId={id} className="game-card-art aspect-[1.85] flex-1" />
      <div className="relative -mt-6 px-5 pt-1 pb-5">
        <span className="game-line mb-3 block h-1 w-12 rounded-full" aria-hidden />
        <h3 className="font-display text-3xl leading-tight text-ink-100 sm:text-4xl">{g.name}</h3>
        <p className="mt-0.5 font-medium text-ink-300">{g.tagline}</p>
        <p className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-sm font-semibold text-ink-200">
          <span className="flex items-center gap-1.5"><Users className="text-game size-4" aria-hidden /> <bdi dir="ltr">{g.minPlayers}-{g.maxPlayers}</bdi> لاعبين</span>
          <span className="flex items-center gap-1.5"><Clock className="text-game size-4" aria-hidden /> ~{g.durationMin} دقيقة</span>
          {badge && <span className="rounded-full px-2.5 py-0.5 text-xs font-bold" style={{ background: w.bg, color: w.ink }}>{badge}</span>}
          {tags && <span className="text-ink-400">{g.tags.join('، ')}</span>}
        </p>
      </div>
      {off && <span className="absolute start-4 top-4 rounded-full border border-white/15 bg-ink-950/85 px-3 py-1 font-display text-lg text-ink-100 backdrop-blur">متوقفة</span>}
    </Link>
  );
}

/** spans of the 12-column game wall: no two rows cut the same way */
export const WALL = [
  'lg:col-span-5', 'lg:col-span-3', 'lg:col-span-4', 'lg:col-span-3', 'lg:col-span-4', 'lg:col-span-5', 'lg:col-span-6', 'lg:col-span-6',
  // the party games continue the wall in the same rhythm (every row adds up to 12)
  'lg:col-span-4', 'lg:col-span-4', 'lg:col-span-4', 'lg:col-span-3', 'lg:col-span-5', 'lg:col-span-4', 'lg:col-span-6', 'lg:col-span-6',
  'lg:col-span-6', 'lg:col-span-6',
];
