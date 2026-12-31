import { useState } from 'react';
import { Coins, Hammer } from 'lucide-react';
import type { RoomView } from '../../../shared/protocol.ts';
import { Button, cx } from '../../components/ui.tsx';
import { PhaseHeader, PlayerTag, useGameAction, useMembers } from '../../room/common.tsx';
import { Spectator, useG } from './ui.tsx';

type Effect = 'treasure' | 'plain' | 'dud' | 'cursed' | 'refund';
interface V {
  item: { idx: number; name: string; blurb: string; group: string; groupName: string; groupEmoji: string; rarity: 1 | 2 | 3 } | null;
  coins: Record<string, number>;
  blind: boolean;
  top: { by: string; amount: number | null } | null;
  minBid: number;
  bids: number;
  me: { isPlayer: boolean; coins: number; canBid: boolean };
  inventory: Record<string, { name: string; group: string; value: number; effect: Effect; price: number }[]>;
  bonuses: Record<string, number>;
  worth: Record<string, number>;
  sale: null | { idx: number; winner: string | null; price: number; value: number; effect: Effect; refund: number; bonus: number };
  event: null | { kind: string; text: string };
  setSize: number;
  setBonusPoints: number;
}
const EFFECT: Record<Effect, { label: string; cls: string }> = {
  treasure: { label: 'كنز! 💎', cls: 'text-lime-400' },
  plain: { label: 'عادي', cls: 'text-volt-200' },
  dud: { label: 'خيّبة أمل 😬', cls: 'text-sun-400' },
  cursed: { label: 'ملعون! 💀', cls: 'text-zing-400' },
  refund: { label: 'استرداد نص السعر 🔁', cls: 'text-sky-300' },
};

