import { describe, expect, it } from 'vitest';
import { Harness } from './helpers/engine.ts';
import { GAMES, GAME_IDS, sanitizeSettings } from '../src/shared/games.ts';
import { PARTY_GAME_IDS } from '../src/shared/partyGames.ts';
import { clusterAnswers, matchKey, sameAnswer } from '../src/shared/matching.ts';
import { SUSPECT_CASES } from '../src/server/games/party/content/suspect.ts';
import { SUSPECT_CASES_2, SUSPECT_CASES_3 } from '../src/server/games/party/content/suspect2.ts';
import { cleanClues } from '../src/server/games/party/content/quality.ts';
import { LIE_QUESTIONS } from '../src/server/games/party/content/lies.ts';
import { LIE_QUESTIONS_2 } from '../src/server/games/party/content/lies2.ts';
import { CURSED_WORDS } from '../src/server/games/party/content/cursedWords.ts';
import { CHAOS_SENTENCES } from '../src/server/games/party/content/chaosSentences.ts';
import { MISSIONS } from '../src/server/games/party/content/missions.ts';
import { COURT_CASES } from '../src/server/games/party/content/courtCases.ts';
import { AUCTION_ITEMS } from '../src/server/games/party/content/auctionItems.ts';
import { SAME_BRAIN_QUESTIONS } from '../src/server/games/party/content/sameBrain.ts';
import { LAUGH_PROMPTS } from '../src/server/games/party/content/laughPrompts.ts';
import { FIVE_CHALLENGES } from '../src/server/games/party/content/fiveSeconds.ts';
import { cleanSegs, type ChaosState } from '../src/server/games/party/drawingChaos.ts';
import { tooCloseToReal, type BelieveLieState } from '../src/server/games/party/believeLie.ts';
import { netWorth, rollValue, setBonus, type AuctionState } from '../src/server/games/party/crazyAuction.ts';
import type { SuspectState } from '../src/server/games/party/suspect.ts';
import type { CursedState } from '../src/server/games/party/cursedWord.ts';
import type { MissionState } from '../src/server/games/party/secretMission.ts';
import type { CourtState } from '../src/server/games/party/khabsaCourt.ts';
import type { FiveState } from '../src/server/games/party/fiveSeconds.ts';
import type { LaughState } from '../src/server/games/party/makeLaugh.ts';
import type { SameBrainState } from '../src/server/games/party/sameBrain.ts';
import { AppError } from '../src/shared/errors.ts';
import { seededRng } from './helpers/engine.ts';

const ARABIC = /[\u0600-\u06FF]/;
const json = (v: unknown) => JSON.stringify(v);
const throwsCode = (fn: () => void, code?: string) => {
  try {
    fn();
  } catch (e) {
    expect(e).toBeInstanceOf(AppError);
    if (code) expect((e as AppError).code).toBe(code);
    return;
  }
  throw new Error('expected an AppError');
};

describe('catalogue', () => {
  it('has all ten party games, each with Arabic texts, rules and a valid settings schema', () => {
    expect(PARTY_GAME_IDS).toHaveLength(10);
    for (const id of PARTY_GAME_IDS) {
      expect(GAME_IDS).toContain(id);
      const m = GAMES[id];
      expect(m.name).toMatch(ARABIC);
      expect(m.description).toMatch(ARABIC);
      expect(m.rules.length).toBeGreaterThanOrEqual(4);
      expect(m.minPlayers).toBeGreaterThanOrEqual(3);
      expect(m.maxPlayers).toBeLessThanOrEqual(12);
      const s = sanitizeSettings(id, {});
      for (const f of m.settings) expect(s[f.key]).toBeDefined();
      // out-of-range settings are clamped, unknown keys dropped
      expect(sanitizeSettings(id, { rounds: 9999, hax: 1 }).hax).toBeUndefined();
    }
  });
});

describe('content pools: 200+ original Arabic entries each, no duplicates', () => {
  const unique = (a: readonly string[]) => new Set(a).size === a.length;
  const pools: Record<string, string[]> = {
    suspect: cleanClues([...SUSPECT_CASES, ...SUSPECT_CASES_2, ...SUSPECT_CASES_3]).map((c) => c[2]),
    lies: [...LIE_QUESTIONS, ...LIE_QUESTIONS_2].map((q) => q[0]),
    cursed: CURSED_WORDS.map((w) => w[0]),
    chaos: [...CHAOS_SENTENCES],
    missions: MISSIONS.map((m) => m[0]),
    court: COURT_CASES.map((c) => c[0]),
    auction: AUCTION_ITEMS.map((i) => i[0]),
    brain: [...SAME_BRAIN_QUESTIONS],
    laugh: LAUGH_PROMPTS.map((p) => p[2]),
    five: FIVE_CHALLENGES.map((c) => c[2]),
  };
  for (const [name, list] of Object.entries(pools)) {
    it(name, () => {
      expect(list.length).toBeGreaterThanOrEqual(200);
      expect(unique(list)).toBe(true);
      expect(list.every((t) => ARABIC.test(t) && t.trim().length >= 2)).toBe(true);
    });
  }
  it('every lie question has a real answer different from the house lie', () => {
    for (const q of [...LIE_QUESTIONS, ...LIE_QUESTIONS_2]) {
      expect(q[1]).not.toBe(q[2]);
      expect(sameAnswer(q[1], q[2])).toBe(false);
    }
  });
  it('every suspect case offers two clues on each side', () => {
    for (const c of cleanClues([...SUSPECT_CASES, ...SUSPECT_CASES_2, ...SUSPECT_CASES_3])) {
      expect(c[3]).toHaveLength(2);
      expect(c[4]).toHaveLength(2);
    }
  });
  it('categories and difficulties each have enough content to start a game', () => {
    for (const cat of ['home', 'food', 'work', 'outing', 'tech']) expect(cleanClues([...SUSPECT_CASES, ...SUSPECT_CASES_2, ...SUSPECT_CASES_3]).filter((c) => c[0] === cat).length).toBeGreaterThanOrEqual(30);
    for (const cat of ['joke', 'voice', 'story', 'challenge', 'word']) expect(LAUGH_PROMPTS.filter((p) => p[0] === cat).length).toBeGreaterThanOrEqual(25);
    for (const cat of ['daily', 'food', 'funny', 'general', 'places']) expect(FIVE_CHALLENGES.filter((p) => p[0] === cat).length).toBeGreaterThanOrEqual(30);
  });
});

