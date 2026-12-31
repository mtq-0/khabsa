/**
 * Quick chat: the ten Jordanian one-tap phrases. The text lives here and ONLY here: the client sends a `quipId`, the server looks
 * it up and builds the chat card (and every client shows the sender's character making that expression), so no free text can travel
 * through this path.
 */
export const EXPRESSIONS = ['idle', 'taunt', 'excuse', 'drama', 'flex'] as const;
/** the five faces of a character: idle (breathing), taunt (smug), excuse (nervous), drama (shock / betrayal), flex (victory) */
export type Expression = (typeof EXPRESSIONS)[number];
export type QuipExpression = Exclude<Expression, 'idle'>;

/** the four whole-body animations of Avatar / Bust (`mood` prop, styles.css `.char-*`) */
export type CharMood = 'idle' | 'taunt' | 'shock' | 'victory';

export const EXPRESSION_LABEL: Record<QuipExpression, { label: string; emoji: string }> = {
  taunt: { label: 'غمزة', emoji: '😏' },
  excuse: { label: 'عذر', emoji: '😅' },
  drama: { label: 'دراما', emoji: '😱' },
  flex: { label: 'فلكسة', emoji: '💪' },
};

export interface Quip {
  id: string;
  text: string;
  expression: QuipExpression;
}

export const QUICK_CHAT: readonly Quip[] = [
  { id: 'qc-1', text: 'مش أنا!', expression: 'excuse' },
  { id: 'qc-2', text: 'شو الخبصة هاي؟', expression: 'drama' },
  { id: 'qc-3', text: 'يا زلمة', expression: 'drama' },
  { id: 'qc-4', text: 'أحلى غش', expression: 'taunt' },
  { id: 'qc-5', text: 'فضيحة!', expression: 'drama' },
  { id: 'qc-6', text: 'عادي عادي', expression: 'excuse' },
  { id: 'qc-7', text: 'كفو والله', expression: 'flex' },
  { id: 'qc-8', text: 'لا تصدّقوا', expression: 'excuse' },
  { id: 'qc-9', text: 'تعيش وتوكل غيرها', expression: 'taunt' },
  { id: 'qc-10', text: 'أنا الملك', expression: 'flex' },
];

export function findQuip(id: unknown): Quip | null {
  if (typeof id !== 'string' || id.length > 12) return null;
  return QUICK_CHAT.find((x) => x.id === id) ?? null;
}

export function isExpression(v: unknown): v is Expression {
  return typeof v === 'string' && (EXPRESSIONS as readonly string[]).includes(v);
}

/** minimum time between two quips of the same player (the server enforces it, the bar shows it) */
export const QUIP_COOLDOWN_MS = 3500;
/** how long a quip's expression stays on the character before it goes back to idle */
export const EXPRESSION_MS = 3500;
