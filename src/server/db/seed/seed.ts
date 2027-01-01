import { createHash, randomUUID } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Db, Queryable } from '../db.ts';
import type { Storage } from '../../storage/storage.ts';
import { ContentRepo } from '../../content/content.ts';
import type { ContentKind } from '../../games/types.ts';
import { GAME_IDS } from '../../../shared/games.ts';
import { ACHIEVEMENTS } from '../../stats/stats.ts';
import { CATEGORIES } from './categories.ts';
import { DRAW_WORDS, DRAW_WORD_SET, OUTSIDER_WORDS, REVISED_OUTSIDER_WORDS, parseWord } from './words.ts';
import { QUESTION_PAIRS } from './questionPairs.ts';
import { MORE_QUESTION_PAIRS } from './more/questions.ts';
import { MORE_MOST_LIKELY } from './more/party.ts';
import { MORE_TRIVIA } from './more/trivia.ts';
import { MOST_LIKELY, TABOO_ALL } from './party.ts';
import { TRIVIA } from './trivia.ts';
import { EXTRA_QUESTION_PAIRS } from './more2/questions.ts';
import { EXTRA_MOST_LIKELY } from './more2/mostLikely.ts';
import { EXTRA_TRIVIA } from './more2/trivia.ts';
import { WORD_PICTURES, renderWordPicture } from './wordPictures.ts';
import { itemCredit, photoPairs, readPhoto } from './photoSeed.ts';
import { POSTER_CATEGORIES, loadPosters, type PosterEntry } from './posters.ts';

const DIFF = { e: 'easy', m: 'medium', h: 'hard' } as const;

export const DEFAULT_PLATFORM_SETTINGS: Record<string, unknown> = {
  maintenance: false,
  announcement: '',
  maxRoomCapacity: 12,
  guestAccess: true,
  allowPublicRooms: true,
  chatEnabled: true,
};


export type BuiltinItem = { kind: ContentKind; category: string; difficulty: string; data: Record<string, unknown> };

/** Every built-in text content item, exactly as the seed inserts it (photo pairs excluded). */
export function builtinContent(): BuiltinItem[] {
  const items: BuiltinItem[] = [];
  for (const [cat, words] of Object.entries(OUTSIDER_WORDS)) {
    for (const w of words) {
      const p = parseWord(w);
      items.push({ kind: 'word', category: cat, difficulty: p.difficulty, data: { word: p.word, ...(p.alternatives.length ? { alternatives: p.alternatives } : {}) } });
    }
  }
  for (const [cat, words] of Object.entries(DRAW_WORDS)) {
    for (const w of words) {
      const p = parseWord(w);
      items.push({ kind: 'draw-word', category: cat, difficulty: p.difficulty, data: { word: p.word, ...(p.alternatives.length ? { alternatives: p.alternatives } : {}) } });
    }
  }
  for (const [cat, d, majority, outsider] of [...QUESTION_PAIRS, ...MORE_QUESTION_PAIRS, ...EXTRA_QUESTION_PAIRS]) items.push({ kind: 'question-pair', category: cat, difficulty: DIFF[d], data: { majority, outsider } });
  for (const [cat, text] of [...MOST_LIKELY, ...MORE_MOST_LIKELY, ...EXTRA_MOST_LIKELY]) items.push({ kind: 'most-likely', category: cat, difficulty: 'medium', data: { text } });
  for (const [cat, d, word, forbidden] of TABOO_ALL) items.push({ kind: 'taboo-card', category: cat, difficulty: DIFF[d], data: { word, forbidden } });
  for (const [cat, d, question, ...opts] of [...TRIVIA, ...MORE_TRIVIA, ...EXTRA_TRIVIA]) items.push({ kind: 'trivia', category: cat, difficulty: DIFF[d], data: { question, options: opts, answer: 0 } });
  return items;
}

