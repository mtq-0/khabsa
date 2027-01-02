import { useEffect, useState } from 'react';
import { Link, Outlet, useLocation, useNavigate } from 'react-router';
import { Compass, Crown, Home, Users, UserRound, Shield, LogIn, WifiOff, RefreshCw, Zap, type LucideIcon } from 'lucide-react';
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

/**
 * KHABSA 2.0 information architecture: four destinations and one action.
 *   الساحة  /            the play hub (quick match, create, join, invites, live rooms, your last games)
 *   اكتشف   /discover    the library: collections, worlds, search; a game's page is /discover/:id
 *   العب     (action)     quick match (server) or a new room (GitHub edition)
 *   الشلة   /crew        friends, requests, invites and the leaderboards
 *   أنا     /me          your player card, stats, achievements, history; settings at /me/settings; PLUS at /plus
 * Rooms (/r/:code) are a full-screen arena without app navigation. Admin has its own console.
 */
type Dest = { to: string; label: string; icon: LucideIcon; end?: boolean; match?: string[] };
const DESTS: Dest[] = PAGES
  ? [
      { to: '/', label: 'الساحة', icon: Home, end: true, match: ['/create', '/join'] },
      { to: '/discover', label: 'اكتشف', icon: Compass },
      { to: '/me/settings', label: 'أنا', icon: UserRound, match: ['/me'] },
    ]
  : [
      { to: '/', label: 'الساحة', icon: Home, end: true, match: ['/create', '/join', '/play'] },
      { to: '/discover', label: 'اكتشف', icon: Compass },
      { to: '/crew', label: 'الشلة', icon: Users },
      { to: '/me', label: 'أنا', icon: UserRound, match: ['/u/', '/plus'] },
    ];
const PLAY_TO = PAGES ? '/create' : '/play';
const isOn = (d: Dest, path: string) => (d.end ? path === d.to : path.startsWith(d.to)) || !!d.match?.some((m) => path.startsWith(m));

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
    <div className={cx('flex min-h-dvh overflow-x-clip', !inRoom && 'md:ps-24')}>
      <Toaster />
      <FxLayer />
      <InviteListener />
      {!inRoom && <Rail path={loc.pathname} />}
      <div className="flex min-w-0 flex-1 flex-col">
        <ConnectionBanner />
        {/* phones: a slim top strip with the brand and the quick toggles (desktop has them in the rail) */}
        {!inRoom && (
          <div className="flex items-center gap-2 px-4 pt-3 md:hidden">
            <Link to="/" className="flex items-center gap-2" aria-label="خبصة KHABSA">
              <AppMark className="size-9 text-base" />
              <span className="font-display text-lg font-black">خبصة</span>
            </Link>
            <div className="ms-auto flex items-center gap-1">
              <AudioToggles />
              <ThemeToggle />
              {!user && !PAGES && (
                <Link to="/login" className="k-btn k-btn-glass h-9 px-3 text-sm">
                  <LogIn className="size-4" aria-hidden /> دخول
                </Link>
              )}
            </div>
          </div>
        )}
        <main className={cx('mx-auto w-full max-w-7xl flex-1 px-4', inRoom ? 'py-2 md:py-4' : 'py-6 pb-36 md:pb-12')}>
          {/* one short entrance per destination (keyed by its first path segment: tabs and sheets inside it do not replay it) */}
          <div key={'/' + (loc.pathname.split('/')[1] ?? '')} className="page-in">
            <Outlet />
          </div>
        </main>
        {!inRoom && (
          <footer className="relative mt-10 hidden overflow-hidden border-t border-white/[0.06] pt-14 pb-10 text-center text-sm text-ink-400 md:block">
            <Skyline className="pointer-events-none absolute inset-x-0 top-0 h-24 w-full -scale-y-100 opacity-30" />
            <div className="relative flex flex-col items-center gap-3">
              <Wordmark2 size={2.4} />
              <p className="font-display text-lg font-bold text-ink-200">اللعب بلّش... <span className="text-gradient">والخبصة علينا!</span></p>
              <p>© {new Date().getFullYear()} خبصة KHABSA{PAGES && ' · نسخة GitHub (بدون سيرفر)'}</p>
              <TmdbCredit />
              <p className="text-xs text-ink-400" dir="ltr">
                Picture artwork: <a className="underline" href="https://github.com/jdecked/twemoji" target="_blank" rel="noopener noreferrer">Twemoji</a> by Twitter/X and contributors, CC-BY 4.0
              </p>
            </div>
          </footer>
        )}
      </div>
      {!inRoom && <Dock path={loc.pathname} />}
    </div>
  );
}

