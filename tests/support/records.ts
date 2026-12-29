import { eq, getTableColumns, getTableName, is, type SQL } from "drizzle-orm";
import { PgTable, type AnyPgColumn } from "drizzle-orm/pg-core";
import * as t from "@/db/schema";
import { db } from "@/lib/db";

/** One of everything a student can own, and a picture of it all, for the tests that prove nobody else gets at it. */

export type Records = Awaited<ReturnType<typeof fillAccount>>;

const first = <T>(rows: T[]): T => {
  const [row] = rows;
  if (!row) throw new Error("The test record was not created");
  return row;
};

/** `mark` stands in every text, so a leak can be found by looking for it. `day` is where the event and the mark are. */
export async function fillAccount(userId: string, mark: string, day = "2026-09-07") {
  const [year = 0, month = 1, date = 1] = day.split("-").map(Number);
  const startsAt = new Date(Date.UTC(year, month - 1, date, 10));
  const course = first(
    await db()
      .insert(t.courses)
      .values({ userId, name: `${mark} course`, code: mark.slice(0, 20), plannedClasses: 30, attendedBefore: 2, missedBefore: 1 })
      .returning(),
  );
  const archived = first(
    await db().insert(t.courses).values({ userId, name: `${mark} archived`, archivedAt: new Date() }).returning(),
  );
  const courseId = course.id;
  const meeting = first(
    await db()
      .insert(t.classMeetings)
      // With a last date, or the calendar file would leave the class out.
      .values({ userId, courseId, weekday: startsAt.getUTCDay(), startMinute: 540, endMinute: 600, location: `${mark} room`, endsOn: "2099-12-31" })
      .returning(),
  );
  const parts = await db()
    .insert(t.gradeComponents)
    .values([
      { userId, courseId, name: `${mark} quizzes`, kind: "quiz", weight: 20, position: 0 },
      { userId, courseId, name: `${mark} final`, kind: "final", weight: 80, position: 1 },
    ])
    .returning();
  const component = first(parts);
  const score = first(
    await db()
      .insert(t.gradeScores)
      .values({ userId, componentId: component.id, title: `${mark} score`, score: 8, maxScore: 10 })
      .returning(),
  );
  const record = first(
    await db()
      .insert(t.attendanceRecords)
      .values({ userId, courseId, meetingId: meeting.id, heldOn: day, status: "attended", note: `${mark} note` })
      .returning(),
  );
  const event = first(
    await db()
      .insert(t.events)
      .values({ userId, courseId, type: "exam", title: `${mark} exam`, notes: `${mark} notes`, location: `${mark} hall`, startsAt })
      .returning(),
  );
  // Far in the future, so the reminders job of another test never picks it up.
  const reminder = first(
    await db()
      .insert(t.eventReminders)
      .values({ userId, eventId: event.id, offsetMinutes: 60, remindAt: new Date("2099-01-01T10:00:00Z") })
      .returning(),
  );
  const notification = first(
    await db()
      .insert(t.notifications)
      .values({ userId, kind: "reminder", title: `${mark} reminder`, body: `${mark} body`, href: `/calendar?event=${event.id}`, dedupeKey: mark })
      .returning(),
  );
  const activity = first(
    await db()
      .insert(t.activities)
      .values({ userId, category: "club", title: `${mark} activity`, organisation: `${mark} club`, description: `${mark} text`, impact: [`${mark} point`] })
      .returning(),
  );
  return {
    courseId,
    archivedId: archived.id,
    meetingId: meeting.id,
    componentId: component.id,
    secondComponentId: parts[1]?.id ?? "",
    scoreId: score.id,
    recordId: record.id,
    eventId: event.id,
    reminderId: reminder.id,
    notificationId: notification.id,
    activityId: activity.id,
  };
}

/** Sessions are left out: reading a page may move their idle expiry. */
const tables = Object.values(t)
  .filter((value) => is(value, PgTable))
  .filter((table): table is typeof table & { userId: AnyPgColumn; id: AnyPgColumn } => "userId" in table)
  .filter((table) => getTableName(table) !== "sessions");

/** Every row of this student in every table, and the account itself. */
export async function everythingOf(userId: string): Promise<Record<string, unknown[]>> {
  const rows = async (table: PgTable, where: SQL, order: AnyPgColumn) => db().select(getTableColumns(table)).from(table).where(where).orderBy(order);
  const owned = await Promise.all(
    tables.map(async (table) => [getTableName(table), await rows(table, eq(table.userId, userId), table.id)] as const),
  );
  return { users: await rows(t.users, eq(t.users.id, userId), t.users.id), ...Object.fromEntries(owned) };
}

/** "/api/scores/:scoreId" with the ids of a record. */
export const at = (path: string, ids: Record<string, string>): string =>
  path.replace(/:(\w+)/g, (_, key: string) => ids[key] ?? key);
