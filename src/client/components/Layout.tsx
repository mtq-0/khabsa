import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router';
import { Award, Crown, Gamepad2, Home, Trophy, Users, Settings, Shield, LogIn, WifiOff, RefreshCw, PlusCircle, Zap, type LucideIcon } from 'lucide-react';
import { GAMES } from '../../shared/games.ts';
import type { InviteView } from '../../shared/protocol.ts';
import { useSession } from '../lib/session.ts';
import { api } from '../lib/api.ts';
import { PAGES } from '../lib/mode.ts';
import { getSocket, reconnectSocket, useConnection } from '../lib/socket.ts';
import { Avatar, Button, cx, toast, Toaster } from './ui.tsx';
import { AppMark, Skyline, Wordmark2 } from '../ui2/brand.tsx';
import { TmdbNotice } from './TmdbNotice.tsx';
import { FxLayer, setReducedMotion } from '../fx/visual.tsx';
import { AudioToggles, ThemeToggle, useAudioRuntime } from '../fx/audioUi.tsx';

const NAV: { to: string; label: string; icon: LucideIcon; end?: boolean }[] = PAGES
  ? [
      { to: '/', label: 'الرئيسية', icon: Home, end: true },
      { to: '/games', label: 'الألعاب', icon: Gamepad2 },
      { to: '/create', label: 'غرفة جديدة', icon: PlusCircle },
      { to: '/join', label: 'ادخل غرفة', icon: LogIn },
    ]
  : [
      { to: '/', label: 'الرئيسية', icon: Home, end: true },
      { to: '/games', label: 'الألعاب', icon: Gamepad2 },
      { to: '/friends', label: 'الأصحاب', icon: Users },
      { to: '/leaderboard', label: 'المتصدرين', icon: Trophy },
    ];
/** the phone dock: two sections, the play key, two sections */
const DOCK: { to: string; label: string; icon: LucideIcon; end?: boolean; play?: boolean }[] = [
  { to: '/', label: 'الرئيسية', icon: Home, end: true },
  { to: '/games', label: 'الألعاب', icon: Gamepad2 },
  { to: PAGES ? '/create' : '/play', label: 'العب', icon: Zap, play: true },
  PAGES ? { to: '/join', label: 'ادخل', icon: LogIn } : { to: '/friends', label: 'الأصحاب', icon: Users },
  { to: '/settings', label: 'حسابي', icon: Settings },
];

