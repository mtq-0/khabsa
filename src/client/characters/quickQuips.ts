/**
 * The look of the ten quick-chat expressions: a genuinely different face for each one (independent SVG eyes, eyebrows, mouth and
 * cheeks drawn over the character), its own visual FX accent, its own named CSS keyframe and its own card colour / entrance.
 *
 * Face coordinates are the ones every KHABSA character shares (src/shared/characters.ts): eyes at (42, 48) and (58, 48), eyebrows
 * around y 33-43, mouth centred at (50, 64). The text, id and expression of each quip are in src/shared/quips.ts (the server uses
 * them too); this file only adds how it looks, as `Record<QuipId, QuipVisual>`, so a missing look is a compile error.
 */
import type { QuipId } from '../../shared/quips.ts';

/** the keyframe names in styles.css, one per quip */
export type QuipAnimation = 'quipNotMe' | 'quipWhatChaos' | 'quipYaZalameh' | 'quipNiceCheat' | 'quipScandal' | 'quipChill' | 'quipRespect' | 'quipDontBelieve' | 'quipGotcha' | 'quipKing';
/** the FX accent drawn around the face, each with its own keyframe (.fx-*) */
export type QuipFx = 'sweat' | 'question' | 'sigh' | 'glint' | 'burst' | 'waves' | 'sparkles' | 'urgent' | 'laugh' | 'crown';

export interface QuipVisual {
  id: QuipId;
  animation: QuipAnimation;
  fx: QuipFx;
  /** SVG for the eyes, replacing the character's own */
  eyes: string;
  brows: string;
  /** the mouth is its own group: the voice level opens it and moves the jaw on top of this shape */
  mouth: string;
  /** optional cheeks / tears (drawn under the eyes) */
  cheeks: string;
  /** where the voice opens this mouth: top lip y and opening width, in the same reference face */
  voice: { y: number; w: number };
  /** the FX accent (inside the 100x100 drawing) */
  fxMarkup: string;
  /** chat card colours */
  card: { bg: string; ink: string };
  /** where the card flies in from (translate in px, rotation in deg, start scale): one entrance per quip */
  entrance: { x: number; y: number; r: number; s: number };
}

const INK = '#2a1a16';
const DARK = '#5d1a1a';
const st = (w = 1.6) => `stroke="${INK}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"`;
const line = (d: string, w = 2) => `<path d="${d}" fill="none" ${st(w)}/>`;
/** a white eye with a pupil (and optionally a highlight) */
const eye = (cx: number, cy: number, rx: number, ry: number, pr: number, dx = 0, dy = 0, shine = true) =>
  `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="#fff" ${st(1.2)}/><circle cx="${cx + dx}" cy="${cy + dy}" r="${pr}" fill="#1b1b1b"/>${shine ? `<circle cx="${cx + dx + pr * 0.35}" cy="${cy + dy - pr * 0.35}" r="${Math.max(0.5, pr * 0.3)}" fill="#fff"/>` : ''}`;
const star = (cx: number, cy: number, r: number, fill: string) => `<path d="M${cx} ${cy - r} Q${cx + r * 0.18} ${cy - r * 0.18} ${cx + r} ${cy} Q${cx + r * 0.18} ${cy + r * 0.18} ${cx} ${cy + r} Q${cx - r * 0.18} ${cy + r * 0.18} ${cx - r} ${cy} Q${cx - r * 0.18} ${cy - r * 0.18} ${cx} ${cy - r}Z" fill="${fill}" ${st(0.8)}/>`;
const lid = (cx: number, cut: number) => `<path d="M${cx - 5.6} ${48 - cut - 4} Q${cx} ${48 - cut - 7} ${cx + 5.6} ${48 - cut - 4} L${cx + 5.6} ${48 - cut} Q${cx} ${48 - cut + 1.6} ${cx - 5.6} ${48 - cut} Z" fill="var(--ra-skin, #e0b48a)" ${st(1.2)}/>`;
const spiral = (cx: number, cy: number, k: number) =>
  `<g transform="translate(${cx} ${cy}) scale(${k})"><path d="M0 0 L1.6 -0.8 L2.4 1 L-0.6 2.6 L-3.4 0.4 L-2.6 -3.4 L1.4 -4.6 L4.6 -1.8 L4.8 2.8" fill="none" ${st(1.2 / k)}/></g>`;

