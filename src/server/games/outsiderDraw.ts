/**
 * مين برا الرسمة؟ — everyone except one outsider gets the same secret word. All players
 * share ONE canvas: in a random order, each player adds a single line (one stroke, in
 * their own colour) per turn, for a few laps. The outsider has to add lines without
 * knowing the word. Then vote for the outsider; the outsider gets a last chance to
 * guess the word from the drawing.
 *
 * Flow per round:
 *   reveal → turn × (players × laps) → discuss → vote → verdict → guess → roundEnd
 */
import { AppError } from '../../shared/errors.ts';
import type { DrawSegment } from '../../shared/protocol.ts';
import { accused, addScore, asObject, baseState, baseView, castVote, finish, pickN, pickOutsiders, pickTurnPlayer, requirePhase, requirePlayer, setPhase, shuffle, str, tally } from './common.ts';
import type { BaseState, ContentItem, EngineCtx, GameEngine, InitInput } from './types.ts';

interface DrawWordData {
  word: string;
  alternatives?: string[];
}

interface Secret {
  itemId: string;
  category: string;
  categoryName: string;
  word: string;
  alternatives: string[];
  guessOptions: string[];
}

export interface Stroke {
  pid: string;
  segs: DrawSegment[];
}

export interface OutsiderDrawState extends BaseState {
  settings: { categoryHint: boolean; laps: number; turnSeconds: number; discussSeconds: number; voteSeconds: number };
  pool: ContentItem[];
  /** how many pool items were used up by replayed (voided) rounds */
  poolOffset: number;
  decoyLabels: Record<string, string[]>;
  secret: Secret | null;
  outsiders: string[];
  seen: string[];
  /** players in a fixed (shuffled) order, only for listing them with their colours */
  order: string[];
  /** whose turn it is: random (fair) and endless until everybody is ready to vote */
  drawer: string | null;
  /** finished turns this round, and how many lines each player has added */
  turns: number;
  drawn: Record<string, number>;
  /** turns that timed out without a line (count for fairness, not for "ready to vote") */
  skipped: Record<string, number>;
  /** palette index per player, so everybody can tell whose line is whose */
  colors: Record<string, number>;
  strokes: Stroke[];
  readyToVote: string[];
  votes: Record<string, string>;
  caught: string[];
  guesses: Record<string, string>;
  roundPoints: Record<string, number>;
  history: { round: number; outsiders: string[]; caught: string[]; answer: string }[];
}

const REVEAL_SECONDS = 12;
const VERDICT_SECONDS = 7;
const GUESS_SECONDS = 25;
/** points for an outsider who guesses the secret correctly */
const GUESS_POINTS = 1;
const ROUND_END_SECONDS = 15;
/** hard stop (lines per player) so the canvas cannot grow forever */
const MAX_LINES_PER_PLAYER = 8;
/** spare content items, so a round voided by the outsider leaving can be replayed with new content */
const SPARE_ITEMS = 2;
/** a player who timed out this many times counts as "done" for the vote (AFK players cannot block it) */
const TIMEOUTS_AS_DONE = 2;

/** one line = one stroke of at most this many points (keeps the shared drawing small) */
export const MAX_STROKE_POINTS = 250;
/** player colours: distinct palette entries, white excluded */
export const PLAYER_COLORS = [2, 7, 5, 9, 3, 8, 6, 0, 4, 10, 11];
const SIZE_COUNT = 5;

const isInt = (v: unknown, min: number, max: number): v is number => Number.isInteger(v) && (v as number) >= min && (v as number) <= max;