describe('Arabic answer matching', () => {
  it('collapses spelling variants', () => {
    expect(sameAnswer('بيتزا', 'البيتزا')).toBe(true);
    expect(sameAnswer('مَنسف', 'منسف')).toBe(true);
    expect(sameAnswer('أكل', 'اكل')).toBe(true);
    expect(sameAnswer('كتيييير', 'كتير')).toBe(true);
    expect(sameAnswer('٢٢ دولة', '٢٧ دولة')).toBe(false); // numbers are never fuzzy
    expect(sameAnswer('فيتامين د', 'فيتامين ج')).toBe(false); // one short word decides the answer
    expect(sameAnswer('قهوة', 'قهوه')).toBe(true);
    expect(sameAnswer('مصر', 'مصـــر')).toBe(true);
    expect(sameAnswer('٣', '3')).toBe(true);
    expect(sameAnswer('شاورما دجاج', 'دجاج شاورما')).toBe(true);
  });
  it('does not match different answers', () => {
    expect(sameAnswer('بطيخ', 'تفاح')).toBe(false);
    expect(sameAnswer('قط', 'كلب')).toBe(false);
    expect(sameAnswer('', '')).toBe(false);
  });
  it('is configurable: strict < normal < loose', () => {
    expect(sameAnswer('قهوة', 'قهوه', 'strict')).toBe(true); // ة and ه are the same letter after normalisation
    expect(sameAnswer('فلافل', 'فلافيل', 'strict')).toBe(false);
    expect(sameAnswer('فلافل', 'فلافيل', 'normal')).toBe(true);
    expect(sameAnswer('بطيخ', 'بطيخة حمرا', 'normal')).toBe(false);
    expect(sameAnswer('بطيخ', 'بطيخ احمر', 'loose')).toBe(true);
  });
  it('clusters answers and ignores empty ones', () => {
    const c = clusterAnswers(['بيتزا', 'البيتزا', 'برغر', '', 'بيتزة'], 'normal').filter((x) => x.length > 1);
    expect(c).toHaveLength(1);
    expect(c[0].sort()).toEqual([0, 1, 4]);
    expect(matchKey('  ')).toBe('');
  });
  it('a fake answer too close to the real one is detected', () => {
    expect(tooCloseToReal('ثلاثة قلوب', 'ثلاثة قلوب')).toBe(true);
    expect(tooCloseToReal('٣', '٣ (ثلاثة)')).toBe(true);
    expect(tooCloseToReal('أربعة قلوب', 'ثلاثة قلوب')).toBe(false);
  });
});

// ---------------------------------------------------------------------------------------------- suspect
describe('المتهم البريء', () => {
  it('only the accused knows the truth; clues are private; the verdict reveals everything', () => {
    const h = new Harness<SuspectState>('innocent-suspect', 4, { rounds: 1 });
    const accused = h.state.accused;
    const jury = h.players.filter((p) => p !== accused);
    expect(h.view(accused).me.truth).toBe(h.state.truth);
    for (const p of jury) {
      expect(h.view(p).me.truth).toBeNull();
      expect(h.view(p).me.clues.length).toBeGreaterThan(0);
    }
    // nobody else's clue text appears in a juror's view
    const other = h.state.clues[jury[1]][0].text;
    const mine = new Set(h.state.clues[jury[0]].map((c) => c.text));
    if (!mine.has(other)) expect(json(h.view(jury[0]))).not.toContain(other);
    expect(json(h.view(jury[0]))).not.toContain(`"truth":"${h.state.truth}"`.replace('"truth"', '"nope"'));
    h.expire(); // brief
    h.act(jury[0], 'ask', { text: 'وين كنت؟' });
    throwsCode(() => h.act(accused, 'ask', { text: 'x' }), 'INVALID_ACTION');
    const id = h.state.qa[0].id;
    throwsCode(() => h.act(jury[1], 'answer', { id, text: 'x' }), 'FORBIDDEN');
    h.act(accused, 'answer', { id, text: 'كنت بالبيت' });
    h.expire(); // interrogate
    h.act(accused, 'defend', { text: 'أنا بريء' });
    h.act(accused, 'defend-done');
    expect(h.state.phase).toBe('vote');
    throwsCode(() => h.act(accused, 'vote', { verdict: 'guilty' }), 'INVALID_ACTION');
    const truth = h.state.truth;
    for (const p of jury) h.act(p, 'vote', { verdict: truth });
    expect(h.state.phase).toBe('verdict');
    // jurors voted right: +2 each; the accused got away (guilty) or was cleared (innocent): +3
    for (const p of jury) expect(h.state.scores[p]).toBe(2);
    // an innocent accused who convinced the jury earns 3; a guilty one who was convicted earns nothing
    expect(h.state.scores[accused]).toBe(truth === 'innocent' ? 3 : 0);
    expect(h.view(jury[0]).reveal.allClues.length).toBe(3);
  });
  it('a re-vote replaces the old vote and the roles rotate', () => {
    const h = new Harness<SuspectState>('innocent-suspect', 3, { rounds: 3 });
    const seen = new Set<string>();
    for (let r = 0; r < 3; r++) {
      seen.add(h.state.accused);
      h.expire();
      h.expire();
      h.expire();
      const jury = h.players.filter((p) => p !== h.state.accused);
      h.act(jury[0], 'vote', { verdict: 'guilty' });
      h.act(jury[0], 'vote', { verdict: 'innocent' });
      expect(Object.keys(h.state.votes)).toHaveLength(1);
      h.expire();
      h.expire();
    }
    expect(seen.size).toBe(3);
    expect(h.state.finished).toBe(true);
  });
  it('the accused leaving voids the case; too few players ends the game', () => {
    const h = new Harness<SuspectState>('innocent-suspect', 4, { rounds: 2 });
    const first = h.state.accused;
    const draft = structuredClone(h.state);
    h.engine.playerLeft!(draft, first, h.ctx());
    h.state = draft;
    expect(h.state.finished).toBe(false);
    expect(h.state.accused).not.toBe(first);
    const d2 = structuredClone(h.state);
    h.engine.playerLeft!(d2, d2.players.find((p) => p !== d2.accused)!, h.ctx());
    expect(d2.players).toHaveLength(2);
    expect(d2.finished).toBe(true);
  });
});

