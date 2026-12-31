import { Bust, cx } from '../components/ui.tsx';
import { MOOD_ANIMATION, MOOD_LABEL } from '../../shared/quips.ts';
import type { ChatMessage, MemberView } from '../../shared/protocol.ts';

/** background of each mood's card (flat colours of the KHABSA palette) */
const TONE = { taunt: '#ff8db4', excuse: '#ffc42e', drama: '#d93917', flex: '#64c36e' } as const;
const INK_ON = { taunt: '#1d1518', excuse: '#1d1518', drama: '#ffffff', flex: '#1d1518' } as const;

/**
 * A `character_quip` chat message: a little comic card with the sender's character (it plays the mood animation when
 * the card is new, not when old history is shown again), the name with a mood badge and the line.
 */
export function QuipCard({ m, member, mine }: { m: ChatMessage; member: MemberView | undefined; mine: boolean }) {
  const mood = m.mood ?? 'taunt';
  const fresh = Date.now() - m.at < 8000;
  const avatar = member?.avatar ?? m.avatar;
  return (
    <div className={cx('quip-card flex', mine ? 'justify-start' : 'justify-end')} data-testid="quip-card" data-mood={mood}>
      <div className="relative flex w-full max-w-[92%] items-center gap-2 overflow-hidden rounded-2xl border-[3px] border-[#1d1518] px-2 py-1.5 shadow-[0_4px_0_rgb(0_0_0/0.3)]" style={{ backgroundColor: TONE[mood], color: INK_ON[mood] }}>
        <span className="relative -mb-1.5 shrink-0 self-end">
          <Bust avatar={avatar} url={member?.avatarUrl} size={56} mood={fresh ? MOOD_ANIMATION[mood] : undefined} moodKey={m.id} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-x-1.5 text-[11px] font-bold opacity-90">
            <span className="truncate">{m.name}</span>
            <span className="rounded-md bg-[#1d1518] px-1.5 py-px text-[10px] text-[#ffc42e]">
              {MOOD_LABEL[mood].emoji} {MOOD_LABEL[mood].label}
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