/** Validates one line: segments of a single stroke, in the player's colour, within the ink limit. */
export function parseStroke(raw: unknown, color: number): DrawSegment[] {
  if (!Array.isArray(raw) || raw.length < 1 || raw.length > 4) throw new AppError('VALIDATION', 'خط واحد بس!');
  let points = 0;
  const out: DrawSegment[] = [];
  for (const r of raw) {
    const s = r as Partial<DrawSegment>;
    if (!s || typeof s !== 'object' || !isInt(s.w, 0, SIZE_COUNT - 1) || s.e !== undefined) throw new AppError('VALIDATION', 'خط غير صالح');
    const p = s.p;
    if (!Array.isArray(p) || p.length < 2 || p.length > 400 || p.length % 2 || !p.every((v) => isInt(v, 0, 1000))) throw new AppError('VALIDATION', 'خط غير صالح');
    points += p.length / 2;
    if (points > MAX_STROKE_POINTS + 4) throw new AppError('VALIDATION', 'الخط طويل كثير!');
    // the server decides stroke id and colour: one line, your colour
    out.push({ s: 1, c: color, w: s.w, p: [...p] });
  }
  return out;
}

export function createOutsiderDrawEngine(): GameEngine<OutsiderDrawState> {
  /** shown to the players: the lines needed in total (the `laps` setting × players) */
  const minTurns = (s: OutsiderDrawState) => s.players.length * s.settings.laps;
  const maxTurns = (s: OutsiderDrawState) => s.players.length * Math.max(MAX_LINES_PER_PLAYER, s.settings.laps);
  /**
   * "ready to vote" opens once every player added `laps` lines or timed out twice
   * (only real lines count, so time-outs cannot open the vote, and an AFK player cannot block it)
   */
  const canVote = (s: OutsiderDrawState) => s.players.every((p) => (s.drawn[p] ?? 0) >= s.settings.laps || (s.skipped[p] ?? 0) >= TIMEOUTS_AS_DONE);
  const drawerOf = (s: OutsiderDrawState) => (s.phase === 'turn' ? s.drawer : null);

  function startRound(s: OutsiderDrawState, ctx: EngineCtx) {
    s.round += 1;
    const item = s.pool[(s.round - 1 + s.poolOffset) % s.pool.length];
    const d = item.data as unknown as DrawWordData & { categoryName?: string };
    const word = d.word;
    const same = Array.from(new Set((s.decoyLabels[item.category] ?? []).filter((w) => w !== word)));
    const decoys = pickN(same, 5, ctx.rng);
    if (decoys.length < 5) {
      const others = Array.from(new Set(Object.values(s.decoyLabels).flat().filter((w) => w !== word && !same.includes(w))));
      decoys.push(...pickN(others, 5 - decoys.length, ctx.rng));
    }
    s.secret = { itemId: item.id, category: item.category, categoryName: d.categoryName ?? item.category, word, alternatives: d.alternatives ?? [], guessOptions: shuffle([word, ...decoys], ctx.rng) };
    s.outsiders = pickOutsiders(s, 1, ctx.rng);
    s.order = shuffle(s.players, ctx.rng);
    s.colors = Object.fromEntries(s.order.map((p, i) => [p, PLAYER_COLORS[i % PLAYER_COLORS.length]]));
    s.drawer = null;
    s.turns = 0;
    s.drawn = Object.fromEntries(s.players.map((p) => [p, 0]));
    s.skipped = Object.fromEntries(s.players.map((p) => [p, 0]));
    s.strokes = [];
    s.seen = [];
    s.readyToVote = [];
    s.votes = {};
    s.caught = [];
    s.guesses = {};
    s.roundPoints = {};
    setPhase(s, 'reveal', ctx, REVEAL_SECONDS);
  }

  /** random drawer (fair: fewest turns first — time-outs included — never twice in a row) */
  function beginTurn(s: OutsiderDrawState, ctx: EngineCtx) {
    const turnsHad = Object.fromEntries(s.players.map((p) => [p, (s.drawn[p] ?? 0) + (s.skipped[p] ?? 0)]));
    s.drawer = pickTurnPlayer(s.players, turnsHad, s.drawer, ctx.rng);
    setPhase(s, 'turn', ctx, s.settings.turnSeconds);
  }
  const startTurns = (s: OutsiderDrawState, ctx: EngineCtx) => {
    s.turns = 0;
    s.drawer = null;
    s.drawn = Object.fromEntries(s.players.map((p) => [p, 0]));
    s.skipped = Object.fromEntries(s.players.map((p) => [p, 0]));
    beginTurn(s, ctx);
  };
  function nextTurn(s: OutsiderDrawState, ctx: EngineCtx, counted = true) {
    if (s.drawer) {
      const counter = counted ? s.drawn : s.skipped;
      counter[s.drawer] = (counter[s.drawer] ?? 0) + 1;
    }
    s.turns += 1;
    if (s.turns >= maxTurns(s)) setPhase(s, 'discuss', ctx, s.settings.discussSeconds);
    else beginTurn(s, ctx);
  }
  const startVote = (s: OutsiderDrawState, ctx: EngineCtx) => setPhase(s, 'vote', ctx, s.settings.voteSeconds);

  function award(s: OutsiderDrawState, pid: string, pts: number) {
    addScore(s, pid, pts);
    s.roundPoints[pid] = (s.roundPoints[pid] ?? 0) + pts;
  }

  function closeVoting(s: OutsiderDrawState, ctx: EngineCtx) {
    const counts = tally(s.votes, s.players);
    s.caught = accused(counts, s.outsiders.length).filter((p) => s.outsiders.includes(p));
    for (const [voter, target] of Object.entries(s.votes)) if (!s.outsiders.includes(voter) && s.outsiders.includes(target)) award(s, voter, 1);
    for (const o of s.outsiders) if (!s.caught.includes(o)) award(s, o, 2);
    setPhase(s, 'verdict', ctx, VERDICT_SECONDS);
  }

  function closeGuess(s: OutsiderDrawState, ctx: EngineCtx) {
    for (const o of s.outsiders) if (s.guesses[o] === s.secret!.word) award(s, o, GUESS_POINTS);
    s.history.push({ round: s.round, outsiders: s.outsiders, caught: s.caught, answer: s.secret!.word });
    setPhase(s, 'roundEnd', ctx, ROUND_END_SECONDS);
  }

  function advanceRound(s: OutsiderDrawState, ctx: EngineCtx) {
    if (s.round >= s.totalRounds) finish(s, ctx);
    else startRound(s, ctx);
  }

  /** the outsider left: play this round again with new content instead of using it up */
  function replayRound(s: OutsiderDrawState, ctx: EngineCtx) {
    s.poolOffset += 1;
    s.round -= 1;
    startRound(s, ctx);
  }

  /** games saved before these fields existed (a server restart mid-game) */
  function migrate(s: OutsiderDrawState) {
    s.poolOffset ??= 0;
    s.skipped ??= {};
  }

  const engine: GameEngine<OutsiderDrawState> = {
    id: 'outsider-draw',
    minPlayers: 3,
    maxPlayers: 11, // one colour each
    content(settings) {
      return { kind: 'draw-word', count: Number(settings.rounds) + SPARE_ITEMS, decoys: 40 };
    },
    init(input: InitInput, ctx) {
      if (!input.content.length) throw new AppError('NOT_FOUND', 'ما في محتوى كافي لهالإعدادات.');
      const st = input.settings;
      const decoyLabels: Record<string, string[]> = {};
      for (const d of [...input.content, ...input.decoys]) (decoyLabels[d.category] ??= []).push((d.data as unknown as DrawWordData).word);
      const s: OutsiderDrawState = {
        ...baseState('outsider-draw', input, Math.min(Number(st.rounds), input.content.length)),
        settings: {
          categoryHint: st.categoryHint !== false,
          laps: Number(st.laps),
          turnSeconds: Number(st.turnSeconds),
          discussSeconds: Number(st.discussSeconds),
          voteSeconds: Number(st.voteSeconds),
        },
        pool: input.content.map((c) => ({ ...c, data: { ...c.data, categoryName: input.categoryNames[c.category] ?? c.category } })),
        poolOffset: 0,
        decoyLabels,
        secret: null,
        outsiders: [],
        seen: [],
        order: [],
        drawer: null,
        turns: 0,
        drawn: {},
        skipped: {},
        colors: {},
        strokes: [],
        readyToVote: [],
        votes: {},
        caught: [],
        guesses: {},
        roundPoints: {},
        history: [],
      };
      startRound(s, ctx);
      return s;
    },
    act(s, pid, type, payload, ctx) {
      migrate(s);
      if (type === 'host:skip') {
        // once voting is allowed, skipping goes straight to the discussion (an AFK player cannot stall the round)
        if (s.phase === 'turn' && canVote(s)) return setPhase(s, 'discuss', ctx, s.settings.discussSeconds);
        return engine.tick(s, ctx);
      }
      if (type === 'host:next') {
        requirePhase(s, 'roundEnd');
        return advanceRound(s, ctx);
      }
      requirePlayer(s, pid);
      switch (type) {
        case 'seen': {
          requirePhase(s, 'reveal');
          if (!s.seen.includes(pid)) s.seen.push(pid);
          if (s.players.every((p) => s.seen.includes(p))) startTurns(s, ctx);
          return;
        }
        case 'stroke': {
          // your one line for this turn
          requirePhase(s, 'turn');
          if (drawerOf(s) !== pid) throw new AppError('INVALID_ACTION', 'مش دورك.');
          s.strokes.push({ pid, segs: parseStroke(asObject(payload).segments, s.colors[pid] ?? 0) });
          return nextTurn(s, ctx);
        }
        case 'ready-vote': {
          // lines keep coming (in random order) until EVERYONE is ready to vote
          requirePhase(s, 'turn', 'discuss');
          if (s.phase === 'turn' && !canVote(s)) throw new AppError('INVALID_ACTION', 'لسا بدري! خلّي كل واحد يرسم كم خط الأول.');
          if (!s.readyToVote.includes(pid)) s.readyToVote.push(pid);
          if (s.players.every((p) => s.readyToVote.includes(p))) startVote(s, ctx);
          return;
        }
        case 'vote': {
          requirePhase(s, 'vote');
          castVote(s.votes, s.players, pid, payload);
          if (s.players.every((p) => s.votes[p])) closeVoting(s, ctx);
          return;
        }
        case 'guess': {
          requirePhase(s, 'guess');
          if (!s.outsiders.includes(pid)) throw new AppError('FORBIDDEN', 'التخمين للبرّا بس.');
          if (s.guesses[pid]) throw new AppError('INVALID_ACTION', 'خمّنت قبل.');
          const choice = str(payload, 'choice', 80);
          if (!s.secret!.guessOptions.includes(choice)) throw new AppError('VALIDATION');
          s.guesses[pid] = choice;
          if (s.outsiders.every((o) => s.guesses[o])) closeGuess(s, ctx);
          return;
        }
        default:
          throw new AppError('INVALID_ACTION');
      }
    },
    tick(s, ctx) {
      migrate(s);
      switch (s.phase) {
        case 'reveal':
          return startTurns(s, ctx);
        case 'turn':
          return nextTurn(s, ctx, false); // time's up: no line this turn
        case 'discuss':
          return startVote(s, ctx);
        case 'vote':
          return closeVoting(s, ctx);
        case 'verdict':
          // nobody left to guess (the outsider left): straight to the round end
          if (!s.outsiders.some((o) => s.players.includes(o))) return closeGuess(s, ctx);
          return setPhase(s, 'guess', ctx, GUESS_SECONDS);
        case 'guess':
          return closeGuess(s, ctx);
        case 'roundEnd':
          return advanceRound(s, ctx);
      }
    },
    shown(s) {
      // the rounds played so far (plus rounds replayed after the outsider left)
      return s.pool.slice(0, Math.min(s.pool.length, s.round + (s.poolOffset ?? 0))).map((c) => c.id);
    },
    playerLeft(s, pid, ctx) {
      migrate(s);
      const wasDrawer = drawerOf(s) === pid;
      s.players = s.players.filter((p) => p !== pid);
      s.order = s.order.filter((p) => p !== pid);
      delete s.drawn[pid];
      delete s.skipped[pid];
      s.readyToVote = s.readyToVote.filter((p) => p !== pid);
      delete s.votes[pid];
      for (const [v, t] of Object.entries(s.votes)) if (t === pid && !s.outsiders.includes(pid)) delete s.votes[v];
      if (s.players.length < 3) return finish(s, ctx); // the game needs 3 players: show the results instead of an unfair 2-player round
      if (s.outsiders.includes(pid) && ['reveal', 'turn', 'discuss', 'vote'].includes(s.phase)) {
        s.outsiders = [];
        return replayRound(s, ctx); // the round makes no sense without its outsider: play it again with new content
      }
      if (s.phase === 'turn') {
        if (wasDrawer) {
          s.drawer = null;
          // everybody else may already be ready to vote: vote instead of handing the pen on
          if (canVote(s) && s.players.every((p) => s.readyToVote.includes(p))) startVote(s, ctx);
          else beginTurn(s, ctx);
        } else if (canVote(s) && s.players.every((p) => s.readyToVote.includes(p))) startVote(s, ctx);
      } else if (s.phase === 'reveal' && s.players.every((p) => s.seen.includes(p))) startTurns(s, ctx);
      else if (s.phase === 'discuss' && s.players.every((p) => s.readyToVote.includes(p))) startVote(s, ctx);
      else if (s.phase === 'vote' && s.players.every((p) => s.votes[p])) closeVoting(s, ctx);
      else if (s.phase === 'guess' && s.outsiders.every((o) => s.guesses[o] || !s.players.includes(o))) closeGuess(s, ctx);
    },
    /** live preview: the current drawer's line streams to everyone while it is being drawn */
    canvas(s) {
      const d = drawerOf(s);
      return d ? { drawer: d, turnKey: s.phaseKey } : null;
    },
    chatSecrets(s) {
      if (!s.secret || s.phase === 'roundEnd' || s.phase === 'finished') return [];
      return [s.secret.word, ...s.secret.alternatives];
    },
    view(s, viewer, now) {
      const sec = s.secret;
      const isPlayer = s.players.includes(viewer);
      const isOutsider = s.outsiders.includes(viewer);
      const revealed = ['verdict', 'guess', 'roundEnd', 'finished'].includes(s.phase);
      const hide = s.phase === 'verdict' || s.phase === 'guess'; // the word stays secret until the outsider guessed
      const me: Record<string, unknown> = { isPlayer, color: s.colors[viewer] ?? null };
      if (isPlayer && sec) {
        me.role = isOutsider ? 'outsider' : 'insider';
        if (!isOutsider) me.word = sec.word;
        me.category = !isOutsider || s.settings.categoryHint ? sec.categoryName : null;
        if (s.phase === 'guess' && isOutsider) me.guessOptions = sec.guessOptions;
        me.voted = s.votes[viewer] ?? null;
        me.guess = s.guesses[viewer] ?? null;
      }
      return {
        ...baseView(s, now),
        seenCount: s.seen.length,
        order: s.order,
        colors: s.colors,
        drawer: drawerOf(s),
        turnNumber: s.turns + 1,
        minTurns: minTurns(s),
        maxTurns: maxTurns(s),
        canVote: canVote(s),
        drawn: s.drawn,
        laps: s.settings.laps,
        turnSeconds: s.settings.turnSeconds,
        maxStrokePoints: MAX_STROKE_POINTS,
        strokes: s.phase === 'reveal' ? [] : s.strokes,
        readyToVote: s.readyToVote,
        votedCount: Object.keys(s.votes).length,
        me,
        reveal: revealed
          ? {
              outsiders: s.outsiders,
              caught: s.caught,
              votes: s.votes,
              counts: tally(s.votes, s.players),
              answer: hide ? null : (sec?.word ?? null),
              guesses: hide ? {} : s.guesses,
              roundPoints: s.roundPoints,
            }
          : null,
        history: s.history,
      };
    },
  };
  return engine;
}