/** Idempotent: safe to run on every boot. */
export async function seed(db: Db, storage: Storage, log: (m: string) => void = () => {}) {
  for (const [i, c] of CATEGORIES.entries()) {
    await db.query('insert into categories (slug, name, emoji, sort) values ($1, $2, $3, $4) on conflict (slug) do nothing', [c.slug, c.name, c.emoji, i]);
  }
  for (const [i, g] of GAME_IDS.entries()) {
    await db.query('insert into games (id, sort, featured) values ($1, $2, $3) on conflict (id) do nothing', [g, i, i < 3]);
  }
  for (const [i, a] of ACHIEVEMENTS.entries()) {
    await db.query(
      'insert into achievements (id, title, description, emoji, xp, sort) values ($1, $2, $3, $4, $5, $6) on conflict (id) do update set title = excluded.title, description = excluded.description, emoji = excluded.emoji, xp = excluded.xp, sort = excluded.sort',
      [a.id, a.title, a.description, a.emoji, a.xp, i],
    );
  }
  for (const [k, v] of Object.entries(DEFAULT_PLATFORM_SETTINGS)) {
    await db.query('insert into platform_settings (key, value) values ($1, $2::jsonb) on conflict (key) do nothing', [k, JSON.stringify(v)]);
  }

  const repo = new ContentRepo(db);
  const items = builtinContent();
  const res = await repo.bulkInsert(items, null);
  if (res.inserted) log(`seeded ${res.inserted} content items`);
  if (res.errors.length) log(`seed validation errors: ${JSON.stringify(res.errors.slice(0, 5))}`);

  // drawing words are Modern Standard Arabic only: switch off older built-in ones that are not in the current list
  const oldDraw = await db.query(
    `update content_items set status = 'disabled', updated_at = now()
      where kind = 'draw-word' and pack_id is null and created_by is null and status = 'active' and not (data->>'word' = any($1::text[]))`,
    [[...DRAW_WORD_SET]],
  );
  if (oldDraw.rowCount) log(`switched off ${oldDraw.rowCount} old drawing words`);

  // مين برا السالفة clean-up of the words in REVISED_OUTSIDER_WORDS only (admin edits to other words are kept):
  // a word that is no longer in the list is switched off, one that is still there moves to its current category.
  const currentCat = new Map(Object.entries(OUTSIDER_WORDS).flatMap(([cat, ws]) => ws.map((w) => [parseWord(w).word, { cat, difficulty: parseWord(w).difficulty }] as const)));
  const gone = REVISED_OUTSIDER_WORDS.filter((w) => !currentCat.has(w));
  const retired = await db.query(
    `update content_items set status = 'disabled', updated_at = now()
      where kind = 'word' and pack_id is null and created_by is null and status = 'active' and data->>'word' = any($1::text[])`,
    [gone],
  );
  if (retired.rowCount) log(`switched off ${retired.rowCount} retired outsider words`);
  const moves = REVISED_OUTSIDER_WORDS.filter((w) => currentCat.has(w)).map((w) => [w, currentCat.get(w)!] as const);
  const moved =
    db.kind === 'sqlite'
      ? await db.query(
          `update content_items as c set category = n.cat, difficulty = n.difficulty, updated_at = now()
            from (select json_extract(value, '$[0]') as word, json_extract(value, '$[1]') as cat, json_extract(value, '$[2]') as difficulty from json_each($1)) as n
            where c.kind = 'word' and c.pack_id is null and c.created_by is null and c.data->>'word' = n.word and c.category <> n.cat`,
          [JSON.stringify(moves.map(([w, c]) => [w, c.cat, c.difficulty]))],
        )
      : await db.query(
          `update content_items c set category = n.cat, difficulty = n.difficulty, updated_at = now()
            from unnest($1::text[], $2::text[], $3::text[]) as n(word, cat, difficulty)
            where c.kind = 'word' and c.pack_id is null and c.created_by is null and c.data->>'word' = n.word and c.category <> n.cat`,
          [moves.map(([w]) => w), moves.map(([, c]) => c.cat), moves.map(([, c]) => c.difficulty)],
        );
  if (moved.rowCount) log(`moved ${moved.rowCount} outsider words to their new category`);

  // one taboo card per word: switch off older built-in duplicates (same word, different forbidden list)
  const dupTaboo = await db.query(
    `update content_items c set status = 'disabled', updated_at = now()
      where c.kind = 'taboo-card' and c.pack_id is null and c.created_by is null and c.status = 'active'
        and exists (select 1 from content_items o where o.kind = 'taboo-card' and o.pack_id is null and o.created_by is null and o.status = 'active'
                      and o.data->>'word' = c.data->>'word' and (o.created_at, o.id) < (c.created_at, c.id))`,
    [],
  );
  if (dupTaboo.rowCount) log(`switched off ${dupTaboo.rowCount} duplicate taboo cards`);

  // illustrated cards for cartoon / movie / TV words (also added to databases seeded before this existed)
  const missingWordPictures = await db.query<{ id: string; word: string; data: Record<string, unknown> }>(
    `select id, data->>'word' as word, data from content_items where kind = 'word' and pack_id is null and data->>'image' is null and data->>'word' = any($1::text[])`,
    [Object.keys(WORD_PICTURES)],
  );
  for (const row of missingWordPictures.rows) {
    const svg = renderWordPicture(row.word);
    if (!svg) continue;
    const imageId = randomUUID();
    const key = `private/images/${imageId}.svg`;
    await storage.put(key, svg);
    await db.query('insert into images (id, storage_key, mime, bytes, width, height) values ($1, $2, $3, $4, 800, 600)', [imageId, key, 'image/svg+xml', Buffer.byteLength(svg)]);
    await db.query(`update content_items set data = $2::jsonb, updated_at = now() where id = $1`, [row.id, JSON.stringify({ ...row.data, image: imageId })]);
  }
  if (missingWordPictures.rows.length) log(`added pictures to ${missingWordPictures.rows.length} words`);

  await seedPhotoPairs(db, storage, repo, log);
  await seedPosters(db, loadPosters(), log);
  await applyContentRevisions(db, loadContentRevisions(), log);
}

