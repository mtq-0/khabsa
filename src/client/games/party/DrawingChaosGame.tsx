import { useCallback, useEffect, useRef, useState } from 'react';
import { Laugh } from 'lucide-react';
import type { DrawSegment, RoomView } from '../../../shared/protocol.ts';
import { Button, cx } from '../../components/ui.tsx';
import { useRoomContext } from '../../lib/room.ts';
import { PhaseHeader, PlayerTag, useGameAction, useMembers } from '../../room/common.tsx';
import { ChaosBoard, DrawingView } from './ChaosBoard.tsx';
import { Cream, DoneDots, HostNext, Spectator, useG } from './ui.tsx';

type Input = { kind: 'sentence'; text: string } | { kind: 'draw'; segs: DrawSegment[] } | { kind: 'text'; text: string };
interface Item {
  by: string;
  kind: 'draw' | 'text';
  text: string;
  segs: DrawSegment[];
}
interface V {
  step: number;
  steps: number;
  task: 'draw' | 'describe' | null;
  me: { isPlayer: boolean; input?: Input | null; draft?: { text: string; segs: DrawSegment[] } | null; submitted?: boolean; myReact?: number | null };
  submittedBy: string[];
  reveal: null | { chain: number; chains: number; owner: string; sentence: string; items: Item[]; counts: Record<number, number> };
}

/** Sends the draft quietly while the player works, and once more just before the server's deadline. */
function useAutosave(deadline: number | null, send: () => void, enabled: boolean) {
  const { clockOffset } = useRoomContext();
  const sendRef = useRef(send);
  sendRef.current = send;
  useEffect(() => {
    if (!enabled || deadline == null) return;
    // 1.6 s before the server ends the step, using the server's clock
    const ms = deadline - (Date.now() + clockOffset) - 1600;
    const t = setTimeout(() => sendRef.current(), Math.max(0, ms));
    return () => clearTimeout(t);
  }, [deadline, clockOffset, enabled]);
}

