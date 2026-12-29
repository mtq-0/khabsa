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

export const AVATAR_PALETTES = [
  ['#ffc42e', '#ff9440'],
  ['#ff8db4', '#e8528a'],
  ['#58bfeb', '#2784bd'],
  ['#ff7f5c', '#c93a18'],
  ['#8fdcc0', '#3fa284'],
  ['#b58ad8', '#6d3f94'],
  ['#a5dc6a', '#4f9a35'],
  ['#ffe3a1', '#e0a63a'],
  ['#2f8a94', '#12525a'],
  ['#c9d3e8', '#6f86b8'],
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
