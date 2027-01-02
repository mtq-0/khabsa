import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { BarChart3, Crown, History, Medal, Settings, UserPlus } from 'lucide-react';
import { GAMES, isGameId, type GameId } from '../../shared/games.ts';
import { rankForLevel, xpForLevel } from '../../shared/protocol.ts';
import { RequireSession } from '../components/GuestGate.tsx';
import { CountUp } from '../components/motion.tsx';
import { GameArt, Skeleton, cx } from '../components/ui.tsx';
import { ReactiveAvatar } from '../components/ReactiveAvatar.tsx';
import { GAME_THEME } from '../design/tokens.ts';
import { api } from '../lib/api.ts';
import { useSession } from '../lib/session.ts';
import { Atmosphere } from '../ui2/brand.tsx';
import { HubTabs } from '../ui2/hub.tsx';
import AchievementsPage from './Achievements.tsx';

interface Stats {
  games: number;
  wins: number;
  losses: number;
  total_score: number;
  perGame: { game_id: string; games: number; wins: number; best: number }[];
  history: { match_id: string; game_id: string; score: number; place: number; won: boolean; xp_awarded: number; ended_at: string | null; player_count: number }[];
  achievements: { achievement_id: string }[];
}

export default function MePage() {
  return (
    <RequireSession title="أنا">
      <Me />
    </RequireSession>
  );
}

