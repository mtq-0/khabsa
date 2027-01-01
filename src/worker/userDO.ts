import { DurableObject } from 'cloudflare:workers';
import type { Env } from './env.ts';
import { services } from './services.ts';
import { AppError } from '../shared/errors.ts';

/**
 * One Durable Object per player: their open tabs connect here (besides the room they are in). It carries what
 * Socket.IO's `user:<id>` room carried on Node: friend-list updates and room invitations, and it keeps the player's
 * presence row in D1 fresh while a tab is open (friends see "online").
 */
const REFRESH_MS = 60_000;
const ONLINE_FOR_MS = 150_000;

interface Attachment {
  userId: string;
  token: string;
  at: number;
}
/** a tab silent for longer than this (no heartbeat) is gone */
const DEAD_AFTER_MS = 35_000;

export class UserDO extends DurableObject<Env> {
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('{"t":"hb"}', '{"t":"hb"}'));
  }

  private open(except?: WebSocket) {
    return this.ctx.getWebSockets().filter((w) => w !== except && w.readyState === WebSocket.OPEN);
  }

  private async setOnline(userId: string, on: boolean) {
    const db = services(this.env).db;
    if (on) await db.query(`insert into presence (user_id, until) values ($1, $2) on conflict (user_id) do update set until = excluded.until`, [userId, new Date(Date.now() + ONLINE_FOR_MS)]);
    else await db.query(`delete from presence where user_id = $1`, [userId]);
  }

  async fetch(req: Request): Promise<Response> {
    const url = new URL(req.url);
    if (url.pathname === '/ws') {
      if (req.headers.get('Upgrade') !== 'websocket') return new Response(null, { status: 426 });
      const a: Attachment = { userId: req.headers.get('x-khabsa-user-id') ?? '', token: req.headers.get('x-khabsa-token') ?? '', at: Date.now() };
      if (!a.userId) return new Response(null, { status: 400 });
      const pair = new WebSocketPair();
      this.ctx.acceptWebSocket(pair[1]);
      pair[1].serializeAttachment(a);
      await this.ctx.storage.put('userId', a.userId);
      if (this.open(pair[1]).length === 0) await this.setOnline(a.userId, true).catch((e) => console.error('[user] presence', e));
      if (!(await this.ctx.storage.getAlarm())) await this.ctx.storage.setAlarm(Date.now() + REFRESH_MS);
      return new Response(null, { status: 101, webSocket: pair[0] });
    }
    if (url.pathname === '/notify' && req.method === 'POST') {
      const { ev, p } = (await req.json()) as { ev: string; p: unknown };
      const msg = JSON.stringify({ t: 'evt', ev, p });
      let sent = 0;
      for (const ws of this.open()) {
        try {
          ws.send(msg);
          sent++;
        } catch {
          /* closing */
        }
      }
      return Response.json({ ok: true, data: { sent } });
    }
    return new Response(null, { status: 404 });
  }

  async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer) {
    if (typeof message !== 'string' || message.length > 4096) return;
    let m: { t?: string; id?: unknown; ev?: unknown };
    try {
      m = JSON.parse(message) as typeof m;
    } catch {
      return;
    }
    if (m.t !== 'req') return;
    const r = m.ev === 'presence:ping' ? { ok: true, data: { now: Date.now() } } : { ok: false, code: 'INVALID_ACTION', message: 'unknown request' };
    ws.send(JSON.stringify({ t: 'res', id: m.id, r }));
  }

  async webSocketClose(ws: WebSocket, code: number, reason: string) {
    try {
      ws.close(code === 1005 ? 1000 : code, reason);
    } catch {
      /* already closed */
    }
    await this.maybeOffline(ws);
  }

  async webSocketError(ws: WebSocket) {
    await this.maybeOffline(ws);
  }

  private async maybeOffline(closing: WebSocket) {
    if (this.open(closing).length) return;
    const userId = await this.ctx.storage.get<string>('userId');
    if (userId) await this.setOnline(userId, false).catch((e) => console.error('[user] presence', e));
  }

  /** every minute while a tab is open: keep "online" fresh, and end connections whose session ended (logout, ban) */
  async alarm() {
    const userId = await this.ctx.storage.get<string>('userId');
    const sockets = this.open();
    if (!userId) return;
    if (!sockets.length) return void (await this.setOnline(userId, false));
    const svc = services(this.env);
    let alive = 0;
    for (const ws of sockets) {
      const a = ws.deserializeAttachment() as Attachment;
      if (Date.now() - Math.max(this.ctx.getWebSocketAutoResponseTimestamp(ws)?.getTime() ?? 0, a.at ?? 0) > DEAD_AFTER_MS) {
        ws.close(4008, 'heartbeat timeout');
        continue;
      }
      // null: the session ended; undefined: the database did not answer (keep the connection, try again next minute)
      const u = await svc.sessions.resolve(a.token).catch((e: unknown) => (e instanceof AppError && e.code === 'SESSION_EXPIRED' ? null : undefined));
      if (u === null || (u && u.id !== userId)) ws.close(4401, 'SESSION_EXPIRED');
      else alive++;
    }
    if (alive) {
      await this.setOnline(userId, true);
      await this.ctx.storage.setAlarm(Date.now() + REFRESH_MS);
    } else await this.setOnline(userId, false);
  }
}
