/** Small building blocks shared by the party games. They only compose the existing KHABSA components and classes. */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Check, X } from 'lucide-react';
import type { GameViewBase, RoomView } from '../../../shared/protocol.ts';
import { Avatar, Button, cx } from '../../components/ui.tsx';
import { useGameAction, useMembers } from '../../room/common.tsx';
import { useRoomContext } from '../../lib/room.ts';

/** The game part of the room view, typed by the game's own view shape. */
export function useG<T>(view: RoomView) {
  return view.game as unknown as T & GameViewBase;
}

/** The cream prompt card (same as مين غالباً؟): a label, then the big text. */
export function Cream({ label, children, testId, className }: { label?: ReactNode; children: ReactNode; testId?: string; className?: string }) {
  return (
    <div className={cx('paper-card relative mb-5 rounded-[var(--radius-tile)] px-6 py-7 text-center', className)}>
      {label && <p className="mb-1 text-sm font-bold text-paper-muted">{label}</p>}
      <p className="font-display text-3xl leading-snug sm:text-4xl" data-testid={testId}>
        {children}
      </p>
    </div>
  );
}

/** A text field with a send button. Remembers what was sent so a refresh shows it again. */
export function TextBox({ onSend, placeholder, sent, max = 80, label = 'إرسال', resend = 'عدّل', testId, disabled, clearOnSend = false, className }: { onSend: (text: string) => Promise<boolean | void>; placeholder: string; sent?: string | null; max?: number; label?: string; resend?: string; testId?: string; disabled?: boolean; clearOnSend?: boolean; className?: string }) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  return (
    <form
      className={cx('mx-auto flex max-w-md gap-2', className)}
      onSubmit={async (e) => {
        e.preventDefault();
        if (!text.trim() || busy) return;
        setBusy(true);
        const ok = await onSend(text);
        setBusy(false);
        if (ok !== false && clearOnSend) setText('');
      }}
    >
      <input className="field" value={text} onChange={(e) => setText(e.target.value)} maxLength={max} placeholder={sent ? `${placeholder}: ${sent}` : placeholder} disabled={disabled} data-testid={testId} aria-label={placeholder} />
      <Button type="submit" loading={busy} disabled={!text.trim() || disabled}>
        {sent ? resend : label}
      </Button>
    </form>
  );
}

/** Players as small avatars; a tick marks the ones who finished (answered, voted, ready...). */
export function DoneDots({ view, players, done, label }: { view: RoomView; players: string[]; done: string[]; label?: string }) {
  const { byId } = useMembers(view);
  return (
    <div className="mt-4 flex flex-col items-center gap-2" aria-live="polite">
      <div className="flex flex-wrap justify-center gap-2">
        {players.map((p) => {
          const m = byId.get(p);
          const ok = done.includes(p);
          return (
            <span key={p} className="relative" title={m?.name} data-done={ok ? '1' : '0'}>
              {m ? <Avatar avatar={m.avatar} url={m.avatarUrl} size={34} offline={!m.connected} className={cx(!ok && 'opacity-50')} /> : <span className="inline-block size-[34px] rounded-full bg-ink-700" />}
              {ok && <Check className="absolute -bottom-1 -end-1 size-4 rounded-full bg-lime-400 p-0.5 text-onaccent shadow-[0_0_8px_rgb(62_224_143/0.8)]" aria-label="خلّص" />}
            </span>
          );
        })}
      </div>
      <p className="text-sm text-ink-400">
        {label} <bdi dir="ltr">{done.length}/{players.length}</bdi>
      </p>
    </div>
  );
}

/** Round points as the little chips used by the older games. */
export function PointsChips({ points, view, title = 'نقاط الجولة' }: { points: Record<string, number> | null | undefined; view: RoomView; title?: string }) {
  const { name } = useMembers(view);
  const rows = Object.entries(points ?? {}).filter(([, v]) => v !== 0);
  return (
    <div className="card mt-4 p-4">
      <p className="mb-2 font-bold">{title}</p>
      {rows.length ? (
        <div className="flex flex-wrap gap-2">
          {rows.map(([p, pts]) => (
            <span key={p} className={cx('chip', pts > 0 ? 'text-lime-300' : 'text-zing-300')}>
              {name(p)} <bdi dir="ltr">{pts > 0 ? `+${pts}` : pts}</bdi>
            </span>
          ))}
        </div>
      ) : (
        <p className="text-sm text-ink-400">ما حدا أخذ نقاط هالمرة.</p>
      )}
    </div>
  );
}

/** Host-only button to move on without waiting for the timer. */
export function HostNext({ view, label }: { view: RoomView; label: string }) {
  const act = useGameAction();
  if (view.hostId !== view.you) return null;
  return (
    <div className="mt-4 text-center">
      <Button variant="secondary" onClick={() => void act('host:next')} data-testid="host-next">
        {label}
      </Button>
    </div>
  );
}

export function YesNo({ onYes, onNo, mine, yesLabel = 'صح', noLabel = 'لأ', disabled }: { onYes: () => void; onNo: () => void; mine?: boolean | null; yesLabel?: string; noLabel?: string; disabled?: boolean }) {
  return (
    <div className="mx-auto flex max-w-sm gap-3">
      <Button className={cx('flex-1', mine === true && 'ring-3 ring-volt-400 ring-offset-2 ring-offset-ink-900')} variant="primary" icon={<Check className="size-5" />} onClick={onYes} disabled={disabled} data-testid="yes">
        {yesLabel}
      </Button>
      <Button className={cx('flex-1', mine === false && 'ring-3 ring-volt-400 ring-offset-2 ring-offset-ink-900')} variant="secondary" icon={<X className="size-5" />} onClick={onNo} disabled={disabled} data-testid="no">
        {noLabel}
      </Button>
    </div>
  );
}

export function Spectator() {
  return <p className="text-center text-ink-300">إنت متفرج بهالجولة، بتلعب من الجاية.</p>;
}

/** A short tip with a mic hint: all these games work great over the room's voice chat (and always work in text). */
export function VoiceHint({ text }: { text: string }) {
  return <p className="mb-3 text-center text-sm text-ink-400">🎙 {text} <span className="opacity-80">وإذا ما في مايك، اكتبوا بالشات.</span></p>;
}

/** Seconds until a server timestamp (kept in sync with the room clock). */
export function useSecondsTo(until: number | null | undefined) {
  const { clockOffset } = useRoomContext();
  const [, tick] = useState(0);
  const ref = useRef(until);
  ref.current = until;
  useEffect(() => {
    const t = setInterval(() => tick((n) => n + 1), 250);
    return () => clearInterval(t);
  }, []);
  return until == null ? 0 : Math.max(0, Math.ceil((until - (Date.now() + clockOffset)) / 1000));
}
