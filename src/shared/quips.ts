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

/**
 * The body reactions every character can perform (the emote's gesture: hands, body motion). Each one is drawn on the player's
 * OWN character (same face, skin, clothes), so a clap looks like your character clapping. The look is client-side
 * (src/client/characters/gestures.ts); the server only sends which one.
 */
export const REACTIONS = ['laugh', 'surprised', 'angry', 'celebrate', 'clap', 'facepalm', 'cry', 'confused', 'greet', 'victory', 'deny', 'sneaky'] as const;
export type Reaction = (typeof REACTIONS)[number];

export interface Quip {
  id: QuipId;
  text: string;
  expression: QuipId;
  /** what the character does with its body while making the face */
  reaction: Reaction;
}

/** the exact ten, in the order the bar shows them */
export const QUICK_CHAT: readonly Quip[] = [
  { id: 'not_me', text: 'مش أنا!', expression: 'not_me', reaction: 'deny' },
  { id: 'what_chaos', text: 'شو الخبصة هاي؟', expression: 'what_chaos', reaction: 'confused' },
  { id: 'ya_zalameh', text: 'يا زلمة', expression: 'ya_zalameh', reaction: 'facepalm' },
  { id: 'nice_cheat', text: 'أحلى غش', expression: 'nice_cheat', reaction: 'sneaky' },
  { id: 'scandal', text: 'فضيحة!', expression: 'scandal', reaction: 'surprised' },
  { id: 'chill', text: 'عادي عادي', expression: 'chill', reaction: 'greet' },
  { id: 'respect', text: 'كفو والله', expression: 'respect', reaction: 'clap' },
  { id: 'dont_believe', text: 'لا تصدّقوا', expression: 'dont_believe', reaction: 'cry' },
  { id: 'gotcha', text: 'تعيش وتوكل غيرها', expression: 'gotcha', reaction: 'laugh' },
  { id: 'king', text: 'أنا الملك', expression: 'king', reaction: 'victory' },
];

/**
 * No spoken words: a quick-chat line is never said out loud. Each one has its own short NON-verbal sound effect
 * (laugh-like bounces, a gasp sting, applause, a fanfare...), synthesised in the browser (src/client/fx/quickChatAudio.ts).
 */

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
