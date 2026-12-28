import { offsetLabel } from "@/lib/logic";

/** Minutes before the start, the choices that need one press (docs/ux/COPY.md 5.3). */
export const QUICK_OFFSETS = [0, 30, 120, 1440, 4320, 10_080] as const;

/** "1 week, 1 day and 2 hours before", for the middle of a sentence or after "Reminders:". Empty for none. */
export function reminderSentence(offsets: readonly number[], options: { allDay?: boolean } = {}): string {
  const sorted = [...offsets].sort((a, b) => b - a);
  const before = sorted.filter((offset) => offset > 0).map((offset) => offsetLabel(offset).replace(/ before$/, ""));
  const atStart = sorted.includes(0) ? offsetLabel(0, options) : null;
  const join = (words: string[]) => (words.length > 1 ? `${words.slice(0, -1).join(", ")} and ${words.at(-1)}` : (words[0] ?? ""));
  if (before.length === 0) return atStart ?? "";
  const text = `${join(before)} before`;
  return atStart ? `${text}, and ${atStart.charAt(0).toLowerCase()}${atStart.slice(1)}` : text;
}
