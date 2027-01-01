/** KHABSA 2.0 interaction kit: 3D keys, tilt cards, section rails. */
import { useCallback, useRef, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { Loader2 } from 'lucide-react';
import { cx } from '../components/ui.tsx';

export type KeyTone = 'ember' | 'signal' | 'glass' | 'gold' | 'danger';
const TONE: Record<KeyTone, string> = { ember: '', signal: 'k-btn-signal', glass: 'k-btn-glass', gold: 'k-btn-gold', danger: 'k-btn-danger' };
const SIZE = { sm: 'h-10 px-4 text-sm', md: 'h-12 px-5 text-base', lg: 'h-14 px-7 text-lg', xl: 'h-16 px-8 text-xl sm:h-[4.5rem] sm:text-2xl' };

/** A 3D key: lit face, darker base, sinks when pressed. */
export function Key({ tone = 'ember', size = 'md', icon, loading, className, children, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { tone?: KeyTone; size?: keyof typeof SIZE; icon?: ReactNode; loading?: boolean }) {
  return (
    <button {...rest} disabled={rest.disabled || loading} aria-busy={loading || undefined} data-sfx="press" className={cx('k-btn', TONE[tone], SIZE[size], className)}>
      {loading ? <Loader2 className="size-5 animate-spin" aria-hidden /> : icon}
      {children}
    </button>
  );
}

const reduced = () => typeof document !== 'undefined' && (document.documentElement.classList.contains('reduce-motion') || matchMedia('(prefers-reduced-motion: reduce)').matches);

/**
 * Pointer-driven 3D tilt for any element with the `k-tilt` class: writes --rx --ry (rotation) and --gx --gy (glare position)
 * straight on the element, no React re-render. Off for touch-only pointers and reduced motion.
 */
export function useTilt<T extends HTMLElement>(max = 9) {
  const ref = useRef<T>(null);
  const onPointerMove = useCallback(
    (e: React.PointerEvent<T>) => {
      const el = ref.current;
      if (!el || e.pointerType === 'touch' || reduced()) return;
      const r = el.getBoundingClientRect();
      const px = (e.clientX - r.left) / r.width;
      const py = (e.clientY - r.top) / r.height;
      el.style.setProperty('--ry', `${((px - 0.5) * 2 * max).toFixed(2)}deg`);
      el.style.setProperty('--rx', `${((0.5 - py) * 2 * max).toFixed(2)}deg`);
      el.style.setProperty('--gx', `${(px * 100).toFixed(0)}%`);
      el.style.setProperty('--gy', `${(py * 100).toFixed(0)}%`);
      el.classList.add('is-tilting');
    },
    [max],
  );
  const onPointerLeave = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    el.style.setProperty('--rx', '0deg');
    el.style.setProperty('--ry', '0deg');
    el.classList.remove('is-tilting');
  }, []);
  return { ref, onPointerMove, onPointerLeave };
}

/** A titled section: eyebrow (small caps in signal lime), title, optional action on the far side. */
export function Rail({ eyebrow, title, action, children, className, testId }: { eyebrow?: string; title: string; action?: ReactNode; children: ReactNode; className?: string; testId?: string }) {
  return (
    <section className={cx('mt-14', className)} data-testid={testId}>
      <div className="mb-5 flex items-end justify-between gap-4">
        <div>
          {eyebrow && <p className="k-eyebrow mb-1.5">{eyebrow}</p>}
          <h2 className="font-display text-3xl font-extrabold leading-none text-ink-100 sm:text-4xl">{title}</h2>
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

/** horizontal snap-scrolling row (phones swipe, desktop scrolls or wraps) */
export function Scroller({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cx('scrollbar-thin -mx-4 flex snap-x snap-mandatory gap-4 overflow-x-auto px-4 pt-2 pb-5 [scroll-padding-inline:1rem]', className)}>{children}</div>;
}
