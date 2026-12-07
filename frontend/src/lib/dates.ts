/**
 * "Today" is the computer's local date (spec concern 9). Every function takes `today` as an
 * argument, a `YYYY-MM-DD` string, so tests can pin it either side of midnight.
 */
import { addDays as add, format, parseISO } from "date-fns";

export function today(now: Date = new Date()): string {
  return format(now, "yyyy-MM-dd");
}

export function addDays(day: string, days: number): string {
  return format(add(parseISO(day), days), "yyyy-MM-dd");
}

/** S5: a deal is late if it's in an open stage and its close date is before today. */
export function isLate(closeDate: string, isOpenStage: boolean, todayDate: string): boolean {
  return isOpenStage && closeDate < todayDate;
}

/** A3: a follow-up is overdue if its date is before today and it isn't done. */
export function isOverdue(followUpDate: string | null, done: boolean, todayDate: string): boolean {
  return followUpDate !== null && !done && followUpDate < todayDate;
}

/** DB7: due today or in the next 7 days. */
export function isDueInNextWeek(followUpDate: string | null, todayDate: string): boolean {
  return followUpDate !== null && followUpDate >= todayDate && followUpDate <= addDays(todayDate, 7);
}

/** A local `datetime-local` input value for now, e.g. `2026-12-06T15:30`. */
export function localDateTimeInput(now: Date = new Date()): string {
  return format(now, "yyyy-MM-dd'T'HH:mm");
}

export function isoToLocalInput(iso: string): string {
  return format(parseISO(iso), "yyyy-MM-dd'T'HH:mm");
}

/** A local `datetime-local` value to a UTC ISO timestamp. */
export function localInputToIso(value: string): string {
  return new Date(value).toISOString();
}

/** Newest first for two API timestamps, which may or may not carry a fraction of a second. */
export function newerFirst(a: string | null, b: string | null): number {
  return (b ? Date.parse(b) : 0) - (a ? Date.parse(a) : 0);
}
