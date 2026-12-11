import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { META, mockApi, renderApp, user, SAMPLE } from "../../test-utils";
import { STAGE_NAMES, type Move } from "../deals";
import { useDeals, useMoveDeal, type Deal, type Stage } from "../queries";
import { Board } from "./Board";

const TODAY = "2026-11-02";

function deal(id: number, stage: Stage, extra: Partial<Deal> = {}): Deal {
  return {
    ...SAMPLE,
    id,
    name: `Deal ${id}`,
    organization_id: 1,
    organization_name: "Harbor & Pine",
    main_contact_id: 11,
    main_contact_name: "Sam Carter",
    stage,
    value: 1000,
    probability: 20,
    expected_revenue: 200,
    close_date: "2026-12-18",
    position: id,
    ...extra,
  };
}

const COLUMN_ORDER: Stage[] = ["new", "qualified", "proposal", "negotiation", "won", "lost"];
const COLUMN_WIDTH = 190;
const COLUMN_STEP = 200;
const LIST_TOP = 150;
const CARD_HEIGHT = 100;
const CARD_STEP = 108;

/** Where each card sits in its column's list, as the browser would lay it out. */
function cardOffset(card: HTMLElement): number {
  const list = card.parentElement!;
  const cards = [...list.querySelectorAll<HTMLElement>("[data-deal-id]")];
  return 8 + cards.indexOf(card) * CARD_STEP;
}

/**
 * jsdom lays nothing out, so this gives the board a simple layout: six columns side
 * by side, each card one step below the last. That's enough for dnd-kit to tell
 * which column and place a card is over.
 */
function layOutBoard() {
  vi.spyOn(HTMLElement.prototype, "offsetTop", "get").mockImplementation(function (this: HTMLElement) {
    return this.dataset.dealId ? cardOffset(this) : 0;
  });
  vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockImplementation(function (this: HTMLElement) {
    return this.dataset.dealId ? CARD_HEIGHT : 0;
  });
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
    // dnd-kit puts the lifted card in a fixed box where the card was, and measures the card inside it.
    const lifted = this.parentElement;
    if (lifted?.style.position === "fixed") {
      const { left, top, width, height } = lifted.style;
      return new DOMRect(parseFloat(left), parseFloat(top), parseFloat(width), parseFloat(height));
    }
    const column = this.closest<HTMLElement>("section[data-testid^='column-']");
    if (!column) return new DOMRect(0, 0, 0, 0);
    const left = COLUMN_ORDER.indexOf(column.dataset.testid!.replace("column-", "") as Stage) * COLUMN_STEP;
    if (this instanceof HTMLElement && this.dataset.dealId) {
      return new DOMRect(left, LIST_TOP + cardOffset(this), COLUMN_WIDTH, CARD_HEIGHT);
    }
    return new DOMRect(left, LIST_TOP, COLUMN_WIDTH, 600);
  });
}

function column(stage: Stage) {
  return within(screen.getByTestId(`column-${stage}`));
}

function figuresOf(stage: Stage) {
  const head = column(stage);
  return {
    count: head.getByTestId("column-count").textContent,
    value: head.getByTestId("column-value").textContent,
    expected: head.queryByTestId("column-expected")?.textContent ?? null,
  };
}

function cardNames(stage: Stage) {
  return column(stage)
    .queryAllByTestId("deal-card")
    .map((card) => card.dataset.deal);
}

function card(name: string) {
  return screen.getAllByTestId("deal-card").find((item) => item.dataset.deal === name)!;
}

function showBoard(deals: Deal[]) {
  const onMove = vi.fn<(move: Move) => void>();
  const onAdd = vi.fn<(stage: Stage) => void>();
  renderApp(<Board deals={deals} today={TODAY} onMove={onMove} onAdd={onAdd} />);
  return { onMove, onAdd };
}

beforeEach(layOutBoard);

