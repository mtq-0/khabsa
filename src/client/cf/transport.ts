/**
 * Cloudflare edition of lib/socketTransport.ts: the small part of the Socket.IO client API the app uses, over two
 * WebSockets to the Worker:
 *   /api/ws                 the player's own channel (their UserDO): invitations, friend updates, presence, clock pings
 *   /api/rooms/<code>/ws    the room they are in (that room's RoomDO): joining, actions, chat, drawing, voice signalling
 * Messages: {t:'req',id,ev,p} → {t:'res',id,r}; {t:'emit',ev,p} (fire and forget); server → {t:'evt',ev,p}; {t:'hb'}.
 * "connected" means: the own channel is open and, while in a room, the room channel too. Both reconnect with capped
 * backoff; the room page re-joins on every reconnect (lib/room.ts), exactly as it does after a Socket.IO reconnect.
 * A browser does not tell a page why a WebSocket handshake failed, so after a failure the transport asks the HTTP API
 * (/api/auth/me, /api/rooms/<code>) and reports the real reason (signed out, room not found, kicked...).
 */
import { ERROR_MESSAGES_AR, type ErrorCode } from '../../shared/errors.ts';
import { normalizeRoomCode, ROOM_CODE_RE } from '../../shared/protocol.ts';
import type { Sock } from '../lib/socketTransport.ts';

type Handler = (...args: never[]) => void;
type Ack = (err: Error | null, res?: unknown) => void;
type Fail = { ok: false; code: ErrorCode; message: string };
type Msg = { t: string; id?: number; ev?: string; p?: unknown; r?: unknown };

const fail = (code: ErrorCode, message?: string): Fail => ({ ok: false, code, message: message ?? ERROR_MESSAGES_AR[code] });
const MAX_RECONNECTS = 12;
const HEARTBEAT_MS = 10_000;
const DEAD_AFTER_MS = 30_000;
/** close codes the room object uses: the room is gone / the session ended (no reconnect) */
const FINAL_CLOSE: Record<number, ErrorCode> = { 4000: 'ROOM_CLOSED', 4404: 'ROOM_NOT_FOUND', 4401: 'SESSION_EXPIRED' };

const wsUrl = (path: string) => `${location.protocol === 'https:' ? 'wss:' : 'ws:'}//${location.host}${path}`;

