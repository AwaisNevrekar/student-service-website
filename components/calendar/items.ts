import type { Calendar, ClassOccurrence, ListedEvent } from "@/lib/data/events";
import { addDays, formatTime, localDate } from "@/lib/logic";
import { EVENT_WORDS, type EventType } from "@/lib/schemas/events";
import { isPastDue } from "../event/state";
import type { Span } from "./range";

/** What the views draw: every event and weekly class, on each day it touches, in the account's time zone. */

export interface CourseLabel {
  id: string;
  name: string;
  code: string;
  pattern: number;
}

export interface Item {
  /** One event or one class on one day. The same event on two days has the same id. */
  id: string;
  kind: EventType;
  title: string;
  course: CourseLabel | null;
  location: string;
  /** "09:00" on this day. Null: all day, or a day in the middle of something longer. */
  start: string | null;
  end: string | null;
  done: boolean;
  late: boolean;
  /** The weekly class behind it. Null for everything that opens the event panel. */
  lesson: ClassOccurrence | null;
}

export interface Filter {
  course: string | null;
  type: EventType | null;
}

export type Days = ReadonlyMap<string, readonly Item[]>;
export const NOTHING: readonly Item[] = [];

/** An event or a class with the days it touches. */
interface Stay extends Omit<Item, "start" | "end" | "late"> {
  first: string;
  last: string;
  /** The time on the first and on the last day. Null: all day, or no end. */
  opens: string | null;
  closes: string | null;
  event: ListedEvent | null;
}

/** Working out local days is slow, and the same answer is drawn many times. */
const known = new WeakMap<Calendar, Stay[]>();

function staysOf(data: Calendar, timeZone: string): Stay[] {
  const found = known.get(data);
  if (found) return found;
  const stays: Stay[] = [];
  for (const lesson of data.classes) {
    stays.push({
      id: `${lesson.meetingId}.${lesson.heldOn}`,
      kind: "class",
      title: "",
      course: null,
      location: lesson.location,
      done: false,
      lesson,
      event: null,
      first: lesson.heldOn,
      last: lesson.heldOn,
      opens: formatTime(new Date(lesson.startsAt), timeZone),
      closes: formatTime(new Date(lesson.endsAt), timeZone),
    });
  }
  for (const event of data.events) {
    const from = new Date(event.startsAt);
    const to = event.endsAt ? new Date(event.endsAt) : from;
    stays.push({
      id: event.id,
      kind: event.type,
      title: event.title,
      course: event.course,
      location: event.location,
      done: event.completedAt !== null,
      lesson: null,
      event,
      first: localDate(from, timeZone),
      // Something that ends at midnight does not touch the next day.
      last: localDate(event.allDay || to <= from ? to : new Date(to.getTime() - 1), timeZone),
      opens: event.allDay ? null : formatTime(from, timeZone),
      closes: event.allDay || !event.endsAt ? null : formatTime(to, timeZone),
    });
  }
  known.set(data, stays);
  return stays;
}

export type Drawing = { days: Days; shown: number; hidden: number };

/** The items of a span by day. `hidden` counts what the filter leaves out. */
export function arrange(
  data: Calendar,
  { from, days }: Span,
  { courses, filter, timeZone, now }: { courses: ReadonlyMap<string, CourseLabel>; filter: Filter; timeZone: string; now: Date },
): Drawing {
  const stop = addDays(from, days - 1);
  const byDay = new Map<string, Item[]>();
  let shown = 0;
  let hidden = 0;
  for (const { first, last, opens, closes, event, ...item } of staysOf(data, timeZone)) {
    const course = item.lesson ? (courses.get(item.lesson.courseId) ?? null) : item.course;
    const left = (filter.type && filter.type !== item.kind) || (filter.course && filter.course !== (item.lesson?.courseId ?? course?.id));
    const title = item.lesson ? (course?.name ?? "This course") : item.title;
    const late = event ? isPastDue(event, now, timeZone) : false;
    // Only the days on show: an event may last until 2099.
    const until = last < stop ? last : stop;
    for (let day = first > from ? first : from; day <= until; day = addDays(day, 1)) {
      if (left) {
        hidden += 1;
        continue;
      }
      shown += 1;
      const list = byDay.get(day) ?? [];
      const start = opens && (day === first ? opens : day === last ? "00:00" : null);
      list.push({ ...item, course, title, late, start, end: day === last ? closes : null });
      byDay.set(day, list);
    }
  }
  // All day first, then by time. A day with the same time twice keeps one order everywhere.
  const order = ({ start, end, title, id }: Item) => `${start ?? ""} ${end ?? ""} ${title} ${id}`;
  for (const list of byDay.values()) list.sort((a, b) => (order(a) < order(b) ? -1 : 1));
  return { days: byDay, shown, hidden };
}

/** "09:00 to 10:15", "23:59", or "All day". */
export function timeWords({ start, end, kind }: Item): string {
  if (!start) return kind === "assignment" ? "No exact time" : "All day";
  return end ? `${start} to ${end}` : start;
}

/** Everything a drawing says with icons and patterns, in words. A class begins with its code, because its slip shows only that. */
export function spokenItem(item: Item): string {
  const { kind, title, course, done, late, lesson } = item;
  const status = done ? "Done" : late ? "Past due" : lesson?.attendance ? (lesson.attendance.status === "attended" ? "Attended" : "Missed") : "";
  const code = lesson ? course?.code : "";
  const place = course && !lesson ? course.code || course.name : "";
  return [code, title, EVENT_WORDS[kind], timeWords(item), place, status].filter(Boolean).join(", ");
}