export function Layout() {
  const user = useSession((s) => s.user);
  const loc = useLocation();
  const inRoom = loc.pathname.startsWith('/r/');
  const settings = user?.settings;

  useEffect(() => {
    document.documentElement.classList.toggle('reduce-motion', !!settings?.reducedMotion);
    setReducedMotion(!!settings?.reducedMotion);
  }, [settings?.reducedMotion]);

  // sound effects for every press, and their setting
  useAudioRuntime();

  // connect realtime once a session exists
  useEffect(() => {
    if (user) getSocket();
  }, [user]);

  return (
    <div className="flex min-h-dvh flex-col overflow-x-clip">
      <Toaster />
      <FxLayer />
      <InviteListener />
      {/* KHABSA 2.0 app bar: a floating glass bar with the app mark, the sections and your player chip */}
      <header className={cx('sticky top-0 z-40 px-3 pt-3', inRoom && 'hidden md:block')}>
        <div className="glass-bar mx-auto flex h-16 max-w-7xl items-center gap-2 rounded-[1.4rem] px-3 shadow-[inset_0_1px_0_rgb(255_255_255/0.08),0_18px_40px_-20px_rgb(0_0_0/0.9)] sm:gap-4">
          <Link to="/" className="flex shrink-0 items-center gap-2.5" aria-label="خبصة KHABSA">
            <AppMark className="size-10 text-lg" />
            <span className="hidden font-display text-xl font-black text-ink-100 sm:inline">خبصة</span>
          </Link>
          <nav className="hidden items-center gap-1 md:flex" aria-label="التنقل الرئيسي">
            {[...NAV, ...(PAGES ? [] : [{ to: '/achievements', label: 'الإنجازات', icon: Award }])].map((n) => (
              <NavLink key={n.to} to={n.to} end={'end' in n ? n.end : false} className={({ isActive }) => cx('flex items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-bold transition duration-200', isActive ? 'pill-on' : 'text-ink-300 hover:bg-white/[0.07] hover:text-ink-100')}>
                <n.icon className="size-4" aria-hidden />
                {n.label}
              </NavLink>
            ))}
          </nav>
          <div className="ms-auto flex items-center gap-1 sm:gap-2">
            {!PAGES && (
              <Link to="/plus" className="hidden items-center gap-1.5 rounded-xl bg-grad-gold px-3 py-1.5 text-xs font-black text-onaccent shadow-[inset_0_1px_0_rgb(255_255_255/0.5),0_3px_0_#a36d00] lg:flex" data-testid="nav-plus">
                <Crown className="size-3.5" aria-hidden /> PLUS
              </Link>
            )}
            {!inRoom && <AudioToggles />}
            {!inRoom && <ThemeToggle />}
            {!PAGES && <OnlineBadge />}
            {user?.role === 'admin' && (
              <Link to="/admin" className="rounded-xl p-2 text-ink-300 hover:bg-white/10" aria-label="لوحة الإدارة">
                <Shield className="size-5" />
              </Link>
            )}
            {user ? (
              <>
                <Link to="/settings" className="hidden rounded-xl p-2 text-ink-300 hover:bg-white/10 sm:block" aria-label="الإعدادات">
                  <Settings className="size-5" />
                </Link>
                <Link to={user.isGuest ? '/settings' : `/u/${user.username}`} className="flex items-center gap-2 rounded-2xl border border-white/[0.1] bg-white/[0.06] py-1 ps-1 transition hover:border-white/20 hover:bg-white/10 pe-1 min-[400px]:pe-3">
                  <Avatar avatar={user.avatar} url={user.avatarUrl} size={34} />
                  <span className="hidden min-w-0 flex-col leading-tight min-[400px]:flex">
                    <span className="max-w-24 truncate text-sm font-bold">{user.displayName}</span>
                    <span className="text-[10px] font-semibold text-volt-300">مستوى {user.level}</span>
                  </span>
                </Link>
              </>
            ) : PAGES ? null : (
              <Link to="/login" className="k-btn k-btn-glass h-10 px-4 text-sm">
                <LogIn className="size-4" aria-hidden /> دخول
              </Link>
            )}
          </div>
        </div>
      </header>
      <ConnectionBanner />
      <main className={cx('mx-auto w-full max-w-7xl flex-1 px-4', inRoom ? 'py-2 md:py-4' : 'py-6 pb-36 md:pb-10')}>
        {/* one short entrance per page (keyed by the path, so a room never replays it mid-game) */}
        <div key={loc.pathname.startsWith('/admin') ? '/admin' : loc.pathname} className="page-in">
          <Outlet />
        </div>
      </main>
      {!inRoom && (
        // phones: the dock, with the raised play key in the middle
        <nav className="k-dock fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-40 grid grid-cols-5 items-end rounded-[1.75rem] border border-white/10 px-1 pb-1.5 md:hidden" aria-label="التنقل السفلي">
          {DOCK.map((n) =>
            n.play ? (
              <NavLink key={n.to} to={n.to} className="flex flex-col items-center gap-1 pb-0.5 text-[11px] font-bold text-ink-100" aria-label={n.label}>
                <span className="k-btn -mt-7 size-16 rounded-[1.4rem]">
                  <n.icon className="size-7" aria-hidden />
                </span>
                {n.label}
              </NavLink>
            ) : (
              <NavLink key={n.to} to={n.to} end={n.end} className={({ isActive }) => cx('group flex min-h-14 flex-col items-center justify-center gap-0.5 pt-2 text-[11px] font-bold transition-colors', isActive ? 'nav-on text-ink-100' : 'text-ink-400')}>
                <span className="grid h-8 w-11 place-items-center rounded-xl transition duration-200 group-[.nav-on]:bg-white/10 group-[.nav-on]:text-volt-300">
                  <n.icon className="size-5" aria-hidden />
                </span>
                {n.label}
              </NavLink>
            ),
          )}
        </nav>
      )}
      {!inRoom && (
        <footer className="relative mt-20 hidden overflow-hidden border-t border-white/[0.06] pt-14 pb-10 text-center text-sm text-ink-400 md:block">
          <Skyline className="pointer-events-none absolute inset-x-0 top-0 h-24 w-full -scale-y-100 opacity-30" />
          <div className="relative flex flex-col items-center gap-3">
            <Wordmark2 size={2.4} />
            <p className="font-display text-lg font-bold text-ink-200">اللعب بلّش... <span className="text-gradient">والخبصة علينا!</span></p>
            <nav className="flex flex-wrap justify-center gap-x-5 gap-y-1 text-ink-300" aria-label="روابط">
              <Link to="/games" className="hover:text-ink-100">الألعاب</Link>
              {!PAGES && <Link to="/leaderboard" className="hover:text-ink-100">المتصدرين</Link>}
              {!PAGES && <Link to="/plus" className="hover:text-ink-100">PLUS</Link>}
              <Link to="/settings" className="hover:text-ink-100">الإعدادات</Link>
            </nav>
            <p>© {new Date().getFullYear()} خبصة KHABSA{PAGES && ' · نسخة GitHub (بدون سيرفر)'}</p>
            <TmdbCredit />
            <p className="text-xs text-ink-400" dir="ltr">
              Picture artwork: <a className="underline" href="https://github.com/jdecked/twemoji" target="_blank" rel="noopener noreferrer">Twemoji</a> by Twitter/X and contributors, CC-BY 4.0
            </p>
          </div>
        </footer>
      )}
    </div>
  );
}