type ContentRevision =
  | { op: 'remove'; kind: string; key: string; old: Record<string, unknown> }
  | { op: 'update'; kind: string; key: string; old: Record<string, unknown>; category: string; difficulty: string; data: Record<string, unknown> };

const REVISIONS_FILE = join(dirname(fileURLToPath(import.meta.url)), 'contentRevisions.json');
export function loadContentRevisions(file = REVISIONS_FILE): ContentRevision[][] {
  return existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')) as ContentRevision[][]) : [];
}

/**
 * Built-in content fixes (scripts/content-revisions.ts) for databases seeded with an older version: removed or
 * reworded items are switched off, changed ones get their new category / difficulty / text. Only built-in rows that
 * still hold the old data are touched (an admin's edit is kept). Each step runs once (tracked in seed_state).
 */
export async function applyContentRevisions(db: Db, steps: ContentRevision[][], log: (m: string) => void = () => {}) {
  const done = (await db.query<{ value: number }>(`select value from seed_state where key = 'content_revisions'`, [])).rows[0]?.value ?? 0;
  if (done >= steps.length) return;
  if (db.kind === 'sqlite') return applyContentRevisionsSqlite(db, steps, done, log);
  const match = `c.kind = r.kind and c.pack_id is null and c.created_by is null
      and (case when r.kind = 'picture-pair' then c.data->>'pairId' = r.key else c.dedupe_key = r.key end) and c.data @> r.old`;
  for (const step of steps.slice(done)) {
    const removed = step.filter((r) => r.op === 'remove');
    const updated = step.filter((r) => r.op === 'update');
    const off = await db.query(
      `update content_items c set status = 'disabled', updated_at = now()
         from jsonb_to_recordset($1::jsonb) as r(kind text, key text, old jsonb)
        where c.status = 'active' and ${match}`,
      [JSON.stringify(removed)],
    );
    const up = await db.query(
      `update content_items c
          set category = r.category, difficulty = r.difficulty, updated_at = now(),
              data = (c.data - array(select jsonb_object_keys(r.old))) || r.data
         from jsonb_to_recordset($1::jsonb) as r(kind text, key text, old jsonb, category text, difficulty text, data jsonb)
        where ${match} and exists (select 1 from categories k where k.slug = r.category)`,
      [JSON.stringify(updated)],
    );
    log(`content revision: switched off ${off.rowCount}, updated ${up.rowCount} built-in items`);
  }
  await db.query(
    `insert into seed_state (key, value) values ('content_revisions', $1) on conflict (key) do update set value = excluded.value, updated_at = now()`,
    [steps.length],
  );
}

