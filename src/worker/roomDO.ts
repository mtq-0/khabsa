import { DurableObject } from 'cloudflare:workers';
import type { Env } from './env.ts';
import { services, type Services } from './services.ts';
import { AppError, ERROR_MESSAGES_AR } from '../shared/errors.ts';
import { RoomManager, type Room, type SerializedRoom, type SnapshotStore } from '../server/rooms/RoomManager.ts';
import { createEngines } from '../server/games/registry.ts';
import { handleRoomRequest, type EventContext } from '../server/rooms/events.ts';
import { limits as makeLimits, type Limits } from '../server/security/rateLimit.ts';
import type { UserRow } from '../server/auth/auth.ts';
import type { RoomCreateOptions, RoomInfo } from '../server/context.ts';
import { roomInfo } from '../server/rooms/directory.ts';
import { ROOM_CODE_RE } from '../shared/protocol.ts';

/**
 * One Durable Object per room code. It runs the same RoomManager and game engines as the Node server (and as the
 * browser-hosted Pages edition), so the rules, secrecy per player and timers are the tested ones. Players connect over
 * WebSockets (hibernation API: an idle lobby costs nothing while nobody speaks), and the Worker talks to it over fetch.
 *
 *   state      the room snapshot in this object's storage (debounced like on Node); restored after eviction/deploys
 *   timers     game deadlines run as in-memory timers; an alarm backs every deadline up (and sweeps idle rooms every 30 s),
 *              so a room that was evicted mid-round wakes up and continues
 *   directory  a small summary row in D1 (rooms.summary) for the public list, quick play and live counts
 *   results    match results, XP and achievements go to D1 through StatsService, exactly as on Node
 */

interface Attachment {
  sid: string;
  userId: string;
  token: string;
  code: string;
  /** when the connection was opened (ms) */
  at: number;
}

/** clients send a heartbeat every 10 s (answered automatically); silent for longer than this = gone (like Socket.IO's ping timeout) */
const DEAD_AFTER_MS = 35_000;

type Send = (ev: string, p: unknown) => void;

/** the Socket.IO surface RoomManager uses, over the room's WebSockets */
class DOSocket {
  readonly id: string;
  readonly data: { rooms: Set<string>; userId: string };
  readonly channels = new Set<string>();
  readonly ws: WebSocket;
  private io: DOIO;
  constructor(id: string, userId: string, ws: WebSocket, io: DOIO) {
    this.id = id;
    this.ws = ws;
    this.io = io;
    this.data = { rooms: new Set(), userId };
  }
  join(ch: string) {
    this.channels.add(ch);
  }
  leave(ch: string) {
    this.channels.delete(ch);
  }
  emit: Send = (ev, p) => {
    try {
      this.ws.send(JSON.stringify({ t: 'evt', ev, p }));
    } catch {
      /* closing */
    }
  };
  to(ch: string) {
    return { emit: (ev: string, p: unknown) => this.io.broadcast(ch, ev, p, this.id) };
  }
  disconnect() {
    try {
      this.ws.close(4401, 'SESSION_EXPIRED');
    } catch {
      /* already closed */
    }
  }
}

class DOIO {
  readonly sockets = { sockets: new Map<string, DOSocket>() };
  to(target: string) {
    return { emit: (ev: string, p: unknown) => this.broadcast(target, ev, p) };
  }
  broadcast(target: string, ev: string, p: unknown, except?: string) {
    for (const s of this.sockets.sockets.values()) {
      if (s.id === except) continue;
      if (s.id === target || s.channels.has(target)) s.emit(ev, p);
    }
  }
  add(ws: WebSocket, a: Attachment): DOSocket {
    const s = new DOSocket(a.sid, a.userId, ws, this);
    this.sockets.sockets.set(a.sid, s);
    return s;
  }
}

interface Runtime {
  svc: Services;
  rooms: RoomManager;
  io: DOIO;
  limits: Limits;
}

const SWEEP_MS = 15_000;
const json = (body: unknown, status = 200) => Response.json(body, { status });
const fail = (e: unknown) => {
  if (e instanceof AppError) return json({ ok: false, code: e.code, message: e.message }, e.status);
  console.error('[room] error', e);
  return json({ ok: false, code: 'SERVER_ERROR', message: ERROR_MESSAGES_AR.SERVER_ERROR }, 500);
};

