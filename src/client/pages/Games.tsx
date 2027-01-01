import { useEffect, useMemo, useState } from 'react';
import { GAME_IDS, GAMES, type GameId } from '../../shared/games.ts';
import { PARTY_GAME_IDS } from '../../shared/partyGames.ts';
import type { GameFamily } from '../design/tokens.ts';
import { GAME_THEME } from '../design/tokens.ts';
import { GameTile } from '../components/GameTile.tsx';
import { FAMILIES, FAMILY_ORDER, FamilyCard, GameShelf, Spotlight, gamesCount } from '../components/GameShelf.tsx';
import { PageTitle, cx } from '../components/ui.tsx';
import { api } from '../lib/api.ts';
import { useSession } from '../lib/session.ts';

interface PlatformGame {
  id: GameId;
  enabled: boolean;
  featured: boolean;
  plays?: number;
}
const isNew = (id: GameId) => (PARTY_GAME_IDS as readonly string[]).includes(id);

/**
 * The game library: a spotlight (the admin's featured game), real shelves (most played in the last 30 days, new,
 * picked from your favourites' families), the four families, and the full library with tag filters.
 * Shelves without real data (no plays yet, no favourites) are simply not shown.
 */
export default function GamesPage() {
  const user = useSession((s) => s.user);
  const [games, setGames] = useState<Record<string, PlatformGame>>({});
  const [family, setFamily] = useState<GameFamily | null>(null);
  const [tag, setTag] = useState<string | null>(null);
  useEffect(() => {
    api<{ games: PlatformGame[] }>('/api/platform')
      .then((d) => setGames(Object.fromEntries(d.games.map((g) => [g.id, g]))))
      .catch(() => {});
  }, []);
  const on = (id: GameId) => games[id]?.enabled !== false;
  const off = (id: GameId) => !on(id);

  const featured = GAME_IDS.find((id) => games[id]?.featured && on(id)) ?? null;
  const popular = GAME_IDS.filter((id) => on(id) && (games[id]?.plays ?? 0) > 0)
    .sort((a, b) => (games[b]?.plays ?? 0) - (games[a]?.plays ?? 0))
    .slice(0, 8);
  const fresh = GAME_IDS.filter((id) => isNew(id) && on(id));
  // recommended: games from the families of your favourite games that you have not marked yet
  const favs = (user?.favoriteGames ?? []).filter((g): g is GameId => (GAME_IDS as readonly string[]).includes(g));
  const favFamilies = new Set(favs.map((id) => GAME_THEME[id].family));
  const recommended = GAME_IDS.filter((id) => on(id) && favFamilies.has(GAME_THEME[id].family) && !favs.includes(id)).slice(0, 8);

  const tags = useMemo(() => Array.from(new Set(GAME_IDS.flatMap((id) => GAMES[id].tags))), []);
  const list = GAME_IDS.filter((id) => (!family || GAME_THEME[id].family === family) && (!tag || GAMES[id].tags.includes(tag)));
  const chipOn = 'border-transparent! bg-grad-brand! text-[#fff]! shadow-[0_6px_18px_-8px_rgb(124_58_237/0.8)]';

  return (
    <div>
      <PageTitle title="مكتبة الألعاب" emoji="🎮" subtitle={`${GAME_IDS.length} لعبة جماعية... اختار خبصتك`} />
      {featured && <Spotlight id={featured} label="لعبة مميزة" />}

      <GameShelf title="الأكثر لعباً" subtitle="حسب الألعاب اللي خلصت آخر ٣٠ يوم" ids={popular} testId="shelf-popular" badge={(id) => `${games[id]?.plays ?? 0} لعبة`} />
      <GameShelf title="جديدة عالخبصة" subtitle="آخر الألعاب اللي انضافت" ids={fresh} testId="shelf-new" badge={() => 'جديدة'} />
      {!!favs.length && <GameShelf title="ممكن تعجبك" subtitle="من نفس نوع ألعابك المفضلة" ids={recommended} testId="shelf-recommended" />}

      <section className="mt-12" aria-label="أنواع الألعاب">
        <h2 className="mb-4 font-display text-3xl leading-none sm:text-4xl">شو جوّك اليوم؟</h2>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {FAMILY_ORDER.map((f) => (
            <FamilyCard key={f} family={f} active={family === f} onClick={() => setFamily(family === f ? null : f)} />
          ))}
        </div>
      </section>

      <section className="mt-12" aria-label="كل الألعاب">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <h2 className="font-display text-3xl leading-none sm:text-4xl">{family ? FAMILIES[family].name : 'كل الألعاب'}</h2>
          <span className="text-sm text-ink-400">{gamesCount(list.length)}</span>
        </div>
        <div className="scrollbar-thin mb-5 flex gap-2 overflow-x-auto pb-1">
          <button onClick={() => setTag(null)} className={cx('chip shrink-0 px-4 py-2 text-sm', !tag && chipOn)}>
            الكل
          </button>
          {tags.map((t) => (
            <button key={t} onClick={() => setTag(tag === t ? null : t)} className={cx('chip shrink-0 px-4 py-2 text-sm', tag === t && chipOn)}>
              {t}
            </button>
          ))}
        </div>
        {list.length ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {list.map((id) => (
              <GameTile key={id} id={id} tags off={off(id)} badge={isNew(id) ? 'جديدة' : undefined} />
            ))}
          </div>
        ) : (
          <p className="card p-8 text-center text-ink-300">ما في ألعاب بهالنوع وهالوسم مع بعض. جرّب وسم ثاني.</p>
        )}
      </section>
    </div>
  );
}
