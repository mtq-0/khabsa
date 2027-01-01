import { useEffect, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { create } from 'zustand';
import { Loader2, X } from 'lucide-react';
import { parseAvatar } from '../../shared/avatars.ts';
import { characterUrl } from '../../shared/characters.ts';
import type { GameId } from '../../shared/games.ts';
import type { CharMood } from '../../shared/quips.ts';
import { Mascot, Scene, Wordmark, type Mood } from '../art/index.tsx';
import { SPEAK_MIN, useVoice } from '../voice/voiceStore.ts';
import { NOTICE, PALETTE } from '../design/tokens.ts';

export function cx(...c: (string | false | null | undefined)[]) {
  return c.filter(Boolean).join(' ');
}

// --------------------------------------------------------------------- Button
type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'volt';
export function Button({
  variant = 'primary',
  size = 'md',
  loading,
  icon,
  className,
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: 'sm' | 'md' | 'lg'; loading?: boolean; icon?: ReactNode }) {
  // primary: the brand gradient · volt: cyan for the decisive in-game action · secondary: glass · danger: pink-coral
  const styles: Record<Variant, string> = {
    primary: 'bg-grad-brand text-[#fff] shadow-[0_10px_26px_-12px_rgb(124_58_237/0.85)] hover:brightness-110 hover:shadow-[0_14px_30px_-12px_rgb(124_58_237/0.95)]',
    volt: 'theme-dark bg-grad-cyan text-onaccent! shadow-[0_10px_26px_-12px_rgb(34_211_238/0.75)] hover:brightness-105',
    secondary: 'border border-white/10 bg-white/[0.07] text-ink-100 hover:border-white/20 hover:bg-white/[0.12]',
    ghost: 'text-ink-200 hover:bg-white/[0.07]',
    danger: 'bg-grad-danger text-[#fff] shadow-[0_10px_26px_-12px_rgb(224_36_94/0.8)] hover:brightness-110',
  };
  const sizes = { sm: 'h-9 px-3 text-sm rounded-xl gap-1.5', md: 'h-11 px-5 rounded-xl gap-2', lg: 'h-15 px-7 font-display text-2xl font-normal rounded-2xl gap-2.5' };
  return (
    <button
      {...rest}
      disabled={rest.disabled || loading}
      aria-busy={loading || undefined}
      className={cx(
        'press inline-flex select-none items-center justify-center font-semibold transition-[filter,background-color,transform,box-shadow] disabled:cursor-not-allowed disabled:opacity-50 disabled:saturate-50',
        variant !== 'ghost' && variant !== 'secondary' && 'btn-sheen',
        styles[variant],
        sizes[size],
        className,
      )}
    >
      {loading ? <Loader2 className="size-4 animate-spin" aria-hidden /> : icon}
      {children}
    </button>
  );
}

// ----------------------------------------------------------------------- Logo
export function LogoMark({ className = 'size-10', mood }: { className?: string; mood?: Mood }) {
  return <Mascot className={className} mood={mood} />;
}

export function Logo({ compact }: { compact?: boolean }) {
  return (
    <span className="inline-block" aria-label="خبصة KHABSA" role="img">
      <Wordmark gradient className={compact ? 'h-12 w-auto' : 'h-28 w-auto'} />
    </span>
  );
}

// --------------------------------------------------------------------- Avatar
/**
 * Player picture. Give it `voiceId` (the player's id) and a GREEN ring appears around it while that
 * player is talking in voice chat; the ring and its glow grow and shrink with their volume.
 */
/** `mood` plays one of the four character animations (idle loops, the others play a couple of times); `moodKey` replays it */
export function Avatar({ avatar, url, size = 40, name, ring, voiceId, offline, className, mood, moodKey }: { avatar: string; url?: string | null; size?: number; name?: string; ring?: boolean; voiceId?: string; offline?: boolean; className?: string; mood?: CharMood; moodKey?: string | number }) {
  const a = parseAvatar(avatar);
  const level = useVoice((s) => (voiceId ? (s.levels[voiceId] ?? 0) : 0));
  const talking = level >= SPEAK_MIN;
  const boxShadow = talking ? `0 0 0 ${2 + level * 4}px rgb(62 224 143), 0 0 ${6 + level * 20}px ${level * 8}px rgb(62 224 143 / ${0.35 + level * 0.45})` : undefined;
  return (
    <span
      className={cx('relative inline-grid shrink-0 place-items-center overflow-hidden rounded-full transition-shadow duration-100', ring && !talking && 'ring-2 ring-brand-400 ring-offset-2 ring-offset-ink-900', offline && 'opacity-45 grayscale', className)}
      style={{ width: size, height: size, background: `radial-gradient(circle at 50% 112%, ${a.to} 58%, ${a.from} 59%)`, boxShadow }}
      data-speaking={talking ? '1' : undefined}
      data-voice-level={talking ? level.toFixed(1) : undefined}
      title={name ?? a.name}
      role="img"
      aria-label={name ?? 'avatar'}
    >
      <img key={moodKey} src={url || characterUrl(a.index)} alt="" className={cx('size-full object-cover', mood && `char-${mood}`)} loading="lazy" draggable={false} />
    </span>
  );
}

// ------------------------------------------------------------------- Spinner
export function Spinner({ label }: { label?: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 py-10 text-ink-300" role="status">
      <div className="relative grid size-20 place-items-center">
        <span className="absolute inset-0 animate-spin rounded-full border-2 border-white/10 border-t-brand-400 border-e-volt-400 [animation-duration:1.1s]" aria-hidden />
        <LogoMark className="size-14 animate-[float_2.4s_ease-in-out_infinite]" />
      </div>
      {label && <p className="text-sm">{label}</p>}
    </div>
  );
}

/** Head-and-shoulders character standing on whatever is under it (table, podium, vote window). */
export function Bust({ avatar, url, size = 84, offline, className, mood, moodKey }: { avatar: string; url?: string | null; size?: number | string; offline?: boolean; className?: string; mood?: CharMood; moodKey?: string | number }) {
  return (
    <img
      src={url || characterUrl(parseAvatar(avatar).index)}
      alt=""
      key={moodKey}
      draggable={false}
      style={{ width: size, height: size }}
      className={cx('block max-w-full object-cover', url && 'rounded-t-3xl', offline && 'opacity-45 grayscale', mood && `char-${mood}`, className)}
    />
  );
}

/** the two flat tones of a player's own colour */
export const avatarTones = (avatar: string) => {
  const a = parseAvatar(avatar);
  return { from: a.from, to: a.to };
};

export function Skeleton({ className }: { className?: string }) {
  return <div className={cx('skeleton', className)} aria-hidden />;
}

// ---------------------------------------------------------------------- Modal
export function Modal({ open, onClose, title, children, wide }: { open: boolean; onClose: () => void; title?: ReactNode; children: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    const prev = document.activeElement as HTMLElement | null;
    ref.current?.querySelector<HTMLElement>('input,button,select,textarea')?.focus();
    return () => {
      window.removeEventListener('keydown', onKey);
      prev?.focus?.();
    };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex animate-backdrop items-end justify-center bg-[#05040f]/70 p-0 backdrop-blur-sm sm:items-center sm:p-4" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={ref} role="dialog" aria-modal="true" className={cx('card max-h-[92dvh] w-full animate-modal overflow-y-auto rounded-b-none p-5 shadow-[var(--shadow-float)] sm:rounded-b-[var(--radius-card)]', wide ? 'sm:max-w-2xl' : 'sm:max-w-md')}>
        <div className="mb-4 flex items-center justify-between gap-4">
          <h2 className="font-display text-2xl">{title}</h2>
          <button onClick={onClose} className="press rounded-xl p-1.5 text-ink-300 hover:bg-white/10 hover:text-ink-100" aria-label="إغلاق">
            <X className="size-5" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

// --------------------------------------------------------------------- Toasts
interface Toast {
  id: number;
  kind: 'info' | 'success' | 'warning' | 'error';
  text: string;
}
export const useToasts = create<{ toasts: Toast[]; push(kind: Toast['kind'], text: string): void; dismiss(id: number): void }>((set, get) => ({
  toasts: [],
  push(kind, text) {
    const id = Date.now() + Math.random();
    set({ toasts: [...get().toasts.slice(-3), { id, kind, text }] });
    setTimeout(() => get().dismiss(id), kind === 'error' ? 6000 : 3500);
  },
  dismiss(id) {
    set({ toasts: get().toasts.filter((t) => t.id !== id) });
  },
}));
export const toast = {
  info: (t: string) => useToasts.getState().push('info', t),
  success: (t: string) => useToasts.getState().push('success', t),
  warning: (t: string) => useToasts.getState().push('warning', t),
  error: (t: string) => useToasts.getState().push('error', t),
};
export function Toaster() {
  const toasts = useToasts((s) => s.toasts);
  const dismiss = useToasts((s) => s.dismiss);
  // glass notices with a coloured edge and glow (colours: NOTICE in design/tokens.ts)
  const moods: Record<Toast['kind'], Mood> = { info: 'happy', success: 'laugh', warning: 'think', error: 'dizzy' };
  return (
    <div className="pointer-events-none fixed inset-x-0 top-3 z-[60] flex flex-col items-center gap-2 px-3" aria-live="polite">
      {toasts.map((t) => (
        <button
          key={t.id}
          onClick={() => dismiss(t.id)}
          data-kind={t.kind}
          className="theme-dark pointer-events-auto relative flex max-w-md animate-rise items-center gap-3 overflow-hidden rounded-2xl border border-white/10 bg-ink-850/95 py-2 ps-2 pe-5 text-start text-sm font-semibold text-ink-100 backdrop-blur-lg"
          style={{ boxShadow: `inset 4px 0 0 ${NOTICE[t.kind]}, 0 18px 40px -18px ${NOTICE[t.kind]}, 0 12px 30px -16px rgb(0 0 0 / 0.8)` }}
        >
          <Mascot mood={moods[t.kind]} className="size-11 shrink-0" />
          <span>{t.text}</span>
        </button>
      ))}
    </div>
  );
}

// ------------------------------------------------------------------ Countdown
export function useNow(intervalMs = 250, enabled = true) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!enabled) return;
    const t = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(t);
  }, [intervalMs, enabled]);
  return now;
}

