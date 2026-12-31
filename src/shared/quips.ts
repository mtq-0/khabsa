/**
 * Quick chat: the ten Jordanian one-tap phrases and nothing else. The text lives here and ONLY here: the client sends a `quipId`,
 * the server looks it up (and checks that any text / expression sent along matches), builds the chat card, and every client shows
 * the sender's character making that quip's own expression. No free text can travel through this path.
 *
 * The look of each expression (face, FX, animation) is client-side: src/client/characters/quickQuips.ts.
 */
export const QUIP_IDS = ['not_me', 'what_chaos', 'ya_zalameh', 'nice_cheat', 'scandal', 'chill', 'respect', 'dont_believe', 'gotcha', 'king'] as const;
export type QuipId = (typeof QUIP_IDS)[number];

/** every quip has its own expression (same name as the quip); `idle` is the resting face */
export type Expression = 'idle' | QuipId;

export interface Quip {
  id: QuipId;
  text: string;
  expression: QuipId;
}

/** the exact ten, in the order the bar shows them */
export const QUICK_CHAT: readonly Quip[] = [
  { id: 'not_me', text: 'مش أنا!', expression: 'not_me' },
  { id: 'what_chaos', text: 'شو الخبصة هاي؟', expression: 'what_chaos' },
  { id: 'ya_zalameh', text: 'يا زلمة', expression: 'ya_zalameh' },
  { id: 'nice_cheat', text: 'أحلى غش', expression: 'nice_cheat' },
  { id: 'scandal', text: 'فضيحة!', expression: 'scandal' },
  { id: 'chill', text: 'عادي عادي', expression: 'chill' },
  { id: 'respect', text: 'كفو والله', expression: 'respect' },
  { id: 'dont_believe', text: 'لا تصدّقوا', expression: 'dont_believe' },
  { id: 'gotcha', text: 'تعيش وتوكل غيرها', expression: 'gotcha' },
  { id: 'king', text: 'أنا الملك', expression: 'king' },
];

/** the one voice clip of every quick-chat line (public/audio/quick-chat/): exactly one file per id, no two ids share a file */
export const QUIP_AUDIO_FILES: Readonly<Record<QuipId, string>> = {
  not_me: 'not-me.mp3',
  what_chaos: 'what-chaos.mp3',
  ya_zalameh: 'ya-zalameh.mp3',
  nice_cheat: 'nice-cheat.mp3',
  scandal: 'scandal.mp3',
  chill: 'chill.mp3',
  respect: 'respect.mp3',
  dont_believe: 'dont-believe.mp3',
  gotcha: 'gotcha.mp3',
  king: 'king.mp3',
};
export const QUIP_AUDIO_DIR = 'audio/quick-chat/';

const BY_ID = new Map<string, Quip>(QUICK_CHAT.map((q) => [q.id, q]));

export function findQuip(id: unknown): Quip | null {
  return typeof id === 'string' ? (BY_ID.get(id) ?? null) : null;
}

export function isQuipId(v: unknown): v is QuipId {
  return typeof v === 'string' && BY_ID.has(v);
}

/** an expression a message or a store may carry: anything unknown (an old saved message) is simply "idle" */
export function asExpression(v: unknown): Expression {
  return isQuipId(v) ? v : 'idle';
}

export type QuipCheck = { ok: true; quip: Quip } | { ok: false; message: string };

/**
 * The one check every transport uses for a quick-chat request: the id must be one of the ten, and when the request also carries the
 * phrase or the expression they must be exactly the configured ones (so a tampered request is refused, never "corrected").
 */
export function checkQuipRequest(p: { quipId?: unknown; text?: unknown; expression?: unknown }): QuipCheck {
  const quip = findQuip(p.quipId);
  if (!quip) return { ok: false, message: 'الجملة هاي مش موجودة.' };
  if (p.text !== undefined && p.text !== '' && p.text !== quip.text) return { ok: false, message: 'نص الجملة مش مطابق.' };
  if (p.expression !== undefined && p.expression !== quip.expression) return { ok: false, message: 'التعبير مش مطابق للجملة.' };
  return { ok: true, quip };
}

/** minimum time between two quips of the same player (the server enforces it per player, the bar shows it) */
export const QUIP_COOLDOWN_MS = 3500;
/** how long a quip's expression stays on the character before it goes back to idle */
export const EXPRESSION_MS = 3500;

/** the four whole-body animations of the older Avatar / Bust `mood` prop (styles.css `.char-*`) */
export type CharMood = 'idle' | 'taunt' | 'shock' | 'victory';