/** أنا: your player card (living character, level, rank, XP to the next level) and your stats, achievements and history. */
function Me() {
  const user = useSession((s) => s.user)!;
  const [stats, setStats] = useState<Stats | null>(null);
  useEffect(() => {
    api<Stats>('/api/me/stats').then(setStats).catch(() => setStats(null));
  }, [user.id]);
  const rank = rankForLevel(user.level);
  const cur = xpForLevel(user.level);
  const next = xpForLevel(user.level + 1);
  const pct = Math.max(0, Math.min(100, ((user.xp - cur) / Math.max(1, next - cur)) * 100));
  const winRate = stats && stats.games ? Math.round((stats.wins / stats.games) * 100) : 0;

  return (
    <div className="-mt-6">
      {/* the player card */}
      <section className="relative mx-[calc(50%-50vw)] overflow-hidden pb-8" data-testid="me-card">
        <Atmosphere skyline={false} />
        <div className="relative mx-auto flex max-w-7xl flex-wrap items-end gap-6 px-4 pt-10">
          <span className="relative">
            <span className="absolute inset-0 -z-10 rounded-full bg-brand-500/40 blur-2xl" aria-hidden />
            <ReactiveAvatar avatar={user.avatar} url={user.avatarUrl} playerId={user.id} size={128} name={user.displayName} />
          </span>
          <div className="min-w-0 flex-1">
            <p className="k-eyebrow">
              {rank.emoji} {rank.name}
            </p>
            <h1 className="mt-1 truncate font-display text-5xl font-black text-ink-100 sm:text-6xl">{user.displayName}</h1>
            {!user.isGuest && <p className="text-sm text-ink-400" dir="ltr">@{user.username}</p>}
            <div className="mt-4 max-w-md">
              <div className="flex justify-between text-xs font-bold text-ink-300">
                <span>المستوى {user.level}</span>
                <span>
                  <bdi dir="ltr">{user.xp - cur}/{next - cur}</bdi> XP للمستوى {user.level + 1}
                </span>
              </div>
              <div className="mt-1.5 h-3 overflow-hidden rounded-full bg-white/10" role="progressbar" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100}>
                <div className="h-full rounded-full bg-grad-brand shadow-[0_0_14px_rgb(255_45_114/0.7)]" style={{ width: `${pct}%` }} />
              </div>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {user.isGuest ? (
              <Link to="/register" className="k-btn k-btn-signal h-11 px-5 text-sm">
                <UserPlus className="size-4" aria-hidden /> احفظ حسابك
              </Link>
            ) : (
              <Link to="/plus" className="k-btn k-btn-gold h-11 px-5 text-sm">
                <Crown className="size-4" aria-hidden /> PLUS
              </Link>
            )}
            <Link to="/me/settings" className="k-btn k-btn-glass h-11 px-5 text-sm" data-testid="me-settings">
              <Settings className="size-4" aria-hidden /> الإعدادات
            </Link>
          </div>
        </div>
      </section>

      <HubTabs
        testId="me-hub"
        tabs={[
          {
            id: 'stats',
            label: 'أرقامي',
            icon: <BarChart3 className="size-4" aria-hidden />,
            content: !stats ? (
              <Skeleton className="h-64" />
            ) : (
              <div className="space-y-6">
                <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                  {[
                    ['ألعاب', stats.games, 'text-brand-300'],
                    ['فوز', stats.wins, 'text-lime-300'],
                    ['نسبة الفوز', winRate, 'text-volt-300', '%'],
                    ['مجموع النقاط', stats.total_score, 'text-gold-300'],
                  ].map(([l, v, c, suf]) => (
                    <div key={String(l)} className="card p-5">
                      <p className={cx('font-display text-5xl font-black leading-none', String(c))}>
                        <CountUp value={Number(v)} />
                        {suf}
                      </p>
                      <p className="mt-2 font-bold text-ink-300">{l}</p>
                    </div>
                  ))}
                </div>
                {stats.perGame.length ? (
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3" data-testid="me-per-game">
                    {[...stats.perGame]
                      .filter((g) => isGameId(g.game_id))
                      .sort((a, b) => b.games - a.games)
                      .map((g) => {
                        const id = g.game_id as GameId;
                        return (
                          <Link key={id} to={`/discover/${id}`} className="card card-hover flex items-center gap-3 p-3">
                            <span className="size-14 shrink-0 overflow-hidden rounded-xl">
                              <GameArt gameId={id} className="size-full" />
                            </span>
                            <span className="min-w-0 flex-1">
                              <span className="block truncate font-bold text-ink-100">{GAMES[id].name}</span>
                              <span className="text-xs text-ink-400">
                                {g.games} لعبة · {g.wins} فوز · أعلى نتيجة {g.best}
                              </span>
                              <span className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-white/10">
                                <span className="block h-full rounded-full" style={{ width: `${(g.wins / Math.max(1, g.games)) * 100}%`, background: GAME_THEME[id].bg }} />
                              </span>
                            </span>
                          </Link>
                        );
                      })}
                  </div>
                ) : (
                  <p className="card p-8 text-center text-ink-300">لسا ما لعبت. ادخل غرفة وارجع شوف أرقامك.</p>
                )}
              </div>
            ),
          },
          { id: 'achievements', label: 'إنجازاتي', icon: <Medal className="size-4" aria-hidden />, badge: stats?.achievements.length, content: <AchievementsPage /> },
          {
            id: 'history',
            label: 'آخر ألعابي',
            icon: <History className="size-4" aria-hidden />,
            content: !stats ? (
              <Skeleton className="h-64" />
            ) : stats.history.length ? (
              <ol className="space-y-2" data-testid="me-history">
                {stats.history
                  .filter((h) => isGameId(h.game_id))
                  .map((h) => {
                    const id = h.game_id as GameId;
                    return (
                      <li key={h.match_id} className="card flex items-center gap-3 p-3">
                        <span className="size-12 shrink-0 overflow-hidden rounded-xl">
                          <GameArt gameId={id} className="size-full" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-bold text-ink-100">{GAMES[id].name}</span>
                          <span className="text-xs text-ink-400">
                            {h.ended_at ? new Date(h.ended_at).toLocaleDateString('ar-JO', { day: 'numeric', month: 'long' }) : '—'} · {h.player_count} لاعبين · {h.score} نقطة
                          </span>
                        </span>
                        <span className={cx('rounded-full px-3 py-1 font-display text-sm font-black', h.won ? 'bg-grad-gold text-onaccent' : 'bg-white/[0.07] text-ink-200')}>{h.won ? 'فزت 👑' : `#${h.place}`}</span>
                        {!!h.xp_awarded && <span className="hidden text-xs font-bold text-volt-300 sm:inline">+{h.xp_awarded} XP</span>}
                      </li>
                    );
                  })}
              </ol>
            ) : (
              <p className="card p-8 text-center text-ink-300">لسا ما في ألعاب بالسجل.</p>
            ),
          },
        ]}
      />
    </div>
  );
}