export function Countdown({ deadline, offset, total, size = 'md' }: { deadline: number | null; offset: number; total?: number; size?: 'sm' | 'md' }) {
  const now = useNow(200, deadline != null);
  if (deadline == null) return null;
  const ms = Math.max(0, deadline - (now + offset));
  const s = Math.ceil(ms / 1000);
  const pct = total ? Math.max(0, Math.min(1, ms / (total * 1000))) : 1;
  const urgent = s <= 5;
  const color = urgent ? PALETTE.coral : PALETTE.cyan;
  return (
    <div
      className={cx('countdown grid shrink-0 place-items-center rounded-full tabular-nums transition-[box-shadow] duration-300', urgent && 'countdown-urgent', size === 'sm' ? 'size-10 text-base' : 'size-16 text-3xl')}
      style={{ background: `conic-gradient(${color} ${pct * 360}deg, rgb(255 255 255 / 0.1) 0)`, boxShadow: `0 0 22px -6px ${color}` }}
      aria-label={`باقي ${s} ثانية`}
      role="timer"
    >
      <span className={cx('grid place-items-center rounded-full bg-[#0d0c20] font-display text-[#fff]', urgent && 'countdown-tick', size === 'sm' ? 'size-8' : 'size-12')} key={urgent ? s : 'calm'}>
        {s}
      </span>
    </div>
  );
}

