import "server-only";
import { and, eq, gt, gte, isNull } from "drizzle-orm";
import { classMeetings, courses, eventReminders, events, users } from "@/db/schema";
import { BRAND } from "@/lib/brand";
import { db } from "@/lib/db";
import { ApiError } from "@/lib/http/errors";
import { addDays, buildIcs, localDate, localDayBounds } from "@/lib/logic";

/** Keeps a term with a mistyped year from filling the file. */
const MAX_DAYS_AWAY = 366;
/** Vercel refuses an answer over 4.5 MB. Only thousands of events with long notes get there. */
const MAX_BYTES = 4 * 1024 * 1024;

export interface CalendarFile {
  filename: string;
  /** iCalendar text (RFC 5545). */
  content: string;
}

/**
 * Every event of the student, done or not, and the weekly classes of active courses. The reminders that are still to
 * come go along as alarms, except for a finished event, which has none in the app either. A class time is
 * included when its last date is set and not over: without one, the file would need an end we do not know.
 * A file over 4 MB is made again without the notes: every date matters more than the notes of some.
 */
export async function exportCalendar(userId: string, now: Date = new Date()): Promise<CalendarFile> {
  const [student] = await db().select({ timezone: users.timezone }).from(users).where(eq(users.id, userId));
  if (!student) throw new ApiError("unauthenticated");
  const { timezone } = student;
  const today = localDate(now, timezone);

  const [rows, reminders, meetings] = await Promise.all([
    db()
      .select({
        id: events.id,
        title: events.title,
        startsAt: events.startsAt,
        endsAt: events.endsAt,
        allDay: events.allDay,
        notes: events.notes,
        location: events.location,
        completedAt: events.completedAt,
      })
      .from(events)
      .where(eq(events.userId, userId))
      .orderBy(events.startsAt, events.id),
    db()
      .select({ eventId: eventReminders.eventId, remindAt: eventReminders.remindAt })
      .from(eventReminders)
      .where(and(eq(eventReminders.userId, userId), gt(eventReminders.remindAt, now))),
    db()
      .select({
        id: classMeetings.id,
        title: courses.name,
        location: classMeetings.location,
        weekday: classMeetings.weekday,
        startMinute: classMeetings.startMinute,
        endMinute: classMeetings.endMinute,
        startsOn: classMeetings.startsOn,
        endsOn: classMeetings.endsOn,
      })
      .from(classMeetings)
      .innerJoin(courses, and(eq(courses.id, classMeetings.courseId), eq(courses.userId, classMeetings.userId)))
      .where(and(eq(classMeetings.userId, userId), isNull(courses.archivedAt), gte(classMeetings.endsOn, today)))
      .orderBy(classMeetings.id),
  ]);

  const byEvent = new Map<string, Date[]>();
  for (const { eventId, remindAt } of reminders) {
    const moments = byEvent.get(eventId);
    if (moments) moments.push(remindAt);
    else byEvent.set(eventId, [remindAt]);
  }
  const items = rows.map(({ completedAt, ...event }) => ({
    ...event,
    reminders: completedAt ? [] : byEvent.get(event.id),
  }));

  // From the first class of the term; from today when only the last one is known.
  const classes = meetings.map((meeting) => ({ ...meeting, startsOn: meeting.startsOn ?? today }));
  const earliest = classes.reduce((date, { startsOn }) => (startsOn < date ? startsOn : date), today);
  const latest = classes.reduce((date, { endsOn }) => (endsOn && endsOn > date ? endsOn : date), today);
  const [firstAllowed, lastAllowed] = [addDays(today, -MAX_DAYS_AWAY), addDays(today, MAX_DAYS_AWAY)];
  const classRange = {
    from: localDayBounds(earliest < firstAllowed ? firstAllowed : earliest, timezone).start,
    to: localDayBounds(latest > lastAllowed ? lastAllowed : latest, timezone).end,
  };
  const file = { calendarName: BRAND, timeZone: timezone, now, events: items, classes, classRange };
  // Building a large file takes a second or two, so the notes are measured before that.
  const notes = items.reduce((bytes, item) => bytes + Buffer.byteLength(item.notes), 0);
  const name = `${BRAND.toLowerCase()}-calendar-${today}`;
  const content = notes > MAX_BYTES ? null : buildIcs(file);
  if (content !== null && Buffer.byteLength(content) <= MAX_BYTES) return { filename: `${name}.ics`, content };
  return {
    filename: `${name}-without-notes.ics`,
    content: buildIcs({ ...file, events: items.map((item) => ({ ...item, notes: "" })) }),
  };
}
