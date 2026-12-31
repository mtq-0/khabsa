import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { ArrowLeft, DoorOpen, Mic, MessageCircle, Plus, ShieldCheck, Smartphone, Zap } from 'lucide-react';
import { GAME_IDS, type GameId } from '../../shared/games.ts';
import { PARTY_GAME_IDS } from '../../shared/partyGames.ts';
import { characterUrl } from '../../shared/characters.ts';
import { Mascot, PotScene, Wordmark } from '../art/index.tsx';
import { GameTile, WALL } from '../components/GameTile.tsx';
import { Button, cx } from '../components/ui.tsx';
import { PALETTE, rgba } from '../design/tokens.ts';
import { useSession } from '../lib/session.ts';
import { api } from '../lib/api.ts';
import { PAGES } from '../lib/mode.ts';

interface PlatformInfo {
  announcement: string;
  online: { online: number; rooms: number; playing: number };
  games: { id: GameId; enabled: boolean; featured: boolean }[];
}

/** how to play: each step has its own accent from the palette (purple, blue, cyan, pink) */
const STEPS = [
  { t: 'اختار اسم وشكل', d: 'بدون تسجيل. ادخل كضيف بثواني، أو سجّل لتحفظ نقاطك وأصحابك.', c: 6, color: PALETTE.purple, text: 'text-brand-300' },
  { t: 'اعمل غرفة', d: 'خاصة أو عامة، واختار اللعبة والإعدادات.', c: 14, color: PALETTE.blue, text: 'text-azure-300' },
  { t: 'ابعت الرابط', d: 'شارك الرمز أو الرابط على واتساب، والشلة بتدخل من أي جهاز وأي بلد.', c: 23, color: PALETTE.cyan, text: 'text-volt-300' },
  { t: 'احكوا والعبوا', d: 'صوت وشات مباشر، والخادم هو اللي بيوزع الأسرار ويحسب النقاط.', c: 5, color: PALETTE.pink, text: 'text-zing-300' },
];