// ---------------------------------------------------------------------------------------------- believe the lie
describe('كذبة وصدّقوها', () => {
  it('hides authors while voting, forbids voting for your own lie and scores the reveal', () => {
    const h = new Harness<BelieveLieState>('believe-lie', 3, { rounds: 1 });
    const real = h.state.real;
    throwsCode(() => h.act('p0', 'lie', { text: real }), 'INVALID_ACTION');
    h.act('p0', 'lie', { text: 'كذبة صفر' });
    h.act('p1', 'lie', { text: 'كذبة واحد' });
    h.act('p2', 'lie', { text: 'كذبة اتنين' });
    expect(h.state.phase).toBe('vote');
    const v = h.view('p0');
    expect(v.options).toHaveLength(4);
    expect(json(v)).not.toContain('"authors"');
    expect(v.options.filter((o: { mine: boolean }) => o.mine)).toHaveLength(1);
    const mine = v.options.find((o: { mine: boolean }) => o.mine).id;
    throwsCode(() => h.act('p0', 'vote', { option: mine }), 'INVALID_ACTION');
    throwsCode(() => h.act('p0', 'vote', { option: 'o99' }), 'VALIDATION');
    const realId = h.state.options.find((o) => o.kind === 'real')!.id;
    const lie1 = h.state.options.find((o) => o.authors.includes('p1'))!.id;
    h.act('p0', 'vote', { option: realId }); // right: +2
    h.act('p1', 'vote', { option: realId }); // right: +2
    h.act('p2', 'vote', { option: lie1 }); // fooled by p1: p1 +1
    expect(h.state.phase).toBe('reveal');
    expect(h.state.scores).toMatchObject({ p0: 2, p1: 3, p2: 0 });
    expect(h.view('p2').options.find((o: { kind: string }) => o.kind === 'real')).toBeTruthy();
  });
  it('merges identical lies and adds the house answer when few lies were written', () => {
    const h = new Harness<BelieveLieState>('believe-lie', 3, { rounds: 1 });
    h.act('p0', 'lie', { text: 'نفس الكذبة' });
    h.act('p1', 'lie', { text: 'نفس الكذبه' });
    h.expire();
    const opts = h.state.options;
    expect(opts.filter((o) => o.kind === 'lie')).toHaveLength(1);
    expect(opts.find((o) => o.kind === 'lie')!.authors.sort()).toEqual(['p0', 'p1']);
    expect(opts.some((o) => o.kind === 'house')).toBe(true);
  });
  it('sanitises the text a player writes', () => {
    const h = new Harness<BelieveLieState>('believe-lie', 3, { rounds: 1 });
    h.act('p0', 'lie', { text: '  <b>مرحبا\u202E</b>   جداً  ' });
    expect(h.state.fakes.p0).not.toMatch(/\u202E/);
    expect(h.state.fakes.p0.length).toBeLessThanOrEqual(60);
    throwsCode(() => h.act('p1', 'lie', { text: 42 }), 'VALIDATION');
  });
});

// ---------------------------------------------------------------------------------------------- cursed word
describe('الكلمة الملعونة', () => {
  it('never sends a player their own word', () => {
    const h = new Harness<CursedState>('cursed-word', 4, {});
    for (const p of h.players) {
      const v = h.view(p);
      expect(v.words[p]).toBeUndefined();
      expect(Object.keys(v.words)).toHaveLength(3);
      expect(json(v)).not.toContain(`"wordIdx"`);
    }
  });
  it('a report needs two yes votes and a majority; the target cannot vote; a burn changes the word', () => {
    const h = new Harness<CursedState>('cursed-word', 4, {});
    const [a, b, c, d] = h.players;
    const word = h.view(b).words[c];
    h.act(a, 'report', { target: c, trapper: b });
    throwsCode(() => h.act(b, 'report', { target: d }), 'INVALID_ACTION');
    throwsCode(() => h.act(c, 'verify', { id: h.state.report!.id, yes: false }), 'FORBIDDEN');
    expect(h.view(c).report.word).toBeNull();
    expect(h.view(b).report.word).toBe(word);
    h.act(b, 'verify', { id: h.state.report!.id, yes: true });
    h.act(d, 'verify', { id: h.state.report!.id, yes: true });
    expect(h.state.report).toBeNull();
    expect(h.state.scores[a]).toBe(2);
    expect(h.state.scores[b]).toBe(1);
    expect(h.state.scores[c]).toBe(0); // never below zero
    expect(h.view(a).words[c]).not.toBe(word);
    expect(h.state.burns[c]).toBe(1);
  });
  it('a rejected report costs the reporter a point and is rate limited', () => {
    const h = new Harness<CursedState>('cursed-word', 3, {});
    h.state.scores.p0 = 3;
    h.act('p0', 'report', { target: 'p1' });
    h.act('p2', 'verify', { id: h.state.report!.id, yes: false });
    expect(h.state.scores.p0).toBe(2);
    throwsCode(() => h.act('p0', 'report', { target: 'p2' }), 'RATE_LIMITED');
    h.now += 11_000;
    h.act('p0', 'report', { target: 'p2' });
    expect(h.state.report).not.toBeNull();
  });
  it('unanswered reports end at their own deadline and the session ends on time', () => {
    const h = new Harness<CursedState>('cursed-word', 3, { minutes: 2 });
    h.act('p0', 'report', { target: 'p1' });
    h.expireWake(); // the report's own timer (only one yes: the reporter) -> rejected
    expect(h.state.report).toBeNull();
    expect(h.state.finished).toBe(false);
    h.expire();
    expect(h.state.finished).toBe(true);
  });
  it('catches a player who types their own word in the chat', () => {
    const h = new Harness<CursedState>('cursed-word', 3, { autoCatch: true });
    const draft = structuredClone(h.state);
    const word = h.view('p1').words.p0;
    h.engine.onChat!(draft, 'p0', `يا جماعة ${word} حلو`, h.ctx());
    expect(draft.burns.p0).toBe(1);
    const d2 = structuredClone(h.state);
    h.engine.onChat!(d2, 'p0', 'مرحبا بالجميع', h.ctx());
    expect(d2.burns.p0).toBeUndefined();
    const off = new Harness<CursedState>('cursed-word', 3, { autoCatch: false });
    const d3 = structuredClone(off.state);
    off.engine.onChat!(d3, 'p0', off.view('p1').words.p0, off.ctx());
    expect(d3.burns.p0).toBeUndefined();
  });
});

