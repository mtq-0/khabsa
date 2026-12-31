/** Public pieces of the KHABSA illustration set: logo, mascots, game scenes, busts and the hero pot. */
import { memo } from 'react';
import type { GameId } from '../../shared/games.ts';
import { At, C, Eyes, INK, KhabbousBody, MASCOTS, PAPER, type Mood } from './kit.tsx';

const { 'outsider-word': Spy, 'odd-question': Drum, 'outsider-picture': Camera, 'most-likely': Finger, 'taboo': Lock, 'speed-quiz': Watch, 'draw-guess': Pencil, 'outsider-draw': Bandit, 'innocent-suspect': Detective, 'believe-lie': Liar, 'cursed-word': Ghost, 'drawing-chaos': Palette, 'secret-mission': Envelope, 'khabsa-court': Gavel, 'crazy-auction': MoneyBag, 'same-brain': Brain, 'make-laugh': Smiley, 'five-seconds': Hourglass } = MASCOTS;

export type { Mood } from './kit.tsx';

/** Each game owns a colour world: `bg` floods its tile, stage header and lobby. */
export const WORLD: Record<GameId, { bg: string; deep: string; ink: string }> = {
  'outsider-word': { bg: '#ffc42e', deep: '#eda20c', ink: INK },
  'odd-question': { bg: '#ff8db4', deep: '#f2689a', ink: INK },
  'outsider-picture': { bg: '#58bfeb', deep: '#2f9fd2', ink: INK },
  'most-likely': { bg: '#ff9440', deep: '#ec751b', ink: INK },
  taboo: { bg: '#d93917', deep: '#a9290c', ink: '#fff' },
  'speed-quiz': { bg: '#64c36e', deep: '#43a14f', ink: INK },
  'draw-guess': { bg: '#8fdcc0', deep: '#5fc2a0', ink: INK },
  'outsider-draw': { bg: '#6d3f94', deep: '#522b73', ink: '#fff' },
  'innocent-suspect': { bg: '#1f7f8c', deep: '#12525a', ink: '#fff' },
  'believe-lie': { bg: '#c3a6f2', deep: '#a584e0', ink: INK },
  'cursed-word': { bg: '#3a2a52', deep: '#2a1c3e', ink: '#fff' },
  'drawing-chaos': { bg: '#ff7a66', deep: '#e85a45', ink: INK },
  'secret-mission': { bg: '#2b78c4', deep: '#1d5c9e', ink: '#fff' },
  'khabsa-court': { bg: '#a8643a', deep: '#8a4c26', ink: '#fff' },
  'crazy-auction': { bg: '#2f9e6e', deep: '#1f7d54', ink: '#fff' },
  'same-brain': { bg: '#43c9c9', deep: '#27a8a8', ink: INK },
  'make-laugh': { bg: '#e0509a', deep: '#bf357c', ink: '#fff' },
  'five-seconds': { bg: '#5560e8', deep: '#3d47c9', ink: '#fff' },
};

export function Mascot({ game, mood, className }: { game?: GameId | null; mood?: Mood; className?: string }) {
  const Body = game ? MASCOTS[game] : KhabbousBody;
  return (
    <svg viewBox="-4 -6 128 136" className={className} aria-hidden data-mood={mood}>
      <Body mood={mood} />
    </svg>
  );
}

