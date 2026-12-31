import { Link } from 'react-router';
import { Clock, Users } from 'lucide-react';
import { GAMES, type GameId } from '../../shared/games.ts';
import { WORLD } from '../art/index.tsx';
import { GameArt, cx } from './ui.tsx';

/** One game = one flooded colour world: the scene IS the tile, the title sits on its ground. */
export function GameTile({ id, className, off, tags, badge }: { id: GameId; className?: string; off?: boolean; tags?: boolean; badge?: string }) {
  const g = GAMES[id];
  const w = WORLD[id];
  return (
    <Link
      to={`/games/${id}`}
      data-testid={`game-card-${id}`}
      className={cx('still press group relative flex min-h-72 flex-col overflow-hidden rounded-[2rem] hover:-translate-y-1.5', off && 'opacity-50 saturate-50', className)}
      style={{ backgroundColor: w.deep, color: w.ink, ['--edge' as string]: w.deep }}
    >
      <GameArt gameId={id} className="aspect-[1.85] flex-1" />
      <div className="relative px-5 pt-3 pb-5">
        <h3 className="font-display text-3xl leading-tight sm:text-4xl">{g.name}</h3>
        <p className="mt-0.5 font-semibold">{g.tagline}</p>
        <p className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm font-bold">
          <span className="flex items-center gap-1.5"><Users className="size-4" aria-hidden /> <bdi dir="ltr">{g.minPlayers}-{g.maxPlayers}</bdi> لاعبين</span>
          <span className="flex items-center gap-1.5"><Clock className="size-4" aria-hidden /> ~{g.durationMin} دقيقة</span>
          {badge && <span className="rounded-md bg-[#1d1518] px-2 py-0.5 text-[#ffc42e]">{badge}</span>}
          {tags && <span>{g.tags.join('، ')}</span>}
        </p>
      </div>
      {off && <span className="absolute start-4 top-4 -rotate-3 rounded-lg bg-[#1d1518] px-3 py-1 font-display text-lg text-[#ffc42e]">متوقفة</span>}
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
