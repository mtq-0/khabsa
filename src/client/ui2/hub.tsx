/** KHABSA 2.0 structure pieces: destination headers, hub tabs, and sheets (create / join / quick match open over the hub). */
import { useEffect, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { X } from 'lucide-react';
import { EmbeddedTitle, cx } from '../components/ui.tsx';

/** the header of a destination: eyebrow, big title, optional side content */
export function DestHeader({ eyebrow, title, sub, side }: { eyebrow: string; title: string; sub?: string; side?: ReactNode }) {
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <p className="k-eyebrow">{eyebrow}</p>
        <h1 className="mt-1 font-display text-5xl font-black text-ink-100 sm:text-6xl">{title}</h1>
        {sub && <p className="mt-2 text-ink-300">{sub}</p>}
      </div>
      {side}
    </header>
  );
}

export interface HubTab {
  id: string;
  label: string;
  icon?: ReactNode;
  badge?: number;
  content: ReactNode;
}
/** Tabs of a hub, kept in the URL (?tab=) so every tab has its own link and the back button works. */
export function HubTabs({ tabs, testId }: { tabs: HubTab[]; testId?: string }) {
  const [params, setParams] = useSearchParams();
  const current = tabs.find((t) => t.id === params.get('tab')) ?? tabs[0];
  return (
    <div data-testid={testId}>
      <div className="scrollbar-thin -mx-4 mb-6 flex gap-2 overflow-x-auto px-4 pb-1" role="tablist">
        {tabs.map((t) => {
          const on = t.id === current.id;
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={on}
              data-testid={`hubtab-${t.id}`}
              onClick={() => {
                const next = new URLSearchParams(params);
                if (t.id === tabs[0].id) next.delete('tab');
                else next.set('tab', t.id);
                setParams(next, { replace: true });
              }}
              className={cx('flex shrink-0 items-center gap-2 rounded-2xl px-4 py-2.5 font-display text-sm font-bold transition', on ? 'pill-on' : 'border border-white/10 bg-white/[0.05] text-ink-300 hover:text-ink-100')}
            >
              {t.icon}
              {t.label}
              {!!t.badge && <span className="grid min-w-5 place-items-center rounded-full bg-volt-400 px-1.5 text-[11px] font-black text-onaccent">{t.badge}</span>}
            </button>
          );
        })}
      </div>
      <EmbeddedTitle.Provider value={true}>
        <div key={current.id} className="animate-rise" role="tabpanel">
          {current.content}
        </div>
      </EmbeddedTitle.Provider>
    </div>
  );
}

/**
 * A sheet over the current destination (bottom sheet on phones, a centred panel on desktop). It has its own URL
 * (/create, /join, /play), so links and the back button keep working; closing goes back to `closeTo`.
 */
export function Sheet({ title, eyebrow, children, closeTo = '/', wide, testId }: { title: string; eyebrow?: string; children: ReactNode; closeTo?: string; wide?: boolean; testId?: string }) {
  const nav = useNavigate();
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && nav(closeTo);
    window.addEventListener('keydown', onKey);
    panel.current?.querySelector<HTMLElement>('input,select,textarea,button:not([data-close])')?.focus();
    return () => window.removeEventListener('keydown', onKey);
  }, [nav, closeTo]);
  // portalled to <body>: the page entrance animation would otherwise trap the fixed sheet under the dock
  return createPortal(
    <div className="fixed inset-0 z-50 flex animate-backdrop items-end justify-center bg-[#05030c]/70 backdrop-blur-sm md:items-center md:p-6" onMouseDown={(e) => e.target === e.currentTarget && nav(closeTo)} data-testid={testId}>
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={cx('card max-h-[94dvh] w-full animate-modal overflow-y-auto rounded-b-none p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] md:rounded-b-[var(--radius-card)] md:p-7', wide ? 'md:max-w-4xl' : 'md:max-w-lg')}
      >
        <span className="mx-auto mb-4 block h-1.5 w-12 rounded-full bg-white/15 md:hidden" aria-hidden />
        <div className="mb-5 flex items-start justify-between gap-4">
          <div>
            {eyebrow && <p className="k-eyebrow">{eyebrow}</p>}
            <h2 className="mt-1 font-display text-3xl font-black text-ink-100">{title}</h2>
          </div>
          <Link to={closeTo} data-close className="grid size-10 shrink-0 place-items-center rounded-xl bg-white/[0.07] text-ink-300 transition hover:bg-white/[0.14] hover:text-ink-100" aria-label="سكّر">
            <X className="size-5" />
          </Link>
        </div>
        <EmbeddedTitle.Provider value={true}>{children}</EmbeddedTitle.Provider>
      </div>
    </div>,
    document.body,
  );
}
