import type { Calendar, CalendarEvent, ClassOccurrence } from "@/lib/data/events";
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

type Draft = Omit<Item, "late"> & { day: string; event: CalendarEvent | null };

/** Working out local days is slow, and the same answer is drawn many times. */
const known = new WeakMap<Calendar, Draft[]>();

function draftsOf(data: Calendar, timeZone: string): Draft[] {
  const found = known.get(data);
  if (found) return found;
  const drafts: Draft[] = [];
  for (const lesson of data.classes) {
    drafts.push({
      id: `${lesson.meetingId}.${lesson.heldOn}`,
      day: lesson.heldOn,
      kind: "class",
      title: "",
      course: null,
      location: lesson.location,
      start: formatTime(new Date(lesson.startsAt), timeZone),
      end: formatTime(new Date(lesson.endsAt), timeZone),
      done: false,
      lesson,
      event: null,
    });
  }
  for (const event of data.events) {
    const from = new Date(event.startsAt);
    const to = event.endsAt ? new Date(event.endsAt) : from;
    const first = localDate(from, timeZone);
    // Something that ends at midnight does not touch the next day.
    const last = localDate(event.allDay || to <= from ? to : new Date(to.getTime() - 1), timeZone);
    const shared = {
      id: event.id,
      kind: event.type,
      title: event.title,
      course: event.course,
      location: event.location,
      done: event.completedAt !== null,
      lesson: null,
      event,
    };
    // A year typed wrong must not make thousands of days. No view shows more than 42.
    for (let day = first, n = 0; day <= last && n < 400; day = addDays(day, 1), n += 1) {
      const timed = !event.allDay && (day === first || day === last);
      drafts.push({
        ...shared,
        day,
        start: timed ? (day === first ? formatTime(from, timeZone) : "00:00") : null,
        end: timed && event.endsAt && day === last ? formatTime(to, timeZone) : null,
      });
    }
  }
  // All day first, then by time. A day with the same time twice keeps one order everywhere.
  const order = ({ start, end, title, id }: Draft) => `${start ?? ""} ${end ?? ""} ${title} ${id}`;
  drafts.sort((a, b) => (order(a) < order(b) ? -1 : 1));
  known.set(data, drafts);
  return drafts;
}

export type Drawing = { days: Days; shown: number; hidden: number };

/** The items of a span by day. `hidden` counts what the filter leaves out. */
export function arrange(
  data: Calendar,
  { from, days }: Span,
  { courses, filter, timeZone, now }: { courses: ReadonlyMap<string, CourseLabel>; filter: Filter; timeZone: string; now: Date },
): Drawing {
  const end = addDays(from, days);
  const byDay = new Map<string, Item[]>();
  let shown = 0;
  let hidden = 0;
  for (const { day, event, ...item } of draftsOf(data, timeZone)) {
    if (day < from || day >= end) continue;
    const course = item.lesson ? (courses.get(item.lesson.courseId) ?? null) : item.course;
    if ((filter.type && filter.type !== item.kind) || (filter.course && filter.course !== (item.lesson?.courseId ?? course?.id))) {
      hidden += 1;
      continue;
    }
    shown += 1;
    const list = byDay.get(day) ?? [];
    list.push({
      ...item,
      course,
      title: item.lesson ? (course?.name ?? "This course") : item.title,
      late: event ? isPastDue(event, now, timeZone) : false,
    });
    byDay.set(day, list);
  }
  return { days: byDay, shown, hidden };
}

/** "09:00 to 10:15", "23:59", or "All day". */
export function timeWords({ start, end, kind }: Item): string {
  if (!start) return kind === "assignment" ? "No exact time" : "All day";
  return end ? `${start} to ${end}` : start;
}

/** Everything a drawing says with icons and patterns, in words. */
export function spokenItem(item: Item): string {
  const { kind, title, course, done, late, lesson } = item;
  const status = done ? "Done" : late ? "Past due" : lesson?.attendance ? (lesson.attendance.status === "attended" ? "Attended" : "Missed") : "";
  const place = course && !lesson ? course.code || course.name : "";
  return [title, EVENT_WORDS[kind], timeWords(item), place, status].filter(Boolean).join(", ");
}
