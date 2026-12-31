import { Gavel, Hand, Scale } from 'lucide-react';
import type { RoomView } from '../../../shared/protocol.ts';
import { Button, cx } from '../../components/ui.tsx';
import { PhaseHeader, PlayerTag, useGameAction, useMembers } from '../../room/common.tsx';
import { Cream, PointsChips, Spectator, TextBox, VoiceHint, useG } from './ui.tsx';

type Role = 'defendant' | 'judge' | 'prosecutor' | 'lawyer' | 'jury';
interface Rec {
  id: number;
  by: string;
  kind: 'argue' | 'evidence' | 'challenge' | 'question' | 'answer' | 'objection' | 'ruling';
  text: string;
  struck?: boolean;
  sustained?: boolean;
}
interface V {
  accusation: string;
  roles: Record<string, Role>;
  myRole: Role | null;
  evidence: { idx: number; text: string; challenged: boolean }[];
  evidenceLeft: number;
  hand: { idx: number; text: string }[];
  record: Rec[];
  pendingObjection: number | null;
  objectionsLeft: number;
  me: { isPlayer: boolean; voted: 'guilty' | 'innocent' | null; canVote: boolean };
  votedCount: number;
  voterCount: number;
  verdict: null | { verdict: 'guilty' | 'innocent' | null; decidedBy: string | null; votes: Record<string, 'guilty' | 'innocent'>; roundPoints: Record<string, number> };
}

const ROLE: Record<Role, { name: string; emoji: string }> = {
  defendant: { name: 'المتهم', emoji: '😰' },
  judge: { name: 'القاضي', emoji: '👨‍⚖️' },
  prosecutor: { name: 'المدّعي', emoji: '🧐' },
  lawyer: { name: 'محامي الدفاع', emoji: '🛡' },
  jury: { name: 'محلّف', emoji: '🧑‍🤝‍🧑' },
};
const TITLE: Record<string, string> = { charge: 'المحكمة انعقدت!', prosecution: 'مرافعة الادّعاء', defense: 'مرافعة الدفاع', questions: 'مرحلة الأسئلة', vote: 'الحكم', verdict: 'قرار المحكمة' };
const KIND: Record<Rec['kind'], string> = { argue: '🗣', evidence: '📎 دليل', challenge: '⚠ طعن بالدليل', question: '❓', answer: '💬', objection: '✋ اعتراض', ruling: '🔨' };