function OnlineBadge() {
  const [n, setN] = useState<number | null>(null);
  useEffect(() => {
    let alive = true;
    const load = () =>
      api<{ online?: { online: number } }>('/api/platform')
        .then((d) => alive && setN(d.online?.online ?? 0))
        .catch(() => {});
    void load();
    const t = setInterval(load, 30_000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, []);
  if (n == null) return null;
  return (
    <span className="chip hidden sm:inline-flex" title="لاعبين متصلين الآن">
      <span className="size-2 rounded-full bg-lime-400 shadow-[0_0_8px_rgb(62_224_143/0.9)]" />
      {n} أونلاين
    </span>
  );
}

/** Shows realtime connection problems without blaming the room. */
function ConnectionBanner() {
  const { status, attempts } = useConnection();
  const user = useSession((s) => s.user);
  const load = useSession((s) => s.load);
  if (!user || status === 'connected' || status === 'idle' || status === 'connecting') return null;
  // Pages edition: link problems are shown inside the room, there is no global server
  if (PAGES && status !== 'offline') return null;
  if (status === 'auth-failed')
    return (
      <div className="flex items-center justify-center gap-3 border-b border-sun-400/20 bg-sun-400/10 px-4 py-2 text-sm text-sun-300" role="alert">
        جلستك انتهت أو ما قدرنا نتحقق منها.
        <Button size="sm" variant="secondary" onClick={() => void load().then(() => reconnectSocket())}>
          حاول مرة ثانية
        </Button>
      </div>
    );
  return (
    <div className={cx('flex items-center justify-center gap-3 px-4 py-2 text-sm', status === 'offline' ? 'bg-zing-500/15 text-zing-300' : 'bg-sun-400/10 text-sun-300')} role="alert">
      <WifiOff className="size-4" />
      {status === 'offline' ? 'انقطع الاتصال بالخادم. تأكد من الإنترنت.' : `انقطع الاتصال، عم نحاول نرجع... (${attempts})`}
      <Button size="sm" variant="secondary" icon={<RefreshCw className="size-3.5" />} onClick={reconnectSocket}>
        إعادة الاتصال
      </Button>
    </div>
  );
}

function InviteListener() {
  const user = useSession((s) => s.user);
  const nav = useNavigate();
  const [invite, setInvite] = useState<InviteView | null>(null);
  useEffect(() => {
    if (!user) return;
    const s = getSocket();
    const onInvite = (i: InviteView) => {
      setInvite(i);
      toast.info(`${i.from.displayName} عزمك على ${GAMES[i.gameId].name}`);
    };
    s.on('invite:new', onInvite);
    return () => {
      s.off('invite:new', onInvite);
    };
  }, [user]);
  if (!invite) return null;
  return (
    <div className="fixed inset-x-3 bottom-24 z-50 mx-auto max-w-sm animate-rise md:bottom-6">
      <div className="card flex items-center gap-3 p-4">
        <Avatar avatar={invite.from.avatar} url={invite.from.avatarUrl} size={44} />
        <div className="min-w-0 flex-1">
          <p className="text-sm">
            <b>{invite.from.displayName}</b> عزمك على {GAMES[invite.gameId].emoji}
          </p>
          <p className="truncate text-xs text-ink-300">{invite.roomName}</p>
        </div>
        <Button
          size="sm"
          onClick={async () => {
            await api(`/api/invites/${invite.id}/respond`, { body: { accept: true } }).catch(() => {});
            setInvite(null);
            nav(`/r/${invite.roomCode}`);
          }}
        >
          ادخل
        </Button>
        <Button size="sm" variant="ghost" onClick={() => setInvite(null)}>
          لاحقاً
        </Button>
      </div>
    </div>
  );
}

/** Shown when the server has TMDB posters enabled (attribution required by TMDB). */
export function TmdbCredit() {
  const [on, setOn] = useState(false);
  useEffect(() => {
    api<{ tmdb?: boolean }>('/api/platform')
      .then((d) => setOn(!!d.tmdb))
      .catch(() => {});
  }, []);
  return on ? (
    <div className="mt-2">
      <TmdbNotice />
    </div>
  ) : null;
}
