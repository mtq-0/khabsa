// Test-only Worker: runs the SAME password code as the Render server (src/server/auth/auth.ts) inside workerd.
import { hashPassword, verifyPassword } from '../../../src/server/auth/auth.ts';

export default {
  async fetch(req: Request): Promise<Response> {
    const { op, password, stored } = (await req.json()) as { op: 'hash' | 'verify'; password: string; stored?: string };
    const t0 = Date.now();
    if (op === 'hash') return Response.json({ stored: await hashPassword(password), ms: Date.now() - t0 });
    return Response.json({ ok: await verifyPassword(password, stored ?? null), ms: Date.now() - t0 });
  },
};
