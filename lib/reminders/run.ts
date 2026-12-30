import "server-only";
import { and, eq, gt, inArray, isNotNull, isNull, lte, sql, type SQL } from "drizzle-orm";
import { eventReminders, events, notifications, users } from "@/db/schema";
import { db } from "@/lib/db";
import { log } from "@/lib/log";
import { isValidTimeZone } from "@/lib/logic";
import { notificationBody } from "./words";

/**
 * The reminders job, CONTRACT section 8. Any number of runs may overlap, and any of them may die at any
 * point.
 *
 * Why a reminder never comes twice:
 *
 * 1. Its row says for which time its notification was made (`notified_for`). A run locks the row first, and
 *    Postgres then checks it again, so what another run has just handled is left out.
 * 2. The notification and `notified_for` are written in one transaction. Both exist or neither does.
 * 3. An edit keeps the row of every reminder that stays (lib/data/events.ts), and only a new time makes it due
 *    again.
 * 4. The unique `dedupe_key` of the notification names the reminder and the time, as a second lock.
 *
 * Why none is lost in silence: a row that something else holds right now is left for the next run, and one that
 * no run took within 24 hours is closed and logged.
 */

/** The route may take 60 seconds. The rest is for the clean-up after the reminders. */
const RUN_MS = 40_000;
const BATCH = 100;

const hoursAgo = (hours: number): SQL => sql`now() - make_interval(hours => ${hours})`;

/** Not handled yet, on an open event of a verified student. */
const waiting = and(
  isNull(eventReminders.skippedAt),
  sql`${eventReminders.notifiedFor} is distinct from ${eventReminders.remindAt}`,
  isNull(events.completedAt),
  isNotNull(users.emailVerifiedAt),
);

export interface ReminderRun {
  /** New notifications. */
  notified: number;
  /** Reminders that no run picked up within 24 hours. */
  missed: number;
  /** False when time ran out. The next run goes on from there. */
  finished: boolean;
}

export async function runReminders({ budgetMs = RUN_MS }: { budgetMs?: number } = {}): Promise<ReminderRun> {
  const until = performance.now() + budgetMs;
  const missed = await closeMissedReminders();
  if (missed > 0) log.error("reminders_missed", { count: missed });
  const run = { missed, ...(await notifyDueReminders(() => performance.now() < until)) };
  log.info("reminders_run", run);
  return run;
}

/** Creates the notification of every reminder that is due. */
export async function notifyDueReminders(hasTime: () => boolean): Promise<{ notified: number; finished: boolean }> {
  let notified = 0;
  let after: Cursor | null = null;
  while (hasTime()) {
    const batch = await notifyBatch(after);
    notified += batch.notified;
    after = batch.last;
    if (after === null) return { notified, finished: true };
  }
  return { notified, finished: false };
}

/** The last row looked at. Each run passes a row once, so none can hold up the others. */
interface Cursor {
  id: string;
  /** Text, because a JavaScript date would cut off the microseconds. */
  remindAt: string;
}

async function notifyBatch(after: Cursor | null): Promise<{ notified: number; last: Cursor | null }> {
  return db().transaction(async (tx) => {
    // Locked until we commit, so nobody can move, finish or delete these events in the meantime. Rows that
    // another run or a student's edit holds are left for the next run instead of waited for.
    const due = await tx
      .select({
        id: eventReminders.id,
        userId: eventReminders.userId,
        remindAt: eventReminders.remindAt,
        exactRemindAt: sql<string>`${eventReminders.remindAt}::text`,
        eventId: events.id,
        type: events.type,
        title: events.title,
        startsAt: events.startsAt,
        allDay: events.allDay,
      })
      .from(eventReminders)
      .innerJoin(events, and(eq(events.id, eventReminders.eventId), eq(events.userId, eventReminders.userId)))
      .innerJoin(users, eq(users.id, eventReminders.userId))
      .where(
        and(
          waiting,
          lte(eventReminders.remindAt, sql`now()`),
          gt(eventReminders.remindAt, hoursAgo(24)),
          after
            ? sql`(${eventReminders.remindAt}, ${eventReminders.id}) > (${after.remindAt}::timestamptz, ${after.id}::uuid)`
            : undefined,
        ),
      )
      // By time, so that Postgres reads the last 24 hours from the index and not the whole history.
      .orderBy(eventReminders.remindAt, eventReminders.id)
      .limit(BATCH)
      .for("no key update", { of: [eventReminders, events], skipLocked: true });
    const final = due.at(-1);
    if (!final) return { notified: 0, last: null };
    const last = due.length < BATCH ? null : { id: final.id, remindAt: final.exactRemindAt };

    // A student who is deleting the account right now holds this lock: leave those out.
    const timezones = new Map(
      (
        await tx
          .select({ id: users.id, timezone: users.timezone })
          .from(users)
          .where(inArray(users.id, [...new Set(due.map(({ userId }) => userId))]))
          .for("key share", { skipLocked: true })
      ).map(({ id, timezone }) => [id, isValidTimeZone(timezone) ? timezone : "UTC"]),
    );
    const ready = due.filter(({ userId }) => timezones.has(userId));
    if (ready.length === 0) return { notified: 0, last };

    const made = await tx
      .insert(notifications)
      .values(
        ready.map((reminder) => ({
          userId: reminder.userId,
          kind: "reminder" as const,
          title: reminder.title,
          body: notificationBody(reminder, timezones.get(reminder.userId) ?? "UTC"),
          href: `/calendar?event=${reminder.eventId}`,
          dedupeKey: `reminder:${reminder.id}:${reminder.remindAt.toISOString()}`,
        })),
      )
      .onConflictDoNothing()
      .returning({ id: notifications.id });
    // The time is copied inside the database: a round trip through JavaScript would cut off its microseconds,
    // and then the two would never be equal.
    await tx
      .update(eventReminders)
      .set({ notifiedFor: sql`${eventReminders.remindAt}` })
      .where(inArray(eventReminders.id, ready.map(({ id }) => id)));
    return { notified: made.length, last };
  });
}

/**
 * Reminders that no run picked up within 24 hours, for example because the scheduler stood still. It is too
 * late for them. Marking them tells the student ("this time has passed") and lets the caller log it, so
 * they are not lost without a trace.
 */
export async function closeMissedReminders(): Promise<number> {
  const missed = db()
    .select({ id: eventReminders.id })
    .from(eventReminders)
    .innerJoin(events, and(eq(events.id, eventReminders.eventId), eq(events.userId, eventReminders.userId)))
    .innerJoin(users, eq(users.id, eventReminders.userId))
    .where(
      and(
        waiting,
        lte(eventReminders.remindAt, hoursAgo(24)),
        // Older ones were closed by an earlier run. Without this line every run would read the whole history.
        gt(eventReminders.remindAt, hoursAgo(24 * 8)),
      ),
    )
    .for("no key update", { of: eventReminders, skipLocked: true });
  const closed = await db()
    .update(eventReminders)
    .set({ skippedAt: sql`now()` })
    .where(inArray(eventReminders.id, missed))
    .returning({ id: eventReminders.id });
  return closed.length;
}
