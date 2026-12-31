/**
 * Avatar system: an original cartoon character (Arab / Jordanian, drawn in
 * src/shared/characters.ts — names here, same order) on two flat tones. Encoded as
 * "<characterIndex>-<paletteIndex>" so it is tiny on the wire and easy to validate.
 * Registered users may also upload a profile picture (avatarUrl).
 */
export const AVATAR_CHARACTERS = [
  'أبو العبد',
  'أم العبد',
  'الحجّي أبو صالح',
  'أبو شنب سوّاق التكسي',
  'بيّاع الفلافل',
  'القهوجي',
  'الشب الكول',
  'البنت المهضومة',
  'الولد الشقي',
  'تيتا',
  'البدوي',
  'طالب التوجيهي',
  'الأستاذ',
  'لاعب النشامى',
  'الشيف أبو المناسف',
  'اليوتيوبر',
  'أم العروس',
  'العريس',
  'أبو نومة',
  'أبو زعل',
  'المبرمج',
  'الدكتورة',
  'الحكم',
  'خالتو الحشرية',
  'المهندس',
  'الدبّيك',
  'سيدو',
  'أبو الشاورما',
  'الفنّانة',
  'الكابتن الطيّار',
  'الجمل أبو سنام',
  'بسبس قطّة الحارة',
] as const;

/** the player's own colour behind their character (same order as before: saved avatar codes keep their meaning) */
export const AVATAR_PALETTES = [
  ['#ffd23f', '#ff9f43'],
  ['#ff8cc4', '#e0367f'],
  ['#6d9eff', '#2f5fe0'],
  ['#ff8a7a', '#e0453a'],
  ['#5fe3f7', '#0ea5c4'],
  ['#b69cff', '#7c3aed'],
  ['#8ff0bd', '#16b86a'],
  ['#ffe9a8', '#f0b429'],
  ['#8a8cff', '#4338ca'],
  ['#dcdcf5', '#8b87c2'],
] as const;

export type AvatarCode = `${number}-${number}`;

export function isValidAvatar(code: unknown): code is AvatarCode {
  if (typeof code !== 'string') return false;
  const m = /^(\d{1,2})-(\d{1,2})$/.exec(code);
  if (!m) return false;
  return Number(m[1]) < AVATAR_CHARACTERS.length && Number(m[2]) < AVATAR_PALETTES.length;
}

export function parseAvatar(code: string | null | undefined): { index: number; name: string; from: string; to: string } {
  const safe = code && isValidAvatar(code) ? code : '0-0';
  const [c, p] = safe.split('-').map(Number);
  const pal = AVATAR_PALETTES[p];
  return { index: c, name: AVATAR_CHARACTERS[c], from: pal[0], to: pal[1] };
}

export function randomAvatar(rand: () => number = Math.random): AvatarCode {
  const c = Math.floor(rand() * AVATAR_CHARACTERS.length);
  const p = Math.floor(rand() * AVATAR_PALETTES.length);
  return `${c}-${p}`;
}
