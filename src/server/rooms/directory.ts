import type { Server } from 'socket.io';
import type { ClientToServerEvents, ServerToClientEvents } from '../../shared/protocol.ts';
import type { Realtime, RoomDirectory, RoomInfo } from '../context.ts';
import type { Room, RoomManager } from './RoomManager.ts';
import type { PresenceTracker } from './sockets.ts';

export function roomInfo(r: Room): RoomInfo {
  return { id: r.id, code: r.code, name: r.name, hostId: r.hostId, selectedGame: r.selectedGame, status: r.status, capacity: r.capacity, members: [...r.members.keys()], kicked: [...r.kicked] };
}

/** Node edition: every room lives in this process's RoomManager. */
export function localRoomDirectory(rooms: RoomManager): RoomDirectory {
  return {
    create: (user, opts) => rooms.create(user, opts),
    quickPlay: (user, gameId) => rooms.quickPlay(user, gameId),
    listPublic: async () => rooms.listPublic(),
    stats: async () => rooms.stats(),
    info: async (code) => {
      const r = rooms.roomByCode(code);
      return r && !r.closed ? roomInfo(r) : null;
    },
    list: async () =>
      [...rooms.rooms.values()]
        .filter((r) => !r.closed)
        .map((r) => ({ ...roomInfo(r), visibility: r.visibility, online: [...r.members.values()].filter((m) => m.sockets.size > 0).length, lastActivity: r.lastActivity })),
    close: async (code, reason) => {
      if (!rooms.roomByCode(code)) return false;
      await rooms.closeRoom(code, reason);
      return true;
    },
  };
}

/** Node edition: Socket.IO rooms named `user:<id>` and an in-memory presence count. */
export function localRealtime(io: Server<ClientToServerEvents, ServerToClientEvents>, presence: PresenceTracker): Realtime {
  return {
    notify: async (userId, ev, ...payload) => void (io.to(`user:${userId}`).emit as (e: string, ...a: unknown[]) => boolean)(ev, ...payload),
    online: async (ids) => new Set(ids.filter((id) => presence.isOnline(id))),
  };
}