/** Hand-set wordmark: the two dots of ة are eyes, the dot of خ is the bouncing خبّوص dot. */
export function Wordmark({ className, color = 'currentColor' }: { className?: string; color?: string }) {
  return (
    <svg viewBox="0 58 404 196" className={className} aria-hidden>
      <g fill={color} fillRule="evenodd">
        <path d="M95.2 181.4Q95.2 191 94 195.500Q92.8 200 89.8 200Q79 200 69.500 196Q60 192 55.2 182.4Q42.2 189.6 29.6 189.6Q20.6 186.8 13.3 178.6Q6 170.4 6 159Q6 148.8 12.3 140.8Q18.6 132.8 24.6 128.9Q30.6 125 42.2 118.6Q43 117.2 44.2 115.1Q45.4 113 46.4 112Q51.2 110.4 60.3 108.7Q69.4 107 74.6 107L76.2 108.4Q76.6 130.6 78.2 150.8Q78.8 157.4 81.500 160.1Q84.2 162.8 89.8 162.8Q93 162.8 94.1 167.4Q95.2 172 95.2 181.4ZM39 154.4Q41 154.4 47 153.6Q46.2 148 45.8 141.8Q40.2 144.2 36.2 146.6Q32.2 149 29.2 152.6Q33.4 154.4 39 154.4Z" />
        <path d="M243.8 181.4Q243.8 191 242.6 195.500Q241.4 200 238.4 200Q227 200 218 193Q207 196.6 192.500 198.9Q178 201.2 164.4 201.2Q148.6 201.2 136.9 197.6Q125.2 194 120.4 186H118.6Q113.8 193.4 105.7 196.7Q97.6 200 89.8 200Q86.8 200 85.6 195.500Q84.4 191 84.4 181.4Q84.4 172 85.500 167.4Q86.6 162.8 89.8 162.8Q99.4 162.8 106.1 159.2Q112.8 155.6 112.2 146.8L129 144.2Q129.8 150.8 130.7 154.3Q131.6 157.8 133.8 159.6Q149.8 139.6 165.6 130Q181.4 120.4 195 120.4Q205.4 120.4 213.4 125.7Q221.4 131 226 140.6Q230.6 150.2 230.6 162.8H238.4Q241.6 162.8 242.7 167.4Q243.8 172 243.8 181.4ZM175.8 165.8Q187.8 165.8 196.7 164.8Q205.6 163.8 206.8 161.6Q205.6 158.4 201.4 156.500Q197.2 154.6 191.6 154.6Q184 154.6 175.2 157.3Q166.4 160 158.4 165.2Q165.8 165.8 175.8 165.8Z" />
        <path d="M307 181.4Q307 191 305.8 195.500Q304.6 200 301.6 200Q293.6 200 285.7 196.6Q277.8 193.2 273.4 186H271.8Q267.4 193.8 259.2 196.9Q251 200 238.4 200Q235.4 200 234.2 195.500Q233 191 233 181.4Q233 172 234.1 167.4Q235.2 162.8 238.4 162.8Q250.6 162.8 257.9 158.6Q265.2 154.4 267.8 141.6L284.8 144.2Q284.6 145.8 284.6 148.8Q284.6 157.2 288.3 160Q292 162.8 301.6 162.8Q304.8 162.8 305.9 167.4Q307 172 307 181.4Z" />
        <path d="M360.4 123.4Q377.2 134.2 385.8 139.3Q394.4 144.4 398 144.4Q397.4 155.8 395.500 163.7Q393.6 171.6 389.2 181.8Q384 181.4 381.6 181.4Q369.8 181.4 355.6 186.4Q350.2 188.4 345.6 190.2Q333.4 195 323.8 197.500Q314.2 200 301.6 200Q298.6 200 297.4 195.500Q296.2 191 296.2 181.4Q296.2 172 297.3 167.4Q298.4 162.8 301.6 162.8Q312.4 162.8 320.1 161.4Q327.8 160 340.4 157L345.4 155.8L357.8 153Q350.2 148.8 345 146.8Q339.4 144.6 333 143.7Q326.6 142.8 316.4 142.2L312 142L311.2 141.2Q312 133.6 314.3 124.3Q316.6 115 318.8 110.6Q323 110 326.6 110Q334 110 340.4 112.3Q346.8 114.6 353.4 118.8Z" />
        <path d="M250 214Q264 206 280 215Q288 228 276 238Q272 252 264 240Q246 236 250 214Z" />
      </g>
      <g className="art-dot">
        <rect x="329" y="66" width="31" height="31" rx="7" transform="rotate(45 344.500 81.500)" fill={C.tomato} />
      </g>
      <g className="art-look">
        <circle cx="33" cy="84" r="19" fill="#fff" stroke={INK} strokeWidth="5" />
        <circle cx="75" cy="82" r="19" fill="#fff" stroke={INK} strokeWidth="5" />
        <circle className="art-pupil" cx="38" cy="87" r="9" fill={INK} />
        <circle className="art-pupil" cx="80" cy="85" r="9" fill={INK} />
      </g>
    </svg>
  );
}

