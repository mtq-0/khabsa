import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';
import { Search, X } from 'lucide-react';
import { GAME_IDS, GAMES, type GameId } from '../../shared/games.ts';
import { PARTY_GAME_IDS } from '../../shared/partyGames.ts';
import { Mascot } from '../art/index.tsx';
import { FAMILIES, FAMILY_ORDER, gamesCount, gamesOf } from '../components/GameShelf.tsx';
import { cx } from '../components/ui.tsx';
import { GAME_THEME, type GameFamily } from '../design/tokens.ts';
import { api } from '../lib/api.ts';
import { useSession } from '../lib/session.ts';
import { Atmosphere } from '../ui2/brand.tsx';
import { COLLECTIONS, collectionById } from '../design/collections.ts';
import { GameCard2 } from '../ui2/GameCard2.tsx';
import { Rail, Scroller } from '../ui2/kit.tsx';

interface PlatformGame {
  id: GameId;
  enabled: boolean;
  featured: boolean;
  plays?: number;
}
const isNew = (id: GameId) => (PARTY_GAME_IDS as readonly string[]).includes(id);

/**
 * KHABSA 2.0 game library: pick a world (four portals that act as tabs), search by name, filter by tag,
 * and browse collectible cards. Real shelves above: most played (finished matches, 30 days), new,
 * and picks from the worlds of your favourite games. Shelves without data are not shown.
 */
