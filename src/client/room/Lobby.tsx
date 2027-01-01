import { useEffect, useState } from 'react';
import { Check, Play, Settings2 } from 'lucide-react';
import { GAME_IDS, GAMES, categoryList, isPlusGame, type GameId, type GameSettings, type SettingField } from '../../shared/games.ts';
import type { RoomView } from '../../shared/protocol.ts';
import { api } from '../lib/api.ts';
import { useRoomContext } from '../lib/room.ts';
import { Mascot, WORLD } from '../art/index.tsx';
import { PlayerCards } from './PlayerCards.tsx';
import { Table } from './Table.tsx';
import { Button, Toggle, cx, toast } from '../components/ui.tsx';
import { PAGES } from '../lib/mode.ts';

function useCategories(gameId: GameId) {
  const [cats, setCats] = useState<{ slug: string; name: string; emoji: string; items?: number }[]>([]);
  useEffect(() => {
    let alive = true;
    api<{ categories: typeof cats }>(`/api/categories?game=${gameId}`)
      .then((r) => alive && setCats(r.categories))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [gameId]);
  return cats;
}

function usePacks(gameId: GameId, enabled: boolean) {
  const [packs, setPacks] = useState<{ id: string; name: string; items: number; official: boolean }[]>([]);
  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    api<{ packs: typeof packs }>(`/api/packs?game=${gameId}`)
      .then((r) => alive && setPacks(r.packs))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [gameId, enabled]);
  return packs;
}

