/** Board figures (P3, P4, S6) and the order of the Won and Lost lists (P1, P2). */
import type { Deal, StageId } from "../api/types";
import { newerFirst } from "./dates";

export interface Totals {
  count: number;
  value: number;
  expected: number;
}

export function expectedCents(deal: Pick<Deal, "value" | "probability">): number {
  return Math.round((deal.value.amount * deal.probability) / 100);
}

export function totals(deals: Deal[]): Totals {
  return deals.reduce(
    (t, d) => ({ count: t.count + 1, value: t.value + d.value.amount, expected: t.expected + expectedCents(d) }),
    { count: 0, value: 0, expected: 0 },
  );
}

export function columnTotals(deals: Deal[], stage: StageId): Totals {
  return totals(deals.filter((d) => d.stage === stage));
}

export function openTotals(deals: Deal[], openStages: StageId[]): Totals {
  return totals(deals.filter((d) => openStages.includes(d.stage)));
}

export function byPosition(deals: Deal[]): Deal[] {
  return [...deals].sort((a, b) => a.position - b.position || a.id.localeCompare(b.id));
}

/** Won and Lost: by close date, newest first, then by when the stage changed. */
export function byCloseDate(deals: Deal[]): Deal[] {
  return [...deals].sort(
    (a, b) =>
      b.close_date.localeCompare(a.close_date) || newerFirst(a.stage_changed_at, b.stage_changed_at),
  );
}

export const CLOSED_LIST_SIZE = 10;

export function closedList(deals: Deal[], stage: StageId, size = CLOSED_LIST_SIZE): { shown: Deal[]; earlier: number } {
  const sorted = byCloseDate(deals.filter((d) => d.stage === stage));
  return { shown: sorted.slice(0, size), earlier: Math.max(0, sorted.length - size) };
}

/**
 * The deal as it will look after a move, for the optimistic update (P5): S2 probability and
 * S4 close dates, the same rules the server applies.
 */
export function applyMove(
  deal: Deal,
  toStage: StageId,
  position: number | undefined,
  rules: { isOpen: (id: string) => boolean; defaultProbability: (id: string) => number },
  today: string,
  addDays: (day: string, days: number) => string,
): Deal {
  const next: Deal = { ...deal };
  if (toStage !== deal.stage) {
    next.stage = toStage;
    next.probability = rules.defaultProbability(toStage);
    if (!rules.isOpen(toStage)) next.close_date = today;
    else if (!rules.isOpen(deal.stage)) next.close_date = addDays(today, 30);
    next.stage_changed_at = new Date().toISOString();
  }
  if (rules.isOpen(toStage) && position !== undefined) next.position = position;
  next.expected_revenue = { amount: expectedCents(next), currency: "USD" };
  return next;
}
