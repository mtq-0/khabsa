import type { Server, Socket } from 'socket.io';
import { AppError } from '../../shared/errors.ts';
import type { ClientToServerEvents, ServerToClientEvents } from '../../shared/protocol.ts';
import type { UserRow } from '../auth/auth.ts';
import type { AppContext } from '../context.ts';
import type { RoomManager } from './RoomManager.ts';
import { handleRoomRequest, ROOM_EVENTS } from './events.ts';
import { SESSION_COOKIE } from '../context.ts';

type Sock = Socket<ClientToServerEvents, ServerToClientEvents>;

function readCookie(header: string | undefined, name: string): string | null {
  if (!header) return null;
  for (const part of header.split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === name) return decodeURIComponent(v.join('='));
  }
  return null;
}

export class PresenceTracker {
  private counts = new Map<string, number>();
  add(userId: string) {
    this.counts.set(userId, (this.counts.get(userId) ?? 0) + 1);
  }
  remove(userId: string) {
    const n = (this.counts.get(userId) ?? 1) - 1;
    if (n <= 0) this.counts.delete(userId);
    else this.counts.set(userId, n);
  }
  isOnline(userId: string) {
    return this.counts.has(userId);
  }
  get size() {
    return this.counts.size;
  }
}

export function attachSockets(io: Server<ClientToServerEvents, ServerToClientEvents>, ctx: AppContext, presence: PresenceTracker, rooms: RoomManager) {
  io.use(async (socket, next) => {
    try {
      const origin = socket.handshake.headers.origin;
      if (origin && !ctx.config.allowedOrigins.includes(origin) && ctx.config.env === 'production') return next(Object.assign(new Error('FORBIDDEN'), { data: { code: 'FORBIDDEN' } }));
      const token = readCookie(socket.handshake.headers.cookie, SESSION_COOKIE);
      const user = await ctx.sessions.resolve(token);
      if (!user) return next(Object.assign(new Error('UNAUTHENTICATED'), { data: { code: 'UNAUTHENTICATED' } }));
      socket.data.userId = user.id;
      socket.data.token = token;
      socket.data.rooms = new Set<string>();
      next();
    } catch (e) {
      const code = e instanceof AppError ? e.code : 'SERVER_ERROR';
      next(Object.assign(new Error(code), { data: { code } }));
    }
  });

  io.on('connection', (socket: Sock) => {
    const userId = socket.data.userId as string;
    presence.add(userId);
    void socket.join(`user:${userId}`);

    /** Always re-resolve the session so bans/expiry take effect on live sockets. */
    const user = async (): Promise<UserRow> => {
      const u = await ctx.sessions.resolve(socket.data.token as string);
      if (!u) {
        socket.disconnect(true);
        throw new AppError('SESSION_EXPIRED');
      }
      return u;
    };
    const ec = { rooms, limits: ctx.limits, userId, socket, user };
    for (const ev of ROOM_EVENTS) {
      socket.on(ev, (async (p: unknown, ack?: (r: unknown) => void) => {
        const r = await handleRoomRequest(ec, ev, p);
        if (typeof ack === 'function') ack(r);
      }) as never);
    }
    socket.on('presence:ping', (ack) => {
      if (typeof ack === 'function') ack({ ok: true, data: { now: Date.now() } });
    });

    socket.on('disconnect', () => {
      presence.remove(userId);
      rooms.onDisconnect(socket);
    });
  });
}
