/**
 * KHABSA design tokens (TypeScript side). The CSS side lives in `styles.css` (@theme): both use the same values.
 *
 *   Foundation  one dark indigo-night base for every page (ink scale), raised glass surfaces on top of it.
 *   Accents     electric purple (brand, primary actions), vibrant blue (azure), cyan (volt: focus, selection, links),
 *               coral, orange (sun), pink (zing: danger, hot moments), green (lime: success, online, speaking),
 *               yellow (gold: points, crowns, rewards).
 *   Games       every game owns one colour (GAME_THEME). It lights its tile, its stage header, its lobby table and
 *               its results, always on the dark foundation (never a full-page flood), so text contrast never changes.
 *   Paper       prompt and playing cards are the one light material (cool paper, dark ink).
 *
 * See docs/DESIGN_SYSTEM.md for how to use them.
 */
import type { GameId } from '../../shared/games.ts';

export const PALETTE = {
  night: '#07050f',
  surface: '#130f26',
  /** ember: the brand light */
  purple: '#a184ff',
  purpleDeep: '#7b55f5',
  ember: '#ff2d72',
  sunset: '#ff8a3d',
  blue: '#2f8dff',
  /** signal: focus, live, your turn */
  cyan: '#c4ff3d',
  coral: '#ff7b6b',
  orange: '#ff8a3d',
  pink: '#ff5bd6',
  green: '#3ff0a6',
  yellow: '#ffc531',
  onAccent: '#120d22',
  paper: '#fff8ef',
  paperMuted: '#6e5a63',
  white: '#ffffff',
} as const;

/** the brand light (primary keys, the logo): ember pink to sunset orange */
export const BRAND_GRADIENT = ['#ff2d72', '#ff5a4f', '#ff8a3d'] as const;
/** the wordmark */
export const WORDMARK_GRADIENT = ['#ffc531', '#ff8a3d', '#ff2d72'] as const;

/** a celebration uses the whole jewel set */
export const CELEBRATION = [PALETTE.ember, PALETTE.sunset, PALETTE.yellow, PALETTE.cyan, PALETTE.green, PALETTE.blue, PALETTE.purple, PALETTE.pink] as const;

/** toast / notice kinds */
export const NOTICE = {
  info: PALETTE.blue,
  success: PALETTE.green,
  warning: PALETTE.sunset,
  error: PALETTE.ember,
} as const;

// ------------------------------------------------------------------ colour maths (tiny, no dependency)
const hex = (h: string) => {
  const v = h.replace('#', '');
  return [0, 2, 4].map((i) => parseInt(v.slice(i, i + 2), 16));
};
const toHex = (rgb: number[]) => `#${rgb.map((c) => Math.round(Math.max(0, Math.min(255, c))).toString(16).padStart(2, '0')).join('')}`;
/** mix a colour with white (amount > 0) or black (amount < 0) */
export function shade(h: string, amount: number): string {
  const [r, g, b] = hex(h);
  const t = amount > 0 ? 255 : 0;
  const p = Math.abs(amount);
  return toHex([r + (t - r) * p, g + (t - g) * p, b + (t - b) * p]);
}
export function luminance(h: string): number {
  const f = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  const [r, g, b] = hex(h);
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}
export function contrast(a: string, b: string): number {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}
/** white or the dark ink, whichever reads better on `bg` */
export const inkOn = (bg: string) => (contrast(PALETTE.white, bg) >= contrast(PALETTE.onAccent, bg) ? PALETTE.white : PALETTE.onAccent);
export function rgba(h: string, a: number) {
  const [r, g, b] = hex(h);
  return `rgb(${r} ${g} ${b} / ${a})`;
}

// ------------------------------------------------------------------ game identities
export type GameFamily = 'mystery' | 'brains' | 'creative' | 'party';
/** every game's own colour, grouped by family so neighbouring games feel related but never identical */
const GAME_BASE: Record<GameId, { color: string; family: GameFamily }> = {
  // mystery: deep jewels (violet, indigo, royal blue, amethyst)
  'outsider-word': { color: '#8b5cff', family: 'mystery' },
  'outsider-draw': { color: '#c04dff', family: 'mystery' },
  'secret-mission': { color: '#5b63ff', family: 'mystery' },
  'innocent-suspect': { color: '#3c7dff', family: 'mystery' },
  'believe-lie': { color: '#e55cff', family: 'mystery' },
  // brains: electric cool tones
  'outsider-picture': { color: '#22a7ff', family: 'brains' },
  'speed-quiz': { color: '#00d1e0', family: 'brains' },
  'five-seconds': { color: '#b8f52e', family: 'brains' },
  'same-brain': { color: '#2ee6b0', family: 'brains' },
  // creative: fresh
  'draw-guess': { color: '#3ff0a6', family: 'creative' },
  'drawing-chaos': { color: '#ff8a3d', family: 'creative' },
  // party: hot souk lights
  'crazy-auction': { color: '#ffc531', family: 'party' },
  'khabsa-court': { color: '#ffa726', family: 'party' },
  'most-likely': { color: '#ff6b3d', family: 'party' },
  taboo: { color: '#ff3d5a', family: 'party' },
  'cursed-word': { color: '#ff2d72', family: 'party' },
  'make-laugh': { color: '#ff5bd6', family: 'party' },
  'odd-question': { color: '#ff7eb6', family: 'party' },
};

export interface GameTheme {
  /** the game's colour: its scene background and fills */
  bg: string;
  /** a darker step of it (strips, pressed states) */
  deep: string;
  /** text that reads on `bg` / `deep` */
  ink: string;
  /** a lighter step for text, icons and glows on the dark foundation */
  accent: string;
  /** the game's colour dark enough for text on the day theme (at least 4.5:1 on white) */
  textLight: string;
  family: GameFamily;
}

export const GAME_THEME: Record<GameId, GameTheme> = Object.fromEntries(
  Object.entries(GAME_BASE).map(([id, { color, family }]) => {
    const deep = shade(color, -0.22);
    let textLight = color;
    for (let k = 0.1; contrast(PALETTE.white, textLight) < 4.5 && k < 0.9; k += 0.05) textLight = shade(color, -k);
    return [id, { bg: color, deep, ink: inkOn(deep), accent: shade(color, 0.32), textLight, family }];
  }),
) as Record<GameId, GameTheme>;

/** CSS variables of one game, for `.stage`, `.game-card` and anything tinted by the game (`style={gameVars(id)}`) */
export function gameVars(id: GameId): Record<string, string> {
  const t = GAME_THEME[id];
  return { '--game': t.bg, '--game-deep': t.deep, '--game-accent': t.accent, '--game-ink': t.ink, '--game-text-light': t.textLight };
}