describe("the columns", () => {
  it("come in stage order, each named", () => {
    showBoard([]);
    const names = screen.getAllByRole("region").map((section) => section.getAttribute("aria-label"));
    expect(names).toEqual(["New", "Qualified", "Proposal", "Negotiation", "Won", "Lost"]);
  });

  it("show the count, total value and expected revenue of an open column", () => {
    showBoard([
      deal(1, "proposal", { value: 12345, probability: 40 }),
      deal(2, "proposal", { value: 1001, probability: 5 }),
    ]);
    // 4938 for the first, and 50.05 rounds to 50 for the second.
    expect(figuresOf("proposal")).toEqual({ count: "2", value: "$13,346", expected: "Expected $4,988" });
  });

  it("round each deal's expected revenue before adding, with halves rounding up", () => {
    showBoard([deal(1, "new", { value: 10, probability: 5 }), deal(2, "new", { value: 10, probability: 5 })]);
    // Each is 0.5, which rounds up to 1.
    expect(figuresOf("new").expected).toBe("Expected $2");
  });

  it("leave expected revenue off Won and Lost", () => {
    showBoard([deal(1, "won", { value: 5000, probability: 100 }), deal(2, "lost", { value: 700, probability: 0 })]);
    expect(figuresOf("won")).toEqual({ count: "1", value: "$5,000", expected: null });
    expect(figuresOf("lost")).toEqual({ count: "1", value: "$700", expected: null });
  });

  it("show zeros when empty", () => {
    showBoard([]);
    expect(figuresOf("negotiation")).toEqual({ count: "0", value: "$0", expected: "Expected $0" });
    expect(cardNames("negotiation")).toEqual([]);
  });

  it("put each card in its stage's column, in position order", () => {
    showBoard([
      deal(1, "qualified", { position: 2 }),
      deal(2, "qualified", { position: 0 }),
      deal(3, "won", { position: 0 }),
      deal(4, "qualified", { position: 1 }),
    ]);
    expect(cardNames("qualified")).toEqual(["Deal 2", "Deal 4", "Deal 1"]);
    expect(cardNames("won")).toEqual(["Deal 3"]);
  });

  it.each(COLUMN_ORDER)("open the form at %s from Add deal", async (stage) => {
    const { onAdd } = showBoard([]);
    await user().click(screen.getByRole("button", { name: `Add deal to ${STAGE_NAMES[stage]}` }));
    expect(onAdd).toHaveBeenCalledExactlyOnceWith(stage);
  });
});

describe("a card", () => {
  it("shows the deal's value, name, organization, contact, probability and close date", () => {
    showBoard([deal(1, "proposal", { name: "Annual support", value: 48000, probability: 40 })]);
    const shown = within(card("Annual support"));
    expect(shown.getByText("$48,000")).toBeTruthy();
    expect(shown.getByText("Annual support")).toBeTruthy();
    expect(shown.getByText("Harbor & Pine")).toBeTruthy();
    expect(shown.getByText("Sam Carter")).toBeTruthy();
    expect(shown.getByText("40%")).toBeTruthy();
    expect(shown.getByText("Dec 18, 2026")).toBeTruthy();
  });

  it("says None for a missing organization or contact", () => {
    showBoard([deal(1, "new", { organization_name: null, main_contact_name: null })]);
    expect(within(card("Deal 1")).getAllByText("None")).toHaveLength(2);
    expect(card("Deal 1").getAttribute("title")).toBe("Deal 1, no organization");
  });

  it("links to the deal", () => {
    showBoard([deal(42, "new")]);
    expect(card("Deal 42").getAttribute("href")).toBe("/deals/42");
  });

  it("is late when an open deal's close date has passed", () => {
    showBoard([deal(1, "negotiation", { close_date: "2026-11-01" })]);
    expect(within(card("Deal 1")).getByText("Late")).toBeTruthy();
    expect(card("Deal 1").className).toContain("bg-late-tint");
  });

  it("isn't late on its close date", () => {
    showBoard([deal(1, "negotiation", { close_date: TODAY })]);
    expect(within(card("Deal 1")).queryByText("Late")).toBeNull();
    expect(card("Deal 1").className).toContain("bg-panel");
  });

  it("is never late once won or lost", () => {
    showBoard([deal(1, "won", { close_date: "2020-01-01" }), deal(2, "lost", { close_date: "2020-01-01" })]);
    expect(screen.queryByText("Late")).toBeNull();
  });

  it("tells a keyboard user how to move it", () => {
    showBoard([deal(1, "new")]);
    const described = card("Deal 1").getAttribute("aria-describedby")!;
    expect(document.getElementById(described)?.textContent).toContain("Press Space to pick up a deal");
  });
});

