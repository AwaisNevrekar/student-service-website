import type { CalendarEvent } from "@/lib/data/events";
import { localDate } from "@/lib/logic";

/** Late: an assignment, not done, its time has passed. Without an exact time it is late from the next day on. */
export function isPastDue(
  { type, completedAt, startsAt, allDay }: Pick<CalendarEvent, "type" | "completedAt" | "startsAt" | "allDay">,
  now: Date,
  timeZone: string,
): boolean {
  if (type !== "assignment" || completedAt) return false;
  const due = new Date(startsAt);
  return allDay ? localDate(due, timeZone) < localDate(now, timeZone) : due < now;
}
