/** KHABSA 2.0 brand: the wordmark (3D neon type), the app mark, and the souk-night atmosphere. */
import { memo, useMemo } from 'react';
import { cx } from '../components/ui.tsx';

/**
 * The wordmark: «خبصة» set in Alexandria Black, lit with the ember gradient and extruded like a neon sign
 * (stacked shadows = depth, a soft glow behind). The lime spark over the خ is the "signal" of the brand.
 * `size`: font size in rem. Pure CSS/HTML so it stays sharp at any size and costs nothing to render.
 */
export function Wordmark2({ size = 3, latin = true, className }: { size?: number; latin?: boolean; className?: string }) {
  const depth = Math.max(2, Math.round(size * 2.2));
  const extrude = Array.from({ length: depth }, (_, i) => `0 ${i + 1}px 0 #8a0c3a`).join(', ');
  return (
    <span className={cx('relative inline-flex flex-col items-center leading-none select-none', className)} role="img" aria-label="خبصة KHABSA">
      <span className="relative" aria-hidden style={{ fontSize: `${size}rem` }}>
        {/* glow */}
        <span className="absolute inset-0 font-display font-black text-brand-500 opacity-70 blur-xl" style={{ fontWeight: 900 }}>
          خبصة
        </span>
        {/* extrusion */}
        <span className="absolute inset-0 font-display text-[#ff2d72]" style={{ fontWeight: 900, textShadow: `${extrude}, 0 ${depth + 6}px 18px rgb(0 0 0 / 0.55)` }}>
          خبصة
        </span>
        {/* lit face */}
        <span
          className="relative font-display"
          style={{ fontWeight: 900, backgroundImage: 'linear-gradient(180deg, #fff6d6 0%, #ffc531 22%, #ff8a3d 55%, #ff2d72 100%)', WebkitBackgroundClip: 'text', backgroundClip: 'text', color: 'transparent' }}
        >
          خبصة
        </span>
        {/* signal spark */}
        <span className="absolute -top-[0.08em] end-[0.02em] size-[0.2em] rotate-45 rounded-[0.05em] bg-volt-400 shadow-[0_0_0.35em_#c4ff3d]" />
      </span>
      {latin && (
        <span className="mt-[0.35em] font-display font-bold tracking-[0.6em] text-ink-300" style={{ fontSize: `${Math.max(0.55, size * 0.16)}rem`, paddingInlineStart: '0.6em' }} aria-hidden>
          KHABSA
        </span>
      )}
    </span>
  );
}

/** The app mark: a glossy 3D tile with the خ and the spark (header, splash, small places). */
export function AppMark({ className = 'size-10' }: { className?: string }) {
  return (
    <span className={cx('relative inline-grid shrink-0 place-items-center rounded-[28%] bg-grad-brand font-display text-[#fff] shadow-[inset_0_1.5px_0_rgb(255_255_255/0.5),inset_0_-3px_0_rgb(0_0_0/0.2),0_4px_0_#8a0c3a,0_12px_26px_-10px_rgb(255_45_114/0.8)]', className)} aria-hidden>
      <span className="text-[1.35em] leading-none" style={{ fontWeight: 900, marginTop: '-0.1em' }}>
        خ
      </span>
      <span className="absolute top-[14%] end-[16%] size-[16%] rotate-45 rounded-[2px] bg-volt-400 shadow-[0_0_6px_#c4ff3d]" />
    </span>
  );
}

/** seeded pseudo-random (the same skyline every render) */
function rng(seed: number) {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
}

/**
 * Amman at night as our own silhouette: stacked cube houses climbing two hills, water tanks and dishes on the roofs,
 * a minaret, and lit windows in ember and gold. Procedural SVG, drawn once.
 */
export const Skyline = memo(function Skyline({ className }: { className?: string }) {
  const { houses, windows } = useMemo(() => {
    const r = rng(7);
    const hs: { x: number; y: number; w: number; h: number; tank: boolean; dish: boolean }[] = [];
    const ws: { x: number; y: number; c: string; o: number }[] = [];
    const hill = (x: number) => 150 - 60 * Math.exp(-(((x - 300) / 220) ** 2)) - 45 * Math.exp(-(((x - 980) / 260) ** 2));
    for (let x = -20; x < 1300; ) {
      const w = 34 + Math.floor(r() * 40);
      const h = 26 + Math.floor(r() * 46);
      const y = hill(x + w / 2) - h + r() * 10;
      hs.push({ x, y, w, h, tank: r() > 0.55, dish: r() > 0.75 });
      for (let wy = y + 8; wy < y + h - 6; wy += 12)
        for (let wx = x + 6; wx < x + w - 8; wx += 11) if (r() > 0.62) ws.push({ x: wx, y: wy, c: r() > 0.6 ? '#ffc531' : r() > 0.5 ? '#ff8a3d' : '#ff5f95', o: 0.45 + r() * 0.55 });
      x += w - 2 + Math.floor(r() * 6);
    }
    return { houses: hs, windows: ws };
  }, []);
  return (
    <svg viewBox="0 0 1280 200" preserveAspectRatio="xMidYMax slice" className={cx('k-skyline', className)} aria-hidden>
      <defs>
        <linearGradient id="k2-sky-fade" x1="0" y1="0" x2="0" y2="1">
          {/* theme tokens: night indigo in the dark theme, warm sand at dawn */}
          <stop offset="0" style={{ stopColor: 'var(--color-ink-800)' }} />
          <stop offset="1" style={{ stopColor: 'var(--color-ink-900)' }} />
        </linearGradient>
      </defs>
      {/* minaret */}
      <g fill="url(#k2-sky-fade)">
        <rect x="612" y="40" width="14" height="80" />
        <path d="M606 44h26l-13-22z" />
        <circle cx="619" cy="18" r="3" fill="#ffc531" />
      </g>
      {houses.map((h, i) => (
        <g key={i} fill="url(#k2-sky-fade)">
          <rect x={h.x} y={h.y} width={h.w} height={200 - h.y} />
          {h.tank && <rect x={h.x + h.w * 0.3} y={h.y - 7} width={10} height={7} rx={2} />}
          {h.dish && <path d={`M${h.x + h.w * 0.7} ${h.y} a6 6 0 0 1 10 -6z`} />}
        </g>
      ))}
      {windows.map((w, i) => (
        <rect key={i} x={w.x} y={w.y} width={5} height={6} rx={1} fill={w.c} opacity={w.o} />
      ))}
    </svg>
  );
});

/** The page atmosphere behind a hero: drifting lights, the neon horizon grid and the skyline. Decorative only. */
export function Atmosphere({ skyline = true, className }: { skyline?: boolean; className?: string }) {
  return (
    <div className={cx('pointer-events-none absolute inset-0 overflow-hidden', className)} aria-hidden>
      <span className="k-orb start-[8%] top-[10%] size-72 bg-[#ff2d72]" />
      <span className="k-orb end-[6%] top-[4%] size-80 bg-[#7b55f5] [animation-delay:-6s]" />
      <span className="k-orb start-[40%] bottom-[10%] size-64 bg-[#ff8a3d] opacity-40 [animation-delay:-11s]" />
      <div className="k-horizon" />
      {skyline && <Skyline className="absolute inset-x-0 bottom-0 h-28 w-full opacity-90 sm:h-36" />}
    </div>
  );
}
