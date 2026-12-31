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

// ------------------------------------------------------------ the party-game mascots (same kit: ink outline, flat colour, hose limbs)
const Detective = ({ mood = 'sly' }: M) => (
  <g>
    <Legs y={104} />
    <Arm d="M22 76Q6 80 10 96" x={10} y={98} />
    <path d="M86 84L112 112" stroke={INK} strokeWidth="13" strokeLinecap="round" />
    <path d="M86 84L112 112" stroke="#c98a4b" strokeWidth="6" strokeLinecap="round" />
    <circle cx="58" cy="58" r="42" fill="#b9e7f7" stroke={INK} strokeWidth="4.5" />
    <circle cx="58" cy="58" r="33" fill="#e6f7fd" stroke={INK} strokeWidth="3.5" />
    <path d="M36 44Q40 34 52 31" fill="none" stroke="#fff" strokeWidth="5" strokeLinecap="round" />
    <Eyes x={58} y={56} r={9} gap={12} mood={mood} />
    <Mouth x={58} y={74} w={9} mood={mood} />
    <path d="M30 20Q58 4 86 20L78 28Q58 18 38 28Z" fill="#7a4a21" stroke={INK} strokeWidth="4" strokeLinejoin="round" />
    <Arm d="M96 80Q114 74 108 58" x={108} y={54} wave />
  </g>
);

const Liar = ({ mood = 'sly' }: M) => (
  <g>
    <Legs y={104} gap={14} shoe={C.tomato} />
    <Arm d="M24 76Q8 80 12 96" x={12} y={98} />
    <Arm d="M96 76Q112 70 108 54" x={108} y={50} wave />
    <circle cx="58" cy="58" r="42" fill={C.plum} stroke={INK} strokeWidth="4.5" />
    <path d="M32 40Q36 28 50 26" fill="none" stroke="#fff" strokeWidth="5" strokeLinecap="round" opacity=".5" />
    <path d="M62 62L118 70L66 78Z" fill={C.orange} stroke={INK} strokeWidth="4.5" strokeLinejoin="round" />
    <Eyes x={50} y={50} r={9} gap={13} mood={mood} />
    <path d="M36 90Q52 98 66 90" fill="none" stroke={INK} strokeWidth="4.5" strokeLinecap="round" />
    <path d="M44 6l8 16M62 2l2 17M80 8l-5 16" stroke={INK} strokeWidth="4.5" strokeLinecap="round" />
  </g>
);

const Ghost = ({ mood = 'shock' }: M) => (
  <g>
    <path d="M18 112V54Q18 8 60 8Q102 8 102 54V112Q92 102 84 112Q76 122 68 112Q60 102 52 112Q44 122 36 112Q28 102 18 112Z" fill="#efe9fb" stroke={INK} strokeWidth="4.5" strokeLinejoin="round" />
    <path d="M30 40Q32 24 46 20" fill="none" stroke="#fff" strokeWidth="5" strokeLinecap="round" />
    <Arm d="M20 70Q2 64 6 46" x={6} y={42} wave />
    <Arm d="M100 70Q118 76 112 92" x={112} y={95} />
    <Eyes y={52} r={10} gap={14} mood={mood} />
    <Mouth y={72} w={11} mood={mood} />
    <rect x="34" y="82" width="52" height="16" rx="3" fill={PAPER} stroke={INK} strokeWidth="3.5" transform="rotate(-4 60 90)" />
    <path d="M42 90l30-4M42 90l30-4" stroke={C.tomato} strokeWidth="5" strokeLinecap="round" />
  </g>
);

const Palette = ({ mood = 'laugh' }: M) => (
  <g>
    <Legs y={108} gap={12} shoe={C.leaf} />
    <path d="M60 14C96 10 116 32 112 60C108 82 90 80 82 84C72 90 80 104 66 108C32 114 6 90 8 56C10 30 30 16 60 14Z" fill="#f6d9ab" stroke={INK} strokeWidth="4.5" strokeLinejoin="round" />
    <circle cx="34" cy="38" r="8" fill={C.tomato} stroke={INK} strokeWidth="3.5" />
    <circle cx="60" cy="28" r="8" fill={C.mustard} stroke={INK} strokeWidth="3.5" />
    <circle cx="88" cy="38" r="8" fill={C.sky} stroke={INK} strokeWidth="3.5" />
    <circle cx="94" cy="62" r="8" fill={C.leaf} stroke={INK} strokeWidth="3.5" />
    <Eyes x={50} y={64} r={8.5} gap={12} mood={mood} />
    <Mouth x={50} y={78} w={10} mood={mood} />
    <Arm d="M18 78Q2 80 4 98" x={4} y={100} wave />
    <path d="M88 86L112 62" stroke={INK} strokeWidth="9" strokeLinecap="round" />
    <path d="M88 86L112 62" stroke="#c98a4b" strokeWidth="3.5" strokeLinecap="round" />
    <path d="M110 64l8 -10" stroke={C.pink} strokeWidth="9" strokeLinecap="round" />
  </g>
);

