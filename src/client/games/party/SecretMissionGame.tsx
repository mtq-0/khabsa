import { useState } from 'react';
import { Eye, Search } from 'lucide-react';
import type { RoomView } from '../../../shared/protocol.ts';
import { Button, cx } from '../../components/ui.tsx';
import { PhaseHeader, PlayerTag, SecretCard, useGameAction, useMembers } from '../../room/common.tsx';
import { HostNext, PointsChips, Spectator, VoiceHint, YesNo, useG, useSecondsTo } from './ui.tsx';

interface V {
  me: { isPlayer: boolean; role: 'agent' | 'observer' | null; mission: { text: string; points: number; exposed: boolean } | null; status: string | null; accused: string[]; accuseLeft: number; cooldownUntil: number };
  claim: null | { id: number; claimer: string; text: string; until: number; canVote: boolean; voted: number; needed: number };
  log: { id: number; kind: 'done' | 'rejected' | 'hit' | 'miss'; actor: string; target: string | null; text: string | null }[];
  agents: number;
  reveal: null | { player: string; role: string; text: string | null; points: number; status: string; exposed: boolean }[];
  roundPoints: Record<string, number> | null;
}

const STATUS: Record<string, string> = { done: 'نفّذها ✅', rejected: 'انرفضت ❌', pending: 'ما نفّذها', claiming: 'كان عم يعلن', observer: 'مراقب' };

