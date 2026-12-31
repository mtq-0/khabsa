import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { DoorOpen, Mic, MessageCircle, Plus, ShieldCheck, Smartphone, Zap } from 'lucide-react';
import { GAME_IDS, type GameId } from '../../shared/games.ts';
import { PARTY_GAME_IDS } from '../../shared/partyGames.ts';
import { characterUrl } from '../../shared/characters.ts';
import { Mascot, PotScene, Wordmark } from '../art/index.tsx';
import { GameTile, WALL } from '../components/GameTile.tsx';
import { Button, cx } from '../components/ui.tsx';
import { useSession } from '../lib/session.ts';
import { api } from '../lib/api.ts';
import { PAGES } from '../lib/mode.ts';

interface PlatformInfo {
  announcement: string;
  online: { online: number; rooms: number; playing: number };
  games: { id: GameId; enabled: boolean; featured: boolean }[];
}

const STEPS = [
  { t: 'اختار اسم وشكل', d: 'بدون تسجيل. ادخل كضيف بثواني، أو سجّل لتحفظ نقاطك وأصحابك.', c: 6, bg: '#ff8db4' },
  { t: 'اعمل غرفة', d: 'خاصة أو عامة، واختار اللعبة والإعدادات.', c: 14, bg: '#58bfeb' },
  { t: 'ابعت الرابط', d: 'شارك الرمز أو الرابط على واتساب، والشلة بتدخل من أي جهاز وأي بلد.', c: 23, bg: '#64c36e' },
  { t: 'احكوا والعبوا', d: 'صوت وشات مباشر، والخادم هو اللي بيوزع الأسرار ويحسب النقاط.', c: 5, bg: '#ff9440' },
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
      {/* ------------------------------------------------ hero: the boiling pot */}
      <section className="relative mx-[calc(50%-50vw)] text-[#1d1518]">
        <div className="dots bg-[#ffc42e]">
          {info?.announcement && <p className="bg-[#1d1518] px-4 py-2 text-center text-sm font-semibold text-[#ffc42e]">{info.announcement}</p>}
          <div className="mx-auto grid max-w-7xl grid-cols-[minmax(0,1fr)] items-center gap-x-6 px-4 pt-5 pb-6 lg:grid-cols-[1fr_1.08fr] lg:pt-8 lg:pb-10">
            <div className="contents lg:block">
              <div className="order-1">
                <Wordmark className="h-24 w-auto sm:h-36 lg:h-44" />
                <h1 className="mt-1 font-display text-[2.7rem] leading-[1.05] sm:text-7xl">
                  وين الشلّة؟ <span className="text-[#b52a0c]">يلا نخبّص!</span>
                </h1>
                <p className="mt-3 max-w-lg text-lg font-medium sm:text-xl">ثماني عشرة لعبة ضحك وخداع بطنجرة وحدة. اعمل غرفة، ابعت الرابط للشلة، واحكوا بالصوت وانتو بتلعبوا.</p>
              </div>
              <div className="order-3 lg:mt-6">
                <div className="grid max-w-lg grid-cols-2 gap-3">
                  <Button size="lg" className="h-16 px-2 text-xl whitespace-nowrap sm:text-2xl" icon={<Zap className="size-6" />} onClick={() => nav(PAGES ? '/create' : '/play')} data-testid="play-now">
                    العب هلأ
                  </Button>
                  <Button size="lg" className="h-16 bg-[#1d1518]! px-2 text-xl whitespace-nowrap sm:text-2xl [--edge:#8a5f00]!" icon={<Plus className="size-6" />} onClick={() => nav('/create')} data-testid="create-room">
                    اعمل غرفة
                  </Button>
                </div>
                <form
                  className="mt-4 flex max-w-lg overflow-hidden rounded-2xl bg-[#fff6e3] shadow-[0_5px_0_#c98d00]"
                  onSubmit={(e) => {
                    e.preventDefault();
                    nav(`/join?code=${encodeURIComponent(code)}`);
                  }}
                >
                  <input className="h-14 min-w-0 flex-1 bg-transparent px-4 text-center font-mono text-xl font-bold tracking-[0.3em] uppercase outline-none placeholder:font-sans placeholder:text-base placeholder:font-medium placeholder:tracking-normal placeholder:text-[#6b5540] placeholder:normal-case" placeholder="معك رمز؟ اكتبه هون" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} maxLength={6} aria-label="رمز الغرفة" dir="ltr" />
                  <button type="submit" className="flex items-center gap-2 border-s-3 border-dashed border-[#d9b878] px-5 font-display text-xl hover:bg-[#ffe7a3]">
                    <DoorOpen className="size-5" aria-hidden /> ادخل
                  </button>
                </form>
                {PAGES ? (
                  <p className="mt-4 max-w-lg text-sm font-medium">نسخة GitHub: اللي بيعمل الغرفة بيصير هو السيرفر. خلّي صفحته مفتوحة طول ما إنتو بتلعبوا، والباقي بيدخلوا بالرابط من أي مكان.</p>
                ) : (
                  <p className="mt-4 flex flex-wrap gap-x-5 text-sm font-semibold">
                    <span><b>{info?.online.online ?? '—'}</b> لاعب أونلاين</span>
                    <span><b>{info?.online.playing ?? '—'}</b> لعبة شغالة هلأ</span>
                  </p>
                )}
              </div>
            </div>
            <PotScene className="order-2 mx-auto -mt-2 mb-2 w-full max-w-[21rem] sm:max-w-md lg:m-0 lg:max-w-none" />
          </div>
        </div>
        <div className="spill -mt-px bg-[#ffc42e]" aria-hidden />
      </section>

      {/* ------------------------------------------------------- the game wall */}
      <section className="mt-10">
        <div className="mb-6 flex items-end justify-between gap-4">
          <h2 className="font-display text-5xl leading-none sm:text-6xl">شو بدكم تلعبوا؟</h2>
          <Link to="/games" className="inline-flex min-h-10 shrink-0 items-center font-display text-xl text-volt-300 hover:underline">
            كل الألعاب ←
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
          <Link to="/play" className="press relative flex min-h-40 items-center overflow-hidden rounded-[2rem] bg-[#1273b8] p-6 ps-40 text-[#fff] hover:-translate-y-1">
            <Mascot game="speed-quiz" className="absolute -bottom-3 start-2 size-36" />
            <span>
              <span className="block font-display text-4xl leading-tight">لعب سريع</span>
              <span className="font-medium">انضم لغرفة عامة مع ناس جداد</span>
            </span>
          </Link>
          <Link to="/friends" className="press relative flex min-h-40 items-center overflow-hidden rounded-[2rem] bg-[#ff8db4] p-6 ps-48 text-[#1d1518] hover:-translate-y-1">
            {[7, 0, 15].map((c, i) => (
              <img key={c} src={characterUrl(c)} alt="" className="absolute -bottom-1 size-28" style={{ insetInlineStart: 4 + i * 46, zIndex: i === 1 ? 2 : 1, bottom: i === 1 ? -4 : 6 }} />
            ))}
            <span className="relative z-10">
              <span className="block font-display text-4xl leading-tight">الأصحاب والدعوات</span>
              <span className="font-medium">{user ? 'شوف مين أونلاين واعزمهم' : 'سجّل لتضيف أصحابك'}</span>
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
              <div className="relative h-32 rounded-[2rem]" style={{ background: s.bg }}>
                <img src={characterUrl(s.c)} alt="" className="absolute bottom-0 end-5 size-36" loading="lazy" />
                <span className="absolute start-5 bottom-0 font-display text-8xl leading-[0.95] text-[#1d1518]">{['١', '٢', '٣', '٤'][i]}</span>
              </div>
              <h3 className="mt-3 font-display text-3xl">{s.t}</h3>
              <p className="mt-0.5 text-ink-200">{s.d}</p>
            </li>
          ))}
        </ol>
        <p className="mt-12 flex flex-wrap gap-x-8 gap-y-3 font-semibold text-ink-200">
          <span className="flex items-center gap-2"><Mic className="size-5 text-volt-300" /> دردشة صوتية جماعية</span>
          <span className="flex items-center gap-2"><MessageCircle className="size-5 text-volt-300" /> شات مع إيموجي</span>
          <span className="flex items-center gap-2"><ShieldCheck className="size-5 text-volt-300" /> أسرار محمية ضد الغش</span>
          <span className="flex items-center gap-2"><Smartphone className="size-5 text-volt-300" /> موبايل، تابلت وكمبيوتر</span>
        </p>
      </section>
    </div>
  );
}
