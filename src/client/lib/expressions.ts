import { create } from 'zustand';
import { EXPRESSION_MS, type Expression } from '../../shared/quips.ts';

/**
 * The expression each player's character is making right now (set by a quick-chat quip, for everybody in the room).
 * It goes back to idle by itself after EXPRESSION_MS; the mouth (voice) is separate and keeps moving on top of it.
 */
interface State {
  byPlayer: Record<string, { expression: Expression; seq: number }>;
}
export const useExpressions = create<State>(() => ({ byPlayer: {} }));

let seq = 0;
const timers = new Map<string, ReturnType<typeof setTimeout>>();

/** `ms` = how long is left (a quip that arrived with a bit of delay, or in the history, has less than the full time) */
export function setExpression(playerId: string, expression: Expression, ms = EXPRESSION_MS) {
  if (ms <= 0) return;
  const mine = ++seq;
  clearTimeout(timers.get(playerId));
  useExpressions.setState((s) => ({ byPlayer: { ...s.byPlayer, [playerId]: { expression, seq: mine } } }));
  timers.set(
    playerId,
    setTimeout(() => {
      timers.delete(playerId);
      useExpressions.setState((s) => {
        if (s.byPlayer[playerId]?.seq !== mine) return s;
        const { [playerId]: _gone, ...rest } = s.byPlayer;
        return { byPlayer: rest };
      });
    }, ms),
  );
}

export function clearExpressions() {
  timers.forEach((t) => clearTimeout(t));
  timers.clear();
  useExpressions.setState({ byPlayer: {} });
}
