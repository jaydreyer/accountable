import { act, renderHook, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, test } from "vitest";
import { jsonResponse, makeDeal, mockFetch, newQueryClient, Providers } from "../test/fixtures";
import { useMoveDeal } from "./moves";
import { DEALS_KEY, useDeals } from "./queries";
import type { Deal } from "./types";

const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});

function deferred<T>() {
  let resolve!: (v: T) => void;
  const promise = new Promise<T>((r) => (resolve = r));
  return { promise, resolve };
}

function setup(serverDeals: Deal[]) {
  const client = newQueryClient();
  client.setQueryData(DEALS_KEY, serverDeals);
  const wrapper = ({ children }: { children: ReactNode }) => <Providers client={client}>{children}</Providers>;
  // The board watches the deals, so a reload after a failure refetches them.
  const { result } = renderHook(
    () => {
      useDeals();
      return useMoveDeal({ today: "2026-12-06" });
    },
    { wrapper },
  );
  return { client, move: result.current };
}

describe("useMoveDeal", () => {
  test("[P5][P3] the board updates before the save finishes", async () => {
    const deal = makeDeal({ id: "d1", stage: "qualified", probability: 25 });
    const answer = deferred<Response>();
    mockFetch((method, path) => {
      if (method === "PATCH") return answer.promise;
      if (path.startsWith("/deals")) return jsonResponse({ data: [deal], pagination: { next_cursor: null, has_more: false } });
      return jsonResponse({ data: [], pagination: { next_cursor: null, has_more: false } });
    });
    const { client, move } = setup([deal]);
    await waitFor(() => expect(client.isFetching()).toBe(0));
    expect(client.getQueryData<Deal[]>(DEALS_KEY)![0].stage).toBe("qualified");
    let saving!: Promise<void>;
    act(() => {
      saving = move(deal, "proposal", 1);
    });
    expect(client.getQueryData<Deal[]>(DEALS_KEY)![0]).toMatchObject({ stage: "proposal", probability: 50 });
    answer.resolve(jsonResponse({ ...deal, stage: "proposal", probability: 50 }));
    await act(() => saving);
  });

  test("[P5] a failed save puts the card back from the server and shows a toast", async () => {
    const deal = makeDeal({ id: "d1", name: "Fleet telematics pilot", stage: "qualified", probability: 25 });
    mockFetch((method, path) => {
      if (method === "PATCH") return jsonResponse({ error: { code: "internal_error", message: "The server failed." } }, 500);
      if (path.startsWith("/deals")) return jsonResponse({ data: [deal], pagination: { next_cursor: null, has_more: false } });
      return jsonResponse({ data: [], pagination: { next_cursor: null, has_more: false } });
    });
    const { client, move } = setup([deal]);
    await waitFor(() => expect(client.isFetching()).toBe(0));
    await act(() => move(deal, "won"));
    await waitFor(() => expect(client.getQueryData<Deal[]>(DEALS_KEY)![0]).toMatchObject({ stage: "qualified", probability: 25 }));
    expect((await screen.findAllByText(/Couldn't move Fleet telematics pilot/)).length).toBeGreaterThan(0);
  });
});
