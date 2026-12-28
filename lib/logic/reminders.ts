/** Reminder timing and edit diffs, CONTRACT sections 4.3 and 8. */
import { localDate, zonedTimeToUtc } from "./time";

/** All-day events count from 09:00 local time. */
export const ALL_DAY_REMINDER_MINUTE = 9 * 60;

export interface ReminderEvent {
  startsAt: Date;
  allDay: boolean;
}

export interface PlannedReminder {
  offsetMinutes: number;
  remindAt: Date;
  isPast: boolean;
}

export interface ExistingReminder {
  offsetMinutes: number;
  remindAt: Date;
  skippedAt: Date | null;
}

export interface NewReminder {
  offsetMinutes: number;
  remindAt: Date;
  skippedAt: Date | null;
}

export interface ReminderDiff<T extends ExistingReminder> {
  add: NewReminder[];
  remove: T[];
  /** The existing row with its new remindAt and skippedAt. */
  reschedule: T[];
  /** Rows that must not be written at all. */
  keep: T[];
}

export function remindAt(startsAt: Date, offsetMinutes: number): Date {
  return new Date(startsAt.getTime() - offsetMinutes * 60_000);
}

/** The instant that offsets count back from. */
export function reminderBase(event: ReminderEvent, timeZone: string): Date {
  if (!event.allDay) return event.startsAt;
  return zonedTimeToUtc(localDate(event.startsAt, timeZone), ALL_DAY_REMINDER_MINUTE, timeZone);
}

/** One reminder per distinct offset, earliest first. `isPast` means strictly before `now`. */
export function planReminders(
  event: ReminderEvent,
  offsets: readonly number[],
  timeZone: string,
  now: Date,
): PlannedReminder[] {
  const base = reminderBase(event, timeZone);
  return [...new Set(offsets)]
    .sort((a, b) => b - a)
    .map((offsetMinutes) => {
      const at = remindAt(base, offsetMinutes);
      return { offsetMinutes, remindAt: at, isPast: at.getTime() < now.getTime() };
    });
}

/** Matches by offset, which is unique for an event. */
export function diffReminders<T extends ExistingReminder>(
  existing: readonly T[],
  planned: readonly PlannedReminder[],
  now: Date,
): ReminderDiff<T> {
  const diff: ReminderDiff<T> = { add: [], remove: [], reschedule: [], keep: [] };
  const left = new Map(existing.map((row) => [row.offsetMinutes, row]));
  for (const next of planned) {
    const row = left.get(next.offsetMinutes);
    left.delete(next.offsetMinutes);
    const skippedAt = next.isPast ? now : null;
    if (!row) diff.add.push({ offsetMinutes: next.offsetMinutes, remindAt: next.remindAt, skippedAt });
    else if (row.remindAt.getTime() === next.remindAt.getTime()) diff.keep.push(row);
    else diff.reschedule.push({ ...row, remindAt: next.remindAt, skippedAt });
  }
  diff.remove = [...left.values()];
  return diff;
}

const UNITS = [
  ["day", 1440],
  ["hour", 60],
  ["minute", 1],
] as const;

const plural = (count: number, unit: string): string => `${count} ${unit}${count === 1 ? "" : "s"}`;

/** "1 week before", "2 hours before", "At the time". */
export function offsetLabel(offsetMinutes: number, options: { allDay?: boolean } = {}): string {
  if (offsetMinutes <= 0) return options.allDay ? "On the day at 09:00" : "At the time";
  if (offsetMinutes % 10080 === 0) return `${plural(offsetMinutes / 10080, "week")} before`;
  const words: string[] = [];
  let rest = offsetMinutes;
  for (const [unit, size] of UNITS) {
    const count = Math.floor(rest / size);
    if (count > 0) words.push(plural(count, unit));
    rest %= size;
  }
  return `${words.join(" ")} before`;
}
