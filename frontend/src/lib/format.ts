/** Money, dates and percentages, the way the spec shows them (G4, G5). */
import { format, parseISO } from "date-fns";
import type { Money } from "../api/types";

type Cents = number | Money;
const cents = (value: Cents) => (typeof value === "number" ? value : value.amount);

const whole = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });

/** `$48,200 USD`: whole dollars with the currency. */
export function formatMoney(value: Cents): string {
  return `$${whole.format(Math.round(cents(value) / 100))} USD`;
}

function trim(n: number, digits: number): string {
  return n.toFixed(digits).replace(/\.?0+$/, "");
}

/** `$1.2M USD`, `$950K USD`: shortened for dashboard figures and pipeline totals. */
export function formatMoneyShort(value: Cents, withCurrency = true): string {
  const dollars = Math.round(cents(value) / 100);
  const suffix = withCurrency ? " USD" : "";
  const abs = Math.abs(dollars);
  const sign = dollars < 0 ? "-" : "";
  if (abs >= 999_500) return `${sign}$${trim(abs / 1_000_000, abs >= 9_995_000 ? 1 : 2)}M${suffix}`;
  if (abs >= 1_000) return `${sign}$${Math.round(abs / 1_000)}K${suffix}`;
  return `${sign}$${abs}${suffix}`;
}

/** `Mar 14, 2026` from a calendar date (`2026-03-14`) or a timestamp. */
export function formatDate(value: string): string {
  return format(parseISO(value), "MMM d, yyyy");
}

/** `Mar 14` without the year. */
export function formatShortDate(value: string): string {
  return format(parseISO(value), "MMM d");
}

/** `Mar 14, 2026, 3:30 PM` in the computer's own time zone. */
export function formatDateTime(value: string): string {
  return format(parseISO(value), "MMM d, yyyy, h:mm a");
}

/** `Dec 5, 3:40 PM`, for compact lists. */
export function formatShortDateTime(value: string): string {
  return format(parseISO(value), "MMM d, h:mm a");
}

export function formatPercent(value: number): string {
  return `${trim(value, 1)}%`;
}

export function monthLabel(month: string): string {
  return format(parseISO(`${month}-01`), "MMM");
}

export function monthLongLabel(month: string): string {
  return format(parseISO(`${month}-01`), "MMMM yyyy");
}

export function initials(name: string | null | undefined): string {
  if (!name) return "?";
  const parts = name.trim().split(/\s+/);
  return ((parts[0]?.[0] ?? "") + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase();
}
