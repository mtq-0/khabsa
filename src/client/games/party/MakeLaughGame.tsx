import { Laugh, Meh } from 'lucide-react';
import type { RoomView } from '../../../shared/protocol.ts';
import { Button } from '../../components/ui.tsx';
import { PhaseHeader, PlayerTag, SecretCard, useGameAction, useMembers } from '../../room/common.tsx';
import { Cream, HostNext, PointsChips, Spectator, VoiceHint, useG } from './ui.tsx';

interface V {
  target: string;
  prompt: { category: string; categoryName: string; difficulty: string; text: string } | null;
  me: { isPlayer: boolean; isTarget: boolean; claimed: boolean };
  claims: { id: number; by: string; vouches: string[]; vouched: boolean }[];
  needed: number;
  outcome: null | { kind: 'laughed' | 'survived'; by: string | null; vouchers: string[] };
  roundPoints: Record<string, number> | null;
}

export function MakeLaughGame({ view }: { view: RoomView }) {
  const g = useG<V>(view);
  const act = useGameAction();
  const { byId, name } = useMembers(view);
  const targetM = byId.get(g.target);
  const title = g.phase === 'ready' ? 'استعدوا!' : g.phase === 'perform' ? (g.me.isTarget ? 'خلّيك جدّي!' : 'ضحّكوه!') : g.outcome?.kind === 'laughed' ? 'ضحك! 😂' : 'صمد! 🗿';

  return (
    <div>
      <PhaseHeader game={g} title={title} subtitle={`المستهدف: ${name(g.target)}`} total={g.phaseSeconds ?? 50} />
      <div className="mb-3 flex justify-center"><PlayerTag m={targetM} size={52} highlight sub="لازم يضل جدّي" /></div>
      {g.prompt && (
        <Cream label={`التحدي · ${g.prompt.categoryName}`} testId="laugh-prompt">
          {g.me.isTarget && g.phase !== 'result' ? 'الباقي عندهم تحدي لتضحكوه... ضل جدّي وما تبتسم!' : g.prompt.text}
        </Cream>
      )}
      {g.phase === 'ready' && <VoiceHint text="افتحوا المايك: التحدي بيشتغل أحلى بالصوت." />}
      {!g.me.isPlayer && <Spectator />}

      {g.phase === 'perform' && (
        <>
          <VoiceHint text="سمّعوه، قلّدوا، احكوا نكتة." />
          {g.me.isTarget ? (
            <SecretCard tone="volt" testId="target-card">
              <p className="font-display text-3xl">ضل جدّي 🗿</p>
              <p className="mt-2 text-sm text-white/85">إذا ضحكت بصدق، كبس اسم اللي ضحّكك.</p>
              <div className="mt-3 flex flex-wrap justify-center gap-2">
                {g.players.filter((p) => p !== view.you).map((p) => (
                  <Button key={p} size="sm" variant="volt" icon={<Laugh className="size-4" />} onClick={() => void act('laughed', { by: p })} data-testid={`laughed-${p}`}>{name(p)}</Button>
                ))}
              </div>
            </SecretCard>
          ) : (
            g.me.isPlayer && (
              <div className="text-center">
                <Button disabled={g.me.claimed} icon={<Laugh className="size-5" />} onClick={() => void act('claim')} data-testid="laugh-claim">{g.me.claimed ? 'بانتظار تأكيده...' : 'ضحّكته!'}</Button>
              </div>
            )
          )}
          {g.claims.length > 0 && (
            <ul className="mt-4 space-y-2" data-testid="laugh-claims">
              {g.claims.map((c) => (
                <li key={c.id} className="card flex flex-wrap items-center gap-3 p-3">
                  <PlayerTag m={byId.get(c.by)} size={30} sub={`${c.vouches.length} أيّدوا`} />
                  <span className="ms-auto flex gap-2">
                    {g.me.isTarget ? (
                      <>
                        <Button size="sm" onClick={() => void act('laughed', { by: c.by })} data-testid={`confirm-${c.id}`}>أيوه ضحكت</Button>
                        <Button size="sm" variant="secondary" icon={<Meh className="size-4" />} onClick={() => void act('reject', { id: c.id })}>لأ</Button>
                      </>
                    ) : (
                      g.me.isPlayer && c.by !== view.you && <Button size="sm" variant={c.vouched ? 'volt' : 'secondary'} disabled={c.vouched} onClick={() => void act('vouch', { id: c.id })} data-testid={`vouch-${c.id}`}>{c.vouched ? 'أيّدت ✓' : 'أيّده، ضحك!'}</Button>
                    )}
                  </span>
                </li>
              ))}
              <li className="text-center text-xs text-ink-400">إذا أيّده <bdi dir="ltr">{g.needed}</bdi> وانتظرنا 10 ثواني بدون رد، بينحسب.</li>
            </ul>
          )}
        </>
      )}

      {g.phase === 'result' && g.outcome && (
        <div className="card animate-pop p-5 text-center" data-testid="laugh-outcome">
          {g.outcome.kind === 'laughed' ? (
            <>
              <p className="font-display text-3xl">{name(g.target)} ضحك بسبب {name(g.outcome.by)}! 😂</p>
              {g.outcome.vouchers.length > 0 && <p className="mt-1 text-sm text-ink-300">أيّده: {g.outcome.vouchers.map((p) => name(p)).join('، ')}</p>}
            </>
          ) : (
            <p className="font-display text-3xl">{name(g.target)} صمد! وجه خشب 🗿 (+3)</p>
          )}
        </div>
      )}
      {g.phase === 'result' && <PointsChips points={g.roundPoints} view={view} />}
      {g.phase === 'result' && <HostNext view={view} label={g.round >= g.totalRounds ? 'النتيجة النهائية' : 'الدور الجاي ←'} />}
    </div>
  );
}