export function SecretMissionGame({ view }: { view: RoomView }) {
  const g = useG<V>(view);
  const act = useGameAction();
  const { byId, name } = useMembers(view);
  const [target, setTarget] = useState<string | null>(null);
  const wait = useSecondsTo(g.me.isPlayer ? g.me.cooldownUntil : null);
  const left = useSecondsTo(g.claim?.until);

  if (g.phase === 'reveal' && g.reveal) {
    return (
      <div>
        <PhaseHeader game={g} title="انكشفت المهام!" total={14} />
        <div className="grid gap-2 sm:grid-cols-2" data-testid="mission-reveal">
          {g.reveal.map((x) => (
            <div key={x.player} className="card p-3">
              <PlayerTag m={byId.get(x.player)} size={32} sub={STATUS[x.status] ?? x.status} />
              <p className="mt-2 font-bold text-volt-200">{x.text ?? 'كان مراقب بدون مهمة 🕶'}</p>
              {x.text && <p className="text-xs text-ink-400">{x.points} نقاط{x.exposed ? ' (انكشف قبل الإنجاز)' : ''}</p>}
            </div>
          ))}
        </div>
        <PointsChips points={g.roundPoints} view={view} />
        <HostNext view={view} label={g.round >= g.totalRounds ? 'النتيجة النهائية' : 'الجولة الجاية ←'} />
      </div>
    );
  }

  const others = g.players.filter((p) => p !== view.you);
  return (
    <div>
      <PhaseHeader game={g} title="المهمة السرية" subtitle={`${g.agents} من ${g.players.length} معهم مهمة`} total={300} />
      <VoiceHint text="احكوا بالصوت ونفّذوا مهامكم بدون ما حدا يحس." />
      {!g.me.isPlayer ? (
        <Spectator />
      ) : g.me.role === 'observer' ? (
        <SecretCard tone="volt" testId="observer-card">
          <p className="text-sm text-white/75">إنت مراقب هالجولة</p>
          <p className="mt-2 font-display text-3xl">ما معك مهمة 🕶</p>
          <p className="mt-2 text-sm text-white/85">دوّر مين معه مهمة واتهمه. الاتهام الصح +2.</p>
        </SecretCard>
      ) : (
        <SecretCard tone="zing" testId="mission-card">
          <p className="text-sm text-white/75">مهمتك السرية · {g.me.mission?.points} نقاط{g.me.mission?.exposed ? ' (انكشفت، النص)' : ''}</p>
          <p className="mt-2 font-display text-3xl leading-snug">{g.me.mission?.text}</p>
          {g.me.status === 'pending' && (
            <Button className="mt-4" variant="volt" icon={<Eye className="size-5" />} disabled={!!g.claim} onClick={() => void act('claim')} data-testid="claim-btn">نفّذتها!</Button>
          )}
          {g.me.status === 'done' && <p className="mt-3 font-bold text-lime-300">تأكدت ✅</p>}
          {g.me.status === 'rejected' && <p className="mt-3 font-bold text-white/85">رفضوها ❌</p>}
        </SecretCard>
      )}

      {g.claim && (
        <div className="card mt-4 border-2 border-[#ffc42e] p-4 text-center" role="alert" data-testid="claim-card">
          <p className="font-display text-2xl">{name(g.claim.claimer)} بيقول إنه نفّذ مهمته!</p>
          <p className="mt-2 rounded-xl bg-[#fff6e3] p-3 font-display text-2xl text-[#1d1518]">{g.claim.text}</p>
          <p className="mt-2 text-sm text-ink-400">باقي <bdi dir="ltr">{left}</bdi> ثانية · صوّتوا <bdi dir="ltr">{g.claim.voted}/{g.claim.needed}</bdi></p>
          {g.claim.canVote ? (
            <div className="mt-3">
              <p className="mb-2 font-bold">فعلاً صار هيك بالحكي؟</p>
              <YesNo yesLabel="أيوه صار" noLabel="لأ ما صار" onYes={() => void act('confirm', { id: g.claim!.id, yes: true })} onNo={() => void act('confirm', { id: g.claim!.id, yes: false })} />
            </div>
          ) : g.claim.claimer === view.you ? (
            <p className="mt-2 text-sm">الباقي عم يحكموا على إنجازك...</p>
          ) : null}
        </div>
      )}

      {g.me.isPlayer && (
        <div className="card mt-4 p-4">
          <p className="mb-2 flex items-center justify-center gap-2 text-center font-bold"><Search className="size-5 text-volt-300" /> شاكّ بحدا؟ اتهمه إنه معه مهمة</p>
          <div className="flex flex-wrap justify-center gap-2">
            {others.map((p) => (
              <Button key={p} size="sm" variant={target === p ? 'primary' : 'secondary'} disabled={g.me.accused.includes(p)} onClick={() => setTarget(target === p ? null : p)} aria-pressed={target === p} data-testid={`accuse-pick-${p}`}>
                {name(p)}
              </Button>
            ))}
          </div>
          <div className="mt-3 text-center">
            <Button disabled={!target || wait > 0 || g.me.accuseLeft <= 0} onClick={async () => { const r = await act('accuse', { target }); if (r.ok) setTarget(null); }} data-testid="accuse-btn">
              {wait > 0 ? `استنى ${wait} ث` : 'اتهمه!'}
            </Button>
            <p className="mt-1 text-xs text-ink-400">باقي لك <bdi dir="ltr">{g.me.accuseLeft}</bdi> اتهامات. الاتهام الغلط -1.</p>
          </div>
        </div>
      )}

      {g.log.length > 0 && (
        <ul className="card mt-4 space-y-1 p-3 text-sm" data-testid="mission-log">
          {[...g.log].reverse().map((l) => (
            <li key={l.id} className={cx(l.kind === 'hit' && 'text-lime-400', l.kind === 'miss' && 'text-zing-400')}>
              {l.kind === 'done' && <>✅ {name(l.actor)} نفّذ: {l.text}</>}
              {l.kind === 'rejected' && <>❌ إعلان {name(l.actor)} انرفض</>}
              {l.kind === 'hit' && <>🔎 {name(l.actor)} كشف إنّ {name(l.target)} معه مهمة!</>}
              {l.kind === 'miss' && <>🔎 {name(l.actor)} اتهم {name(l.target)} وكان غلطان</>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