/** one WebSocket with request/response, heartbeat and dead-connection detection */
class Channel {
  readonly path: string;
  private ws: WebSocket | null = null;
  private seq = 0;
  private pending = new Map<number, { ack: Ack; timer: ReturnType<typeof setTimeout> }>();
  private hb: ReturnType<typeof setInterval> | null = null;
  private lastSeen = 0;
  onEvent: (ev: string, p: unknown) => void = () => {};
  onClose: (code: number) => void = () => {};
  constructor(path: string) {
    this.path = path;
  }
  get open() {
    return this.ws?.readyState === WebSocket.OPEN;
  }
  /** resolves true when open, false when the handshake failed */
  connect(): Promise<boolean> {
    this.close();
    return new Promise((resolve) => {
      const ws = new WebSocket(wsUrl(this.path));
      this.ws = ws;
      let opened = false;
      const t = setTimeout(() => ws.readyState !== WebSocket.OPEN && ws.close(), 15_000);
      ws.onopen = () => {
        clearTimeout(t);
        opened = true;
        this.lastSeen = Date.now();
        this.hb = setInterval(() => {
          if (Date.now() - this.lastSeen > DEAD_AFTER_MS) return ws.close(4008, 'heartbeat');
          this.raw({ t: 'hb' });
        }, HEARTBEAT_MS);
        resolve(true);
      };
      ws.onmessage = (e) => {
        this.lastSeen = Date.now();
        let m: Msg;
        try {
          m = JSON.parse(String(e.data)) as Msg;
        } catch {
          return;
        }
        if (m.t === 'res' && typeof m.id === 'number') {
          const p = this.pending.get(m.id);
          if (!p) return;
          clearTimeout(p.timer);
          this.pending.delete(m.id);
          p.ack(null, m.r);
        } else if (m.t === 'evt' && typeof m.ev === 'string') this.onEvent(m.ev, m.p);
      };
      ws.onclose = (e) => {
        clearTimeout(t);
        // replaced by a newer attempt: this one just failed
        if (this.ws !== ws) return void (opened || resolve(false));
        this.ws = null;
        this.stopHeartbeat();
        this.failPending();
        if (!opened) resolve(false);
        else this.onClose(e.code);
      };
    });
  }
  private raw(m: Msg) {
    try {
      this.ws?.send(JSON.stringify(m));
    } catch {
      /* closing */
    }
  }
  request(ev: string, p: unknown, ms: number, ack: Ack) {
    if (!this.open) return ack(null, fail('NETWORK', ERROR_MESSAGES_AR.REALTIME_FAILED));
    const id = ++this.seq;
    const timer = setTimeout(() => {
      this.pending.delete(id);
      ack(new Error('timeout'));
    }, ms);
    this.pending.set(id, { ack, timer });
    this.raw({ t: 'req', id, ev, p });
  }
  emit(ev: string, p: unknown) {
    if (this.open) this.raw({ t: 'emit', ev, p });
  }
  private stopHeartbeat() {
    if (this.hb) clearInterval(this.hb);
    this.hb = null;
  }
  private failPending() {
    for (const [id, p] of this.pending) {
      clearTimeout(p.timer);
      p.ack(null, fail('NETWORK', 'انقطع الاتصال بالسيرفر.'));
      this.pending.delete(id);
    }
  }
  close(code = 1000) {
    const ws = this.ws;
    this.ws = null;
    this.stopHeartbeat();
    this.failPending();
    try {
      ws?.close(code);
    } catch {
      /* already closed */
    }
  }
}

class CloudSocket {
  connected = false;
  private handlers = new Map<string, Set<Handler>>();
  private ioHandlers = new Map<string, Set<Handler>>();
  private user = new Channel('/api/ws');
  private room: Channel | null = null;
  private code: string | null = null;
  private roomLinking: Promise<Fail | null> | null = null;
  /** the room ended for this player (closed, kicked, not found): do not reconnect to it */
  private roomFinal = false;
  private manualClosed = false;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  private attempts = 0;

  readonly io = {
    on: (ev: string, h: Handler) => {
      (this.ioHandlers.get(ev) ?? this.ioHandlers.set(ev, new Set()).get(ev)!).add(h);
    },
  };

  constructor() {
    this.user.onEvent = (ev, p) => this.fire(ev, p);
    this.user.onClose = (code) => this.dropped(code);
    setTimeout(() => void this.reconnectNow(), 0);
    // like Socket.IO's client: the browser says the network is gone → drop now (the room shows us as disconnected)
    // instead of waiting for heartbeats; back online → reconnect right away
    if (typeof window !== 'undefined') {
      window.addEventListener('offline', () => {
        if (this.manualClosed) return;
        this.room?.close(4001);
        this.room = null;
        this.user.close(4001);
        this.markDown('transport close');
        this.scheduleReconnect();
      });
      window.addEventListener('online', () => {
        if (this.manualClosed || this.connected) return;
        if (this.retryTimer) clearTimeout(this.retryTimer);
        this.retryTimer = null;
        this.attempts = 0;
        void this.reconnectNow();
      });
    }
  }

  // ---------------------------------------------------------------- events
  on(ev: string, h: Handler) {
    (this.handlers.get(ev) ?? this.handlers.set(ev, new Set()).get(ev)!).add(h);
    return this;
  }
  off(ev: string, h: Handler) {
    this.handlers.get(ev)?.delete(h);
    return this;
  }
  removeAllListeners() {
    this.handlers.clear();
    this.ioHandlers.clear();
    return this;
  }
  private fire(ev: string, ...args: unknown[]) {
    for (const h of [...(this.handlers.get(ev) ?? [])]) (h as (...a: unknown[]) => void)(...args);
  }
  private fireIo(ev: string, ...args: unknown[]) {
    for (const h of [...(this.ioHandlers.get(ev) ?? [])]) (h as (...a: unknown[]) => void)(...args);
  }