// ------------------------------------------------------------------- scenes
const Bubble = ({ x, y, w = 60, h = 38, fill = PAPER, t, flip }: { x: number; y: number; w?: number; h?: number; fill?: string; t?: string; flip?: boolean }) => (
  <g>
    <path d={`M${x + 10} ${y}H${x + w - 10}Q${x + w} ${y} ${x + w} ${y + 10}V${y + h - 10}Q${x + w} ${y + h} ${x + w - 10} ${y + h}H${flip ? x + w - 14 : x + 32}l${flip ? 8 : -14} 13l${flip ? -26 : 0} -13H${x + 10}Q${x} ${y + h} ${x} ${y + h - 10}V${y + 10}Q${x} ${y} ${x + 10} ${y}Z`} fill={fill} stroke={INK} strokeWidth="4" strokeLinejoin="round" />
    {t ? (
      <text x={x + w / 2} y={y + h / 2 + 9} fontSize="27" fontFamily="Lalezar, sans-serif" textAnchor="middle" fill={INK}>{t}</text>
    ) : (
      <path d={`M${x + 14} ${y + h / 2 - 5}H${x + w - 14}M${x + 22} ${y + h / 2 + 6}H${x + w - 14}`} stroke={INK} strokeWidth="5" strokeLinecap="round" opacity=".28" />
    )}
  </g>
);
const Bolt = ({ x, y, s = 1, fill = C.mustard }: { x: number; y: number; s?: number; fill?: string }) => <path transform={`translate(${x} ${y}) scale(${s})`} d="M16 0L0 26H12L6 46L30 16H17L24 0Z" fill={fill} stroke={INK} strokeWidth="4" strokeLinejoin="round" />;
const Note = ({ x, y, r = 0 }: { x: number; y: number; r?: number }) => (
  <g transform={`translate(${x} ${y}) rotate(${r})`} fill={INK}>
    <ellipse cx="0" cy="26" rx="7" ry="5.500" /><path d="M5 26V2L24 -3V20" fill="none" stroke={INK} strokeWidth="4.500" /><ellipse cx="19" cy="21" rx="7" ry="5.500" />
  </g>
);

