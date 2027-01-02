/**
 * The body reactions of a quick-chat emote, drawn ON the player's own character: two hands in the character's own skin
 * colour (`--ra-skin`, set by the character's rig) and a whole-body motion. They are reusable: any character performs
 * any reaction and keeps its own look.
 *
 * Coordinates: `face` gestures (facepalm, cheeks, wiping tears, scratching the head) are drawn on the reference face
 * (eyes at (42, 48) and (58, 48), mouth at (50, 64)) and placed on each character's real face by its rig, exactly like
 * the expression faces. `body` gestures use the plain 100x100 drawing (chest around y 85, shoulders at y 70).
 * Animations: styles.css `.ge-*` (hands) and `.emote-*` (whole body, on the emote stage).
 */
import type { Reaction } from '../../shared/quips.ts';

const INK = '#2a1a16';
const st = `stroke="${INK}" stroke-width="1.5" stroke-linejoin="round"`;

/** a cartoon mitten hand: palm, thumb, a knuckle line. `r` rotates it (deg), `flip` mirrors it (the left hand) */
function hand(x: number, y: number, r = 0, flip = false, cls = '', k = 1.15) {
  const sx = (flip ? -1 : 1) * k;
  return `<g class="ge-hand ${cls}" style="transform-origin:${x}px ${y}px"><g transform="translate(${x} ${y}) rotate(${r}) scale(${sx} ${k})">` +
    `<path d="M-5.6 -1 Q-6.4 -7.4 -1.4 -8 Q4.6 -8.4 5.6 -3 L6 3 Q5.4 7.6 0 7.8 Q-5.2 7.6 -5.6 2 Z" fill="var(--ra-skin, #e0b48a)" ${st}/>` +
    `<path d="M-5.2 0 Q-9.4 -1.6 -8.6 -5 Q-7.6 -7.2 -5 -5" fill="var(--ra-skin, #e0b48a)" ${st}/>` +
    `<path d="M-1.6 -7.6 L-1.4 -3.6 M1.8 -7.8 L2 -3.6" fill="none" stroke="${INK}" stroke-width="1" stroke-linecap="round" opacity=".55"/></g></g>`;
}
/** a closed fist */
function fist(x: number, y: number, r = 0, flip = false, cls = '', k = 1.15) {
  const sx = (flip ? -1 : 1) * k;
  return `<g class="ge-hand ${cls}" style="transform-origin:${x}px ${y}px"><g transform="translate(${x} ${y}) rotate(${r}) scale(${sx} ${k})">` +
    `<rect x="-5.6" y="-5.4" width="11.2" height="10.8" rx="4.6" fill="var(--ra-skin, #e0b48a)" ${st}/>` +
    `<path d="M-5 -1 L5 -1 M-1.6 -5 L-1.6 -1 M1.8 -5 L1.8 -1" fill="none" stroke="${INK}" stroke-width="1" stroke-linecap="round" opacity=".6"/></g></g>`;
}

export interface Gesture {
  reaction: Reaction;
  /** where the hands are drawn: on the face (placed by the rig) or on the body */
  frame: 'face' | 'body';
  /** the hands and any extra marks (SVG inside the 100x100 drawing) */
  markup: string;
  /** a short Arabic name for the character check page */
  label: string;
}

const tears = `<path class="ge-tear" d="M38 54 q-1.8 6 0 10 M62 54 q1.8 6 0 10" fill="none" stroke="#6ec6ff" stroke-width="2.4" stroke-linecap="round"/>`;
const steam = `<g class="ge-steam"><path d="M20 30 q-3 -5 0 -9 q3 -4 0 -8" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" opacity=".8"/><path d="M80 30 q3 -5 0 -9 q-3 -4 0 -8" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" opacity=".8"/></g>`;
const confetti = `<g class="ge-confetti">${[
  [14, 18, '#ffd54a'],
  [30, 8, '#ff5c8a'],
  [70, 6, '#7cdc8a'],
  [86, 16, '#6ec6ff'],
  [50, 2, '#c4ff3d'],
]
  .map(([x, y, c], i) => `<rect x="${x}" y="${y}" width="3.4" height="5.4" rx="1" fill="${c}" transform="rotate(${i * 37} ${x} ${y})"/>`)
  .join('')}</g>`;

export const GESTURES: Readonly<Record<Reaction, Gesture>> = {
  // hands on the belly, rocking with laughter
  laugh: { reaction: 'laugh', frame: 'body', label: 'ضحك', markup: hand(34, 90, -20, true, 'ge-l') + hand(66, 90, 20, false, 'ge-r') },
  // both hands on the cheeks
  surprised: { reaction: 'surprised', frame: 'face', label: 'صدمة', markup: hand(29, 63, -8, true, 'ge-l') + hand(71, 63, 8, false, 'ge-r') },
  // fists shaking at the shoulders, steam
  angry: { reaction: 'angry', frame: 'body', label: 'عصبية', markup: fist(18, 74, -10, true, 'ge-l') + fist(82, 74, 10, false, 'ge-r') + steam },
  // both arms up, confetti
  celebrate: { reaction: 'celebrate', frame: 'body', label: 'احتفال', markup: hand(15, 42, -30, true, 'ge-l') + hand(85, 42, 30, false, 'ge-r') + confetti },
  // clapping in front of the chest
  clap: { reaction: 'clap', frame: 'body', label: 'تصفيق', markup: hand(42, 86, 60, true, 'ge-l') + hand(58, 86, -60, false, 'ge-r') },
  // one hand over the eyes
  facepalm: { reaction: 'facepalm', frame: 'face', label: 'يا ساتر', markup: hand(50, 47, 0, false, 'ge-r ge-palm', 2) },
  // wiping the tears
  cry: { reaction: 'cry', frame: 'face', label: 'بكي', markup: tears + fist(37, 57, -10, true, 'ge-l') + fist(63, 57, 10, false, 'ge-r') },
  // scratching the head
  confused: { reaction: 'confused', frame: 'face', label: 'محتار', markup: hand(72, 24, 40, false, 'ge-r') },
  // a friendly wave
  greet: { reaction: 'greet', frame: 'body', label: 'سلام', markup: hand(80, 58, 12, false, 'ge-r ge-wave', 1.3) },
  // fists pumped high
  victory: { reaction: 'victory', frame: 'body', label: 'فوز', markup: fist(16, 44, -12, true, 'ge-l', 1.3) + fist(84, 44, 12, false, 'ge-r', 1.3) + confetti },
  // "no, no": both hands waving in front
  deny: { reaction: 'deny', frame: 'body', label: 'لا لا', markup: hand(38, 80, -10, true, 'ge-l') + hand(62, 80, 10, false, 'ge-r') },
  // rubbing the hands together
  sneaky: { reaction: 'sneaky', frame: 'body', label: 'خبث', markup: hand(45, 86, 70, true, 'ge-l') + hand(55, 86, -70, false, 'ge-r') },
};
