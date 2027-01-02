import { Suspense, lazy, useEffect, useState } from 'react';
import { RoundBanner } from '../components/motion.tsx';
import { WORLD } from '../art/index.tsx';
import { Link, useNavigate, useParams } from 'react-router';
import { ChevronDown, Copy, LogOut, MessageCircle, Share2, SkipForward, Square, UserPlus, Users, Gamepad2 } from 'lucide-react';
import { AudioToggles, ThemeToggle } from '../fx/audioUi.tsx';
import { useGameFx } from '../fx/useGameFx.ts';
import { ShakeArea } from '../fx/visual.tsx';
import { GAMES } from '../../shared/games.ts';
import { normalizeRoomCode, type PublicUser, type RoomView } from '../../shared/protocol.ts';
import { api, errorText } from '../lib/api.ts';
import { RoomContext, useRoom } from '../lib/room.ts';
import { useConnection } from '../lib/socket.ts';
import { useSession } from '../lib/session.ts';
import { PAGES, isHostTab, roomLink } from '../lib/mode.ts';

import { loadHostBadge } from '../lib/pagesExtras.ts';

// Pages edition only (pulls in the in-browser game server)
const HostBadge = loadHostBadge ? lazy(loadHostBadge) : null;
import { RequireSession } from '../components/GuestGate.tsx';
import { Mascot } from '../art/index.tsx';
import { Avatar, Button, Modal, Spinner, Tabs, copyText, cx, toast } from '../components/ui.tsx';
import { EmoteStage } from '../room/EmoteStage.tsx';
import { Lobby } from '../room/Lobby.tsx';
import { ChatPanel, PlayersPanel } from '../room/Panels.tsx';
import { Results } from '../room/Results.tsx';
import { VoicePanel, leaveRoomVoice } from '../voice/VoicePanel.tsx';
import { OutsiderGame } from '../games/OutsiderGame.tsx';
import { OddQuestionGame } from '../games/OddQuestionGame.tsx';
import { MostLikelyGame } from '../games/MostLikelyGame.tsx';
import { TabooGame } from '../games/TabooGame.tsx';
import { SpeedQuizGame } from '../games/SpeedQuizGame.tsx';
import { DrawGuessGame } from '../games/DrawGuessGame.tsx';
import { OutsiderDrawGame } from '../games/OutsiderDrawGame.tsx';

// the ten party games load on demand: nobody downloads them before playing one
const SuspectGame = lazy(() => import('../games/party/SuspectGame.tsx').then((m) => ({ default: m.SuspectGame })));
const BelieveLieGame = lazy(() => import('../games/party/BelieveLieGame.tsx').then((m) => ({ default: m.BelieveLieGame })));
const CursedWordGame = lazy(() => import('../games/party/CursedWordGame.tsx').then((m) => ({ default: m.CursedWordGame })));
const DrawingChaosGame = lazy(() => import('../games/party/DrawingChaosGame.tsx').then((m) => ({ default: m.DrawingChaosGame })));
const SecretMissionGame = lazy(() => import('../games/party/SecretMissionGame.tsx').then((m) => ({ default: m.SecretMissionGame })));
const KhabsaCourtGame = lazy(() => import('../games/party/KhabsaCourtGame.tsx').then((m) => ({ default: m.KhabsaCourtGame })));
const CrazyAuctionGame = lazy(() => import('../games/party/CrazyAuctionGame.tsx').then((m) => ({ default: m.CrazyAuctionGame })));
const SameBrainGame = lazy(() => import('../games/party/SameBrainGame.tsx').then((m) => ({ default: m.SameBrainGame })));
const MakeLaughGame = lazy(() => import('../games/party/MakeLaughGame.tsx').then((m) => ({ default: m.MakeLaughGame })));
const FiveSecondsGame = lazy(() => import('../games/party/FiveSecondsGame.tsx').then((m) => ({ default: m.FiveSecondsGame })));

export default function RoomPage() {
  const { code: raw = '' } = useParams();
  return (
    <RequireSession title="ادخل الغرفة">
      <RoomInner code={normalizeRoomCode(raw)} />
    </RequireSession>
  );
}

