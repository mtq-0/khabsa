import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { ArrowLeft, DoorOpen, Gamepad2, Mic, Plus, Radio, ShieldCheck, Smartphone, Sparkles, Ticket, Users, Zap } from 'lucide-react';
import { GAME_IDS, GAMES, type GameId } from '../../shared/games.ts';
import { PARTY_GAME_IDS } from '../../shared/partyGames.ts';
import type { InviteView, PublicUser } from '../../shared/protocol.ts';
import { Mascot } from '../art/index.tsx';
import { FAMILIES, FAMILY_ORDER, gamesCount, gamesOf } from '../components/GameShelf.tsx';
import { Avatar, GameArt, cx } from '../components/ui.tsx';
import { GAME_THEME, gameVars, type GameFamily } from '../design/tokens.ts';
import { api } from '../lib/api.ts';
import { PAGES } from '../lib/mode.ts';
import { useSession } from '../lib/session.ts';
import { Atmosphere, Wordmark2 } from '../ui2/brand.tsx';
import { GameCard2 } from '../ui2/GameCard2.tsx';
import { Key, Rail, Scroller } from '../ui2/kit.tsx';

interface PlatformInfo {
  announcement: string;
  online: { online: number; rooms: number; playing: number };
  games: { id: GameId; enabled: boolean; featured: boolean; plays?: number }[];
}
interface PublicRoom {
  code: string;
  name: string;
  gameId: GameId;
  players: number;
  capacity: number;
  status: 'lobby' | 'playing' | 'results';
  host: { name: string; avatar: string };
}
interface HistoryRow {
  game_id: GameId;
  place: number;
  won: boolean;
  ended_at: string | null;
}
type Friend = PublicUser & { online?: boolean };

const isNew = (id: GameId) => (PARTY_GAME_IDS as readonly string[]).includes(id);
/** the first time something loads fails quietly: every section below only shows real data */
const load = <T,>(path: string, set: (v: T) => void) => api<T>(path).then(set).catch(() => {});

/**
 * الساحة (the play hub): the first destination. It answers "what do I do now?":
 *   1. three ways in: quick match, a new room, a room code (the ticket)
 *   2. what is waiting for you: invitations from friends, live public rooms
 *   3. pick up again: your last games, friends online
 *   4. a taste of the library (worlds, most played); browsing itself lives in اكتشف (/discover)
 * Everything is live data; a section without data is not shown.
 */