export const QUICK_QUIPS: Readonly<Record<QuipId, QuipVisual>> = {
  // 01 — panic: huge eyes with pin-point pupils, tilted worried brows, a trembling zigzag mouth, a sweat drop
  not_me: {
    id: 'not_me',
    voice: { y: 63.5, w: 13 },
    animation: 'quipNotMe',
    fx: 'sweat',
    eyes: eye(40.5, 48, 6.2, 7.6, 1.5, 0, 0, false) + eye(59.5, 48, 6.2, 7.6, 1.5, 0, 0, false),
    brows: line('M34.5 40 L46.5 34 M65.5 40 L53.5 34', 2.6),
    mouth: line('M42 66.5 l2.6 -2.6 l2.6 2.6 l2.6 -2.6 l2.6 2.6 l2.6 -2.6 l2.6 2.6', 1.8),
    cheeks: '',
    fxMarkup: `<g class="fx fx-sweat"><path d="M72 34 C75.6 40 77.6 42.6 72 48 C66.4 42.6 68.4 40 72 34Z" fill="#6ec6ff" ${st(1)}/><ellipse cx="70.4" cy="42" rx="1.1" ry="1.8" fill="#fff" opacity=".7"/></g>`,
    card: { bg: '#8fd3f4', ink: '#1d1518' },
    entrance: { x: -40, y: 6, r: -4, s: 0.85 },
  },
  // 02 — confusion: spiral eyes (one smaller), asymmetric brows, a lopsided wavy mouth, a floating question mark
  what_chaos: {
    id: 'what_chaos',
    voice: { y: 62.5, w: 15 },
    animation: 'quipWhatChaos',
    fx: 'question',
    eyes: `<circle cx="41" cy="48" r="6.4" fill="#fff" ${st(1.2)}/>${spiral(41, 48, 1.15)}<circle cx="59" cy="47" r="4.8" fill="#fff" ${st(1.2)}/>${spiral(59, 47, 0.85)}`,
    brows: line('M35.5 37 Q41 32.5 46.5 36.5', 2.2) + line('M54 43 L64 39.5', 2.6),
    mouth: line('M41.5 67 Q46.5 62 51.5 66 T60.5 61.5', 1.9),
    cheeks: '',
    fxMarkup: `<g class="fx fx-question"><text x="69" y="30" font-size="21" font-weight="900" fill="#ffd54a" stroke="${INK}" stroke-width="1.1" paint-order="stroke" font-family="Lalezar, sans-serif">?</text></g>`,
    card: { bg: '#c9b3f5', ink: '#1d1518' },
    entrance: { x: 0, y: -46, r: 8, s: 0.7 },
  },
  // 03 — exasperation: heavy half-closed eyes looking aside, one flat brow and one lifted, a slanted mouth, a sigh puff
  ya_zalameh: {
    id: 'ya_zalameh',
    voice: { y: 64, w: 13 },
    animation: 'quipYaZalameh',
    fx: 'sigh',
    eyes: eye(42, 49, 5.2, 4.6, 2.3, 2.6, 1, false) + lid(42, 1.2) + eye(58, 49, 5.2, 4.6, 2.3, 2.6, 1, false) + lid(58, 1.2),
    brows: line('M35.5 41.2 L47 42.2', 2.8) + line('M53 39.5 Q58.5 34.5 64.5 38.5', 2.4),
    mouth: line('M42.5 63.5 L58 67.5 M58 67.5 l1.4 -1.6', 2),
    cheeks: '',
    fxMarkup: `<g class="fx fx-sigh"><circle cx="66" cy="70" r="3.4" fill="#fff" opacity=".85"/><circle cx="72" cy="66" r="2.6" fill="#fff" opacity=".7"/><circle cx="76.5" cy="62" r="1.8" fill="#fff" opacity=".55"/></g>`,
    card: { bg: '#a5d8c4', ink: '#1d1518' },
    entrance: { x: 36, y: 0, r: 5, s: 0.9 },
  },
  // 04 — mischief: narrow playful eyes, one brow cocked, a lopsided smirk with a fang, an eye glint
  nice_cheat: {
    id: 'nice_cheat',
    voice: { y: 62.5, w: 13 },
    animation: 'quipNiceCheat',
    fx: 'glint',
    eyes: eye(42, 48.6, 5, 2.6, 1.8, 0.8, 0, false) + line('M36.6 47 Q42 44.6 47.4 47', 1.6) + eye(58, 48.6, 5, 2.6, 1.8, 0.8, 0, false) + line('M52.6 47 Q58 44.6 63.4 47', 1.6),
    brows: line('M35.5 42.2 L46.5 43.6', 2.4) + line('M53.5 37.4 Q58.5 32.6 64.5 36.6', 2.4),
    mouth: line('M42 63.5 Q51.5 70 61 59.6', 2) + `<path d="M50 66 L52.6 65.6 L51.4 68.6Z" fill="#fff" ${st(0.7)}/>`,
    cheeks: '',
    fxMarkup: `<g class="fx fx-glint">${star(63.5, 44, 4.6, '#fffbe0')}${star(70.5, 38.5, 2.6, '#ffd54a')}</g>`,
    card: { bg: '#ff9ec2', ink: '#1d1518' },
    entrance: { x: 30, y: 10, r: 10, s: 0.8 },
  },
  // 05 — shock: giant eyes, brows at the hairline, a jaw wide open with the tongue showing, comic burst and speed lines
  scandal: {
    id: 'scandal',
    voice: { y: 60, w: 12 },
    animation: 'quipScandal',
    fx: 'burst',
    eyes: eye(40.5, 47.5, 6.8, 8.6, 1.3, 0, 0, false) + eye(59.5, 47.5, 6.8, 8.6, 1.3, 0, 0, false),
    brows: line('M34 34 Q40.5 28.6 47 33', 2.4) + line('M53 33 Q59.5 28.6 66 34', 2.4),
    mouth: `<ellipse cx="50" cy="67.5" rx="6.6" ry="8.8" fill="${DARK}" ${st(1.4)}/><ellipse cx="50" cy="72.4" rx="3.8" ry="2.8" fill="#f06292"/>`,
    cheeks: '',
    fxMarkup: `<g class="fx fx-burst"><path d="M80 8 l3 6 l7 -2 l-3 6 l6 4 l-7 1 l0 7 l-5 -5 l-6 4 l2 -7 l-6 -3 l7 -1 Z" fill="#ffd54a" ${st(1)}/><path d="M5 30 L16 34 M3 47 L15 47 M5 64 L16 60 M95 30 L84 34 M97 47 L85 47 M95 64 L84 60" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" opacity=".9"/></g>`,
    card: { bg: '#ff6a4d', ink: '#ffffff' },
    entrance: { x: 0, y: 0, r: -6, s: 0.2 },
  },
  // 06 — cool: relaxed squint under lowered lids, calm flat brows, a subtle smile, lazy waves
  chill: {
    id: 'chill',
    voice: { y: 64, w: 11 },
    animation: 'quipChill',
    fx: 'waves',
    eyes: eye(42, 49, 5, 3.8, 2, 0, 0.4, false) + lid(42, 0.2) + eye(58, 49, 5, 3.8, 2, 0, 0.4, false) + lid(58, 0.2),
    brows: line('M37 41.6 Q42 40.4 47 41.6 M53 41.6 Q58 40.4 63 41.6', 2),
    mouth: line('M44 64 Q50 67.6 56 64', 1.9),
    cheeks: '',
    fxMarkup: `<g class="fx fx-waves"><path d="M68 28 q2.4 -2.4 4.8 0 t4.8 0" fill="none" stroke="#bfe9ff" stroke-width="1.8" stroke-linecap="round"/><path d="M70 34 q2.4 -2.4 4.8 0 t4.8 0" fill="none" stroke="#bfe9ff" stroke-width="1.8" stroke-linecap="round" opacity=".7"/></g>`,
    card: { bg: '#d9e7a6', ink: '#1d1518' },
    entrance: { x: -30, y: -14, r: -3, s: 0.95 },
  },
  // 07 — warm pride: big bright eyes with stars in them, soft raised brows, a broad open grin, pink cheeks, sparkles and a glow
  respect: {
    id: 'respect',
    voice: { y: 60.5, w: 19 },
    animation: 'quipRespect',
    fx: 'sparkles',
    eyes: eye(41.5, 48, 5.6, 6.4, 3.3, 0, 0.4, true) + eye(58.5, 48, 5.6, 6.4, 3.3, 0, 0.4, true) + line('M35.6 43.4 L34.4 41.8 M64.4 43.4 L65.6 41.8', 1.2),
    brows: line('M36.5 37.8 Q42 34.6 47 37 M53 37 Q58 34.6 63.5 37.8', 2.2),
    mouth: `<path d="M38 60.5 Q50 77 62 60.5 Z" fill="${DARK}" ${st(1.4)}/><path d="M39.8 61 L60.2 61 Q58.4 64.8 50 65.2 Q41.6 64.8 39.8 61Z" fill="#fff"/>`,
    cheeks: '<ellipse cx="34.5" cy="57" rx="3.6" ry="2.4" fill="#ff7a8a" opacity=".6"/><ellipse cx="65.5" cy="57" rx="3.6" ry="2.4" fill="#ff7a8a" opacity=".6"/>',
    fxMarkup: `<g class="fx fx-sparkles"><circle cx="50" cy="52" r="46" fill="none" stroke="#ffd54a" stroke-width="2.4" opacity=".55"/>${star(18, 22, 5, '#ffd54a')}${star(84, 28, 6, '#fff3a8')}${star(78, 74, 4, '#ffd54a')}</g>`,
    card: { bg: '#ffc42e', ink: '#1d1518' },
    entrance: { x: 0, y: 46, r: 0, s: 0.8 },
  },
  // 08 — begging: huge shiny puppy eyes looking up, steeply worried brows, a pouting frown, urgent marks
  dont_believe: {
    id: 'dont_believe',
    voice: { y: 66, w: 9 },
    animation: 'quipDontBelieve',
    fx: 'urgent',
    eyes: eye(41.5, 48, 5.8, 6.8, 3.8, 0, -1.2, true) + eye(58.5, 48, 5.8, 6.8, 3.8, 0, -1.2, true) + `<path d="M37 53 Q41.5 55.4 46 53 M54 53 Q58.5 55.4 63 53" fill="none" stroke="#7cc8ff" stroke-width="1.2" stroke-linecap="round"/>`,
    brows: line('M34 43.5 L46.5 36 M66 43.5 L53.5 36', 2.8),
    mouth: line('M44 68.2 Q50 62.4 56 68.2', 2.1) + `<ellipse cx="50" cy="69.6" rx="2" ry="1.2" fill="${DARK}" opacity=".5"/>`,
    cheeks: '',
    fxMarkup: `<g class="fx fx-urgent"><text x="68" y="30" font-size="19" font-weight="900" fill="#ff3b3b" stroke="#fff" stroke-width="1.2" paint-order="stroke" font-family="Lalezar, sans-serif">!!</text><path d="M10 40 q-3 6 0 12 M4 38 q-4 8 0 16" fill="none" stroke="#fff" stroke-width="1.6" stroke-linecap="round" opacity=".8"/></g>`,
    card: { bg: '#ffd1a0', ink: '#1d1518' },
    entrance: { x: -34, y: -10, r: -9, s: 0.8 },
  },
  // 09 — roaring laughter: squeezed-shut happy eyes, lifted cheeks, a huge open laugh with teeth and tongue, joy tears
  gotcha: {
    id: 'gotcha',
    voice: { y: 59.5, w: 21 },
    animation: 'quipGotcha',
    fx: 'laugh',
    eyes: line('M36.4 50.6 Q42 42.4 47.6 50.6 M52.4 50.6 Q58 42.4 63.6 50.6', 2.8),
    brows: line('M37 39 Q42 35.6 46.6 38.6 M53.4 38.6 Q58 35.6 63 39', 2.2),
    mouth: `<path d="M37.6 59.4 Q50 81 62.4 59.4 Z" fill="${DARK}" ${st(1.4)}/><path d="M39.4 60 L60.6 60 Q58.8 64 50 64.6 Q41.2 64 39.4 60Z" fill="#fff"/><ellipse cx="50" cy="71" rx="5.6" ry="3" fill="#f06292"/>`,
    cheeks: '<ellipse cx="35.5" cy="55.4" rx="4.4" ry="2.8" fill="#ff7a8a" opacity=".65"/><ellipse cx="64.5" cy="55.4" rx="4.4" ry="2.8" fill="#ff7a8a" opacity=".65"/><path d="M33 52 q-2.6 3.4 -0.6 6.2 q2.4 -2.4 0.6 -6.2Z M67 52 q2.6 3.4 0.6 6.2 q-2.4 -2.4 -0.6 -6.2Z" fill="#6ec6ff" ' + `${st(0.6)}/>`,
    fxMarkup: `<g class="fx fx-laugh"><text x="66" y="26" font-size="13" font-weight="900" fill="#fff" stroke="${INK}" stroke-width="1" paint-order="stroke" font-family="Lalezar, sans-serif">هههه</text><circle cx="14" cy="30" r="2.2" fill="#ff7a8a"/><circle cx="22" cy="18" r="1.8" fill="#ffd54a"/><circle cx="88" cy="46" r="2" fill="#7cdc8a"/></g>`,
    card: { bg: '#8be08f', ink: '#1d1518' },
    entrance: { x: 24, y: -24, r: 14, s: 0.7 },
  },
  // 10 — dominance: fierce eyes under heavy angled lids, thick brows, a wide confident grin with a gold tooth, a crown and rays
  king: {
    id: 'king',
    voice: { y: 61, w: 19 },
    animation: 'quipKing',
    fx: 'crown',
    eyes: eye(42, 48.4, 5.2, 4.6, 2.8, 0, 0.4, false) + `<path d="M36.4 43 L47.6 47 L47.6 40 L36.4 40Z" fill="var(--ra-skin, #e0b48a)"/>` + eye(58, 48.4, 5.2, 4.6, 2.8, 0, 0.4, false) + `<path d="M63.6 43 L52.4 47 L52.4 40 L63.6 40Z" fill="var(--ra-skin, #e0b48a)"/>` + line('M36.4 43 L47.6 47 M63.6 43 L52.4 47', 1.8),
    brows: line('M34 37.4 L47.6 43 M66 37.4 L52.4 43', 3.8),
    mouth: `<path d="M39.4 61.4 Q50 73 60.6 60.6 Z" fill="${DARK}" ${st(1.4)}/><path d="M41 62 L59.6 61.2 Q57.4 65 50 65.6 Q43 65 41 62Z" fill="#fff"/><rect x="54" y="62" width="3" height="3.2" fill="#ffc42e"/>`,
    cheeks: '',
    fxMarkup: `<g class="fx fx-crown"><path d="M30 17 L33 5 L41 12 L50 2 L59 12 L67 5 L70 17 Z" fill="#ffc42e" ${st(1.2)}/><rect x="30" y="16" width="40" height="4.6" rx="1.6" fill="#f0a90c" ${st(1)}/><circle cx="50" cy="9.5" r="2" fill="#e8431f"/><circle cx="38.5" cy="14" r="1.5" fill="#58bfeb"/><circle cx="61.5" cy="14" r="1.5" fill="#58bfeb"/></g><g class="fx fx-glow"><circle cx="50" cy="50" r="49" fill="none" stroke="#ffd54a" stroke-width="3" opacity=".6"/></g>`,
    card: { bg: '#ffb627', ink: '#1d1518' },
    entrance: { x: 0, y: -60, r: 0, s: 1.4 },
  },
};

export const QUIP_VISUALS: readonly QuipVisual[] = Object.values(QUICK_QUIPS);
