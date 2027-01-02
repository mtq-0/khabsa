/**
 * كذبة وصدّقوها — everyone writes a fake answer, the real answer joins them, everyone votes.
 * Flow per round: write → vote → reveal
 * Secrets: who wrote which answer stays on the server until the reveal.
 */
import { AppError } from '../../../shared/errors.ts';
import { normalizeArabic } from '../../../shared/arabic.ts';
import { sameAnswer } from '../../../shared/matching.ts';
import { baseState, baseView, finish, rankingFromScores, requirePhase, setPhase, shuffle } from '../common.ts';
import type { BaseState, EngineCtx, GameEngine } from '../types.ts';
import { LIE_QUESTIONS, type LieQ } from './content/lies.ts';
import { LIE_QUESTIONS_2 } from './content/lies2.ts';
import { addPoints, inPlay, oneOf, pickFresh, userText } from './kit.ts';

const POOL: readonly LieQ[] = [...LIE_QUESTIONS, ...LIE_QUESTIONS_2];
const key = (q: LieQ) => q[0];
const REVEAL_SECONDS = 14;

interface Option {
  id: string;
  text: string;
  /** players who wrote this answer (empty for the real answer and the house answer) */
  authors: string[];
  kind: 'real' | 'lie' | 'house';
}

export interface BelieveLieState extends BaseState {
  settings: { writeSeconds: number; voteSeconds: number };
  qIdx: number[];
  question: string;
  real: string;
  house: string;
  fakes: Record<string, string>;
  /** per player this round: how often their lie was "too close to the real answer" (capped, so it cannot be used to probe) */
  closeTries?: Record<string, number>;
  options: Option[];
  votes: Record<string, string>;
  roundPoints: Record<string, number>;
  fooled: Record<string, number>;
  history: { round: number; question: string; real: string }[];
}

/** a made-up answer too close to the real one would make the real answer impossible to tell apart */
export const MAX_CLOSE_WARNINGS = 2;

