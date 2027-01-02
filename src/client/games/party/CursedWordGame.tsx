import { useState } from 'react';
import { Flame, Skull } from 'lucide-react';
import type { RoomView } from '../../../shared/protocol.ts';
import { Button, cx } from '../../components/ui.tsx';
import { PhaseHeader, PlayerTag, useGameAction, useMembers } from '../../room/common.tsx';
import { Spectator, VoiceHint, YesNo, useG, useSecondsTo } from './ui.tsx';

interface V {
  words: Record<string, string>;
  me: { isPlayer: boolean };
  report: null | { id: number; reporter: string; target: string; trapper: string | null; until: number; word: string | null; myVote: boolean | null; canVote: boolean; voted: number; needed: number };
  log: { id: number; kind: 'burn' | 'reject' | 'auto'; target: string; reporter: string | null; trapper: string | null; word: string | null }[];
  burns: Record<string, number>;
  cooldownUntil: number;
}

export function CursedWordGame({ view }: { view: RoomView }) {
  const g = useG<V>(view);
  const act = useGameAction();
  const { byId, name } = useMembers(view);
  const [picking, setPicking] = useState<string | null>(null);
  const wait = useSecondsTo(g.me.isPlayer ? g.cooldownUntil : null);
  const left = useSecondsTo(g.report?.until);
  const others = g.players.filter((p) => p !== view.you);

  return (
    <div>
      <PhaseHeader game={g} title="الكلمة الملعونة" subtitle="كلمتك الممنوعة مخفية عنك، والكل شايفها!" total={300} />
      <VoiceHint text="احكوا بالصوت واصطادوا بعض." />
      {!g.me.isPlayer && <Spectator />}
      <div className="grid gap-2 sm:grid-cols-2" data-testid="cursed-grid">
        {g.players.map((p) => {
          const mine = p === view.you;
          return (
            <div key={p} className={cx('card flex items-center gap-3 p-3', mine && 'ring-3 ring-volt-400')}>
              <PlayerTag m={byId.get(p)} size={36} sub={g.burns[p] ? `انحرق ${g.burns[p]} مرات` : undefined} />
              <span className="ms-auto rounded-xl bg-onaccent px-3 py-1.5 font-display text-2xl text-gold-300" data-testid={mine ? 'my-word' : `word-${p}`}>
                {mine ? '؟؟؟' : g.words[p]}
              </span>
            </div>
          );
        })}
      </div>

      {g.report ? (
        <div className="card mt-4 border-2 border-zing-500 p-4 text-center" data-testid="report-card" role="alert">
          <p className="font-display text-2xl">
            <Skull className="me-1 inline size-6 text-zing-300" /> {name(g.report.reporter)} بيقول إنّ {name(g.report.target)} قال كلمته!
          </p>
          {g.report.word ? <p className="mt-1 text-lg">الكلمة: <b className="text-volt-300">{g.report.word}</b></p> : <p className="mt-1 text-ink-400">إنت المبلَّغ عنك، الباقي بيحكموا.</p>}
          {g.report.trapper && <p className="text-sm text-ink-300">الفخ من: {name(g.report.trapper)}</p>}
          <p className="mt-2 text-sm text-ink-400">باقي <bdi dir="ltr">{left}</bdi> ثانية · صوّتوا <bdi dir="ltr">{g.report.voted}/{g.report.needed}</bdi></p>
          {g.report.canVote && (
            <div className="mt-3">
              <p className="mb-2 font-bold">سمعتوه فعلاً قالها؟</p>
              <YesNo yesLabel="أيوه قالها" noLabel="لأ" onYes={() => void act('verify', { id: g.report!.id, yes: true })} onNo={() => void act('verify', { id: g.report!.id, yes: false })} />
            </div>
          )}
          {g.report.myVote != null && !g.report.canVote && <p className="mt-2 text-sm">صوتك: {g.report.myVote ? 'قالها' : 'ما قالها'}</p>}
        </div>
      ) : (
        g.me.isPlayer && (
          <div className="card mt-4 p-4">
            <p className="mb-2 text-center font-bold">سمعت حدا قال كلمته؟</p>
            <div className="flex flex-wrap justify-center gap-2">
              {others.map((p) => (
                <Button key={p} size="sm" variant={picking === p ? 'primary' : 'secondary'} onClick={() => setPicking(picking === p ? null : p)} aria-pressed={picking === p} data-testid={`report-pick-${p}`}>
                  {name(p)}
                </Button>
              ))}
            </div>
            <div className="mt-3 text-center">
              <Button
                icon={<Flame className="size-5" />}
                disabled={!picking || wait > 0}
                onClick={async () => {
                  const r = await act('report', { target: picking });
                  if (r.ok) setPicking(null);
                }}
                data-testid="report-btn"
              >
                {wait > 0 ? `استنى ${wait} ث` : 'قالها!'}
              </Button>
            </div>
          </div>
        )
      )}

      {g.log.length > 0 && (
        <ul className="card mt-4 space-y-1 p-3 text-sm" data-testid="cursed-log">
          {[...g.log].reverse().map((l) => (
            <li key={l.id}>
              {l.kind === 'reject' ? <>🚫 بلاغ {name(l.reporter)} على {name(l.target)} انرفض</> : <>🔥 {name(l.target)} انحرق بكلمة <b>{l.word}</b>{l.kind === 'auto' ? ' (كتبها بالشات)' : l.reporter ? ` (كشفه ${name(l.reporter)})` : ''}</>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
