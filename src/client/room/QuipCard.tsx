import { ReactiveAvatar, StillCharacter } from '../components/ReactiveAvatar.tsx';
import { cx } from '../components/ui.tsx';
import { EXPRESSION_MS, QUICK_CHAT, isQuipId, type Reaction } from '../../shared/quips.ts';
import type { ChatMessage, MemberView } from '../../shared/protocol.ts';
import { QUICK_QUIPS } from '../characters/quickQuips.ts';

/**
 * A `character_quip` chat message: a comic reaction card with the sender's character making the quip's own face, the name, a bubble
 * with the exact phrase. A new card shows the live animated character (it also lip-syncs if the sender is talking) and flies in from its
 * own side; an old one, when the history is shown again, shows the plain picture. The card's colours and entrance belong to the quip.
 */
export function QuipCard({ m, member, mine, offset }: { m: ChatMessage; member: MemberView | undefined; mine: boolean; offset: number }) {
  const id = isQuipId(m.expression) ? m.expression : isQuipId(m.quipId) ? m.quipId : null;
  const look = id ? QUICK_QUIPS[id] : null;
  const fresh = !!look && Date.now() + offset - m.at < EXPRESSION_MS + 2000;
  const avatar = member?.avatar ?? m.avatar;
  const bg = look?.card.bg ?? '#ffc42e';
  const ink = look?.card.ink ?? '#1d1518';
  const e = look?.entrance ?? { x: 0, y: 12, r: 0, s: 0.9 };
  return (
    <div className={cx('flex', mine ? 'justify-start' : 'justify-end')} data-testid="quip-card" data-expression={id ?? 'idle'} data-quip={m.quipId}>
      <div
        className={cx('quip-card relative flex w-full max-w-[94%] items-center gap-2.5 rounded-[1.4rem] border-[3px] border-onaccent py-2 ps-2 pe-3.5 shadow-[var(--shadow-raise)]', fresh ? '' : '[animation:none]')}
        style={{ backgroundColor: bg, color: ink, ['--qx' as string]: `${e.x}px`, ['--qy' as string]: `${e.y}px`, ['--qr' as string]: `${e.r}deg`, ['--qs' as string]: e.s }}
      >
        <span className="pointer-events-none absolute inset-0 rounded-[1.1rem] bg-[radial-gradient(circle_at_20%_0%,rgb(255_255_255/0.4),transparent_55%)]" aria-hidden />
        <span className="relative shrink-0">
          {fresh ? <ReactiveAvatar avatar={avatar} url={member?.avatarUrl} playerId={m.userId ?? ''} expression={look?.id} reaction={(m.reaction as Reaction | undefined) ?? QUICK_CHAT.find((q) => q.id === id)?.reaction} size={64} voice name={m.name} /> : <StillCharacter avatar={avatar} url={member?.avatarUrl} size={64} />}
        </span>
        <div className="relative min-w-0 flex-1">
          <p className="truncate text-[11px] font-extrabold opacity-80">{m.name}</p>
          <p className="quip-text break-words font-display text-2xl leading-tight" data-testid="quip-text">
            {m.text}
          </p>
        </div>
        {/* the little tail of a comic speech bubble */}
        <span className={cx('absolute -bottom-[7px] size-3 rotate-45 border-onaccent', mine ? 'start-6 border-b-[3px] border-s-[3px]' : 'end-6 border-b-[3px] border-e-[3px]')} style={{ backgroundColor: bg }} aria-hidden />
      </div>
    </div>
  );
}
