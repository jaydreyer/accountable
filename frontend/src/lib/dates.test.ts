import { describe, expect, test } from "vitest";
import { isDueInNextWeek, isLate, isOverdue, newerFirst, today } from "./dates";

describe("today", () => {
  test("[S5][A3] today is the local date either side of midnight", () => {
    expect(today(new Date(2026, 11, 6, 23, 59))).toBe("2026-12-06");
    expect(today(new Date(2026, 11, 7, 0, 1))).toBe("2026-12-07");
  });
});

describe("isLate", () => {
  test("[S5][T9] an open deal is late only after its close date", () => {
    expect(isLate("2026-12-05", true, "2026-12-06")).toBe(true);
    expect(isLate("2026-12-06", true, "2026-12-06")).toBe(false);
    expect(isLate("2026-12-07", true, "2026-12-06")).toBe(false);
  });

  test("[S5][T9] won and lost deals are never late", () => {
    expect(isLate("2026-01-01", false, "2026-12-06")).toBe(false);
  });

  test("[S5] the same deal turns late when today passes midnight", () => {
    expect(isLate("2026-12-06", true, today(new Date(2026, 11, 6, 23, 59)))).toBe(false);
    expect(isLate("2026-12-06", true, today(new Date(2026, 11, 7, 0, 1)))).toBe(true);
  });
});

describe("isOverdue", () => {
  test("[A3] a follow-up is overdue after its date unless done", () => {
    expect(isOverdue("2026-12-05", false, "2026-12-06")).toBe(true);
    expect(isOverdue("2026-12-06", false, "2026-12-06")).toBe(false);
    expect(isOverdue("2026-12-05", true, "2026-12-06")).toBe(false);
    expect(isOverdue(null, false, "2026-12-06")).toBe(false);
  });
});

describe("isDueInNextWeek", () => {
  test("[A3][DB7] due from today up to seven days ahead", () => {
    expect(isDueInNextWeek("2026-12-06", "2026-12-06")).toBe(true);
    expect(isDueInNextWeek("2026-12-13", "2026-12-06")).toBe(true);
    expect(isDueInNextWeek("2026-12-14", "2026-12-06")).toBe(false);
    expect(isDueInNextWeek("2026-12-05", "2026-12-06")).toBe(false);
    expect(isDueInNextWeek(null, "2026-12-06")).toBe(false);
  });
});

describe("newerFirst", () => {
  test("[R4] timestamps with and without a fraction of a second sort by time, not as text", () => {
    const times = ["2026-12-06T18:09:00Z", "2026-12-06T18:09:00.500000Z", "2026-12-06T18:08:59.900000Z"];
    expect([...times].sort(newerFirst)).toEqual(["2026-12-06T18:09:00.500000Z", "2026-12-06T18:09:00Z", "2026-12-06T18:08:59.900000Z"]);
  });
});