/** Postgres jsonb containment (a @> b): objects by key, arrays as "every element of b is contained in some element of a" */
function jsonContains(a: unknown, b: unknown): boolean {
  if (Array.isArray(b)) return Array.isArray(a) && b.every((x) => a.some((y) => jsonContains(y, x)));
  if (b !== null && typeof b === 'object') {
    if (a === null || typeof a !== 'object' || Array.isArray(a)) return false;
    return Object.entries(b as Record<string, unknown>).every(([k, v]) => k in (a as Record<string, unknown>) && jsonContains((a as Record<string, unknown>)[k], v));
  }
  return a === b;
}
const containsAll = (data: Record<string, unknown>, old: Record<string, unknown>) => jsonContains(data, old);

/** The same revision steps on SQLite / D1: the matching is done here (no jsonb operators), the writes are plain updates. */
async function applyContentRevisionsSqlite(db: Db, steps: ContentRevision[][], done: number, log: (m: string) => void) {
  type Row = { id: string; status: string; data: Record<string, unknown> };
  const find = async (q: Queryable, r: ContentRevision) =>
    (
      await q.query<Row>(
        r.kind === 'picture-pair'
          ? `select id, status, data from content_items where kind = $1 and pack_id is null and created_by is null and data->>'pairId' = $2`
          : `select id, status, data from content_items where kind = $1 and pack_id is null and created_by is null and dedupe_key = $2`,
        [r.kind, r.key],
      )
    ).rows.filter((row) => containsAll(row.data, r.old));
  const cats = new Set((await db.query<{ slug: string }>('select slug from categories', [])).rows.map((r) => r.slug));
  for (const step of steps.slice(done)) {
    let off = 0;
    let up = 0;
    await db.transaction(async (tx) => {
      for (const r of step) {
        for (const row of await find(tx, r)) {
          if (r.op === 'remove') {
            if (row.status !== 'active') continue;
            off += (await tx.query(`update content_items set status = 'disabled', updated_at = now() where id = $1`, [row.id])).rowCount;
          } else if (cats.has(r.category)) {
            const data = { ...Object.fromEntries(Object.entries(row.data).filter(([k]) => !(k in r.old))), ...r.data };
            up += (await tx.query(`update content_items set category = $2, difficulty = $3, data = $4, updated_at = now() where id = $1`, [row.id, r.category, r.difficulty, JSON.stringify(data)])).rowCount;
          }
        }
      }
    });
    log(`content revision: switched off ${off}, updated ${up} built-in items`);
  }
  await db.query(`insert into seed_state (key, value) values ('content_revisions', $1) on conflict (key) do update set value = excluded.value, updated_at = now()`, [steps.length]);
}

/**
 * TMDB posters (from posters.json) for built-in cartoon / movie / TV words that don't have one yet.
 * Words where an admin removed the poster (`posterOff`) are left alone. Idempotent.
 */
