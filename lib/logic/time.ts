/**
 * Time zone maths with Intl only, CONTRACT section 4.4.
 *
 * Local wall times around a clock change follow RFC 5545 (Temporal "compatible"):
 * - a time that does not exist (clocks jump forward) moves forward by the size of the jump,
 *   so 01:30 in London on the spring change becomes 02:30;
 * - a time that happens twice (clocks go back) means the first of the two.
 *
 * Local dates are "YYYY-MM-DD" strings. Weekdays are 0 (Sunday) to 6.
 */

const MINUTE = 60_000;
const DAY = 86_400_000;

export interface LocalParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
  weekday: number;
}

export interface MeetingRule {
  weekday: number;
  startMinute: number;
  endMinute: number;
  startsOn?: string | null;
  endsOn?: string | null;
}

export interface Occurrence<M extends MeetingRule> {
  meeting: M;
  date: string;
  startsAt: Date;
  endsAt: Date;
}

const formatters = new Map<string, Intl.DateTimeFormat>();

/** Throws RangeError for an unknown zone. */
function formatter(timeZone: string): Intl.DateTimeFormat {
  let found = formatters.get(timeZone);
  if (!found) {
    found = new Intl.DateTimeFormat("en-US", {
      timeZone,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
    formatters.set(timeZone, found);
  }
  return found;
}

export function isValidTimeZone(timeZone: string): boolean {
  if (!timeZone) return false;
  try {
    formatter(timeZone);
    return true;
  } catch {
    return false;
  }
}

export function localParts(instant: Date, timeZone: string): LocalParts {
  const values: Partial<Record<Intl.DateTimeFormatPartTypes, number>> = {};
  for (const part of formatter(timeZone).formatToParts(instant)) values[part.type] = Number(part.value);
  const { year = 0, month = 0, day = 0, hour = 0, minute = 0, second = 0 } = values;
  return { year, month, day, hour, minute, second, weekday: new Date(Date.UTC(year, month - 1, day)).getUTCDay() };
}

/** Local minus UTC, in milliseconds, at an instant. */
function offsetAt(instant: number, timeZone: string): number {
  const whole = Math.floor(instant / 1000) * 1000;
  const p = localParts(new Date(whole), timeZone);
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - whole;
}

/** UTC midnight of a calendar date, for date arithmetic only. */
function dateToUtc(date: string): number {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (match) {
    const value = Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
    if (new Date(value).toISOString().startsWith(date)) return value;
  }
  throw new RangeError("Invalid date, expected YYYY-MM-DD");
}

export function addDays(date: string, days: number): string {
  return new Date(dateToUtc(date) + days * DAY).toISOString().slice(0, 10);
}

export function weekdayOf(date: string): number {
  return new Date(dateToUtc(date)).getUTCDay();
}

export function localDate(instant: Date, timeZone: string): string {
  const p = localParts(instant, timeZone);
  return `${String(p.year).padStart(4, "0")}-${String(p.month).padStart(2, "0")}-${String(p.day).padStart(2, "0")}`;
}

/** The UTC instant of a wall time, `minuteOfDay` minutes after local midnight. */
export function zonedTimeToUtc(date: string, minuteOfDay: number, timeZone: string): Date {
  const wall = dateToUtc(date) + minuteOfDay * MINUTE;
  // The offsets in force well before and well after cover any single clock change.
  const before = offsetAt(wall - 1.5 * DAY, timeZone);
  const after = offsetAt(wall + 1.5 * DAY, timeZone);
  const matches = [before, after].map((o) => wall - o).filter((t) => t + offsetAt(t, timeZone) === wall);
  return new Date(matches.length > 0 ? Math.min(...matches) : wall - before);
}

/** Start (inclusive) and end (exclusive) of a local day. A day can last 23 or 25 hours. */
export function localDayBounds(date: string, timeZone: string): { start: Date; end: Date } {
  return { start: zonedTimeToUtc(date, 0, timeZone), end: zonedTimeToUtc(addDays(date, 1), 0, timeZone) };
}

/** Weekly classes that overlap [from, to), sorted by start. startsOn and endsOn are inclusive. */
export function expandMeetings<M extends MeetingRule>(
  meetings: readonly M[],
  from: Date,
  to: Date,
  timeZone: string,
): Occurrence<M>[] {
  const result: Occurrence<M>[] = [];
  if (meetings.length === 0 || !(from.getTime() < to.getTime())) return result;
  const last = localDate(to, timeZone);
  // Start one day early for a class that runs past midnight.
  for (let date = addDays(localDate(from, timeZone), -1); date <= last; date = addDays(date, 1)) {
    const weekday = weekdayOf(date);
    // Many classes start at the same minute, and working out an instant is slow.
    const instants = new Map<number, Date>();
    const at = (minute: number): Date => {
      const instant = instants.get(minute) ?? zonedTimeToUtc(date, minute, timeZone);
      instants.set(minute, instant);
      return instant;
    };
    for (const meeting of meetings) {
      if (meeting.weekday !== weekday) continue;
      if (meeting.startsOn && date < meeting.startsOn) continue;
      if (meeting.endsOn && date > meeting.endsOn) continue;
      const startsAt = at(meeting.startMinute);
      let endsAt = at(meeting.endMinute);
      const length = Math.max(0, meeting.endMinute - meeting.startMinute) * MINUTE;
      // A start inside a skipped hour can be pushed past the end.
      if (endsAt <= startsAt) endsAt = new Date(startsAt.getTime() + length);
      if (startsAt < to && (endsAt > from || startsAt >= from)) result.push({ meeting, date, startsAt, endsAt });
    }
  }
  return result.sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime());
}

/** "Today", "Tomorrow", "Yesterday", "in 3 days", "3 days ago", by calendar day in the zone. */
export function relativeDayLabel(instant: Date, now: Date, timeZone: string): string {
  const days = (dateToUtc(localDate(instant, timeZone)) - dateToUtc(localDate(now, timeZone))) / DAY;
  if (days === 0) return "Today";
  if (days === 1) return "Tomorrow";
  if (days === -1) return "Yesterday";
  return days > 0 ? `in ${days} days` : `${-days} days ago`;
}
