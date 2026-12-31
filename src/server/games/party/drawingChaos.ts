/**
 * خربط الرسمة — the telephone game with drawings.
 * Every player starts a chain with a funny sentence. Chains travel around the table: draw, describe, draw, ...
 * Flow: step 1..S (draw or describe) → reveal chain 1..N (everybody reacts to the funniest step) → finished
 * Network: a drawing travels once, as validated stroke data, when its step ends (plus quiet autosaves of the draft).
 */
import { AppError } from '../../../shared/errors.ts';
import { DRAW_PALETTE_MAX, DRAW_SIZE_MAX, DRAW_TOOLS, type DrawSegment } from '../../../shared/protocol.ts';
import { baseState, baseView, finish, rankingFromScores, requirePhase, setPhase } from '../common.ts';
import type { BaseState, EngineCtx, GameEngine } from '../types.ts';
import { CHAOS_SENTENCES } from './content/chaosSentences.ts';
import { inPlay, oneOf, pickFresh, userText } from './kit.ts';

export const MAX_SEGS = 300;
export const MAX_NUMBERS = 7000;
const MAX_POINTS_PER_SEG = 800;

interface Item {
  by: string;
  kind: 'draw' | 'text';
  text: string;
  segs: DrawSegment[];
}
interface Chain {
  sentence: string;
  items: Item[];
}

export interface ChaosState extends BaseState {
  settings: { steps: number; drawSeconds: number; describeSeconds: number; revealSeconds: number };
  order: string[];
  sentenceIdx: number[];
  chains: Chain[];
  step: number;
  /** drafts of the current step, by the player who holds the chain */
  drafts: Record<string, { text: string; segs: DrawSegment[] }>;
  submitted: string[];
  reveal: number;
  reacts: Record<string, Record<string, number>>;
  /** funny votes received per chain item "chain:item" */
  funny: Record<string, number>;
  roundPoints: Record<string, number>;
}

const isDrawStep = (k: number) => k % 2 === 0;

/** Strict validation of drawing data coming from a client: shape, ranges and size. Never trusts the client. */
export function cleanSegs(raw: unknown): DrawSegment[] {
  if (raw == null) return [];
  if (!Array.isArray(raw) || raw.length > MAX_SEGS) throw new AppError('VALIDATION', 'الرسمة كبيرة كثير.');
  let numbers = 0;
  const out: DrawSegment[] = [];
  const int = (v: unknown, min: number, max: number) => typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max;
  for (const r of raw) {
    if (!r || typeof r !== 'object') throw new AppError('VALIDATION');
    const g = r as Record<string, unknown>;
    if (!int(g.s, 0, 1_000_000) || !int(g.c, 0, DRAW_PALETTE_MAX) || !int(g.w, 0, DRAW_SIZE_MAX)) throw new AppError('VALIDATION');
    if (!Array.isArray(g.p) || g.p.length < 2 || g.p.length > MAX_POINTS_PER_SEG || g.p.length % 2) throw new AppError('VALIDATION');
    if (!g.p.every((v) => int(v, 0, 1000))) throw new AppError('VALIDATION');
    numbers += g.p.length;
    if (numbers > MAX_NUMBERS) throw new AppError('VALIDATION', 'الرسمة كبيرة كثير.');
    const seg: DrawSegment = { s: g.s as number, c: g.c as number, w: g.w as number, p: g.p as number[] };
    if (g.e === 1) seg.e = 1;
    if (g.f === 1) seg.f = 1;
    if (g.m === 1) seg.m = 1;
    if (g.t !== undefined) {
      if (typeof g.t !== 'string' || !(DRAW_TOOLS as readonly string[]).includes(g.t)) throw new AppError('VALIDATION');
      seg.t = g.t as DrawSegment['t'];
    }
    if (g.k !== undefined) {
      if (!int(g.k, 0, 0xffffff)) throw new AppError('VALIDATION');
      seg.k = g.k as number;
    }
    if (g.o !== undefined) {
      if (!int(g.o, 1, 9)) throw new AppError('VALIDATION');
      seg.o = g.o as number;
    }
    out.push(seg);
  }
  return out;
}

