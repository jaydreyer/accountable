/**
 * Saves pipeline moves one at a time, in the order they were made (P5). If a save fails, the
 * moves still waiting are dropped and `onFailure` asks the board to reload from the server, so a
 * later move never rolls back to a stale board.
 */
export interface MoveQueue<M> {
  enqueue(move: M): Promise<void>;
  readonly pending: number;
}

export function createMoveQueue<M>(
  send: (move: M) => Promise<unknown>,
  handlers: { onFailure: (error: unknown, move: M) => void; onSaved?: (result: unknown, move: M) => void; onIdle?: () => void },
): MoveQueue<M> {
  let chain: Promise<void> = Promise.resolve();
  let generation = 0;
  let pending = 0;

  return {
    get pending() {
      return pending;
    },
    enqueue(move: M) {
      const mine = generation;
      pending += 1;
      chain = chain.then(async () => {
        try {
          if (mine !== generation) return; // dropped after an earlier failure
          try {
            const result = await send(move);
            handlers.onSaved?.(result, move);
          } catch (error) {
            generation += 1;
            handlers.onFailure(error, move);
          }
        } finally {
          pending -= 1;
          if (pending === 0) handlers.onIdle?.();
        }
      });
      return chain;
    },
  };
}
