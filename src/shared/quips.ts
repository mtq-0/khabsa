/**
 * Quick quips: short, family-friendly lines (light Jordanian / Levantine Arabic, 2-6 words) a player sends to the
 * room chat with one tap. The text lives here and ONLY here: the client sends a `quipId`, the server looks the line up
 * and builds the chat card, so nobody can send other text through this path.
 *
 * Moods: taunt (teasing), excuse (nervous cover-up), drama (shock / betrayal), flex (celebration).
 * Every mood maps to one of the four character animations (idle, taunt, shock, victory).
 * Each character can add its own lines (CHARACTER_QUIPS, keyed by the character index of avatars.ts);
 * every character always also has the defaults, so there is always something to send.
 */
export const QUIP_MOODS = ['taunt', 'excuse', 'drama', 'flex'] as const;
export type QuipMood = (typeof QUIP_MOODS)[number];

/** the four animated states of a character (CSS keyframes in styles.css: .char-idle / -taunt / -shock / -victory) */
export type CharMood = 'idle' | 'taunt' | 'shock' | 'victory';

export const MOOD_ANIMATION: Record<QuipMood, CharMood> = { taunt: 'taunt', excuse: 'idle', drama: 'shock', flex: 'victory' };

export const MOOD_LABEL: Record<QuipMood, { label: string; emoji: string }> = {
  taunt: { label: 'غمزة', emoji: '😏' },
  excuse: { label: 'عذر', emoji: '😅' },
  drama: { label: 'دراما', emoji: '😱' },
  flex: { label: 'فلكسة', emoji: '💪' },
};

export interface Quip {
  id: string;
  mood: QuipMood;
  text: string;
}

const q = (prefix: string, mood: QuipMood, lines: string[]): Quip[] => lines.map((text, i) => ({ id: `${prefix}-${mood}-${i + 1}`, mood, text }));

export const DEFAULT_QUIPS: readonly Quip[] = [
  ...q('q', 'taunt', [
    'يا عيب الشوم!', 'نمت ولا شو؟', 'ولا يهمك، حاول كمان', 'شكلك عم تحلم', 'بسرعة، العمر قصير!',
    'هاي بدها شطارة', 'يا حرام، قريب!', 'استنينا كتير', 'ركّز يا بطل', 'مين علّمك هيك؟',
  ]),
  ...q('q', 'excuse', [
    'والله ما قصدي!', 'الشاشة هنّجت', 'النت عندي ضعيف', 'كنت بجرّب بس', 'مش أنا والله',
    'اللي قال لك هيك؟', 'يعني... صدفة', 'كانت خطة سرية', 'إيدي زلّت', 'بعدين بفسّر لكم',
  ]),
  ...q('q', 'drama', [
    'ما كنت متوقعها منك!', 'طعنتني من الخلف', 'يا الله شو هاد؟', 'ما صدّق عيوني', 'حتى إنت يا بروتس؟',
    'خيانة عظمى!', 'قلبي وقع', 'مستحيل هاد يصير', 'انصدمت والله', 'ضاعت الثقة',
  ]),
  ...q('q', 'flex', [
    'أنا الأسطورة!', 'سهلة وبسيطة', 'قلتلكم أنا الأشطر', 'تصفيق حار لإلي', 'ضربة معلّم',
    'هيك الشغل!', 'بلا فخر', 'مين بدو يتحدى؟', 'عمل نظيف', 'سلّموا عالفايز',
  ]),
];

/** per-character extras, keyed by the character index (same order as AVATAR_CHARACTERS) */
export const CHARACTER_QUIPS: Readonly<Record<number, readonly Quip[]>> = {
  4: [...q('c4', 'taunt', ['حمّصنا يا معلم!']), ...q('c4', 'excuse', ['الزيت كان بارد']), ...q('c4', 'drama', ['فلافلي انحرقت!']), ...q('c4', 'flex', ['مقرمشة من برّا وجوّا'])],
  5: [...q('c5', 'taunt', ['اشرب قهوتك وهدّي']), ...q('c5', 'excuse', ['الدلّة كانت فاضية']), ...q('c5', 'drama', ['انكبّت القهوة!']), ...q('c5', 'flex', ['قهوتي سادة وأنا الأساس'])],
  9: [...q('c9', 'taunt', ['يا ستي شو هالحركات']), ...q('c9', 'excuse', ['ما سمعت من الزحمة']), ...q('c9', 'drama', ['يا ويلي عليكم!']), ...q('c9', 'flex', ['الله يحميها لإلي'])],
  12: [...q('c12', 'taunt', ['سجّل ملاحظة!']), ...q('c12', 'excuse', ['الواجب أكله القط']), ...q('c12', 'drama', ['علامة صفر؟!']), ...q('c12', 'flex', ['العلامة الكاملة إلي'])],
  13: [...q('c13', 'taunt', ['برّا الملعب يا ولد']), ...q('c13', 'excuse', ['الكورة كانت مبلولة']), ...q('c13', 'drama', ['هدف بمرمانا!']), ...q('c13', 'flex', ['هاتريك يا شباب!'])],
  14: [...q('c14', 'taunt', ['طبختك ناقصها ملح']), ...q('c14', 'excuse', ['المنسف تأخر شوي']), ...q('c14', 'drama', ['اللبن انقطع!']), ...q('c14', 'flex', ['منسف على أصوله'])],
  22: [...q('c22', 'taunt', ['صافرة وبطاقة صفرا']), ...q('c22', 'excuse', ['ما شفت الحركة']), ...q('c22', 'drama', ['ضربة جزاء؟!']), ...q('c22', 'flex', ['القرار قراري'])],
  30: [...q('c30', 'taunt', ['بشخر عليك من فوق']), ...q('c30', 'excuse', ['السنام غطّى عيوني']), ...q('c30', 'drama', ['انكسر السنام!']), ...q('c30', 'flex', ['صبر الجمل والفوز إلي'])],
  31: [...q('c31', 'taunt', ['مياو، شو هالأداء']), ...q('c31', 'excuse', ['الخيط لفّ علي']), ...q('c31', 'drama', ['مين أخد سمكتي؟']), ...q('c31', 'flex', ['سبع أرواح وأنا الأول'])],
};

/** every line a character may send: its own first, then the defaults (so each mood always has lines) */
export function quipsFor(characterIndex: number): Quip[] {
  return [...(CHARACTER_QUIPS[characterIndex] ?? []), ...DEFAULT_QUIPS];
}

/** the line with this id, if this character is allowed to send it (a default, or one of its own) */
export function findQuip(id: unknown, characterIndex: number): Quip | null {
  if (typeof id !== 'string' || id.length > 20) return null;
  return quipsFor(characterIndex).find((x) => x.id === id) ?? null;
}

export function isQuipMood(v: unknown): v is QuipMood {
  return typeof v === 'string' && (QUIP_MOODS as readonly string[]).includes(v);
}

/** minimum time between two quips of the same player (the server enforces it, the bar shows it) */
export const QUIP_COOLDOWN_MS = 4000;
