/**
 * The part of Fastify's API that KHABSA's route modules use (src/server/routes/*.ts), on the Fetch API, so the same
 * tested handlers serve the Cloudflare Worker. Supported: get/post/put/patch/delete with :params, addHook
 * (onRequest, preHandler, onSend), decorateRequest, setErrorHandler, setNotFoundHandler; requests with
 * params/query/body/headers/cookies/ip/file(); replies with status/code/header/hasHeader/getHeader/send/redirect/
 * setCookie/clearCookie. Like Fastify: static path segments win over parameters, returned objects are sent as JSON,
 * a JSON body over the limit is a 413, broken JSON a 400.
 */
import { Buffer } from 'node:buffer';

type Handler = (req: WorkerRequest, reply: WorkerReply) => unknown;
type Hook = (req: WorkerRequest, reply: WorkerReply) => unknown;
type SendHook = (req: WorkerRequest, reply: WorkerReply, payload: unknown) => unknown;
type ErrorHandler = (err: unknown, req: WorkerRequest, reply: WorkerReply) => unknown;

export interface UploadedFile {
  filename: string;
  mimetype: string;
  toBuffer(): Promise<Buffer>;
}

export interface CookieOptions {
  path?: string;
  httpOnly?: boolean;
  sameSite?: 'lax' | 'strict' | 'none';
  secure?: boolean;
  expires?: Date;
  maxAge?: number;
}

class HttpError extends Error {
  statusCode: number;
  code: string;
  constructor(statusCode: number, code: string, message: string) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
  }
}

export interface WorkerRequest {
  method: string;
  url: string;
  headers: Record<string, string | undefined>;
  cookies: Record<string, string>;
  params: Record<string, string>;
  query: Record<string, string>;
  body: unknown;
  ip: string;
  raw: Request;
  log: { error(...a: unknown[]): void; warn(...a: unknown[]): void };
  file(): Promise<UploadedFile | undefined>;
  [decorated: string]: unknown;
}

export class WorkerReply {
  statusCode = 200;
  private headers = new Headers();
  private cookies: string[] = [];
  sent = false;
  payload: unknown = undefined;
  status(code: number) {
    this.statusCode = code;
    return this;
  }
  code(code: number) {
    return this.status(code);
  }
  header(name: string, value: string | number) {
    this.headers.set(name, String(value));
    return this;
  }
  hasHeader(name: string) {
    return this.headers.has(name);
  }
  getHeader(name: string) {
    return this.headers.get(name) ?? undefined;
  }
  send(payload?: unknown) {
    this.sent = true;
    this.payload = payload;
    return this;
  }
  redirect(url: string, code = 302) {
    this.statusCode = code;
    this.headers.set('Location', url);
    return this.send('');
  }
  setCookie(name: string, value: string, o: CookieOptions = {}) {
    const parts = [`${name}=${encodeURIComponent(value)}`];
    if (o.path) parts.push(`Path=${o.path}`);
    if (o.expires) parts.push(`Expires=${o.expires.toUTCString()}`);
    if (o.maxAge !== undefined) parts.push(`Max-Age=${Math.floor(o.maxAge)}`);
    if (o.httpOnly) parts.push('HttpOnly');
    if (o.secure) parts.push('Secure');
    if (o.sameSite) parts.push(`SameSite=${o.sameSite[0].toUpperCase()}${o.sameSite.slice(1)}`);
    this.cookies.push(parts.join('; '));
    return this;
  }
  clearCookie(name: string, o: CookieOptions = {}) {
    return this.setCookie(name, '', { ...o, expires: new Date(0) });
  }
  toResponse(): Response {
    let body: BodyInit | null = null;
    const p = this.payload;
    if (p === undefined || p === null || p === '') body = null;
    else if (p instanceof Uint8Array) {
      body = p;
      if (!this.headers.has('Content-Type')) this.headers.set('Content-Type', 'application/octet-stream');
    } else if (typeof p === 'string') {
      body = p;
      if (!this.headers.has('Content-Type')) this.headers.set('Content-Type', 'text/plain; charset=utf-8');
    } else {
      body = JSON.stringify(p);
      if (!this.headers.has('Content-Type')) this.headers.set('Content-Type', 'application/json; charset=utf-8');
    }
    const headers = new Headers(this.headers);
    for (const c of this.cookies) headers.append('Set-Cookie', c);
    // a 204/304 or a redirect has no body
    if (this.statusCode === 204 || this.statusCode === 304) body = null;
    return new Response(body, { status: this.statusCode, headers });
  }
}

interface Route {
  method: string;
  segments: string[];
  params: number;
  order: number;
  handler: Handler;
}

function parseCookies(header: string | null): Record<string, string> {
  const out: Record<string, string> = {};
  if (!header) return out;
  for (const part of header.split(';')) {
    const i = part.indexOf('=');
    if (i < 0) continue;
    const k = part.slice(0, i).trim();
    if (!k || k in out) continue;
    try {
      out[k] = decodeURIComponent(part.slice(i + 1).trim());
    } catch {
      out[k] = part.slice(i + 1).trim();
    }
  }
  return out;
}

export interface WorkerAppOptions {
  bodyLimit: number;
  fileSizeLimit: number;
  maxParamLength: number;
}

export class WorkerApp {
  private routes: Route[] = [];
  private onRequest: Hook[] = [];
  private preHandler: Hook[] = [];
  private onSend: SendHook[] = [];
  private decorations: Record<string, unknown> = {};
  private errorHandler: ErrorHandler = (err, _req, reply) => reply.status(500).send({ ok: false, message: String(err) });
  private notFound: Handler = (_req, reply) => reply.status(404).send('Not found');
  private opts: WorkerAppOptions;
  constructor(opts: Partial<WorkerAppOptions> = {}) {
    this.opts = { bodyLimit: 1024 * 1024, fileSizeLimit: 6 * 1024 * 1024, maxParamLength: 400, ...opts };
  }