const Envelope = ({ mood = 'sly' }: M) => (
  <g>
    <Legs y={100} gap={14} />
    <Arm d="M14 66Q0 72 4 90" x={4} y={92} />
    <Arm d="M106 66Q120 60 116 44" x={116} y={40} wave />
    <rect x="12" y="30" width="96" height="70" rx="9" fill={PAPER} stroke={INK} strokeWidth="4.5" />
    <path d="M12 36L60 72L108 36" fill="#f3e2bf" stroke={INK} strokeWidth="4.5" strokeLinejoin="round" />
    <circle cx="60" cy="72" r="11" fill={C.tomato} stroke={INK} strokeWidth="4" />
    <path d="M55 72l4 4l7 -8" fill="none" stroke="#fff" strokeWidth="3.5" strokeLinecap="round" />
    <Eyes y={52} r={8} gap={13} mood={mood} />
    <rect x="42" y="2" width="36" height="14" rx="3" fill={C.mustard} stroke={INK} strokeWidth="3.5" />
    <path d="M48 9h24" stroke={INK} strokeWidth="3" strokeLinecap="round" />
  </g>
);

const Gavel = ({ mood = 'shock' }: M) => (
  <g>
    <Legs y={106} gap={14} shoe="#7a4a21" />
    <Arm d="M18 80Q2 84 6 100" x={6} y={102} />
    <path d="M60 60V108" stroke={INK} strokeWidth="14" strokeLinecap="round" />
    <path d="M60 60V108" stroke="#c98a4b" strokeWidth="7" strokeLinecap="round" />
    <rect x="16" y="14" width="88" height="46" rx="12" fill="#9a5b2a" stroke={INK} strokeWidth="4.5" />
    <rect x="8" y="20" width="14" height="34" rx="5" fill={C.mustard} stroke={INK} strokeWidth="4" />
    <rect x="98" y="20" width="14" height="34" rx="5" fill={C.mustard} stroke={INK} strokeWidth="4" />
    <path d="M30 22Q34 18 44 18" fill="none" stroke="#fff" strokeWidth="4.5" strokeLinecap="round" opacity=".5" />
    <Eyes y={36} r={8} gap={14} mood={mood} />
    <Mouth y={46} w={8} mood={mood} />
    <Arm d="M96 82Q114 80 110 64" x={110} y={60} wave />
  </g>
);

const MoneyBag = ({ mood = 'laugh' }: M) => (
  <g>
    <Legs y={106} gap={13} shoe={C.leaf} />
    <path d="M44 26Q60 38 76 26L84 8H36Z" fill="#c98a4b" stroke={INK} strokeWidth="4.5" strokeLinejoin="round" />
    <path d="M42 28Q60 40 78 28" fill="none" stroke={C.tomato} strokeWidth="6" strokeLinecap="round" />
    <path d="M48 32C14 52 6 92 22 106Q60 118 98 106C114 92 106 52 72 32Z" fill={C.leaf} stroke={INK} strokeWidth="4.5" strokeLinejoin="round" />
    <path d="M26 66Q28 54 38 48" fill="none" stroke="#fff" strokeWidth="5" strokeLinecap="round" opacity=".5" />
    <circle cx="86" cy="86" r="11" fill={C.mustard} stroke={INK} strokeWidth="3.5" />
    <text x="86" y="92" fontSize="15" fontFamily="Lalezar, sans-serif" textAnchor="middle" fill={INK}>د</text>
    <Eyes y={62} r={8.5} gap={13} mood={mood} />
    <Mouth y={76} w={10} mood={mood} />
    <Arm d="M18 80Q2 80 4 98" x={4} y={100} />
    <Arm d="M104 80Q118 74 114 58" x={114} y={54} wave />
  </g>
);

