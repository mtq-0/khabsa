/**
 * المتهم البريء — one player is in the dock every round with a fictional, harmless case.
 * Flow per round: brief → interrogate → defense → vote → verdict
 * Secrets: only the accused knows the truth; each other player sees only their own clue cards until the verdict.
 */
import { AppError } from '../../../shared/errors.ts';
import { addScore, baseState, baseView, finish, requirePhase, setPhase } from '../common.ts';
import type { BaseState, EngineCtx, GameEngine } from '../types.ts';
import { SUSPECT_CASES, type SuspectCase } from './content/suspect.ts';
import { addPoints, inPlay, nextByTurns, oneOf, pickFresh, userText } from './kit.ts';
import { cleanClues } from './content/quality.ts';
import { SUSPECT_CASES_2, SUSPECT_CASES_3 } from './content/suspect2.ts';

type Verdict = 'guilty' | 'innocent';
interface Clue {
  text: string;
  genuine: boolean;
}
interface QA {
  id: number;
  from: string;
  q: string;
  a: string | null;
}

export interface SuspectState extends BaseState {
  settings: { interrogateSeconds: number; defenseSeconds: number; voteSeconds: number };
  /** index into SUSPECT_CASES of each round's case */
  caseIdx: number[];
  turnCounts: Record<string, number>;
  accused: string;
  truth: Verdict;
  crime: string;
  category: string;
  /** secret: private clue cards per player */
  clues: Record<string, Clue[]>;
  qa: QA[];
  nextQa: number;
  ready: string[];
  statement: string;
  votes: Record<string, Verdict>;
  outcome: Verdict | 'hung' | null;
  twist: string;
  roundPoints: Record<string, number>;
  history: { round: number; accused: string; crime: string; truth: Verdict; outcome: Verdict | 'hung' }[];
  lastAccused: string | null;
  usedIdx: number[];
}

const BRIEF_SECONDS = 9;
const VERDICT_SECONDS = 12;
const MAX_Q_PER_PLAYER = 4;
const MAX_QA = 30;

const key = (c: SuspectCase) => c[2];
const POOL = cleanClues([...SUSPECT_CASES, ...SUSPECT_CASES_2, ...SUSPECT_CASES_3]);

