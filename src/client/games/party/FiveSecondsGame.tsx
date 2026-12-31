import { useEffect, useState } from 'react';
import type { RoomView } from '../../../shared/protocol.ts';
import { Button, cx } from '../../components/ui.tsx';
import { useRoomContext } from '../../lib/room.ts';
import { PhaseHeader, PlayerTag, useGameAction, useMembers } from '../../room/common.tsx';
import { Cream, DoneDots, HostNext, PointsChips, Spectator, VoiceHint, YesNo, useG } from './ui.tsx';

interface V {
  target: string;
  challenge: { text: string; category: string; categoryName: string; difficulty: string } | null;
  seconds: number;
  me: { isPlayer: boolean; isTarget: boolean; voted: boolean | null };
  typed: string[];
  typedDistinct: number;
  votedCount: number;
  votedBy: string[];
  judgeCount: number;
  result: null | { success: boolean | null; votes: Record<string, boolean>; roundPoints: Record<string, number> };
}

/** The big synchronized number: it counts down the server's deadline, so everybody sees the same second. */
function BigCount({ deadline }: { deadline: number | null }) {
  const { clockOffset } = useRoomContext();
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 80);
    return () => clearInterval(t);
  }, []);
  const left = deadline == null ? 0 : Math.max(0, deadline - (now + clockOffset));
  const sec = Math.ceil(left / 1000);
  return (
    <div className="my-4 text-center" role="timer" aria-live="off" data-testid="five-count">
      <span key={sec} className={cx('inline-block animate-pop font-display text-[7rem] leading-none tabular-nums sm:text-[10rem]', sec <= 2 ? 'text-zing-400' : 'text-volt-300')}>{sec}</span>
    </div>
  );
}

export function FiveSecondsGame({ view }: { view: RoomView }) {
  const g = useG<V>(view);
  const act = useGameAction();
  const { byId, name } = useMembers(view);
  const [list, setList] = useState(['', '', '']);
  useEffect(() => setList(['', '', '']), [g.round]);
  const send = (next: string[]) => void act('answers', { list: next });
  const targetM = byId.get(g.target);
  const judges = g.players.filter((p) => p !== g.target);
  const title = { ready: 'جاهز؟', answer: 'احكي!', verify: 'صح ولا غلط؟', result: g.result?.success ? 'نجح! ⚡' : 'ما نجح' }[g.phase] ?? 'خمس ثواني';

  return (
    <div>
      <PhaseHeader game={g} title={title} subtitle={`الدور على ${name(g.target)}`} total={g.phase === 'answer' ? g.seconds : 10} />
      <div className="mb-3 flex justify-center"><PlayerTag m={targetM} size={52} highlight /></div>
      {g.challenge && <Cream label={`التحدي · ${g.challenge.categoryName}${g.challenge.difficulty === 'h' ? ' · صعب' : ''}`} testId="five-challenge">{g.challenge.text}</Cream>}
      {!g.me.isPlayer && <Spectator />}

      {g.phase === 'ready' && (
        <div className="text-center">
          <VoiceHint text="احكي الإجابات بصوت عالي." />
          {g.me.isTarget ? (
            <Button size="lg" onClick={() => void act('go')} data-testid="five-go">يلا! ابدأ العدّ</Button>
          ) : (
            <p className="text-ink-300">استنوا {name(g.target)} يكبس "ابدأ"، أو بيبلّش لحاله...</p>
          )}
        </div>
      )}

      {g.phase === 'answer' && (
        <>
          <BigCount deadline={g.deadline} />
          {g.me.isTarget ? (
            <div className="mx-auto max-w-sm space-y-2" data-testid="five-inputs">
              <p className="text-center text-sm text-ink-300">احكي بصوتك، أو اكتب إذا بدك:</p>
              {list.map((v, i) => (
                <input key={i} className="field" value={v} maxLength={40} placeholder={`إجابة ${i + 1}`} autoFocus={i === 0} data-testid={`five-input-${i}`} onChange={(e) => { const n = list.slice(); n[i] = e.target.value; setList(n); send(n); }} aria-label={`إجابة ${i + 1}`} />
              ))}
            </div>
          ) : (
            <p className="text-center text-ink-300">استمعوا لـ {name(g.target)} وعدّوا الإجابات!</p>
          )}
        </>
      )}

      {g.phase === 'verify' && (
        <div className="space-y-3 text-center">
          {g.typed.length > 0 ? (
            <ol className="card mx-auto max-w-sm space-y-1 p-3 text-start" data-testid="five-typed">
              {g.typed.map((t, i) => <li key={i} className="font-display text-2xl">{i + 1}. {t}</li>)}
              {g.typed.length < 3 && <li className="text-sm text-zing-400">كتب {g.typed.length} بس.</li>}
              {g.typed.length > g.typedDistinct && <li className="text-sm text-zing-400">في إجابات مكررة.</li>}
            </ol>
          ) : (
            <p className="text-ink-300">اللي سمعتوه بالصوت هو اللي بيحسب.</p>
          )}
          {g.me.isTarget ? (
            <p className="text-ink-300">الشلة عم تحكم على إجاباتك...</p>
          ) : g.me.isPlayer ? (
            <>
              <p className="font-bold">قال ٣ إجابات صح بالوقت؟</p>
              <YesNo yesLabel="أيوه، صح" noLabel="لأ" mine={g.me.voted} onYes={() => void act('verdict', { ok: true })} onNo={() => void act('verdict', { ok: false })} />
            </>
          ) : null}
          <DoneDots view={view} players={judges} done={g.votedBy} label="حكموا" />
        </div>
      )}

      {g.phase === 'result' && g.result && (
        <div>
          <div className="card animate-pop p-5 text-center" data-testid="five-result">
            <p className="font-display text-4xl">{g.result.success ? `${name(g.target)} نجح بالتحدي! ⚡` : `${name(g.target)} ما لحق 😅`}</p>
          </div>
          <PointsChips points={g.result.roundPoints} view={view} />
          <HostNext view={view} label={g.round >= g.totalRounds ? 'النتيجة النهائية' : 'الدور الجاي ←'} />
        </div>
      )}
    </div>
  );
}
