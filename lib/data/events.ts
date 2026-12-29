import "server-only";
import { and, asc, count, desc, eq, gte, inArray, isNotNull, isNull, lt, lte, or, sql, type SQL } from "drizzle-orm";
import { attendanceRecords, classMeetings, courses, eventReminders, events, users } from "@/db/schema";
import { db, type Executor, type Transaction } from "@/lib/db";
import { ApiError } from "@/lib/http/errors";
import {
  addDays,
  diffReminders,
  expandMeetings,
  localDate,
  localDayBounds,
  planReminders,
  reminderBase,
  type PlannedReminder,
} from "@/lib/logic";
import { endProblem, MAX_RANGE_DAYS, type EventPatch, type EventType, type NewEvent } from "@/lib/schemas/events";

/** Calendar items and weekly classes. All moments leave this file as ISO 8601 text, as the API sends them. */

const MAX_EVENTS = 5000;
const OVERDUE_DAYS = 30;
const UNMARKED_DAYS = 7;
/** Far more than a day can hold. Without an end, a wrong import would make Today unreadable, and slow. */
const MAX_TODAY = 50;

/** An event as the lists send it. Its notes can be long and no list shows them, so they come with the event itself. */
export interface ListedEvent {
  id: string;
  type: EventType;
  title: string;
  location: string;
  /** The due time of an assignment. All day: local midnight. */
  startsAt: string;
  /** All day: local midnight of the last day, which is included. */
  endsAt: string | null;
  allDay: boolean;
  completedAt: string | null;
  courseId: string | null;
  /** Here because an archived course is not in the course list, but its events stay. */
  course: { id: string; name: string; code: string; pattern: number } | null;
}