export function KhabsaCourtGame({ view }: { view: RoomView }) {
  const g = useG<V>(view);
  const act = useGameAction();
  const { byId, name } = useMembers(view);
  const role = g.myRole;
  const defendant = Object.keys(g.roles).find((p) => g.roles[p] === 'defendant');
  const hasLawyer = Object.values(g.roles).includes('lawyer');
  const canArgue = (g.phase === 'prosecution' && role === 'prosecutor') || (g.phase === 'defense' && (role === 'lawyer' || (role === 'defendant' && !hasLawyer) || role === 'defendant'));
  const canAnswer = g.phase === 'questions' && (role === 'defendant' || role === 'lawyer');
  const canAsk = g.phase === 'questions' && (role === 'judge' || role === 'jury' || role === 'prosecutor');
  const canObject = ['prosecution', 'defense', 'questions'].includes(g.phase) && role && role !== 'judge' && g.objectionsLeft > 0 && g.record.length > 0 && !g.pendingObjection;
  const speaksNow = (g.phase === 'prosecution' && role === 'prosecutor') || (g.phase === 'defense' && (role === 'lawyer' || role === 'defendant'));

  const roles = (
    <div className="mb-4 flex flex-wrap justify-center gap-2" data-testid="court-roles">
      {g.players.map((p) => {
        const r = g.roles[p];
        return (
          <span key={p} className={cx('chip gap-1.5', p === view.you && 'ring-2 ring-[#ffc42e]')}>
            {r ? ROLE[r].emoji : '👀'} <b>{r ? ROLE[r].name : 'متفرج'}</b> · {name(p)}
          </span>
        );
      })}
    </div>
  );

  if (g.phase === 'verdict' && g.verdict) {
    const v = g.verdict.verdict;
    return (
      <div>
        <PhaseHeader game={g} title={v === 'guilty' ? 'مذنب!' : 'بريء!'} subtitle={g.verdict.decidedBy === 'judge' ? 'القاضي حسم' : 'المحلفين حكموا'} total={13} />
        <Cream label="التهمة">{g.accusation}</Cream>
        <div className="card mb-4 flex flex-col items-center gap-2 p-5 text-center">
          <Gavel className="size-10 animate-pop text-volt-300" aria-hidden />
          <PlayerTag m={byId.get(defendant ?? '')} size={56} />
          <p className="font-display text-4xl" data-testid="court-verdict">{v === 'guilty' ? 'المحكمة وجدت المتهم مذنب' : 'المحكمة برّأت المتهم'}</p>
        </div>
        {Object.keys(g.verdict.votes).length > 0 && (
          <div className="card p-3 text-sm">
            {Object.entries(g.verdict.votes).map(([p, vote]) => <p key={p}>{name(p)}: <b>{vote === 'guilty' ? 'مذنب' : 'بريء'}</b></p>)}
          </div>
        )}
        <PointsChips points={g.verdict.roundPoints} view={view} />
      </div>
    );
  }

  return (
    <div>
      <PhaseHeader game={g} title={TITLE[g.phase] ?? 'محكمة خبصة'} subtitle={role ? `دورك: ${ROLE[role].name}` : undefined} total={g.phaseSeconds ?? 50} />
      {roles}
      <Cream label={`التهمة ضد ${name(defendant)}`} testId="court-accusation">{g.accusation}</Cream>
      {!g.me.isPlayer && <Spectator />}
      <VoiceHint text="الترافع بالصوت أحلى، والنص المكتوب بيتسجّل بمحضر المحكمة." />

      {(g.evidence.length > 0 || g.hand.length > 0) && (
        <div className="card mb-3 p-3" data-testid="court-evidence">
          <p className="mb-1 font-bold">الأدلة المعروضة <span className="text-xs font-normal text-ink-400">(باقي {g.evidenceLeft} مخفية)</span></p>
          {g.evidence.map((e) => (
            <p key={e.idx} className={cx('text-sm', e.challenged && 'line-through opacity-70')}>📎 {e.text}{e.challenged && ' (مطعون فيه)'}</p>
          ))}
          {g.phase === 'prosecution' && g.hand.length > 0 && role === 'prosecutor' && (
            <div className="mt-2 flex flex-wrap gap-2">
              {g.hand.map((h) => (
                <Button key={h.idx} size="sm" variant="volt" onClick={() => void act('present', { idx: h.idx })} data-testid={`present-${h.idx}`}>اعرض: {h.text}</Button>
              ))}
            </div>
          )}
          {g.phase === 'defense' && (role === 'lawyer' || (role === 'defendant' && !hasLawyer)) && g.evidence.some((e) => !e.challenged) && (
            <div className="mt-2 flex flex-wrap gap-2">
              {g.evidence.filter((e) => !e.challenged).map((e) => (
                <Button key={e.idx} size="sm" variant="secondary" onClick={() => void act('challenge', { idx: e.idx })}>اطعن: {e.text}</Button>
              ))}
            </div>
          )}
        </div>
      )}

      <div className="card mb-3 max-h-72 space-y-1.5 overflow-y-auto p-3" data-testid="court-record" aria-live="polite">
        <p className="flex items-center gap-2 font-bold"><Scale className="size-5 text-volt-300" /> محضر المحكمة</p>
        {g.record.length === 0 && <p className="text-sm text-ink-400">لسا ما حدا حكى.</p>}
        {g.record.map((r) => (
          <p key={r.id} className={cx('text-sm', r.struck && 'line-through opacity-60', r.kind === 'objection' && 'font-bold text-zing-400', r.kind === 'ruling' && 'font-bold text-volt-300')}>
            <span className="me-1">{KIND[r.kind]}</span><b>{name(r.by)}</b>: {r.text}
            {r.kind === 'objection' && <span className="ms-2 text-xs">{r.sustained === undefined ? '(بانتظار القاضي)' : r.sustained ? '(مقبول)' : '(مرفوض)'}</span>}
          </p>
        ))}
      </div>

      {role === 'judge' && g.pendingObjection != null && (
        <div className="card mb-3 border-2 border-zing-500 p-3 text-center" role="alert">
          <p className="mb-2 font-bold">في اعتراض! قرارك يا حضرة القاضي:</p>
          <div className="flex justify-center gap-2">
            <Button onClick={() => void act('rule', { sustained: true })} data-testid="sustain">مقبول</Button>
            <Button variant="secondary" onClick={() => void act('rule', { sustained: false })} data-testid="overrule">مرفوض</Button>
          </div>
        </div>
      )}

      {canArgue && <TextBox placeholder={g.phase === 'prosecution' ? 'مرافعتك' : 'دفاعك'} max={220} label="قدّم" clearOnSend testId="argue-input" onSend={async (t) => (await act('argue', { text: t })).ok} />}
      {canAsk && <TextBox placeholder="سؤالك" max={140} label="اسأل" clearOnSend testId="court-ask" className="mt-2" onSend={async (t) => (await act('ask', { text: t })).ok} />}
      {canAnswer && <TextBox placeholder="جوابك" max={200} label="جاوب" clearOnSend testId="court-answer" className="mt-2" onSend={async (t) => (await act('answer', { text: t })).ok} />}

      <div className="mt-3 flex flex-wrap justify-center gap-2">
        {canObject && (
          <Button variant="danger" icon={<Hand className="size-4" />} onClick={() => void act('object', { text: 'اعتراض يا حضرة القاضي!' })} data-testid="object-btn">
            اعتراض! <bdi dir="ltr">({g.objectionsLeft})</bdi>
          </Button>
        )}
        {(speaksNow || (g.phase === 'questions' && role === 'judge')) && (
          <Button variant="secondary" onClick={() => void act('done')} data-testid="court-done">{g.phase === 'questions' ? 'خلصت الأسئلة، للحكم' : 'خلصت مرافعتي'}</Button>
        )}
      </div>

      {g.phase === 'vote' && (
        <div className="mt-4">
          {g.me.canVote ? (
            <div className="mx-auto flex max-w-sm gap-3">
              {(['guilty', 'innocent'] as const).map((v) => (
                <Button key={v} className={cx('flex-1', g.me.voted === v && 'ring-4 ring-[#ffc42e]')} variant={v === 'guilty' ? 'danger' : 'primary'} onClick={() => void act('vote', { verdict: v })} data-testid={`court-vote-${v}`}>
                  {v === 'guilty' ? 'مذنب' : 'بريء'}
                </Button>
              ))}
            </div>
          ) : (
            <p className="text-center text-ink-300">{role === 'defendant' ? 'المحكمة عم تقرر مصيرك...' : 'المحلفين عم يقرروا...'}</p>
          )}
          <p className="mt-2 text-center text-sm text-ink-400"><bdi dir="ltr">{g.votedCount}/{g.voterCount}</bdi> صوّتوا</p>
        </div>
      )}
    </div>
  );
}
