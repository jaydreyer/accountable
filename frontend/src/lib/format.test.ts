import { describe, expect, test } from "vitest";
import { formatDate, formatDateTime, formatMoney, formatMoneyShort, formatPercent, formatShortDate } from "./format";

describe("money", () => {
  test("[G4] full amounts are whole dollars with the currency", () => {
    expect(formatMoney(4_820_000)).toBe("$48,200 USD");
    expect(formatMoney({ amount: 4_820_000, currency: "USD" })).toBe("$48,200 USD");
    expect(formatMoney(0)).toBe("$0 USD");
  });

  test("[G4] short amounts use K and M", () => {
    expect(formatMoneyShort(120_000_000)).toBe("$1.2M USD");
    expect(formatMoneyShort(95_000_000)).toBe("$950K USD");
    expect(formatMoneyShort(0)).toBe("$0 USD");
    expect(formatMoneyShort(95_000_000, false)).toBe("$950K");
  });
});

describe("dates", () => {
  test("[G5] calendar dates read as Mar 14, 2026", () => {
    expect(formatDate("2026-03-14")).toBe("Mar 14, 2026");
    expect(formatShortDate("2026-03-14")).toBe("Mar 14");
  });

  test("[G5] a date with time shows the local time", () => {
    // Built from local parts so the test passes in any time zone.
    const local = new Date(2026, 2, 14, 15, 30).toISOString();
    expect(formatDateTime(local)).toBe("Mar 14, 2026, 3:30 PM");
  });

  test("[G4] percentages drop a trailing zero", () => {
    expect(formatPercent(25)).toBe("25%");
    expect(formatPercent(12.5)).toBe("12.5%");
  });
});