// ------------------------------------------------------------------ Game art
export function GameArt({ gameId, className, live }: { gameId: GameId; className?: string; big?: boolean; live?: boolean }) {
  return (
    <div className={cx('relative overflow-hidden', !live && 'still', className)} aria-hidden>
      <Scene game={gameId} className="absolute inset-0 size-full" />
    </div>
  );
}

// ------------------------------------------------------------------ Misc
/** the emoji a page asks for decides how خبّوص feels about it */
const MOOD_OF: Record<string, Mood> = { '👯': 'laugh', '🔐': 'sly', '🫂': 'sad', '📭': 'sleep', '🎲': 'happy', '🕊️': 'happy', '💌': 'sleep', '📦': 'think', '✏️': 'think', '🤷': 'dizzy', '⛔': 'shock', '🛡️': 'sly', '😇': 'laugh', '📜': 'sleep', '⚡': 'shock', '🦗': 'sleep', '🎮': 'laugh', '🏆': 'laugh', '🌱': 'think', '🏠': 'happy', '🚪': 'sly', '🏅': 'laugh', '⚙️': 'think' };
export function EmptyState({ emoji, title, text, action }: { emoji: string; title: string; text?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 px-6 py-12 text-center">
      <Mascot mood={MOOD_OF[emoji] ?? 'think'} className="size-28" />
      <h3 className="mt-1 font-display text-2xl">{title}</h3>
      {text && <p className="max-w-sm text-sm text-ink-300">{text}</p>}
      {action && <div className="mt-3">{action}</div>}
    </div>
  );
}

