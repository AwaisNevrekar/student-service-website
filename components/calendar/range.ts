import { addDays, weekdayOf } from "@/lib/logic/time";

/** Which days a view shows. Shared by the page on the server and the calendar in the browser. */

export const VIEWS = ["month", "week", "agenda"] as const;
export type View = (typeof VIEWS)[number];

export const isView = (value: string | null | undefined): value is View => VIEWS.some((view) => view === value);

/** Whole days in the account's time zone, starting at `from`, YYYY-MM-DD. */
export interface Span {
  from: string;
  days: number;
}

export const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"] as const;
const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
] as const;

/** A real day the calendar can show. The years keep every range inside what GET /api/events accepts. */
export function isDay(value: string | null | undefined): value is string {
  if (!value || !/^20\d\d-\d\d-\d\d$/.test(value) || value < "2001" || value >= "2099") return false;
  try {
    return addDays(value, 0) === value;
  } catch {
    return false; // 30 February
  }
}

export function weekFrom(date: string, weekStart: number): string {
  return addDays(date, -((weekdayOf(date) - weekStart + 7) % 7));
}

export function spanOf(view: View, date: string, weekStart: number): Span {
  if (view === "agenda") return { from: date, days: 28 };
  if (view === "week") return { from: weekFrom(date, weekStart), days: 7 };
  return { from: weekFrom(`${date.slice(0, 8)}01`, weekStart), days: 42 };
}

export const daysOf = ({ from, days }: Span): string[] => Array.from({ length: days }, (_, i) => addDays(from, i));

export const covers = (outer: Span, inner: Span): boolean =>
  outer.from <= inner.from && addDays(outer.from, outer.days) >= addDays(inner.from, inner.days);

/** The same day number, or the last day of a shorter month. */
export function addMonths(date: string, months: number, dayNumber = Number(date.slice(8))): string {
  const at = Number(date.slice(0, 4)) * 12 + Number(date.slice(5, 7)) - 1 + months;
  const last = new Date(Date.UTC(Math.floor(at / 12), (at % 12) + 1, 0)).getUTCDate();
  const two = (value: number) => String(value).padStart(2, "0");
  return `${Math.floor(at / 12)}-${two((at % 12) + 1)}-${two(Math.min(dayNumber, last))}`;
}

/** One press on "previous" (-1) or "next" (1). */
export const stepFrom = (view: View, date: string, direction: -1 | 1, dayNumber?: number): string =>
  view === "month" ? addMonths(date, direction, dayNumber) : addDays(date, direction * (view === "week" ? 7 : 28));

/** "December 2026" */
export const monthTitle = (date: string): string => `${MONTH_NAMES[Number(date.slice(5, 7)) - 1]} ${date.slice(0, 4)}`;

/** "Monday 28 December 2026", for screen readers. */
export const longDate = (date: string): string => `${DAY_NAMES[weekdayOf(date)]} ${Number(date.slice(8))} ${monthTitle(date)}`;
