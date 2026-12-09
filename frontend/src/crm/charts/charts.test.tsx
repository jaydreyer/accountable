import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { renderApp } from "../../test-utils";
import type { Dashboard } from "../queries";
import { StageChip, StatusChip } from "../StageChip";
import { ChartTooltip } from "./ChartTooltip";
import { DealsWonChart } from "./DealsWonChart";
import { MonthsTable } from "./MonthsTable";
import { PipelineBand } from "./PipelineBand";
import { RevenueChart } from "./RevenueChart";
import { SalesFunnel } from "./SalesFunnel";

const LABELS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const REVENUE = [12000, 0, 18500, 22000, 9000, 31000, 27500, 15000, 40000, 36000, 28000, 11000];
const DEALS = [2, 0, 3, 4, 1, 5, 4, 2, 7, 6, 4, 2];

const MONTHS: Dashboard["months"] = LABELS.map((label, index) => ({
  month: `2026-${String(index + 1).padStart(2, "0")}`,
  label,
  revenue: REVENUE[index],
  deals: DEALS[index],
}));

const FUNNEL: Dashboard["funnel"] = [
  { stage: "new", value: 100000, carried: null },
  { stage: "qualified", value: 50000, carried: 50 },
  { stage: "proposal", value: 25000, carried: 50 },
  { stage: "negotiation", value: 10000, carried: 40 },
  { stage: "won", value: 5000, carried: 50 },
];

const WIDTH = 600;
const HEIGHT = 300;

