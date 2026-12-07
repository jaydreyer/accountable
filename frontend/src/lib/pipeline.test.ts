import { describe, expect, test } from "vitest";
import { makeDeal, STAGES } from "../test/fixtures";
import { stageInfo } from "../api/stages";
import { addDays } from "./dates";
import { applyMove, byPosition, closedList, columnTotals, expectedCents, openTotals } from "./pipeline";

const usd = (amount: number) => ({ amount, currency: "USD" as const });
const info = stageInfo(STAGES);

describe("totals", () => {
  const deals = [
    makeDeal({ id: "1", stage: "new", value: usd(100_000), probability: 10 }),
    makeDeal({ id: "2", stage: "new", value: usd(300_000), probability: 50 }),
    makeDeal({ id: "3", stage: "proposal", value: usd(200_000), probability: 50 }),
    makeDeal({ id: "4", stage: "won", value: usd(900_000), probability: 100 }),
    makeDeal({ id: "5", stage: "lost", value: usd(500_000), probability: 0 }),
  ];

  test("[S6] expected revenue is value times probability", () => {
    expect(expectedCents(makeDeal({ value: usd(4_820_000), probability: 25 }))).toBe(1_205_000);
  });

  test("[P3] a column's totals count only its own deals", () => {
    expect(columnTotals(deals, "new")).toEqual({ count: 2, value: 400_000, expected: 160_000 });
  });

  test("[P4][S6] the strip totals cover open deals only", () => {
    expect(openTotals(deals, info.openIds)).toEqual({ count: 3, value: 600_000, expected: 260_000 });
  });
});

describe("ordering", () => {
  test("[P2] open columns follow position", () => {
    const deals = [makeDeal({ id: "a", position: 3 }), makeDeal({ id: "b", position: -1 }), makeDeal({ id: "c", position: 1.5 })];
    expect(byPosition(deals).map((d) => d.id)).toEqual(["b", "c", "a"]);
  });

  test("[P1] won and lost lists are newest close date first, ten shown, the rest counted", () => {
    const won = Array.from({ length: 13 }, (_, i) =>
      makeDeal({ id: `w${i}`, stage: "won", close_date: `2026-${String((i % 12) + 1).padStart(2, "0")}-10` }),
    );
    const { shown, earlier } = closedList([...won, makeDeal({ id: "open" })], "won");
    expect(shown).toHaveLength(10);
    expect(earlier).toBe(3);
    expect(shown[0].close_date).toBe("2026-12-10");
    const dates = shown.map((d) => d.close_date);
    expect([...dates].sort().reverse()).toEqual(dates);
  });

  test("[P1] the same close date breaks ties by the latest stage change", () => {
    const a = makeDeal({ id: "a", stage: "won", close_date: "2026-12-06", stage_changed_at: "2026-12-06T09:00:00Z" });
    const b = makeDeal({ id: "b", stage: "won", close_date: "2026-12-06", stage_changed_at: "2026-12-06T11:00:00Z" });
    expect(closedList([a, b], "won").shown.map((d) => d.id)).toEqual(["b", "a"]);
  });
});

describe("applyMove", () => {
  test("[S2][S4][P3] moving to another open stage sets its probability and keeps the date", () => {
    const moved = applyMove(makeDeal({ stage: "qualified", probability: 25 }), "proposal", 0.5, info, "2026-12-06", addDays);
    expect(moved).toMatchObject({ stage: "proposal", probability: 50, position: 0.5, close_date: "2027-01-15" });
    expect(moved.expected_revenue.amount).toBe(500_000);
  });

  test("[S4] moving to Won sets the close date to today", () => {
    expect(applyMove(makeDeal(), "won", undefined, info, "2026-12-06", addDays)).toMatchObject({
      stage: "won",
      probability: 100,
      close_date: "2026-12-06",
    });
  });

  test("[S4] reopening sets the close date 30 days ahead", () => {
    const won = makeDeal({ stage: "won", probability: 100, close_date: "2026-11-01" });
    expect(applyMove(won, "new", 1, info, "2026-12-06", addDays)).toMatchObject({ stage: "new", probability: 10, close_date: "2027-01-05" });
  });
});
