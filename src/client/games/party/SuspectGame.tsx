import { useState } from 'react';
import { Gavel, Search } from 'lucide-react';
import type { RoomView } from '../../../shared/protocol.ts';
import { Button, cx } from '../../components/ui.tsx';
import { PhaseHeader, PlayerTag, SecretCard, useGameAction, useMembers } from '../../room/common.tsx';
import { Cream, PointsChips, Spectator, TextBox, VoiceHint, useG } from './ui.tsx';

type Verdict = 'guilty' | 'innocent';
interface V {
  accused: string;
  crime: string;
  category: string;
  me: { isPlayer: boolean; isAccused: boolean; truth: Verdict | null; clues: string[]; voted: Verdict | null; ready: boolean; askedCount: number };
  qa: { id: number; from: string; q: string; a: string | null }[];
  statement: string;
  votedCount: number;
  voteTotal: number;
  readyCount: number;
  reveal: null | { truth: Verdict; outcome: Verdict | 'hung'; twist: string; votes: Record<string, Verdict>; allClues: { player: string; clues: { text: string; genuine: boolean }[] }[] | null; roundPoints: Record<string, number> };
}

const TITLE: Record<string, string> = { brief: 'القضية', interrogate: 'استجوبوه!', defense: 'كلمة المتهم الأخيرة', vote: 'مذنب ولا بريء؟', verdict: 'الحكم' };