export function Toggle({ checked, onChange, label, id }: { checked: boolean; onChange: (v: boolean) => void; label: string; id?: string }) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-4 py-2" htmlFor={id}>
      <span className="text-sm text-ink-200">{label}</span>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={cx('relative h-7 w-12 shrink-0 rounded-full transition', checked ? 'bg-grad-brand shadow-[0_4px_14px_-4px_rgb(124_58_237/0.8)]' : 'bg-ink-600')}
      >
        <span className={cx('absolute top-1 size-5 rounded-full bg-[#fff] shadow transition-all', checked ? 'start-6' : 'start-1')} />
      </button>
    </label>
  );
}

/** `fill`: the tabs share the full width (no sideways scrolling), for tight places like the room on phones */
export function Tabs<T extends string>({ tabs, value, onChange, fill }: { tabs: { value: T; label: ReactNode }[]; value: T; onChange: (v: T) => void; fill?: boolean }) {
  return (
    <div className="scrollbar-thin flex gap-1 overflow-x-auto rounded-2xl border border-white/[0.07] bg-ink-900/80 p-1" role="tablist">
      {tabs.map((t) => (
        <button
          key={t.value}
          role="tab"
          aria-selected={value === t.value}
          onClick={() => onChange(t.value)}
          className={cx('rounded-xl py-2 text-sm font-semibold transition duration-200', fill ? 'flex min-w-0 flex-1 justify-center px-1.5 whitespace-nowrap' : 'shrink-0 px-4', value === t.value ? 'pill-on' : 'text-ink-300 hover:bg-white/[0.06] hover:text-ink-100')}
        >
          {t.label}
        </button>
      ))}
    </div>
  );
}

export function PageTitle({ title, subtitle, emoji, action }: { title: string; subtitle?: string; emoji?: string; action?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <div className="flex items-end gap-2">
          {emoji && <Mascot mood={MOOD_OF[emoji] ?? 'happy'} className="-mb-1 size-20 shrink-0 sm:size-24" />}
          <div>
            <h1 className="font-display text-5xl leading-none sm:text-6xl">{title}</h1>
            {subtitle && <p className="mt-1.5 text-ink-300">{subtitle}</p>}
          </div>
        </div>
      </div>
      {action}
    </div>
  );
}

export async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    toast.success('انتسخ ✔');
  } catch {
    toast.warning('ما قدرنا ننسخ تلقائياً، انسخه يدوياً.');
  }
}
