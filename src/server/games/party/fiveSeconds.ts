/**
 * خمس ثواني — three answers in five seconds, judged by the group.
 * Flow per turn: ready → answer (server countdown) → verify → result
 * The countdown is a server deadline; a typed answer list is accepted until two seconds after it, for slow connections.
 */
import { AppError } from '../../../shared/errors.ts';
import { normalizeArabic } from '../../../shared/arabic.ts';
import { baseState, baseView, finish, rankingFromScores, requirePhase, setPhase } from '../common.ts';
import type { BaseState, EngineCtx, GameEngine } from '../types.ts';
import { FIVE_CHALLENGES, type FiveChallenge } from './content/fiveSeconds.ts';
import { addPoints, inPlay, nextByTurns, pickFresh, userText } from './kit.ts';

const READY_SECONDS = 8;
const VERIFY_SECONDS = 12;
const RESULT_SECONDS = 7;
const GRACE_MS = 2000;

export interface FiveState extends BaseState {
  settings: { seconds: number };
  chIdx: number[];
  turnCounts: Record<string, number>;
  lastTarget: string | null;
  target: string;
  typed: string[];
  votes: Record<string, boolean>;
  success: boolean | null;
  roundPoints: Record<string, number>;
  wins: Record<string, number>;
  answerEndedAt: number;
}

const key = (c: FiveChallenge) => c[2];
const CATEGORY_NAMES = { daily: 'يومياتنا', food: 'أكل', funny: 'مضحك', general: 'ثقافة عامة', places: 'أماكن' } as const;

