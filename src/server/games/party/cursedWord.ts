/**
 * الكلمة الملعونة — every player has a forbidden word that everybody else can see.
 * One timed session: free talk, reports, quick group check, new word after a burn.
 * Secrets: a player's own word is never in their own view (the server never sends it to them).
 */
import { AppError } from '../../../shared/errors.ts';
import { containsWord } from '../../../shared/arabic.ts';
import { baseState, baseView, finish, rankingFromScores, requirePhase, setPhase } from '../common.ts';
import type { BaseState, EngineCtx, GameEngine } from '../types.ts';
import { CURSED_WORDS } from './content/cursedWords.ts';
import { addPoints, inPlay, pickFresh, playerArg } from './kit.ts';

const REPORT_COOLDOWN_MS = 10_000;
const AUTO_COOLDOWN_MS = 4_000;
const BURN_PENALTY = -2;

interface Report {
  id: number;
  reporter: string;
  target: string;
  trapper: string | null;
  /** the word that was reported (so a late new word cannot change what the vote is about) */
  word: string;
  votes: Record<string, boolean>;
  until: number;
}
interface LogItem {
  id: number;
  kind: 'burn' | 'reject' | 'auto';
  target: string;
  reporter: string | null;
  trapper: string | null;
  word: string;
  at: number;
}

export interface CursedState extends BaseState {
  settings: { verifySeconds: number; autoCatch: boolean; level: string };
  wordIdx: Record<string, number>;
  firstUsed: number;
  usedIdx: number[];
  report: Report | null;
  nextId: number;
  lastReportAt: Record<string, number>;
  lastAutoAt: Record<string, number>;
  log: LogItem[];
  burns: Record<string, number>;
  catches: Record<string, number>;
  roundPoints: Record<string, number>;
}

const key = (w: readonly [string, number]) => w[0];

