import type { RoomView } from '../../shared/protocol.ts';
import { Mascot } from '../art/index.tsx';
import { cx } from '../components/ui.tsx';
import { PhaseHeader, Scoreboard, useGameAction, useMembers } from '../room/common.tsx';

interface QuizView {
  phase: string;
  question: { text: string; options: string[]; category: string } | null;
  correct: number | null;
  answeredCount: number;
  players: string[];
  scores: Record<string, number>;
  me: { isPlayer: boolean; answer: number | null; streak: number };
  reveal: null | { answers: Record<string, number>; roundPoints: Record<string, number>; firstCorrect: string | null; streaks: Record<string, number> };
}

/** the four answers: coral, blue, purple, green (white text reads on all of them) */
const COLORS = ['bg-[linear-gradient(135deg,#f2554a,#d42a5e)]', 'bg-[linear-gradient(135deg,#3d7bff,#2442c8)]', 'bg-[linear-gradient(135deg,#8b5cf6,#5b21b6)]', 'bg-[linear-gradient(135deg,#16a865,#0f7a6a)]'];
const LETTERS = ['أ', 'ب', 'ج', 'د'];

export function SpeedQuizGame({ view }: { view: RoomView }) {
  const g = view.game as unknown as QuizView & NonNullable<RoomView['game']>;
  const act = useGameAction();
  const { name } = useMembers(view);
  if (g.phase === 'countdown')
    return (
      <div className="py-16 text-center">
        <Mascot game="speed-quiz" mood="shock" className="mx-auto size-48" />
        <p className="font-display text-7xl text-gradient">استعدوا!</p>
        <p className="mt-3 text-ink-300">أول سؤال جاي هلأ... ⚡</p>
      </div>
    );
  const q = g.question;
  if (!q) return null;
  const revealed = g.phase === 'reveal';
  return (
    <div>
      <PhaseHeader game={g} title={`سؤال ${g.round}`} subtitle={q.category} total={15} />
      <div className="card mb-3 p-4 text-center sm:mb-5 sm:p-6">
        <p className="font-display text-2xl leading-snug sm:text-4xl" data-testid="quiz-question">
          {q.text}
        </p>
      </div>
      <div className="grid grid-cols-2 gap-2 sm:gap-3">
        {q.options.map((o, i) => {
          const mine = g.me.answer === i;
          const right = revealed && g.correct === i;
          const wrong = revealed && mine && g.correct !== i;
          return (
            <button
              key={i}
              disabled={!g.me.isPlayer || g.me.answer != null || revealed}
              onClick={() => void act('answer', { choice: i })}
              data-testid={`quiz-option-${i}`}
              className={cx(
                'theme-dark press flex min-h-16 items-center gap-2 rounded-2xl p-2.5 text-start text-base font-bold leading-snug text-[#fff] shadow-[var(--shadow-raise)] not-disabled:hover:brightness-110 sm:min-h-20 sm:gap-3 sm:p-4 sm:text-xl',
                COLORS[i],
                mine && !revealed && 'ring-4 ring-[#fff]',
                right && 'ring-4 ring-lime-400',
                wrong && 'opacity-60 ring-4 ring-zing-500',
                revealed && !right && !mine && 'opacity-40',
                g.me.answer != null && !mine && !revealed && 'opacity-50',
              )}
            >
              <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-paper font-display text-lg text-onaccent sm:size-11 sm:rounded-xl sm:text-base">{LETTERS[i]}</span>
              <span className="min-w-0">{o}</span>
              {right && <span className="ms-auto">✅</span>}
            </button>
          );
        })}
      </div>
      <p className="mt-4 text-center text-sm text-ink-400">
        <bdi dir="ltr">{g.answeredCount}/{g.players.length}</bdi> جاوبوا {g.me.streak >= 2 && <span className="ms-2 text-sun-300">🔥 سلسلة {g.me.streak}</span>}
      </p>
      {revealed && g.reveal && (
        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <div className="card p-4">
            <p className="mb-2 font-bold">نقاط السؤال</p>
            {g.reveal.firstCorrect && <p className="mb-2 text-sm text-sun-300">⚡ الأسرع: {name(g.reveal.firstCorrect)}</p>}
            <div className="flex flex-wrap gap-2">
              {g.players.map((p) => (
                <span key={p} className={cx('chip', (g.reveal!.roundPoints[p] ?? 0) > 0 ? 'text-lime-300' : 'text-ink-400')}>
                  {name(p)} <bdi dir="ltr">+{g.reveal!.roundPoints[p] ?? 0}</bdi>
                </span>
              ))}
            </div>
          </div>
          <div className="card p-4">
            <p className="mb-2 font-bold">الترتيب</p>
            <Scoreboard view={view} scores={g.scores} />
          </div>
        </div>
      )}
    </div>
  );
}
