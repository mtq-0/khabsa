import { Link, useNavigate, useParams } from 'react-router';
import { Plus, Zap } from 'lucide-react';
import { GAMES, isGameId } from '../../shared/games.ts';
import { Button, GameArt } from '../components/ui.tsx';
import { WORLD } from '../art/index.tsx';
import { PAGES } from '../lib/mode.ts';
import NotFoundPage from './NotFound.tsx';

export default function GameDetailsPage() {
  const { id } = useParams();
  const nav = useNavigate();
  if (!isGameId(id)) return <NotFoundPage />;
  const g = GAMES[id];
  const w = WORLD[id];
  return (
    <div className="-mt-6" key={id}>
      <section className="mx-[calc(50%-50vw)]">
        <div className="relative overflow-hidden" style={{ backgroundColor: w.bg, color: w.ink }}>
          <div className="mx-auto max-w-7xl px-4 pt-4 lg:min-h-[30rem]">
            <div className="relative z-10 pb-6 lg:w-1/2 lg:pt-6 lg:pb-14">
              <Link to="/games" className="inline-flex min-h-10 items-center font-bold underline-offset-4 hover:underline">
                → كل الألعاب
              </Link>
              <h1 className="mt-2 font-display text-6xl leading-none sm:text-8xl">{g.name}</h1>
              <p className="mt-4 max-w-lg text-lg font-medium sm:text-xl">{g.description}</p>
              <p className="mt-4 flex flex-wrap gap-x-5 font-bold">
                <span><bdi dir="ltr">{g.minPlayers}-{g.maxPlayers}</bdi> لاعبين</span>
                <span>~{g.durationMin} دقيقة</span>
                <span>{g.tags.join('، ')}</span>
              </p>
              <div className="mt-6 flex flex-wrap gap-3">
                <Button size="lg" className="bg-[#1d1518]! [--edge:rgb(0_0_0/0.4)]!" icon={<Plus className="size-6" />} onClick={() => nav(`/create?game=${id}`)} data-testid="create-with-game">
                  اعمل غرفة بهاللعبة
                </Button>
                {!PAGES && (
                  <Button size="lg" className="bg-[#fff6e3]! text-[#1d1518]! [--edge:rgb(0_0_0/0.3)]!" icon={<Zap className="size-6" />} onClick={() => nav(`/play?game=${id}`)}>
                    لعب سريع
                  </Button>
                )}
              </div>
            </div>
            <GameArt gameId={id} live className="-mx-4 h-60 sm:h-80 lg:absolute! lg:inset-y-0 lg:end-0 lg:mx-0 lg:h-full lg:w-[58%] lg:[mask-image:linear-gradient(to_right,#000_97%,transparent)]" />
          </div>
        </div>
        <div className="spill -mt-px" style={{ backgroundColor: w.bg }} aria-hidden />
      </section>
      <div className="mt-8 grid gap-12 lg:grid-cols-[1.6fr_1fr]">
        <section>
          <h2 className="font-display text-5xl">طريقة اللعب</h2>
          <ol className="mt-5 space-y-5">
            {g.rules.map((r, i) => (
              <li key={i} className="flex items-start gap-4">
                <span className="grid size-12 shrink-0 place-items-center rounded-2xl font-display text-3xl" style={{ backgroundColor: w.bg, color: w.ink, rotate: `${i % 2 ? 4 : -4}deg` }}>{i + 1}</span>
                <span className="pt-2 text-lg text-ink-100">{r}</span>
              </li>
            ))}
          </ol>
        </section>
        <section className="card self-start p-6">
          <h2 className="font-display text-3xl">شو بتقدر تغيّر؟</h2>
          <ul className="mt-3 divide-y-2 divide-white/8 text-ink-200">
            {g.settings.map((s) => (
              <li key={s.key} className="py-2.5 font-medium">
                {s.label}
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
