/**
 * محكمة خبصة — a comedy courtroom. Roles rotate every round.
 * Flow per round: charge → prosecution → defense → questions → vote → verdict
 * Roles: defendant, judge, prosecutor, defense lawyer (4+ players), jury (5+ players); fewer players: the judge rules alone.
 */
import { AppError } from '../../../shared/errors.ts';
import { baseState, baseView, finish, rankingFromScores, requirePhase, setPhase } from '../common.ts';
import type { BaseState, EngineCtx, GameEngine } from '../types.ts';
import { COURT_CASES } from './content/courtCases.ts';
import { addPoints, inPlay, nextByTurns, oneOf, pickFresh, userText } from './kit.ts';

type Role = 'defendant' | 'judge' | 'prosecutor' | 'lawyer' | 'jury';
type Verdict = 'guilty' | 'innocent';
interface Rec {
  id: number;
  by: string;
  kind: 'argue' | 'evidence' | 'challenge' | 'question' | 'answer' | 'objection' | 'ruling';
  text: string;
  struck?: boolean;
  /** objection: undefined = waiting for the judge, true = sustained, false = overruled */
  sustained?: boolean;
  /** objection: the record entry it objects to */
  target?: number;
}

export interface CourtState extends BaseState {
  settings: { argueSeconds: number; questionSeconds: number; voteSeconds: number };
  caseIdx: number[];
  roleCounts: Record<Role, Record<string, number>>;
  lastDefendant: string | null;
  roles: Record<string, Role>;
  accusation: string;
  evidence: string[];
  shownEvidence: number[];
  challenged: number[];
  record: Rec[];
  nextId: number;
  objections: Record<string, number>;
  statements: Record<string, number>;
  votes: Record<string, Verdict>;
  verdict: Verdict | null;
  decidedBy: 'jury' | 'judge' | null;
  roundPoints: Record<string, number>;
  history: { round: number; accusation: string; defendant: string; verdict: Verdict }[];
}

const CHARGE_SECONDS = 9;
const VERDICT_SECONDS = 13;
const MAX_STATEMENTS = 4;
const MAX_OBJECTIONS = 2;
const MAX_QUESTIONS = 3;

const key = (c: readonly string[]) => c[0];

