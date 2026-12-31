import type { RoomView } from '../../../shared/protocol.ts';
import { cx } from '../../components/ui.tsx';
import { PhaseHeader, PlayerTag, useGameAction, useMembers } from '../../room/common.tsx';
import { Cream, DoneDots, PointsChips, Spectator, TextBox, useG } from './ui.tsx';

interface Opt {
  id: string;
  text: string;
  mine: boolean;
  kind?: 'real' | 'lie' | 'house';
  authors?: string[];
  voters?: string[];
}
interface V {
  question: string;
  me: { isPlayer: boolean; lie: string | null; voted: string | null };
  wroteBy: string[];
  votedBy: string[];
  options: Opt[] | null;
  roundPoints: Record<string, number> | null;
  real: string | null;
}

export function BelieveLieGame({ view }: { view: RoomView }) {
  const g = useG<V>(view);
  const act = useGameAction();
  const { byId, name } = useMembers(view);

  if (g.phase === 'write') {
    return (
      <div>
        <PhaseHeader game={g} title="اكتب كذبة مقنعة" subtitle="خلّيهم يصدّقوها" total={45} />
        <Cream label="السؤال" testId="lie-question">{g.question}</Cream>
        {g.me.isPlayer ? (
          <TextBox placeholder={g.me.lie ? 'كذبتك' : 'اكتب جواب مزوّر'} sent={g.me.lie} max={60} label="جاهزة" testId="lie-input" onSend={async (t) => (await act('lie', { text: t })).ok} />
        ) : (
          <Spectator />
        )}
        <DoneDots view={view} players={g.players} done={g.wroteBy} label="كتبوا" />
      </div>
    );
  }

  if (g.phase === 'vote' && g.options) {
    return (
      <div>
        <PhaseHeader game={g} title="مين الجواب الصح؟" subtitle="صوّت على اللي بتصدّقه" total={30} />
        <Cream label="السؤال">{g.question}</Cream>
        <div className="grid gap-2 sm:grid-cols-2" data-testid="lie-options">
          {g.options.map((o) => (
            <button
              key={o.id}
              disabled={!g.me.isPlayer || o.mine}
              onClick={() => void act('vote', { option: o.id })}
              data-testid={`option-${o.id}`}
              aria-pressed={g.me.voted === o.id}
              className={cx('press card p-4 text-center font-display text-2xl leading-snug', g.me.voted === o.id && 'ring-4 ring-[#ffc42e]', o.mine && 'opacity-50')}
            >
              {o.text}
              {o.mine && <span className="mt-1 block text-xs font-sans font-semibold text-ink-400">هاد جوابك</span>}
            </button>
          ))}
        </div>
        <DoneDots view={view} players={g.players} done={g.votedBy} label="صوّتوا" />
      </div>
    );
  }

  // reveal
  return (
    <div>
      <PhaseHeader game={g} title={`الجواب الصح: ${g.real ?? ''}`} total={14} />
      <Cream label="السؤال">{g.question}</Cream>
      <div className="space-y-2" data-testid="lie-reveal">
        {(g.options ?? []).map((o) => (
          <div key={o.id} className={cx('card p-3', o.kind === 'real' && 'bg-lime-400/20 ring-4 ring-lime-400')}>
            <p className="font-display text-2xl">
              {o.kind === 'real' && '✅ '}
              {o.text}
            </p>
            <p className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-ink-300">
              {o.kind === 'real' ? <span className="font-bold text-lime-400">الجواب الحقيقي</span> : o.kind === 'house' ? <span>كذبة من البيت</span> : (
                <span className="flex items-center gap-2">كتبها: {o.authors?.map((a) => <PlayerTag key={a} m={byId.get(a)} size={22} />)}</span>
              )}
              <span>صوّتوا لها: {o.voters?.length ? o.voters.map((v) => name(v)).join('، ') : 'ما حدا'}</span>
            </p>
          </div>
        ))}
      </div>
      <PointsChips points={g.roundPoints} view={view} />
    </div>
  );
}
