/** The four game worlds of the library (their colours follow the games in them). */
import { GAME_IDS } from '../../shared/games.ts';
import { GAME_THEME, type GameFamily } from '../design/tokens.ts';

/** the four game families of the library (their colours come from the games in them) */
export const FAMILIES: Record<GameFamily, { name: string; blurb: string; color: string }> = {
  mystery: { name: 'ألغاز وخداع', blurb: 'في واحد بيكذب... اكشفه', color: '#8b5cff' },
  brains: { name: 'مخ وسرعة', blurb: 'مين أسرع وأشطر بالشلة', color: '#00d1e0' },
  creative: { name: 'رسم وإبداع', blurb: 'ارسم، خرب، وخلّيهم يخمّنوا', color: '#3ff0a6' },
  party: { name: 'ضحك وسهرة', blurb: 'أسئلة محرجة وضحك للصبح', color: '#ff3d5a' },
};
export const FAMILY_ORDER: GameFamily[] = ['mystery', 'brains', 'creative', 'party'];
/** Arabic number agreement: لعبة / لعبتين / ٣ ألعاب / ١١ لعبة */
export const gamesCount = (n: number) => (n === 1 ? 'لعبة وحدة' : n === 2 ? 'لعبتين' : n <= 10 ? `${n} ألعاب` : `${n} لعبة`);
export const gamesOf = (f: GameFamily) => GAME_IDS.filter((id) => GAME_THEME[id].family === f);