  private add(method: string, path: string, handler: Handler) {
    const segments = path.split('/').filter(Boolean);
    this.routes.push({ method, segments, params: segments.filter((s) => s.startsWith(':')).length, order: this.routes.length, handler });
    // static segments before parameters (like Fastify's router), then registration order
    this.routes.sort((a, b) => a.params - b.params || a.order - b.order);
  }
  get(path: string, h: Handler) {
    this.add('GET', path, h);
    this.add('HEAD', path, h);
  }
  post(path: string, h: Handler) {
    this.add('POST', path, h);
  }
  put(path: string, h: Handler) {
    this.add('PUT', path, h);
  }
  patch(path: string, h: Handler) {
    this.add('PATCH', path, h);
  }
  delete(path: string, h: Handler) {
    this.add('DELETE', path, h);
  }
  addHook(name: 'onRequest' | 'preHandler' | 'onSend', fn: Hook | SendHook) {
    if (name === 'onRequest') this.onRequest.push(fn as Hook);
    else if (name === 'preHandler') this.preHandler.push(fn as Hook);
    else this.onSend.push(fn as SendHook);
  }
  decorateRequest(name: string, value: unknown) {
    this.decorations[name] = value;
  }
  setErrorHandler(fn: ErrorHandler) {
    this.errorHandler = fn;
  }
  setNotFoundHandler(fn: Handler) {
    this.notFound = fn;
  }

  private match(method: string, path: string): { route: Route; params: Record<string, string> } | null {
    const parts = path.split('/').filter(Boolean);
    for (const r of this.routes) {
      if (r.method !== method || r.segments.length !== parts.length) continue;
      const params: Record<string, string> = {};
      let ok = true;
      for (let i = 0; i < parts.length && ok; i++) {
        const seg = r.segments[i];
        if (seg.startsWith(':')) {
          if (parts[i].length > this.opts.maxParamLength) ok = false;
          else
            try {
              params[seg.slice(1)] = decodeURIComponent(parts[i]);
            } catch {
              ok = false;
            }
        } else ok = seg === parts[i];
      }
      if (ok) return { route: r, params };
    }
    return null;
  }

  async handle(request: Request, ip: string): Promise<Response> {
    const url = new URL(request.url);
    const headers: Record<string, string | undefined> = {};
    request.headers.forEach((v, k) => (headers[k] = v));
    let form: Promise<FormData> | null = null;
    const req: WorkerRequest = {
      ...this.decorations,
      method: request.method,
      url: url.pathname + url.search,
      headers,
      cookies: parseCookies(request.headers.get('cookie')),
      params: {},
      query: Object.fromEntries(url.searchParams),
      body: undefined,
      ip,
      raw: request,
      log: { error: (...a) => console.error(...a), warn: (...a) => console.warn(...a) },
      file: async () => {
        if (!(headers['content-type'] ?? '').startsWith('multipart/form-data')) throw new HttpError(406, 'FST_INVALID_MULTIPART_CONTENT_TYPE', 'the request is not multipart');
        const len = Number(headers['content-length'] ?? 0);
        if (len > this.opts.fileSizeLimit + 64 * 1024) throw new HttpError(413, 'FST_REQ_FILE_TOO_LARGE', 'file too large');
        form ??= request.formData();
        const fd = await form;
        for (const v of fd.values()) {
          if (typeof v === 'string') continue;
          const f = v as File;
          if (f.size > this.opts.fileSizeLimit) throw new HttpError(413, 'FST_REQ_FILE_TOO_LARGE', 'file too large');
          return { filename: f.name, mimetype: f.type, toBuffer: async () => Buffer.from(await f.arrayBuffer()) };
        }
        return undefined;
      },
    };
    const reply = new WorkerReply();
    try {
      for (const h of this.onRequest) await h(req, reply);
      const m = this.match(request.method, url.pathname);
      if (!m) {
        await this.notFound(req, reply);
      } else {
        req.params = m.params;
        req.body = await this.readBody(request, headers);
        for (const h of this.preHandler) {
          await h(req, reply);
          if (reply.sent) break;
        }
        if (!reply.sent) {
          const out = await m.route.handler(req, reply);
          if (!reply.sent && out !== reply) reply.send(out);
        }
      }
    } catch (err) {
      await this.errorHandler(err, req, reply);
    }
    for (const h of this.onSend) reply.payload = await h(req, reply, reply.payload);
    if (request.method === 'HEAD') reply.payload = null;
    return reply.toResponse();
  }

  private async readBody(request: Request, headers: Record<string, string | undefined>): Promise<unknown> {
    if (request.method === 'GET' || request.method === 'HEAD') return undefined;
    const type = headers['content-type'] ?? '';
    if (!type.startsWith('application/json')) return undefined; // multipart is read by req.file()
    const len = Number(headers['content-length'] ?? 0);
    if (len > this.opts.bodyLimit) throw new HttpError(413, 'FST_ERR_CTP_BODY_TOO_LARGE', 'body too large');
    const text = await request.text();
    if (text.length > this.opts.bodyLimit) throw new HttpError(413, 'FST_ERR_CTP_BODY_TOO_LARGE', 'body too large');
    if (text === '') throw new HttpError(400, 'FST_ERR_CTP_EMPTY_JSON_BODY', 'empty JSON body');
    try {
      return JSON.parse(text);
    } catch {
      throw new HttpError(400, 'FST_ERR_CTP_INVALID_JSON_BODY', 'invalid JSON');
    }
  }
}