function SettingInput({ f, value, onChange, disabled, cats }: { f: SettingField; value: unknown; onChange: (v: unknown) => void; disabled: boolean; cats: { slug: string; name: string; emoji: string }[] }) {
  switch (f.type) {
    case 'number':
      return (
        <label className="block">
          <span className="label flex justify-between">
            {f.label}
            <b className="text-volt-300">
              {String(value)} {f.unit ?? ''}
            </b>
          </span>
          <input type="range" min={f.min} max={f.max} step={f.step ?? 1} value={Number(value)} disabled={disabled} onChange={(e) => onChange(Number(e.target.value))} className="w-full accent-volt-400 disabled:opacity-50" />
        </label>
      );
    case 'boolean':
      return disabled ? (
        <p className="text-sm text-ink-300">
          {f.label}: <b>{value ? 'نعم' : 'لا'}</b>
        </p>
      ) : (
        <Toggle checked={!!value} onChange={onChange} label={f.label} />
      );
    case 'select':
      return (
        <label className="block">
          <span className="label">{f.label}</span>
          <select className="field py-2.5" value={String(value)} disabled={disabled} onChange={(e) => onChange(e.target.value)}>
            {f.options.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </label>
      );
    case 'category':
      return <CategoryPicker label={f.label} value={String(value)} cats={cats} disabled={disabled} onChange={onChange} />;
  }
}

/** Pick one or more categories (or "all"). The value is 'any' or slugs joined by commas. */
function CategoryPicker({ label, value, cats, disabled, onChange }: { label: string; value: string; cats: { slug: string; name: string; emoji: string; items?: number }[]; disabled: boolean; onChange: (v: unknown) => void }) {
  const chosen = categoryList(value).filter((s) => cats.some((c) => c.slug === s) || !cats.length);
  const all = chosen.length === 0;
  const toggle = (slug: string) => {
    const next = chosen.includes(slug) ? chosen.filter((s) => s !== slug) : [...chosen, slug];
    // nothing left, or everything chosen = all categories
    onChange(next.length === 0 || (cats.length > 0 && next.length >= cats.length) ? 'any' : next.join(','));
  };
  if (disabled)
    return (
      <p className="text-sm text-ink-300" data-testid="category-summary">
        {label}:{' '}
        <b>
          {all
            ? '🎲 كل التصنيفات'
            : chosen
                .map((s) => cats.find((c) => c.slug === s))
                .filter(Boolean)
                .map((c) => `${c!.emoji} ${c!.name}`)
                .join('، ')}
        </b>
      </p>
    );
  const chip = 'min-h-9 rounded-xl px-3 py-1.5 text-sm font-semibold transition';
  return (
    <div data-testid="category-picker">
      <span className="label flex justify-between">
        {label}
        <b className="text-volt-300" data-testid="category-count">
          {all ? 'الكل' : `${chosen.length} مختارة`}
        </b>
      </span>
      <div className="flex flex-wrap gap-1.5" role="group" aria-label={label}>
        <button type="button" onClick={() => onChange('any')} aria-pressed={all} data-testid="cat-any" className={cx(chip, all ? 'border-transparent! bg-grad-brand! text-[#fff]! shadow-[0_6px_18px_-8px_rgb(124_58_237/0.8)]' : 'bg-ink-700 text-ink-200 hover:bg-ink-600')}>
          🎲 الكل
        </button>
        {cats.map((c) => {
          const on = chosen.includes(c.slug);
          return (
            <button key={c.slug} type="button" onClick={() => toggle(c.slug)} aria-pressed={on} data-testid={`cat-${c.slug}`} className={cx(chip, on ? 'border-transparent! bg-grad-brand! text-[#fff]! shadow-[0_6px_18px_-8px_rgb(124_58_237/0.8)]' : 'bg-ink-700 text-ink-200 hover:bg-ink-600')}>
              {on && <Check className="me-1 inline size-3.5" aria-hidden />}
              {c.emoji} {c.name}
            </button>
          );
        })}
      </div>
      {!all && <p className="mt-1.5 text-xs text-ink-400">بنخلط بين التصنيفات اللي اخترتها بالتساوي.</p>}
    </div>
  );
}

export function Lobby({ view }: { view: RoomView }) {
  const room = useRoomContext();
  const isHost = view.hostId === view.you;
  const me = view.members.find((m) => m.id === view.you);
  const game = GAMES[view.selectedGame];
  const cats = useCategories(view.selectedGame);
  const packs = usePacks(view.selectedGame, isHost && !PAGES);
  const [starting, setStarting] = useState(false);
  const [draft, setDraft] = useState<GameSettings>(view.settings);
  useEffect(() => setDraft(view.settings), [view.settings, view.selectedGame]);

  const connected = view.members.filter((m) => m.connected);
  const notReady = connected.filter((m) => !m.isHost && !m.ready);
  const enough = connected.length >= game.minPlayers;

  const save = async (next: GameSettings) => {
    setDraft(next);
    const r = await room.act('settings', { settings: next });
    if (!r.ok) toast.error(r.message);
  };
  const packId = view.packId;

  return (
    <div className="space-y-5">
      <Table view={view} />
      <PlayerCards view={view} />

      {isHost && (
        <div className="card p-4">
          <p className="mb-3 font-display text-2xl">غيّر اللعبة</p>
          <div className="scrollbar-thin -mx-1 flex gap-3 overflow-x-auto px-1 pt-1 pb-2">
            {GAME_IDS.map((id) => (
              <button
                key={id}
                onClick={async () => {
                  const r = await room.act('select-game', { gameId: id });
                  if (!r.ok) toast.error(r.message);
                }}
                aria-pressed={view.selectedGame === id}
                className={cx('press relative w-28 shrink-0 overflow-hidden rounded-2xl border border-white/[0.08] bg-ink-900 text-ink-100 shadow-[var(--shadow-raise)] transition-[transform,box-shadow]', view.selectedGame === id ? 'ring-3 ring-volt-400 ring-offset-2 ring-offset-ink-850' : 'hover:-translate-y-1 hover:border-white/20')}
                style={{ backgroundImage: `radial-gradient(90% 80% at 50% 30%, ${WORLD[id].bg}, transparent 75%)` }}
                data-testid={`select-game-${id}`}
              >
                <Mascot game={id} className="still mx-auto mt-1 size-18" />
                {isPlusGame(id) && <span className="absolute end-1.5 top-1.5 rounded-full bg-grad-gold px-1.5 text-[10px] font-bold text-onaccent">PLUS</span>}
                <span className="block truncate border-t border-white/10 bg-ink-900/85 px-1.5 py-1.5 text-center text-xs font-bold">{GAMES[id].name}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="card p-5">
        <p className="mb-4 flex items-center gap-2 font-bold">
          <Settings2 className="size-4" /> الإعدادات {!isHost && <span className="text-xs font-normal text-ink-400">(المضيف بيغيّرها)</span>}
        </p>
        <div className="grid gap-4 sm:grid-cols-2">
          {game.settings.map((f) => (
            <SettingInput key={f.key} f={f} value={draft[f.key] ?? f.default} disabled={!isHost} cats={cats} onChange={(v) => void save({ ...draft, [f.key]: v as never })} />
          ))}
          {isHost && !PAGES && view.selectedGame !== 'outsider-picture' && (
            <label className="block sm:col-span-2">
              <span className="label">حزمة المحتوى</span>
              <select
                className="field py-2.5"
                value={packId ?? ''}
                onChange={async (e) => {
                  const r = await room.act('set-pack', { packId: e.target.value || null });
                  if (r.ok) toast.success('تم اختيار الحزمة');
                  else toast.error(r.message);
                }}
              >
                <option value="">المحتوى الرسمي لخبصة</option>
                {packs.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.official ? '⭐ ' : '✏️ '}
                    {p.name} ({p.items})
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
      </div>

      <div className="glass-bar sticky bottom-2 z-10 flex flex-wrap items-center gap-3 rounded-[var(--radius-card)] p-4 pb-[max(1rem,env(safe-area-inset-bottom))] shadow-[0_8px_30px_-12px_rgb(0_0_0/0.6)] md:bottom-4">
        {!isHost && (
          <Button
            size="lg"
            variant={me?.ready ? 'secondary' : 'volt'}
            className="flex-1"
            onClick={async () => {
              const r = await room.act('ready', { ready: !me?.ready });
              if (!r.ok) toast.error(r.message);
            }}
            data-testid="ready-btn"
          >
            {me?.ready ? 'جاهز ✔ (اكبس للإلغاء)' : 'أنا جاهز!'}
          </Button>
        )}
        {isHost && (
          <>
            <div className="min-w-0 flex-1 text-sm text-ink-300">
              {!enough ? `بدنا ${game.minPlayers} لاعبين متصلين على الأقل (${connected.length} هلأ)` : notReady.length ? `بانتظار: ${notReady.map((m) => m.name).join('، ')}` : 'الكل جاهز!'}
            </div>
            <Button
              size="lg"
              icon={<Play className="size-5" />}
              loading={starting}
              disabled={!enough || notReady.length > 0}
              onClick={async () => {
                setStarting(true);
                const r = await room.act('start');
                setStarting(false);
                if (!r.ok) toast.error(r.message);
              }}
              data-testid="start-game"
            >
              ابدأ اللعبة
            </Button>
          </>
        )}
      </div>
    </div>
  );
}