export function tooCloseToReal(fake: string, real: string): boolean {
  // the real answers often start with the answer and continue with an explanation in brackets: compare the first part too
  const head = real.split(/[(/،]/)[0];
  return sameAnswer(fake, real, 'normal') || (head.trim() !== '' && sameAnswer(fake, head, 'normal'));
}

export function createBelieveLieEngine(): GameEngine<BelieveLieState> {
  function startRound(s: BelieveLieState, ctx: EngineCtx) {
    s.round += 1;
    const q = POOL[s.qIdx[s.round - 1]];
    s.question = q[0];
    s.real = q[1];
    s.house = q[2];
    s.fakes = {};
    s.closeTries = {};
    s.options = [];
    s.votes = {};
    s.roundPoints = {};
    setPhase(s, 'write', ctx, s.settings.writeSeconds);
  }

  function toVote(s: BelieveLieState, ctx: EngineCtx) {
    // identical lies are merged: the authors share the option (and the points)
    const byKey = new Map<string, Option>();
    for (const [pid, text] of Object.entries(s.fakes)) {
      if (tooCloseToReal(text, s.real)) continue;
      const k = normalizeArabic(text).replace(/\s/g, '');
      const o = byKey.get(k);
      if (o) o.authors.push(pid);
      else byKey.set(k, { id: '', text, authors: [pid], kind: 'lie' });
    }
    const opts: Option[] = [...byKey.values(), { id: '', text: s.real, authors: [], kind: 'real' }];
    // the house answer fills the table when the group wrote too few lies, so there is always something to doubt
    const lies = opts.length - 1;
    if (lies < Math.min(3, s.players.length) && !byKey.has(normalizeArabic(s.house).replace(/\s/g, ''))) opts.push({ id: '', text: s.house, authors: [], kind: 'house' });
    s.options = shuffle(opts, ctx.rng).map((o, i) => ({ ...o, id: `o${i}` }));
    s.votes = {};
    setPhase(s, 'vote', ctx, s.settings.voteSeconds);
  }

  function toReveal(s: BelieveLieState, ctx: EngineCtx) {
    s.roundPoints = {};
    for (const [voter, optId] of Object.entries(s.votes)) {
      const o = s.options.find((x) => x.id === optId);
      if (!o) continue;
      if (o.kind === 'real') addPoints(s, s.roundPoints, voter, 2);
      for (const a of o.authors) {
        addPoints(s, s.roundPoints, a, 1);
        s.fooled[a] = (s.fooled[a] ?? 0) + 1;
      }
    }
    s.history.push({ round: s.round, question: s.question, real: s.real });
    setPhase(s, 'reveal', ctx, REVEAL_SECONDS);
  }

  function advance(s: BelieveLieState, ctx: EngineCtx) {
    if (s.round >= s.totalRounds) {
      const res = rankingFromScores(s);
      const best = Object.entries(s.fooled).sort((a, b) => b[1] - a[1])[0];
      if (best && best[1] > 0) res.awards = [{ playerId: best[0], title: `أشطر كذّاب: خدع ${best[1]} صوت`, emoji: '🤥' }];
      finish(s, ctx, res);
    } else startRound(s, ctx);
  }

  const writers = (s: BelieveLieState) => s.players;

  const engine: GameEngine<BelieveLieState> = {
    id: 'believe-lie',
    minPlayers: 3,
    maxPlayers: 12,
    staticContent: true,
    content: () => ({ kind: 'word', count: 0 }),
    init(input, ctx) {
      const st = input.settings;
      const want = { easy: 'e', medium: 'm', hard: 'h' }[String(st.difficulty) as 'easy'];
      const chosen = pickFresh(POOL, key, Number(st.rounds), input.used ?? [], ctx.rng, (q) => !want || q[3] === want);
      const s: BelieveLieState = {
        ...baseState('believe-lie', input, chosen.length),
        settings: { writeSeconds: Number(st.writeSeconds), voteSeconds: Number(st.voteSeconds) },
        qIdx: chosen.map((q) => POOL.indexOf(q)),
        question: '',
        real: '',
        house: '',
        fakes: {},
        options: [],
        votes: {},
        roundPoints: {},
        fooled: {},
        history: [],
      };
      startRound(s, ctx);
      return s;
    },
    usedKeys: (s) => s.qIdx.map((i) => key(POOL[i])),
    act(s, pid, type, payload, ctx) {
      if (type === 'host:skip' || type === 'host:next') return engine.tick(s, ctx);
      inPlay(s, pid);
      switch (type) {
        case 'lie': {
          requirePhase(s, 'write');
          const text = userText(payload, 'text', 60);
          if (text.length < 2) throw new AppError('VALIDATION', 'اكتب جواب أطول شوي.');
          if (tooCloseToReal(text, s.real)) {
            // warn twice; after that the text is taken without a word and left out of the vote, so the warning
            // cannot be used again and again to find the real answer
            const tries = (s.closeTries ??= {});
            tries[pid] = (tries[pid] ?? 0) + 1;
            if (tries[pid] <= MAX_CLOSE_WARNINGS) throw new AppError('INVALID_ACTION', 'هاد قريب كثير من الجواب الحقيقي! اكتب كذبة غيرها.');
          }
          s.fakes[pid] = text;
          if (writers(s).every((p) => s.fakes[p])) toVote(s, ctx);
          return;
        }
        case 'vote': {
          requirePhase(s, 'vote');
          const id = oneOf(payload, 'option', s.options.map((o) => o.id));
          const o = s.options.find((x) => x.id === id)!;
          if (o.authors.includes(pid)) throw new AppError('INVALID_ACTION', 'ما بتقدر تصوّت لجوابك.');
          s.votes[pid] = id;
          if (s.players.every((p) => s.votes[p])) toReveal(s, ctx);
          return;
        }
        default:
          throw new AppError('INVALID_ACTION');
      }
    },
    tick(s, ctx) {
      switch (s.phase) {
        case 'write':
          return toVote(s, ctx);
        case 'vote':
          return toReveal(s, ctx);
        case 'reveal':
          return advance(s, ctx);
      }
    },
    playerLeft(s, pid, ctx) {
      s.players = s.players.filter((p) => p !== pid);
      delete s.votes[pid];
      if (s.players.length < 3) {
        return finish(s, ctx, rankingFromScores(s));
      }
      // the leaver's lie stays in the pool (it is already a legitimate option), only the waiting changes
      if (s.phase === 'write' && writers(s).every((p) => s.fakes[p])) toVote(s, ctx);
      else if (s.phase === 'vote' && s.players.every((p) => s.votes[p])) toReveal(s, ctx);
    },
    view(s, viewer, now) {
      const voting = s.phase === 'vote';
      const revealed = s.phase === 'reveal';
      return {
        ...baseView(s, now),
        question: s.question,
        me: { isPlayer: s.players.includes(viewer), lie: s.fakes[viewer] ?? null, voted: s.votes[viewer] ?? null },
        wroteCount: Object.keys(s.fakes).length,
        wroteBy: Object.keys(s.fakes),
        votedCount: Object.keys(s.votes).length,
        votedBy: Object.keys(s.votes),
        // the options carry no authors until the reveal; `mine` only marks the viewer's own answer
        options: voting
          ? s.options.map((o) => ({ id: o.id, text: o.text, mine: o.authors.includes(viewer) }))
          : revealed
            ? s.options.map((o) => ({
                id: o.id,
                text: o.text,
                mine: o.authors.includes(viewer),
                kind: o.kind,
                authors: o.authors,
                voters: Object.entries(s.votes).filter(([, v]) => v === o.id).map(([p]) => p),
              }))
            : null,
        roundPoints: revealed ? s.roundPoints : null,
        real: revealed ? s.real : null,
        history: s.history,
      };
    },
  };
  return engine;
}
