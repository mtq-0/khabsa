import { ReactiveAvatar, StillCharacter } from '../components/ReactiveAvatar.tsx';
import { cx } from '../components/ui.tsx';
import { EXPRESSION_LABEL, EXPRESSION_MS } from '../../shared/quips.ts';
import type { ChatMessage, MemberView } from '../../shared/protocol.ts';

/** background of each expression's card (flat colours of the KHABSA palette) */
const TONE = { taunt: '#ff8db4', excuse: '#ffc42e', drama: '#d93917', flex: '#64c36e' } as const;
const INK_ON = { taunt: '#1d1518', excuse: '#1d1518', drama: '#ffffff', flex: '#1d1518' } as const;

/**
 * A `character_quip` chat message: a little comic card with the sender's character making the expression of the line, the name with a
 * badge and the line. A new card shows the live animated character (it also lip-syncs if the sender is talking); an old one, when the
 * history is shown again, shows the plain image.
 */
export function QuipCard({ m, member, mine, offset }: { m: ChatMessage; member: MemberView | undefined; mine: boolean; offset: number }) {
  const expr = m.expression ?? 'taunt';
  const fresh = Date.now() + offset - m.at < EXPRESSION_MS + 2000;
  const avatar = member?.avatar ?? m.avatar;
  return (
    <div className={cx('quip-card flex', mine ? 'justify-start' : 'justify-end')} data-testid="quip-card" data-expression={expr}>
      <div className="relative flex w-full max-w-[92%] items-center gap-2 overflow-hidden rounded-2xl border-[3px] border-[#1d1518] px-2 py-1.5 shadow-[0_4px_0_rgb(0_0_0/0.3)]" style={{ backgroundColor: TONE[expr], color: INK_ON[expr] }}>
        <span className="shrink-0">
          {fresh ? <ReactiveAvatar avatar={avatar} url={member?.avatarUrl} playerId={m.userId ?? ''} expression={expr} size={56} voice name={m.name} /> : <StillCharacter avatar={avatar} url={member?.avatarUrl} size={56} />}
        </span>
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-x-1.5 text-[11px] font-bold opacity-90">
            <span className="truncate">{m.name}</span>
            <span className="rounded-md bg-[#1d1518] px-1.5 py-px text-[10px] text-[#ffc42e]">
              {EXPRESSION_LABEL[expr].emoji} {EXPRESSION_LABEL[expr].label}
            </span>
          </p>
          <p className="break-words font-display text-xl leading-tight" data-testid="quip-text">
            {m.text}
          </p>
        </div>
      </div>
    </div>
  );
}
