/**
 * Shared helpers of the ten party games: picking built-in content without repeats,
 * safe text input, fair rotation and a few small state utilities.
 * Everything here is pure (no Node APIs) so the engines also run inside the GitHub Pages host.
 */
import { AppError } from '../../../shared/errors.ts';
import { cleanText, maskProfanity } from '../../security/text.ts';
import { asObject } from '../common.ts';
import type { BaseState } from '../types.ts';

/**
 * Picks `n` items. Items whose key is not in `used` come first (random order). If the pool is not big enough,
 * the ones played longest ago (earliest in `used`) are taken, so nothing repeats within a session or a room's games.
 */
export function pickFresh<T>(pool: readonly T[], keyOf: (t: T) => string, n: number, used: readonly string[], rng: () => number, accept?: (t: T) => boolean): T[] {
  const usedAt = new Map<string, number>();
  used.forEach((k, i) => usedAt.set(k, i));
  let items = accept ? pool.filter(accept) : pool.slice();
  if (items.length < n && accept) items = pool.slice(); // the filter was too strict: relax it rather than fail
  const shuffled = items.map((t) => ({ t, r: rng() }));
  shuffled.sort((a, b) => a.r - b.r);
  const fresh = shuffled.filter((x) => !usedAt.has(keyOf(x.t))).map((x) => x.t);
  if (fresh.length >= n) return fresh.slice(0, n);
  const old = shuffled
    .filter((x) => usedAt.has(keyOf(x.t)))
    .sort((a, b) => usedAt.get(keyOf(a.t))! - usedAt.get(keyOf(b.t))!)
    .map((x) => x.t);
  return [...fresh, ...old].slice(0, n);
}

/** Player-written text: control characters stripped, length limited, profanity masked. */
export function userText(payload: unknown, key: string, max: number): string {
  const v = asObject(payload)[key];
  if (typeof v !== 'string') throw new AppError('VALIDATION');
  return maskProfanity(cleanText(v, max));
}

export function oneOf<T>(payload: unknown, key: string, allowed: readonly T[]): T {
  const v = asObject(payload)[key] as T;
  if (!allowed.includes(v)) throw new AppError('VALIDATION');
  return v;
}

export function playerArg(s: BaseState, payload: unknown, key = 'target'): string {
  const v = asObject(payload)[key];
  if (typeof v !== 'string' || !s.players.includes(v)) throw new AppError('VALIDATION', 'اختيار غير صالح.');
  return v;
}

export function inPlay(s: BaseState, playerId: string) {
  if (!s.players.includes(playerId)) throw new AppError('FORBIDDEN', 'إنت متفرج بهالجولة.');
}

export function bad(message: string, code: 'INVALID_ACTION' | 'VALIDATION' = 'INVALID_ACTION'): never {
  throw new AppError(code, message);
}

/** Score that can never go below zero (match results are stored as non-negative numbers). */
export function addPoints(s: BaseState, roundPoints: Record<string, number>, playerId: string, pts: number) {
  if (!s.players.includes(playerId) || !pts) return;
  const before = s.scores[playerId] ?? 0;
  const after = Math.max(0, before + pts);
  s.scores[playerId] = after;
  roundPoints[playerId] = (roundPoints[playerId] ?? 0) + (after - before);
}

/** A fair rotation: nobody has a second turn before everybody had one, and never twice in a row. */
export function nextByTurns(players: readonly string[], counts: Record<string, number>, last: string | null, rng: () => number): string {
  const candidates = last && players.length > 1 ? players.filter((p) => p !== last) : [...players];
  const min = Math.min(...candidates.map((p) => counts[p] ?? 0));
  const pool = candidates.filter((p) => (counts[p] ?? 0) === min);
  const pick = pool[Math.floor(rng() * pool.length)];
  counts[pick] = (counts[pick] ?? 0) + 1;
  return pick;
}

export function randomItem<T>(arr: readonly T[], rng: () => number): T {
  return arr[Math.floor(rng() * arr.length)];
}

/** Splits players into groups of about `size` (random; no group smaller than 2 unless there is just one player). */
export function partition(players: readonly string[], size: number, rng: () => number): string[][] {
  const shuffled = players.map((p) => ({ p, r: rng() })).sort((a, b) => a.r - b.r).map((x) => x.p);
  const groups: string[][] = [];
  for (let i = 0; i < shuffled.length; i += size) groups.push(shuffled.slice(i, i + size));
  if (groups.length > 1 && groups[groups.length - 1].length === 1) groups[groups.length - 2].push(groups.pop()![0]);
  return groups;
}

/** Strict majority of yes over no among those who voted. */
export function majority(votes: Record<string, boolean>): boolean {
  const vals = Object.values(votes);
  const yes = vals.filter(Boolean).length;
  return yes > vals.length - yes;
}