function RoomInner({ code }: { code: string }) {
  const room = useRoom(code);
  useGameFx(room);
  const nav = useNavigate();
  const conn = useConnection((s) => s.status);
  const [tab, setTab] = useState<'game' | 'chat' | 'players'>('game');
  const [unread, setUnread] = useState(0);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [hdrOpen, setHdrOpen] = useState(false);

  // voice belongs to the room page: leave it when leaving the room, or when the room is closed or we got kicked
  useEffect(() => () => leaveRoomVoice(), [code]);
  useEffect(() => {
    if (room.status === 'kicked' || room.status === 'closed') leaveRoomVoice();
  }, [room.status]);
  useEffect(() => {
    if (tab !== 'chat') setUnread((u) => u + 1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [room.chat.length]);
  useEffect(() => {
    if (tab === 'chat') setUnread(0);
  }, [tab]);
  useEffect(() => {
    if (room.view) document.title = `${room.view.name} · خبصة`;
    return () => {
      document.title = 'خبصة | KHABSA';
    };
  }, [room.view?.name]);

  // -------------------------------------------------------- recovery screens
  if (room.status === 'error' || room.status === 'kicked' || room.status === 'closed') {
    const e = room.error;
    const mood = room.status === 'kicked' ? 'sad' : room.status === 'closed' ? 'sleep' : e?.code === 'ROOM_FULL' ? 'shock' : e?.code === 'ROOM_NOT_FOUND' || e?.code === 'INVALID_CODE' ? 'think' : 'dizzy';
    const title = room.status === 'closed' ? 'الغرفة انسكرت' : (e?.message ?? 'صار خطأ');
    return (
      <div className="mx-auto max-w-md py-16 text-center" data-testid="room-error">
        <Mascot mood={mood} className="mx-auto size-40" />
        <h1 className="mt-4 font-display text-4xl">{title}</h1>
        <p className="mt-2 font-mono text-ink-400" dir="ltr">
          {code}
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          {room.status === 'error' && e?.code !== 'ROOM_NOT_FOUND' && e?.code !== 'INVALID_CODE' && <Button onClick={room.rejoin}>حاول مرة ثانية</Button>}
          <Button variant="secondary" onClick={() => nav('/join')}>
            ادخل غرفة ثانية
          </Button>
          <Button variant="ghost" onClick={() => nav('/create')}>
            اعمل غرفة جديدة
          </Button>
        </div>
      </div>
    );
  }
  if (!room.view) {
    const networkProblem = room.error && (room.error.code === 'NETWORK' || room.error.code === 'TIMEOUT');
    return (
      <div className="py-16 text-center">
        <Spinner label={conn === 'connected' ? 'عم ندخل الغرفة...' : 'عم نتصل بالخادم...'} />
        {(networkProblem || conn === 'offline' || conn === 'reconnecting') && (
          <div className="mt-2">
            <p className="text-sm text-sun-300">{room.error?.message ?? 'الاتصال بطيء أو مقطوع. الغرفة ممكن تكون موجودة.'}</p>
            <Button className="mt-3" variant="secondary" onClick={room.rejoin}>
              حاول مرة ثانية
            </Button>
          </div>
        )}
      </div>
    );
  }

  const view = room.view;
  const isHost = view.hostId === view.you;
  const link = roomLink(view.code);
  const hostTab = isHostTab(view.code);

  const share = async () => {
    const text = `تعال العب معنا ${GAMES[view.selectedGame].name} على خبصة! 🎮 رمز الغرفة: ${view.code}`;
    if (navigator.share) {
      try {
        await navigator.share({ title: 'خبصة', text, url: link });
        return;
      } catch {
        /* cancelled */
      }
    }
    void copyText(`${text}\n${link}`);
  };

  // phones: while a game runs the header shrinks to one row (code, expand, leave) so the game gets the screen
  const compact = view.status === 'playing' && !hdrOpen;
  const stage =
    view.status === 'results' ? (
      <Results view={view} />
    ) : view.status === 'playing' && view.game ? (
      <GameStage view={view} />
    ) : (
      <Lobby view={view} />
    );

  return (
    <RoomContext.Provider value={room}>
      <EmoteStage />
      <div className="flex min-w-0 flex-col gap-3">
        {/* header */}
        <div className={cx('card flex flex-wrap items-center gap-3 p-3', compact && 'max-lg:flex-nowrap max-lg:gap-2 max-lg:py-2')}>
          <div className={cx('min-w-0 basis-full sm:basis-auto sm:flex-1', compact && 'max-lg:hidden')}>
            <p className="truncate font-display text-2xl leading-tight">{view.name}</p>
            <p className="truncate text-xs text-ink-400">
              {GAMES[view.selectedGame].emoji} {GAMES[view.selectedGame].name} · {view.visibility === 'public' ? 'عامة' : 'خاصة'}
              {view.plus && <span className="ms-1.5 rounded-full bg-grad-gold px-2 py-0.5 text-[10px] font-bold text-onaccent" data-testid="room-plus" title="المضيف مشترك بـ PLUS: ألعاب PLUS مفتوحة للكل بهالغرفة">PLUS</span>}
            </p>
          </div>
          <button onClick={() => void copyText(view.code)} className="flex items-center gap-2 press rounded-xl bg-gold-400 px-3 py-2 font-mono text-lg font-bold tracking-[0.2em] text-onaccent shadow-[var(--shadow-raise)] hover:brightness-105" dir="ltr" aria-label="انسخ رمز الغرفة" data-testid="room-code">
            {view.code} <Copy className="size-4" />
          </button>
          <div className="ms-auto flex gap-1">
            <div className={cx('flex flex-wrap gap-1', compact && 'max-lg:hidden')}>
              <AudioToggles />
              <ThemeToggle />
              <Button size="sm" variant="secondary" icon={<Share2 className="size-4" />} onClick={() => void share()}>
                <span className="hidden sm:inline">شارك</span>
              </Button>
              <Button size="sm" variant="secondary" icon={<UserPlus className="size-4" />} onClick={() => setInviteOpen(true)} data-testid="invite-btn">
                <span className="hidden sm:inline">اعزم</span>
              </Button>
            </div>
            {view.status === 'playing' && (
              <button
                type="button"
                className="grid size-9 place-items-center rounded-xl bg-white/8 text-ink-200 hover:bg-white/12 lg:hidden"
                onClick={() => setHdrOpen((o) => !o)}
                aria-expanded={hdrOpen}
                aria-label={hdrOpen ? 'خبّي أدوات الغرفة' : 'أدوات الغرفة'}
                data-testid="room-header-toggle"
              >
                <ChevronDown className={cx('size-5 transition', hdrOpen && 'rotate-180')} />
              </button>
            )}
            <Button
              size="sm"
              variant="ghost"
              icon={<LogOut className="size-4" />}
              onClick={async () => {
                if (hostTab && !confirm('إنت المضيف: إذا طلعت الغرفة رح تسكر للكل. متأكد؟')) return;
                if (!hostTab && view.status === 'playing' && !confirm('اللعبة شغالة. متأكد بدك تطلع؟')) return;
                await room.leave();
                nav('/');
              }}
              aria-label="اطلع من الغرفة"
              data-testid="leave-room"
            />
          </div>
        </div>

        {HostBadge && (
          <Suspense fallback={null}>
            <HostBadge code={view.code} />
          </Suspense>
        )}

        {/* mobile tabs */}
        <div className="flex items-center gap-2 lg:hidden">
          {view.status === 'playing' && <VoicePanel view={view} compact />}
          <div className="min-w-0 flex-1">
          <Tabs
            fill
            value={tab}
            onChange={setTab}
            tabs={[
              { value: 'game', label: <span className="flex items-center gap-1.5"><Gamepad2 className="size-4" /> اللعبة</span> },
              { value: 'chat', label: <span className="flex items-center gap-1.5"><MessageCircle className="size-4" /> الشات {unread > 0 && tab !== 'chat' && <span className="rounded-full bg-zing-500 px-1.5 text-[10px]">{unread > 9 ? '9+' : unread}</span>}</span> },
              { value: 'players', label: <span className="flex items-center gap-1.5"><Users className="size-4" /> اللاعبين ({view.members.length})</span> },
            ]}
          />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[260px_minmax(0,1fr)_320px]">
          <aside className={cx('min-w-0 space-y-3', tab === 'players' ? 'block' : 'hidden lg:block')}>
            <div className="card p-3">
              <VoicePanel view={view} />
            </div>
            <div className="card p-3">
              <PlayersPanel view={view} />
            </div>
          </aside>
          <section className={cx('min-w-0', tab === 'game' ? 'block' : 'hidden lg:block')}>
            {view.status !== 'playing' && (
              <div className="lg:hidden mb-3">
                <VoicePanel view={view} />
              </div>
            )}
            <ShakeArea>{stage}</ShakeArea>
            {view.status === 'playing' && view.game && <RoundBanner round={view.game.round} total={view.game.totalRounds} accent={WORLD[view.game.gameId].bg} />}
            {isHost && view.status === 'playing' && <HostControls />}
          </section>
          <aside className={cx('card min-w-0 p-3 lg:sticky lg:top-20 lg:h-[calc(100dvh-7rem)]', tab === 'chat' ? 'block' : 'hidden lg:block')}>
            <ChatPanel view={view} compact={tab === 'chat'} />
          </aside>
        </div>
      </div>
      <InviteModal open={inviteOpen} onClose={() => setInviteOpen(false)} view={view} link={link} />
    </RoomContext.Provider>
  );
}

function GameStage({ view }: { view: RoomView }) {
  switch (view.game!.gameId) {
    case 'outsider-word':
    case 'outsider-picture':
      return <OutsiderGame view={view} />;
    case 'odd-question':
      return <OddQuestionGame view={view} />;
    case 'most-likely':
      return <MostLikelyGame view={view} />;
    case 'taboo':
      return <TabooGame view={view} />;
    case 'speed-quiz':
      return <SpeedQuizGame view={view} />;
    case 'draw-guess':
      return <DrawGuessGame view={view} />;
    case 'outsider-draw':
      return <OutsiderDrawGame view={view} />;
    default:
      return (
        <Suspense fallback={<Spinner label="عم نجهّز اللعبة..." />}>
          <PartyStage view={view} />
        </Suspense>
      );
  }
}

function PartyStage({ view }: { view: RoomView }) {
  switch (view.game!.gameId) {
    case 'innocent-suspect':
      return <SuspectGame view={view} />;
    case 'believe-lie':
      return <BelieveLieGame view={view} />;
    case 'cursed-word':
      return <CursedWordGame view={view} />;
    case 'drawing-chaos':
      return <DrawingChaosGame view={view} />;
    case 'secret-mission':
      return <SecretMissionGame view={view} />;
    case 'khabsa-court':
      return <KhabsaCourtGame view={view} />;
    case 'crazy-auction':
      return <CrazyAuctionGame view={view} />;
    case 'same-brain':
      return <SameBrainGame view={view} />;
    case 'make-laugh':
      return <MakeLaughGame view={view} />;
    case 'five-seconds':
      return <FiveSecondsGame view={view} />;
    default:
      return null;
  }
}

function HostControls() {
  return (
    <RoomContext.Consumer>
      {(room) => (
        <div className="mt-6 flex flex-wrap justify-center gap-2 pt-4">
          <span className="w-full text-center text-xs text-ink-400">أدوات المضيف</span>
          <Button size="sm" variant="ghost" icon={<SkipForward className="size-4" />} onClick={() => void room!.act('game:host:skip', undefined, { phaseKey: room!.view?.game?.phaseKey })} data-testid="host-skip">
            تخطى المرحلة
          </Button>
          <Button
            size="sm"
            variant="ghost"
            icon={<Square className="size-4" />}
            onClick={async () => {
              if (!confirm('توقف اللعبة؟ ما رح تنحسب النقاط.')) return;
              const r = await room!.act('end-game');
              if (!r.ok) toast.error(r.message);
            }}
          >
            وقّف اللعبة
          </Button>
        </div>
      )}
    </RoomContext.Consumer>
  );
}

function InviteModal({ open, onClose, view, link }: { open: boolean; onClose: () => void; view: RoomView; link: string }) {
  const user = useSession((s) => s.user);
  const [friends, setFriends] = useState<(PublicUser & { online: boolean })[] | null>(null);
  const [sent, setSent] = useState<Record<string, boolean>>({});
  useEffect(() => {
    if (!open || !user || PAGES) return;
    // only people you added as friends can be invited; everybody else joins with the link or the code
    api<{ friends: (PublicUser & { online: boolean })[] }>('/api/friends')
      .then((r) => setFriends(r.friends))
      .catch(() => setFriends([]));
  }, [open, user]);
  const inRoom = new Set(view.members.map((m) => m.id));
  const invite = async (id: string) => {
    try {
      await api('/api/invites', { body: { code: view.code, userId: id } });
      setSent((s) => ({ ...s, [id]: true }));
      toast.success('انبعتت الدعوة');
    } catch (e) {
      toast.error(errorText(e));
    }
  };
  const list = (friends ?? []).filter((f) => !inRoom.has(f.id));
  return (
    <Modal open={open} onClose={onClose} title="اعزم الشلة">
      <div className="space-y-4">
        <div className="flex gap-2">
          <input className="field font-mono text-sm" readOnly value={link} dir="ltr" onFocus={(e) => e.target.select()} aria-label="رابط الغرفة" />
          <Button variant="secondary" onClick={() => void copyText(link)} icon={<Copy className="size-4" />}>
            انسخ
          </Button>
        </div>
        <a className="flex items-center justify-center gap-2 rounded-xl bg-[#25D366] py-3 font-bold text-onaccent" href={`https://wa.me/?text=${encodeURIComponent(`تعال العب معنا على خبصة 🎮 ${link}`)}`} target="_blank" rel="noopener noreferrer">
          ابعت على واتساب
        </a>
        {PAGES ? (
          <p className="text-center text-sm text-ink-400">انسخ الرابط أو ابعته على واتساب. أصحابك بيفتحوه وبيدخلوا مباشرة.</p>
        ) : user?.isGuest ? (
          <p className="text-center text-sm text-ink-400">
            <Link to="/register" className="text-volt-300 underline">سجّل حساب</Link> لتضيف أصحاب وتعزمهم مباشرة.
          </p>
        ) : friends == null ? (
          <Spinner />
        ) : list.length === 0 ? (
          <p className="text-center text-sm text-ink-400" data-testid="no-friends-to-invite">
            {friends.length ? 'كل أصحابك بالغرفة.' : 'ما عندك أصحاب تعزمهم.'} ضيف أصحاب بالـID تبعهم من <Link to="/crew" className="text-volt-300 underline">صفحة الأصحاب</Link>.
          </p>
        ) : (
          <div className="space-y-2" data-testid="invite-list">
            <p className="text-xs text-ink-400">أصحابك بس. اللي مش صديقك بيدخل بالرابط أو الرمز.</p>
            <ul className="space-y-2">
            {list.map((f) => (
              <li key={f.id} className="flex items-center gap-3 rounded-xl bg-white/5 p-2" data-testid={`invite-row-${f.username}`}>
                <Avatar avatar={f.avatar} url={f.avatarUrl} size={36} offline={!f.online} />
                <span className="flex-1 truncate text-sm font-semibold">{f.displayName}</span>
                <span className={cx('text-xs', f.online ? 'text-lime-300' : 'text-ink-500')}>{f.online ? 'أونلاين' : 'أوفلاين'}</span>
                <Button size="sm" disabled={sent[f.id]} onClick={() => void invite(f.id)}>
                  {sent[f.id] ? 'انبعتت' : 'اعزم'}
                </Button>
              </li>
            ))}
            </ul>
          </div>
        )}
      </div>
    </Modal>
  );
}
