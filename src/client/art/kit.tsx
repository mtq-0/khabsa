/**
 * KHABSA illustration kit: ink outline + flat colour, rubber-hose limbs.
 * Every mascot is drawn in a 120x130 box, standing on y=126, so scenes can place it anywhere.
 */
import type { ReactNode } from 'react';

export const INK = '#1d1518';
export const PAPER = '#fff6e3';
export const C = { tomato: '#e8431f', mustard: '#ffc42e', petrol: '#12525a', pink: '#ff8db4', sky: '#4db8e8', leaf: '#4fae5b', plum: '#6a3d8f', orange: '#ff8a2b', mint: '#8fdcc0' };

export type Mood = 'happy' | 'laugh' | 'shock' | 'sly' | 'sad' | 'sleep' | 'think' | 'dizzy';

const line = { stroke: INK, strokeWidth: 4.5, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;

export function Eyes({ x = 60, y = 60, gap = 13, r = 9, mood = 'happy' }: { x?: number; y?: number; gap?: number; r?: number; mood?: Mood }) {
  const L = x - gap;
  const R = x + gap;
  if (mood === 'laugh' || mood === 'sleep') {
    const d = mood === 'laugh' ? -r : r * 0.8;
    return (
      <g fill="none" {...line}>
        <path d={`M${L - r} ${y} Q${L} ${y + d * 1.6} ${L + r} ${y}M${R - r} ${y} Q${R} ${y + d * 1.6} ${R + r} ${y}`} />
      </g>
    );
  }
  if (mood === 'dizzy')
    return (
      <g fill="none" {...line}>
        {[L, R].map((c) => (
          <path key={c} d={`M${c - r * 0.7} ${y - r * 0.7}l${r * 1.4} ${r * 1.4}M${c + r * 0.7} ${y - r * 0.7}l${-r * 1.4} ${r * 1.4}`} />
        ))}
      </g>
    );
  const [dx, dy] = { happy: [1, 1], shock: [0, 0], sly: [4, 1], sad: [0, 3], think: [3, -4] }[mood];
  const big = mood === 'shock' ? 1.25 : 1;
  const pupil = mood === 'shock' ? 0.32 : 0.55;
  return (
    <g>
      {[L, R].map((c) => (
        <g key={c}>
          <circle cx={c} cy={y} r={r * big} fill="#fff" stroke={INK} strokeWidth="3.5" />
          <circle cx={c + dx} cy={y + dy} r={r * pupil} fill={INK} />
          <circle cx={c + dx + r * 0.2} cy={y + dy - r * 0.2} r={r * 0.16} fill="#fff" />
        </g>
      ))}
      {mood === 'sly' && <path d={`M${L - r} ${y - r * 0.6}L${L + r} ${y - r * 0.2}M${R - r} ${y - r * 0.2}L${R + r} ${y - r * 0.6}`} {...line} />}
      {mood === 'sad' && <path d={`M${L - r} ${y - r}L${L + r * 0.6} ${y - r * 1.6}M${R + r} ${y - r}L${R - r * 0.6} ${y - r * 1.6}`} {...line} />}
      {mood === 'think' && <path d={`M${R - r} ${y - r * 1.7}Q${R} ${y - r * 2.3} ${R + r} ${y - r * 1.6}`} fill="none" {...line} />}
    </g>
  );
}

export function Mouth({ x = 60, y = 80, w = 12, mood = 'happy' }: { x?: number; y?: number; w?: number; mood?: Mood }) {
  switch (mood) {
    case 'happy':
    case 'laugh': {
      const h = mood === 'laugh' ? w * 1.5 : w;
      return (
        <g>
          <path d={`M${x - w} ${y}Q${x} ${y + 3} ${x + w} ${y}Q${x + w * 0.8} ${y + h} ${x} ${y + h}Q${x - w * 0.8} ${y + h} ${x - w} ${y}Z`} fill="#7a1420" stroke={INK} strokeWidth="3.5" strokeLinejoin="round" />
          <ellipse cx={x} cy={y + h * 0.78} rx={w * 0.5} ry={h * 0.18} fill="#ff7d8f" />
        </g>
      );
    }
    case 'shock':
      return <ellipse cx={x} cy={y + 6} rx={w * 0.5} ry={w * 0.75} fill="#7a1420" stroke={INK} strokeWidth="3.5" />;
    case 'sly':
      return <path d={`M${x - w * 0.8} ${y + 4}Q${x + w * 0.5} ${y + 10} ${x + w} ${y - 2}`} fill="none" {...line} />;
    case 'sad':
      return <path d={`M${x - w * 0.8} ${y + 9}Q${x} ${y} ${x + w * 0.8} ${y + 9}`} fill="none" {...line} />;
    case 'think':
      return <path d={`M${x - w * 0.6} ${y + 6}L${x + w * 0.6} ${y + 3}`} {...line} />;
    case 'dizzy':
      return <path d={`M${x - w} ${y + 5}q${w / 2} -7 ${w} 0t${w} 0`} fill="none" {...line} />;
    case 'sleep':
      return <ellipse cx={x} cy={y + 5} rx={w * 0.35} ry={w * 0.3} fill="#7a1420" stroke={INK} strokeWidth="3" />;
  }
}

/** a pair of hose legs with shoes; the hip is at (x, y) */
const Legs = ({ x = 60, y = 104, gap = 13, shoe = INK, run }: { x?: number; y?: number; gap?: number; shoe?: string; run?: boolean }) =>
  run ? (
    <g {...line} fill="none">
      <path d={`M${x - gap} ${y}q-6 14 -22 10M${x + gap} ${y}q14 4 14 17`} />
      <path d={`M${x - gap - 24} ${y + 3}q-6 6 -2 12M${x + gap + 12} ${y + 19}h12`} strokeWidth="9" stroke={shoe} />
    </g>
  ) : (
    <g {...line} fill="none">
      <path d={`M${x - gap} ${y}V122M${x + gap} ${y}V122`} />
      <path d={`M${x - gap - 9} 123h9M${x + gap} 123h9`} strokeWidth="9" stroke={shoe} />
    </g>
  );
/** hose arm ending in a white glove */
const Arm = ({ d, x, y, wave }: { d: string; x: number; y: number; wave?: boolean }) => (
  <g className={wave ? 'art-wave' : undefined}>
    <path d={d} fill="none" {...line} />
    <circle cx={x} cy={y} r="6.5" fill="#fff" stroke={INK} strokeWidth="3.5" />
  </g>
);
const Cheeks = ({ x = 60, y = 76, gap = 25, fill = '#ff6b6b' }: { x?: number; y?: number; gap?: number; fill?: string }) => (
  <g fill={fill} opacity=".55">
    <ellipse cx={x - gap} cy={y} rx="6" ry="4" />
    <ellipse cx={x + gap} cy={y} rx="6" ry="4" />
  </g>
);

type M = { mood?: Mood };

/** خبّوص: the splat himself. The dot of the letter خ bounces above his head. */
export function KhabbousBody({ mood = 'happy', limbs = true, fill = C.tomato }: M & { limbs?: boolean; fill?: string }) {
  return (
    <g>
      {limbs && <Legs y={102} gap={14} />}
      {limbs && <Arm d="M21 74Q4 70 6 52" x={6} y={48} wave />}
      {limbs && <Arm d="M99 76Q118 84 112 98" x={112} y={100} />}
      <path d="M60 24C70 20 76 30 84 32C97 34 104 45 102 56C100 65 108 71 103 82C98 93 88 90 83 98C78 107 68 101 60 104C51 107 45 102 38 99C29 96 21 96 17 84C13 73 22 67 19 57C16 45 24 35 36 33C45 31 50 27 60 24Z" fill={fill} stroke={INK} strokeWidth="4.5" strokeLinejoin="round" />
      <path d="M30 50Q32 40 43 39" fill="none" stroke="#fff" strokeWidth="5" strokeLinecap="round" opacity=".55" />
      <g className="art-dot">
        <rect x="51" y="1" width="17" height="17" rx="4" transform="rotate(45 59.500 9.500)" fill={C.mustard} stroke={INK} strokeWidth="4" />
      </g>
      <Eyes y={58} r={10.5} gap={14} mood={mood} />
      <Mouth y={76} w={14} mood={mood} />
      <Cheeks gap={31} y={75} fill="#8f1d0c" />
    </g>
  );
}

const Spy = ({ mood = 'sly' }: M) => (
  <g>
    <Legs shoe="#7a4a21" />
    <path d="M22 44Q22 32 36 32H86Q100 32 100 46V86Q100 100 86 100H62L46 114L46 100H36Q22 100 22 86Z" fill={PAPER} stroke={INK} strokeWidth="4.5" strokeLinejoin="round" />
    <path d="M22 80L48 74L60 92L73 74L100 80V88Q100 100 86 100H62L46 114V100H36Q22 100 22 86Z" fill="#c98a4b" stroke={INK} strokeWidth="4" strokeLinejoin="round" />
    <path d="M8 38Q60 22 112 38Q100 46 60 44Q20 46 8 38Z" fill="#54311a" stroke={INK} strokeWidth="4.5" strokeLinejoin="round" />
    <path d="M30 34Q30 6 48 8Q60 14 72 8Q90 6 90 34Q60 26 30 34Z" fill="#7a4a21" stroke={INK} strokeWidth="4.5" strokeLinejoin="round" />
    <path d="M30 32Q60 23 90 32V25Q60 16 30 25Z" fill={C.tomato} />
    <Eyes y={56} r={9} mood={mood} />
    <Arm d="M100 78Q116 78 112 62" x={111} y={60} />
    <circle cx="106" cy="42" r="13" fill="#bfeaf5" fillOpacity=".8" stroke={INK} strokeWidth="4.5" />
  </g>
);

const Drum = ({ mood = 'laugh' }: M) => (
  <g>
    <Legs y={108} gap={10} shoe={C.tomato} />
    <Arm d="M28 60Q8 54 12 34" x={13} y={30} wave />
    <Arm d="M92 60Q112 60 108 40" x={108} y={36} wave />
    <path d="M24 34H96Q98 64 78 78Q74 84 84 108H36Q46 84 42 78Q22 64 24 34Z" fill="#f2b632" stroke={INK} strokeWidth="4.5" strokeLinejoin="round" />
    <path d="M38 98H82L85 109H35Z" fill={C.tomato} stroke={INK} strokeWidth="4" />
    <ellipse cx="60" cy="33" rx="38" ry="10" fill={PAPER} stroke={INK} strokeWidth="4.5" />
    <Eyes y={54} r={7.5} mood={mood} />
    <Mouth y={64} w={10} mood={mood} />
    <path d="M22 46Q18 4 60 4Q102 4 98 46" fill="none" stroke={INK} strokeWidth="11" />
    <path d="M22 46Q18 4 60 4Q102 4 98 46" fill="none" stroke={C.sky} strokeWidth="4" />
    <rect x="12" y="38" width="17" height="27" rx="8" fill={C.sky} stroke={INK} strokeWidth="4.500" />
    <rect x="91" y="38" width="17" height="27" rx="8" fill={C.sky} stroke={INK} strokeWidth="4.500" />
  </g>
);

const Camera = ({ mood = 'shock' }: M) => (
  <g>
    <Legs y={102} />
    <Arm d="M16 76Q2 84 8 100" x={9} y={102} />
    <path d="M40 30L46 18H74L80 30" fill="#2c6fa8" stroke={INK} strokeWidth="4.5" strokeLinejoin="round" />
    <rect x="14" y="30" width="92" height="72" rx="13" fill={C.sky} stroke={INK} strokeWidth="4.500" />
    <path d="M16 72H104V90Q104 100 93 100H27Q16 100 16 90Z" fill={PAPER} />
    <rect x="14" y="30" width="92" height="72" rx="13" fill="none" stroke={INK} strokeWidth="4.500" />
    <circle cx="60" cy="62" r="25" fill={INK} />
    <circle cx="60" cy="62" r="19" fill="#fff" />
    <circle cx={mood === 'sly' ? 67 : 62} cy="62" r="10" fill={INK} />
    <circle cx="66" cy="57" r="3.500" fill="#fff" />
    <circle cx="91" cy="43" r="5" fill={C.tomato} stroke={INK} strokeWidth="3" />
    <path d="M50 94Q60 98 70 94" fill="none" {...line} />
    <Arm d="M106 70Q120 60 112 44" x={111} y={40} wave />
  </g>
);

const Finger = ({ mood = 'laugh' }: M) => (
  <g>
    <Legs y={106} />
    <path d="M44 50V16Q44 4 55 4Q66 4 66 16V44Q92 42 96 54Q100 62 94 68Q100 76 93 82Q97 92 87 96Q84 108 66 108H48Q24 108 22 82Q20 66 30 58Q36 54 44 50Z" fill={C.orange} stroke={INK} strokeWidth="4.5" strokeLinejoin="round" />
    <path d="M78 68H94M76 82H92" {...line} />
    <path d="M50 14Q50 9 55 9" fill="none" stroke="#fff" strokeWidth="4" strokeLinecap="round" />
    <Eyes x={52} y={66} r={8} gap={11} mood={mood} />
    <Mouth x={52} y={80} w={11} mood={mood} />
  </g>
);

const Lock = ({ mood = 'shock' }: M) => (
  <g>
    <Legs y={104} />
    <Arm d="M20 74Q6 64 34 84" x={38} y={86} />
    <path d="M34 50V32Q34 8 60 8Q86 8 86 32V50" fill="none" stroke={INK} strokeWidth="19" />
    <path d="M34 52V32Q34 8 60 8Q86 8 86 32V52" fill="none" stroke="#c9d3d6" strokeWidth="10" />
    <rect x="18" y="44" width="84" height="62" rx="15" fill={C.tomato} stroke={INK} strokeWidth="4.500" />
    <path d="M26 60Q26 52 34 52" fill="none" stroke="#fff" strokeWidth="4.500" strokeLinecap="round" opacity=".6" />
    <Eyes y={66} r={9.5} mood={mood} />
    <rect x="42" y="82" width="36" height="13" rx="3" fill={PAPER} stroke={INK} strokeWidth="3.500" transform="rotate(-5 60 88)" />
    <path d="M52 84l10 9M62 83l-10 11" stroke={INK} strokeWidth="3" />
    <Arm d="M102 74Q118 74 112 56" x={111} y={52} wave />
  </g>
);

const Watch = ({ mood = 'happy' }: M) => (
  <g>
    <Legs run y={98} />
    <Arm d="M22 66Q8 66 8 82" x={8} y={84} />
    <rect x="50" y="2" width="20" height="14" rx="4" fill={C.tomato} stroke={INK} strokeWidth="4.500" />
    <path d="M90 26l8 -8" stroke={INK} strokeWidth="9" strokeLinecap="round" />
    <circle cx="60" cy="60" r="43" fill={C.mustard} stroke={INK} strokeWidth="4.500" />
    <circle cx="60" cy="60" r="33" fill={PAPER} stroke={INK} strokeWidth="3.500" />
    <path d="M60 30v5M90 60h-5M60 90v-4M30 60h5" {...line} />
    <Eyes y={54} r={8.5} gap={12} mood={mood} />
    <Mouth y={68} w={11} mood={mood} />
    <Arm d="M100 62Q116 58 112 42" x={112} y={38} />
  </g>
);

const Pencil = ({ mood = 'happy' }: M) => (
  <g>
    <Legs y={106} gap={10} />
    <Arm d="M36 78Q18 78 16 60" x={16} y={56} wave />
    <Arm d="M84 78Q102 84 102 66" x={102} y={62} />
    <path d="M60 2L84 36H36Z" fill="#f6d9ab" stroke={INK} strokeWidth="4.5" strokeLinejoin="round" />
    <path d="M60 2L69 15H51Z" fill={INK} />
    <path d="M36 36Q42 42 48 36Q54 42 60 36Q66 42 72 36Q78 42 84 36V94H36Z" fill={C.leaf} stroke={INK} strokeWidth="4.5" strokeLinejoin="round" />
    <path d="M46 46V90" stroke="#fff" strokeWidth="4.500" strokeLinecap="round" opacity=".4" />
    <rect x="35" y="90" width="50" height="9" fill="#d5dde0" stroke={INK} strokeWidth="4" />
    <path d="M37 99H83V102Q83 112 72 112H48Q37 112 37 102Z" fill={C.pink} stroke={INK} strokeWidth="4.500" />
    <Eyes y={58} r={9} gap={11} mood={mood} />
    <Mouth y={72} w={10} mood={mood} />
  </g>
);

const Bandit = ({ mood = 'sly' }: M) => (
  <g>
    <Legs y={106} />
    <Arm d="M22 74Q6 78 10 94" x={10} y={96} />
    <path d="M26 34Q18 2 60 6Q102 2 94 34" fill="none" stroke={INK} strokeWidth="5" />
    <path d="M22 34H98L90 100Q89 108 80 108H40Q31 108 30 100Z" fill="#cfd8dc" stroke={INK} strokeWidth="4.5" strokeLinejoin="round" />
    <path d="M22 34H98L97 46Q92 62 86 48Q80 42 76 56Q72 82 64 58Q58 44 50 54Q42 72 38 50Q30 42 23 46Z" fill={C.pink} stroke={INK} strokeWidth="4" strokeLinejoin="round" />
    <ellipse cx="60" cy="34" rx="38" ry="8" fill="#ffb7cf" stroke={INK} strokeWidth="4.500" />
    <path d="M27 60Q60 52 93 60L90 82Q74 88 62 78H58Q46 88 30 82Z" fill={INK} />
    <Eyes y={70} r={8.5} gap={16} mood={mood} />
    <Mouth y={88} w={10} mood={mood} />
    <Arm d="M94 74Q112 72 108 54" x={108} y={52} />
    <path d="M108 50L100 22" stroke={INK} strokeWidth="9" strokeLinecap="round" />
    <path d="M108 50L100 22" stroke="#c98a4b" strokeWidth="3.500" strokeLinecap="round" />
    <path d="M94 24L90 6Q100 2 106 8L107 20Z" fill={C.plum} stroke={INK} strokeWidth="4" strokeLinejoin="round" />
  </g>
);

export const MASCOTS = { 'outsider-word': Spy, 'odd-question': Drum, 'outsider-picture': Camera, 'most-likely': Finger, taboo: Lock, 'speed-quiz': Watch, 'draw-guess': Pencil, 'outsider-draw': Bandit } as const;

export function At({ x, y, s = 1, r = 0, flip, children, className, delay }: { x: number; y: number; s?: number; r?: number; flip?: boolean; children: ReactNode; className?: string; delay?: number }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${r}) scale(${flip ? -s : s} ${s})`}>
      <g className={className} style={delay != null ? { animationDelay: `${delay}s` } : undefined}>
        {children}
      </g>
    </g>
  );
}
