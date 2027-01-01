import { randomInt } from 'node:crypto';
import type { Env } from './env.ts';
import type { Db } from '../server/db/db.ts';
import { AppError, type ErrorCode } from '../shared/errors.ts';
import { isGameId, type GameId } from '../shared/games.ts';
import { ROOM_CODE_ALPHABET, ROOM_CODE_RE, normalizeRoomCode, type PublicRoomSummary } from '../shared/protocol.ts';
import type { LiveStats, Realtime, RoomCreateOptions, RoomDirectory, RoomInfo } from '../server/context.ts';
import type { UserRow } from '../server/auth/auth.ts';

/** what each room's Durable Object writes to rooms.summary (worker/roomDO.ts) */
interface Summary {
  name: string;
  gameId: GameId;
  phase: 'lobby' | 'playing' | 'results';
  players: number;
  online: number;
  capacity: number;
  visibility: 'public' | 'private';
  host: { name: string; avatar: string };
  members: string[];
  kicked: string[];
  lastActivity?: number;
}

const newCode = () => Array.from({ length: 6 }, () => ROOM_CODE_ALPHABET[randomInt(ROOM_CODE_ALPHABET.length)]).join('');

/** Cloudflare edition of the room directory: every room is its own Durable Object, D1 holds a summary per open room. */
export function doRoomDirectory(env: Env, db: Db): RoomDirectory {
  const stub = (code: string) => env.ROOMS.get(env.ROOMS.idFromName(code));
  const call = async <T>(code: string, path: string, body?: unknown): Promise<T> => {
    const r = await stub(code).fetch(`https://room${path}`, body === undefined ? undefined : { method: 'POST', body: JSON.stringify(body), headers: { 'content-type': 'application/json' } });
    const j = (await r.json()) as { ok: true; data: T } | { ok: false; code: ErrorCode; message?: string };
    if (!j.ok) throw new AppError(j.code, j.message);
    return j.data;
  };
  const open = async (where = '') =>
    (await db.query<{ code: string; summary: Summary }>(`select code, summary from rooms where status = 'open' ${where} order by updated_at desc limit 500`, [])).rows.filter(
      (r) => r.summary && typeof r.summary === 'object' && 'players' in r.summary,
    );

  const create = async (user: UserRow, opts: RoomCreateOptions): Promise<{ code: string }> => {
    // a double-click or retry with the same request id gets the same room (KV: seen by every isolate)
    const key = `create:${user.id}`;
    if (opts.requestId) {
      const prev = await env.CACHE.get<{ requestId: string; code: string }>(key, 'json');
      if (prev && prev.requestId === opts.requestId && (await call<RoomInfo | null>(prev.code, `/info?code=${prev.code}`))) return { code: prev.code };
    }
    for (let attempt = 0; attempt < 8; attempt++) {
      const code = newCode();
      try {
        const r = await call<{ code: string }>(code, '/create', { user, opts, code });
        if (opts.requestId) await env.CACHE.put(key, JSON.stringify({ requestId: opts.requestId, code: r.code }), { expirationTtl: 600 });
        return r;
      } catch (e) {
        // the code is taken (an open room has it): try another one
        if (e instanceof AppError && e.code === 'CONFLICT') continue;
        throw e;
      }
    }
    throw new AppError('SERVER_ERROR', 'ما قدرنا نولّد رمز غرفة.');
  };

  return {
    create,
    async quickPlay(user, gameId) {
      const wanted = isGameId(gameId) ? gameId : null;
      const candidates = (await open(`and visibility = 'public'`)).filter(
        (r) => r.summary.phase === 'lobby' && r.summary.players > 0 && r.summary.players < r.summary.capacity && !r.summary.kicked.includes(user.id) && (!wanted || r.summary.gameId === wanted),
      );
      const mine = candidates.find((r) => r.summary.members.includes(user.id));
      if (mine) return { code: mine.code };
      candidates.sort((a, b) => b.summary.players - a.summary.players);
      if (candidates[0]) return { code: candidates[0].code };
      return create(user, { visibility: 'public', gameId: wanted ?? 'outsider-word', capacity: 8, name: 'لعب سريع ⚡' });
    },
    async listPublic(): Promise<PublicRoomSummary[]> {
      return (await open(`and visibility = 'public'`))
        .filter((r) => r.summary.players > 0 && r.summary.players < r.summary.capacity)
        .sort((a, b) => (a.summary.phase === 'lobby' ? 0 : 1) - (b.summary.phase === 'lobby' ? 0 : 1) || b.summary.players - a.summary.players)
        .slice(0, 50)
        .map((r) => ({ code: r.code, name: r.summary.name, gameId: r.summary.gameId, players: r.summary.players, capacity: r.summary.capacity, status: r.summary.phase, host: r.summary.host }));
    },
    async stats(): Promise<LiveStats> {
      const rows = await open();
      return {
        rooms: rows.length,
        players: rows.reduce((n, r) => n + r.summary.players, 0),
        online: rows.reduce((n, r) => n + r.summary.online, 0),
        playing: rows.filter((r) => r.summary.phase === 'playing').length,
      };
    },
    async info(rawCode) {
      const code = normalizeRoomCode(rawCode);
      if (!ROOM_CODE_RE.test(code)) return null;
      // the room itself answers (exact, not the summary)
      return call<RoomInfo | null>(code, `/info?code=${code}`);
    },
    async list() {
      return (await open()).map((r) => ({
        id: '',
        code: r.code,
        name: r.summary.name,
        hostId: '',
        selectedGame: r.summary.gameId,
        status: r.summary.phase,
        capacity: r.summary.capacity,
        members: r.summary.members,
        kicked: r.summary.kicked,
        visibility: r.summary.visibility,
        online: r.summary.online,
        lastActivity: r.summary.lastActivity ?? 0,
      }));
    },
    async close(code, reason) {
      if (!ROOM_CODE_RE.test(code)) return false;
      return call<boolean>(code, '/close', { reason });
    },
  };
}

/** pushes go to the player's UserDO (their open tabs); presence is the D1 table the UserDOs keep fresh */
export function doRealtime(env: Env, db: Db): Realtime {
  const online = async (ids: string[]) => {
    if (!ids.length) return new Set<string>();
    const r = await db.query<{ user_id: string }>(`select user_id from presence where user_id = any($1) and until > now()`, [ids]);
    return new Set(r.rows.map((x) => x.user_id));
  };
  return {
    online,
    async notify(userId, ev, ...payload) {
      try {
        // nobody to tell when no tab is open (they load invites and friends when they come back)
        if (!(await online([userId])).size) return;
        await env.USERS.get(env.USERS.idFromName(userId)).fetch('https://user/notify', { method: 'POST', body: JSON.stringify({ ev, p: payload[0] ?? null }) });
      } catch (e) {
        console.error('[realtime] notify failed', e instanceof Error ? e.message : e);
      }
    },
  };
}