/** desktop: a fixed vertical rail on the reading-start side: brand, the play key, the destinations, then PLUS, toggles and you */
function Rail({ path }: { path: string }) {
  const user = useSession((s) => s.user);
  return (
    <nav className="glass-bar fixed inset-y-3 start-3 z-40 hidden w-20 flex-col items-center gap-2 rounded-[1.6rem] py-4 shadow-[inset_0_1px_0_rgb(255_255_255/0.08),0_24px_50px_-24px_rgb(0_0_0/0.9)] md:flex" aria-label="التنقل الرئيسي" data-testid="app-rail">
      <Link to="/" aria-label="خبصة KHABSA" className="mb-2">
        <AppMark className="size-12 text-xl" />
      </Link>
      <Link to={PLAY_TO} className="k-btn mb-3 size-14 flex-col gap-0 rounded-2xl text-[10px]" data-testid="rail-play" aria-label="العب">
        <Zap className="size-6" aria-hidden />
        العب
      </Link>
      {DESTS.map((d) => {
        const on = isOn(d, path);
        return (
          <Link key={d.to} to={d.to} aria-current={on ? 'page' : undefined} className={cx('group flex w-16 flex-col items-center gap-1 rounded-2xl py-2 text-[11px] font-bold transition', on ? 'text-ink-100' : 'text-ink-400 hover:text-ink-100')}>
            <span className={cx('grid h-10 w-12 place-items-center rounded-xl transition', on ? 'bg-white/10 text-volt-300 shadow-[inset_0_1px_0_rgb(255_255_255/0.1)]' : 'group-hover:bg-white/[0.06]')}>
              <d.icon className="size-5" aria-hidden />
            </span>
            {d.label}
          </Link>
        );
      })}
      <div className="mt-auto flex flex-col items-center gap-1.5">
        {!PAGES && (
          <Link to="/plus" className="grid size-11 place-items-center rounded-xl bg-grad-gold text-onaccent shadow-[inset_0_1px_0_rgb(255_255_255/0.5),0_3px_0_#a36d00]" aria-label="خبصة PLUS" title="خبصة PLUS" data-testid="nav-plus">
            <Crown className="size-5" aria-hidden />
          </Link>
        )}
        {user?.role === 'admin' && (
          <Link to="/admin" className="grid size-10 place-items-center rounded-xl text-ink-300 hover:bg-white/10" aria-label="لوحة الإدارة" title="لوحة الإدارة">
            <Shield className="size-5" />
          </Link>
        )}
        <AudioToggles className="flex-col" />
        <ThemeToggle />
        {user ? (
          <Link to={PAGES ? '/me/settings' : '/me'} className="mt-1 rounded-full ring-2 ring-white/10 transition hover:ring-volt-400" aria-label={user.displayName} title={user.displayName}>
            <Avatar avatar={user.avatar} url={user.avatarUrl} size={40} />
          </Link>
        ) : PAGES ? null : (
          <Link to="/login" className="grid size-11 place-items-center rounded-xl bg-white/[0.07] text-ink-100 hover:bg-white/[0.12]" aria-label="دخول" title="دخول">
            <LogIn className="size-5" />
          </Link>
        )}
      </div>
    </nav>
  );
}

/** phones: the dock with the raised play key in the middle */
function Dock({ path }: { path: string }) {
  const items: (Dest | 'play')[] = PAGES ? [DESTS[0], DESTS[1], 'play', DESTS[2]] : [DESTS[0], DESTS[1], 'play', DESTS[2], DESTS[3]];
  return (
    <nav className={cx('k-dock fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-40 grid items-end rounded-[1.75rem] border border-white/10 px-1 pb-1.5 md:hidden', PAGES ? 'grid-cols-4' : 'grid-cols-5')} aria-label="التنقل السفلي">
      {items.map((d) =>
        d === 'play' ? (
          <Link key="play" to={PLAY_TO} className="flex flex-col items-center gap-1 pb-0.5 text-[11px] font-bold text-ink-100" aria-label="العب">
            <span className="k-btn -mt-7 size-16 rounded-[1.4rem]">
              <Zap className="size-7" aria-hidden />
            </span>
            العب
          </Link>
        ) : (
          <Link key={d.to} to={d.to} aria-current={isOn(d, path) ? 'page' : undefined} className={cx('group flex min-h-14 flex-col items-center justify-center gap-0.5 pt-2 text-[11px] font-bold transition-colors', isOn(d, path) ? 'text-ink-100' : 'text-ink-400')}>
            <span className={cx('grid h-8 w-11 place-items-center rounded-xl transition duration-200', isOn(d, path) && 'bg-white/10 text-volt-300')}>
              <d.icon className="size-5" aria-hidden />
            </span>
            {d.label}
          </Link>
        ),
      )}
    </nav>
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
