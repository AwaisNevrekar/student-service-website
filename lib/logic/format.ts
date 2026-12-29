import { localDate, localParts, weekdayOf } from "./time";

/** The one written form of dates and times (docs/ux/SCREENS.md section 0). Built from parts, so every device agrees. */

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
export const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

const two = (value: number): string => String(value).padStart(2, "0");

/** "Tue 10 Feb", with the year when it is not the year of `today`. Both are local dates, YYYY-MM-DD. Leave `today` out to always get the year. */
export function formatDate(date: string, today?: string): string {
  const [year, month, day] = date.split("-").map(Number) as [number, number, number];
  const text = `${DAYS[weekdayOf(date)]} ${day} ${MONTHS[month - 1]}`;
  return today?.slice(0, 4) === date.slice(0, 4) ? text : `${text} ${year}`;
}

/** The local date of a moment, written like formatDate(). */
export const formatDay = (instant: Date, timeZone: string, today?: string): string =>
  formatDate(localDate(instant, timeZone), today);

/** "09:00" for 540. 1440 is the end of the day, "24:00". */
export const formatMinute = (minuteOfDay: number): string =>
  `${two(Math.floor(minuteOfDay / 60))}:${two(minuteOfDay % 60)}`;

/** "14:05", 24-hour clock, in the zone. */
export function formatTime(instant: Date, timeZone: string): string {
  const { hour, minute } = localParts(instant, timeZone);
  return `${two(hour)}:${two(minute)}`;
}

/** Rounds as on paper: half goes up, so 9.95 is 10. `toFixed` alone works on the binary value and gives 9.9. */
export function rounded(value: number, decimals = 1): number {
  const scale = 10 ** decimals;
  return (Math.sign(value) * Math.round(Number((Math.abs(value) * scale).toPrecision(15)))) / scale;
}

/**
 * "66.7", "1,234.5". The one way a number is written, so a big number and the sentence beside it always agree. By hand,
 * because the first Intl formatter takes a phone about 60 ms while a page starts.
 */
export function decimal(value: number, decimals = 1): string {
  const [whole = "0", rest] = Math.abs(rounded(value, decimals)).toFixed(decimals).split(".");
  const grouped = whole.replace(/\B(?=(\d{3})+$)/g, ",");
  return `${rounded(value, decimals) < 0 ? "-" : ""}${grouped}${rest ? `.${rest}` : ""}`;
}