const SCENES: Record<GameId, () => React.ReactNode> = {
  'outsider-word': () => (
    <>
      <path d="M0 0H360V150H0Z" fill="#ffd45e" />
      <path d="M30 200V96H92V200ZM100 200V70H150V200ZM262 200V84H330V200Z" fill="#eda20c" />
      <path d="M42 108h12v14H42zM68 108h12v14H68zM112 84h10v14h-10zM130 84h10v14h-10zM276 100h14v16h-14zM302 100h14v16h-14z" fill="#ffe59b" />
      <path d="M0 172H360V230H0Z" fill="#eda20c" />
      <ellipse cx="180" cy="184" rx="92" ry="13" fill="#c47f00" />
      <g className="art-bob"><Bubble x={34} y={34} w={76} h={42} t="تفاحة" /></g>
      <g className="art-bob" style={{ animationDelay: '-1s' }}><Bubble x={252} y={22} w={76} h={42} t="تفاحة" flip /></g>
      <At x={114} y={26} s={1.24}><Spy /></At>
      <g className="art-pop"><Bubble x={256} y={92} w={54} h={44} fill={C.tomato} t="؟!" flip /></g>
    </>
  ),
  'odd-question': () => (
    <>
      <path d="M0 0L360 0V60Q300 96 240 60Q180 96 120 60Q60 96 0 60Z" fill="#ffb3cc" />
      {[24, 72, 120, 168, 216, 264, 312].map((x, i) => (
        <path key={x} d={`M${x} ${14 + (i % 2) * 5}l28 0l-14 24z`} fill={[C.mustard, C.petrol, C.tomato][i % 3]} stroke={INK} strokeWidth="3.500" strokeLinejoin="round" />
      ))}
      <path d="M0 14Q180 26 360 12" fill="none" stroke={INK} strokeWidth="3.500" />
      <path d="M0 176H360V230H0Z" fill="#f2689a" />
      <At x={18} y={82} s={0.86} r={-6} className="art-bob"><KhabbousBody mood="laugh" fill={C.petrol} /></At>
      <At x={248} y={78} s={0.86} r={6} className="art-bob" delay={-0.7}><KhabbousBody mood="laugh" fill={C.mustard} /></At>
      <ellipse cx="180" cy="190" rx="70" ry="10" fill="#c94376" />
      <At x={110} y={40} s={1.18}><Drum mood="happy" /></At>
      <Note x={96} y={64} r={-10} /><Note x={262} y={50} r={12} />
    </>
  ),
  'outsider-picture': () => (
    <>
      <circle cx="180" cy="112" r="112" fill="#86d3f2" />
      <path d="M0 178H360V230H0Z" fill="#2f9fd2" />
      {[[26, 44, -9, C.leaf], [262, 34, 8, C.leaf], [22, 128, 6, C.tomato]].map(([x, y, r, f], i) => (
        <g key={i} transform={`rotate(${r} ${Number(x) + 36} ${Number(y) + 40})`}>
          <rect x={x} y={y} width="72" height="80" rx="4" fill={PAPER} stroke={INK} strokeWidth="4" />
          <rect x={Number(x) + 8} y={Number(y) + 8} width="56" height="48" fill={i === 2 ? '#ffd9a8' : '#bfeaf5'} stroke={INK} strokeWidth="3" />
          {i === 2 ? <path d={`M${Number(x) + 22} ${Number(y) + 56}V${Number(y) + 36}l14 -14l14 14v20z`} fill={f as string} stroke={INK} strokeWidth="3" strokeLinejoin="round" /> : <g><path d={`M${Number(x) + 36} ${Number(y) + 56}V${Number(y) + 40}`} stroke={INK} strokeWidth="5" /><circle cx={Number(x) + 36} cy={Number(y) + 30} r="13" fill={f as string} stroke={INK} strokeWidth="3" /></g>}
        </g>
      ))}
      <ellipse cx="184" cy="190" rx="72" ry="10" fill="#1d7fac" />
      <At x={108} y={36} s={1.22}><Camera /></At>
      <g className="art-pop"><path d="M262 132l12 16l19 -6l-5 19l17 11l-19 6l-1 20l-15 -13l-18 8l6 -19l-13 -15l19 -2z" fill={C.mustard} stroke={INK} strokeWidth="4" strokeLinejoin="round" /></g>
    </>
  ),
  'most-likely': () => (
    <>
      {[...Array(9)].map((_, i) => <path key={i} d="M180 120L150 -140H210Z" transform={`rotate(${i * 40} 180 120)`} fill="#ffab66" />)}
      <path d="M0 184H360V230H0Z" fill="#ec751b" />
      <At x={126} y={62} s={0.94}><KhabbousBody mood="shock" /></At>
      <g className="art-pop"><path d="M150 62L144 28L164 42L181 18L198 42L218 28L212 62Z" fill={C.mustard} stroke={INK} strokeWidth="4.500" strokeLinejoin="round" /></g>
      <At x={22} y={62} s={1.05} r={26} className="art-poke"><Finger /></At>
      <At x={338} y={62} s={1.05} r={-26} flip className="art-poke" delay={-0.5}><Finger mood="sly" /></At>
    </>
  ),
  taboo: () => (
    <>
      <path d="M-20 40L380 -40V-6L-20 74ZM-20 210L380 130V164L-20 244Z" fill="#a9290c" />
      {[0, 1, 2, 3, 4].map((i) => <path key={i} d={`M${i * 90 - 30} ${218 - i * 18}l30 -6l10 28l-30 6z`} fill={C.mustard} opacity=".9" />)}
      <g className="art-bob"><Bubble x={22} y={36} w={84} h={48} /><path d="M32 46L98 74" stroke={C.tomato} strokeWidth="8" strokeLinecap="round" /></g>
      <g className="art-bob" style={{ animationDelay: '-1.2s' }}><Bubble x={258} y={58} w={80} h={46} flip /><path d="M268 96L330 66" stroke={C.tomato} strokeWidth="8" strokeLinecap="round" /></g>
      <ellipse cx="182" cy="190" rx="70" ry="10" fill="#7a1b06" />
      <At x={108} y={34} s={1.24}>
        <circle cx="60" cy="66" r="58" fill="#f3745a" /><Lock />
      </At>
    </>
  ),
  'speed-quiz': () => (
    <>
      <path d="M0 40H120M20 72H90M0 108H70M250 30H360M290 66H360M270 150H360" stroke="#a4e3a9" strokeWidth="12" strokeLinecap="round" />
      <path d="M0 176H360V230H0Z" fill="#43a14f" /><path d="M10 202h44M90 202h44M170 202h44M250 202h44M330 202h44" stroke="#fff" strokeWidth="7" opacity=".65" />
      <ellipse cx="186" cy="186" rx="66" ry="9" fill="#2f7d3a" />
      <Bolt x={46} y={78} s={1.5} /><Bolt x={278} y={40} s={1.8} fill={PAPER} />
      <At x={114} y={24} s={1.26} r={5} className="art-run"><Watch /></At>
    </>
  ),
  'draw-guess': () => (
    <>
      <path d="M0 180H360V230H0Z" fill="#5fc2a0" />
      <path d="M200 170L176 214M320 170L344 214M260 40V22" stroke={INK} strokeWidth="9" strokeLinecap="round" />
      <rect x="182" y="36" width="158" height="136" rx="5" fill={PAPER} stroke={INK} strokeWidth="5" />
      <g fill="none" stroke={C.tomato} strokeWidth="7" strokeLinecap="round" strokeLinejoin="round"><path className="art-draw" d="M210 146Q204 98 234 94Q226 62 250 72L258 90Q300 88 306 118L322 110L316 138Q304 156 282 150V160M232 148V160M210 146Q250 154 282 150" /></g>
      <circle cx="226" cy="112" r="5" fill={INK} />
      <At x={34} y={34} s={1.24} r={-4}><Pencil /></At>
      <text x="158" y="56" fontSize="44" fontFamily="Lalezar, sans-serif" fill={INK} transform="rotate(12 158 56)">؟</text>
    </>
  ),
  'outsider-draw': () => (
    <>
      <path d="M180 -30L44 230H316Z" fill="#8a58b3" />
      <ellipse cx="180" cy="196" rx="128" ry="18" fill="#a878cf" />
      <path d="M22 66Q48 34 70 60T116 56" fill="none" stroke={C.mint} strokeWidth="10" strokeLinecap="round" />
      <path d="M262 46Q290 74 304 44T344 62" fill="none" stroke={C.mustard} strokeWidth="10" strokeLinecap="round" />
      <path d="M34 150l24 24M58 150l-24 24" stroke={C.tomato} strokeWidth="10" strokeLinecap="round" />
      <circle cx="312" cy="150" r="17" fill="none" stroke={C.pink} strokeWidth="9" />
      <At x={106} y={36} s={1.24}><Bandit /></At>
    </>
  ),

  'innocent-suspect': () => (
    <>
      <path d="M0 0H360V176H0Z" fill="#2a98a6" />
      {[40, 100, 160, 220, 280, 340].map((x) => <path key={x} d={`M${x} 0V176`} stroke="#12525a" strokeWidth="9" />)}
      <path d="M0 176H360V230H0Z" fill="#12525a" />
      <ellipse cx="180" cy="190" rx="84" ry="11" fill="#0b3a41" />
      <g className="art-bob"><Bubble x={24} y={30} w={74} h={42} t="مين؟" /></g>
      <g className="art-bob" style={{ animationDelay: '-1.1s' }}><Bubble x={262} y={44} w={74} h={42} fill={C.mustard} t="أنا؟!" flip /></g>
      <At x={110} y={26} s={1.26}><Detective /></At>
    </>
  ),
  'believe-lie': () => (
    <>
      <path d="M0 176H360V230H0Z" fill="#a584e0" />
      {[[40, 40, '١'], [286, 30, '٢'], [300, 118, '٣']].map(([x, y, t], i) => (
        <g key={i} className="art-bob" style={{ animationDelay: `${-i * 0.7}s` }}>
          <rect x={x as number} y={y as number} width="56" height="44" rx="10" fill={PAPER} stroke={INK} strokeWidth="4" />
          <text x={(x as number) + 28} y={(y as number) + 34} fontSize="30" fontFamily="Lalezar, sans-serif" textAnchor="middle" fill={INK}>{t}</text>
        </g>
      ))}
      <ellipse cx="180" cy="190" rx="76" ry="10" fill="#7f5fc0" />
      <At x={110} y={30} s={1.24}><Liar /></At>
    </>
  ),
  'cursed-word': () => (
    <>
      <circle cx="270" cy="56" r="34" fill="#f3e9a6" opacity=".92" />
      <path d="M0 178H360V230H0Z" fill="#2a1c3e" />
      <path d="M20 40l10 22l22 2l-17 15l5 22l-20 -12l-20 12l5 -22l-17 -15l22 -2z" fill="#6a3d8f" opacity=".6" transform="translate(18 -4)" />
      <g className="art-bob"><Bubble x={26} y={92} w={86} h={44} fill={C.tomato} t="ممنوع!" /></g>
      <ellipse cx="190" cy="190" rx="70" ry="10" fill="#1a1029" />
      <At x={120} y={34} s={1.22}><Ghost /></At>
      <g className="art-pop"><path d="M270 112l22 -22M292 112l-22 -22" stroke={C.tomato} strokeWidth="11" strokeLinecap="round" /></g>
    </>
  ),
  'drawing-chaos': () => (
    <>
      <path d="M0 178H360V230H0Z" fill="#e85a45" />
      <g fill="none" strokeWidth="8" strokeLinecap="round" strokeLinejoin="round">
        <path className="art-draw" d="M20 70Q50 20 80 70T140 60" stroke={C.mustard} />
        <path d="M250 40Q280 90 310 40T346 90" stroke={C.sky} />
        <path d="M30 140l30 -20l30 20" stroke={PAPER} />
        <path d="M262 150a24 24 0 1 0 48 0a24 24 0 1 0 -48 0" stroke={C.leaf} />
      </g>
      <ellipse cx="184" cy="190" rx="70" ry="10" fill="#b94230" />
      <At x={112} y={36} s={1.22}><Palette /></At>
    </>
  ),
  'secret-mission': () => (
    <>
      <path d="M0 0H360V176H0Z" fill="#3a8ad8" />
      <path d="M0 176H360V230H0Z" fill="#1d5c9e" />
      <circle cx="300" cy="52" r="26" fill="none" stroke="#8cc3f2" strokeWidth="6" />
      <path d="M300 26V78M274 52H326" stroke="#8cc3f2" strokeWidth="5" />
      <g className="art-bob"><Bubble x={28} y={36} w={78} h={42} t="سرّ!" /></g>
      <ellipse cx="184" cy="190" rx="72" ry="10" fill="#134a82" />
      <At x={112} y={34} s={1.22}><Envelope /></At>
      <g className="art-pop"><path d="M262 120l14 18l22 -8l-6 22l18 12l-22 6l-2 22l-16 -14l-20 8l8 -20l-14 -16l22 0z" fill={C.mustard} stroke={INK} strokeWidth="4" strokeLinejoin="round" /></g>
    </>
  ),
  'khabsa-court': () => (
    <>
      <path d="M0 0H360V176H0Z" fill="#c0804f" />
      {[30, 100, 260, 330].map((x) => <path key={x} d={`M${x - 12} 0V176H${x + 12}V0Z`} fill="#a8643a" />)}
      <path d="M0 176H360V230H0Z" fill="#8a4c26" />
      <path d="M66 176h228v-20h-228z" fill="#6c3a1c" />
      <ellipse cx="180" cy="190" rx="84" ry="11" fill="#5f3216" />
      <At x={118} y={26} s={1.26}><Gavel /></At>
      <g className="art-bob"><Bubble x={262} y={30} w={78} h={42} fill={C.mustard} t="اعتراض!" flip /></g>
    </>
  ),
  'crazy-auction': () => (
    <>
      <path d="M0 178H360V230H0Z" fill="#1f7d54" />
      {[[34, 40, 22], [300, 30, 18], [62, 118, 14], [296, 120, 20]].map(([x, y, r], i) => (
        <g key={i} className="art-bob" style={{ animationDelay: `${-i * 0.6}s` }}>
          <circle cx={x} cy={y} r={r} fill={C.mustard} stroke={INK} strokeWidth="4" />
          <text x={x} y={Number(y) + Number(r) * 0.38} fontSize={Number(r) * 1.1} fontFamily="Lalezar, sans-serif" textAnchor="middle" fill={INK}>د</text>
        </g>
      ))}
      <ellipse cx="184" cy="190" rx="72" ry="10" fill="#165f40" />
      <At x={112} y={34} s={1.22}><MoneyBag /></At>
    </>
  ),
  'same-brain': () => (
    <>
      <path d="M0 178H360V230H0Z" fill="#27a8a8" />
      <At x={14} y={70} s={0.8} r={-8} className="art-bob"><Brain mood="happy" /></At>
      <At x={262} y={70} s={0.8} r={8} className="art-bob" delay={-0.8}><Brain mood="happy" /></At>
      <path d="M96 116Q180 74 264 116" fill="none" stroke={INK} strokeWidth="5" strokeDasharray="2 12" strokeLinecap="round" />
      <ellipse cx="184" cy="190" rx="70" ry="10" fill="#1c8a8a" />
      <At x={112} y={30} s={1.26}><Brain /></At>
      <g className="art-pop"><Bubble x={140} y={4} w={80} h={34} fill={C.mustard} t="نفس!" /></g>
    </>
  ),
  'make-laugh': () => (
    <>
      <path d="M0 178H360V230H0Z" fill="#bf357c" />
      {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => <path key={i} d="M180 120L162 -140H198Z" transform={`rotate(${i * 45} 180 120)`} fill="#ee77b4" opacity=".6" />)}
      <At x={14} y={80} s={0.78} r={-6} className="art-bob"><KhabbousBody mood="shock" /></At>
      <At x={266} y={80} s={0.78} r={6} className="art-bob" delay={-0.5}><KhabbousBody mood="laugh" /></At>
      <ellipse cx="184" cy="190" rx="72" ry="10" fill="#8f2460" />
      <At x={112} y={30} s={1.24}><Smiley /></At>
      <g className="art-pop"><Bubble x={236} y={14} w={86} h={38} fill={PAPER} t="هههه" flip /></g>
    </>
  ),
  'five-seconds': () => (
    <>
      <path d="M0 178H360V230H0Z" fill="#3d47c9" />
      <Bolt x={40} y={72} s={1.5} /><Bolt x={290} y={50} s={1.7} fill={PAPER} />
      {['٣', '٢', '١'].map((t, i) => (
        <text key={t} x={52 + i * 110} y={42 + (i % 2) * 14} fontSize="48" fontFamily="Lalezar, sans-serif" fill={PAPER} opacity=".35" textAnchor="middle">{t}</text>
      ))}
      <ellipse cx="184" cy="190" rx="72" ry="10" fill="#2c34a2" />
      <At x={112} y={30} s={1.26} className="art-run"><Hourglass /></At>
    </>
  ),
};