export function createDrawingChaosEngine(): GameEngine<ChaosState> {
  const n = (s: ChaosState) => s.order.length;
  /** which chain a player holds at step k: chain c is held at step k by order[(c + k) % N] */
  const chainOf = (s: ChaosState, pid: string, k: number) => (((s.order.indexOf(pid) - k) % n(s)) + n(s)) % n(s);
  const holders = (s: ChaosState) => s.players;

  function startStep(s: ChaosState, ctx: EngineCtx) {
    s.step += 1;
    s.round = s.step + 1;
    s.totalRounds = s.settings.steps;
    s.drafts = {};
    s.submitted = [];
    setPhase(s, 'step', ctx, isDrawStep(s.step) ? s.settings.drawSeconds : s.settings.describeSeconds);
  }

  function endStep(s: ChaosState, ctx: EngineCtx) {
    const draw = isDrawStep(s.step);
    for (let c = 0; c < n(s); c++) {
      const holder = s.order[(c + s.step) % n(s)];
      const d = s.players.includes(holder) ? s.drafts[holder] : undefined;
      s.chains[c].items.push({
        by: holder,
        kind: draw ? 'draw' : 'text',
        text: draw ? '' : (d?.text ?? '') || '(ما كتب شي)',
        segs: draw ? (d?.segs ?? []) : [],
      });
    }
    if (s.step + 1 >= s.settings.steps) startReveal(s, ctx, 0);
    else startStep(s, ctx);
  }

  function startReveal(s: ChaosState, ctx: EngineCtx, chain: number) {
    s.reveal = chain;
    s.round = chain + 1;
    s.totalRounds = n(s);
    setPhase(s, 'reveal', ctx, s.settings.revealSeconds);
  }

  function endReveal(s: ChaosState, ctx: EngineCtx) {
    const reacts = s.reacts[s.reveal] ?? {};
    s.roundPoints = {};
    for (const idx of Object.values(reacts)) {
      const item = s.chains[s.reveal].items[idx];
      if (!item) continue;
      s.funny[`${s.reveal}:${idx}`] = (s.funny[`${s.reveal}:${idx}`] ?? 0) + 1;
      if (s.players.includes(item.by)) s.scores[item.by] = (s.scores[item.by] ?? 0) + 1;
    }
    if (s.reveal + 1 < n(s)) return startReveal(s, ctx, s.reveal + 1);
    const res = rankingFromScores(s);
    const best = Object.entries(s.funny).sort((a, b) => b[1] - a[1])[0];
    if (best && best[1] > 0) {
      const [c, i] = best[0].split(':').map(Number);
      const item = s.chains[c].items[i];
      res.awards = [{ playerId: item.by, title: `أضحك خطوة: ${best[1]} 😂`, emoji: '🏆' }];
    }
    finish(s, ctx, res);
  }

  const engine: GameEngine<ChaosState> = {
    id: 'drawing-chaos',
    minPlayers: 3,
    maxPlayers: 12,
    staticContent: true,
    content: () => ({ kind: 'word', count: 0 }),
    init(input, ctx) {
      const count = input.players.length;
      const chosen = pickFresh(CHAOS_SENTENCES, (t) => t, count, input.used ?? [], ctx.rng);
      const st = input.settings;
      const s: ChaosState = {
        ...baseState('drawing-chaos', input, Math.min(Number(st.steps), count)),
        settings: { steps: Math.min(Number(st.steps), count), drawSeconds: Number(st.drawSeconds), describeSeconds: Number(st.describeSeconds), revealSeconds: Number(st.revealSeconds) },
        order: input.players.map((p) => p.id),
        sentenceIdx: chosen.map((t) => CHAOS_SENTENCES.indexOf(t)),
        chains: chosen.map((sentence) => ({ sentence, items: [] })),
        step: -1,
        drafts: {},
        submitted: [],
        reveal: 0,
        reacts: {},
        funny: {},
        roundPoints: {},
      };
      startStep(s, ctx);
      return s;
    },
    usedKeys: (s) => s.sentenceIdx.map((i) => CHAOS_SENTENCES[i]),
    act(s, pid, type, payload, ctx) {
      if (type === 'host:skip' || type === 'host:next') return engine.tick(s, ctx);
      inPlay(s, pid);
      switch (type) {
        case 'save':
        case 'submit': {
          requirePhase(s, 'step');
          if (s.submitted.includes(pid)) throw new AppError('INVALID_ACTION', 'بعتّها قبل.');
          const draw = isDrawStep(s.step);
          const p = (payload ?? {}) as Record<string, unknown>;
          if (draw) {
            if (p.segs !== undefined || type === 'save') s.drafts[pid] = { text: '', segs: cleanSegs(p.segs) };
          } else if (p.text !== undefined) {
            s.drafts[pid] = { text: userText(p, 'text', 140), segs: [] };
          }
          if (type === 'submit') {
            s.submitted.push(pid);
            if (holders(s).every((h) => s.submitted.includes(h))) endStep(s, ctx);
          }
          return;
        }
        case 'react': {
          requirePhase(s, 'reveal');
          const idx = oneOf(payload, 'item', s.chains[s.reveal].items.map((_, i) => i));
          const item = s.chains[s.reveal].items[idx];
          if (item.by === pid) throw new AppError('INVALID_ACTION', 'ما بتضحك على خطوتك!');
          (s.reacts[s.reveal] ??= {})[pid] = idx;
          return;
        }
        default:
          throw new AppError('INVALID_ACTION');
      }
    },
    tick(s, ctx) {
      if (s.phase === 'step') return endStep(s, ctx);
      if (s.phase === 'reveal') return endReveal(s, ctx);
    },
    playerLeft(s, pid, ctx) {
      s.players = s.players.filter((p) => p !== pid);
      s.submitted = s.submitted.filter((p) => p !== pid);
      if (s.players.length < 3) {
        // not enough people to keep passing drawings: show what was made so far
        if (s.phase === 'step') s.chains.forEach((c) => c.items.length || (c.items = []));
        return finish(s, ctx, rankingFromScores(s));
      }
      if (s.phase === 'step' && holders(s).every((h) => s.submitted.includes(h))) endStep(s, ctx);
    },
    view(s, viewer, now) {
      const isPlayer = s.players.includes(viewer);
      const base = baseView(s, now);
      if (s.phase === 'step') {
        const k = s.step;
        const c = isPlayer ? chainOf(s, viewer, k) : -1;
        const chain = c >= 0 ? s.chains[c] : null;
        // the sentence for step 0, the previous step's work afterwards: only the one chain the viewer holds
        const prev = chain && k > 0 ? chain.items[k - 1] : null;
        const draft = s.drafts[viewer];
        return {
          ...base,
          step: k + 1,
          steps: s.settings.steps,
          task: isDrawStep(k) ? 'draw' : 'describe',
          me: {
            isPlayer,
            input: chain ? (k === 0 ? { kind: 'sentence', text: chain.sentence } : prev?.kind === 'draw' ? { kind: 'draw', segs: prev.segs } : { kind: 'text', text: prev?.text ?? '' }) : null,
            draft: draft ? { text: draft.text, segs: draft.segs } : null,
            submitted: s.submitted.includes(viewer),
          },
          submittedBy: s.submitted,
          reveal: null,
        };
      }
      if (s.phase === 'reveal' || s.finished) {
        const r = Math.min(s.reveal, n(s) - 1);
        const chain = s.chains[r];
        const reacts = s.reacts[r] ?? {};
        return {
          ...base,
          step: s.settings.steps,
          steps: s.settings.steps,
          task: null,
          me: { isPlayer, myReact: reacts[viewer] ?? null },
          submittedBy: [],
          reveal: s.phase === 'reveal'
            ? {
                chain: r,
                chains: n(s),
                owner: s.order[r],
                sentence: chain.sentence,
                items: chain.items,
                counts: Object.values(reacts).reduce<Record<number, number>>((a, i) => ({ ...a, [i]: (a[i] ?? 0) + 1 }), {}),
              }
            : null,
        };
      }
      return { ...base, me: { isPlayer }, submittedBy: [], reveal: null };
    },
  };
  return engine;
}