export async function seedPosters(db: Db, posters: Map<string, PosterEntry>, log: (m: string) => void = () => {}) {
  if (!posters.size) return;
  const rows = await db.query<{ id: string; word: string; data: Record<string, unknown> }>(
    `select id, data->>'word' as word, data from content_items
      where kind = 'word' and pack_id is null and category = any($1::text[]) and data->'poster' is null and coalesce((data->>'posterOff')::boolean, false) = false`,
    [POSTER_CATEGORIES],
  );
  let n = 0;
  for (const r of rows.rows) {
    const p = posters.get(r.word);
    if (!p) continue;
    await db.query(`update content_items set data = $2::jsonb, updated_at = now() where id = $1`, [r.id, JSON.stringify({ ...r.data, poster: p })]);
    n++;
  }
  if (n) log(`added TMDB posters to ${n} words`);
}

/** Same UUID for the same photo on every server and every boot (so images are never duplicated). */
const photoUuid = (key: string) => {
  const h = createHash('sha1').update(`khabsa-photo:${key}`).digest('hex');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-5${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`;
};

/**
 * Real photos (Wikimedia Commons, free licenses) for مين برا الصورة؟. Idempotent and incremental:
 * every pair carries a `pairId` ("keyA|keyB"), so pairs added in later releases are inserted on the
 * next boot, and pairs seeded by older versions (no pairId) are recognised by their labels.
 * (The built-in drawn pairs are switched off by migration 003.)
 */
export async function seedPhotoPairs(db: Db, storage: Storage, repo: ContentRepo, log: (m: string) => void = () => {}) {
  const pairs = photoPairs();
  if (!pairs.length) return;
  const pairId = (p: { keyA: string; keyB: string }) => `${p.keyA}|${p.keyB}`;
  // pairs seeded before ids existed: tag them so they are not added a second time
  const legacy = await db.query<{ id: string; data: Record<string, unknown> }>(`select id, data from content_items where kind = 'picture-pair' and pack_id is null and data ? 'credits' and not (data ? 'pairId')`, []);
  for (const row of legacy.rows) {
    const p = pairs.find((x) => x.labelA === row.data.labelA && x.labelB === row.data.labelB && x.mode === (row.data.mode ?? 'normal'));
    if (p) await db.query(`update content_items set data = $2::jsonb where id = $1`, [row.id, JSON.stringify({ ...row.data, pairId: pairId(p) })]);
  }
  const have = new Set((await db.query<{ id: string | null }>(`select data->>'pairId' as id from content_items where kind = 'picture-pair' and pack_id is null`, [])).rows.map((r) => r.id));
  const todo = pairs.filter((p) => !have.has(pairId(p)));
  if (!todo.length) return;
  const ensureImage = async (key: string) => {
    const id = photoUuid(key);
    const buf = readPhoto(key);
    const storageKey = `private/images/${id}.webp`;
    const ins = await db.query(`insert into images (id, storage_key, mime, bytes, width, height) values ($1, $2, 'image/webp', $3, 800, 600) on conflict (id) do nothing returning id`, [id, storageKey, buf.length]);
    if (ins.rows.length) await storage.put(storageKey, buf);
    return id;
  };
  const items: { kind: ContentKind; category: string; difficulty: string; data: unknown }[] = [];
  for (const p of todo) {
    const a = await ensureImage(p.keyA);
    const b = await ensureImage(p.keyB);
    items.push({
      kind: 'picture-pair',
      category: p.category,
      difficulty: p.mode === 'hard' ? 'hard' : 'medium',
      data: { a, b, labelA: p.labelA, labelB: p.labelB, mode: p.mode, pairId: pairId(p), credits: { a: itemCredit(p.creditA), b: itemCredit(p.creditB) } },
    });
  }
  const r = await repo.bulkInsert(items, null);
  if (r.errors.length) log(`photo pair validation errors: ${JSON.stringify(r.errors.slice(0, 5))}`);
  log(`seeded ${r.inserted} real-photo pairs`);
}