function Step({ view, g }: { view: RoomView; g: ReturnType<typeof useG<V>> }) {
  const act = useGameAction();
  const draw = g.task === 'draw';
  const segs = useRef<DrawSegment[]>(g.me.draft?.segs ?? []);
  const text = useRef<string>(g.me.draft?.text ?? '');
  const [textState, setTextState] = useState(text.current);
  const [done, setDone] = useState(!!g.me.submitted);
  const dirty = useRef(false);
  const lastSave = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const save = useCallback(async () => {
    if (done) return;
    dirty.current = false;
    lastSave.current = Date.now();
    await act('save', draw ? { segs: segs.current } : { text: text.current });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [done, draw]);
  const queue = useCallback(() => {
    dirty.current = true;
    if (timer.current) clearTimeout(timer.current);
    // a quiet autosave: at most one every 2.5 s after the player stops
    timer.current = setTimeout(() => void save(), Math.max(1200, 2500 - (Date.now() - lastSave.current)));
  }, [save]);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  useAutosave(g.deadline, () => void save(), !done);

  const submit = async () => {
    if (timer.current) clearTimeout(timer.current);
    const r = await act('submit', draw ? { segs: segs.current } : { text: text.current });
    if (r.ok) setDone(true);
  };

  const inp = g.me.input;
  return (
    <div>
      <PhaseHeader game={g} title={draw ? 'ارسم' : 'وصّف الرسمة'} subtitle={`الخطوة ${g.step} من ${g.steps}`} total={draw ? 70 : 35} />
      {!g.me.isPlayer || !inp ? (
        <Spectator />
      ) : (
        <>
          {inp.kind === 'sentence' && <Cream label="ارسم هالجملة" testId="chaos-sentence">{inp.text}</Cream>}
          {inp.kind === 'text' && <Cream label="ارسم هالوصف" testId="chaos-text">{inp.text}</Cream>}
          {inp.kind === 'draw' && (
            <div className="mx-auto mb-4 max-w-xl">
              <p className="mb-1 text-center text-sm font-bold text-ink-300">وصّف شو شايف بجملة (بدون ما تعرف الأصل)</p>
              <DrawingView segs={inp.segs} label="الرسمة اللي لازم توصفها" />
            </div>
          )}
          {done ? (
            <div className="card p-5 text-center" data-testid="chaos-done">
              <p className="font-display text-2xl">انبعتت! بانتظار الباقي...</p>
              <p className="mt-1 text-sm text-ink-400">ما في داعي تعمل شي، خلّيك جاهز للخطوة الجاية.</p>
            </div>
          ) : draw ? (
            <>
              <ChaosBoard
                initial={segs.current}
                locked={false}
                onChange={(s) => {
                  segs.current = s;
                  queue();
                }}
                footer={
                  <div className="mt-3 text-center">
                    <Button onClick={() => void submit()} data-testid="chaos-submit">خلّصت الرسمة</Button>
                    <p className="mt-1 text-xs text-ink-400">إذا خلص الوقت بنبعتها لحالها.</p>
                  </div>
                }
              />
            </>
          ) : (
            <form className="mx-auto max-w-md space-y-3" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
              <textarea
                className="field min-h-24"
                placeholder="شو شايف بالرسمة؟ اكتب بجملة وحدة..."
                maxLength={140}
                value={textState}
                onChange={(e) => {
                  text.current = e.target.value;
                  setTextState(e.target.value);
                  queue();
                }}
                data-testid="chaos-describe"
                aria-label="وصف الرسمة"
              />
              <div className="text-center">
                <Button type="submit" disabled={!textState.trim()} data-testid="chaos-submit">إرسال الوصف</Button>
                <p className="mt-1 text-xs text-ink-400">إذا خلص الوقت بنبعت اللي كتبته لحالو.</p>
              </div>
            </form>
          )}
        </>
      )}
      <DoneDots view={view} players={g.players} done={g.submittedBy} label="خلّصوا" />
    </div>
  );
}

export function DrawingChaosGame({ view }: { view: RoomView }) {
  const g = useG<V>(view);
  const act = useGameAction();
  const { byId, name } = useMembers(view);

  if (g.phase === 'step') return <Step key={g.phaseKey} view={view} g={g} />;

  const r = g.reveal;
  if (!r) return null;
  return (
    <div>
      <PhaseHeader game={g} title="هيك انخربطت القصة" subtitle={`سلسلة ${name(r.owner)}`} total={30} />
      <p className="mb-2 text-center text-sm text-ink-400">كبّس 😂 على أضحك خطوة. كل 😂 بتجيب نقطة لصاحب الخطوة.</p>
      <div className="mx-auto max-w-xl space-y-3" data-testid="chaos-chain">
        <div className="card animate-pop p-3 text-center">
          <p className="text-xs text-ink-400">الجملة الأصلية</p>
          <p className="font-display text-2xl">{r.sentence}</p>
        </div>
        {r.items.map((it, i) => (
          <div key={i} className="card animate-pop p-3" style={{ animationDelay: `${(i + 1) * 0.35}s`, animationFillMode: 'backwards' }}>
            <div className="mb-2 flex items-center justify-between gap-2">
              <PlayerTag m={byId.get(it.by)} size={28} sub={it.kind === 'draw' ? 'رسم' : 'وصف'} />
              <Button
                size="sm"
                variant={g.me.myReact === i ? 'volt' : 'secondary'}
                disabled={!g.me.isPlayer || it.by === view.you}
                icon={<Laugh className="size-4" />}
                onClick={() => void act('react', { item: i })}
                aria-pressed={g.me.myReact === i}
                data-testid={`react-${i}`}
              >
                <bdi dir="ltr">{r.counts[i] ?? 0}</bdi>
              </Button>
            </div>
            {it.kind === 'draw' ? <DrawingView segs={it.segs} label={`رسمة ${name(it.by)}`} /> : <p className={cx('rounded-xl bg-[#fff6e3] p-3 text-center font-display text-2xl text-[#1d1518]')}>{it.text}</p>}
          </div>
        ))}
      </div>
      <p className="mt-3 text-center text-sm text-ink-400">سلسلة <bdi dir="ltr">{r.chain + 1}/{r.chains}</bdi></p>
      <HostNext view={view} label={r.chain + 1 >= r.chains ? 'النتيجة النهائية' : 'السلسلة الجاية ←'} />
    </div>
  );
}