const Brain = ({ mood = 'think' }: M) => (
  <g>
    <Legs y={106} gap={13} shoe={C.tomato} />
    <path d="M34 98C14 98 6 78 16 64C6 50 14 30 32 30C36 12 62 8 72 22C90 14 112 28 106 46C118 56 114 82 98 86C94 100 74 108 62 100C52 106 40 104 34 98Z" fill={C.pink} stroke={INK} strokeWidth="4.5" strokeLinejoin="round" />
    <path d="M60 22Q52 40 62 52Q50 62 60 76M34 48Q44 54 40 66M88 44Q80 54 90 64" fill="none" stroke="#e24d86" strokeWidth="4" strokeLinecap="round" />
    <Eyes y={60} r={9} gap={14} mood={mood} />
    <Mouth y={76} w={9} mood={mood} />
    <Arm d="M12 72Q-2 74 2 92" x={2} y={94} />
    <Arm d="M108 72Q122 66 118 50" x={118} y={46} wave />
  </g>
);

const Smiley = ({ mood = 'laugh' }: M) => (
  <g>
    <Legs y={106} gap={14} shoe={C.plum} />
    <Arm d="M18 74Q2 70 6 52" x={6} y={48} wave />
    <Arm d="M102 74Q118 70 114 52" x={114} y={48} wave />
    <circle cx="60" cy="58" r="46" fill={C.mustard} stroke={INK} strokeWidth="4.5" />
    <path d="M30 34Q36 22 50 18" fill="none" stroke="#fff" strokeWidth="5" strokeLinecap="round" opacity=".6" />
    <Eyes y={48} r={9.5} gap={15} mood={mood} />
    <circle cx="60" cy="62" r="8" fill={C.tomato} stroke={INK} strokeWidth="3.5" />
    <Mouth y={76} w={17} mood="laugh" />
    <path d="M30 56q-6 10 -2 18M90 56q6 10 2 18" fill="none" stroke="#4db8e8" strokeWidth="5" strokeLinecap="round" />
  </g>
);

const Hourglass = ({ mood = 'shock' }: M) => (
  <g>
    <Legs y={106} gap={14} shoe={C.tomato} />
    <Arm d="M26 66Q8 64 8 48" x={8} y={44} wave />
    <Arm d="M94 66Q112 64 112 80" x={112} y={83} />
    <rect x="24" y="4" width="72" height="12" rx="5" fill="#7a4a21" stroke={INK} strokeWidth="4" />
    <rect x="24" y="98" width="72" height="12" rx="5" fill="#7a4a21" stroke={INK} strokeWidth="4" />
    <path d="M32 16H88Q88 48 66 58Q88 70 88 98H32Q32 70 54 58Q32 48 32 16Z" fill="#dff4fb" stroke={INK} strokeWidth="4.5" strokeLinejoin="round" />
    <path d="M40 22H80Q78 40 62 52H58Q42 40 40 22Z" fill={C.mustard} opacity=".9" />
    <path d="M44 96Q44 80 60 74Q76 80 76 96Z" fill={C.mustard} />
    <text x="60" y="94" fontSize="18" fontFamily="Lalezar, sans-serif" textAnchor="middle" fill={INK}>٥</text>
    <Eyes y={34} r={7} gap={11} mood={mood} />
    <Mouth y={44} w={7} mood={mood} />
  </g>
);

export const MASCOTS = {
  'outsider-word': Spy, 'odd-question': Drum, 'outsider-picture': Camera, 'most-likely': Finger, taboo: Lock, 'speed-quiz': Watch, 'draw-guess': Pencil, 'outsider-draw': Bandit,
  'innocent-suspect': Detective, 'believe-lie': Liar, 'cursed-word': Ghost, 'drawing-chaos': Palette, 'secret-mission': Envelope,
  'khabsa-court': Gavel, 'crazy-auction': MoneyBag, 'same-brain': Brain, 'make-laugh': Smiley, 'five-seconds': Hourglass,
} as const;

export function At({ x, y, s = 1, r = 0, flip, children, className, delay }: { x: number; y: number; s?: number; r?: number; flip?: boolean; children: ReactNode; className?: string; delay?: number }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${r}) scale(${flip ? -s : s} ${s})`}>
      <g className={className} style={delay != null ? { animationDelay: `${delay}s` } : undefined}>
        {children}
      </g>
    </g>
  );
}
