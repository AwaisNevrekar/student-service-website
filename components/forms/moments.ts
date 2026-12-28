import { formatDay, formatTime, localDate, zonedTimeToUtc } from "@/lib/logic";

/** What the date and time fields hold, "YYYY-MM-DD" and "HH:MM", to and from real moments in the account's zone. */

/** Null when either is missing, half typed or not a real day. */
export function toMoment(date: string, time: string, timeZone: string): Date | null {
  const clock = /^(\d{2}):(\d{2})/.exec(time);
  if (!clock || !date) return null;
  try {
    return zonedTimeToUtc(date, Number(clock[1]) * 60 + Number(clock[2]), timeZone);
  } catch {
    return null; // a year such as 0026, while the student is still typing it
  }
}

export const fromMoment = (iso: string, timeZone: string) => {
  const instant = new Date(iso);
  return { date: localDate(instant, timeZone), time: formatTime(instant, timeZone) };
};

/** "Tue 10 Feb, 23:59", or without the time for all day. The year shows when it is not this year. */
export function writtenMoment(instant: Date, allDay: boolean, timeZone: string): string {
  const day = formatDay(instant, timeZone, localDate(new Date(), timeZone));
  return allDay ? day : `${day}, ${formatTime(instant, timeZone)}`;
}

const minutesOf = (time: string): number => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));

/** Moves a clock time forward, and stops at the end of the day. Empty when there is no room left. */
export function later(time: string, minutes: number): string {
  if (!/^\d{2}:\d{2}/.test(time)) return "";
  const end = Math.min(minutesOf(time) + minutes, 1439);
  if (end <= minutesOf(time)) return "";
  return `${String(Math.floor(end / 60)).padStart(2, "0")}:${String(end % 60).padStart(2, "0")}`;
}

export const minutesBetween = (start: string, end: string): number => minutesOf(end) - minutesOf(start);