describe("moving a card with the keyboard", () => {
  async function pickUp(name: string) {
    card(name).focus();
    await user().keyboard("[Space]");
    await waitFor(() => expect(card(name).className).toContain("opacity-0"));
  }

  it("lifts the card and leaves a gap where it was", async () => {
    showBoard([deal(1, "new"), deal(2, "new")]);
    await pickUp("Deal 1");
    expect(card("Deal 1").className).toContain("opacity-0");
    // The lifted copy follows the keys, and shows the same deal.
    expect(screen.getAllByText("Deal 1")).toHaveLength(2);
  });

  it("opens a gap where it will land, sliding the other cards aside", async () => {
    showBoard([deal(1, "new"), deal(2, "new"), deal(3, "new")]);
    await pickUp("Deal 1");
    await user().keyboard("[ArrowDown]");

    const gap = await column("new").findByTestId("drop-gap");
    expect(gap.style.transform).toBe(`translateY(${8 + CARD_STEP}px)`);
    expect(card("Deal 2").style.transform).toBe(`translateY(-${CARD_STEP}px)`);
    expect(card("Deal 3").style.transform).toBe("");
  });

  it("moves it to the next column across", async () => {
    const { onMove } = showBoard([deal(1, "new"), deal(2, "qualified")]);
    await pickUp("Deal 1");
    await user().keyboard("[ArrowRight]");
    await user().keyboard("[Space]");
    expect(onMove).toHaveBeenCalledExactlyOnceWith({ dealId: 1, stage: "qualified", beforeDealId: null });
  });

  it("brings the gap into the next column on the same key press", async () => {
    showBoard([deal(1, "new"), deal(2, "qualified"), deal(3, "qualified")]);
    await pickUp("Deal 1");
    await user().keyboard("[ArrowRight]");

    const gap = await column("qualified").findByTestId("drop-gap");
    // At the same height as the card it sat in front of, so just after Deal 2.
    expect(gap.style.transform).toBe(`translateY(${8 + CARD_STEP}px)`);
    expect(column("new").queryByTestId("drop-gap")).toBeNull();
    expect(card("Deal 2").style.transform).toBe("");
    expect(card("Deal 3").style.transform).toBe(`translateY(${CARD_STEP}px)`);
  });

  it("moves it up past a card in the new column", async () => {
    const { onMove } = showBoard([deal(1, "new"), deal(2, "qualified")]);
    await pickUp("Deal 1");
    await user().keyboard("[ArrowRight]");
    await user().keyboard("[ArrowUp]");
    await user().keyboard("[Space]");

    expect(onMove).toHaveBeenCalledExactlyOnceWith({ dealId: 1, stage: "qualified", beforeDealId: 2 });
  });

  it("moves it down one place within its column", async () => {
    const { onMove } = showBoard([deal(1, "new"), deal(2, "new"), deal(3, "new")]);
    await pickUp("Deal 1");
    await user().keyboard("[ArrowDown]");
    await user().keyboard("[Space]");

    expect(onMove).toHaveBeenCalledExactlyOnceWith({ dealId: 1, stage: "new", beforeDealId: 3 });
    expect(card("Deal 1").className).toContain("animate-settle");
  });

  it("stops at the top of a column", async () => {
    const { onMove } = showBoard([deal(1, "new"), deal(2, "new")]);
    await pickUp("Deal 2");
    await user().keyboard("[ArrowUp][ArrowUp][ArrowUp]");
    await user().keyboard("[Space]");

    expect(onMove).toHaveBeenCalledExactlyOnceWith({ dealId: 2, stage: "new", beforeDealId: 1 });
  });

  it("moves it back a column with the left arrow", async () => {
    const { onMove } = showBoard([deal(1, "proposal")]);
    await pickUp("Deal 1");
    await user().keyboard("[ArrowLeft]");
    await user().keyboard("[Space]");

    expect(onMove).toHaveBeenCalledExactlyOnceWith({ dealId: 1, stage: "qualified", beforeDealId: null });
  });

  it("does nothing when dropped back where it was", async () => {
    const { onMove } = showBoard([deal(1, "new"), deal(2, "new")]);
    await pickUp("Deal 1");
    await user().keyboard("[Space]");

    await waitFor(() => expect(card("Deal 1").className).not.toContain("opacity-0"));
    expect(onMove).not.toHaveBeenCalled();
  });

  it("puts it back with Escape", async () => {
    const { onMove } = showBoard([deal(1, "new"), deal(2, "qualified")]);
    await pickUp("Deal 1");
    await user().keyboard("[ArrowRight]");
    await user().keyboard("[Escape]");

    await waitFor(() => expect(card("Deal 1").className).not.toContain("opacity-0"));
    expect(screen.queryByTestId("drop-gap")).toBeNull();
    expect(onMove).not.toHaveBeenCalled();
  });

  it("ignores keys pressed away from a card", async () => {
    const { onMove } = showBoard([deal(1, "new")]);
    screen.getByRole("button", { name: "Add deal to New" }).focus();
    await user().keyboard("[ArrowRight]");
    expect(card("Deal 1").className).not.toContain("opacity-0");
    expect(screen.queryByTestId("drop-gap")).toBeNull();
    expect(onMove).not.toHaveBeenCalled();
  });
});

