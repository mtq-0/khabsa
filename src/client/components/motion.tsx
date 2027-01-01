/** Small motion pieces for gameplay: animated numbers and the round banner. Both respect reduced motion. */
import { useEffect, useRef, useState } from 'react';

const prefersReduced = () =>
  typeof document !== 'undefined' && (document.documentElement.classList.contains('reduce-motion') || (typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches));

/**
 * A number that counts from its previous value to the new one (about 0.7 s, ease-out) with requestAnimationFrame.
 * It writes the text straight on the element, so the parent never re-renders per frame. The final value is always exact.
 */
export function CountUp({ value, duration = 700, className }: { value: number; duration?: number; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const from = useRef(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const start = from.current;
    from.current = value;
    if (start === value || prefersReduced()) {
      el.textContent = String(value);
      return;
    }
    let raf = 0;
    const t0 = performance.now();
    const step = (t: number) => {
      const k = Math.min(1, (t - t0) / duration);
      const e = 1 - (1 - k) ** 3;
      el.textContent = String(Math.round(start + (value - start) * e));
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(raf);
      el.textContent = String(value);
    };
  }, [value, duration]);
  return (
    <span ref={ref} className={className} data-value={value}>
      {value}
    </span>
  );
}

/**
 * "الجولة ٢": a short glass banner over the game when a new round begins (not on the first view, not on refresh).
 * It never takes clicks and disappears by itself after about 1.2 s.
 */
export function RoundBanner({ round, total, accent }: { round: number; total: number; accent: string }) {
  const last = useRef<number | null>(null);
  const [shown, setShown] = useState<number | null>(null);
  useEffect(() => {
    const prev = last.current;
    last.current = round;
    if (prev === null || round <= prev || prefersReduced()) return;
    setShown(round);
    const t = setTimeout(() => setShown(null), 1250);
    return () => clearTimeout(t);
  }, [round]);
  if (shown === null) return null;
  return (
    <div className="pointer-events-none fixed inset-0 z-[65] grid place-items-center" aria-hidden data-testid="round-banner">
      <div className="round-banner theme-dark rounded-[1.75rem] border border-white/15 bg-ink-950/70 px-10 py-6 text-center backdrop-blur-xl" style={{ boxShadow: `0 30px 80px -30px ${accent}, inset 0 1px 0 rgb(255 255 255 / 0.12)` }}>
        <p className="text-sm font-bold text-ink-300">
          <bdi dir="ltr">{shown}</bdi> / <bdi dir="ltr">{total}</bdi>
        </p>
        <p className="font-display text-6xl leading-tight text-[#fff]">الجولة {shown}</p>
        <span className="mx-auto mt-2 block h-1 w-16 rounded-full" style={{ background: accent }} />
      </div>
    </div>
  );
}
