import type { Socket } from 'socket.io';
import { AppError, ERROR_MESSAGES_AR } from '../../shared/errors.ts';
import type { ClientToServerEvents, ServerToClientEvents } from '../../shared/protocol.ts';
import type { UserRow } from '../auth/auth.ts';
import type { Limits } from '../security/rateLimit.ts';
import type { RoomManager } from './RoomManager.ts';

type Sock = Socket<ClientToServerEvents, ServerToClientEvents>;
export type AckResult = { ok: true; data: unknown } | { ok: false; code: string; message: string };

export interface EventContext {
  rooms: RoomManager;
  limits: Limits;
  userId: string;
  socket: Sock;
  /** re-resolves the session on every call, so bans and expiry take effect on live connections */
  user(): Promise<UserRow>;
  /** the room's PLUS comes from its host: make sure this process knows the host's current access */
  beforeAction?(code: unknown): Promise<void>;
}

/**
 * What a player's connection may ask a room to do. Used by the Node server (Socket.IO, sockets.ts) and the Cloudflare
 * room Durable Object (worker/roomDO.ts), so both apply the same checks and limits.
 */
export async function handleRoomRequest(c: EventContext, ev: string, raw: unknown): Promise<AckResult> {
  const p = (raw ?? {}) as Record<string, unknown> & { code?: string };
  const limit = (bucket: keyof Limits, cost = 1) => {
    if (!c.limits[bucket].take(c.userId, cost)) throw new AppError('RATE_LIMITED');
  };
  try {
    let data: unknown = null;
    switch (ev) {
      case 'room:join': {
        limit('roomJoin');
        const u = await c.user();
        await c.beforeAction?.(p.code);
        const view = await c.rooms.join(u, c.socket, p.code);
        const room = c.rooms.roomByCode(view.code);
        if (room) for (const m of c.rooms.chatHistory(room)) c.socket.emit('room:chat', m);
        data = view;
        break;
      }
      case 'room:leave':
        await c.rooms.leave(c.userId, p.code);
        break;
      case 'room:sync':
        data = c.rooms.getView(c.userId, p.code);
        break;
      case 'room:action': {
        limit('action');
        const u = await c.user();
        await c.beforeAction?.(p.code);
        data = await c.rooms.action(u, p);
        break;
      }
      case 'room:chat': {
        limit('chat');
        const u = await c.user();
        await c.rooms.chat(u, p);
        break;
      }
      case 'draw:event': {
        limit('draw');
        const u = await c.user();
        c.rooms.draw(u, c.socket, p);
        break;
      }
      case 'voice:presence': {
        limit('action');
        const u = await c.user();
        c.rooms.voicePresence(u, c.socket, p as never);
        break;
      }
      case 'voice:signal': {
        limit('voiceSignal');
        const u = await c.user();
        c.rooms.voiceSignal(u, p);
        break;
      }
      case 'voice:audio':
        // audio frames are frequent: no session re-check per frame (the connection was authenticated, bans disconnect it)
        if (c.limits.voiceAudio.take(c.userId)) c.rooms.voiceAudio({ id: c.userId } as UserRow, p);
        break;
      case 'draw:sync':
        data = c.rooms.drawSync(c.userId, p.code);
        break;
      case 'presence:ping':
        data = { now: Date.now() };
        break;
      default:
        throw new AppError('INVALID_ACTION');
    }
    return { ok: true, data: data ?? null };
  } catch (e) {
    if (e instanceof AppError) return { ok: false, code: e.code, message: e.message };
    console.error('[rooms] handler error', e);
    return { ok: false, code: 'SERVER_ERROR', message: ERROR_MESSAGES_AR.SERVER_ERROR };
  }
}

export const ROOM_EVENTS = ['room:join', 'room:leave', 'room:sync', 'room:action', 'room:chat', 'draw:event', 'voice:presence', 'voice:signal', 'voice:audio', 'draw:sync'] as const;
