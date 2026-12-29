const two = (value: number): string => String(value).padStart(2, "0");

/**
 * Today on the visitor's own clock, `YYYY-MM-DD`. From `Date` itself: asking Intl for the time zone first takes a phone
 * 15 ms each time, and the landing page asks while it starts.
 */
export function browserDate(now = new Date()): string {
  return `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
}