export function createKhabsaCourtEngine(): GameEngine<CourtState> {
  const roleOf = (s: CourtState, role: Role) => Object.keys(s.roles).find((p) => s.roles[p] === role) ?? null;
  const jurors = (s: CourtState) => s.players.filter((p) => s.roles[p] === 'jury');
  const voters = (s: CourtState) => (jurors(s).length ? jurors(s) : [roleOf(s, 'judge')!].filter(Boolean));

  /** everybody who votes has voted; with an even jury the judge's vote is waited for (it breaks ties) */
  function canClose(s: CourtState) {
    const judge = roleOf(s, 'judge');
    const j = jurors(s).length;
    return voters(s).every((p) => s.votes[p]) && (j === 0 || j % 2 === 1 || (!!judge && !!s.votes[judge]));
  }

  function assignRoles(s: CourtState, ctx: EngineCtx) {
    const left = new Set(s.players);
    const take = (role: Role, avoidLast?: string | null) => {
      const pool = [...left];
      const pid = nextByTurns(pool, s.roleCounts[role], avoidLast ?? null, ctx.rng);
      left.delete(pid);
      s.roles[pid] = role;
      return pid;
    };
    s.roles = {};
    const d = take('defendant', s.lastDefendant);
    s.lastDefendant = d;
    take('judge');
    take('prosecutor');
    if (left.size) take('lawyer');
    for (const p of left) s.roles[p] = 'jury';
  }

  function startRound(s: CourtState, ctx: EngineCtx) {
    s.round += 1;
    const c = COURT_CASES[s.caseIdx[s.round - 1]];
    s.accusation = c[0];
    s.evidence = [c[1], c[2], c[3]];
    s.shownEvidence = [];
    s.challenged = [];
    s.record = [];
    s.objections = {};
    s.statements = {};
    s.votes = {};
    s.verdict = null;
    s.decidedBy = null;
    s.roundPoints = {};
    assignRoles(s, ctx);
    setPhase(s, 'charge', ctx, CHARGE_SECONDS);
  }

  function add(s: CourtState, by: string, kind: Rec['kind'], text: string): Rec {
    const r: Rec = { id: s.nextId++, by, kind, text };
    s.record.push(r);
    if (s.record.length > 60) s.record.shift();
    return r;
  }

  /** an objection nobody ruled on is overruled when the phase ends */
  function settleObjections(s: CourtState) {
    for (const r of s.record) if (r.kind === 'objection' && r.sustained === undefined) r.sustained = false;
  }

  function toVote(s: CourtState, ctx: EngineCtx) {
    settleObjections(s);
    setPhase(s, 'vote', ctx, s.settings.voteSeconds);
  }

  function closeVote(s: CourtState, ctx: EngineCtx) {
    const judge = roleOf(s, 'judge');
    const vals = voters(s).filter((p) => s.votes[p]).map((p) => s.votes[p]);
    const g = vals.filter((v) => v === 'guilty').length;
    const i = vals.length - g;
    let verdict: Verdict;
    if (g !== i) {
      verdict = g > i ? 'guilty' : 'innocent';
      s.decidedBy = jurors(s).length ? 'jury' : 'judge';
    } else {
      // a tie (or nobody voted): the judge decides, and without the judge's vote the defendant gets the benefit of the doubt
      verdict = (judge && s.votes[judge]) || 'innocent';
      s.decidedBy = 'judge';
    }
    s.verdict = verdict;
    const defendant = roleOf(s, 'defendant')!;
    const lawyer = roleOf(s, 'lawyer');
    const prosecutor = roleOf(s, 'prosecutor')!;
    if (verdict === 'guilty') addPoints(s, s.roundPoints, prosecutor, 3);
    else {
      if (lawyer) addPoints(s, s.roundPoints, lawyer, 3);
      addPoints(s, s.roundPoints, defendant, lawyer ? 2 : 3);
    }
    if (judge) addPoints(s, s.roundPoints, judge, 1);
    for (const p of jurors(s)) if (s.votes[p] === verdict) addPoints(s, s.roundPoints, p, 1);
    s.history.push({ round: s.round, accusation: s.accusation, defendant, verdict });
    setPhase(s, 'verdict', ctx, VERDICT_SECONDS);
  }

  function advance(s: CourtState, ctx: EngineCtx) {
    if (s.round >= s.totalRounds) finish(s, ctx, rankingFromScores(s));
    else startRound(s, ctx);
  }

  /** who may speak in the argument phases */
  const speakers = (s: CourtState, phase: string) =>
    phase === 'prosecution' ? [roleOf(s, 'prosecutor')] : [roleOf(s, 'lawyer'), roleOf(s, 'defendant')];

  const engine: GameEngine<CourtState> = {
    id: 'khabsa-court',
    minPlayers: 3,
    maxPlayers: 12,
    staticContent: true,
    content: () => ({ kind: 'word', count: 0 }),
    init(input, ctx) {
      const st = input.settings;
      const chosen = pickFresh(COURT_CASES, key, Number(st.rounds), input.used ?? [], ctx.rng);
      const s: CourtState = {
        ...baseState('khabsa-court', input, chosen.length),
        settings: { argueSeconds: Number(st.argueSeconds), questionSeconds: Number(st.questionSeconds), voteSeconds: Number(st.voteSeconds) },
        caseIdx: chosen.map((c) => COURT_CASES.indexOf(c)),
        roleCounts: { defendant: {}, judge: {}, prosecutor: {}, lawyer: {}, jury: {} },
        lastDefendant: null,
        roles: {},
        accusation: '',
        evidence: [],
        shownEvidence: [],
        challenged: [],
        record: [],
        nextId: 1,
        objections: {},
        statements: {},
        votes: {},
        verdict: null,
        decidedBy: null,
        roundPoints: {},
        history: [],
      };
      startRound(s, ctx);
      return s;
    },
    usedKeys: (s) => s.caseIdx.map((i) => key(COURT_CASES[i])),
    act(s, pid, type, payload, ctx) {
      if (type === 'host:skip' || type === 'host:next') return engine.tick(s, ctx);
      inPlay(s, pid);
      const role = s.roles[pid];
      switch (type) {
        case 'argue': {
          requirePhase(s, 'prosecution', 'defense');
          if (!speakers(s, s.phase).includes(pid)) throw new AppError('FORBIDDEN', s.phase === 'prosecution' ? 'بس المدّعي بيترافع هون.' : 'بس المحامي والمتهم بيدافعوا.');
          const k = `${pid}:${s.phase}`;
          if ((s.statements[k] ?? 0) >= MAX_STATEMENTS) throw new AppError('INVALID_ACTION', 'كفاية كلام، القاضي تعب.');
          const text = userText(payload, 'text', 220);
          if (!text) throw new AppError('VALIDATION', 'اكتب مرافعتك.');
          s.statements[k] = (s.statements[k] ?? 0) + 1;
          add(s, pid, 'argue', text);
          return;
        }
        case 'present': {
          requirePhase(s, 'prosecution');
          if (role !== 'prosecutor') throw new AppError('FORBIDDEN', 'بس المدّعي بيعرض الأدلة.');
          const idx = oneOf(payload, 'idx', [0, 1, 2]);
          if (s.shownEvidence.includes(idx)) throw new AppError('INVALID_ACTION', 'عرضته قبل.');
          s.shownEvidence.push(idx);
          add(s, pid, 'evidence', s.evidence[idx]);
          return;
        }
        case 'challenge': {
          requirePhase(s, 'defense');
          if (role !== 'lawyer' && !(role === 'defendant' && !roleOf(s, 'lawyer'))) throw new AppError('FORBIDDEN', 'بس الدفاع بيطعن بالأدلة.');
          const idx = oneOf(payload, 'idx', s.shownEvidence);
          if (s.challenged.includes(idx)) throw new AppError('INVALID_ACTION', 'طعنت فيه قبل.');
          s.challenged.push(idx);
          add(s, pid, 'challenge', s.evidence[idx]);
          return;
        }
        case 'done': {
          requirePhase(s, 'prosecution', 'defense', 'questions');
          if (s.phase === 'questions') {
            if (role !== 'judge') throw new AppError('FORBIDDEN');
            return toVote(s, ctx);
          }
          if (!speakers(s, s.phase).includes(pid)) throw new AppError('FORBIDDEN');
          return setPhase(s, s.phase === 'prosecution' ? 'defense' : 'questions', ctx, s.phase === 'prosecution' ? s.settings.argueSeconds : s.settings.questionSeconds);
        }
        case 'ask': {
          requirePhase(s, 'questions');
          if (role !== 'judge' && role !== 'jury' && role !== 'prosecutor') throw new AppError('FORBIDDEN', 'الأسئلة للقاضي والمحلفين والمدّعي.');
          const mine = s.record.filter((r) => r.by === pid && r.kind === 'question').length;
          if (mine >= MAX_QUESTIONS) throw new AppError('INVALID_ACTION', 'خلصت أسئلتك.');
          const text = userText(payload, 'text', 140);
          if (!text) throw new AppError('VALIDATION', 'اكتب سؤال.');
          add(s, pid, 'question', text);
          return;
        }
        case 'answer': {
          requirePhase(s, 'questions');
          if (role !== 'defendant' && role !== 'lawyer') throw new AppError('FORBIDDEN', 'بس المتهم أو محاميه بيجاوب.');
          const text = userText(payload, 'text', 200);
          if (!text) throw new AppError('VALIDATION', 'اكتب جواب.');
          add(s, pid, 'answer', text);
          return;
        }
        case 'object': {
          requirePhase(s, 'prosecution', 'defense', 'questions');
          if (role === 'judge') throw new AppError('FORBIDDEN', 'القاضي ما بيعترض، هو اللي بيقرر.');
          if (s.record.some((r) => r.kind === 'objection' && r.sustained === undefined)) throw new AppError('INVALID_ACTION', 'في اعتراض ينتظر قرار القاضي.');
          if ((s.objections[pid] ?? 0) >= MAX_OBJECTIONS) throw new AppError('INVALID_ACTION', 'خلصت اعتراضاتك بهالجولة.');
          const last = [...s.record].reverse().find((r) => r.kind !== 'objection' && r.kind !== 'ruling' && r.by !== pid);
          if (!last) throw new AppError('INVALID_ACTION', 'ما في شي تعترض عليه.');
          s.objections[pid] = (s.objections[pid] ?? 0) + 1;
          const reason = userText({ text: (payload as { text?: unknown })?.text ?? 'اعتراض!' }, 'text', 80) || 'اعتراض!';
          const o = add(s, pid, 'objection', reason);
          o.target = last.id;
          return;
        }
        case 'rule': {
          requirePhase(s, 'prosecution', 'defense', 'questions');
          if (role !== 'judge') throw new AppError('FORBIDDEN', 'القاضي بس بيقرر.');
          const o = s.record.find((r) => r.kind === 'objection' && r.sustained === undefined);
          if (!o) throw new AppError('INVALID_ACTION', 'ما في اعتراض.');
          const sustained = (payload as { sustained?: unknown })?.sustained === true;
          o.sustained = sustained;
          const target = s.record.find((r) => r.id === o.target);
          if (sustained) {
            addPoints(s, s.roundPoints, o.by, 1);
            if (target) {
              target.struck = true;
              addPoints(s, s.roundPoints, target.by, -1);
            }
          }
          add(s, pid, 'ruling', sustained ? 'اعتراض مقبول!' : 'اعتراض مرفوض!');
          return;
        }
        case 'vote': {
          requirePhase(s, 'vote');
          if (!voters(s).includes(pid) && role !== 'judge') throw new AppError('FORBIDDEN', 'ما إلك صوت بهالمحاكمة.');
          s.votes[pid] = oneOf<Verdict>(payload, 'verdict', ['guilty', 'innocent']);
          if (canClose(s)) closeVote(s, ctx);
          return;
        }
        default:
          throw new AppError('INVALID_ACTION');
      }
    },
    tick(s, ctx) {
      switch (s.phase) {
        case 'charge':
          return setPhase(s, 'prosecution', ctx, s.settings.argueSeconds);
        case 'prosecution':
          return setPhase(s, 'defense', ctx, s.settings.argueSeconds);
        case 'defense':
          return setPhase(s, 'questions', ctx, s.settings.questionSeconds);
        case 'questions':
          return toVote(s, ctx);
        case 'vote':
          return closeVote(s, ctx);
        case 'verdict':
          return advance(s, ctx);
      }
    },
    playerLeft(s, pid, ctx) {
      s.players = s.players.filter((p) => p !== pid);
      const was = s.roles[pid];
      delete s.votes[pid];
      if (s.players.length < 3) return finish(s, ctx, rankingFromScores(s));
      if (!was || was === 'jury') {
        delete s.roles[pid];
        if (s.phase === 'vote' && canClose(s)) closeVote(s, ctx);
        return;
      }
      // a main role left: this case is void and a new one starts with new roles
      if (['charge', 'prosecution', 'defense', 'questions', 'vote'].includes(s.phase)) {
        // points won in the void case (sustained objections) do not count
        for (const [p, v] of Object.entries(s.roundPoints)) s.scores[p] = (s.scores[p] ?? 0) - v;
        s.roundPoints = {};
        s.round -= 1;
        advance(s, ctx);
      } else delete s.roles[pid];
    },
    view(s, viewer, now) {
      const verdict = s.phase === 'verdict';
      return {
        ...baseView(s, now),
        accusation: s.accusation,
        roles: s.roles,
        myRole: s.roles[viewer] ?? null,
        // only the evidence the prosecutor has presented is shown; the others are just counted
        evidence: s.shownEvidence.map((i) => ({ idx: i, text: s.evidence[i], challenged: s.challenged.includes(i) })),
        evidenceLeft: s.evidence.length - s.shownEvidence.length,
        // the prosecutor sees the cards still in hand
        hand: s.roles[viewer] === 'prosecutor' ? s.evidence.map((text, idx) => ({ idx, text })).filter((e) => !s.shownEvidence.includes(e.idx)) : [],
        record: s.record,
        pendingObjection: s.record.find((r) => r.kind === 'objection' && r.sustained === undefined)?.id ?? null,
        objectionsLeft: MAX_OBJECTIONS - (s.objections[viewer] ?? 0),
        me: {
          isPlayer: s.players.includes(viewer),
          voted: s.votes[viewer] ?? null,
          canVote: (s.phase === 'vote' && (voters(s).includes(viewer) || s.roles[viewer] === 'judge')) || false,
        },
        votedCount: Object.keys(s.votes).length,
        voterCount: voters(s).length,
        verdict: verdict ? { verdict: s.verdict, decidedBy: s.decidedBy, votes: s.votes, roundPoints: s.roundPoints } : null,
        history: s.history,
      };
    },
  };
  return engine;
}