export function createFiveSecondsEngine(): GameEngine<FiveState> {
  const judges = (s: FiveState) => s.players.filter((p) => p !== s.target);

  function startTurn(s: FiveState, ctx: EngineCtx) {
    s.round += 1;
    s.target = nextByTurns(s.players, s.turnCounts, s.lastTarget, ctx.rng);
    s.lastTarget = s.target;
    s.typed = [];
    s.votes = {};
    s.success = null;
    s.roundPoints = {};
    setPhase(s, 'ready', ctx, READY_SECONDS);
  }

  function go(s: FiveState, ctx: EngineCtx) {
    setPhase(s, 'answer', ctx, s.settings.seconds);
  }

  function toVerify(s: FiveState, ctx: EngineCtx) {
    s.answerEndedAt = ctx.now;
    setPhase(s, 'verify', ctx, VERIFY_SECONDS);
  }

  function closeVerify(s: FiveState, ctx: EngineCtx) {
    const votes = Object.fromEntries(Object.entries(s.votes).filter(([p]) => judges(s).includes(p)));
    const yes = Object.values(votes).filter(Boolean).length;
    // a tie is for the player; with no votes at all there is no judgement
    s.success = Object.keys(votes).length > 0 && yes >= Object.keys(votes).length - yes;
    const hard = FIVE_CHALLENGES[s.chIdx[s.round - 1]][1] === 'h';
    if (s.success) {
      addPoints(s, s.roundPoints, s.target, 3 + (hard ? 1 : 0));
      s.wins[s.target] = (s.wins[s.target] ?? 0) + 1;
    }
    for (const [p, v] of Object.entries(votes)) if (v === s.success) addPoints(s, s.roundPoints, p, 1);
    setPhase(s, 'result', ctx, RESULT_SECONDS);
  }

  function advance(s: FiveState, ctx: EngineCtx) {
    if (s.round >= s.totalRounds) {
      const res = rankingFromScores(s);
      const best = Object.entries(s.wins).sort((a, b) => b[1] - a[1])[0];
      if (best && best[1] > 0) res.awards = [{ playerId: best[0], title: `أسرع مخ: نجح ${best[1]} مرات`, emoji: '⚡' }];
      finish(s, ctx, res);
    } else startTurn(s, ctx);
  }

  const engine: GameEngine<FiveState> = {
    id: 'five-seconds',
    minPlayers: 3,
    maxPlayers: 12,
    staticContent: true,
    content: () => ({ kind: 'word', count: 0 }),
    init(input, ctx) {
      const st = input.settings;
      const cat = String(st.category);
      const want = { easy: 'e', medium: 'm', hard: 'h' }[String(st.difficulty) as 'easy'];
      const chosen = pickFresh(FIVE_CHALLENGES, key, Number(st.rounds), input.used ?? [], ctx.rng, (c) => (cat === 'mixed' || c[0] === cat) && (!want || c[1] === want));
      const s: FiveState = {
        ...baseState('five-seconds', input, chosen.length),
        settings: { seconds: Number(st.seconds) },
        chIdx: chosen.map((c) => FIVE_CHALLENGES.indexOf(c)),
        turnCounts: {},
        lastTarget: null,
        target: '',
        typed: [],
        votes: {},
        success: null,
        roundPoints: {},
        wins: {},
        answerEndedAt: 0,
      };
      startTurn(s, ctx);
      return s;
    },
    usedKeys: (s) => s.chIdx.map((i) => key(FIVE_CHALLENGES[i])),
    act(s, pid, type, payload, ctx) {
      if (type === 'host:skip' || type === 'host:next') return engine.tick(s, ctx);
      inPlay(s, pid);
      switch (type) {
        case 'go': {
          requirePhase(s, 'ready');
          if (pid !== s.target) throw new AppError('FORBIDDEN', 'بس اللي عليه الدور بيبلّش العدّاد.');
          return go(s, ctx);
        }
        case 'answers': {
          // typed answers are optional (the player may say them out loud); accepted during the countdown and a short grace after it
          const inAnswer = s.phase === 'answer';
          const inGrace = s.phase === 'verify' && ctx.now <= s.answerEndedAt + GRACE_MS;
          if (!inAnswer && !inGrace) throw new AppError('INVALID_ACTION', 'فات الوقت!');
          if (pid !== s.target) throw new AppError('FORBIDDEN');
          const list = (payload as { list?: unknown })?.list;
          if (!Array.isArray(list)) throw new AppError('VALIDATION');
          s.typed = list.slice(0, 3).map((x) => userText({ t: x }, 't', 40)).filter(Boolean);
          return;
        }
        case 'verdict': {
          requirePhase(s, 'verify');
          if (pid === s.target) throw new AppError('FORBIDDEN', 'الشلة هي اللي بتحكم.');
          const ok = (payload as { ok?: unknown })?.ok;
          if (typeof ok !== 'boolean') throw new AppError('VALIDATION');
          s.votes[pid] = ok;
          if (judges(s).every((p) => p in s.votes)) closeVerify(s, ctx);
          return;
        }
        default:
          throw new AppError('INVALID_ACTION');
      }
    },
    tick(s, ctx) {
      switch (s.phase) {
        case 'ready':
          return go(s, ctx);
        case 'answer':
          return toVerify(s, ctx);
        case 'verify':
          return closeVerify(s, ctx);
        case 'result':
          return advance(s, ctx);
      }
    },
    playerLeft(s, pid, ctx) {
      s.players = s.players.filter((p) => p !== pid);
      delete s.votes[pid];
      if (s.players.length < 3) return finish(s, ctx, rankingFromScores(s));
      if (pid === s.target && ['ready', 'answer', 'verify'].includes(s.phase)) {
        s.round -= 1;
        return advance(s, ctx);
      }
      if (s.phase === 'verify' && judges(s).every((p) => p in s.votes)) closeVerify(s, ctx);
    },
    view(s, viewer, now) {
      const c = FIVE_CHALLENGES[s.chIdx[Math.max(0, s.round - 1)]];
      const distinct = new Set(s.typed.map((t) => normalizeArabic(t))).size;
      return {
        ...baseView(s, now),
        target: s.target,
        challenge: c ? { text: c[2], category: c[0], categoryName: CATEGORY_NAMES[c[0]], difficulty: c[1] } : null,
        seconds: s.settings.seconds,
        me: { isPlayer: s.players.includes(viewer), isTarget: viewer === s.target, voted: s.votes[viewer] ?? null },
        typed: s.phase === 'answer' && viewer !== s.target ? [] : s.typed,
        typedDistinct: distinct,
        votedCount: Object.keys(s.votes).length,
        votedBy: Object.keys(s.votes),
        judgeCount: judges(s).length,
        result: s.phase === 'result' ? { success: s.success, votes: s.votes, roundPoints: s.roundPoints } : null,
      };
    },
  };
  return engine;
}
