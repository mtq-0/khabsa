import { describe, expect, it } from 'vitest';
import { Harness } from './helpers/engine.ts';
import { CURSED_WORDS } from '../src/server/games/party/content/cursedWords.ts';
import type { CursedState } from '../src/server/games/party/cursedWord.ts';
import type { DrawGuessState } from '../src/server/games/drawGuess.ts';
import type { TabooState } from '../src/server/games/taboo.ts';
import type { SpeedQuizState } from '../src/server/games/speedQuiz.ts';
import type { OutsiderState } from '../src/server/games/outsider.ts';
import { finish } from '../src/server/games/common.ts';

/** Regressions for the bugs found in the quality audit (one test per bug). */
const leave = <S extends object>(h: Harness<S & never>, pid: string) => {
  const draft = structuredClone(h.state);
  h.engine.playerLeft!(draft, pid, h.ctx());
  h.state = draft;
};

describe('audit: game fixes', () => {
  it('cursed-word: a rejected report does not show the target their own live word', () => {
    const h = new Harness<CursedState>('cursed-word', 3);
    const [a, b, c] = h.players;
    const word = CURSED_WORDS[h.state.wordIdx[b]][0];
    h.act(a, 'report', { target: b });
    h.act(c, 'verify', { id: h.state.report!.id, yes: false });
    expect(h.state.log.at(-1)).toMatchObject({ kind: 'reject', target: b });
    expect(JSON.stringify(h.view(b).log)).not.toContain(word);
    // the others still see it in the log
    expect(JSON.stringify(h.view(a).log)).toContain(word);
  });

  it('draw-guess: when the drawer leaves, every remaining player still gets their turn', () => {
    const h = new Harness<DrawGuessState>('draw-guess', 3, { rounds: 1 });
    const order = [...h.state.order];
    const drew = new Set<string>([h.state.drawer!]);
    h.expire(); // choose → draw
    h.expire(); // draw → turnEnd
    h.expire(); // next turn (2nd drawer)
    expect(h.state.drawer).toBe(order[1]);
    drew.add(order[1]);
    leave(h as never, order[1]); // the current drawer leaves
    for (let i = 0; i < 12 && !h.state.finished; i++) {
      if (h.state.drawer) drew.add(h.state.drawer);
      h.expire();
    }
    expect(h.state.finished).toBe(true);
    expect(drew.has(order[2])).toBe(true);
  });

  it('taboo: a player who left is not listed among the winners', () => {
    const h = new Harness<TabooState>('taboo', 6, { rounds: 1 });
    const team0 = h.players.filter((p) => h.state.teams[p] === 0);
    h.state.teamScores = [10, 0];
    leave(h as never, team0.find((p) => p !== h.state.explainer)!);
    for (let i = 0; i < 40 && !h.state.finished; i++) h.expire();
    expect(h.state.finished).toBe(true);
    for (const w of h.state.results!.winners) expect(h.state.players).toContain(w);
  });

  it('taboo: cards marked correct back-to-back without a pause do not score', () => {
    const h = new Harness<TabooState>('taboo', 4, { rounds: 1 });
    h.act(h.state.explainer!, 'start');
    h.act(h.state.explainer!, 'correct', { card: h.state.cardIndex });
    expect(() => h.act(h.state.explainer!, 'correct', { card: h.state.cardIndex })).toThrow();
    h.now += 1500;
    h.act(h.state.explainer!, 'correct', { card: h.state.cardIndex });
  });

  it('speed-quiz: a player who answered first and then left does not take the first-correct bonus; late answers are refused', () => {
    const h = new Harness<SpeedQuizState>('speed-quiz', 3, { rounds: 1 });
    h.expire(); // countdown → question
    const q = h.state.questions[h.state.round - 1];
    const [a, b, c] = h.players;
    h.act(a, 'answer', { choice: q.correct });
    h.now += 1000;
    h.act(b, 'answer', { choice: q.correct });
    leave(h as never, a);
    h.act(c, 'answer', { choice: (q.correct + 1) % q.options.length });
    expect(h.state.firstCorrect).toBe(b);
    // a fresh game: an answer after the deadline is refused even before the timer fires
    const h2 = new Harness<SpeedQuizState>('speed-quiz', 2, { rounds: 1 });
    h2.expire();
    h2.now = h2.state.deadline! + 1;
    expect(() => h2.act(h2.players[0], 'answer', { choice: 0 })).toThrow();
  });

  it('outsider-word with two outsiders: the guess closes when one outsider left and the other guessed', () => {
    const h = new Harness<OutsiderState>('outsider-word', 6, { rounds: 1, outsiders: 2 });
    expect(h.state.outsiders.length).toBe(2);
    const [o1, o2] = h.state.outsiders;
    h.state.phase = 'guess';
    h.state.guesses = {};
    leave(h as never, o1);
    h.act(o2, 'guess', { choice: h.state.secret!.guessOptions[0] });
    expect(h.state.phase).not.toBe('guess');
  });

  it('awards never name a player who already left', () => {
    const s = { players: ['a', 'b'], scores: { a: 1, b: 2 } } as never as Parameters<typeof finish>[0];
    finish(s, { now: 0, rng: Math.random }, { ranking: [], winners: [], awards: [{ playerId: 'gone', title: 'x', emoji: 'y' }, { playerId: 'a', title: 'z', emoji: 'w' }] } as never);
    expect(s.results!.awards!.map((a) => a.playerId)).toEqual(['a']);
  });
});