export const Scene = memo(function Scene({ game, className, align = 'xMidYMid' }: { game: GameId; className?: string; align?: 'xMidYMid' | 'xMidYMax' | 'xMidYMin' }) {
  return (
    <svg viewBox="0 0 360 210" preserveAspectRatio={`${align} slice`} className={className} aria-hidden style={{ background: WORLD[game].bg }}>
      {SCENES[game]()}
    </svg>
  );
});

// ---------------------------------------------------------------- hero: the pot
/** طنجرة الخبصة: every mascot of the game library boiling in one pot. */
export function PotScene({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 640 560" className={className} aria-hidden>
      <g fill="#fff" opacity=".5">
        <path className="art-steam" d="M120 190Q90 150 122 116T112 40Q150 84 134 122T152 190Z" />
        <path className="art-steam" style={{ animationDelay: '-1.4s' }} d="M520 180Q490 140 522 106T512 30Q552 74 534 112T552 180Z" />
      </g>
      <ellipse cx="320" cy="528" rx="260" ry="24" fill="#d99400" />
      <ellipse cx="320" cy="262" rx="232" ry="50" fill="#0b2e33" stroke={INK} strokeWidth="8" />
      <At x={76} y={142} s={1.4} r={-14} className="art-bob"><Camera /></At>
      <At x={410} y={132} s={1.42} r={13} className="art-bob" delay={-0.8}><Lock /></At>
      <At x={158} y={34} s={1.5} r={-6} className="art-bob" delay={-1.5}><Pencil /></At>
      <At x={322} y={34} s={1.5} r={8} className="art-bob" delay={-0.4}><Spy /></At>
      <At x={140} y={186} s={1.22} r={-8} className="art-bob" delay={-2}><Drum /></At>
      <At x={366} y={188} s={1.22} r={10} className="art-bob" delay={-1.1}><Watch /></At>
      <g className="art-stir"><path d="M356 270L470 24" stroke={INK} strokeWidth="26" strokeLinecap="round" /><path d="M356 270L470 24" stroke="#c98a4b" strokeWidth="14" strokeLinecap="round" /></g>
      <At x={222} y={128} s={1.62} className="art-bob" delay={-0.6}><KhabbousBody mood="laugh" /></At>
      <path d="M88 262Q120 316 320 316T552 262Q558 440 510 494Q488 522 320 522T130 494Q82 440 88 262Z" fill="#12525a" stroke={INK} strokeWidth="8" strokeLinejoin="round" />
      <path d="M88 262Q120 316 320 316T552 262L553 286Q520 344 320 344T87 286Z" fill="#1c7a83" stroke={INK} strokeWidth="7" strokeLinejoin="round" />
      <path d="M148 312Q160 398 178 354T214 326Q224 440 246 398T276 336Q340 344 380 336Q392 402 408 362T440 326L440 318Q300 340 148 304Z" fill={C.tomato} stroke={INK} strokeWidth="7" strokeLinejoin="round" />
      <path d="M118 380Q124 442 152 474" fill="none" stroke="#fff" strokeWidth="11" strokeLinecap="round" opacity=".28" />
      <path d="M86 318Q28 306 34 352T100 386M554 318Q612 306 606 352T540 386" fill="none" stroke={INK} strokeWidth="30" strokeLinecap="round" />
      <path d="M86 318Q28 306 34 352T100 386M554 318Q612 306 606 352T540 386" fill="none" stroke={C.mustard} strokeWidth="15" strokeLinecap="round" />
      <g transform="translate(0 10)"><Eyes x={330} y={418} r={27} gap={39} mood="think" /><path d="M296 470Q330 494 372 462" fill="none" stroke={INK} strokeWidth="9" strokeLinecap="round" /></g>
      <path d="M196 526q-14 -16 -28 0q-22 6 -8 14h48q10 -8 -12 -14z" fill={C.tomato} stroke={INK} strokeWidth="6" strokeLinejoin="round" />
    </svg>
  );
}