export function CrazyAuctionGame({ view }: { view: RoomView }) {
  const g = useG<V>(view);
  const act = useGameAction();
  const { byId, name } = useMembers(view);
  const [custom, setCustom] = useState('');
  const bid = (amount: number) => act('bid', { amount });
  const it = g.item;
  const stars = it ? '★'.repeat(it.rarity) + '☆'.repeat(3 - it.rarity) : '';
  const quick = [0, 10, 50, 100].map((d) => g.minBid + d).filter((v) => v <= g.me.coins);

  const title = g.phase === 'preview' ? 'غرض جديد!' : g.phase === 'bid' ? 'زايدوا!' : g.phase === 'sold' ? (g.sale?.winner ? 'بِيع!' : 'ما حدا اشتراه') : 'مفاجأة!';
  return (
    <div>
      <PhaseHeader game={g} title={title} subtitle={`ملياتك: ${g.me.coins} دينار خبصة (وهمي)`} total={g.phaseSeconds ?? 18} />
      {g.phase === 'event' && g.event ? (
        <div className="card animate-pop p-6 text-center" data-testid="auction-event">
          <p className="font-display text-3xl">{g.event.text}</p>
        </div>
      ) : (
        it && (
          <div className="mb-4 rounded-3xl bg-[#fff6e3] p-5 text-center text-[#1d1518] shadow-[0_6px_0_rgb(0_0_0/0.25)]" data-testid="auction-item">
            <p className="text-sm font-bold text-[#6b5540]">{it.groupEmoji} {it.groupName} · الندرة <span className="tracking-widest text-[#d98f00]" aria-label={`ندرة ${it.rarity} من 3`}>{stars}</span></p>
            <p className="mt-1 font-display text-4xl leading-snug sm:text-5xl">{it.name}</p>
            <p className="mt-1 text-lg">{it.blurb}</p>
            <p className="mt-2 text-xs text-[#6b5540]">قيمته الحقيقية سرية لحد ما ينباع!</p>
          </div>
        )
      )}

      {g.phase === 'bid' && (
        <div className="card p-4 text-center" data-testid="auction-bid">
          <p className="text-sm text-ink-400">أعلى عرض</p>
          <p className="font-display text-5xl text-volt-300" data-testid="top-bid">
            {g.top ? (g.top.amount ?? '؟؟؟') : '—'} <Coins className="inline size-7" />
          </p>
          <p className="text-sm">{g.top ? <>صاحبه: <b>{name(g.top.by)}</b>{g.blind && ' (مزاد أعمى: المبلغ مخفي)'}</> : 'ما حدا عرض لسا'}</p>
          {g.me.isPlayer ? (
            <>
              <div className="mt-3 flex flex-wrap justify-center gap-2">
                {quick.map((v) => <Button key={v} variant="volt" disabled={!g.me.canBid} onClick={() => void bid(v)} data-testid={`bid-${v}`}>{v}</Button>)}
              </div>
              <form className="mx-auto mt-3 flex max-w-xs gap-2" onSubmit={async (e) => { e.preventDefault(); const n = Math.floor(Number(custom)); if (!Number.isFinite(n)) return; const r = await bid(n); if (r.ok) setCustom(''); }}>
                <input className="field" inputMode="numeric" dir="ltr" placeholder={`عرضك (على الأقل ${g.minBid})`} value={custom} onChange={(e) => setCustom(e.target.value.replace(/[^\d]/g, '').slice(0, 6))} aria-label="مبلغ العرض" data-testid="bid-input" />
                <Button type="submit" icon={<Hammer className="size-4" />} disabled={!custom || !g.me.canBid} data-testid="bid-send">زايد</Button>
              </form>
              {g.top?.by === view.you && <p className="mt-2 text-sm font-bold text-lime-400">إنت صاحب أعلى عرض 👑</p>}
              {g.top?.by !== view.you && g.me.coins < g.minBid && <p className="mt-2 text-sm text-ink-400">رصيدك ما بيكفي للمزايدة.</p>}
            </>
          ) : (
            <Spectator />
          )}
        </div>
      )}

      {g.phase === 'sold' && g.sale && (
        <div className="card animate-pop p-5 text-center" data-testid="auction-sold">
          {g.sale.winner ? (
            <>
              <PlayerTag m={byId.get(g.sale.winner)} size={48} sub={`دفع ${g.sale.price}`} />
              <p className={cx('mt-2 font-display text-4xl', EFFECT[g.sale.effect].cls)}>{EFFECT[g.sale.effect].label}</p>
              <p className="text-xl">قيمته الحقيقية: <b dir="ltr">{g.sale.value}</b></p>
              {g.sale.refund > 0 && <p className="text-sm">رجعله {g.sale.refund} دينار</p>}
              {g.sale.bonus > 0 && <p className="text-sm font-bold text-lime-400">بونص مجموعة كاملة +{g.sale.bonus}!</p>}
            </>
          ) : (
            <p className="font-display text-3xl">ولا حدا عرض عليه. راح!</p>
          )}
        </div>
      )}

      <div className="card mt-4 p-3" data-testid="auction-board">
        <p className="mb-2 text-sm font-bold">اللاعبين (الرصيد · القيمة الإجمالية)</p>
        <ul className="space-y-1.5">
          {[...g.players].sort((a, b) => (g.worth[b] ?? 0) - (g.worth[a] ?? 0)).map((p) => (
            <li key={p} className={cx('flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl bg-white/5 px-3 py-2', p === view.you && 'ring-2 ring-[#ffc42e]')}>
              <PlayerTag m={byId.get(p)} size={26} />
              <span className="ms-auto text-sm tabular-nums">🪙 <bdi dir="ltr">{g.coins[p]}</bdi> · <b dir="ltr">{g.worth[p]}</b></span>
              {(g.inventory[p]?.length ?? 0) > 0 && (
                <span className="flex basis-full flex-wrap gap-1 text-xs">
                  {g.inventory[p].map((o, i) => <span key={i} className={cx('chip', EFFECT[o.effect].cls)}>{o.name} ({o.value})</span>)}
                  {g.bonuses[p] > 0 && <span className="chip text-lime-400">مجموعة +{g.bonuses[p]}</span>}
                </span>
              )}
            </li>
          ))}
        </ul>
        <p className="mt-2 text-xs text-ink-400">{g.setSize} أغراض من نفس المجموعة = بونص {g.setBonusPoints}. الفايز: أعلى مجموع (قيمة الأغراض + بونص + نص رصيدك). فلوس وهمية للعب بس.</p>
      </div>
    </div>
  );
}
