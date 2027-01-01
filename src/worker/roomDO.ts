import { DurableObject } from 'cloudflare:workers';
import type { Env } from './env.ts';

/**
 * One Durable Object per multiplayer room. Stage 2 (infrastructure) only proves the binding, the SQLite storage and
 * the alarm API on this account; the room logic (RoomManager + the 18 engines over hibernating WebSockets) arrives in stage 4.
 */
export class RoomDO extends DurableObject<Env> {
  async fetch(req: Request): Promise<Response> {
    const url = new URL(req.url);
    if (url.pathname === '/health') {
      // storage round trip (SQLite-backed Durable Object storage)
      const n = ((await this.ctx.storage.get<number>('health')) ?? 0) + 1;
      await this.ctx.storage.put('health', n);
      return Response.json({ ok: true, storage: n > 0 });
    }
    return Response.json({ ok: false, code: 'NOT_FOUND' }, { status: 404 });
  }
}
