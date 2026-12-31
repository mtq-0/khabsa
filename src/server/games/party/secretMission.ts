/**
 * المهمة السرية — hidden missions to finish during a normal conversation.
 * Flow per round: play (talk, claim, accuse) → reveal
 * Secrets: your mission, and whether you have one at all. Observers know they have none.
 * A claim shows the mission to everybody, and the others vote on whether it really happened.
 */
import { AppError } from '../../../shared/errors.ts';
import { baseState, baseView, finish, rankingFromScores, requirePhase, setPhase } from '../common.ts';
import type { BaseState, EngineCtx, GameEngine } from '../types.ts';
import { MISSIONS } from './content/missions.ts';
import { addPoints, inPlay, pickFresh, playerArg } from './kit.ts';

const REVEAL_SECONDS = 14;
const ACCUSE_COOLDOWN_MS = 8_000;
const MAX_ACCUSATIONS = 3;

type Status = 'pending' | 'claiming' | 'done' | 'rejected' | 'observer';
interface Slot {
  idx: number | null;
  status: Status;
  exposed: boolean;
}
interface Claim {
  id: number;
  claimer: string;
  idx: number;
  votes: Record<string, boolean>;
  until: number;
}
interface LogItem {
  id: number;
  kind: 'done' | 'rejected' | 'hit' | 'miss';
  actor: string;
  target: string | null;
  text: string | null;
}

export interface MissionState extends BaseState {
  settings: { minutes: number; level: string; verifySeconds: number };
  usedIdx: number[];
  firstUsed: number;
  slots: Record<string, Slot>;
  claim: Claim | null;
  nextId: number;
  accusations: Record<string, string[]>;
  lastAccuseAt: Record<string, number>;
  log: LogItem[];
  roundPoints: Record<string, number>;
  done: Record<string, number>;
  caught: Record<string, number>;
}

const key = (m: readonly [string, number]) => m[0];
const pointsOf = (s: MissionState, p: string) => {
  const slot = s.slots[p];
  const base = MISSIONS[slot.idx!][1];
  return slot.exposed ? Math.max(1, Math.floor(base / 2)) : base;
};