export default function HomePage() {
  const nav = useNavigate();
  const user = useSession((s) => s.user);
  const [info, setInfo] = useState<PlatformInfo | null>(null);
  const [code, setCode] = useState('');
  useEffect(() => {
    api<PlatformInfo>('/api/platform')
      .then(setInfo)
      .catch(() => {});
  }, []);
  const state = Object.fromEntries((info?.games ?? []).map((g) => [g.id, g]));
  // featured games open the wall
  const wall = [...GAME_IDS].sort((a, b) => Number(!!state[b]?.featured) - Number(!!state[a]?.featured));

  return (
    <div className="-mt-6">
      {/* ------------------------------------------------ hero: the boiling pot on the night stage */}
      <section className="relative mx-[calc(50%-50vw)] overflow-hidden border-b border-white/[0.06]">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(42rem_26rem_at_22%_38%,rgb(124_58_237/0.34),transparent_70%),radial-gradient(30rem_22rem_at_88%_86%,rgb(34_211_238/0.14),transparent_70%),radial-gradient(26rem_18rem_at_4%_96%,rgb(255_95_168/0.16),transparent_70%)]" aria-hidden />
        {info?.announcement && <p className="relative border-b border-white/[0.07] bg-white/[0.04] px-4 py-2 text-center text-sm font-semibold text-gold-300 backdrop-blur">{info.announcement}</p>}
        <div className="relative mx-auto grid max-w-7xl grid-cols-[minmax(0,1fr)] items-center gap-x-8 px-4 pt-6 pb-10 lg:grid-cols-[1fr_1.05fr] lg:pt-12 lg:pb-16">
          <div className="contents lg:block">
            <div className="order-1">
              <span className="chip mb-4 border-brand-400/30 bg-brand-500/15 px-3 py-1.5 text-brand-300">
                <span className="size-1.5 rounded-full bg-lime-400 shadow-[0_0_8px_rgb(62_224_143/0.9)]" aria-hidden />
                ١٨ لعبة · صوت وشات · من أي جهاز
              </span>
              <Wordmark gradient className="h-24 w-auto sm:h-32 lg:h-40" />
              <h1 className="mt-2 font-display text-[2.7rem] leading-[1.05] text-ink-100 sm:text-7xl">
                وين الشلّة؟ <span className="text-gradient">يلا نخبّص!</span>
              </h1>
              <p className="mt-4 max-w-lg text-lg text-ink-300 sm:text-xl">ثماني عشرة لعبة ضحك وخداع بطنجرة وحدة. اعمل غرفة، ابعت الرابط للشلة، واحكوا بالصوت وانتو بتلعبوا.</p>
            </div>
            <div className="order-3 lg:mt-8">
              <div className="grid max-w-lg grid-cols-2 gap-3">
                <Button size="lg" className="h-16 px-2 text-xl whitespace-nowrap sm:text-2xl" icon={<Zap className="size-6" />} onClick={() => nav(PAGES ? '/create' : '/play')} data-testid="play-now">
                  العب هلأ
                </Button>
                <Button size="lg" variant="secondary" className="h-16 px-2 text-xl whitespace-nowrap sm:text-2xl" icon={<Plus className="size-6" />} onClick={() => nav('/create')} data-testid="create-room">
                  اعمل غرفة
                </Button>
              </div>
              <form
                className="mt-4 flex max-w-lg overflow-hidden rounded-2xl border border-white/10 bg-ink-900/70 shadow-[var(--shadow-raise)] backdrop-blur transition focus-within:border-volt-400/70 focus-within:ring-3 focus-within:ring-volt-400/20"
                onSubmit={(e) => {
                  e.preventDefault();
                  nav(`/join?code=${encodeURIComponent(code)}`);
                }}
              >
                <input className="h-14 min-w-0 flex-1 bg-transparent px-4 text-center font-mono text-xl font-bold tracking-[0.3em] text-ink-100 uppercase outline-none placeholder:font-sans placeholder:text-base placeholder:font-medium placeholder:tracking-normal placeholder:text-ink-400 placeholder:normal-case" placeholder="معك رمز؟ اكتبه هون" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} maxLength={6} aria-label="رمز الغرفة" dir="ltr" />
                <button type="submit" className="flex items-center gap-2 border-s border-white/10 px-5 font-display text-xl text-volt-300 transition hover:bg-volt-400/10">
                  <DoorOpen className="size-5" aria-hidden /> ادخل
                </button>
              </form>
              {PAGES ? (
                <p className="mt-4 max-w-lg text-sm text-ink-300">نسخة GitHub: اللي بيعمل الغرفة بيصير هو السيرفر. خلّي صفحته مفتوحة طول ما إنتو بتلعبوا، والباقي بيدخلوا بالرابط من أي مكان.</p>
              ) : (
                <p className="mt-4 flex flex-wrap gap-x-5 text-sm text-ink-300">
                  <span><b className="text-lime-300">{info?.online.online ?? '—'}</b> لاعب أونلاين</span>
                  <span><b className="text-volt-300">{info?.online.playing ?? '—'}</b> لعبة شغالة هلأ</span>
                </p>
              )}
            </div>
          </div>
          <div className="relative order-2 mx-auto -mt-2 mb-4 w-full max-w-[21rem] sm:max-w-md lg:m-0 lg:max-w-none">
            {/* the stage light under the pot */}
            <div className="absolute inset-x-[8%] bottom-[2%] h-[38%] rounded-[50%] bg-[radial-gradient(closest-side,rgb(124_58_237/0.55),rgb(61_123_255/0.18)_60%,transparent)] blur-md" aria-hidden />
            <PotScene className="relative w-full" />
          </div>
        </div>
      </section>

      {/* ------------------------------------------------------- the game wall */}
      <section className="mt-12">
        <div className="mb-6 flex items-end justify-between gap-4">
          <h2 className="font-display text-5xl leading-none sm:text-6xl">شو بدكم تلعبوا؟</h2>
          <Link to="/games" className="inline-flex min-h-10 shrink-0 items-center rounded-xl px-2 font-display text-xl text-volt-300 transition hover:bg-volt-400/10">
            كل الألعاب <ArrowLeft className="ms-1 size-5" aria-hidden />
          </Link>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-12">
          {wall.map((id, i) => (
            <GameTile key={id} id={id} className={WALL[i]} off={state[id]?.enabled === false} badge={state[id]?.featured ? 'مميزة' : (PARTY_GAME_IDS as readonly string[]).includes(id) ? 'جديدة' : undefined} />
          ))}
        </div>
      </section>

      {/* -------------------------------------------------------- side doors */}
      {!PAGES && (
        <section className="mt-16 grid gap-4 md:grid-cols-2">
          <Link to="/play" className="card-hover relative flex min-h-40 items-center overflow-hidden rounded-[var(--radius-tile)] border border-white/10 bg-[linear-gradient(135deg,#2459e0,#0e7490)] p-6 ps-40 text-[#fff] shadow-[0_20px_44px_-24px_rgb(61_123_255/0.9)]">
            <Mascot game="speed-quiz" className="absolute -bottom-3 start-2 size-36" />
            <span>
              <span className="block font-display text-4xl leading-tight">لعب سريع</span>
              <span className="font-medium text-[#fff]/85">انضم لغرفة عامة مع ناس جداد</span>
            </span>
          </Link>
          <Link to="/friends" className="card-hover relative flex min-h-40 items-center overflow-hidden rounded-[var(--radius-tile)] border border-white/10 bg-[linear-gradient(135deg,#c81d5e,#6d28d9)] p-6 ps-48 text-[#fff] shadow-[0_20px_44px_-24px_rgb(255_95_168/0.9)]">
            {[7, 0, 15].map((c, i) => (
              <img key={c} src={characterUrl(c)} alt="" className="absolute -bottom-1 size-28" style={{ insetInlineStart: 4 + i * 46, zIndex: i === 1 ? 2 : 1, bottom: i === 1 ? -4 : 6 }} />
            ))}
            <span className="relative z-10">
              <span className="block font-display text-4xl leading-tight">الأصحاب والدعوات</span>
              <span className="font-medium text-[#fff]/85">{user ? 'شوف مين أونلاين واعزمهم' : 'سجّل لتضيف أصحابك'}</span>
            </span>
          </Link>
        </section>
      )}

      {/* ------------------------------------------------------- how to play */}
      <section className="mt-16">
        <h2 className="font-display text-5xl leading-none sm:text-6xl">كيف بنلعب؟</h2>
        <ol className="mt-8 grid gap-x-5 gap-y-10 sm:grid-cols-2 lg:grid-cols-4">
          {STEPS.map((s, i) => (
            <li key={s.t} className={cx(i % 2 === 1 && 'lg:mt-10')}>
              <div className="relative h-32 overflow-hidden rounded-[var(--radius-tile)] border border-white/[0.08] bg-ink-850" style={{ backgroundImage: `radial-gradient(90% 120% at 85% 100%, ${rgba(s.color, 0.45)}, transparent 70%)`, boxShadow: `0 18px 40px -26px ${s.color}` }}>
                <img src={characterUrl(s.c)} alt="" className="absolute bottom-0 end-5 size-36" loading="lazy" />
                <span className={cx('absolute start-5 bottom-0 font-display text-8xl leading-[0.95]', s.text)}>{['١', '٢', '٣', '٤'][i]}</span>
              </div>
              <h3 className="mt-3 font-display text-3xl">{s.t}</h3>
              <p className="mt-0.5 text-ink-200">{s.d}</p>
            </li>
          ))}
        </ol>
        <p className="mt-12 flex flex-wrap gap-3 font-semibold text-ink-200">
          <span className="chip gap-2 px-4 py-2 text-sm"><Mic className="size-4 text-volt-300" /> دردشة صوتية جماعية</span>
          <span className="chip gap-2 px-4 py-2 text-sm"><MessageCircle className="size-4 text-volt-300" /> شات مع إيموجي</span>
          <span className="chip gap-2 px-4 py-2 text-sm"><ShieldCheck className="size-4 text-volt-300" /> أسرار محمية ضد الغش</span>
          <span className="chip gap-2 px-4 py-2 text-sm"><Smartphone className="size-4 text-volt-300" /> موبايل، تابلت وكمبيوتر</span>
        </p>
      </section>
    </div>
  );
}
