/**
 * Discover collections: ways to pick a game by the night you are having, built from each game's real metadata
 * (players, minutes, tags). A game can be in several collections.
 */
import { GAME_IDS, GAMES, type GameId } from '../../shared/games.ts';

export interface Collection {
  id: string;
  name: string;
  emoji: string;
  blurb: string;
  ids: GameId[];
}
const by = (f: (id: GameId) => boolean) => GAME_IDS.filter(f);
const has = (id: GameId, ...tags: string[]) => tags.some((t) => GAMES[id].tags.includes(t));

export const COLLECTIONS: Collection[] = [
  { id: 'two', emoji: '👫', name: 'لاثنين', blurb: 'بتزبط من لاعبين', ids: by((id) => GAMES[id].minPlayers <= 2) },
  { id: 'quick', emoji: '⚡', name: 'سريعة', blurb: '٨ دقايق أو أقل', ids: by((id) => GAMES[id].durationMin <= 8) },
  { id: 'liars', emoji: '🕵', name: 'مين الكذّاب؟', blurb: 'خداع وتحقيق', ids: by((id) => has(id, 'خداع', 'تحقيق')) },
  { id: 'laughs', emoji: '😂', name: 'ضحك مضمون', blurb: 'للسهرات', ids: by((id) => has(id, 'ضحك', 'فوضى')) },
  { id: 'draw', emoji: '🎨', name: 'بالرسم', blurb: 'قلم ولوحة', ids: by((id) => has(id, 'رسم')) },
  { id: 'voice', emoji: '🎙', name: 'بالصوت', blurb: 'أحلى مع المايك', ids: by((id) => has(id, 'صوت', 'حكي', 'نقاش')) },
  { id: 'brains', emoji: '🧠', name: 'مخ وسرعة', blurb: 'منافسة ومعلومات', ids: by((id) => has(id, 'معلومات', 'سرعة', 'منافسة')) },
  { id: 'teams', emoji: '⚔', name: 'فرق ضد فرق', blurb: 'قسّموا الشلة', ids: by((id) => has(id, 'فرق')) },
];
export const collectionById = (id: string | null) => COLLECTIONS.find((c) => c.id === id) ?? null;
