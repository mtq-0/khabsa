/**
 * اضحكني إذا بتقدر — one player tries to stay serious while the others perform.
 * Flow per round: ready → perform → result. No camera, no face recognition: the target says when they laughed
 * and the others can back a claim. A target who stays serious until the end earns the round.
 */
import { AppError } from '../../../shared/errors.ts';
import { baseState, baseView, finish, rankingFromScores, requirePhase, setPhase } from '../common.ts';
import type { BaseState, EngineCtx, GameEngine } from '../types.ts';
import { LAUGH_PROMPTS, type LaughPrompt } from './content/laughPrompts.ts';
import { addPoints, inPlay, nextByTurns, pickFresh, playerArg } from './kit.ts';

const READY_SECONDS = 7;
const RESULT_SECONDS = 9;
const AUTO_AFTER_MS = 10_000;
const MAX_VOUCH_POINTS = 2;
const MAX_CLAIMS = 6;

interface Claim {
  id: number;
  by: string;
  at: number;
  vouches: string[];
}

export interface LaughState extends BaseState {
  settings: { performSeconds: number };
  promptIdx: number[];
  turnCounts: Record<string, number>;
  lastTarget: string | null;
  target: string;
  claims: Claim[];
  nextId: number;
  outcome: null | { kind: 'laughed' | 'survived'; by: string | null; vouchers: string[] };
  roundPoints: Record<string, number>;
  laughs: Record<string, number>;
  survived: Record<string, number>;
}

const key = (p: LaughPrompt) => p[2];
const CATEGORY_NAMES = { joke: 'نكتة', voice: 'صوت', story: 'قصة', challenge: 'تحدي', word: 'كلمات' } as const;