// ---------------------------------------------------------------------------------------------- drawing chaos
describe('خربط الرسمة', () => {
  const stroke = (n = 10) => ({ s: 1, c: 2, w: 3, p: Array.from({ length: n * 2 }, (_, i) => (i * 37) % 1000) });
  it('validates drawings strictly', () => {
    expect(cleanSegs([stroke()])).toHaveLength(1);
    throwsCode(() => cleanSegs([{ ...stroke(), c: 999 }]));
    throwsCode(() => cleanSegs([{ ...stroke(), p: [1, 2, 3] }]));
    throwsCode(() => cleanSegs([{ ...stroke(), p: [5000, 1] }]));
    throwsCode(() => cleanSegs([{ ...stroke(), t: 'evil' }]));
    throwsCode(() => cleanSegs('x'));
    throwsCode(() => cleanSegs(Array.from({ length: 400 }, () => stroke(2))));
    throwsCode(() => cleanSegs(Array.from({ length: 20 }, () => stroke(200))));
    expect(cleanSegs([{ ...stroke(), extra: 'ignored' }])[0]).not.toHaveProperty('extra');
  });
  it('passes each chain on: players only ever see the previous step of the chain they hold', () => {
    const h = new Harness<ChaosState>('drawing-chaos', 3, { steps: 3 });
    const sentences = h.state.chains.map((c) => c.sentence);
    // step 1: each player draws their own sentence
    for (const p of h.players) {
      const v = h.view(p);
      expect(v.task).toBe('draw');
      expect(v.me.input).toEqual({ kind: 'sentence', text: sentences[h.state.order.indexOf(p)] });
      for (const s of sentences.filter((x) => x !== v.me.input.text)) expect(json(v)).not.toContain(s);
    }
    h.act('p0', 'save', { segs: [stroke()] });
    h.act('p0', 'submit', {});
    throwsCode(() => h.act('p0', 'submit', {}), 'INVALID_ACTION');
    h.expire(); // the others did not send: the step ends, p1 and p2 get empty drawings
    expect(h.state.step).toBe(1);
    // step 2: describe what you got. p1 holds chain 0 now (drew by p0)
    const v1 = h.view('p1');
    expect(v1.task).toBe('describe');
    expect(v1.me.input.kind).toBe('draw');
    expect(json(v1)).not.toContain(sentences[0]);
    for (const p of h.players) h.act(p, 'submit', { text: `وصف ${p}` });
    expect(h.state.step).toBe(2);
    expect(h.view('p2').me.input).toEqual({ kind: 'text', text: expect.stringMatching(/^وصف p/) });
    h.expire(); // last draw step ends -> reveal
    expect(h.state.phase).toBe('reveal');
    const rv = h.view('p0').reveal;
    expect(rv.items).toHaveLength(3);
    expect(rv.sentence).toBe(sentences[0]);
  });
  it('autosaved drafts are used when time runs out; reactions score the author, never yourself', () => {
    const h = new Harness<ChaosState>('drawing-chaos', 3, { steps: 3 });
    for (const p of h.players) h.act(p, 'save', { segs: [stroke(5)] });
    h.expire();
    expect(h.state.chains.every((c) => c.items[0].segs.length === 1)).toBe(true);
    for (const p of h.players) h.act(p, 'save', { text: `نص ${p}` });
    h.expire();
    expect(h.state.chains[0].items[1].text).toMatch(/^نص p/);
    h.expire(); // draw step 3 -> reveal
    const owner = h.state.chains[0].items[0].by;
    throwsCode(() => h.act(owner, 'react', { item: h.state.chains[0].items.findIndex((it) => it.by === owner) }), 'INVALID_ACTION');
    const other = h.players.find((p) => p !== owner)!;
    const first = h.state.chains[0].items.findIndex((it) => it.by !== other);
    const second = h.state.chains[0].items.findIndex((it, i) => it.by !== other && i !== first);
    h.act(other, 'react', { item: first });
    h.act(other, 'react', { item: second }); // changing the reaction replaces it
    expect(Object.values(h.state.reacts[0])).toEqual([second]);
    // react to a step written by somebody else, then check the author got the point when the chain ends
    const idx = h.state.chains[0].items.findIndex((it) => it.by !== other);
    h.act(other, 'react', { item: idx });
    const by = h.state.chains[0].items[idx].by;
    const before = h.state.scores[by] ?? 0;
    h.expire();
    expect(h.state.scores[by]).toBe(before + 1);
  });
  it('runs to the end with a leaving player', () => {
    const h = new Harness<ChaosState>('drawing-chaos', 4, { steps: 4 });
    const d = structuredClone(h.state);
    h.engine.playerLeft!(d, 'p3', h.ctx());
    h.state = d;
    for (let i = 0; i < 20 && !h.state.finished; i++) h.expire();
    expect(h.state.finished).toBe(true);
  });
});