/** jsdom never lays anything out, so the charts are told their size the way a browser would. */
function giveChartsASize(width = WIDTH, height = HEIGHT) {
  const disconnect = vi.fn();
  vi.stubGlobal(
    "ResizeObserver",
    class {
      constructor(private readonly report: ResizeObserverCallback) {}
      observe() {
        this.report([{ contentRect: { width, height } } as ResizeObserverEntry], this as unknown as ResizeObserver);
      }
      unobserve() {}
      disconnect = disconnect;
    },
  );
  return { disconnect };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

function texts(container: Element) {
  return [...container.querySelectorAll("text")].map((text) => text.textContent);
}

function tooltip(container: Element) {
  return container.querySelector(".recharts-tooltip-wrapper")!.textContent;
}

/** Recharts lets the keyboard step through the points, which shows each one's tooltip. */
function focusChart(container: Element) {
  const surface = container.querySelector<SVGElement>("svg.recharts-surface")!;
  act(() => surface.focus());
  return {
    step(key: "ArrowLeft" | "ArrowRight", times = 1) {
      for (let press = 0; press < times; press += 1) fireEvent.keyDown(surface, { key });
    },
  };
}

function numbers(path: string) {
  return path.match(/-?\d+(\.\d+)?/g)!.map(Number);
}

describe("the revenue chart", () => {
  it("describes itself, ending on this month so far", () => {
    giveChartsASize();
    render(<RevenueChart months={MONTHS} />);
    expect(screen.getByRole("img").getAttribute("aria-label")).toBe(
      "Revenue won per month for the last 12 months, ending at $11,000 so far this month",
    );
  });

  it("labels every month, and lines up the first and last with the margins", () => {
    giveChartsASize();
    const { container } = render(<RevenueChart months={MONTHS} />);
    const ticks = [...container.querySelectorAll(".recharts-xAxis-tick-labels text")];
    expect(ticks.map((tick) => tick.textContent)).toEqual(LABELS);
    expect(Number(ticks[0].getAttribute("x"))).toBeCloseTo(36, 3);
    expect(Number(ticks[11].getAttribute("x"))).toBeCloseTo(WIDTH - 64, 3);
  });

  it("rounds its money axis up to a tidy top, shortened with the currency", () => {
    giveChartsASize();
    const { container } = render(<RevenueChart months={MONTHS} />);
    // $40,000 is the best month, so the axis tops out at $50k in quarters.
    expect(texts(container.querySelector(".recharts-yAxis-tick-labels")!)).toEqual([
      "$12.5k",
      "$25k",
      "$37.5k",
      "$50k",
    ]);
  });

  it.each([
    [900, "$1k"],
    [1500, "$2k"],
    [2400, "$2.5k"],
    [10000, "$10k"],
  ])("tops out at a tidy figure above a best month of %i", (best, top) => {
    giveChartsASize();
    const months = MONTHS.map((month, index) => ({ ...month, revenue: index === 3 ? best : 0 }));
    const { container } = render(<RevenueChart months={months} />);
    expect(texts(container.querySelector(".recharts-yAxis-tick-labels")!).at(-1)).toBe(top);
  });

  it("dashes only the last segment, and marks this month with a dot", () => {
    giveChartsASize();
    const { container } = render(<RevenueChart months={MONTHS} />);
    const [solid, dashed] = [...container.querySelectorAll(".recharts-line-curve")].map((line) =>
      numbers(line.getAttribute("d")!),
    );
    // A month is 500px / 11 across. The solid line runs January to November, and the
    // dashed one November to December.
    const xs = (points: number[]) => points.filter((_value, index) => index % 2 === 0);
    expect(xs(solid)[0]).toBeCloseTo(36, 3);
    expect(xs(solid).at(-1)).toBeCloseTo(36 + (500 / 11) * 10, 3);
    expect(xs(dashed)).toHaveLength(2);
    expect(xs(dashed)[0]).toBeCloseTo(36 + (500 / 11) * 10, 3);
    expect(xs(dashed)[1]).toBeCloseTo(WIDTH - 64, 3);
    const dots = container.querySelectorAll("circle");
    expect(dots).toHaveLength(1);
    expect(Number(dots[0].getAttribute("cx"))).toBeCloseTo(WIDTH - 64, 3);
  });

  it("shows each month's revenue on hover, and this month as so far", () => {
    giveChartsASize();
    const { container } = render(<RevenueChart months={MONTHS} />);
    const chart = focusChart(container);
    // The first point is the fill running out to the panel's edge, which has no tooltip.
    expect(tooltip(container)).toBe("");
    chart.step("ArrowRight");
    expect(tooltip(container)).toBe("$12,000Jan");
    chart.step("ArrowRight");
    expect(tooltip(container)).toBe("$0Feb");
    chart.step("ArrowRight", 10);
    expect(tooltip(container)).toBe("$11,000Dec so far");
  });

  it("draws nothing until it has room, but keeps the table", () => {
    giveChartsASize(80, 40);
    const { container } = render(<RevenueChart months={MONTHS} />);
    expect(container.querySelector("svg")).toBeNull();
    expect(screen.getByRole("table", { name: "Revenue and deals won per month" })).toBeTruthy();
  });
});

describe("the deals won chart", () => {
  it("describes itself with this month so far", () => {
    giveChartsASize();
    render(<DealsWonChart months={MONTHS} />);
    expect(screen.getByRole("img").getAttribute("aria-label")).toBe(
      "Deals won per month for the last 12 months, with 2 so far this month",
    );
  });

  it("labels every other month, counting back from this one", () => {
    giveChartsASize();
    const { container } = render(<DealsWonChart months={MONTHS} />);
    expect(texts(container.querySelector(".recharts-xAxis-tick-labels")!)).toEqual([
      "Feb",
      "Apr",
      "Jun",
      "Aug",
      "Oct",
      "Dec",
    ]);
  });

  it("counts in whole steps, three at most, reaching the tallest bar", () => {
    giveChartsASize();
    const { container } = render(<DealsWonChart months={MONTHS} />);
    expect(texts(container.querySelector(".recharts-yAxis-tick-labels")!)).toEqual(["3", "6", "9"]);
  });

  it("steps by one when few deals were won", () => {
    giveChartsASize();
    const months = MONTHS.map((month, index) => ({ ...month, deals: index === 4 ? 2 : 0 }));
    const { container } = render(<DealsWonChart months={months} />);
    expect(texts(container.querySelector(".recharts-yAxis-tick-labels")!)).toEqual(["1", "2"]);
  });

  it("sizes the bars to the axis and tints this month's", () => {
    giveChartsASize();
    const { container } = render(<DealsWonChart months={MONTHS} />);
    const bars = [...container.querySelectorAll<SVGPathElement>("path.recharts-rectangle")];
    // The plot is 244px tall, from 0 to 9 deals.
    const tallest = Math.max(...bars.map((bar) => Number(bar.getAttribute("height"))));
    expect(tallest).toBeCloseTo((244 * 7) / 9, 3);
    const current = bars.at(-1)!;
    expect(current.getAttribute("fill")).toBe("var(--color-bar-soft)");
    expect(Number(current.getAttribute("height"))).toBeCloseTo((244 * 2) / 9, 3);
    expect(bars.slice(0, -1).every((bar) => bar.getAttribute("fill") === "var(--color-won)")).toBe(true);
  });

  it("labels only this month's bar as so far, at the right edge", () => {
    giveChartsASize();
    render(<DealsWonChart months={MONTHS} />);
    const label = screen.getByText("so far");
    expect(screen.getAllByText("so far")).toHaveLength(1);
    expect(label.getAttribute("x")).toBe(String(WIDTH - 6));
  });

  it("shows each month's count on hover, and this month as so far", () => {
    giveChartsASize();
    const { container } = render(<DealsWonChart months={MONTHS} />);
    const chart = focusChart(container);
    expect(tooltip(container)).toBe("2 dealsJan");
    chart.step("ArrowRight");
    expect(tooltip(container)).toBe("0 dealsFeb");
    chart.step("ArrowRight", 3);
    expect(tooltip(container)).toBe("1 dealMay");
    chart.step("ArrowRight", 7);
    expect(tooltip(container)).toBe("2 dealsDec so far");
  });

  it("draws nothing until it has a size", () => {
    giveChartsASize(0, 0);
    const { container } = render(<DealsWonChart months={MONTHS} />);
    expect(container.querySelector("svg")).toBeNull();
  });

  it("stops watching its size once it's gone", () => {
    const { disconnect } = giveChartsASize();
    const { unmount } = render(<DealsWonChart months={MONTHS} />);
    unmount();
    expect(disconnect).toHaveBeenCalled();
  });
});

describe("the sales funnel", () => {
  it("describes the value reaching each stage", () => {
    giveChartsASize();
    render(<SalesFunnel stages={FUNNEL} />);
    expect(screen.getByRole("img").getAttribute("aria-label")).toBe(
      "Sales funnel, value reaching each stage: New $100,000, Qualified $50,000, Proposal $25,000, Negotiation $10,000, Won $5,000",
    );
  });

  it("names each stage inside its segment, with its value to the right", () => {
    giveChartsASize();
    const { container } = render(<SalesFunnel stages={FUNNEL} />);
    const segments = [...container.querySelectorAll(".recharts-funnel-trapezoid")];
    expect(segments.map((segment) => texts(segment).slice(0, 2))).toEqual([
      ["New", "$100,000"],
      ["Qualified", "$50,000"],
      ["Proposal", "$25,000"],
      ["Negotiation", "$10,000"],
      ["Won", "$5,000"],
    ]);
  });

  it("makes each segment's top as wide as the value that reached it, narrowing to a spout", () => {
    giveChartsASize();
    const { container } = render(<SalesFunnel stages={FUNNEL} />);
    const paths = [...container.querySelectorAll(".recharts-funnel-trapezoid path")].map((path) =>
      numbers(path.getAttribute("d")!),
    );
    // The funnel is 404px wide with its middle at 202. There's 398px for the widest
    // stage, and each row is 59.2px, of which 51.2px is the segment itself.
    const row = 59.2;
    const body = 51.2;
    const tops = [398, 199, 100, 100, 60];
    const ends = [...tops.slice(1), 60 * 0.68];
    paths.forEach(([leftTop, top, rightTop, , rightBottom, bottom], index) => {
      expect(top).toBeCloseTo(3 + index * row, 5);
      expect(bottom).toBeCloseTo(3 + index * row + body, 5);
      expect(rightTop - leftTop).toBeCloseTo(tops[index], 5);
      const lower = tops[index] / 2 + (ends[index] / 2 - tops[index] / 2) * (body / row);
      expect(rightBottom - 202).toBeCloseTo(lower, 5);
    });
  });

  it("puts the share carried forward in a pill at each join", () => {
    giveChartsASize();
    const { container } = render(<SalesFunnel stages={FUNNEL} />);
    const segments = [...container.querySelectorAll(".recharts-funnel-trapezoid")];
    expect(segments[0].querySelector("rect")).toBeNull();
    expect(segments.slice(1).map((segment) => segment.querySelector("text:last-of-type")!.textContent)).toEqual([
      "50%",
      "50%",
      "40%",
      "50%",
    ]);
    // Level with the join between Proposal and the stage above it.
    const pill = segments[2].querySelector("rect")!;
    expect(Number(pill.getAttribute("y")) + 11).toBeCloseTo(3 + 2 * 59.2 - 4, 5);
    expect(pill.getAttribute("x")).toBe(String(WIDTH - 52));
  });

  it("shows a stage's value on hover", () => {
    giveChartsASize();
    const { container } = render(<SalesFunnel stages={FUNNEL} />);
    fireEvent.mouseEnter(container.querySelectorAll(".recharts-funnel-trapezoid")[1]);
    expect(tooltip(container)).toBe("$50,000reached Qualified");
  });

  it("draws nothing when there's no room beside it for the figures", () => {
    giveChartsASize(196, HEIGHT);
    const { container } = render(<SalesFunnel stages={FUNNEL} />);
    expect(container.querySelector("svg")).toBeNull();
    expect(screen.getByRole("img")).toBeTruthy();
  });
});

describe("the pipeline band", () => {
  const BAND: Dashboard["band"] = [
    { stage: "new", value: 48000, count: 6 },
    { stage: "qualified", value: 0, count: 0 },
    { stage: "proposal", value: 12500, count: 1 },
    { stage: "negotiation", value: 90000, count: 3 },
  ];

  it("links to the pipeline", () => {
    renderApp(<PipelineBand stages={BAND} />);
    expect(screen.getByRole("link", { name: "Open the pipeline" }).getAttribute("href")).toBe("/pipeline");
  });

  it("shows each stage's name, value and deal count, sized by value", () => {
    renderApp(<PipelineBand stages={BAND} />);
    const blocks = BAND.map((stage) => screen.getByTestId(`band-${stage.stage}`));
    expect(blocks.map((block) => block.textContent)).toEqual([
      "New$48,0006 deals",
      "Qualified$00 deals",
      "Proposal$12,5001 deal",
      "Negotiation$90,0003 deals",
    ]);
    expect(blocks.map((block) => block.style.flex)).toEqual(["48000 1 0px", "0 1 0px", "12500 1 0px", "90000 1 0px"]);
    expect(blocks[0].style.background).toBe("var(--color-sea-green)");
    expect(blocks[3].style.color).toBe("var(--color-on-strong)");
  });

  it("shares the room equally when there's nothing open", () => {
    renderApp(<PipelineBand stages={BAND.map((stage) => ({ ...stage, value: 0, count: 0 }))} />);
    const flex = BAND.map((stage) => screen.getByTestId(`band-${stage.stage}`).style.flex);
    expect(flex).toEqual(["1 1 0px", "1 1 0px", "1 1 0px", "1 1 0px"]);
    expect(screen.getByTestId("band-new").textContent).toBe("New$00 deals");
  });
});

describe("the months table", () => {
  it("lists every month's revenue and deals won, under its caption", () => {
    render(<MonthsTable months={MONTHS.slice(0, 3)} caption="Revenue and deals won per month" />);
    const table = screen.getByRole("table", { name: "Revenue and deals won per month" });
    const rows = within(table)
      .getAllByRole("row")
      .map((row) => [...row.querySelectorAll("th, td")].map((cell) => cell.textContent));
    expect(rows).toEqual([
      ["Month", "Revenue won", "Deals won"],
      ["Jan", "$12,000", "2"],
      ["Feb", "$0", "0"],
      ["Mar", "$18,500", "3"],
    ]);
  });
});

describe("a chart tooltip", () => {
  it("leads with the value, then the label", () => {
    const { container } = render(<ChartTooltip value="$4,200" label="Mar" />);
    const [value, label] = container.firstElementChild!.children;
    expect(value.textContent).toBe("$4,200");
    expect(label.textContent).toBe("Mar");
  });
});

describe("stage and status chips", () => {
  it.each([
    ["new", "New", "bg-sea-green"],
    ["qualified", "Qualified", "bg-marigold"],
    ["proposal", "Proposal", "bg-coral"],
    ["negotiation", "Negotiation", "bg-chip-info"],
    ["won", "Won", "bg-won"],
    ["lost", "Lost", "bg-chip-alert"],
  ] as const)("names the %s stage in its color", (stage, name, color) => {
    render(<StageChip stage={stage} />);
    expect(screen.getByText(name).className).toContain(color);
  });

  it.each([
    ["lead", "Lead", "bg-coral"],
    ["qualified", "Qualified", "bg-marigold"],
    ["customer", "Customer", "bg-sea-green"],
  ] as const)("names the %s status in its color", (status, name, color) => {
    render(<StatusChip status={status} />);
    expect(screen.getByText(name).className).toContain(color);
  });
});