export default function HomePage() {
  const nav = useNavigate();
  const user = useSession((s) => s.user);
  const [info, setInfo] = useState<PlatformInfo | null>(null);
  const [rooms, setRooms] = useState<PublicRoom[] | null>(null);
  const [history, setHistory] = useState<HistoryRow[]>([]);
  const [friends, setFriends] = useState<Friend[]>([]);
  const [invites, setInvites] = useState<InviteView[]>([]);
  const [code, setCode] = useState('');

  useEffect(() => {
    void load<PlatformInfo>('/api/platform', setInfo);
    if (PAGES) return;
    void load<{ rooms: PublicRoom[] }>('/api/rooms/public', (d) => setRooms(d.rooms));
    const t = setInterval(() => void load<{ rooms: PublicRoom[] }>('/api/rooms/public', (d) => setRooms(d.rooms)), 20_000);
    return () => clearInterval(t);
  }, []);
  useEffect(() => {
    if (PAGES || !user) return;
    void load<{ history: HistoryRow[] }>('/api/me/stats', (d) => setHistory(d.history ?? []));
    if (!user.isGuest) {
      void load<{ friends: Friend[] }>('/api/friends', (d) => setFriends((d.friends ?? []).filter((f) => f.online)));
      void load<{ invites: InviteView[] }>('/api/invites', (d) => setInvites(d.invites ?? []));
    }
  }, [user]);

  const state = Object.fromEntries((info?.games ?? []).map((g) => [g.id, g]));
  const on = (id: GameId) => state[id]?.enabled !== false;
  const byPlays = [...GAME_IDS].filter(on).sort((a, b) => (state[b]?.plays ?? 0) - (state[a]?.plays ?? 0));
  const featured = GAME_IDS.find((id) => state[id]?.featured && on(id)) ?? byPlays[0] ?? 'outsider-word';
  const fan = [featured, ...byPlays.filter((id) => id !== featured)].slice(0, 3);
  const trending = byPlays.filter((id) => (state[id]?.plays ?? 0) > 0).slice(0, 10);
  const recent = [...new Map(history.map((h) => [h.game_id, h])).values()].filter((h) => (GAME_IDS as readonly string[]).includes(h.game_id)).slice(0, 8);
  const online = info?.online.online;

  return (
    <div className="-mt-6">
      {/* ------------------------------------------------------------ spotlight */}
      <section className="relative mx-[calc(50%-50vw)] overflow-hidden" data-testid="home-hero">
        <Atmosphere />
        {info?.announcement && (
          <p className="relative mx-auto mt-3 w-fit max-w-[92vw] rounded-full border border-gold-400/30 bg-gold-400/10 px-4 py-1.5 text-center text-sm font-semibold text-gold-300 backdrop-blur">{info.announcement}</p>
        )}
        <div className="relative mx-auto grid max-w-7xl grid-cols-1 items-center gap-10 px-4 pt-8 pb-40 sm:pb-48 lg:grid-cols-[1.05fr_1fr] lg:pt-14">
          <div className="min-w-0 animate-rise text-center lg:text-start">
            {!PAGES && (
              <span className="chip mx-auto mb-5 gap-2 border-volt-400/25 bg-volt-400/10 px-3.5 py-1.5 text-sm text-volt-300 lg:mx-0">
                <span className="k-live" aria-hidden /> {online == null ? 'الخبصة شغّالة' : `${online} لاعب أونلاين هلأ`}
              </span>
            )}
            <div className="flex justify-center lg:justify-start">
              <Wordmark2 size={4.2} />
            </div>
            <h1 className="mt-6 font-display text-[2.35rem] leading-[1.15] font-extrabold text-balance text-ink-100 sm:text-6xl">
              الشلّة جاهزة؟ <span className="text-gradient">الخبصة بلّشت.</span>
            </h1>
            <p className="mx-auto mt-4 max-w-xl text-lg text-ink-300 lg:mx-0">{GAME_IDS.length} لعبة ضحك وخداع ورسم وسرعة. غرفة وحدة، رابط واحد، وصوت مع الشلة من أي جهاز.</p>

            {user && !PAGES && <p className="mt-5 font-display text-lg font-bold text-volt-300">يا هلا {user.displayName}، شو بدك تعمل؟</p>}
            <div className="mt-6 flex flex-wrap justify-center gap-4 lg:justify-start">
              <Key size="xl" icon={<Zap className="size-6" aria-hidden />} onClick={() => nav(PAGES ? '/create' : '/play')} data-testid="play-now">
                العب هلأ
              </Key>
              <Key size="xl" tone="glass" icon={<Plus className="size-6" aria-hidden />} onClick={() => nav('/create')} data-testid="create-room">
                اعمل غرفة
              </Key>
            </div>

            {/* the join ticket */}
            <form
              className="relative mx-auto mt-6 flex max-w-md items-stretch overflow-hidden rounded-2xl border border-white/10 bg-ink-900/70 shadow-[inset_0_1px_0_rgb(255_255_255/0.08),var(--shadow-raise)] backdrop-blur-xl transition focus-within:border-volt-400/60 lg:mx-0"
              onSubmit={(e) => {
                e.preventDefault();
                nav(`/join?code=${encodeURIComponent(code)}`);
              }}
            >
              <span className="grid w-14 place-items-center border-e border-dashed border-white/15 text-volt-300" aria-hidden>
                <Ticket className="size-6" />
              </span>
              <input
                className="h-14 min-w-0 flex-1 bg-transparent px-4 text-center font-display text-2xl font-bold tracking-[0.35em] text-ink-100 uppercase outline-none placeholder:font-sans placeholder:text-base placeholder:font-medium placeholder:tracking-normal placeholder:text-ink-500 placeholder:normal-case"
                placeholder="معك رمز غرفة؟"
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                maxLength={6}
                aria-label="رمز الغرفة"
                dir="ltr"
              />
              <button type="submit" className="flex items-center gap-2 bg-volt-400/10 px-5 font-display font-bold text-volt-300 transition hover:bg-volt-400/20">
                <DoorOpen className="size-5" aria-hidden /> ادخل
              </button>
            </form>
          </div>

          {/* the fan: three collectible cards */}
          <div className="relative mx-auto h-[24rem] w-full max-w-md sm:h-[28rem]" aria-label="ألعاب مميزة">
            {fan.map((id, i) => {
              const pos = [
                { transform: 'translate(-50%, 0) rotate(0deg)', zIndex: 3, left: '50%', top: 0 },
                { transform: 'translate(-92%, 38px) rotate(-11deg) scale(0.88)', zIndex: 2, left: '50%', top: 0 },
                { transform: 'translate(-8%, 38px) rotate(11deg) scale(0.88)', zIndex: 1, left: '50%', top: 0 },
              ][i];
              return (
                // the position lives on the outer box, the entrance and the float on inner boxes (so the animations never reset the fan)
                <div key={id} className="absolute" style={pos}>
                  <div className="animate-rise" style={{ animationDelay: `${150 + i * 120}ms` }}>
                    <div className={cx(i === 0 && 'animate-float')}>
                      <GameCard2 id={id} size="lg" badge={i === 0 ? (state[id]?.featured ? 'مميزة' : 'الأكثر لعباً') : isNew(id) ? 'جديدة' : undefined} off={!on(id)} />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* ------------------------------------------------------------ invitations */}
      {!!invites.length && (
        <Rail eyebrow="إلك" title="عزموك" testId="hub-invites" className="mt-2">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {invites.map((i) => (
              <div key={i.id} className="stage flex items-center gap-3 rounded-[var(--radius-card)] p-3" style={gameVars(i.gameId)}>
                <Avatar avatar={i.from.avatar} url={i.from.avatarUrl} size={44} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-bold text-ink-100">{i.from.displayName} عزمك</span>
                  <span className="block truncate text-xs text-ink-300">
                    {GAMES[i.gameId].name} · {i.roomName}
                  </span>
                </span>
                <Key
                  size="sm"
                  tone="signal"
                  onClick={async () => {
                    await api(`/api/invites/${i.id}/respond`, { body: { accept: true } }).catch(() => {});
                    nav(`/r/${i.roomCode}`);
                  }}
                >
                  ادخل
                </Key>
              </div>
            ))}
          </div>
        </Rail>
      )}

      {/* ------------------------------------------------------------ live rooms */}
      {!PAGES && rooms && (
        <Rail eyebrow="مباشر" title="غرف عامة شغّالة" testId="home-live" className="mt-2" action={<Link to="/play" className="text-sm font-bold text-volt-300 hover:underline">كل الغرف</Link>}>
          {rooms.length ? (
            <Scroller>
              {rooms.slice(0, 12).map((r) => (
                <Link key={r.code} to={`/r/${r.code}`} className="card card-hover relative flex w-64 shrink-0 snap-start items-center gap-3 overflow-hidden p-3" style={gameVars(r.gameId)}>
                  <span className="absolute inset-y-0 start-0 w-1.5" style={{ background: GAME_THEME[r.gameId].bg }} aria-hidden />
                  <span className="size-14 shrink-0 overflow-hidden rounded-xl">
                    <GameArt gameId={r.gameId} className="size-full" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-bold text-ink-100">{GAMES[r.gameId].name}</span>
                    <span className="flex items-center gap-1.5 truncate text-xs text-ink-400">
                      <Avatar avatar={r.host.avatar} size={16} /> {r.host.name}
                    </span>
                    <span className="mt-1 flex items-center gap-2 text-xs font-semibold">
                      <span className={cx('flex items-center gap-1', r.status === 'lobby' ? 'text-volt-300' : 'text-sun-300')}>
                        <Radio className="size-3.5" aria-hidden /> {r.status === 'lobby' ? 'بيستنّوا' : 'عم يلعبوا'}
                      </span>
                      <span className="text-ink-300">
                        <bdi dir="ltr">{r.players}/{r.capacity}</bdi>
                      </span>
                    </span>
                  </span>
                </Link>
              ))}
            </Scroller>
          ) : (
            <div className="card flex flex-wrap items-center justify-between gap-4 p-5">
              <p className="text-ink-300">ما في غرف عامة هلأ. افتح وحدة وخلّي الناس ينضمّوا إلك.</p>
              <Key size="sm" tone="signal" onClick={() => nav('/create')}>افتح غرفة</Key>
            </div>
          )}
        </Rail>
      )}

      {/* ------------------------------------------------------------ continue */}
      {!!recent.length && (
        <Rail eyebrow="كمّل من وين وقفت" title="آخر ألعابك" testId="home-recent">
          <Scroller>
            {recent.map((h) => (
              <GameCard2 key={h.game_id} id={h.game_id} badge={h.won ? 'فزت 👑' : `المركز ${h.place}`} off={!on(h.game_id)} />
            ))}
          </Scroller>
        </Rail>
      )}

      {/* ------------------------------------------------------------ friends online */}
      {!!friends.length && (
        <Rail eyebrow="الشلة" title="أصحابك أونلاين" testId="home-friends" action={<Link to="/crew" className="text-sm font-bold text-volt-300 hover:underline">الأصحاب</Link>}>
          <div className="flex flex-wrap gap-3">
            {friends.slice(0, 12).map((f) => (
              <Link key={f.id} to={`/u/${f.username}`} className="card card-hover flex items-center gap-3 py-2 ps-2 pe-4">
                <span className="relative">
                  <Avatar avatar={f.avatar} url={f.avatarUrl} size={40} />
                  <span className="absolute -end-0.5 -bottom-0.5 size-3 rounded-full border-2 border-ink-850 bg-volt-400" aria-label="أونلاين" />
                </span>
                <span className="font-semibold text-ink-100">{f.displayName}</span>
              </Link>
            ))}
          </div>
        </Rail>
      )}

      {/* ------------------------------------------------------------ worlds */}
      <Rail eyebrow="أربع عوالم" title="شو جوّكم الليلة؟" testId="home-worlds">
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {FAMILY_ORDER.map((f) => (
            <WorldPortal key={f} family={f} />
          ))}
        </div>
      </Rail>

      {/* ------------------------------------------------------------ trending / all */}
      {!!trending.length && (
        <Rail eyebrow="آخر ٣٠ يوم" title="الأكثر لعباً" testId="home-trending">
          <Scroller>
            {trending.map((id, i) => (
              <div key={id} className="relative shrink-0 snap-start">
                <span className="absolute -start-2 -top-3 z-10 font-display text-6xl font-black text-ink-100/90 [text-shadow:0_4px_0_rgb(0_0_0/0.5)]" aria-hidden>
                  {i + 1}
                </span>
                <GameCard2 id={id} badge={`${state[id]?.plays} لعبة`} />
              </div>
            ))}
          </Scroller>
        </Rail>
      )}
      <Link
        to="/discover"
        data-testid="hub-discover"
        className="card card-hover group relative mt-14 flex min-h-36 items-center gap-5 overflow-hidden p-6"
        style={{ backgroundImage: 'radial-gradient(70% 140% at 0% 50%, rgb(255 45 114 / 0.35), transparent 70%), radial-gradient(60% 120% at 100% 50%, rgb(123 85 245 / 0.3), transparent 70%)' }}
      >
        <span className="flex -space-x-6 rtl:space-x-reverse" aria-hidden>
          {GAME_IDS.slice(0, 5).map((id) => (
            <Mascot key={id} game={id} className="size-16 transition-transform duration-300 group-hover:-translate-y-1.5 sm:size-20" />
          ))}
        </span>
        <span className="min-w-0 flex-1">
          <span className="k-eyebrow">اكتشف</span>
          <span className="block font-display text-3xl font-black text-ink-100">كل الـ{GAME_IDS.length} لعبة</span>
          <span className="text-ink-300">مجموعات حسب الجو وعدد الشلة ونوع اللعب.</span>
        </span>
        <ArrowLeft className="size-7 shrink-0 text-volt-300 transition-transform group-hover:-translate-x-1" aria-hidden />
      </Link>

      {/* ------------------------------------------------------------ why */}
      <section className="mt-16 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { icon: Mic, t: 'صوت مع الشلة', d: 'دردشة صوتية جوّا الغرفة، والشخصية بتحرّك تمها معك.' },
          { icon: Users, t: 'من ٢ لـ ١٢ لاعب', d: 'رابط واحد، وكل واحد من جهازه.' },
          { icon: ShieldCheck, t: 'ضد الغش', d: 'الأسرار بتوصل لصاحبها بس، والسيرفر هو الحكم.' },
          { icon: Smartphone, t: 'موبايل وكمبيوتر', d: 'بدون تحميل، بتفتح بالمتصفح.' },
        ].map((x) => (
          <div key={x.t} className="card flex gap-3 p-5">
            <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-brand-500/15 text-brand-300">
              <x.icon className="size-5" aria-hidden />
            </span>
            <span>
              <span className="block font-display font-bold text-ink-100">{x.t}</span>
              <span className="text-sm text-ink-300">{x.d}</span>
            </span>
          </div>
        ))}
      </section>
      {PAGES && (
        <p className="mt-8 flex items-center justify-center gap-2 text-center text-sm text-ink-400">
          <Sparkles className="size-4" aria-hidden /> نسخة GitHub: اللي بيعمل الغرفة بيصير هو السيرفر، خلّي صفحته مفتوحة.
        </p>
      )}
    </div>
  );
}

/** a world portal: its colour, three of its mascots rising out of it, the count */
function WorldPortal({ family }: { family: GameFamily }) {
  const f = FAMILIES[family];
  const ids = gamesOf(family);
  return (
    <Link
      to={`/discover?family=${family}`}
      data-testid={`world-${family}`}
      className="card card-hover group relative flex min-h-44 flex-col justify-end overflow-hidden p-4 sm:min-h-52"
      style={{ backgroundImage: `radial-gradient(90% 90% at 50% 0%, color-mix(in srgb, ${f.color} 55%, transparent), transparent 72%)`, borderColor: `color-mix(in srgb, ${f.color} 35%, transparent)` }}
    >
      <span className="absolute inset-x-0 top-2 flex justify-center -space-x-5 rtl:space-x-reverse" aria-hidden>
        {ids.slice(0, 3).map((id, i) => (
          <Mascot key={id} game={id} className={cx('size-20 transition-transform duration-300 group-hover:-translate-y-2 sm:size-24', i === 1 && 'z-10 -mt-2 scale-110')} />
        ))}
      </span>
      <span className="relative font-display text-xl font-extrabold text-ink-100 sm:text-2xl">{f.name}</span>
      <span className="relative text-sm text-ink-300">{f.blurb}</span>
      <span className="relative mt-1 flex items-center gap-1 text-xs font-bold text-ink-400">
        <Gamepad2 className="size-3.5" aria-hidden /> {gamesCount(ids.length)}
      </span>
    </Link>
  );
}