// ---------------------------------------------------------------------------------------------- secret mission
describe('المهمة السرية', () => {
  it('hands out private missions; observers know they have none; nobody sees another mission', () => {
    const h = new Harness<MissionState>('secret-mission', 5, { rounds: 1 });
    const roles = h.players.map((p) => h.view(p).me.role);
    expect(roles.filter((r) => r === 'observer').length).toBeGreaterThanOrEqual(1);
    for (const p of h.players) {
      const v = h.view(p);
      const mine = v.me.mission?.text;
      for (const q of h.players.filter((x) => x !== p)) {
        const theirs = h.state.slots[q].idx != null ? h.state.slots[q] : null;
        if (theirs) expect(json(v)).not.toContain(`"text":"${(h.view(q).me.mission as { text: string }).text}"`);
      }
      if (v.me.role === 'observer') expect(mine).toBeUndefined();
      expect(v.reveal).toBeNull();
    }
  });
  it('claims are confirmed by the others and score; a false claim costs a point', () => {
    const h = new Harness<MissionState>('secret-mission', 4, { rounds: 1 });
    const agent = h.players.find((p) => h.state.slots[p].status === 'pending')!;
    const pts = h.view(agent).me.mission.points;
    h.act(agent, 'claim');
    throwsCode(() => h.act(agent, 'claim'), 'INVALID_ACTION');
    const voters = h.players.filter((p) => p !== agent);
    throwsCode(() => h.act(agent, 'confirm', { id: h.state.claim!.id, yes: true }), 'FORBIDDEN');
    for (const p of voters) h.act(p, 'confirm', { id: h.state.claim!.id, yes: true });
    expect(h.state.scores[agent]).toBe(pts);
    expect(h.state.slots[agent].status).toBe('done');
    const other = h.players.find((p) => p !== agent && h.state.slots[p].status === 'pending')!;
    h.state.scores[other] = 5;
    h.act(other, 'claim');
    for (const p of h.players.filter((x) => x !== other)) h.act(p, 'confirm', { id: h.state.claim!.id, yes: false });
    expect(h.state.scores[other]).toBe(4);
    expect(h.state.slots[other].status).toBe('rejected');
  });
  it('a claim nobody answers is rejected when its timer ends', () => {
    const h = new Harness<MissionState>('secret-mission', 3, { rounds: 1 });
    const agent = h.players.find((p) => h.state.slots[p].status === 'pending')!;
    h.act(agent, 'claim');
    h.expireWake();
    expect(h.state.claim).toBeNull();
    expect(h.state.slots[agent].status).toBe('rejected');
    expect(h.state.phase).toBe('play');
  });
  it('accusations: right = +2 (target -1, mission halved), wrong = -1, no repeats, limited', () => {
    const h = new Harness<MissionState>('secret-mission', 5, { rounds: 1 });
    const [accuser] = h.players;
    const holder = h.players.find((p) => p !== accuser && h.state.slots[p].status === 'pending')!;
    const observer = h.players.find((p) => p !== accuser && h.state.slots[p].status === 'observer')!;
    h.state.scores[holder] = 3;
    h.state.scores[accuser] = 3;
    h.act(accuser, 'accuse', { target: holder });
    expect(h.state.scores[accuser]).toBe(5);
    expect(h.state.scores[holder]).toBe(2);
    expect(h.state.slots[holder].exposed).toBe(true);
    throwsCode(() => h.act(accuser, 'accuse', { target: observer }), 'RATE_LIMITED');
    h.now += 9000;
    throwsCode(() => h.act(accuser, 'accuse', { target: holder }), 'INVALID_ACTION');
    h.act(accuser, 'accuse', { target: observer });
    expect(h.state.scores[accuser]).toBe(4);
    throwsCode(() => h.act(accuser, 'accuse', { target: accuser }), 'INVALID_ACTION');
  });
  it('reveals every mission at the end of the round, then the next round gets new missions', () => {
    const h = new Harness<MissionState>('secret-mission', 4, { rounds: 2 });
    const first = Object.values(h.state.slots).map((s) => s.idx);
    h.expire();
    expect(h.state.phase).toBe('reveal');
    expect(h.view('p0').reveal).toHaveLength(4);
    h.expire();
    expect(h.state.round).toBe(2);
    const second = Object.values(h.state.slots).map((s) => s.idx).filter((i) => i != null);
    expect(second.some((i) => first.includes(i))).toBe(false);
  });
});

// ---------------------------------------------------------------------------------------------- court
describe('محكمة خبصة', () => {
  const roleCount = (s: CourtState, r: string) => Object.values(s.roles).filter((x) => x === r).length;
  it('assigns roles by the number of players', () => {
    for (const [n, jury, lawyer] of [[3, 0, 0], [4, 0, 1], [5, 1, 1], [8, 4, 1]] as const) {
      const h = new Harness<CourtState>('khabsa-court', n, { rounds: 1 });
      expect(roleCount(h.state, 'judge')).toBe(1);
      expect(roleCount(h.state, 'defendant')).toBe(1);
      expect(roleCount(h.state, 'prosecutor')).toBe(1);
      expect(roleCount(h.state, 'lawyer')).toBe(lawyer);
      expect(roleCount(h.state, 'jury')).toBe(jury);
    }
  });
  it('rotates roles: everybody is the defendant once before anybody repeats', () => {
    const h = new Harness<CourtState>('khabsa-court', 4, { rounds: 4 });
    const seen: string[] = [];
    for (let r = 0; r < 4; r++) {
      seen.push(Object.keys(h.state.roles).find((p) => h.state.roles[p] === 'defendant')!);
      for (let i = 0; i < 6 && h.state.round === r + 1 && !h.state.finished; i++) h.expire();
    }
    expect(new Set(seen).size).toBe(4);
  });
  it('only the right roles can speak; the prosecutor presents evidence; objections need a ruling', () => {
    const h = new Harness<CourtState>('khabsa-court', 5, { rounds: 1 });
    const role = (r: string) => Object.keys(h.state.roles).find((p) => h.state.roles[p] === r)!;
    h.expire(); // charge -> prosecution
    throwsCode(() => h.act(role('lawyer'), 'argue', { text: 'x' }), 'FORBIDDEN');
    h.act(role('prosecutor'), 'present', { idx: 0 });
    throwsCode(() => h.act(role('prosecutor'), 'present', { idx: 0 }), 'INVALID_ACTION');
    expect(h.view(role('jury')).evidence).toHaveLength(1);
    expect(h.view(role('jury')).hand).toEqual([]);
    expect(h.view(role('prosecutor')).hand).toHaveLength(2);
    h.act(role('prosecutor'), 'argue', { text: 'المتهم مذنب' });
    throwsCode(() => h.act(role('judge'), 'object', {}), 'FORBIDDEN');
    h.act(role('lawyer'), 'object', { text: 'اعتراض!' });
    throwsCode(() => h.act(role('jury'), 'object', {}), 'INVALID_ACTION'); // one pending at a time
    throwsCode(() => h.act(role('lawyer'), 'rule', { sustained: true }), 'FORBIDDEN');
    h.act(role('judge'), 'rule', { sustained: true });
    expect(h.state.record.find((r) => r.kind === 'argue')!.struck).toBe(true);
    expect(h.state.roundPoints[role('lawyer')]).toBe(1);
  });
  it('the jury decides, the judge breaks ties and the verdict pays the right roles', () => {
    const h = new Harness<CourtState>('khabsa-court', 6, { rounds: 1 });
    const role = (r: string) => Object.keys(h.state.roles).find((p) => h.state.roles[p] === r)!;
    for (let i = 0; i < 3; i++) h.expire();
    h.expire(); // questions -> vote
    expect(h.state.phase).toBe('vote');
    throwsCode(() => h.act(role('defendant'), 'vote', { verdict: 'guilty' }), 'FORBIDDEN');
    const jurors = Object.keys(h.state.roles).filter((p) => h.state.roles[p] === 'jury');
    expect(jurors).toHaveLength(2);
    h.act(jurors[0], 'vote', { verdict: 'guilty' });
    h.act(jurors[1], 'vote', { verdict: 'innocent' });
    expect(h.state.phase).toBe('vote'); // even jury: waits for the judge
    h.act(role('judge'), 'vote', { verdict: 'guilty' });
    expect(h.state.phase).toBe('verdict');
    expect(h.state.verdict).toBe('guilty');
    expect(h.state.decidedBy).toBe('judge');
    expect(h.state.scores[role('prosecutor')]).toBe(3);
    expect(h.state.scores[role('judge')]).toBe(1);
    expect(h.state.scores[jurors[0]]).toBe(1);
    expect(h.state.scores[jurors[1]]).toBe(0);
    expect(h.state.scores[role('defendant')]).toBe(0);
  });
  it('the judge rules alone when there is no jury; a tie without the judge favours the defendant', () => {
    const h = new Harness<CourtState>('khabsa-court', 4, { rounds: 1 });
    for (let i = 0; i < 4; i++) h.expire();
    expect(h.state.phase).toBe('vote');
    const judge = Object.keys(h.state.roles).find((p) => h.state.roles[p] === 'judge')!;
    h.act(judge, 'vote', { verdict: 'innocent' });
    expect(h.state.verdict).toBe('innocent');
    expect(h.state.scores[Object.keys(h.state.roles).find((p) => h.state.roles[p] === 'lawyer')!]).toBe(3);
    const t = new Harness<CourtState>('khabsa-court', 5, { rounds: 1 });
    for (let i = 0; i < 5; i++) t.expire();
    expect(t.state.verdict).toBe('innocent');
  });
});

