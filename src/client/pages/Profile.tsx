import { useEffect, useState } from 'react';
import { PALETTE, rgba } from '../design/tokens.ts';
import { Link, useParams } from 'react-router';
import { Ban, UserCheck, UserPlus, UserX, Flag } from 'lucide-react';
import { GAMES, isGameId } from '../../shared/games.ts';
import { rankForLevel, xpForLevel, type PublicUser } from '../../shared/protocol.ts';
import { api, errorText } from '../lib/api.ts';
import { useSession } from '../lib/session.ts';
import { Mascot } from '../art/index.tsx';
import { Bust, Button, EmptyState, Skeleton, avatarTones, toast } from '../components/ui.tsx';

interface ProfileData {
  user: PublicUser & { favoriteGames: string[]; createdAt: string };
  relation: 'none' | 'self' | 'friends' | 'incoming' | 'outgoing' | 'blocked';
  stats: {
    games: number;
    wins: number;
    losses: number;
    total_score: number;
    perGame: { game_id: string; games: number; wins: number; best: number }[];
    history: { match_id: string; game_id: string; score: number; place: number; won: boolean; xp_awarded: number; ended_at: string; player_count: number }[];
    achievements: { achievement_id: string; unlocked_at: string }[];
  };
}

export default function ProfilePage() {
  const { username = '' } = useParams();
  const me = useSession((s) => s.user);
  const [data, setData] = useState<ProfileData | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const load = () =>
    api<ProfileData>(`/api/users/${encodeURIComponent(username)}`)
      .then(setData)
      .catch((e) => setErr(errorText(e)));
  useEffect(() => {
    setData(null);
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [username]);

  if (err) return <EmptyState emoji="🤷" title={err} action={<Link to="/" className="text-volt-300">الرئيسية</Link>} />;
  if (!data) return <Skeleton className="h-64" />;
  const u = data.user;
  const rank = rankForLevel(u.level);
  const cur = xpForLevel(u.level);
  const next = xpForLevel(u.level + 1);
  const pct = ((u.xp - cur) / (next - cur)) * 100;
  const tones = avatarTones(u.avatar);
  const winRate = data.stats.games ? Math.round((data.stats.wins / data.stats.games) * 100) : 0;

  const relAction = async (fn: () => Promise<unknown>, msg: string) => {
    try {
      await fn();
      toast.success(msg);
      void load();
    } catch (e) {
      toast.error(errorText(e));
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <div className="card relative overflow-hidden">
        <div className="relative flex flex-wrap items-end gap-x-6 gap-y-3 pb-5 sm:pe-6 sm:pb-0">
          <div className="relative flex h-52 w-full items-end justify-center overflow-hidden sm:w-60" style={{ background: tones.from }}>
            <span className="absolute -bottom-24 size-64 rounded-full" style={{ background: tones.to }} aria-hidden />
            <Bust avatar={u.avatar} url={u.avatarUrl} size={190} className="relative" />
          </div>
          <div className="min-w-0 flex-1 self-center px-6 sm:px-0">
            <h1 className="font-display text-5xl leading-tight">{u.displayName}</h1>
            <p className="text-sm text-ink-400" dir="ltr">
              @{u.username}
            </p>
            <p className="mt-2 text-sm">
              {rank.emoji} {rank.name} · المستوى <b>{u.level}</b>
            </p>
            <div className="mt-2 h-4 max-w-xs overflow-hidden rounded-full bg-white/10">
              <div className="h-full rounded-full bg-grad-cyan shadow-[0_0_12px_rgb(34_211_238/0.6)]" style={{ width: `${pct}%` }} />
            </div>
            <p className="mt-1 text-xs text-ink-400">
              <bdi dir="ltr">{u.xp} / {next} XP</bdi>
            </p>
          </div>
          {me && !me.isGuest && data.relation !== 'self' && !u.isGuest && (
            <div className="flex flex-wrap gap-2">
              {data.relation === 'none' && (
                <Button icon={<UserPlus className="size-4" />} onClick={() => relAction(() => api('/api/friends/request', { body: { userId: u.id } }), 'انبعت طلب الصداقة')}>
                  أضف صديق
                </Button>
              )}
              {data.relation === 'incoming' && (
                <Button icon={<UserCheck className="size-4" />} onClick={() => relAction(() => api('/api/friends/respond', { body: { userId: u.id, accept: true } }), 'صرتوا أصحاب!')}>
                  اقبل الطلب
                </Button>
              )}
              {data.relation === 'outgoing' && <span className="chip">الطلب مبعوث</span>}
              {data.relation === 'friends' && (
                <Button variant="secondary" icon={<UserX className="size-4" />} onClick={() => relAction(() => api(`/api/friends/${u.id}`, { method: 'DELETE' }), 'انحذف من الأصحاب')}>
                  احذف
                </Button>
              )}
              {data.relation === 'blocked' ? (
                <Button variant="secondary" onClick={() => relAction(() => api(`/api/blocks/${u.id}`, { method: 'DELETE' }), 'انفك الحظر')}>
                  فك الحظر
                </Button>
              ) : (
                <Button variant="ghost" icon={<Ban className="size-4" />} onClick={() => confirm('حظر هاللاعب؟') && relAction(() => api('/api/blocks', { body: { userId: u.id } }), 'انحظر')}>
                  حظر
                </Button>
              )}
              <Button variant="ghost" icon={<Flag className="size-4" />} onClick={() => relAction(() => api('/api/reports', { body: { targetUserId: u.id, reason: 'abuse', details: 'بلاغ من صفحة البروفايل' } }), 'وصل البلاغ')}>
                بلاغ
              </Button>
            </div>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          [PALETTE.purple, 'ألعاب', data.stats.games, 'text-brand-300'],
          [PALETTE.green, 'فوز', data.stats.wins, 'text-lime-300'],
          [PALETTE.pink, 'خسارة', data.stats.losses, 'text-zing-300'],
          [PALETTE.cyan, 'نسبة الفوز', `${winRate}%`, 'text-volt-300'],
        ].map(([c, l, v, tc]) => (
          <div key={String(l)} className="card relative overflow-hidden px-5 py-4" style={{ backgroundImage: `radial-gradient(100% 120% at 100% 0%, ${rgba(String(c), 0.3)}, transparent 70%)` }}>
            <p className={`font-display text-5xl leading-none ${tc}`}>{v}</p>
            <p className="font-bold text-ink-200">{l}</p>
          </div>
        ))}
      </div>

      <div className="grid gap-5 md:grid-cols-2">
        <div className="card p-5">
          <h2 className="mb-3 font-bold">حسب اللعبة</h2>
          {data.stats.perGame.length ? (
            <ul className="space-y-2 text-sm">
              {data.stats.perGame.map((g) => (
                <li key={g.game_id} className="flex items-center gap-2 rounded-xl bg-white/5 px-3 py-2">
                  <Mascot game={isGameId(g.game_id) ? g.game_id : null} className="size-9 shrink-0" />
                  <span className="flex-1 truncate">{isGameId(g.game_id) ? GAMES[g.game_id].name : g.game_id}</span>
                  <span className="text-ink-400">
                    <bdi dir="ltr">{g.wins}/{g.games}</bdi> فوز
                  </span>
                  <span className="text-volt-300">أعلى {g.best}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-ink-400">لسا ما لعب.</p>
          )}
          {!!u.favoriteGames.length && (
            <p className="mt-4 text-sm text-ink-300">
              ألعابه المفضلة: {u.favoriteGames.filter(isGameId).map((g) => GAMES[g].emoji + ' ' + GAMES[g].name).join('، ')}
            </p>
          )}
        </div>
        <div className="card p-5">
          <h2 className="mb-3 font-bold">آخر الألعاب</h2>
          {data.stats.history.length ? (
            <ul className="space-y-2 text-sm">
              {data.stats.history.map((h) => (
                <li key={h.match_id} className="flex items-center gap-2 rounded-xl bg-white/5 px-3 py-2">
                  <span>{h.won ? '🏆' : `#${h.place}`}</span>
                  <span className="flex-1 truncate">{isGameId(h.game_id) ? GAMES[h.game_id].name : h.game_id}</span>
                  <span className="text-ink-400">{h.score} نقطة</span>
                  <span className="text-lime-300">+{h.xp_awarded}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-ink-400">ما في سجل لسا.</p>
          )}
        </div>
      </div>
      <p className="text-center text-sm text-ink-400">
        {data.stats.achievements.length} إنجاز ·{' '}
        <Link className="text-volt-300" to="/me?tab=achievements">
          كل الإنجازات
        </Link>
      </p>
    </div>
  );
}