export function SuspectGame({ view }: { view: RoomView }) {
  const g = useG<V>(view);
  const act = useGameAction();
  const { byId, name } = useMembers(view);
  const [answer, setAnswer] = useState<Record<number, string>>({});
  const accusedM = byId.get(g.accused);
  const jury = g.players.filter((p) => p !== g.accused);

  const header = <PhaseHeader game={g} title={TITLE[g.phase] ?? 'المتهم البريء'} subtitle={g.me.isAccused ? 'إنت المتهم!' : `المتهم: ${name(g.accused)}`} total={g.phaseSeconds ?? 60} />;
  const crime = (
    <Cream label={`التهمة · ${accusedM ? accusedM.name : ''}`} testId="suspect-crime">
      {g.crime}
    </Cream>
  );

  if (g.phase === 'brief') {
    return (
      <div>
        {header}
        {crime}
        {!g.me.isPlayer ? (
          <Spectator />
        ) : g.me.isAccused ? (
          <SecretCard tone={g.me.truth === 'guilty' ? 'brand' : 'volt'} testId="truth-card">
            <p className="text-sm text-white/75">الحقيقة (سر!)</p>
            <p className="mt-2 font-display text-4xl">{g.me.truth === 'guilty' ? 'إنت مذنب فعلاً 😈' : 'إنت بريء 😇'}</p>
            <p className="mt-2 text-sm text-white/85">{g.me.truth === 'guilty' ? 'دافع بذكاء وخلّيهم يصدّقوا إنك بريء.' : 'اقنعهم، بالرغم من كل الأدلة.'}</p>
          </SecretCard>
        ) : (
          <SecretCard tone="zing" testId="clue-card">
            <p className="text-sm text-white/75">أدلتك (سرية، وممكن تكون مضلّلة)</p>
            {g.me.clues.map((c, i) => (
              <p key={i} className="mt-2 font-display text-2xl leading-snug">🔎 {c}</p>
            ))}
          </SecretCard>
        )}
      </div>
    );
  }

  if (g.phase === 'interrogate') {
    return (
      <div>
        {header}
        {crime}
        <VoiceHint text="اسألوه بالصوت كمان، بس الأسئلة المكتوبة بتنسجّل هون." />
        {!g.me.isAccused && g.me.isPlayer && (
          <details className="card mb-4 p-3" open={false}>
            <summary className="cursor-pointer font-bold">أدلتي (سرية)</summary>
            {g.me.clues.map((c, i) => (
              <p key={i} className="mt-1 text-volt-200">🔎 {c}</p>
            ))}
          </details>
        )}
        <div className="space-y-2" data-testid="qa-list">
          {g.qa.length === 0 && <p className="text-center text-ink-400">ما حدا سأل لسا. ابدأ!</p>}
          {g.qa.map((x) => (
            <div key={x.id} className="card p-3">
              <p className="flex items-center gap-2 text-sm"><Search className="size-4 text-volt-300" /> <b>{name(x.from)}</b>: {x.q}</p>
              {x.a ? (
                <p className="mt-1 ps-6 font-bold text-volt-200">المتهم: {x.a}</p>
              ) : g.me.isAccused ? (
                <div className="mt-2 flex gap-2 ps-6">
                  <input className="field" placeholder="جاوب..." maxLength={160} value={answer[x.id] ?? ''} onChange={(e) => setAnswer((a) => ({ ...a, [x.id]: e.target.value }))} data-testid={`answer-${x.id}`} />
                  <Button disabled={!answer[x.id]?.trim()} onClick={async () => { const r = await act('answer', { id: x.id, text: answer[x.id] }); if (r.ok) setAnswer((a) => ({ ...a, [x.id]: '' })); }}>جاوب</Button>
                </div>
              ) : (
                <p className="mt-1 ps-6 text-sm text-ink-400">بانتظار جواب المتهم...</p>
              )}
            </div>
          ))}
        </div>
        {g.me.isPlayer && !g.me.isAccused && (
          <div className="mt-4 space-y-3">
            <TextBox placeholder="سؤالك للمتهم" max={120} label="اسأل" clearOnSend testId="ask-input" onSend={async (t) => (await act('ask', { text: t })).ok} />
            <p className="text-center text-xs text-ink-400">سألت <bdi dir="ltr">{g.me.askedCount}/4</bdi></p>
            <div className="text-center">
              <Button variant="secondary" disabled={g.me.ready} onClick={() => void act('ready')} data-testid="ready-defense">{g.me.ready ? 'بانتظار الباقي...' : 'خلّصت أسئلتي'}</Button>
              <p className="mt-2 text-sm text-ink-400">جاهزين للدفاع <bdi dir="ltr">{g.readyCount}/{jury.length}</bdi></p>
            </div>
          </div>
        )}
      </div>
    );
  }

  if (g.phase === 'defense') {
    return (
      <div>
        {header}
        {crime}
        {g.me.isAccused ? (
          <div className="space-y-3">
            <p className="text-center font-bold">اكتب دفاعك الأخير (الباقي بيقرأه قبل التصويت)</p>
            <TextBox placeholder="دفاعي" max={300} label="احفظ" resend="عدّل" sent={g.statement || null} testId="defense-input" onSend={async (t) => (await act('defend', { text: t })).ok} />
            <div className="text-center"><Button onClick={() => void act('defend-done')} data-testid="defense-done">خلصت، يلا نصوّت</Button></div>
          </div>
        ) : (
          <div className="card p-4 text-center">
            <p className="text-sm text-ink-400">المتهم بيكتب دفاعه...</p>
            {g.statement && <p className="mt-2 text-lg font-bold">«{g.statement}»</p>}
          </div>
        )}
      </div>
    );
  }

  if (g.phase === 'vote') {
    return (
      <div>
        {header}
        {crime}
        {g.statement && <div className="card mb-4 p-4 text-center"><p className="text-xs text-ink-400">دفاع المتهم</p><p className="mt-1 font-bold">«{g.statement}»</p></div>}
        {g.me.isPlayer && !g.me.isAccused ? (
          <div className="mx-auto flex max-w-sm gap-3">
            {(['guilty', 'innocent'] as Verdict[]).map((v) => (
              <Button key={v} className={cx('flex-1', g.me.voted === v && 'ring-4 ring-[#ffc42e]')} variant={v === 'guilty' ? 'danger' : 'primary'} onClick={() => void act('vote', { verdict: v })} data-testid={`verdict-${v}`}>
                {v === 'guilty' ? 'مذنب' : 'بريء'}
              </Button>
            ))}
          </div>
        ) : (
          <p className="text-center text-ink-300">{g.me.isAccused ? 'الجماعة عم تحكم عليك...' : 'عم يصوّتوا...'}</p>
        )}
        <p className="mt-3 text-center text-sm text-ink-400"><bdi dir="ltr">{g.votedCount}/{g.voteTotal}</bdi> صوّتوا</p>
      </div>
    );
  }

  // verdict
  const r = g.reveal;
  if (!r) return null;
  const truthLabel = r.truth === 'guilty' ? 'كان مذنب فعلاً!' : 'كان بريء فعلاً!';
  return (
    <div>
      {header}
      <div className="card mb-4 flex flex-col items-center gap-2 p-5 text-center">
        <div className="animate-pop"><PlayerTag m={accusedM} size={64} /></div>
        <p className="font-display text-3xl">{r.outcome === 'hung' ? 'الحكم: ما قدروا يقرروا' : r.outcome === 'guilty' ? 'الحكم: مذنب' : 'الحكم: بريء'}</p>
        <p className={cx('flex items-center gap-2 text-xl font-bold', r.outcome === r.truth ? 'text-lime-400' : 'text-zing-400')}><Gavel className="size-5" /> {truthLabel}</p>
        <p className="mt-1 text-volt-200">{r.twist}</p>
      </div>
      {r.allClues && (
        <div className="card p-4">
          <p className="mb-2 font-bold">كل الأدلة</p>
          {r.allClues.flatMap((x) => x.clues.map((c, i) => (
            <p key={`${x.player}${i}`} className="text-sm">
              <span className={cx('me-2 rounded-md px-1.5 py-0.5 text-xs font-bold', c.genuine ? 'bg-lime-400 text-[#1d1518]' : 'bg-zing-500 text-[#fff]')}>{c.genuine ? 'صحيح' : 'مضلّل'}</span>
              {name(x.player)}: {c.text}
            </p>
          )))}
        </div>
      )}
      <div className="card mt-4 p-4 text-sm">
        {Object.entries(r.votes).map(([v, t]) => <p key={v}>{name(v)} صوّت: <b>{t === 'guilty' ? 'مذنب' : 'بريء'}</b></p>)}
      </div>
      <PointsChips points={r.roundPoints} view={view} />
    </div>
  );
}