export class RoomDO extends DurableObject<Env> {
  private rt: Promise<Runtime> | null = null;
  private gameWake: number | null = null;
  private lastSummary = '';
  private lastSummaryAt = 0;
  private summaryTimer: ReturnType<typeof setTimeout> | null = null;
  private plusCheckedAt = new Map<string, number>();
  /** last non-heartbeat message per connection */
  private lastMessage = new Map<string, number>();

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    // heartbeats are answered without waking the object
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('{"t":"hb"}', '{"t":"hb"}'));
    // after hibernation or eviction: load the room and pick up the sockets that stayed connected before any event runs
    if (ctx.getWebSockets().length) void ctx.blockConcurrencyWhile(async () => void (await this.runtime()));
  }

  // ------------------------------------------------------------------ runtime
  private runtime(): Promise<Runtime> {
    this.rt ??= this.boot().catch((e) => {
      this.rt = null;
      throw e;
    });
    return this.rt;
  }

  private async boot(): Promise<Runtime> {
    const svc = services(this.env);
    await svc.ready;
    const io = new DOIO();
    const rooms = new RoomManager({
      db: svc.db,
      io: io as never,
      content: svc.content,
      stats: svc.stats,
      platform: svc.platform,
      engines: createEngines({ sign: (id, viewer) => svc.signer.sign(id, viewer) }),
      voiceAvailable: svc.voice.available,
      isPlus: (userId) => svc.plus.isPlus(userId),
      idleMinutes: svc.config.roomIdleMinutes,
      onKick: (room, userId) => void svc.voice.removeParticipant(room.id, userId),
      sweepEveryMs: null,
      snapshots: this.snapshotStore(),
      onWake: (_room, at) => {
        this.gameWake = at;
        void this.arm();
      },
    });
    const rt: Runtime = { svc, rooms, io, limits: makeLimits(svc.config.ipRateLimitScale) };
    await rooms.restore();
    const room = this.room(rooms);
    if (!room) await this.ctx.storage.deleteAll();
    for (const ws of this.ctx.getWebSockets()) {
      const a = ws.deserializeAttachment() as Attachment | null;
      if (!a) continue;
      const sock = io.add(ws, a);
      if (!rooms.reattach(a.userId, sock as never, a.code)) {
        io.sockets.sockets.delete(a.sid);
        ws.close(4404, 'ROOM_NOT_FOUND');
      }
    }
    await this.arm(room);
    return rt;
  }

  private room(rooms: RoomManager): Room | null {
    for (const r of rooms.rooms.values()) if (!r.closed) return r;
    return null;
  }

  private snapshotStore(): SnapshotStore {
    return {
      save: async (room: Room, snapshot: SerializedRoom) => {
        await this.ctx.storage.put({ snapshot, updatedAt: Date.now() });
        await this.writeSummary(room);
      },
      closed: async (room: Room, reason: string) => {
        await this.ctx.storage.deleteAll();
        await this.ctx.storage.deleteAlarm();
        this.gameWake = null;
        this.lastSummary = '';
        const svc = services(this.env);
        await svc.db.query(`update rooms set status = 'closed', closed_at = now(), snapshot = '{}', summary = '{}' where id = $1`, [room.id]);
        // the room told its players (room:closed); now end their connections so nobody reconnects to it
        for (const ws of this.ctx.getWebSockets()) {
          try {
            ws.close(4000, reason.slice(0, 60));
          } catch {
            /* already closed */
          }
        }
      },
      load: async () => {
        const [snapshot, updatedAt] = await Promise.all([this.ctx.storage.get<SerializedRoom>('snapshot'), this.ctx.storage.get<number>('updatedAt')]);
        return snapshot ? [{ snapshot, updatedAt: updatedAt ?? 0 }] : [];
      },
    };
  }

  /** the D1 directory row: rewritten when something visible changed (players, game, phase, host...), else at most every 2 minutes */
  private async writeSummary(room: Room) {
    if (room.closed) return;
    const host = room.members.get(room.hostId);
    const summary = {
      name: room.name,
      gameId: room.selectedGame,
      phase: room.status,
      players: room.members.size,
      online: [...room.members.values()].filter((m) => m.sockets.size > 0).length,
      capacity: room.capacity,
      visibility: room.visibility,
      host: { name: host?.name ?? '', avatar: host?.avatar ?? '0-0' },
      members: [...room.members.keys()],
      kicked: [...room.kicked],
    };
    const key = JSON.stringify(summary);
    const now = Date.now();
    if (key === this.lastSummary && now - this.lastSummaryAt < 120_000) return;
    this.lastSummary = key;
    this.lastSummaryAt = now;
    const svc = services(this.env);
    await svc.db.query(`update rooms set summary = $2, host_id = $3, visibility = $4, version = $5, updated_at = now() where id = $1 and status = 'open'`, [
      room.id,
      JSON.stringify({ ...summary, lastActivity: room.lastActivity }),
      room.hostId,
      room.visibility,
      room.version,
    ]);
  }

  /** connections come and go without a room mutation: refresh the online count soon */
  private summarySoon() {
    if (this.summaryTimer) return;
    this.summaryTimer = setTimeout(() => {
      this.summaryTimer = null;
      void this.runtime().then((rt) => {
        const room = this.room(rt.rooms);
        if (room) return this.writeSummary(room);
      }).catch((e) => console.error('[room] summary', e));
    }, 1000);
  }

  /** next alarm: the game deadline (backup for the in-memory timer) or the idle sweep, whichever comes first */
  private async arm(room?: Room | null) {
    const r = room === undefined ? (this.rt ? this.room((await this.rt).rooms) : null) : room;
    if (!r) return this.ctx.storage.deleteAlarm();
    const now = Date.now();
    const next = Math.min(now + SWEEP_MS, this.gameWake != null ? Math.max(now + 250, this.gameWake + 1000) : Infinity);
    await this.ctx.storage.setAlarm(next);
  }

  async alarm() {
    const rt = await this.runtime();
    // connections that went silent (phone lost signal, laptop slept): close them, the player shows as disconnected
    const now = Date.now();
    for (const ws of this.ctx.getWebSockets()) {
      const a = ws.deserializeAttachment() as Attachment | null;
      const last = Math.max(this.ctx.getWebSocketAutoResponseTimestamp(ws)?.getTime() ?? 0, a?.at ?? 0, this.lastMessage.get(a?.sid ?? '') ?? 0);
      if (now - last > DEAD_AFTER_MS) {
        try {
          ws.close(4008, 'heartbeat timeout');
        } catch {
          /* already closed */
        }
        await this.dropSocket(ws);
      }
    }
    await rt.rooms.sweep();
    await this.arm();
  }

  // --------------------------------------------------------------------- Worker → room
  async fetch(req: Request): Promise<Response> {
    const url = new URL(req.url);
    try {
      if (url.pathname === '/health') {
        const n = ((await this.ctx.storage.get<number>('health')) ?? 0) + 1;
        await this.ctx.storage.put('health', n);
        return json({ ok: true, storage: n > 0 });
      }
      const rt = await this.runtime();
      switch (url.pathname) {
        case '/create': {
          const { user, opts, code } = (await req.json()) as { user: UserRow; opts: RoomCreateOptions; code: string };
          if (!ROOM_CODE_RE.test(code)) throw new AppError('INVALID_CODE');
          if (this.room(rt.rooms)) throw new AppError('CONFLICT');
          // the room's PLUS comes from its host
          await rt.svc.plus.refresh(user.id);
          this.plusCheckedAt.set(user.id, Date.now());
          const r = await rt.rooms.create(user, opts, code);
          return json({ ok: true, data: r });
        }
        case '/info': {
          const room = this.room(rt.rooms);
          // this object owns its code: no room here means any "open" directory row for the code is left over
          if (!room && url.searchParams.get('code')) await rt.svc.db.query(`update rooms set status = 'closed', closed_at = now() where code = $1 and status = 'open'`, [url.searchParams.get('code')]);
          const data: (RoomInfo & { visibility: string; online: number; lastActivity: number }) | null = room
            ? { ...roomInfo(room), visibility: room.visibility, online: [...room.members.values()].filter((m) => m.sockets.size > 0).length, lastActivity: room.lastActivity }
            : null;
          return json({ ok: true, data });
        }
        case '/close': {
          const { reason } = (await req.json()) as { reason: string };
          const room = this.room(rt.rooms);
          if (room) await rt.rooms.closeRoom(room.code, reason);
          return json({ ok: true, data: !!room });
        }
        case '/ws':
          return this.accept(req, rt);
      }
      return json({ ok: false, code: 'NOT_FOUND' }, 404);
    } catch (e) {
      return fail(e);
    }
  }

  private accept(req: Request, rt: Runtime): Response {
    if (req.headers.get('Upgrade') !== 'websocket') return json({ ok: false, code: 'VALIDATION' }, 426);
    const userId = req.headers.get('x-khabsa-user-id') ?? '';
    const token = req.headers.get('x-khabsa-token') ?? '';
    const room = this.room(rt.rooms);
    if (!room) return json({ ok: false, code: 'ROOM_NOT_FOUND', message: ERROR_MESSAGES_AR.ROOM_NOT_FOUND }, 404);
    if (room.kicked.has(userId)) return json({ ok: false, code: 'KICKED', message: ERROR_MESSAGES_AR.KICKED }, 403);
    const pair = new WebSocketPair();
    const [client, server] = [pair[0], pair[1]];
    const a: Attachment = { sid: crypto.randomUUID(), userId, token, code: room.code, at: Date.now() };
    this.ctx.acceptWebSocket(server, [userId]);
    server.serializeAttachment(a);
    rt.io.add(server, a);
    return new Response(null, { status: 101, webSocket: client });
  }

  // --------------------------------------------------------------------- players → room
  async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer) {
    if (typeof message !== 'string' || message.length > 64 * 1024) return;
    let m: { t?: string; id?: unknown; ev?: unknown; p?: unknown };
    try {
      m = JSON.parse(message) as typeof m;
    } catch {
      return;
    }
    if (m.t === 'hb') return ws.send('{"t":"hb"}');
    if ((m.t !== 'req' && m.t !== 'emit') || typeof m.ev !== 'string') return;
    const rt = await this.runtime();
    const a = ws.deserializeAttachment() as Attachment;
    this.lastMessage.set(a.sid, Date.now());
    const sock = rt.io.sockets.sockets.get(a.sid) ?? rt.io.add(ws, a);
    const ec: EventContext = {
      rooms: rt.rooms,
      limits: rt.limits,
      userId: a.userId,
      socket: sock as never,
      user: async () => {
        const u = await rt.svc.sessions.resolve(a.token);
        if (!u || u.id !== a.userId) {
          sock.disconnect();
          throw new AppError('SESSION_EXPIRED');
        }
        return u;
      },
      beforeAction: async () => {
        // PLUS bought since this room last looked (another isolate confirmed the payment): pick it up, at most every 10 s
        const room = this.room(rt.rooms);
        if (!room || rt.svc.plus.isPlus(room.hostId)) return;
        const at = this.plusCheckedAt.get(room.hostId) ?? 0;
        if (Date.now() - at < 10_000) return;
        this.plusCheckedAt.set(room.hostId, Date.now());
        await rt.svc.plus.refresh(room.hostId);
      },
    };
    const wasMember = this.room(rt.rooms)?.members.get(a.userId)?.sockets.has(a.sid) ?? false;
    const r = await handleRoomRequest(ec, m.ev, m.p);
    if (m.t === 'req') {
      try {
        ws.send(JSON.stringify({ t: 'res', id: m.id, r }));
      } catch {
        /* closed meanwhile */
      }
    }
    if (m.ev === 'room:join' && !wasMember) this.summarySoon();
  }

  async webSocketClose(ws: WebSocket, code: number, reason: string) {
    await this.dropSocket(ws);
    try {
      ws.close(code === 1005 ? 1000 : code, reason);
    } catch {
      /* already closed */
    }
  }

  async webSocketError(ws: WebSocket) {
    await this.dropSocket(ws);
  }

  private async dropSocket(ws: WebSocket) {
    const a = ws.deserializeAttachment() as Attachment | null;
    if (!a) return;
    const rt = await this.runtime();
    const sock = rt.io.sockets.sockets.get(a.sid);
    if (!sock) return;
    rt.rooms.onDisconnect(sock as never);
    rt.io.sockets.sockets.delete(a.sid);
    this.lastMessage.delete(a.sid);
    this.summarySoon();
  }
}