  // ---------------------------------------------------------------- state
  private isUp() {
    return this.user.open && (!this.code || this.roomFinal || !!this.room?.open);
  }
  private markUp() {
    if (this.manualClosed || this.connected || !this.isUp()) return;
    this.connected = true;
    this.attempts = 0;
    this.fire('connect');
  }
  private markDown(reason: string) {
    if (!this.connected) return;
    this.connected = false;
    this.fire('disconnect', reason);
  }

  /** a channel closed after it was open */
  private dropped(code: number) {
    if (this.manualClosed) return;
    if (code === 4401) {
      // the server ended the session: like Socket.IO's "io server disconnect"
      this.manualClosed = true;
      this.room?.close();
      this.user.close();
      this.connected = false;
      this.fire('disconnect', 'io server disconnect');
      return;
    }
    this.markDown('transport close');
    this.scheduleReconnect();
  }

  /** one reconnection at a time; a request while one runs starts another right after it */
  private reconnecting: Promise<void> | null = null;
  private again = false;
  private reconnectNow(): Promise<void> {
    if (this.reconnecting) {
      this.again = true;
      return this.reconnecting;
    }
    this.reconnecting = this.reconnectOnce().finally(() => {
      this.reconnecting = null;
      if (this.again) {
        this.again = false;
        void this.reconnectNow();
      }
    });
    return this.reconnecting;
  }

  private async reconnectOnce(): Promise<void> {
    if (this.manualClosed) return;
    if (!this.user.open && !(await this.user.connect())) {
      // why? signed out / banned → auth failure (no retry); anything else → retry
      const code = await probeSession();
      if (code) return void this.fire('connect_error', Object.assign(new Error(code), { data: { code } }));
      return this.scheduleReconnect();
    }
    if (this.code && !this.roomFinal && !this.room?.open) {
      const err = await this.ensureRoom(this.code);
      if (err && !this.roomFinal) return this.scheduleReconnect();
    }
    this.markUp();
  }

  private scheduleReconnect() {
    if (this.retryTimer || this.manualClosed) return;
    if (this.attempts >= MAX_RECONNECTS) return this.fireIo('reconnect_failed');
    this.attempts++;
    this.fireIo('reconnect_attempt', this.attempts);
    const delay = Math.min(8000, 800 * 2 ** (this.attempts - 1)) * (0.8 + Math.random() * 0.4);
    this.retryTimer = setTimeout(() => {
      this.retryTimer = null;
      void this.reconnectNow();
    }, delay);
  }

  // ---------------------------------------------------------------- room channel
  private ensureRoom(code: string): Promise<Fail | null> {
    if (this.room?.open && this.code === code) return Promise.resolve(null);
    if (this.roomLinking && this.code === code) return this.roomLinking;
    if (this.code !== code) {
      this.room?.close();
      this.room = null;
    }
    this.code = code;
    this.roomFinal = false;
    this.roomLinking = this.openRoom(code).finally(() => {
      this.roomLinking = null;
    });
    return this.roomLinking;
  }

  private async openRoom(code: string): Promise<Fail | null> {
    const ch = new Channel(`/api/rooms/${encodeURIComponent(code)}/ws`);
    ch.onEvent = (ev, p) => this.fire(ev, p);
    const ok = await ch.connect();
    if (this.code !== code) {
      ch.close();
      return fail('NETWORK');
    }
    if (!ok) {
      const why = await probeRoom(code);
      if (why && why.code !== 'NETWORK') this.roomFinal = true;
      return why ?? fail('NETWORK', ERROR_MESSAGES_AR.REALTIME_FAILED);
    }
    this.room = ch;
    ch.onClose = (closeCode) => {
      if (this.room !== ch) return;
      this.room = null;
      if (FINAL_CLOSE[closeCode] && closeCode !== 4401) {
        // the room ended (room:closed / room:kicked were delivered before the close)
        this.roomFinal = true;
        return;
      }
      this.dropped(closeCode);
    };
    return null;
  }

