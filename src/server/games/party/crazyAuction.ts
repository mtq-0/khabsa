/**
 * مزاد المجانين — a timed English auction with fictional coins (no real money, nothing to buy).
 * Flow per item: preview → bid → sold (→ event). The server alone decides bids, balances and values.
 * Secrets: an item's real value and effect are rolled by the server and only revealed after the sale.
 */
import { AppError } from '../../../shared/errors.ts';
import { baseState, baseView, finish, rankingFromScores, requirePhase, setPhase } from '../common.ts';
import type { BaseState, EngineCtx, GameEngine } from '../types.ts';
import { AUCTION_GROUPS, AUCTION_ITEMS, type AuctionGroup } from './content/auctionItems.ts';
import { inPlay, pickFresh } from './kit.ts';

type Effect = 'treasure' | 'plain' | 'dud' | 'cursed' | 'refund';
interface Owned {
  idx: number;
  value: number;
  effect: Effect;
  price: number;
}
interface Bid {
  by: string;
  amount: number;
}

export interface AuctionState extends BaseState {
  settings: { bidSeconds: number; events: boolean; budget: number };
  itemIdx: number[];
  coins: Record<string, number>;
  inventory: Record<string, Owned[]>;
  bid: Bid | null;
  bids: number;
  extended: number;
  blind: boolean;
  lastSale: null | { idx: number; winner: string | null; price: number; value: number; effect: Effect; refund: number; bonus: number };
  event: null | { kind: 'tax' | 'gift' | 'blind'; text: string; from?: string; to?: string; amount?: number };
  history: { idx: number; winner: string | null; price: number; value: number; effect: Effect }[];
}

const MIN_STEP = 10;
const PREVIEW_SECONDS = 4;
const SOLD_SECONDS = 8;
const EVENT_SECONDS = 6;
const SNIPE_WINDOW_MS = 3000;
const MAX_EXTENSION_MS = 20_000;
const SET_SIZE = 3;
const SET_BONUS = 250;
export const BASE_VALUE = { 1: 100, 2: 200, 3: 350 } as const;
export const MAX_BID = 100_000;

const key = (i: readonly unknown[]) => String(i[0]);

/** Sum of set bonuses: every full group of three items of the same set is worth extra. */
export function setBonus(inv: Owned[]): number {
  const counts: Partial<Record<AuctionGroup, number>> = {};
  for (const o of inv) {
    const g = AUCTION_ITEMS[o.idx][2];
    counts[g] = (counts[g] ?? 0) + 1;
  }
  return Object.values(counts).reduce((t, c) => t + Math.floor((c ?? 0) / SET_SIZE) * SET_BONUS, 0);
}

export function netWorth(coins: number, inv: Owned[]): number {
  return Math.round(inv.reduce((t, o) => t + o.value, 0) + setBonus(inv) + coins / 2);
}

/** The hidden value of an item: rarity sets the scale, a roll decides whether it is a treasure or a dud. */
export function rollValue(rarity: 1 | 2 | 3, rng: () => number): { effect: Effect; value: number } {
  const base = BASE_VALUE[rarity];
  const r = rng();
  const jitter = 0.8 + rng() * 0.4;
  if (r < 0.2) return { effect: 'treasure', value: Math.round(base * 2.2 * jitter) };
  if (r < 0.7) return { effect: 'plain', value: Math.round(base * jitter) };
  if (r < 0.85) return { effect: 'dud', value: Math.round(base * 0.3 * jitter) };
  if (r < 0.93) return { effect: 'cursed', value: -Math.round(base * 0.5 * jitter) };
  return { effect: 'refund', value: Math.round(base * 0.4 * jitter) };
}