export default function GamesPage() {
  const user = useSession((s) => s.user);
  const [params, setParams] = useSearchParams();
  const fromUrl = params.get('family');
  const family: GameFamily | null = FAMILY_ORDER.includes(fromUrl as GameFamily) ? (fromUrl as GameFamily) : null;
  const setFamily = (f: GameFamily | null) => {
    const next = new URLSearchParams(params);
    if (f) next.set('family', f);
    else next.delete('family');
    setParams(next, { replace: true });
  };
  const collection = collectionById(params.get('c'));
  const setCollection = (c: string | null) => {
    const next = new URLSearchParams(params);
    if (c) next.set('c', c);
    else next.delete('c');
    setParams(next, { replace: true });
  };
  const [games, setGames] = useState<Record<string, PlatformGame>>({});
  const tag = params.get('t');
  const setTag = (v: string | null) => {
    const next = new URLSearchParams(params);
    if (v) next.set('t', v);
    else next.delete('t');
    setParams(next, { replace: true });
  };
  // the search lives in the URL like the other filters (?q=), so a link to /discover always starts clean
  const q = params.get('q') ?? '';
  const setQ = (v: string) => {
    const next = new URLSearchParams(params);
    if (v) next.set('q', v);
    else next.delete('q');
    setParams(next, { replace: true });
  };
  useEffect(() => {
    api<{ games: PlatformGame[] }>('/api/platform')
      .then((d) => setGames(Object.fromEntries(d.games.map((g) => [g.id, g]))))
      .catch(() => {});
  }, []);
  const on = (id: GameId) => games[id]?.enabled !== false;

  const popular = GAME_IDS.filter((id) => on(id) && (games[id]?.plays ?? 0) > 0)
    .sort((a, b) => (games[b]?.plays ?? 0) - (games[a]?.plays ?? 0))
    .slice(0, 8);
  const favs = (user?.favoriteGames ?? []).filter((g): g is GameId => (GAME_IDS as readonly string[]).includes(g));
  const favFamilies = new Set(favs.map((id) => GAME_THEME[id].family));
  const recommended = GAME_IDS.filter((id) => on(id) && favFamilies.has(GAME_THEME[id].family) && !favs.includes(id)).slice(0, 8);

  const tags = useMemo(() => Array.from(new Set((family ? gamesOf(family) : GAME_IDS).flatMap((id) => GAMES[id].tags))), [family]);
  const needle = q.trim();
  const list = GAME_IDS.filter((id) => (!collection || collection.ids.includes(id)) && (!family || GAME_THEME[id].family === family) && (!tag || GAMES[id].tags.includes(tag)) && (!needle || GAMES[id].name.includes(needle) || GAMES[id].tagline.includes(needle)));
  const browsing = !family && !tag && !needle && !collection;

  return (
    <div className="-mt-6">
      {/* header band: the worlds are the tabs */}
      <section className="relative mx-[calc(50%-50vw)] overflow-hidden pb-6">
        <Atmosphere skyline={false} />
        <div className="relative mx-auto max-w-7xl px-4 pt-8">
          <p className="k-eyebrow">اكتشف</p>
          <div className="mt-1 flex flex-wrap items-end justify-between gap-4">
            <h1 className="font-display text-5xl font-black text-ink-100 sm:text-6xl">المكتبة</h1>
            <label className="relative w-full max-w-xs">
              <Search className="pointer-events-none absolute start-3.5 top-1/2 size-4 -translate-y-1/2 text-ink-400" aria-hidden />
              <input className="field ps-10 pe-10" placeholder="دوّر على لعبة" value={q} onChange={(e) => setQ(e.target.value)} aria-label="دوّر على لعبة" data-testid="library-search" />
              {q && (
                <button type="button" onClick={() => setQ('')} className="absolute end-2 top-1/2 grid size-7 -translate-y-1/2 place-items-center rounded-lg text-ink-400 hover:bg-white/10" aria-label="امسح">
                  <X className="size-4" />
                </button>
              )}
            </label>
          </div>
          <div className="scrollbar-thin -mx-4 mt-6 flex snap-x gap-3 overflow-x-auto px-4 pb-2 lg:mx-0 lg:grid lg:grid-cols-5 lg:overflow-visible lg:px-0" role="tablist" aria-label="العوالم">
            <WorldTab active={!family} onClick={() => setFamily(null)} title="الكل" blurb={gamesCount(GAME_IDS.length)} color="#ff2d72" ids={[GAME_IDS[0], GAME_IDS[5], GAME_IDS[14]]} testId="family-all" />
            {FAMILY_ORDER.map((f) => (
              <WorldTab key={f} active={family === f} onClick={() => setFamily(family === f ? null : f)} title={FAMILIES[f].name} blurb={FAMILIES[f].blurb} color={FAMILIES[f].color} ids={gamesOf(f).slice(0, 3)} testId={`family-${f}`} />
            ))}
          </div>
        </div>
      </section>

      {/* collections: pick by the night you are having */}
      <section className="mt-6" aria-label="مجموعات">
        <p className="k-eyebrow mb-3">شو جو الليلة؟</p>
        <div className="scrollbar-thin -mx-4 flex gap-3 overflow-x-auto px-4 pb-2">
          {COLLECTIONS.map((c) => {
            const on = collection?.id === c.id;
            return (
              <button
                key={c.id}
                type="button"
                aria-pressed={on}
                onClick={() => setCollection(on ? null : c.id)}
                data-testid={`collection-${c.id}`}
                className={cx('press flex shrink-0 items-center gap-3 rounded-2xl border px-4 py-3 text-start transition', on ? 'border-transparent pill-on' : 'border-white/10 bg-white/[0.05] hover:border-white/20')}
              >
                <span className="text-2xl" aria-hidden>{c.emoji}</span>
                <span>
                  <span className="block font-display text-sm font-bold">{c.name}</span>
                  <span className={cx('text-xs', on ? 'text-[#fff]/85' : 'text-ink-400')}>
                    {c.blurb} · {gamesCount(c.ids.length)}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {browsing && (
        <>
          {!!popular.length && (
            <Rail eyebrow="آخر ٣٠ يوم" title="الأكثر لعباً" testId="shelf-popular" className="mt-6">
              <Scroller>
                {popular.map((id) => <GameCard2 key={id} id={id} badge={`${games[id]?.plays} لعبة`} />)}
              </Scroller>
            </Rail>
          )}
          <Rail eyebrow="وصلت جديد" title="جديدة عالخبصة" testId="shelf-new">
            <Scroller>
              {GAME_IDS.filter((id) => isNew(id) && on(id)).map((id) => <GameCard2 key={id} id={id} badge="جديدة" />)}
            </Scroller>
          </Rail>
          {!!favs.length && !!recommended.length && (
            <Rail eyebrow="على ذوقك" title="ممكن تعجبك" testId="shelf-recommended">
              <Scroller>
                {recommended.map((id) => <GameCard2 key={id} id={id} />)}
              </Scroller>
            </Rail>
          )}
        </>
      )}

      <section className="mt-12" aria-label="الألعاب">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <h2 className="font-display text-3xl font-extrabold text-ink-100">{collection ? `${collection.emoji} ${collection.name}` : family ? FAMILIES[family].name : needle ? `نتائج «${needle}»` : 'كل العوالم'}</h2>
          <span className="text-sm text-ink-400">{gamesCount(list.length)}</span>
        </div>
        <div className="scrollbar-thin mb-6 flex gap-2 overflow-x-auto pb-1">
          {[null, ...tags].map((t) => (
            <button key={t ?? 'all'} onClick={() => setTag(t === tag ? null : t)} className={cx('chip shrink-0 px-4 py-2 text-sm transition', (t ?? null) === tag ? 'pill-on border-transparent' : 'hover:border-white/20')}>
              {t ?? 'كل الأنواع'}
            </button>
          ))}
        </div>
        {list.length ? (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
            {list.map((id, i) => (
              <div key={id} className="animate-rise" style={{ animationDelay: `${Math.min(i, 10) * 40}ms` }}>
                <GameCard2 id={id} fluid testId={`game-card-${id}`} badge={isNew(id) ? 'جديدة' : games[id]?.featured ? 'مميزة' : undefined} off={!on(id)} />
              </div>
            ))}
          </div>
        ) : (
          <div className="card flex flex-col items-center gap-2 p-10 text-center">
            <Mascot mood="think" className="size-24" />
            <p className="font-display text-xl font-bold">ما لقينا لعبة هيك</p>
            <p className="text-sm text-ink-300">جرّب كلمة ثانية أو شيل الفلتر.</p>
          </div>
        )}
      </section>
    </div>
  );
}

function WorldTab({ active, onClick, title, blurb, color, ids, testId }: { active: boolean; onClick: () => void; title: string; blurb: string; color: string; ids: GameId[]; testId: string }) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      onClick={onClick}
      data-testid={testId}
      className={cx('card press relative flex min-h-28 w-44 shrink-0 snap-start flex-col lg:w-auto justify-end overflow-hidden p-4 text-start transition', active ? 'ring-2 ring-volt-400 ring-offset-2 ring-offset-ink-950' : 'opacity-85 hover:opacity-100')}
      style={{ backgroundImage: `radial-gradient(100% 110% at 100% 0%, color-mix(in srgb, ${color} ${active ? 60 : 38}%, transparent), transparent 72%)` }}
    >
      <span className="absolute end-2 top-1 flex -space-x-4 rtl:space-x-reverse" aria-hidden>
        {ids.map((id) => (
          <Mascot key={id} game={id} className="size-12" />
        ))}
      </span>
      <span className="relative font-display text-lg font-extrabold text-ink-100">{title}</span>
      <span className="relative line-clamp-1 text-xs text-ink-300">{blurb}</span>
    </button>
  );
}
