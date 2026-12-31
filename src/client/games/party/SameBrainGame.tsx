import type { RoomView } from '../../../shared/protocol.ts';
import { PALETTE } from '../../design/tokens.ts';
import { cx } from '../../components/ui.tsx';
import { PhaseHeader, PlayerTag, useGameAction, useMembers } from '../../room/common.tsx';
import { Cream, DoneDots, HostNext, PointsChips, Spectator, TextBox, useG } from './ui.tsx';

interface V {
  question: string;
  mode: 'all' | 'pairs' | 'teams';
  myGroup: string[];
  groups: string[][] | null;
  me: { isPlayer: boolean; answer: string | null };
  answeredBy: string[];
  answers: Record<string, string> | null;
  clusters: string[][] | null;
  perfect: string[][] | null;
  roundPoints: Record<string, number> | null;
}
const MODE: Record<string, { title: string; sub: string }> = {
  all: { title: 'جولة للكل', sub: 'كل ما طابقتوا أكتر، نقاطكم أكتر' },
  pairs: { title: 'جولة الثنائي', sub: 'لازم تطابق شريكك' },
  teams: { title: 'جولة الفرق', sub: 'كل الفريق لازم يجاوب نفس الجواب' },
};

export function SameBrainGame({ view }: { view: RoomView }) {
  const g = useG<V>(view);
  const act = useGameAction();
  const { byId, name } = useMembers(view);
  const m = MODE[g.mode];

  if (g.phase === 'answer') {
    return (
      <div>
        <PhaseHeader game={g} title={m.title} subtitle={m.sub} total={20} />
        <Cream label="جاوب أول إشي بيخطر ببالك" testId="brain-question">{g.question}</Cream>
        {g.myGroup.length > 0 && (
          <p className="mb-3 flex flex-wrap items-center justify-center gap-2 text-sm">
            {g.mode === 'pairs' ? 'شريكك:' : 'فريقك:'} {g.myGroup.filter((p) => p !== view.you).map((p) => <PlayerTag key={p} m={byId.get(p)} size={26} />)}
          </p>
        )}
        {g.me.isPlayer ? <TextBox placeholder={g.me.answer ? 'جوابك' : 'جوابك (كلمة أو اثنتين)'} sent={g.me.answer} max={40} label="جاوب" testId="brain-input" onSend={async (t) => (await act('answer', { text: t })).ok} /> : <Spectator />}
        <DoneDots view={view} players={g.players} done={g.answeredBy} label="جاوبوا" />
      </div>
    );
  }

  const answers = g.answers ?? {};
  const inCluster = (p: string) => g.clusters?.findIndex((c) => c.includes(p)) ?? -1;
  const tint = [PALETTE.purple, PALETTE.cyan, PALETTE.pink, PALETTE.yellow, PALETTE.green, PALETTE.orange];
  return (
    <div>
      <PhaseHeader game={g} title={g.perfect?.length ? 'نفس المخ! 🧠' : 'هيك جاوبتوا'} subtitle={g.question} total={11} />
      <div className="grid gap-2 sm:grid-cols-2" data-testid="brain-reveal">
        {g.players.map((p) => {
          const i = inCluster(p);
          return (
            <div key={p} className={cx('card flex items-center gap-3 p-3', i >= 0 && 'ring-4')} style={i >= 0 ? { ['--tw-ring-color' as string]: tint[i % tint.length] } : undefined}>
              <PlayerTag m={byId.get(p)} size={34} />
              <p className="ms-auto font-display text-2xl">{answers[p] ?? <span className="text-ink-500">ما جاوب</span>}</p>
            </div>
          );
        })}
      </div>
      {g.clusters && g.clusters.length > 0 ? (
        <p className="mt-3 text-center text-sm text-volt-200">{g.clusters.map((c) => c.map((p) => name(p)).join(' = ')).join('  ·  ')}</p>
      ) : (
        <p className="mt-3 text-center text-sm text-ink-400">ما حدا طابق حدا هالمرة 😅</p>
      )}
      <PointsChips points={g.roundPoints} view={view} />
      <HostNext view={view} label={g.round >= g.totalRounds ? 'النتيجة النهائية' : 'السؤال الجاي ←'} />
    </div>
  );
}