export function createCrazyAuctionEngine(): GameEngine<AuctionState> {
  const worth = (s: AuctionState, p: string) => netWorth(s.coins[p] ?? 0, s.inventory[p] ?? []);
  const syncScores = (s: AuctionState) => {
    for (const p of s.players) s.scores[p] = Math.max(0, worth(s, p));
  };

  function startItem(s: AuctionState, ctx: EngineCtx) {
    s.round += 1;
    s.bid = null;
    s.bids = 0;
    s.extended = 0;
    s.lastSale = null;
    setPhase(s, 'preview', ctx, PREVIEW_SECONDS);
  }

  function startBidding(s: AuctionState, ctx: EngineCtx) {
    setPhase(s, 'bid', ctx, s.settings.bidSeconds);
  }

  function sell(s: AuctionState, ctx: EngineCtx) {
    const idx = s.itemIdx[s.round - 1];
    const item = AUCTION_ITEMS[idx];
    const roll = rollValue(item[3], ctx.rng);
    const w = s.bid && s.players.includes(s.bid.by) ? s.bid : null;
    let refund = 0;
    let bonus = 0;
    if (w) {
      // the balance was checked when the bid was placed and cannot have changed since, but never go below zero anyway
      const price = Math.min(w.amount, s.coins[w.by]);
      s.coins[w.by] -= price;
      if (roll.effect === 'refund') {
        refund = Math.floor(price / 2);
        s.coins[w.by] += refund;
      }
      const inv = (s.inventory[w.by] ??= []);
      const before = setBonus(inv);
      inv.push({ idx, value: roll.value, effect: roll.effect, price });
      bonus = setBonus(inv) - before;
      s.lastSale = { idx, winner: w.by, price, value: roll.value, effect: roll.effect, refund, bonus };
      s.history.push({ idx, winner: w.by, price, value: roll.value, effect: roll.effect });
    } else {
      s.lastSale = { idx, winner: null, price: 0, value: 0, effect: 'plain', refund: 0, bonus: 0 };
      s.history.push({ idx, winner: null, price: 0, value: 0, effect: 'plain' });
    }
    s.blind = false;
    syncScores(s);
    setPhase(s, 'sold', ctx, SOLD_SECONDS);
  }

  function maybeEvent(s: AuctionState, ctx: EngineCtx): boolean {
    if (!s.settings.events || s.round % 3 !== 0 || s.round >= s.totalRounds) return false;
    const pick = ctx.rng();
    const byCoins = [...s.players].sort((a, b) => s.coins[b] - s.coins[a]);
    if (pick < 0.4 && byCoins.length > 1 && s.coins[byCoins[0]] > s.coins[byCoins[byCoins.length - 1]]) {
      const from = byCoins[0];
      const to = byCoins[byCoins.length - 1];
      const amount = Math.floor(s.coins[from] * 0.1);
      s.coins[from] -= amount;
      s.coins[to] += amount;
      s.event = { kind: 'tax', text: 'ضريبة الأغنياء! الأغنى دفع ١٠٪ من رصيده للأفقر', from, to, amount };
    } else if (pick < 0.75) {
      for (const p of s.players) s.coins[p] += 50;
      s.event = { kind: 'gift', text: 'هدية من إدارة المزاد: +٥٠ دينار لكل واحد' };
    } else {
      s.blind = true;
      s.event = { kind: 'blind', text: 'مزاد أعمى! العرض الجاي ما حدا بيشوف فيه المبلغ الأعلى' };
    }
    syncScores(s);
    setPhase(s, 'event', ctx, EVENT_SECONDS);
    return true;
  }

  function next(s: AuctionState, ctx: EngineCtx) {
    s.event = null;
    if (s.round >= s.totalRounds) return end(s, ctx);
    startItem(s, ctx);
  }

  function end(s: AuctionState, ctx: EngineCtx) {
    syncScores(s);
    const res = rankingFromScores(s);
    const awards: NonNullable<typeof res.awards> = [];
    const all = Object.entries(s.inventory).flatMap(([p, inv]) => inv.map((o) => ({ p, o })));
    const best = all.sort((a, b) => b.o.value - b.o.price - (a.o.value - a.o.price))[0];
    if (best && best.o.value - best.o.price > 0) awards.push({ playerId: best.p, title: `أحسن صفقة: ${AUCTION_ITEMS[best.o.idx][0]}`, emoji: '💎' });
    const worst = all.sort((a, b) => a.o.value - a.o.price - (b.o.value - b.o.price))[0];
    if (worst && worst.o.value - worst.o.price < 0) awards.push({ playerId: worst.p, title: `أسوأ صفقة: ${AUCTION_ITEMS[worst.o.idx][0]}`, emoji: '🤡' });
    res.awards = awards;
    finish(s, ctx, res);
  }

  const engine: GameEngine<AuctionState> = {
    id: 'crazy-auction',
    minPlayers: 3,
    maxPlayers: 12,
    staticContent: true,
    content: () => ({ kind: 'word', count: 0 }),
    init(input, ctx) {
      const st = input.settings;
      const chosen = pickFresh(AUCTION_ITEMS, key, Number(st.rounds), input.used ?? [], ctx.rng);
      const budget = Number(st.budget);
      const s: AuctionState = {
        ...baseState('crazy-auction', input, chosen.length),
        settings: { bidSeconds: Number(st.bidSeconds), events: st.events !== false, budget },
        itemIdx: chosen.map((c) => AUCTION_ITEMS.indexOf(c)),
        coins: Object.fromEntries(input.players.map((p) => [p.id, budget])),
        inventory: Object.fromEntries(input.players.map((p) => [p.id, [] as Owned[]])),
        bid: null,
        bids: 0,
        extended: 0,
        blind: false,
        lastSale: null,
        event: null,
        history: [],
      };
      syncScores(s);
      startItem(s, ctx);
      return s;
    },
    usedKeys: (s) => s.itemIdx.map((i) => AUCTION_ITEMS[i][0]),
    act(s, pid, type, payload, ctx) {
      if (type === 'host:skip' || type === 'host:next') return engine.tick(s, ctx);
      inPlay(s, pid);
      if (type !== 'bid') throw new AppError('INVALID_ACTION');
      requirePhase(s, 'bid');
      // the server clock decides: a bid that arrives after the deadline is too late, whatever the client timer said
      if (s.deadline != null && ctx.now > s.deadline) throw new AppError('INVALID_ACTION', 'فات الوقت!');
      const amount = (payload as { amount?: unknown })?.amount;
      if (typeof amount !== 'number' || !Number.isSafeInteger(amount) || amount <= 0 || amount > MAX_BID) throw new AppError('VALIDATION', 'مبلغ غير صالح.');
      const min = s.bid ? s.bid.amount + MIN_STEP : MIN_STEP;
      // blind auction: saying the minimum would reveal the hidden top bid
      if (amount < min) throw new AppError('INVALID_ACTION', s.blind && s.bid ? 'في عرض أعلى من هيك. زيد!' : `أقل عرض مسموح ${min}.`);
      if (amount > (s.coins[pid] ?? 0)) throw new AppError('INVALID_ACTION', 'رصيدك ما بيكفي.');
      if (s.bid?.by === pid) throw new AppError('INVALID_ACTION', 'إنت صاحب أعلى عرض أصلاً.');
      s.bid = { by: pid, amount };
      s.bids += 1;
      // anti-sniping: a bid in the last seconds adds a little time, with a cap
      if (s.deadline != null && s.deadline - ctx.now < SNIPE_WINDOW_MS && s.extended < MAX_EXTENSION_MS) {
        const add = SNIPE_WINDOW_MS - (s.deadline - ctx.now);
        s.deadline += add;
        s.extended += add;
      }
    },
    tick(s, ctx) {
      switch (s.phase) {
        case 'preview':
          return startBidding(s, ctx);
        case 'bid':
          return sell(s, ctx);
        case 'sold':
          if (maybeEvent(s, ctx)) return;
          return next(s, ctx);
        case 'event':
          return next(s, ctx);
      }
    },
    playerLeft(s, pid, ctx) {
      s.players = s.players.filter((p) => p !== pid);
      if (s.players.length < 3) {
        syncScores(s);
        return finish(s, ctx, rankingFromScores(s));
      }
      if (s.bid?.by === pid && s.phase === 'bid') {
        s.bid = null;
        if (s.deadline != null) s.deadline = Math.max(s.deadline, ctx.now + SNIPE_WINDOW_MS);
      }
    },
    view(s, viewer, now) {
      const idx = s.itemIdx[Math.max(0, s.round - 1)];
      const item = AUCTION_ITEMS[idx];
      const selling = s.phase === 'bid';
      const hidden = !!(s.blind && selling && s.bid && s.bid.by !== viewer);
      // blind auction: the real minimum would reveal the hidden top bid, so others only see the base step
      const min = s.bid && !hidden ? s.bid.amount + MIN_STEP : MIN_STEP;
      return {
        ...baseView(s, now),
        item: item ? { idx, name: item[0], blurb: item[1], group: item[2], groupName: AUCTION_GROUPS[item[2]].name, groupEmoji: AUCTION_GROUPS[item[2]].emoji, rarity: item[3] } : null,
        coins: s.coins,
        blind: s.blind,
        top: s.bid ? { by: s.bid.by, amount: s.blind && selling && s.bid.by !== viewer ? null : s.bid.amount } : null,
        minBid: min,
        bids: s.bids,
        me: { isPlayer: s.players.includes(viewer), coins: s.coins[viewer] ?? 0, canBid: selling && s.players.includes(viewer) && s.bid?.by !== viewer && (s.coins[viewer] ?? 0) >= min },
        // owned items are public once bought (their value was revealed by the sale)
        inventory: Object.fromEntries(
          s.players.map((p) => [p, (s.inventory[p] ?? []).map((o) => ({ name: AUCTION_ITEMS[o.idx][0], group: AUCTION_ITEMS[o.idx][2], value: o.value, effect: o.effect, price: o.price }))]),
        ),
        bonuses: Object.fromEntries(s.players.map((p) => [p, setBonus(s.inventory[p] ?? [])])),
        worth: Object.fromEntries(s.players.map((p) => [p, worth(s, p)])),
        sale: s.phase === 'sold' ? s.lastSale : null,
        event: s.phase === 'event' ? s.event : null,
        setSize: SET_SIZE,
        setBonusPoints: SET_BONUS,
      };
    },
  };
  return engine;
}
