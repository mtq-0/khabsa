// the request/reply fields the routes use (cookies, file uploads); type-only, nothing is loaded at runtime
import type {} from '@fastify/cookie';
import type {} from '@fastify/multipart';
import type { FastifyReply, FastifyRequest } from 'fastify';
import type { ZodType } from 'zod';
import type { Config } from './config.ts';
import type { Db } from './db/db.ts';
import type { SessionStore, UserRow } from './auth/auth.ts';
import type { ContentRepo } from './content/content.ts';
import type { StatsService } from './stats/stats.ts';
import type { Platform } from './platform.ts';
import type { Storage, ImageSigner } from './storage/storage.ts';
import type { VoiceService } from './voice/voice.ts';
import type { IceService } from './voice/ice.ts';
import type { TmdbService } from './content/tmdb.ts';
import type { Limits } from './security/rateLimit.ts';
import type { PlusService } from './plus/plus.ts';
import { AppError } from '../shared/errors.ts';
import type { PublicRoomSummary, ServerToClientEvents } from '../shared/protocol.ts';
import type { GameId } from '../shared/games.ts';

export const SESSION_COOKIE = 'khabsa_sid';

/** what the HTTP routes may know about a live room */
export interface RoomInfo {
  id: string;
  code: string;
  name: string;
  hostId: string;
  selectedGame: GameId;
  status: 'lobby' | 'playing' | 'results';
  capacity: number;
  members: string[];
  kicked: string[];
}

export interface LiveStats {
  rooms: number;
  players: number;
  online: number;
  playing: number;
}

export type RoomCreateOptions = { visibility?: 'public' | 'private'; capacity?: number; gameId?: GameId; name?: string; requestId?: string };

/**
 * The live rooms as seen from the HTTP routes. Node: one in-process RoomManager (rooms/directory.ts).
 * Cloudflare: one Durable Object per room, with a summary row per room in D1 (worker/rooms.ts).
 */
export interface RoomDirectory {
  create(user: UserRow, opts: RoomCreateOptions): Promise<{ code: string }>;
  quickPlay(user: UserRow, gameId?: GameId): Promise<{ code: string }>;
  listPublic(): Promise<PublicRoomSummary[]>;
  stats(): Promise<LiveStats>;
  info(code: string): Promise<RoomInfo | null>;
  /** admin: every open room */
  list(): Promise<(RoomInfo & { visibility: 'public' | 'private'; online: number; lastActivity: number })[]>;
  /** admin: close a room for everybody */
  close(code: string, reason: string): Promise<boolean>;
}

type UserEvent = 'friends:update' | 'invite:new';
/** pushes to a player's open tabs, and who is online */
export interface Realtime {
  notify<E extends UserEvent>(userId: string, ev: E, ...payload: Parameters<ServerToClientEvents[E]>): Promise<void>;
  online(userIds: string[]): Promise<Set<string>>;
}

export interface AppContext {
  config: Config;
  db: Db;
  sessions: SessionStore;
  content: ContentRepo;
  stats: StatsService;
  platform: Platform;
  rooms: RoomDirectory;
  realtime: Realtime;
  storage: Storage;
  signer: ImageSigner;
  voice: VoiceService;
  /** optional TURN relays for the peer-to-peer voice mesh */
  ice: IceService;
  tmdb: TmdbService;
  limits: Limits;
  /** KHABSA PLUS subscriptions (MyFatoorah) */
  plus: PlusService;
}

declare module 'fastify' {
  interface FastifyRequest {
    user: UserRow | null;
  }
}

export function requireUser(req: FastifyRequest): UserRow {
  if (!req.user) throw new AppError('UNAUTHENTICATED');
  return req.user;
}

export function requireRegistered(req: FastifyRequest): UserRow {
  const u = requireUser(req);
  if (u.is_guest) throw new AppError('FORBIDDEN', 'هالميزة للحسابات المسجلة. سجّل حسابك من الإعدادات.');
  return u;
}

export function requireAdmin(req: FastifyRequest): UserRow {
  const u = requireUser(req);
  if (u.role !== 'admin') throw new AppError('FORBIDDEN');
  return u;
}

export function parse<T>(schema: ZodType<T>, data: unknown): T {
  const r = schema.safeParse(data);
  if (!r.success) {
    const issue = r.error.issues[0];
    throw new AppError('VALIDATION', issue ? `${issue.path.join('.') || 'input'}: ${issue.message}` : undefined);
  }
  return r.data;
}

export function setSessionCookie(ctx: AppContext, reply: FastifyReply, token: string, expires: Date) {
  reply.setCookie(SESSION_COOKIE, token, {
    path: '/',
    httpOnly: true,
    sameSite: 'lax',
    secure: ctx.config.secureCookies,
    expires,
  });
}

export function rateLimit(ctx: AppContext, bucket: keyof Limits, key: string, cost = 1) {
  if (!ctx.limits[bucket].take(key, cost)) throw new AppError('RATE_LIMITED');
}

export async function audit(ctx: AppContext, actorId: string, action: string, target: string | null, details: unknown = {}) {
  await ctx.db.query('insert into audit_log (actor_id, action, target, details) values ($1, $2, $3, $4::jsonb)', [actorId, action, target, JSON.stringify(details)]);
}
