/**
 * Content quality gate. Entries that are too thin to be funny or fair (one-word clues, filler like "ضحك")
 * are kept out of the playable pool instead of being shown to players.
 */
import type { SuspectCase } from './suspect.ts';

const FILLER = new Set(['ضحك', 'ابتسم', 'ضحكة', 'سخر', 'ضحكة مريبة', 'ابتسم بخبث', 'قال "ما قرأت"']);
const words = (t: string) => t.trim().split(/\s+/).filter(Boolean).length;

/** A clue is playable when it has a few real words and is not a filler reaction. */
export const goodClue = (t: string) => words(t) >= 2 && !FILLER.has(t.trim()) && !/^(ضحك|ابتسم|سخر)\b/.test(t.trim());

export function cleanClues(cases: readonly SuspectCase[]): SuspectCase[] {
  return cases.filter((c) => [...c[3], ...c[4]].every(goodClue) && words(c[5]) >= 4 && words(c[2]) >= 4);
}
