import { describe, expect, test, vi } from "vitest";
import { createMoveQueue } from "./moveQueue";

function deferred() {
  let resolve!: (value?: unknown) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe("moveQueue", () => {
  test("[P5] moves are sent one at a time in order", async () => {
    const sent: number[] = [];
    const waits = [deferred(), deferred(), deferred()];
    let active = 0;
    let maxActive = 0;
    const queue = createMoveQueue<number>(
      async (n) => {
        active += 1;
        maxActive = Math.max(maxActive, active);
        sent.push(n);
        await waits[n].promise;
        active -= 1;
      },
      { onFailure: vi.fn() },
    );
    const done = [queue.enqueue(0), queue.enqueue(1), queue.enqueue(2)];
    expect(queue.pending).toBe(3);
    waits[2].resolve();
    waits[1].resolve();
    waits[0].resolve();
    await Promise.all(done);
    expect(sent).toEqual([0, 1, 2]);
    expect(maxActive).toBe(1);
    expect(queue.pending).toBe(0);
  });

  test("[P5] a failure drops the moves still waiting and asks for a reload", async () => {
    const sent: string[] = [];
    const onFailure = vi.fn();
    const onIdle = vi.fn();
    const queue = createMoveQueue<string>(
      async (m) => {
        sent.push(m);
        if (m === "second") throw new Error("server said no");
      },
      { onFailure, onIdle },
    );
    await Promise.all([queue.enqueue("first"), queue.enqueue("second"), queue.enqueue("third")]);
    expect(sent).toEqual(["first", "second"]);
    expect(onFailure).toHaveBeenCalledTimes(1);
    expect(onFailure.mock.calls[0][1]).toBe("second");
    expect(onIdle).toHaveBeenCalledTimes(1);

    // Moves made after the failure are sent again.
    await queue.enqueue("fourth");
    expect(sent).toEqual(["first", "second", "fourth"]);
  });
});