describe("dragging a card with the pointer", () => {
  it("drops it in the column it's let go over", async () => {
    const { onMove } = showBoard([deal(1, "new"), deal(2, "proposal")]);
    const start = { clientX: 95, clientY: 208, button: 0, isPrimary: true };
    fireEvent.pointerDown(card("Deal 1"), start);
    fireEvent.pointerMove(document, { ...start, clientX: 105 });
    await waitFor(() => expect(card("Deal 1").className).toContain("opacity-0"));
    fireEvent.pointerMove(document, { ...start, clientX: 495, clientY: 100 });
    fireEvent.pointerMove(document, { ...start, clientX: 495, clientY: 102 });
    fireEvent.pointerUp(document, { ...start, clientX: 495, clientY: 102 });

    await waitFor(() => expect(onMove).toHaveBeenCalled());
    expect(onMove).toHaveBeenCalledExactlyOnceWith({ dealId: 1, stage: "proposal", beforeDealId: 2 });
  });

  it("doesn't start a drag from a small slip of the pointer", () => {
    const { onMove } = showBoard([deal(1, "new")]);
    const start = { clientX: 95, clientY: 208, button: 0, isPrimary: true };
    fireEvent.pointerDown(card("Deal 1"), start);
    fireEvent.pointerMove(document, { ...start, clientX: 98 });
    fireEvent.pointerUp(document, { ...start, clientX: 98 });

    expect(card("Deal 1").className).not.toContain("opacity-0");
    expect(onMove).not.toHaveBeenCalled();
  });

  it("ignores a press away from the cards", () => {
    showBoard([deal(1, "new")]);
    fireEvent.pointerDown(screen.getByTestId("cards-new"), { clientX: 95, clientY: 700, button: 0, isPrimary: true });
    fireEvent.pointerMove(document, { clientX: 300, clientY: 700 });
    expect(card("Deal 1").className).not.toContain("opacity-0");
  });
});

/** The board as the Pipeline uses it, reading and saving through the API. */
function SavedBoard() {
  const deals = useDeals();
  const move = useMoveDeal();
  if (!deals.data) return null;
  return <Board deals={deals.data} today={TODAY} onMove={move.mutate} onAdd={() => undefined} />;
}

describe("a move saved to the server", () => {
  const before = [deal(1, "new", { value: 2000, probability: 5 }), deal(2, "qualified", { value: 3000 })];

  it("shows straight away, with the figures, before the server replies", async () => {
    let answer: () => void = () => undefined;
    const held = new Promise<void>((resolve) => {
      answer = resolve;
    });
    const calls = mockApi({
      "GET /meta": META,
      "GET /deals": before,
      "POST /deals/1/move": {
        deal: deal(1, "qualified", { value: 2000, position: 1 }),
        changes: { close_date: null, new_customer: null },
      },
    });
    const fetched = globalThis.fetch;
    globalThis.fetch = (async (url: string, init?: RequestInit) => {
      if (init?.method === "POST") await held;
      return fetched(url, init);
    }) as typeof fetch;

    renderApp(<SavedBoard />);
    await screen.findByText("Deal 1");
    await waitFor(() => expect(calls.some((call) => call.path === "/meta")).toBe(true));

    card("Deal 1").focus();
    await user().keyboard("[Space]");
    await user().keyboard("[ArrowRight]");
    await user().keyboard("[Space]");

    await waitFor(() => expect(cardNames("qualified")).toEqual(["Deal 2", "Deal 1"]));
    expect(cardNames("new")).toEqual([]);
    // Qualified's usual probability is 20%, so the moved deal now expects $400.
    expect(figuresOf("qualified")).toEqual({ count: "2", value: "$5,000", expected: "Expected $1,000" });
    expect(figuresOf("new")).toEqual({ count: "0", value: "$0", expected: "Expected $0" });

    answer();
    await waitFor(() => expect(calls.some((call) => call.method === "POST")).toBe(true));
    expect(calls.find((call) => call.method === "POST")).toEqual({
      method: "POST",
      path: "/deals/1/move",
      body: { stage: "qualified", before_deal_id: null },
    });
  });

  it("goes back where it was if the save fails", async () => {
    let answer: () => void = () => undefined;
    const held = new Promise<void>((resolve) => {
      answer = resolve;
    });
    mockApi({
      "GET /meta": META,
      "GET /deals": before,
      "POST /deals/1/move": () => ({ status: 500, body: { detail: "Something went wrong." } }),
    });
    const fetched = globalThis.fetch;
    globalThis.fetch = (async (url: string, init?: RequestInit) => {
      if (init?.method === "POST") await held;
      return fetched(url, init);
    }) as typeof fetch;

    renderApp(<SavedBoard />);
    await screen.findByText("Deal 1");

    card("Deal 1").focus();
    await user().keyboard("[Space]");
    await user().keyboard("[ArrowRight]");
    await user().keyboard("[Space]");
    await waitFor(() => expect(cardNames("qualified")).toEqual(["Deal 2", "Deal 1"]));

    answer();
    await waitFor(() => expect(cardNames("new")).toEqual(["Deal 1"]));
    expect(cardNames("qualified")).toEqual(["Deal 2"]);
    expect(figuresOf("new")).toEqual({ count: "1", value: "$2,000", expected: "Expected $100" });
  });
});
