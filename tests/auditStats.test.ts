import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createDb, migrate, type Db } from '../src/server/db/db.ts';
import { ACHIEVEMENTS, DAILY_MATCH_XP_CAP, StatsService } from '../src/server/stats/stats.ts';

let db: Db;
beforeAll(async () => {
  db = await createDb(process.env.KHABSA_TEST_DB ?? 'pglite:memory');
  await migrate(db);
  for (const [i, a] of ACHIEVEMENTS.entries())
    await db.query('insert into achievements (id, title, description, emoji, xp, sort) values ($1, $2, $3, $4, $5, $6)', [a.id, a.title, a.description ?? '', a.emoji ?? '', a.xp ?? 0, i]);
});
afterAll(async () => db?.close());

describe('audit: XP cannot be farmed', () => {
  it('match XP stops at the daily cap; matches are still recorded', async () => {
    const ids: string[] = [];
    for (const n of ['farmer', 'alt_one', 'alt_two'])
      ids.push((await db.query<{ id: string }>(`insert into users (username, display_name, is_guest) values ($1, $1, true) returning id`, [n])).rows[0].id);
    const stats = new StatsService(db);
    const room = (await db.query<{ id: string }>(`insert into rooms (code, host_id, visibility, status) values ('FARM22', $1, 'private', 'closed') returning id`, [ids[0]])).rows[0].id;
    let awarded = 0;
    for (let i = 0; i < 60; i++) {
      const m = await stats.startMatch(room, 'outsider-word', 3, ids[0]);
      const ranking = ids.map((p, k) => ({ playerId: p, place: k + 1, score: 3 - k }));
      const awards = await stats.finishMatch(m, { ranking, winners: [ids[0]] } as never, ids);
      awarded += awards.find((a) => a.userId === ids[0])!.xp;
    }
    expect(awarded).toBe(DAILY_MATCH_XP_CAP);
    const xp = (await db.query<{ n: number }>(`select coalesce(sum(amount),0)::int as n from xp_events where user_id = $1 and source = 'match'`, [ids[0]])).rows[0].n;
    expect(xp).toBe(DAILY_MATCH_XP_CAP);
    expect((await db.query<{ n: number }>(`select count(*)::int as n from match_players where user_id = $1`, [ids[0]])).rows[0].n).toBe(60);
  });
});