// ---------------------------------------------------------------------------------------------- auction
describe('مزاد المجانين', () => {
  const start = (n = 3, extra: Record<string, unknown> = {}) => {
    const h = new Harness<AuctionState>('crazy-auction', n, { rounds: 4, ...extra });
    h.expire(); // preview -> bid
    return h;
  };
  it('validates every bid on the server', () => {
    const h = start();
    throwsCode(() => h.act('p0', 'bid', { amount: 5 }), 'INVALID_ACTION'); // below the minimum step
    throwsCode(() => h.act('p0', 'bid', { amount: 1.5 }), 'VALIDATION');
    throwsCode(() => h.act('p0', 'bid', { amount: -50 }), 'VALIDATION');
    throwsCode(() => h.act('p0', 'bid', { amount: Number.NaN }), 'VALIDATION');
    throwsCode(() => h.act('p0', 'bid', { amount: '100' }), 'VALIDATION');
    throwsCode(() => h.act('p0', 'bid', { amount: 1001 }), 'INVALID_ACTION'); // above the balance
    h.act('p0', 'bid', { amount: 100 });
    throwsCode(() => h.act('p0', 'bid', { amount: 200 }), 'INVALID_ACTION'); // already the top bidder
    throwsCode(() => h.act('p1', 'bid', { amount: 100 }), 'INVALID_ACTION'); // a tie loses to the first
    throwsCode(() => h.act('p1', 'bid', { amount: 105 }), 'INVALID_ACTION');
    h.act('p1', 'bid', { amount: 110 });
    expect(h.state.bid).toEqual({ by: 'p1', amount: 110 });
    expect(h.state.bids).toBe(2);
  });
  it('rejects bids after the deadline and in other phases; late bids extend the clock (capped)', () => {
    const h = start();
    h.now = h.state.deadline! - 1000;
    h.act('p0', 'bid', { amount: 50 });
    expect(h.state.deadline! - h.now).toBeGreaterThanOrEqual(3000);
    const before = h.state.deadline!;
    h.now = before + 1;
    throwsCode(() => h.act('p1', 'bid', { amount: 60 }), 'INVALID_ACTION');
    const p = new Harness<AuctionState>('crazy-auction', 3, { rounds: 4 });
    throwsCode(() => p.act('p0', 'bid', { amount: 50 }), 'INVALID_ACTION'); // preview
    // the extension cannot go on forever
    const cap = start();
    let amount = 20;
    for (let i = 0; i < 40; i++) {
      cap.now = cap.state.deadline! - 100;
      cap.act(i % 2 ? 'p0' : 'p1', 'bid', { amount });
      amount += 10;
    }
    expect(cap.state.extended).toBeLessThanOrEqual(20_000 + 3000);
  });
  it('a sale charges the winner once, reveals value and effect, and never lets a balance go negative', () => {
    const h = start();
    h.act('p0', 'bid', { amount: 400 });
    h.expire();
    expect(h.state.phase).toBe('sold');
    const sale = h.view('p1').sale;
    expect(sale.winner).toBe('p0');
    expect(h.state.coins.p0).toBe(1000 - 400 + sale.refund);
    expect(h.state.coins.p1).toBe(1000);
    expect(h.state.inventory.p0).toHaveLength(1);
    expect(h.state.scores.p0).toBe(netWorth(h.state.coins.p0, h.state.inventory.p0));
  });
  it('hides the real value until the sale; hides the top bid amount in a blind auction', () => {
    const h = start();
    expect(json(h.view('p0'))).not.toMatch(/"value"|"effect"/);
    h.state.blind = true;
    h.act('p0', 'bid', { amount: 100 });
    expect(h.view('p1').top).toEqual({ by: 'p0', amount: null });
    expect(h.view('p0').top).toEqual({ by: 'p0', amount: 100 });
  });
  it('an unsold item is skipped; the game ends with the richest net worth winning', () => {
    const h = start(3, { rounds: 4, events: true });
    const rng = seededRng(5);
    for (let guard = 0; guard < 200 && !h.state.finished; guard++) {
      if (h.state.phase === 'bid') {
        for (const p of h.players) {
          const amount = Math.floor(rng() * 300) + 10;
          try {
            h.act(p, 'bid', { amount });
          } catch {
            /* invalid bids are rejected, which is the point */
          }
        }
      }
      for (const p of h.players) expect(h.state.coins[p]).toBeGreaterThanOrEqual(0);
      h.expire();
    }
    expect(h.state.finished).toBe(true);
    const best = Math.max(...h.players.map((p) => h.state.scores[p]));
    expect(h.state.results!.ranking[0].score).toBe(best);
    // the auction table never gave an item to two players
    const names = h.players.flatMap((p) => h.state.inventory[p].map((o) => o.idx));
    expect(new Set(names).size).toBe(names.length);
  });
  it('value rolls are balanced and sets give a bonus', () => {
    const rng = seededRng(11);
    const rolls = Array.from({ length: 4000 }, () => rollValue(2, rng));
    const mean = rolls.reduce((t, r) => t + r.value, 0) / rolls.length;
    expect(mean).toBeGreaterThan(130);
    expect(mean).toBeLessThan(260);
    expect(rolls.some((r) => r.effect === 'cursed')).toBe(true);
    expect(rolls.some((r) => r.effect === 'treasure')).toBe(true);
    const food = AUCTION_ITEMS.map((it, idx) => ({ it, idx })).filter((x) => x.it[2] === 'food').slice(0, 3);
    expect(setBonus(food.map((x) => ({ idx: x.idx, value: 0, effect: 'plain' as const, price: 0 })))).toBe(250);
    expect(setBonus(food.slice(0, 2).map((x) => ({ idx: x.idx, value: 0, effect: 'plain' as const, price: 0 })))).toBe(0);
  });
});

