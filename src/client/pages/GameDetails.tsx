import { Link, useNavigate, useParams } from 'react-router';
import { ArrowRight, Plus, Zap } from 'lucide-react';
import { GAMES, isGameId } from '../../shared/games.ts';
import { Button, GameArt } from '../components/ui.tsx';
import { WORLD } from '../art/index.tsx';
import { gameVars } from '../design/tokens.ts';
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
      <section className="stage relative mx-[calc(50%-50vw)] overflow-hidden border-x-0 border-t-0" style={gameVars(id)}>
        <div className="mx-auto max-w-7xl px-4 pt-4 lg:min-h-[30rem]">
          <div className="relative z-10 pb-8 lg:w-1/2 lg:pt-6 lg:pb-14">
            <Link to="/discover" className="inline-flex min-h-10 items-center rounded-xl px-2 font-semibold text-ink-300 transition hover:bg-white/[0.07] hover:text-ink-100">
              <ArrowRight className="me-1 size-4" aria-hidden /> كل الألعاب
            </Link>
            <span className="game-line mt-3 block h-1.5 w-16 rounded-full" aria-hidden />
            <h1 className="mt-3 font-display text-6xl leading-none text-ink-100 sm:text-8xl">{g.name}</h1>
            <p className="mt-4 max-w-lg text-lg text-ink-200 sm:text-xl">{g.description}</p>
            <p className="mt-5 flex flex-wrap gap-2 text-sm font-semibold">
              <span className="chip px-3 py-1.5 text-sm"><bdi dir="ltr">{g.minPlayers}-{g.maxPlayers}</bdi> لاعبين</span>
              <span className="chip px-3 py-1.5 text-sm">~{g.durationMin} دقيقة</span>
              {g.tags.map((t) => <span key={t} className="text-game chip px-3 py-1.5 text-sm">{t}</span>)}
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Button size="lg" icon={<Plus className="size-6" />} onClick={() => nav(`/create?game=${id}`)} data-testid="create-with-game">
                اعمل غرفة بهاللعبة
              </Button>
              {!PAGES && (
                <Button size="lg" variant="secondary" icon={<Zap className="size-6" />} onClick={() => nav(`/play?game=${id}`)}>
                  لعب سريع
                </Button>
              )}
            </div>
          </div>
          <GameArt gameId={id} live className="-mx-4 h-60 sm:h-80 lg:absolute! lg:inset-y-0 lg:end-0 lg:mx-0 lg:h-full lg:w-[58%] lg:[mask-image:linear-gradient(to_right,#000_70%,transparent)] max-lg:[mask-image:linear-gradient(to_bottom,#000_75%,transparent)]" />
        </div>
      </section>
      <div className="mt-8 grid gap-12 lg:grid-cols-[1.6fr_1fr]">
        <section>
          <h2 className="font-display text-5xl">طريقة اللعب</h2>
          <ol className="mt-5 space-y-5">
            {g.rules.map((r, i) => (
              <li key={i} className="flex items-start gap-4">
                <span className="text-game grid size-12 shrink-0 place-items-center rounded-2xl border font-display text-3xl" style={{ borderColor: w.bg, background: `color-mix(in srgb, ${w.bg} 18%, transparent)`, ...gameVars(id) }}>{i + 1}</span>
                <span className="pt-2 text-lg text-ink-100">{r}</span>
              </li>
            ))}
          </ol>
        </section>
        <section className="card self-start p-6">
          <h2 className="font-display text-3xl">شو بتقدر تغيّر؟</h2>
          <ul className="mt-3 divide-y divide-white/[0.08] text-ink-200">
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