export function createCursedWordEngine(): GameEngine<CursedState> {
  function freshWord(s: CursedState, ctx: EngineCtx, avoid: string[]): number {
    const holding = new Set([...avoid, ...Object.values(s.wordIdx).map((i) => CURSED_WORDS[i][0])]);
    const level = s.settings.level === 'easy' ? 1 : s.settings.level === 'hard' ? 2 : 0;
    const pick = pickFresh(CURSED_WORDS, key, 1, s.usedIdx.map((i) => CURSED_WORDS[i][0]), ctx.rng, (w) => !holding.has(w[0]) && (!level || w[1] === level))[0];
    const idx = CURSED_WORDS.indexOf(pick);
    s.usedIdx.push(idx);
    return idx;
  }

  function burn(s: CursedState, ctx: EngineCtx, target: string, kind: 'burn' | 'auto', reporter: string | null, trapper: string | null) {
    const word = CURSED_WORDS[s.wordIdx[target]][0];
    addPoints(s, s.roundPoints, target, BURN_PENALTY);
    s.burns[target] = (s.burns[target] ?? 0) + 1;
    if (reporter) {
      addPoints(s, s.roundPoints, reporter, 2);
      s.catches[reporter] = (s.catches[reporter] ?? 0) + 1;
    }
    if (trapper) addPoints(s, s.roundPoints, trapper, 1);
    s.log.push({ id: s.nextId++, kind, target, reporter, trapper, word, at: ctx.now });
    s.log = s.log.slice(-12);
    s.wordIdx[target] = freshWord(s, ctx, [word]);
  }

  function resolveReport(s: CursedState, ctx: EngineCtx) {
    const r = s.report;
    if (!r) return;
    const yes = Object.values(r.votes).filter(Boolean).length;
    const no = Object.values(r.votes).length - yes;
    s.report = null;
    // a ruling needs at least two people saying yes (the reporter and one more), and more yes than no
    if (yes >= 2 && yes > no && s.players.includes(r.target)) burn(s, ctx, r.target, 'burn', s.players.includes(r.reporter) ? r.reporter : null, r.trapper);
    else {
      if (s.players.includes(r.reporter)) addPoints(s, s.roundPoints, r.reporter, -1);
      s.log.push({ id: s.nextId++, kind: 'reject', target: r.target, reporter: r.reporter, trapper: null, word: r.word, at: ctx.now });
      s.log = s.log.slice(-12);
    }
  }

  const voters = (s: CursedState, r: Report) => s.players.filter((p) => p !== r.target);

  function finishGame(s: CursedState, ctx: EngineCtx) {
    if (s.report) resolveReport(s, ctx);
    const res = rankingFromScores(s);
    const awards: NonNullable<typeof res.awards> = [];
    const top = (m: Record<string, number>) => Object.entries(m).sort((a, b) => b[1] - a[1])[0];
    const b = top(s.burns);
    if (b && b[1] > 0) awards.push({ playerId: b[0], title: `أكتر واحد انحرق: ${b[1]} مرات`, emoji: '🔥' });
    const c = top(s.catches);
    if (c && c[1] > 0) awards.push({ playerId: c[0], title: `أشطر صيّاد: ${c[1]} صيدات`, emoji: '🎣' });
    res.awards = awards;
    finish(s, ctx, res);
  }

  const engine: GameEngine<CursedState> = {
    id: 'cursed-word',
    minPlayers: 3,
    maxPlayers: 12,
    staticContent: true,
    content: () => ({ kind: 'word', count: 0 }),
    init(input, ctx) {
      const st = input.settings;
      const s: CursedState = {
        ...baseState('cursed-word', input, 1),
        settings: { verifySeconds: Number(st.verifySeconds), autoCatch: st.autoCatch !== false, level: String(st.level) },
        wordIdx: {},
        firstUsed: 0,
        usedIdx: [],
        report: null,
        nextId: 1,
        lastReportAt: {},
        lastAutoAt: {},
        log: [],
        burns: {},
        catches: {},
        roundPoints: {},
      };
      // words handed out so far in this room are picked last
      s.usedIdx = (input.used ?? []).map((w) => CURSED_WORDS.findIndex((x) => x[0] === w)).filter((i) => i >= 0);
      const before = s.usedIdx.length;
      for (const p of s.players) s.wordIdx[p] = freshWord(s, ctx, []);
      s.round = 1;
      s.firstUsed = before;
      setPhase(s, 'play', ctx, Number(st.minutes) * 60);
      return s;
    },
    usedKeys: (s) => s.usedIdx.slice(s.firstUsed).map((i) => CURSED_WORDS[i][0]),
    act(s, pid, type, payload, ctx) {
      if (type === 'host:skip' || type === 'host:next') return finishGame(s, ctx);
      inPlay(s, pid);
      requirePhase(s, 'play');
      switch (type) {
        case 'report': {
          const target = playerArg(s, payload, 'target');
          if (target === pid) throw new AppError('INVALID_ACTION', 'ما بتبلّغ على حالك.');
          if (s.report) throw new AppError('INVALID_ACTION', 'في بلاغ شغّال، استنى يخلص.');
          const wait = (s.lastReportAt[pid] ?? 0) + REPORT_COOLDOWN_MS - ctx.now;
          if (wait > 0) throw new AppError('RATE_LIMITED', `استنى ${Math.ceil(wait / 1000)} ثواني قبل بلاغ جديد.`);
          const raw = (payload as { trapper?: unknown })?.trapper;
          const trapper = typeof raw === 'string' && raw !== pid && raw !== target && s.players.includes(raw) ? raw : null;
          s.lastReportAt[pid] = ctx.now;
          s.report = { id: s.nextId++, reporter: pid, target, trapper, word: CURSED_WORDS[s.wordIdx[target]][0], votes: { [pid]: true }, until: ctx.now + s.settings.verifySeconds * 1000 };
          return;
        }
        case 'verify': {
          const r = s.report;
          if (!r) throw new AppError('INVALID_ACTION', 'ما في بلاغ.');
          if (pid === r.target) throw new AppError('FORBIDDEN', 'ما بتصوّت على بلاغ عنك.');
          if (pid === r.reporter) throw new AppError('INVALID_ACTION', 'إنت صاحب البلاغ.');
          const id = Number((payload as { id?: unknown })?.id);
          if (id !== r.id) throw new AppError('STALE_ACTION');
          const yes = (payload as { yes?: unknown })?.yes;
          if (typeof yes !== 'boolean') throw new AppError('VALIDATION');
          if (pid in r.votes) throw new AppError('INVALID_ACTION', 'صوّتت قبل.');
          r.votes[pid] = yes;
          if (voters(s, r).every((p) => p in r.votes)) resolveReport(s, ctx);
          return;
        }
        default:
          throw new AppError('INVALID_ACTION');
      }
    },
    onChat(s, pid, text, ctx) {
      if (!s.settings.autoCatch || s.finished || s.phase !== 'play' || !s.players.includes(pid)) return;
      if ((s.lastAutoAt[pid] ?? 0) + AUTO_COOLDOWN_MS > ctx.now) return;
      const word = CURSED_WORDS[s.wordIdx[pid]]?.[0];
      if (!word || !containsWord(text, word)) return;
      s.lastAutoAt[pid] = ctx.now;
      // the server saw the message itself, so no vote is needed
      if (s.report?.target === pid) s.report = null;
      burn(s, ctx, pid, 'auto', null, null);
    },
    tick(s, ctx) {
      if (s.report && ctx.now >= s.report.until) {
        resolveReport(s, ctx);
        if (!s.deadline || ctx.now < s.deadline) return;
      }
      if (s.deadline != null && ctx.now >= s.deadline) finishGame(s, ctx);
    },
    nextWake(s) {
      return s.report ? Math.min(s.report.until, s.deadline ?? Infinity) : s.deadline;
    },
    playerLeft(s, pid, ctx) {
      s.players = s.players.filter((p) => p !== pid);
      delete s.wordIdx[pid];
      if (s.players.length < 3) return finishGame(s, ctx);
      const r = s.report;
      if (r) {
        if (r.target === pid || r.reporter === pid) s.report = null;
        else {
          delete r.votes[pid];
          if (voters(s, r).every((p) => p in r.votes)) resolveReport(s, ctx);
        }
      }
    },
    view(s, viewer, now) {
      const r = s.report;
      const isPlayer = s.players.includes(viewer);
      return {
        ...baseView(s, now),
        // everybody else's word, never the viewer's own
        words: Object.fromEntries(s.players.filter((p) => p !== viewer).map((p) => [p, CURSED_WORDS[s.wordIdx[p]][0]])),
        me: { isPlayer },
        report: r
          ? {
              id: r.id,
              reporter: r.reporter,
              target: r.target,
              trapper: r.trapper,
              until: r.until,
              // the reported word is shown to everybody except the one who said it
              word: viewer === r.target ? null : r.word,
              myVote: r.votes[viewer] ?? null,
              canVote: isPlayer && viewer !== r.target && viewer !== r.reporter && !(viewer in r.votes),
              voted: Object.keys(r.votes).length,
              needed: voters(s, r).length,
            }
          : null,
        // a rejected report leaves the word in play: its owner must not learn it from the log
        // (a burned word was already replaced, so showing it is harmless)
        log: s.log.map((e) => (e.kind === 'reject' && e.target === viewer ? { ...e, word: null } : e)),
        burns: s.burns,
        cooldownUntil: (s.lastReportAt[viewer] ?? 0) + REPORT_COOLDOWN_MS,
        roundPoints: s.roundPoints,
      };
    },
  };
  return engine;
}

