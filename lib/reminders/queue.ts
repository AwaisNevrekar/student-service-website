import "server-only";
import { and, eq, gt, inArray, isNotNull, isNull, lte, sql, type SQL } from "drizzle-orm";
import { eventReminders, events, notifications, reminderDeliveries, users } from "@/db/schema";
import { db } from "@/lib/db";
import { isValidTimeZone } from "@/lib/logic";
import { notificationBody } from "./words";

/** Steps 1 and 2 of the reminders job. Why nothing is sent twice: see run.ts. */

const BATCH = 100;
const hoursAgo = (hours: number): SQL => sql`now() - make_interval(hours => ${hours})`;

/** The notification and the email are queued together, so looking at one of the two rows is enough. */
const notHandledYet = sql`not exists (
  select 1 from ${reminderDeliveries}
  where ${reminderDeliveries.reminderId} = ${eventReminders.id}
    and ${reminderDeliveries.channel} = 'in_app'
    and ${reminderDeliveries.remindAt} = ${eventReminders.remindAt}
)`;

/** For a reminder on an open event of a verified student. */
const wanted = and(isNull(eventReminders.skippedAt), isNull(events.completedAt), isNotNull(users.emailVerifiedAt));

/** Creates the notification and queues the email of every reminder that is due. Returns how many. */
export async function queueDueReminders(hasTime: () => boolean): Promise<number> {
  let queued = 0;
  let after: Cursor | null = null;
  while (hasTime()) {
    const batch = await queueBatch(after);
    queued += batch.queued;
    after = batch.last;
    if (after === null) break;
  }
  return queued;
}

/** The last row looked at. Each run passes a row once, so none can hold up the others. */
interface Cursor {
  id: string;
  /** Text, because a JavaScript date would cut off the microseconds. */
  remindAt: string;
}

async function queueBatch(after: Cursor | null): Promise<{ queued: number; last: Cursor | null }> {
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
          wanted,
          lte(eventReminders.remindAt, sql`now()`),
          gt(eventReminders.remindAt, hoursAgo(24)),
          notHandledYet,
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
    if (!final) return { queued: 0, last: null };
    const last = due.length < BATCH ? null : { id: final.id, remindAt: final.exactRemindAt };

    // A student who is deleting the account right now holds this lock: leave those out.
    const students = new Map(
      (
        await tx
          .select({ id: users.id, timezone: users.timezone })
          .from(users)
          .where(inArray(users.id, [...new Set(due.map(({ userId }) => userId))]))
          .for("key share", { skipLocked: true })
      ).map(({ id, timezone }) => [id, isValidTimeZone(timezone) ? timezone : "UTC"]),
    );
    const ready = due.filter(({ userId }) => students.has(userId));
    if (ready.length === 0) return { queued: 0, last };

    // One row for each channel. A student without emails gets `skipped`, so turning them on tomorrow does
    // not bring back the reminders of today. The time is copied inside the database: a round trip through
    // JavaScript would cut off its microseconds, and then it would not match the reminder any more.
    const inserted = await tx.execute<{ reminder_id: string; channel: string }>(sql`
      insert into reminder_deliveries (user_id, reminder_id, channel, remind_at, status, sent_at)
      select r.user_id, r.id, c.channel, r.remind_at,
        (case when c.channel = 'in_app' then 'sent' when u.email_reminders then 'pending' else 'skipped' end)::delivery_status,
        case when c.channel = 'in_app' then now() end
      from event_reminders r
      join users u on u.id = r.user_id
      cross join unnest(enum_range(null::delivery_channel)) as c (channel)
      where ${inArray(sql`r.id`, ready.map(({ id }) => id))}
      order by r.id, c.channel
      on conflict (reminder_id, channel, remind_at) do nothing
      returning reminder_id, channel`);

    // Another run may have committed just before our locks. Only a row that is really new gets a notification.
    const fresh = new Set(inserted.rows.filter(({ channel }) => channel === "in_app").map((row) => row.reminder_id));
    const values = ready
      .filter(({ id }) => fresh.has(id))
      .map((reminder) => ({
        userId: reminder.userId,
        kind: "reminder" as const,
        title: reminder.title,
        body: notificationBody(reminder, students.get(reminder.userId) ?? "UTC"),
        href: `/calendar?event=${reminder.eventId}`,
        dedupeKey: `reminder:${reminder.id}:${reminder.remindAt.toISOString()}`,
      }));
    if (values.length > 0) await tx.insert(notifications).values(values).onConflictDoNothing();
    return { queued: values.length, last };
  });
}

/**
 * Reminders that no run picked up within 24 hours, for example because the scheduler stood still. It is too
 * late to send them. Marking them tells the student ("this time has passed") and lets the caller log it, so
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
        wanted,
        lte(eventReminders.remindAt, hoursAgo(24)),
        // Older ones were closed by an earlier run. Without this line every run would read the whole history.
        gt(eventReminders.remindAt, hoursAgo(24 * 8)),
        notHandledYet,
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