export interface CalendarEvent extends ListedEvent {
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface EventReminder {
  id: string;
  offsetMinutes: number;
  remindAt: string;
  /** Set when the time had already passed when it was saved, so it is never sent. */
  skippedAt: string | null;
}

/** Reminders earliest first. */
export type EventWithReminders = CalendarEvent & { reminders: EventReminder[] };

/** One class of the weekly timetable, on one day. */
export interface ClassOccurrence {
  meetingId: string;
  courseId: string;
  /** Local date, YYYY-MM-DD. */
  heldOn: string;
  startsAt: string;
  endsAt: string;
  location: string;
  attendance: { id: string; status: "attended" | "missed" } | null;
}

export interface Calendar {
  events: ListedEvent[];
  classes: ClassOccurrence[];
}

export interface Deadlines {
  items: ListedEvent[];
  /** How many there are without the limit. */
  total: number;
}

export interface Today {
  /** Local date, YYYY-MM-DD. */
  date: string;
  /** Everything of today that is not a weekly class, of every kind, by time. The first 50. */
  events: ListedEvent[];
  /** How many there are without the limit. */
  eventsTotal: number;
  /** Today's weekly classes, by time. */
  classes: ClassOccurrence[];
  /** The first weekly class after today, up to 62 days ahead. */
  nextClass: ClassOccurrence | null;
  /** Weekly classes of the 7 days before today without a mark. */
  unmarkedClasses: number;
  /** False when no active course has a class time. */
  hasClassTimes: boolean;
  /** Assignments that are past due and not done, of the last 30 days. The latest ones, in order of time. */
  overdue: Deadlines;
  /** The next assignments and exams that are not done. */
  upcoming: Deadlines;
}

const listColumns = {
  id: events.id,
  type: events.type,
  title: events.title,
  location: events.location,
  startsAt: events.startsAt,
  endsAt: events.endsAt,
  allDay: events.allDay,
  completedAt: events.completedAt,
  courseId: events.courseId,
  course: { id: courses.id, name: courses.name, code: courses.code, pattern: courses.pattern },
};

type ListRow = Pick<typeof events.$inferSelect, Exclude<keyof typeof listColumns, "course">> & Pick<ListedEvent, "course">;

const toListed = (row: ListRow): ListedEvent => ({
  id: row.id,
  type: row.type,
  title: row.title,
  location: row.location,
  startsAt: row.startsAt.toISOString(),
  endsAt: row.endsAt?.toISOString() ?? null,
  allDay: row.allDay,
  completedAt: row.completedAt?.toISOString() ?? null,
  courseId: row.courseId,
  course: row.course,
});

/** Everything that touches [from, to). Weekly classes of archived courses are left out. Four queries. */
export async function listCalendar(userId: string, { from, to }: { from: Date; to: Date }): Promise<Calendar> {
  const timezone = await timezoneOf(userId);
  const [found, weekly] = await Promise.all([
    eventsBetween(userId, from, to, timezone),
    classesBetween(userId, from, to, timezone),
  ]);
  return { events: found, classes: weekly.classes };
}

/** Whether there is any event, in any year. One row at most. */
export async function hasEvents(userId: string): Promise<boolean> {
  const found = await db().select({ id: events.id }).from(events).where(eq(events.userId, userId)).limit(1);
  return found.length > 0;
}

/** What Today shows about time. Six queries, whatever the student has. */
export async function getToday(userId: string, options: { now?: Date; limit?: number } = {}): Promise<Today> {
  const { now = new Date(), limit = 5 } = options;
  const timezone = await timezoneOf(userId);
  const date = localDate(now, timezone);
  const { start, end } = localDayBounds(date, timezone);
  const firstDay = localDayBounds(addDays(date, -UNMARKED_DAYS), timezone).start;
  const lastDay = localDayBounds(addDays(date, MAX_RANGE_DAYS), timezone).end;
  const oldest = localDayBounds(addDays(date, -OVERDUE_DAYS), timezone).start;

  // Something due "on Tuesday" without a time is late from Wednesday on.
  const passed = or(
    and(eq(events.allDay, true), lt(events.startsAt, start)),
    and(eq(events.allDay, false), lt(events.startsAt, now)),
  );
  const ahead = or(
    and(eq(events.allDay, true), gte(events.startsAt, start)),
    and(eq(events.allDay, false), gte(events.startsAt, now)),
  );
  const [today, overdue, upcoming, weekly] = await Promise.all([
    eventsBetween(userId, start, end, timezone),
    openDeadlines(userId, and(eq(events.type, "assignment"), gte(events.startsAt, oldest), passed), "latest", limit),
    openDeadlines(userId, and(inArray(events.type, ["assignment", "exam"]), ahead), "soonest", limit),
    classesBetween(userId, firstDay, lastDay, timezone),
  ]);
  return {
    date,
    events: today.slice(0, MAX_TODAY),
    eventsTotal: today.length,
    classes: weekly.classes.filter(({ heldOn }) => heldOn === date),
    nextClass: weekly.classes.find(({ heldOn }) => heldOn > date) ?? null,
    unmarkedClasses: weekly.classes.filter(({ heldOn, attendance }) => heldOn < date && !attendance).length,
    hasClassTimes: weekly.hasClassTimes,
    overdue,
    upcoming,
  };
}

async function eventsBetween(userId: string, from: Date, to: Date, timezone: string): Promise<ListedEvent[]> {
  const rows = await db()
    .select(listColumns)
    .from(events)
    .leftJoin(courses, and(eq(courses.id, events.courseId), eq(courses.userId, events.userId)))
    .where(
      and(
        eq(events.userId, userId),
        lt(events.startsAt, to),
        // A little too much, for all-day events that end on the first day. Sorted out below.
        sql`coalesce(${events.endsAt}, ${events.startsAt}) > ${from.toISOString()}::timestamptz - interval '26 hours'`,
      ),
    )
    .orderBy(events.startsAt, events.id);
  return rows
    .filter(({ startsAt, endsAt, allDay }) => {
      if (startsAt >= from) return true;
      const last = endsAt ?? startsAt;
      return (allDay ? localDayBounds(localDate(last, timezone), timezone).end : last) > from;
    })
    .map(toListed);
}

async function classesBetween(userId: string, from: Date, to: Date, timezone: string) {
  const [meetings, marks] = await Promise.all([
    db()
      .select({
        id: classMeetings.id,
        courseId: classMeetings.courseId,
        weekday: classMeetings.weekday,
        startMinute: classMeetings.startMinute,
        endMinute: classMeetings.endMinute,
        location: classMeetings.location,
        startsOn: classMeetings.startsOn,
        endsOn: classMeetings.endsOn,
      })
      .from(classMeetings)
      .innerJoin(courses, and(eq(courses.id, classMeetings.courseId), eq(courses.userId, classMeetings.userId)))
      .where(and(eq(classMeetings.userId, userId), isNull(courses.archivedAt)))
      .orderBy(classMeetings.id),
    db()
      .select({
        id: attendanceRecords.id,
        status: attendanceRecords.status,
        meetingId: attendanceRecords.meetingId,
        heldOn: attendanceRecords.heldOn,
      })
      .from(attendanceRecords)
      .where(
        and(
          eq(attendanceRecords.userId, userId),
          isNotNull(attendanceRecords.meetingId),
          // One day early, for a class that runs past midnight.
          gte(attendanceRecords.heldOn, addDays(localDate(from, timezone), -1)),
          lte(attendanceRecords.heldOn, localDate(to, timezone)),
        ),
      ),
  ]);
  const markOf = new Map(marks.map(({ id, status, meetingId, heldOn }) => [`${meetingId} ${heldOn}`, { id, status }]));
  const classes = expandMeetings(meetings, from, to, timezone).map(
    ({ meeting, date, startsAt, endsAt }): ClassOccurrence => ({
      meetingId: meeting.id,
      courseId: meeting.courseId,
      heldOn: date,
      startsAt: startsAt.toISOString(),
      endsAt: endsAt.toISOString(),
      location: meeting.location,
      attendance: markOf.get(`${meeting.id} ${date}`) ?? null,
    }),
  );
  return { classes, hasClassTimes: meetings.length > 0 };
}

/** One query: the window count still sees the rows that the limit leaves out. */
async function openDeadlines(
  userId: string,
  filter: SQL | undefined,
  first: "latest" | "soonest",
  limit: number,
): Promise<Deadlines> {
  const order = first === "latest" ? desc : asc;
  const rows = await db()
    .select({ ...listColumns, total: sql<number>`count(*) over ()`.mapWith(Number) })
    .from(events)
    .leftJoin(courses, and(eq(courses.id, events.courseId), eq(courses.userId, events.userId)))
    .where(and(eq(events.userId, userId), isNull(events.completedAt), filter))
    .orderBy(order(events.startsAt), order(events.id))
    .limit(limit);
  const items = rows.map(toListed);
  return { items: first === "latest" ? items.reverse() : items, total: rows[0]?.total ?? 0 };
}

/** Null when it does not exist or belongs to someone else. `eventId` must be a UUID. */
export async function getEvent(userId: string, eventId: string): Promise<EventWithReminders | null> {
  return readEvent(db(), userId, eventId);
}

async function readEvent(executor: Executor, userId: string, eventId: string): Promise<EventWithReminders | null> {
  const [row] = await executor
    .select({ ...listColumns, notes: events.notes, createdAt: events.createdAt, updatedAt: events.updatedAt })
    .from(events)
    .leftJoin(courses, and(eq(courses.id, events.courseId), eq(courses.userId, events.userId)))
    .where(and(eq(events.userId, userId), eq(events.id, eventId)));
  if (!row) return null;
  const reminders = await remindersOf(executor, userId, eventId);
  return {
    ...toListed(row),
    notes: row.notes,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    reminders: reminders.map(({ id, offsetMinutes, remindAt, skippedAt }) => ({
      id,
      offsetMinutes,
      remindAt: remindAt.toISOString(),
      skippedAt: skippedAt?.toISOString() ?? null,
    })),
  };
}

function remindersOf(executor: Executor, userId: string, eventId: string) {
  return executor
    .select({
      id: eventReminders.id,
      offsetMinutes: eventReminders.offsetMinutes,
      remindAt: eventReminders.remindAt,
      skippedAt: eventReminders.skippedAt,
    })
    .from(eventReminders)
    .where(and(eq(eventReminders.userId, userId), eq(eventReminders.eventId, eventId)))
    .orderBy(eventReminders.remindAt, eventReminders.id);
}

/** Throws `limit_reached`, or `not_found` when the course is not the student's. */
export function createEvent(userId: string, input: NewEvent): Promise<EventWithReminders> {
  return withStudent(userId, async (tx, student) => {
    const [existing] = await tx.select({ total: count() }).from(events).where(eq(events.userId, userId));
    if (!existing || existing.total >= MAX_EVENTS) {
      throw new ApiError("limit_reached", {
        message: "Your calendar has 5,000 items, the most it can hold. Delete old ones first.",
      });
    }
    const { reminderOffsets = student.defaultReminderOffsets, ...fields } = input;
    if (fields.courseId) await checkCourse(tx, userId, fields.courseId);
    const { allDay = false, endsAt = null } = fields;
    const values = { ...fields, ...onWholeDays({ startsAt: fields.startsAt, endsAt, allDay }, student.timezone) };
    const [created] = await tx.insert(events).values({ ...values, userId }).returning({ id: events.id });
    if (!created) throw new Error("The event was not saved");

    const now = new Date();
    await addReminders(tx, userId, created.id, planReminders(values, reminderOffsets, student.timezone, now), now);
    return saved(await readEvent(tx, userId, created.id));
  });
}

/**
 * Null when it does not exist or belongs to someone else. Throws `invalid_input` when old and new values
 * together do not fit, and `not_found` when the new course is not the student's.
 */
export function updateEvent(userId: string, eventId: string, patch: EventPatch): Promise<EventWithReminders | null> {
  return withStudent(userId, async (tx, { timezone }) => {
    const mine = and(eq(events.userId, userId), eq(events.id, eventId));
    // Waits for the reminders job when it is reading this event, and makes the job leave it alone until we commit.
    const [current] = await tx.select().from(events).where(mine).for("update");
    if (!current) return null;

    const { completed, reminderOffsets, ...fields } = patch;
    if (fields.courseId && fields.courseId !== current.courseId) await checkCourse(tx, userId, fields.courseId);

    const next = {
      type: fields.type ?? current.type,
      startsAt: fields.startsAt ?? current.startsAt,
      endsAt: fields.endsAt === undefined ? current.endsAt : fields.endsAt,
      allDay: fields.allDay ?? current.allDay,
    };
    const moved = next.startsAt.getTime() !== current.startsAt.getTime() || next.allDay !== current.allDay;
    const endMoved = next.endsAt?.getTime() !== current.endsAt?.getTime();
    // Only what the student changed is put on whole days. After a change of timezone the saved start is not a
    // local midnight any more, and saving a new title must not move the event.
    const whole = onWholeDays(next, timezone);
    if (moved) next.startsAt = whole.startsAt;
    if (moved || endMoved) next.endsAt = whole.endsAt;
    const problem = endProblem(next);
    if (problem) throw new ApiError("invalid_input", { fields: { endsAt: problem } });

    // Only assignments can be done (COPY 5.5). An exam that was still marked would lose its reminders unseen.
    if (completed && next.type !== "assignment") {
      throw new ApiError("invalid_input", { fields: { completed: "Only an assignment can be marked as done." } });
    }
    const done = next.type === "assignment" && (completed ?? current.completedAt !== null);
    const completedAt = done ? (current.completedAt ?? new Date()) : null;

    await tx.update(events).set({ ...fields, ...next, completedAt }).where(mine);
    if (moved || reminderOffsets) {
      await changeReminders(tx, userId, eventId, { event: next, moved, offsets: reminderOffsets, timezone });
    }
    return saved(await readEvent(tx, userId, eventId));
  });
}

/** False when it does not exist or belongs to someone else. Its reminders go with it. */
export async function deleteEvent(userId: string, eventId: string): Promise<boolean> {
  const deleted = await db()
    .delete(events)
    .where(and(eq(events.userId, userId), eq(events.id, eventId)))
    .returning({ id: events.id });
  return deleted.length > 0;
}

/**
 * After a change of timezone: every all-day event stays on its date, as local midnights of the new zone, and
 * its reminders move with it. A reminder that is already due stays as it is, because it may have been sent.
 * One whose new time has passed becomes due now, so none is lost. The caller has locked the user row.
 */
export async function keepAllDayDates(tx: Transaction, userId: string, from: string, to: string): Promise<void> {
  const rows = await tx
    .select({ id: events.id, startsAt: events.startsAt, endsAt: events.endsAt })
    .from(events)
    .where(and(eq(events.userId, userId), eq(events.allDay, true)))
    .orderBy(events.id)
    .for("update");
  if (rows.length === 0) return;

  // Time zone sums are slow and the rows are locked, so each date is worked out once.
  const dates = new Map<number, string>();
  const dateOf = (instant: Date): string => remembered(dates, instant.getTime(), () => localDate(instant, from));
  const days = new Map<string, { midnight: string; remindFrom: string }>();
  const moved = (instant: Date) =>
    remembered(days, dateOf(instant), () => {
      const { start } = localDayBounds(dateOf(instant), to);
      return { midnight: start.toISOString(), remindFrom: reminderBase({ startsAt: start, allDay: true }, to).toISOString() };
    });
  const ids = sql.param(rows.map(({ id }) => id));
  await tx.execute(sql`
    update events set starts_at = new.starts_at, ends_at = new.ends_at
    from unnest(
      ${ids}::uuid[],
      ${sql.param(rows.map(({ startsAt }) => moved(startsAt).midnight))}::timestamptz[],
      ${sql.param(rows.map(({ endsAt }) => endsAt && moved(endsAt).midnight))}::timestamptz[]
    ) as new (id, starts_at, ends_at)
    where events.id = new.id and events.user_id = ${userId}`);
  await tx.execute(sql`
    update event_reminders as r
    set remind_at = greatest(new.remind_from - r.offset_minutes * interval '1 minute', now())
    from unnest(
      ${ids}::uuid[],
      ${sql.param(rows.map(({ startsAt }) => moved(startsAt).remindFrom))}::timestamptz[]
    ) as new (event_id, remind_from)
    where r.event_id = new.event_id and r.user_id = ${userId} and r.skipped_at is null and r.remind_at > now()`);
}

/** The value under this key, worked out the first time. */
function remembered<K, V>(values: Map<K, V>, key: K, work: () => V): V {
  const known = values.get(key);
  if (known !== undefined) return known;
  const value = work();
  values.set(key, value);
  return value;
}

interface ReminderChange {
  event: { startsAt: Date; allDay: boolean };
  moved: boolean;
  /** Undefined keeps the ones it has. */
  offsets: readonly number[] | undefined;
  timezone: string;
}

/**
 * Writes only the rows that change. The "never twice" rule hangs on the reminder's id and time (see
 * lib/reminders/run.ts), so a reminder that stays must never be deleted and written again.
 */
async function changeReminders(
  tx: Transaction,
  userId: string,
  eventId: string,
  { event, moved, offsets, timezone }: ReminderChange,
): Promise<void> {
  const now = new Date();
  const existing = await remindersOf(tx, userId, eventId);
  const wanted = offsets ?? existing.map(({ offsetMinutes }) => offsetMinutes);
  const planned = planReminders(event, wanted, timezone, now);
  const diff = diffReminders(existing, planned, now);

  const removed = diff.remove.map(({ id }) => id);
  if (removed.length > 0) {
    await tx
      .delete(eventReminders)
      .where(and(eq(eventReminders.userId, userId), inArray(eventReminders.id, removed)));
  }
  // When the event did not move, a different time can only come from a new timezone in the settings. A
  // reminder that was already sent would then be sent again, so those rows stay as they are.
  for (const { id, remindAt, skippedAt } of moved ? diff.reschedule : []) {
    await tx
      .update(eventReminders)
      .set({ remindAt, skippedAt })
      .where(and(eq(eventReminders.userId, userId), eq(eventReminders.id, id)));
  }
  const added = new Set(diff.add.map(({ offsetMinutes }) => offsetMinutes));
  await addReminders(tx, userId, eventId, planned.filter(({ offsetMinutes }) => added.has(offsetMinutes)), now);
}

/** A reminder whose time has passed is kept, so the student can see it, but it never fires. */
async function addReminders(
  tx: Transaction,
  userId: string,
  eventId: string,
  planned: readonly PlannedReminder[],
  now: Date,
): Promise<void> {
  if (planned.length === 0) return;
  await tx.insert(eventReminders).values(
    planned.map(({ offsetMinutes, remindAt, isPast }) => ({
      userId,
      eventId,
      offsetMinutes,
      remindAt,
      skippedAt: isPast ? now : null,
    })),
  );
}

interface Times {
  startsAt: Date;
  endsAt: Date | null;
  allDay: boolean;
}

/** All-day events are kept as local midnights (CONTRACT 14, Q14), whatever moment of the day was sent. */
function onWholeDays({ startsAt, endsAt, allDay }: Times, timezone: string): Times {
  if (!allDay) return { startsAt, endsAt, allDay };
  const midnight = (instant: Date) => localDayBounds(localDate(instant, timezone), timezone).start;
  return { startsAt: midnight(startsAt), endsAt: endsAt && midnight(endsAt), allDay };
}

async function checkCourse(tx: Transaction, userId: string, courseId: string): Promise<void> {
  const [course] = await tx
    .select({ id: courses.id })
    .from(courses)
    .where(and(eq(courses.userId, userId), eq(courses.id, courseId)));
  if (!course) {
    throw new ApiError("not_found", { fields: { courseId: "This was deleted. Choose another one." } });
  }
}

interface Student {
  timezone: string;
  defaultReminderOffsets: number[];
}

/** One student's changes run one after another, so parallel requests cannot pass the row limit. */
function withStudent<T>(userId: string, work: (tx: Transaction, student: Student) => Promise<T>): Promise<T> {
  return db().transaction(async (tx) => {
    const [student] = await tx
      .select({ timezone: users.timezone, defaultReminderOffsets: users.defaultReminderOffsets })
      .from(users)
      .where(eq(users.id, userId))
      .for("no key update");
    if (!student) throw new ApiError("unauthenticated");
    return work(tx, student);
  });
}

async function timezoneOf(userId: string): Promise<string> {
  const [student] = await db().select({ timezone: users.timezone }).from(users).where(eq(users.id, userId));
  if (!student) throw new ApiError("unauthenticated");
  return student.timezone;
}

function saved(event: EventWithReminders | null): EventWithReminders {
  if (!event) throw new Error("The event was not saved");
  return event;
}
