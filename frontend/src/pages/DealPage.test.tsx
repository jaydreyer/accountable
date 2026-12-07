import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Route, Routes } from "react-router";
import { afterEach, describe, expect, test } from "vitest";
import type { Deal } from "../api/types";
import { jsonResponse, makeContact, makeDeal, makeOrg, mockFetch, page, Providers } from "../test/fixtures";
import { DealPage } from "./DealPage";

const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});

function setup() {
  let deal: Deal = makeDeal({ id: "d1", stage: "qualified", value: { amount: 4_820_000, currency: "USD" }, probability: 25, organization_id: "o1" });
  mockFetch((method, path, body) => {
    if (path === "/deals/d1" && method === "GET") return jsonResponse(deal);
    if (path === "/deals/d1" && method === "PATCH") {
      const b = body as Partial<Deal> & { stage?: string };
      const next = { ...deal, ...b } as Deal;
      if (b.stage === "proposal" && b.probability === undefined) next.probability = 50;
      next.expected_revenue = { amount: Math.round((next.value.amount * next.probability) / 100), currency: "USD" };
      deal = next;
      return jsonResponse(deal);
    }
    if (path.startsWith("/activities")) return jsonResponse(page([]));
    if (path.startsWith("/organizations")) return jsonResponse(page([makeOrg({ id: "o1" })]));
    if (path.startsWith("/contacts")) return jsonResponse(page([makeContact({ organization_id: "o1" })]));
    return jsonResponse({ error: { code: "not_found", message: "Not found" } }, 404);
  });
  render(
    <Providers route="/deals/d1">
      <Routes>
        <Route path="/deals/:dealId" element={<DealPage />} />
      </Routes>
    </Providers>,
  );
}

describe("DealPage", () => {
  test("[R3][S6] expected revenue is value times probability", async () => {
    setup();
    expect(await screen.findByTestId("expected-revenue")).toHaveTextContent("$12,050 USD");
  });

  test("[R3][S6][S2] expected revenue updates when the stage changes the probability", async () => {
    setup();
    await screen.findByTestId("expected-revenue");
    await userEvent.click(screen.getByRole("button", { name: "Proposal" }));
    await waitFor(() => expect(screen.getByTestId("expected-revenue")).toHaveTextContent("$24,100 USD"));
  });

  test("[R3][S6] expected revenue updates when the value is edited", async () => {
    setup();
    await screen.findByTestId("expected-revenue");
    await userEvent.click(screen.getByRole("button", { name: "Edit" }));
    const value = await screen.findByLabelText("Value (USD)");
    await userEvent.clear(value);
    await userEvent.type(value, "100000");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(screen.getByTestId("expected-revenue")).toHaveTextContent("$25,000 USD"));
  });
});