export function createSecretMissionEngine(): GameEngine<MissionState> {
  function startRound(s: MissionState, ctx: EngineCtx) {
    s.round += 1;
    const n = s.players.length;
    const holders = Math.min(n - 1, Math.max(2, Math.ceil(n * 0.7)));
    const level = s.settings.level === 'easy' ? 2 : s.settings.level === 'hard' ? 4 : 0;
    const shuffled = s.players.map((p) => ({ p, r: ctx.rng() })).sort((a, b) => a.r - b.r).map((x) => x.p);
    const chosen = pickFresh(MISSIONS, key, holders, s.usedIdx.map((i) => MISSIONS[i][0]), ctx.rng, (m) => !level || (level === 2 ? m[1] === 2 : m[1] >= 3));
    s.slots = {};
    shuffled.forEach((p, i) => {
      if (i < holders) {
        const idx = MISSIONS.indexOf(chosen[i]);
        s.usedIdx.push(idx);
        s.slots[p] = { idx, status: 'pending', exposed: false };
      } else s.slots[p] = { idx: null, status: 'observer', exposed: false };
    });
    s.claim = null;
    s.accusations = {};
    s.lastAccuseAt = {};
    s.log = [];
    s.roundPoints = {};
    setPhase(s, 'play', ctx, s.settings.minutes * 60);
  }

  function resolveClaim(s: MissionState, _ctx?: EngineCtx) {
    const c = s.claim;
    if (!c) return;
    s.claim = null;
    const slot = s.slots[c.claimer];
    const yes = Object.values(c.votes).filter(Boolean).length;
    const no = Object.values(c.votes).length - yes;
    const need = Math.min(2, Math.max(1, s.players.length - 1));
    if (slot && yes >= need && yes > no) {
      addPoints(s, s.roundPoints, c.claimer, pointsOf(s, c.claimer));
      slot.status = 'done';
      s.done[c.claimer] = (s.done[c.claimer] ?? 0) + 1;
      s.log.push({ id: s.nextId++, kind: 'done', actor: c.claimer, target: null, text: MISSIONS[c.idx][0] });
    } else if (slot) {
      addPoints(s, s.roundPoints, c.claimer, -1);
      slot.status = 'rejected';
      s.log.push({ id: s.nextId++, kind: 'rejected', actor: c.claimer, target: null, text: MISSIONS[c.idx][0] });
    }
  }

  function endRound(s: MissionState, ctx: EngineCtx) {
    if (s.claim) resolveClaim(s, ctx);
    setPhase(s, 'reveal', ctx, REVEAL_SECONDS);
  }

  function advance(s: MissionState, ctx: EngineCtx) {
    if (s.round >= s.totalRounds) {
      const res = rankingFromScores(s);
      const awards: NonNullable<typeof res.awards> = [];
      const top = (m: Record<string, number>) => Object.entries(m).sort((a, b) => b[1] - a[1])[0];
      const d = top(s.done);
      if (d && d[1] > 0) awards.push({ playerId: d[0], title: `عميل سري ممتاز: ${d[1]} مهام`, emoji: '🕶️' });
      const c = top(s.caught);
      if (c && c[1] > 0) awards.push({ playerId: c[0], title: `أشطر محقق: كشف ${c[1]} مهام`, emoji: '🔎' });
      res.awards = awards;
      finish(s, ctx, res);
    } else startRound(s, ctx);
  }

  const engine: GameEngine<MissionState> = {
    id: 'secret-mission',
    minPlayers: 3,
    maxPlayers: 12,
    staticContent: true,
    content: () => ({ kind: 'word', count: 0 }),
    init(input, ctx) {
      const st = input.settings;
      const s: MissionState = {
        ...baseState('secret-mission', input, Number(st.rounds)),
        settings: { minutes: Number(st.minutes), level: String(st.level), verifySeconds: Number(st.verifySeconds) },
        usedIdx: (input.used ?? []).map((t) => MISSIONS.findIndex((m) => m[0] === t)).filter((i) => i >= 0),
        firstUsed: 0,
        slots: {},
        claim: null,
        nextId: 1,
        accusations: {},
        lastAccuseAt: {},
        log: [],
        roundPoints: {},
        done: {},
        caught: {},
      };
      s.firstUsed = s.usedIdx.length;
      startRound(s, ctx);
      return s;
    },
    usedKeys: (s) => s.usedIdx.slice(s.firstUsed).map((i) => MISSIONS[i][0]),
    act(s, pid, type, payload, ctx) {
      if (type === 'host:next') return engine.tick(s, ctx);
      if (type === 'host:skip') {
        if (s.phase === 'play' && s.claim) return resolveClaim(s, ctx);
        return engine.tick(s, ctx);
      }
      inPlay(s, pid);
      requirePhase(s, 'play');
      const slot = s.slots[pid];
      switch (type) {
        case 'claim': {
          if (!slot || slot.status !== 'pending') throw new AppError('INVALID_ACTION', 'ما عندك مهمة تعلن إنجازها.');
          if (s.claim) throw new AppError('INVALID_ACTION', 'في إعلان شغّال، استنى يخلص.');
          slot.status = 'claiming';
          s.claim = { id: s.nextId++, claimer: pid, idx: slot.idx!, votes: {}, until: ctx.now + s.settings.verifySeconds * 1000 };
          return;
        }
        case 'confirm': {
          const c = s.claim;
          if (!c) throw new AppError('INVALID_ACTION', 'ما في إعلان.');
          if (pid === c.claimer) throw new AppError('FORBIDDEN', 'ما بتصوّت على إعلانك.');
          if (Number((payload as { id?: unknown })?.id) !== c.id) throw new AppError('STALE_ACTION');
          const yes = (payload as { yes?: unknown })?.yes;
          if (typeof yes !== 'boolean') throw new AppError('VALIDATION');
          if (pid in c.votes) throw new AppError('INVALID_ACTION', 'صوّتت قبل.');
          c.votes[pid] = yes;
          if (s.players.filter((p) => p !== c.claimer).every((p) => p in c.votes)) resolveClaim(s, ctx);
          return;
        }
        case 'accuse': {
          const target = playerArg(s, payload, 'target');
          if (target === pid) throw new AppError('INVALID_ACTION', 'ما بتتهم حالك.');
          const mine = (s.accusations[pid] ??= []);
          if (mine.length >= MAX_ACCUSATIONS) throw new AppError('INVALID_ACTION', 'خلصت اتهاماتك بهالجولة.');
          if (mine.includes(target)) throw new AppError('INVALID_ACTION', 'اتهمته قبل بهالجولة.');
          const wait = (s.lastAccuseAt[pid] ?? 0) + ACCUSE_COOLDOWN_MS - ctx.now;
          if (wait > 0) throw new AppError('RATE_LIMITED', `استنى ${Math.ceil(wait / 1000)} ثواني.`);
          s.lastAccuseAt[pid] = ctx.now;
          mine.push(target);
          const t = s.slots[target];
          if (t && t.status === 'pending' && !t.exposed) {
            t.exposed = true;
            addPoints(s, s.roundPoints, pid, 2);
            addPoints(s, s.roundPoints, target, -1);
            s.caught[pid] = (s.caught[pid] ?? 0) + 1;
            s.log.push({ id: s.nextId++, kind: 'hit', actor: pid, target, text: null });
          } else {
            addPoints(s, s.roundPoints, pid, -1);
            s.log.push({ id: s.nextId++, kind: 'miss', actor: pid, target, text: null });
          }
          s.log = s.log.slice(-15);
          return;
        }
        default:
          throw new AppError('INVALID_ACTION');
      }
    },
    tick(s, ctx) {
      if (s.phase === 'play') {
        if (s.claim && ctx.now >= s.claim.until) {
          resolveClaim(s, ctx);
          if (s.deadline != null && ctx.now < s.deadline) return;
        }
        return endRound(s, ctx);
      }
      if (s.phase === 'reveal') return advance(s, ctx);
    },
    nextWake(s) {
      return s.claim ? Math.min(s.claim.until, s.deadline ?? Infinity) : s.deadline;
    },
    playerLeft(s, pid, ctx) {
      s.players = s.players.filter((p) => p !== pid);
      if (s.players.length < 3) {
        if (s.claim) resolveClaim(s, ctx);
        return finish(s, ctx, rankingFromScores(s));
      }
      const c = s.claim;
      if (c) {
        if (c.claimer === pid) s.claim = null;
        else {
          delete c.votes[pid];
          if (s.players.filter((p) => p !== c.claimer).every((p) => p in c.votes)) resolveClaim(s, ctx);
        }
      }
    },
    view(s, viewer, now) {
      const isPlayer = s.players.includes(viewer);
      const slot = s.slots[viewer];
      const reveal = s.phase === 'reveal';
      const c = s.claim;
      return {
        ...baseView(s, now),
        me: {
          isPlayer,
          role: !slot ? null : slot.status === 'observer' ? 'observer' : 'agent',
          mission: slot?.idx != null ? { text: MISSIONS[slot.idx][0], points: pointsOf(s, viewer), exposed: slot.exposed } : null,
          status: slot?.status ?? null,
          accused: s.accusations[viewer] ?? [],
          accuseLeft: MAX_ACCUSATIONS - (s.accusations[viewer]?.length ?? 0),
          cooldownUntil: (s.lastAccuseAt[viewer] ?? 0) + ACCUSE_COOLDOWN_MS,
        },
        // a claim shows the mission to everybody (it is over), and the others judge whether it really happened
        claim: c
          ? {
              id: c.id,
              claimer: c.claimer,
              text: MISSIONS[c.idx][0],
              until: c.until,
              canVote: isPlayer && viewer !== c.claimer && !(viewer in c.votes),
              voted: Object.keys(c.votes).length,
              needed: s.players.length - 1,
            }
          : null,
        log: s.log.map((l) => ({ ...l })),
        agents: Object.values(s.slots).filter((x) => x.status !== 'observer').length,
        reveal: reveal
          ? Object.entries(s.slots).map(([p, x]) => ({ player: p, role: x.status === 'observer' ? 'observer' : 'agent', text: x.idx != null ? MISSIONS[x.idx][0] : null, points: x.idx != null ? pointsOf(s, p) : 0, status: x.status, exposed: x.exposed }))
          : null,
        roundPoints: reveal ? s.roundPoints : null,
      };
    },
  };
  return engine;
}