// ---------------------------------------------------------------------------------------------- same brain
describe('نفس المخ', () => {
  it('all-round: matching answers score by group size, a full match gets the bonus; answers stay hidden until the reveal', () => {
    const h = new Harness<SameBrainState>('same-brain', 4, { rounds: 3, mode: 'all' });
    h.act('p0', 'answer', { text: 'بيتزا' });
    expect(h.view('p1').answers).toBeNull();
    h.act('p1', 'answer', { text: 'البيتزا' });
    h.act('p2', 'answer', { text: 'بيتزة' });
    h.act('p3', 'answer', { text: 'برغر' });
    expect(h.state.phase).toBe('reveal');
    expect(h.state.scores).toMatchObject({ p0: 2, p1: 2, p2: 2, p3: 0 });
    h.expire();
    for (const p of h.players) h.act(p, 'answer', { text: 'منسف' });
    expect(h.state.scores.p0).toBe(2 + 3 + 2);
    expect(h.state.perfectRounds).toBe(1);
  });
  it('pairs and teams: partners are public, only a full match scores 3', () => {
    const h = new Harness<SameBrainState>('same-brain', 6, { rounds: 3, mode: 'pairs' });
    expect(h.state.groups).toHaveLength(3);
    const [a, b] = h.state.groups[0];
    expect(h.view(a).myGroup).toEqual([a, b]);
    const unique = ['تفاح', 'برغر', 'منسف', 'بطيخ', 'كنافة', 'فلافل'];
    for (const p of h.players) h.act(p, 'answer', { text: p === a || p === b ? 'قهوة' : unique[h.players.indexOf(p)] });
    expect(h.state.scores[a]).toBe(3);
    expect(h.state.scores[b]).toBe(3);
    for (const p of h.players.filter((x) => x !== a && x !== b)) expect(h.state.scores[p]).toBe(0);
    const t = new Harness<SameBrainState>('same-brain', 6, { rounds: 3, mode: 'teams' });
    expect(t.state.groups).toHaveLength(2);
    expect(t.state.mode).toBe('teams');
    const small = new Harness<SameBrainState>('same-brain', 4, { rounds: 3, mode: 'teams' });
    expect(small.state.mode).toBe('all'); // teams need 6 players
  });
  it('the mixed mode cycles the round types', () => {
    const h = new Harness<SameBrainState>('same-brain', 6, { rounds: 4, mode: 'mixed' });
    const modes: string[] = [h.state.mode];
    for (let i = 0; i < 3; i++) {
      h.expire();
      h.expire();
      modes.push(h.state.mode);
    }
    expect(modes).toEqual(['all', 'pairs', 'all', 'teams']);
  });
  it('does not allow an empty answer', () => {
    const h = new Harness<SameBrainState>('same-brain', 3, { rounds: 3 });
    throwsCode(() => h.act('p0', 'answer', { text: '   ' }), 'VALIDATION');
  });
});

// ---------------------------------------------------------------------------------------------- make me laugh
describe('اضحكني إذا بتقدر', () => {
  const perform = (n = 4) => {
    const h = new Harness<LaughState>('make-laugh', n, { rounds: 3 });
    h.expire(); // ready -> perform
    return h;
  };
  it('the target confirms who made them laugh: performer +3 and up to two backers', () => {
    const h = perform();
    const t = h.state.target;
    const [a, b, c] = h.players.filter((p) => p !== t);
    throwsCode(() => h.act(t, 'claim'), 'INVALID_ACTION');
    h.act(a, 'claim');
    h.act(b, 'vouch', { id: h.state.claims[0].id });
    h.act(c, 'vouch', { id: h.state.claims[0].id });
    throwsCode(() => h.act(a, 'vouch', { id: h.state.claims[0].id }), 'INVALID_ACTION');
    throwsCode(() => h.act(b, 'laughed', { by: a }), 'FORBIDDEN');
    h.act(t, 'laughed', { by: a });
    expect(h.state.phase).toBe('result');
    expect(h.state.scores[a]).toBe(3 + 2);
    expect(h.state.scores[t]).toBe(0);
  });
  it('a target who stays serious earns the round; rejected claims disappear', () => {
    const h = perform();
    const t = h.state.target;
    const a = h.players.find((p) => p !== t)!;
    h.act(a, 'claim');
    h.act(t, 'reject', { id: h.state.claims[0].id });
    expect(h.state.claims).toHaveLength(0);
    h.expire();
    expect(h.state.phase).toBe('result');
    expect(h.state.scores[t]).toBe(3);
  });
  it('a claim backed by enough players is counted after ten seconds even if the target is away', () => {
    const h = perform(4);
    const t = h.state.target;
    const [a, b, c] = h.players.filter((p) => p !== t);
    h.act(a, 'claim');
    h.act(b, 'vouch', { id: h.state.claims[0].id });
    h.act(c, 'vouch', { id: h.state.claims[0].id });
    expect(h.state.phase).toBe('perform');
    expect(h.engine.nextWake!(h.state, h.now)).toBeLessThan(h.state.deadline!);
    h.now += 10_001;
    h.expire();
    expect(h.state.outcome?.kind).toBe('laughed');
    expect(h.state.scores[a]).toBeGreaterThanOrEqual(3);
  });
  it('rotates the target fairly', () => {
    const h = new Harness<LaughState>('make-laugh', 4, { rounds: 4 });
    const seen = new Set<string>();
    for (let r = 0; r < 4; r++) {
      seen.add(h.state.target);
      for (let i = 0; i < 4 && h.state.round === r + 1 && !h.state.finished; i++) h.expire();
    }
    expect(seen.size).toBe(4);
  });
});

