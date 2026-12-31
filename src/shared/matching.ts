/**
 * Arabic answer matching for نفس المخ, with no AI service: normalisation plus configurable rules.
 *
 *  - strict: the normalised answers must be identical
 *  - normal: also plural / gender endings, word order, and one typo in words of four letters or more
 *  - loose:  also two typos in long answers, and a single word that is part of a longer answer
 */
import { levenshtein, normalizeArabic } from './arabic.ts';

export type Strictness = 'strict' | 'normal' | 'loose';

const INDIC = '٠١٢٣٤٥٦٧٨٩';
const PERSIAN = '۰۱۲۳۴۵۶۷۸۹';
const FILLERS = new Set(['يعني', 'شي', 'اي', 'حبه', 'شوي', 'اكيد', 'بس', 'يا']);

/** The comparison key of one answer: spelling variants and dialect spellings collapse into the same string. */
export function matchKey(input: string, strictness: Strictness = 'normal'): string {
  let s = input.normalize('NFKC').toLowerCase();
  s = s.replace(/[٠-٩]/g, (d) => String(INDIC.indexOf(d))).replace(/[۰-۹]/g, (d) => String(PERSIAN.indexOf(d)));
  s = s.replace(/[ڤ]/g, 'ف').replace(/[پ]/g, 'ب').replace(/[چ]/g, 'ج').replace(/[گکڪ]/g, 'ك').replace(/ی/g, 'ي').replace(/[ھہ]/g, 'ه').replace(/ء/g, '');
  // "كتييير" -> "كتير": three or more of the same letter are one (loose: two as well)
  s = s.replace(strictness === 'loose' ? /(.)\1+/gu : /(.)\1{2,}/gu, '$1');
  s = normalizeArabic(s);
  // a leading "و" glued to the word ("وبطيخ") is the conjunction in short answers
  let words = s.split(' ').filter(Boolean);
  if (strictness !== 'strict') {
    words = words.map((w) => (w.length > 4 && w.startsWith('و') ? w.slice(1) : w)).filter((w) => !FILLERS.has(w) || words.length === 1);
    words = words.map(stem);
    words.sort();
  }
  return words.join(' ');
}

/** Light stemming: plural and dual endings and the feminine ending, only for words that stay long enough. */
function stem(w: string): string {
  for (const suf of ['ات', 'ون', 'ين', 'ان']) if (w.length >= suf.length + 3 && w.endsWith(suf)) return w.slice(0, -suf.length);
  if (w.length >= 5 && w.endsWith('ه')) return w.slice(0, -1);
  return w;
}

/** Two words are the same word typed differently: exact, or one (two when loose) letter off in a word of 4+ (6+) letters. Numbers are never fuzzy. */
function tokenClose(x: string, y: string, strictness: Strictness): boolean {
  if (x === y) return true;
  if (/\d/.test(x) || /\d/.test(y)) return false;
  const min = Math.min(x.length, y.length);
  if (min < 4) return false;
  const d = levenshtein(x, y);
  return d <= 1 || (strictness === 'loose' && min >= 6 && d <= 2);
}

export function sameAnswer(a: string, b: string, strictness: Strictness = 'normal'): boolean {
  const ka = matchKey(a, strictness);
  const kb = matchKey(b, strictness);
  if (!ka || !kb) return false;
  if (ka === kb || ka.replace(/\s/g, '') === kb.replace(/\s/g, '')) return true;
  if (strictness === 'strict') return false;
  const ta = ka.split(' ');
  const tb = kb.split(' ');
  // same number of words, each one the same word (or a near typo of it)
  if (ta.length === tb.length && ta.every((t, i) => tokenClose(t, tb[i], strictness))) return true;
  // one long word typed with a typo and glued/unglued to its neighbour ("بطيخ احمر" vs "بطيخاحمر")
  if (ta.length !== tb.length && ka.replace(/\s/g, '').length >= 6 && tokenClose(ka.replace(/\s/g, ''), kb.replace(/\s/g, ''), strictness)) return true;
  if (strictness === 'loose') {
    const [small, big] = ta.length <= tb.length ? [ta, tb] : [tb, ta];
    if (small.length === 1 && big.length > 1 && small[0].length >= 3 && big.includes(small[0])) return true;
  }
  return false;
}

/** Groups equal answers (union-find over pairs). Returns clusters of indexes; empty answers are never clustered. */
export function clusterAnswers(answers: string[], strictness: Strictness = 'normal'): number[][] {
  const parent = answers.map((_, i) => i);
  const find = (x: number): number => (parent[x] === x ? x : (parent[x] = find(parent[x])));
  for (let i = 0; i < answers.length; i++) for (let j = i + 1; j < answers.length; j++) if (sameAnswer(answers[i], answers[j], strictness)) parent[find(j)] = find(i);
  const groups = new Map<number, number[]>();
  answers.forEach((a, i) => {
    if (!matchKey(a, strictness)) return;
    const r = find(i);
    groups.set(r, [...(groups.get(r) ?? []), i]);
  });
  return [...groups.values()];
}