export function createMakeLaughEngine(): GameEngine<LaughState> {
  const others = (s: LaughState) => s.players.filter((p) => p !== s.target);
  /** how many backers make a claim count when the target does not answer */
  const needed = (s: LaughState) => Math.max(2, Math.ceil(others(s).length / 2));

  function startRound(s: LaughState, ctx: EngineCtx) {
    s.round += 1;
    s.target = nextByTurns(s.players, s.turnCounts, s.lastTarget, ctx.rng);
    s.lastTarget = s.target;
    s.claims = [];
    s.outcome = null;
    s.roundPoints = {};
    setPhase(s, 'ready', ctx, READY_SECONDS);
  }

  function endRound(s: LaughState, ctx: EngineCtx, kind: 'laughed' | 'survived', claim: Claim | null) {
    s.claims = [];
    if (kind === 'laughed' && claim) {
      const vouchers = claim.vouches.filter((p) => s.players.includes(p) && p !== s.target).slice(0, MAX_VOUCH_POINTS);
      addPoints(s, s.roundPoints, claim.by, 3 + vouchers.length);
      s.laughs[claim.by] = (s.laughs[claim.by] ?? 0) + 1;
      s.outcome = { kind, by: claim.by, vouchers };
    } else {
      addPoints(s, s.roundPoints, s.target, 3);
      s.survived[s.target] = (s.survived[s.target] ?? 0) + 1;
      s.outcome = { kind: 'survived', by: null, vouchers: [] };
    }
    setPhase(s, 'result', ctx, RESULT_SECONDS);
  }

  /** claims backed by enough people for long enough count even if the target does not answer */
  function autoConfirm(s: LaughState, ctx: EngineCtx) {
    if (s.phase !== 'perform') return;
    const c = s.claims.find((x) => x.vouches.length >= needed(s) && ctx.now >= x.at + AUTO_AFTER_MS);
    if (c) endRound(s, ctx, 'laughed', c);
  }

  function advance(s: LaughState, ctx: EngineCtx) {
    if (s.round >= s.totalRounds) {
      const res = rankingFromScores(s);
      const awards: NonNullable<typeof res.awards> = [];
      const top = (m: Record<string, number>) => Object.entries(m).sort((a, b) => b[1] - a[1])[0];
      const l = top(s.laughs);
      if (l && l[1] > 0) awards.push({ playerId: l[0], title: `أخفّ دم: ضحّك ${l[1]} مرات`, emoji: '🤣' });
      const v = top(s.survived);
      if (v && v[1] > 0) awards.push({ playerId: v[0], title: `وجه خشب: صمد ${v[1]} مرات`, emoji: '🗿' });
      res.awards = awards;
      finish(s, ctx, res);
    } else startRound(s, ctx);
  }

  const engine: GameEngine<LaughState> = {
    id: 'make-laugh',
    minPlayers: 3,
    maxPlayers: 12,
    staticContent: true,
    content: () => ({ kind: 'word', count: 0 }),
    init(input, ctx) {
      const st = input.settings;
      const cat = String(st.category);
      const want = { easy: 'e', medium: 'm', hard: 'h' }[String(st.difficulty) as 'easy'];
      const chosen = pickFresh(LAUGH_PROMPTS, key, Number(st.rounds), input.used ?? [], ctx.rng, (p) => (cat === 'mixed' || p[0] === cat) && (!want || p[1] === want));
      const s: LaughState = {
        ...baseState('make-laugh', input, chosen.length),
        settings: { performSeconds: Number(st.performSeconds) },
        promptIdx: chosen.map((p) => LAUGH_PROMPTS.indexOf(p)),
        turnCounts: {},
        lastTarget: null,
        target: '',
        claims: [],
        nextId: 1,
        outcome: null,
        roundPoints: {},
        laughs: {},
        survived: {},
      };
      startRound(s, ctx);
      return s;
    },
    usedKeys: (s) => s.promptIdx.map((i) => key(LAUGH_PROMPTS[i])),
    act(s, pid, type, payload, ctx) {
      if (type === 'host:skip' || type === 'host:next') {
        // the host ends the attempt now: nobody laughed in time
        if (s.phase === 'perform') return endRound(s, ctx, 'survived', null);
        return engine.tick(s, ctx);
      }
      inPlay(s, pid);
      requirePhase(s, 'perform');
      switch (type) {
        case 'claim': {
          if (pid === s.target) throw new AppError('INVALID_ACTION', 'إنت اللي لازم تضحك مش اللي بتضحّك.');
          if (s.claims.some((c) => c.by === pid)) throw new AppError('INVALID_ACTION', 'عندك طلب معلّق.');
          if (s.claims.length >= MAX_CLAIMS) throw new AppError('INVALID_ACTION', 'في طلبات كثيرة، استنى.');
          s.claims.push({ id: s.nextId++, by: pid, at: ctx.now, vouches: [] });
          return;
        }
        case 'vouch': {
          if (pid === s.target) throw new AppError('INVALID_ACTION', 'إنت صاحب القرار، استخدم "ضحكت".');
          const c = s.claims.find((x) => x.id === Number((payload as { id?: unknown })?.id));
          if (!c) throw new AppError('STALE_ACTION');
          if (c.by === pid) throw new AppError('INVALID_ACTION', 'ما بتأيّد حالك.');
          if (!c.vouches.includes(pid)) c.vouches.push(pid);
          return autoConfirm(s, ctx);
        }
        case 'laughed': {
          // only the target decides: "I laughed, because of this player"
          if (pid !== s.target) throw new AppError('FORBIDDEN', 'بس اللي بدهم يضحّكوه بيقول إنه ضحك.');
          const by = playerArg(s, payload, 'by');
          if (by === s.target) throw new AppError('INVALID_ACTION', 'اختار مين ضحّكك.');
          const c = s.claims.find((x) => x.by === by) ?? { id: s.nextId++, by, at: ctx.now, vouches: [] };
          return endRound(s, ctx, 'laughed', c);
        }
        case 'reject': {
          if (pid !== s.target) throw new AppError('FORBIDDEN');
          const id = Number((payload as { id?: unknown })?.id);
          s.claims = s.claims.filter((c) => c.id !== id);
          return;
        }
        default:
          throw new AppError('INVALID_ACTION');
      }
    },
    tick(s, ctx) {
      switch (s.phase) {
        case 'ready':
          return setPhase(s, 'perform', ctx, s.settings.performSeconds);
        case 'perform': {
          autoConfirm(s, ctx);
          if (s.phase === 'perform' && s.deadline != null && ctx.now >= s.deadline) endRound(s, ctx, 'survived', null);
          return;
        }
        case 'result':
          return advance(s, ctx);
      }
    },
    nextWake(s) {
      if (s.phase !== 'perform') return s.deadline;
      const pending = s.claims.filter((c) => c.vouches.length >= needed(s)).map((c) => c.at + AUTO_AFTER_MS);
      return Math.min(s.deadline ?? Infinity, ...pending);
    },
    playerLeft(s, pid, ctx) {
      s.players = s.players.filter((p) => p !== pid);
      s.claims = s.claims.filter((c) => c.by !== pid).map((c) => ({ ...c, vouches: c.vouches.filter((p) => p !== pid) }));
      if (s.players.length < 3) return finish(s, ctx, rankingFromScores(s));
      if (pid === s.target && ['ready', 'perform'].includes(s.phase)) {
        s.round -= 1;
        advance(s, ctx);
      }
    },
    view(s, viewer, now) {
      const p = LAUGH_PROMPTS[s.promptIdx[Math.max(0, s.round - 1)]];
      return {
        ...baseView(s, now),
        target: s.target,
        prompt: p ? { category: p[0], categoryName: CATEGORY_NAMES[p[0]], difficulty: p[1], text: p[2] } : null,
        me: { isPlayer: s.players.includes(viewer), isTarget: viewer === s.target, claimed: s.claims.some((c) => c.by === viewer) },
        claims: s.claims.map((c) => ({ id: c.id, by: c.by, vouches: c.vouches, vouched: c.vouches.includes(viewer), at: c.at })),
        needed: needed(s),
        outcome: s.phase === 'result' ? s.outcome : null,
        roundPoints: s.phase === 'result' ? s.roundPoints : null,
      };
    },
  };
  return engine;
}
