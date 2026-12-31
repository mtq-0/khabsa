import { useEffect, useMemo, useState } from 'react';
import { GAME_IDS, GAMES, type GameId } from '../../shared/games.ts';
import { PARTY_GAME_IDS } from '../../shared/partyGames.ts';
import { GameTile, WALL } from '../components/GameTile.tsx';
import { PageTitle, cx } from '../components/ui.tsx';
import { api } from '../lib/api.ts';

export default function GamesPage() {
  const [enabled, setEnabled] = useState<Record<string, boolean>>({});
  const [tag, setTag] = useState<string | null>(null);
  useEffect(() => {
    api<{ games: { id: GameId; enabled: boolean }[] }>('/api/platform')
      .then((d) => setEnabled(Object.fromEntries(d.games.map((g) => [g.id, g.enabled]))))
      .catch(() => {});
  }, []);
  const tags = useMemo(() => Array.from(new Set(GAME_IDS.flatMap((id) => GAMES[id].tags))), []);
  const list = GAME_IDS.filter((id) => !tag || GAMES[id].tags.includes(tag));
  return (
    <div>
      <PageTitle title="مكتبة الألعاب" emoji="🎮" subtitle="ثماني عشرة لعبة جماعية... اختار خبصتك" />
      <div className="scrollbar-thin mb-6 flex gap-2 overflow-x-auto pb-1">
        <button onClick={() => setTag(null)} className={cx('chip shrink-0 px-4 py-2 text-sm', !tag && 'bg-[#ffc42e]! text-[#1d1518]!')}>
          الكل
        </button>
        {tags.map((t) => (
          <button key={t} onClick={() => setTag(t)} className={cx('chip shrink-0 px-4 py-2 text-sm', tag === t && 'bg-[#ffc42e]! text-[#1d1518]!')}>
            {t}
          </button>
        ))}
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-12">
        {list.map((id, i) => (
          <GameTile key={id} id={id} tags off={enabled[id] === false} badge={(PARTY_GAME_IDS as readonly string[]).includes(id) ? 'جديدة' : undefined} className={list.length === GAME_IDS.length ? WALL[i] : 'lg:col-span-6'} />
        ))}
      </div>
    </div>
  );
}