  // ---------------------------------------------------------------- emitting
  timeout(ms: number) {
    return {
      emit: (ev: string, payload: unknown, ack?: Ack) => {
        if (typeof payload === 'function' && ack === undefined) return void this.request(ev, undefined, ms, payload as Ack);
        if (typeof ack === 'function') void this.request(ev, payload, ms, ack);
      },
    };
  }
  emit(ev: string, payload?: unknown, ack?: (res: unknown) => void) {
    if (typeof payload === 'function' && ack === undefined) {
      ack = payload as (res: unknown) => void;
      payload = undefined;
    }
    if (typeof ack === 'function') return void this.request(ev, payload, 10_000, (_e, r) => ack(r ?? fail('TIMEOUT')));
    // fire-and-forget (canvas strokes, voice frames)
    this.room?.emit(ev, payload);
    return true;
  }

  private async request(ev: string, payload: unknown, ms: number, ack: Ack) {
    if (ev === 'presence:ping') return this.user.request(ev, payload, ms, ack);
    if (ev === 'room:join') {
      const raw = (payload as { code?: unknown })?.code;
      const code = typeof raw === 'string' ? normalizeRoomCode(raw) : '';
      if (!ROOM_CODE_RE.test(code)) return ack(null, fail('INVALID_CODE'));
      const err = await this.ensureRoom(code);
      if (err) return ack(null, err);
      ms = Math.max(ms, 15_000);
    }
    const room = this.room;
    if (!room?.open) return ack(null, fail('NETWORK', ERROR_MESSAGES_AR.REALTIME_FAILED));
    if (ev === 'room:leave') {
      return room.request(ev, payload, ms, (e, r) => {
        // left on purpose: close the channel, nothing to reconnect to
        if (this.room === room) {
          this.room = null;
          this.code = null;
        }
        room.close();
        ack(e, r);
      });
    }
    room.request(ev, payload, ms, ack);
  }

  connect() {
    this.manualClosed = false;
    this.attempts = 0;
    if (this.retryTimer) clearTimeout(this.retryTimer);
    this.retryTimer = null;
    void this.reconnectNow();
    return this;
  }

  disconnect() {
    this.manualClosed = true;
    if (this.retryTimer) clearTimeout(this.retryTimer);
    this.retryTimer = null;
    this.room?.close();
    this.room = null;
    this.user.close();
    if (this.connected) {
      this.connected = false;
      this.fire('disconnect', 'io client disconnect');
    }
    return this;
  }
}

/** after a failed handshake: is the player still signed in? (null: yes, or we cannot tell) */
async function probeSession(): Promise<ErrorCode | null> {
  try {
    const r = await fetch('/api/auth/me', { credentials: 'same-origin' });
    if (!r.ok) return null;
    const j = (await r.json()) as { user?: unknown };
    return j.user ? null : 'UNAUTHENTICATED';
  } catch {
    return null;
  }
}

/** after a failed room handshake: why? (the same checks the join form uses) */
async function probeRoom(code: string): Promise<Fail | null> {
  try {
    const r = await fetch(`/api/rooms/${encodeURIComponent(code)}`, { credentials: 'same-origin' });
    if (r.ok) return null;
    const j = (await r.json()) as { code?: ErrorCode; message?: string };
    return j.code ? fail(j.code, j.message) : null;
  } catch {
    return fail('NETWORK');
  }
}

export function createSocket(): Sock {
  return new CloudSocket() as unknown as Sock;
}
