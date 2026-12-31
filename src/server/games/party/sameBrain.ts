/**
 * نفس المخ — everyone answers the same question in secret; matching answers score.
 * Flow per round: answer → reveal. Round types: all (everybody), pairs (partners), teams (two big groups).
 */
import { AppError } from '../../../shared/errors.ts';
import { clusterAnswers, type Strictness } from '../../../shared/matching.ts';
import { baseState, baseView, finish, rankingFromScores, requirePhase, setPhase } from '../common.ts';
import type { BaseState, EngineCtx, GameEngine } from '../types.ts';
import { SAME_BRAIN_QUESTIONS } from './content/sameBrain.ts';
import { addPoints, inPlay, partition, pickFresh, userText } from './kit.ts';

type Mode = 'all' | 'pairs' | 'teams';
const REVEAL_SECONDS = 11;

export interface SameBrainState extends BaseState {
  settings: { answerSeconds: number; strict: Strictness; mode: string };
  qIdx: number[];
  mode: Mode;
  groups: string[][];
  question: string;
  answers: Record<string, string>;
  clusters: string[][];
  perfect: string[][];
  roundPoints: Record<string, number>;
  perfectRounds: number;
  history: { round: number; question: string; mode: Mode }[];
}

export function modeFor(setting: string, round: number, n: number): Mode {
  if (setting === 'pairs') return 'pairs';
  if (setting === 'teams') return n >= 6 ? 'teams' : 'all';
  if (setting === 'all') return 'all';
  const cycle: Mode[] = ['all', 'pairs', 'all', 'teams'];
  const m = cycle[(round - 1) % cycle.length];
  return m === 'teams' && n < 6 ? 'all' : m;
}

export function createSameBrainEngine(): GameEngine<SameBrainState> {
  function startRound(s: SameBrainState, ctx: EngineCtx) {
    s.round += 1;
    s.mode = modeFor(s.settings.mode, s.round, s.players.length);
    s.question = SAME_BRAIN_QUESTIONS[s.qIdx[s.round - 1]];
    s.groups = s.mode === 'all' ? [s.players.slice()] : s.mode === 'pairs' ? partition(s.players, 2, ctx.rng) : partition(s.players, Math.ceil(s.players.length / 2), ctx.rng);
    s.answers = {};
    s.clusters = [];
    s.perfect = [];
    s.roundPoints = {};
    setPhase(s, 'answer', ctx, s.settings.answerSeconds);
  }

  function reveal(s: SameBrainState, ctx: EngineCtx) {
    s.roundPoints = {};
    s.clusters = [];
    s.perfect = [];
    for (const group of s.groups) {
      const present = group.filter((p) => s.players.includes(p));
      const list = present.filter((p) => s.answers[p]);
      const clusters = clusterAnswers(list.map((p) => s.answers[p]), s.settings.strict).map((c) => c.map((i) => list[i]));
      s.clusters.push(...clusters.filter((c) => c.length >= 2));
      if (s.mode === 'all') {
        for (const c of clusters) if (c.length >= 2) for (const p of c) addPoints(s, s.roundPoints, p, c.length - 1);
        // everybody answered the same: the whole table shares a brain
        if (present.length >= 3 && clusters.length === 1 && clusters[0].length === present.length) {
          for (const p of present) addPoints(s, s.roundPoints, p, 2);
          s.perfect.push(present);
          s.perfectRounds += 1;
        }
      } else {
        const biggest = clusters.sort((a, b) => b.length - a.length)[0];
        if (biggest && biggest.length === present.length && present.length >= 2) {
          for (const p of present) addPoints(s, s.roundPoints, p, 3);
          s.perfect.push(present);
        } else if (biggest && biggest.length >= 2) for (const p of biggest) addPoints(s, s.roundPoints, p, 1);
      }
    }
    s.history.push({ round: s.round, question: s.question, mode: s.mode });
    setPhase(s, 'reveal', ctx, REVEAL_SECONDS);
  }

  function advance(s: SameBrainState, ctx: EngineCtx) {
    if (s.round >= s.totalRounds) {
      const res = rankingFromScores(s);
      if (s.perfectRounds > 0) {
        const top = res.ranking[0];
        if (top) res.awards = [{ playerId: top.playerId, title: `الشلة حسّت ببعض ${s.perfectRounds} مرات: نفس المخ!`, emoji: '🧠' }];
      }
      finish(s, ctx, res);
    } else startRound(s, ctx);
  }

  const engine: GameEngine<SameBrainState> = {
    id: 'same-brain',
    minPlayers: 3,
    maxPlayers: 12,
    staticContent: true,
    content: () => ({ kind: 'word', count: 0 }),
    init(input, ctx) {
      const st = input.settings;
      const chosen = pickFresh(SAME_BRAIN_QUESTIONS, (q) => q, Number(st.rounds), input.used ?? [], ctx.rng);
      const s: SameBrainState = {
        ...baseState('same-brain', input, chosen.length),
        settings: { answerSeconds: Number(st.answerSeconds), strict: String(st.strict) as Strictness, mode: String(st.mode) },
        qIdx: chosen.map((q) => SAME_BRAIN_QUESTIONS.indexOf(q)),
        mode: 'all',
        groups: [],
        question: '',
        answers: {},
        clusters: [],
        perfect: [],
        roundPoints: {},
        perfectRounds: 0,
        history: [],
      };
      startRound(s, ctx);
      return s;
    },
    usedKeys: (s) => s.qIdx.map((i) => SAME_BRAIN_QUESTIONS[i]),
    act(s, pid, type, payload, ctx) {
      if (type === 'host:skip' || type === 'host:next') return engine.tick(s, ctx);
      inPlay(s, pid);
      if (type !== 'answer') throw new AppError('INVALID_ACTION');
      requirePhase(s, 'answer');
      const text = userText(payload, 'text', 40);
      if (!text) throw new AppError('VALIDATION', 'اكتب جواب.');
      s.answers[pid] = text;
      if (s.players.every((p) => s.answers[p])) reveal(s, ctx);
    },
    tick(s, ctx) {
      if (s.phase === 'answer') return reveal(s, ctx);
      if (s.phase === 'reveal') return advance(s, ctx);
    },
    playerLeft(s, pid, ctx) {
      s.players = s.players.filter((p) => p !== pid);
      delete s.answers[pid];
      s.groups = s.groups.map((g) => g.filter((p) => p !== pid)).filter((g) => g.length);
      if (s.players.length < 3) return finish(s, ctx, rankingFromScores(s));
      if (s.phase === 'answer' && s.players.every((p) => s.answers[p])) reveal(s, ctx);
    },
    view(s, viewer, now) {
      const revealed = s.phase === 'reveal';
      const myGroup = s.groups.find((g) => g.includes(viewer)) ?? [];
      return {
        ...baseView(s, now),
        question: s.question,
        mode: s.mode,
        // partners are public (you must know who you are matching with), their answers are not
        myGroup: s.mode === 'all' ? [] : myGroup,
        groups: s.mode === 'all' ? null : s.groups,
        me: { isPlayer: s.players.includes(viewer), answer: s.answers[viewer] ?? null },
        answeredBy: Object.keys(s.answers),
        answers: revealed ? s.answers : null,
        clusters: revealed ? s.clusters : null,
        perfect: revealed ? s.perfect : null,
        roundPoints: revealed ? s.roundPoints : null,
        history: s.history,
      };
    },
  };
  return engine;
}