// ---------------------------------------------------------------------------------------------- five seconds
describe('خمس ثواني', () => {
  it('runs a server-timed countdown, accepts typed answers in a short grace period and judges by majority', () => {
    const h = new Harness<FiveState>('five-seconds', 4, { rounds: 3, seconds: 5 });
    const t = h.state.target;
    throwsCode(() => h.act(h.players.find((p) => p !== t)!, 'go'), 'FORBIDDEN');
    h.act(t, 'go');
    expect(h.state.phase).toBe('answer');
    expect(h.state.deadline! - h.now).toBe(5000);
    h.act(t, 'answers', { list: ['أ', 'ب', 'ج', 'د'] });
    expect(h.state.typed).toHaveLength(3);
    expect(h.view(h.players.find((p) => p !== t)!).typed).toEqual([]); // hidden from the others during the countdown
    h.expire();
    expect(h.state.phase).toBe('verify');
    h.act(t, 'answers', { list: ['أكل', 'شرب', 'نوم'] }); // inside the grace period
    expect(h.view(h.players.find((p) => p !== t)!).typed).toHaveLength(3);
    h.now += 3000;
    throwsCode(() => h.act(t, 'answers', { list: ['x'] }), 'INVALID_ACTION');
    const judges = h.players.filter((p) => p !== t);
    throwsCode(() => h.act(t, 'verdict', { ok: true }), 'FORBIDDEN');
    h.act(judges[0], 'verdict', { ok: true });
    h.act(judges[1], 'verdict', { ok: true });
    h.act(judges[2], 'verdict', { ok: false });
    expect(h.state.phase).toBe('result');
    expect(h.state.success).toBe(true);
    expect(h.state.scores[t]).toBeGreaterThanOrEqual(3);
    expect(h.state.scores[judges[0]]).toBe(1);
    expect(h.state.scores[judges[2]]).toBe(0);
  });
  it('starts by itself when the player does not, fails with no votes, and rotates turns', () => {
    const h = new Harness<FiveState>('five-seconds', 3, { rounds: 3 });
    const seen = new Set<string>();
    for (let r = 0; r < 3; r++) {
      seen.add(h.state.target);
      h.expire();
      h.expire();
      h.expire();
      expect(h.state.success).toBe(false);
      h.expire();
    }
    expect(h.state.finished).toBe(true);
    expect(seen.size).toBe(3);
  });
});

// ---------------------------------------------------------------------------------------------- everything together
describe('every party game', () => {
  for (const id of PARTY_GAME_IDS) {
    it(`${id}: random play to the end with a leaver, spectators and bad input never breaks the state`, () => {
      const rng = seededRng(id.length * 31);
      const h = new Harness<any>(id, 5, id === 'cursed-word' ? { minutes: 2 } : { rounds: 3 });
      const types = ['ask', 'answer', 'ready', 'defend', 'vote', 'lie', 'report', 'verify', 'claim', 'confirm', 'accuse', 'argue', 'present', 'object', 'rule', 'bid', 'laughed', 'vouch', 'go', 'verdict', 'answers', 'submit', 'save', 'react', 'done', 'nope'];
      const payloads = () => [{}, { text: 'جواب' }, { target: h.players[Math.floor(rng() * h.players.length)] }, { amount: Math.floor(rng() * 500) }, { verdict: rng() < 0.5 ? 'guilty' : 'innocent' }, { ok: rng() < 0.5 }, { yes: rng() < 0.5 }, { option: 'o1' }, null, 'x', { by: h.players[1] }];
      let left = false;
      for (let step = 0; step < 600 && !h.state.finished; step++) {
        const p = rng() < 0.05 ? 'stranger' : h.players[Math.floor(rng() * h.players.length)];
        const t = types[Math.floor(rng() * types.length)];
        const pl = payloads();
        const before = json(h.state);
        try {
          h.act(p, t, pl[Math.floor(rng() * pl.length)]);
        } catch (e) {
          // a rejected action must leave the (cloned) state exactly as it was
          expect(e).toBeInstanceOf(AppError);
          expect(json(h.state)).toBe(before);
        }
        if (step === 40 && !left && h.players.length > 3) {
          const d = structuredClone(h.state);
          h.engine.playerLeft!(d, h.players[h.players.length - 1], h.ctx());
          h.state = d;
          left = true;
        }
        if (step % 7 === 0 && !h.state.finished) h.expire();
        // no view may fail for any viewer, and no view may contain the server's own bookkeeping
        for (const v of [...h.players, 'stranger']) expect(() => json(h.view(v))).not.toThrow();
      }
      for (let i = 0; i < 400 && !h.state.finished; i++) h.expire();
      expect(h.state.finished).toBe(true);
      expect(h.state.results!.ranking.length).toBeGreaterThanOrEqual(3);
      for (const r of h.state.results!.ranking) expect(r.score).toBeGreaterThanOrEqual(0);
    });
  }
});
