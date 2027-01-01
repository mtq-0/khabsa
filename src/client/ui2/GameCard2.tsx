import { Link } from 'react-router';
import { Clock, Crown, Users } from 'lucide-react';
import { GAMES, type GameId } from '../../shared/games.ts';
import { GAME_THEME, gameVars } from '../design/tokens.ts';
import { GameArt, cx } from '../components/ui.tsx';
import { useTilt } from './kit.tsx';

/**
 * A KHABSA 2.0 game card: a collectible, portrait card. The game's scene fills a lit window, the frame glows in the
 * game's colour, the badges float above the art (3D tilt under the pointer), and the title sits on a glass plate.
 * `size`: 'md' rails, 'lg' hero fan.
 */
/** `fluid`: fills its grid cell instead of the fixed rail width */
export function GameCard2({ id, badge, size = 'md', className, off, style, fluid, testId }: { id: GameId; badge?: string; size?: 'md' | 'lg'; className?: string; off?: boolean; style?: React.CSSProperties; fluid?: boolean; testId?: string }) {
  const g = GAMES[id];
  const t = GAME_THEME[id];
  const tilt = useTilt<HTMLAnchorElement>(size === 'lg' ? 7 : 10);
  return (
    <Link
      ref={tilt.ref}
      to={`/discover/${id}`}
      onPointerMove={tilt.onPointerMove}
      onPointerLeave={tilt.onPointerLeave}
      data-testid={testId ?? `game2-${id}`}
      className={cx(
        'still k-tilt group relative flex shrink-0 snap-start flex-col rounded-[var(--radius-tile)] p-[3px] focus-visible:outline-2 focus-visible:outline-offset-4',
        fluid ? 'w-full' : size === 'lg' ? 'w-64 sm:w-72' : 'w-52 sm:w-56',
        off && 'opacity-50 saturate-50',
        className,
      )}
      style={{ ...gameVars(id), backgroundImage: `linear-gradient(160deg, ${t.accent}, ${t.bg} 45%, ${t.deep})`, boxShadow: `0 3px 0 rgb(0 0 0 / 0.3), 0 26px 50px -24px ${t.bg}`, ...style }}
    >
      <span className="relative flex flex-1 flex-col overflow-hidden rounded-[calc(var(--radius-tile)-3px)] bg-ink-900">
        <GameArt gameId={id} className={cx('w-full', size === 'lg' ? 'aspect-[4/3.4]' : 'aspect-[4/3.6]')} />
        <span className="absolute inset-x-0 top-0 h-1/2 bg-gradient-to-b from-[#fff]/15 to-transparent" aria-hidden />
        {/* floating badges */}
        <span className="k-pop-out absolute start-2.5 top-2.5 flex items-center gap-1 rounded-full bg-ink-950/75 px-2.5 py-1 text-[11px] font-bold text-[#fff] backdrop-blur">
          <Users className="size-3.5" aria-hidden /> <bdi dir="ltr">{g.minPlayers}-{g.maxPlayers}</bdi>
        </span>
        {badge && (
          <span className="k-pop-out absolute end-2.5 top-2.5 rounded-full px-2.5 py-1 text-[11px] font-extrabold" style={{ background: t.bg, color: t.ink }}>
            {badge}
          </span>
        )}
        {g.plus && (
          <span className="k-pop-out absolute end-2.5 bottom-[38%] flex items-center gap-1 rounded-full bg-grad-gold px-2 py-0.5 text-[10px] font-black text-onaccent">
            <Crown className="size-3" aria-hidden /> PLUS
          </span>
        )}
        <span className="relative -mt-8 flex flex-1 flex-col gap-1 px-4 pt-3 pb-4">
          <span className="absolute inset-0 bg-gradient-to-t from-ink-900 via-ink-900/95 to-transparent" aria-hidden />
          <span className={cx('relative line-clamp-1 font-display leading-tight font-extrabold text-ink-100', size === 'lg' ? 'text-2xl' : 'text-lg sm:text-xl')}>{g.name}</span>
          <span className="relative line-clamp-2 text-sm text-ink-300">{g.tagline}</span>
          <span className="relative mt-auto flex items-center gap-1.5 pt-2 text-xs font-semibold text-ink-400">
            <Clock className="text-game size-3.5" aria-hidden /> ~{g.durationMin} دقيقة · {g.tags[0]}
          </span>
        </span>
        <span className="k-glare" aria-hidden />
      </span>
    </Link>
  );
}