export function createSuspectEngine(): GameEngine<SuspectState> {
  function dealClues(s: SuspectState, c: SuspectCase, ctx: EngineCtx) {
    const guilty = s.truth === 'guilty';
    // the side that matches the truth is genuine, the other one is misleading
    const all: Clue[] = [
      ...c[3].map((t) => ({ text: t, genuine: guilty })),
      ...c[4].map((t) => ({ text: t, genuine: !guilty })),
    ];
    const shuffled = all.map((x) => ({ x, r: ctx.rng() })).sort((a, b) => a.r - b.r).map((e) => e.x);
    const jury = s.players.filter((p) => p !== s.accused);
    s.clues = Object.fromEntries(jury.map((p) => [p, [] as Clue[]]));
    shuffled.forEach((clue, i) => s.clues[jury[i % jury.length]].push(clue));
    // more players than clues: the rest hear a second witness repeat one of the clues
    for (const p of jury) if (!s.clues[p].length) s.clues[p].push(shuffled[Math.floor(ctx.rng() * shuffled.length)]);
  }

  function startRound(s: SuspectState, ctx: EngineCtx) {
    s.round += 1;
    const c = POOL[s.caseIdx[s.round - 1]];
    s.accused = nextByTurns(s.players, s.turnCounts, s.lastAccused, ctx.rng);
    s.lastAccused = s.accused;
    s.truth = ctx.rng() < 0.5 ? 'guilty' : 'innocent';
    s.crime = c[2];
    s.category = c[0];
    s.twist = c[5];
    s.qa = [];
    s.nextQa = 1;
    s.ready = [];
    s.statement = '';
    s.votes = {};
    s.outcome = null;
    s.roundPoints = {};
    dealClues(s, c, ctx);
    setPhase(s, 'brief', ctx, BRIEF_SECONDS);
  }

  function jury(s: SuspectState) {
    return s.players.filter((p) => p !== s.accused);
  }

  function closeVote(s: SuspectState, ctx: EngineCtx) {
    const vals = Object.values(s.votes);
    const g = vals.filter((v) => v === 'guilty').length;
    const i = vals.length - g;
    s.outcome = g > i ? 'guilty' : i > g ? 'innocent' : 'hung';
    for (const [voter, v] of Object.entries(s.votes)) {
      if (v === s.truth) {
        addScore(s, voter, 2);
        s.roundPoints[voter] = (s.roundPoints[voter] ?? 0) + 2;
      }
    }
    let acc = 0;
    if (s.outcome === 'hung') acc = 1;
    else if (s.truth === 'guilty' && s.outcome === 'innocent') acc = 3; // got away with it
    else if (s.truth === 'innocent' && s.outcome === 'innocent') acc = 3; // defended successfully
    addPoints(s, s.roundPoints, s.accused, acc);
    s.history.push({ round: s.round, accused: s.accused, crime: s.crime, truth: s.truth, outcome: s.outcome });
    setPhase(s, 'verdict', ctx, VERDICT_SECONDS);
  }

  function advance(s: SuspectState, ctx: EngineCtx) {
    if (s.round >= s.totalRounds) {
      const res = finishResults(s);
      finish(s, ctx, res);
    } else startRound(s, ctx);
  }

  function finishResults(s: SuspectState) {
    const ranking = s.players.map((p) => ({ playerId: p, score: s.scores[p] ?? 0 })).sort((a, b) => b.score - a.score);
    let place = 0;
    let last = Number.NaN;
    const ranked = ranking.map((r, i) => {
      if (r.score !== last) {
        place = i + 1;
        last = r.score;
      }
      return { ...r, place };
    });
    const top = ranked[0]?.score ?? 0;
    const escapes = s.history.filter((h) => h.truth === 'guilty' && h.outcome === 'innocent');
    const awards = escapes.slice(0, 1).map((h) => ({ playerId: h.accused, title: 'أمهر نصّاب: هرب من قضية وهو مذنب', emoji: '🎭' }));
    return { ranking: ranked, winners: top > 0 ? ranked.filter((r) => r.score === top).map((r) => r.playerId) : [], awards };
  }

  const engine: GameEngine<SuspectState> = {
    id: 'innocent-suspect',
    minPlayers: 3,
    maxPlayers: 12,
    staticContent: true,
    content: () => ({ kind: 'word', count: 0 }),
    init(input, ctx) {
      const st = input.settings;
      const rounds = Number(st.rounds);
      const diff = String(st.difficulty);
      const cat = String(st.category);
      const want = { easy: 'e', medium: 'm', hard: 'h' }[diff as 'easy'];
      const chosen = pickFresh(POOL, key, rounds, input.used ?? [], ctx.rng, (c) => (cat === 'mixed' || c[0] === cat) && (!want || c[1] === want));
      const s: SuspectState = {
        ...baseState('innocent-suspect', input, chosen.length),
        settings: { interrogateSeconds: Number(st.interrogateSeconds), defenseSeconds: Number(st.defenseSeconds), voteSeconds: Number(st.voteSeconds) },
        caseIdx: chosen.map((c) => POOL.indexOf(c)),
        turnCounts: {},
        accused: '',
        truth: 'innocent',
        crime: '',
        category: '',
        clues: {},
        qa: [],
        nextQa: 1,
        ready: [],
        statement: '',
        votes: {},
        outcome: null,
        twist: '',
        roundPoints: {},
        history: [],
        lastAccused: null,
        usedIdx: chosen.map((c) => POOL.indexOf(c)),
      };
      startRound(s, ctx);
      return s;
    },
    usedKeys: (s) => s.usedIdx.map((i) => key(POOL[i])),
    act(s, pid, type, payload, ctx) {
      if (type === 'host:skip' || type === 'host:next') return engine.tick(s, ctx);
      inPlay(s, pid);
      const isAccused = pid === s.accused;
      switch (type) {
        case 'ask': {
          requirePhase(s, 'interrogate');
          if (isAccused) throw new AppError('INVALID_ACTION', 'إنت المتهم، إنت اللي بتجاوب.');
          if (s.qa.length >= MAX_QA) throw new AppError('INVALID_ACTION', 'كفاية أسئلة.');
          if (s.qa.filter((x) => x.from === pid).length >= MAX_Q_PER_PLAYER) throw new AppError('INVALID_ACTION', 'خلصت أسئلتك.');
          const q = userText(payload, 'text', 120);
          if (!q) throw new AppError('VALIDATION', 'اكتب سؤال.');
          s.qa.push({ id: s.nextQa++, from: pid, q, a: null });
          return;
        }
        case 'answer': {
          requirePhase(s, 'interrogate');
          if (!isAccused) throw new AppError('FORBIDDEN', 'بس المتهم بيجاوب.');
          const id = Number((payload as { id?: unknown })?.id);
          const item = s.qa.find((x) => x.id === id);
          if (!item) throw new AppError('VALIDATION');
          const a = userText(payload, 'text', 160);
          if (!a) throw new AppError('VALIDATION', 'اكتب جواب.');
          item.a = a;
          return;
        }
        case 'ready': {
          requirePhase(s, 'interrogate');
          if (isAccused) return;
          if (!s.ready.includes(pid)) s.ready.push(pid);
          if (jury(s).every((p) => s.ready.includes(p))) setPhase(s, 'defense', ctx, s.settings.defenseSeconds);
          return;
        }
        case 'defend': {
          requirePhase(s, 'defense');
          if (!isAccused) throw new AppError('FORBIDDEN', 'بس المتهم بيدافع.');
          s.statement = userText(payload, 'text', 300);
          return;
        }
        case 'defend-done': {
          requirePhase(s, 'defense');
          if (!isAccused) throw new AppError('FORBIDDEN');
          return setPhase(s, 'vote', ctx, s.settings.voteSeconds);
        }
        case 'vote': {
          requirePhase(s, 'vote');
          if (isAccused) throw new AppError('INVALID_ACTION', 'المتهم ما بيصوّت.');
          s.votes[pid] = oneOf<Verdict>(payload, 'verdict', ['guilty', 'innocent']);
          if (jury(s).every((p) => s.votes[p])) closeVote(s, ctx);
          return;
        }
        default:
          throw new AppError('INVALID_ACTION');
      }
    },
    tick(s, ctx) {
      switch (s.phase) {
        case 'brief':
          return setPhase(s, 'interrogate', ctx, s.settings.interrogateSeconds);
        case 'interrogate':
          return setPhase(s, 'defense', ctx, s.settings.defenseSeconds);
        case 'defense':
          return setPhase(s, 'vote', ctx, s.settings.voteSeconds);
        case 'vote':
          return closeVote(s, ctx);
        case 'verdict':
          return advance(s, ctx);
      }
    },
    playerLeft(s, pid, ctx) {
      s.players = s.players.filter((p) => p !== pid);
      delete s.votes[pid];
      delete s.clues[pid];
      s.ready = s.ready.filter((p) => p !== pid);
      if (s.players.length < 3) return finish(s, ctx, finishResults(s));
      if (pid === s.accused && ['brief', 'interrogate', 'defense', 'vote'].includes(s.phase)) {
        // the accused left: this case is void, the next one starts
        s.round -= 1;
        return advance(s, ctx);
      }
      if (s.phase === 'interrogate' && jury(s).every((p) => s.ready.includes(p))) setPhase(s, 'defense', ctx, s.settings.defenseSeconds);
      else if (s.phase === 'vote' && jury(s).every((p) => s.votes[p])) closeVote(s, ctx);
    },
    view(s, viewer, now) {
      const revealed = s.phase === 'verdict' || s.finished;
      const isAccused = viewer === s.accused;
      const isPlayer = s.players.includes(viewer);
      const all = s.phase === 'verdict' ? Object.entries(s.clues).map(([p, cl]) => ({ player: p, clues: cl })) : null;
      return {
        ...baseView(s, now),
        accused: s.accused,
        crime: s.crime,
        category: s.category,
        me: {
          isPlayer,
          isAccused,
          // only the accused knows the truth, and only the holder of a clue sees its text
          truth: isAccused ? s.truth : null,
          clues: isPlayer && !isAccused ? (s.clues[viewer] ?? []).map((c) => c.text) : [],
          voted: s.votes[viewer] ?? null,
          ready: s.ready.includes(viewer),
          askedCount: s.qa.filter((x) => x.from === viewer).length,
        },
        qa: s.qa,
        statement: s.phase === 'defense' || s.phase === 'vote' || revealed ? s.statement : '',
        votedCount: Object.keys(s.votes).length,
        voteTotal: jury(s).length,
        readyCount: s.ready.length,
        reveal: s.phase === 'verdict'
          ? { truth: s.truth, outcome: s.outcome, twist: s.twist, votes: s.votes, allClues: all, roundPoints: s.roundPoints }
          : null,
        history: s.history,
      };
    },
  };
  return engine;
}
