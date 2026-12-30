import { eq, sql } from "drizzle-orm";
import { Client as PgClient } from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { eventReminders, events, notifications, users } from "@/db/schema";
import { runMigrations } from "@/scripts/migrate";

/**
 * What happens to reminders when runs overlap, something breaks or there is too much to do. The real job runs in
 * this process, on an empty database of its own, so counts are exact and a stop between two steps can be placed.
 */

const DATABASE = "reminder_checks";
const serverUrl = process.env.DATABASE_URL ?? "";

type Modules = Awaited<ReturnType<typeof load>>;
let m: Modules;
async function load() {
  vi.resetModules();
  const [database, data, run] = await Promise.all([import("@/lib/db"), import("@/lib/data/events"), import("@/lib/reminders/run")]);
  return { ...database, ...data, ...run };
}

async function admin(statement: string): Promise<void> {
  const client = new PgClient({ connectionString: serverUrl });
  await client.connect();
  await client.query(statement);
  await client.end();
}

beforeAll(async () => {
  await admin(`drop database if exists ${DATABASE} with (force)`);
  await admin(`create database ${DATABASE}`);
  const ownUrl = Object.assign(new URL(serverUrl), { pathname: `/${DATABASE}` }).href;
  await runMigrations(ownUrl);
  process.env.DATABASE_URL = ownUrl;
  m = await load();
});

afterAll(async () => {
  await m?.closeDb();
  await admin(`drop database if exists ${DATABASE} with (force)`);
});

beforeEach(async () => {
  await m.db().delete(users);
});

interface Student {
  id: string;
  eventIds: string[];
}

/** A student with this many events, each with one reminder that was due a minute ago. */
async function student(due = 1): Promise<Student> {
  const username = `r${crypto.randomUUID().replaceAll("-", "").slice(0, 12)}`;
  const email = `${username}@example.com`;
  const [user] = await m
    .db()
    .insert(users)
    .values({ username, usernameKey: username, email, emailKey: email, passwordHash: "none", emailVerifiedAt: new Date() })
    .returning({ id: users.id });
  const eventIds: string[] = [];
  for (let index = 0; index < due; index++) {
    const startsAt = new Date(Date.now() + 30 * 86_400_000);
    const event = await m.createEvent(user!.id, { type: "assignment", title: `Essay ${index + 1}`, startsAt, reminderOffsets: [60] });
    await dueSince(event.id, "1 minute");
    eventIds.push(event.id);
  }
  return { id: user!.id, eventIds };
}

const dueSince = (eventId: string, ago: string) =>
  m.db().update(eventReminders).set({ remindAt: sql`now() - ${ago}::interval` }).where(eq(eventReminders.eventId, eventId));

/** Many more events with a reminder that is due, straight into the database. 70 of them share each moment. */
const addDue = (userId: string, count: number, ago = "1 minute") =>
  m.db().execute(sql`
    with e as (
      insert into events (user_id, type, title, starts_at)
      select ${userId}, 'custom', 'Many', now() + interval '1 day' from generate_series(1, ${count}::int) returning id, user_id
    )
    insert into event_reminders (user_id, event_id, offset_minutes, remind_at)
    select user_id, id, 60, now() - ${ago}::interval - (row_number() over () / 70) * interval '1 microsecond' from e`);

const notify = async () => (await m.notifyDueReminders(() => true)).notified;
const notificationsOf = (userId: string) => m.db().$count(notifications, eq(notifications.userId, userId));
const reminderOf = async (eventId: string) =>
  (await m.db().select().from(eventReminders).where(eq(eventReminders.eventId, eventId)))[0]!;
/** Compared by Postgres, because a JavaScript date has no microseconds. */
const handled = () => m.db().$count(eventReminders, eq(eventReminders.notifiedFor, eventReminders.remindAt));

/** The job must step over a locked row. Waiting for it would hold up everybody's reminders. */
const atOnce = <T>(work: Promise<T>): Promise<T | "waited"> =>
  Promise.race([work, new Promise<"waited">((resolve) => setTimeout(resolve, 3_000, "waited"))]);

describe("several runs at once", () => {
  /** Opens every connection first. Otherwise the first run is done before the others have even connected. */
  const together = async <T>(work: () => Promise<T>): Promise<T[]> => {
    await Promise.all(Array.from({ length: 5 }, () => m.db().execute(sql`select pg_sleep(0.05)`)));
    return Promise.all(Array.from({ length: 5 }, work));
  };

  it.each([5, 250])("create one notification for each of %i reminders", async (count) => {
    for (let round = 0; round < 5; round++) {
      await m.db().delete(users);
      const { id } = await student(0);
      await addDue(id, count);
      const counts = await together(notify);
      expect(counts.reduce((sum, each) => sum + each, 0)).toBe(count);
      expect([await notificationsOf(id), await handled()]).toEqual([count, count]);
    }
  });

  it("leave a reminder that another run is just handling, and never come back for it", async () => {
    const { id, eventIds } = await student(2);
    await m.db().transaction(async (tx) => {
      const own = eq(eventReminders.eventId, eventIds[0]!);
      await tx.select().from(eventReminders).where(own).for("no key update");
      expect(await atOnce(notify())).toBe(1);
      await tx.update(eventReminders).set({ notifiedFor: sql`${eventReminders.remindAt}` }).where(own);
    });
    expect([await notify(), await notificationsOf(id)]).toEqual([0, 1]);
  });
});

describe("a crash", () => {
  /** Makes one kind of write fail, as if the run had died there. */
  async function broken(table: "event_reminders" | "notifications", work: () => Promise<unknown>): Promise<void> {
    await m.db().execute(sql`create or replace function stop_here() returns trigger language plpgsql as $$ begin raise exception 'stopped by the test'; end $$`);
    await m.db().execute(sql.raw(`create trigger stop_here before insert or update on ${table} for each row execute function stop_here()`));
    try {
      await work();
    } finally {
      await m.db().execute(sql.raw(`drop trigger stop_here on ${table}`));
    }
  }

  it.each(["notifications", "event_reminders"] as const)("at %s leaves neither the notification nor the mark, and the next run does both", async (table) => {
    const { id, eventIds } = await student();
    await broken(table, () => expect(m.runReminders()).rejects.toThrow());
    expect([await notificationsOf(id), (await reminderOf(eventIds[0]!)).notifiedFor]).toEqual([0, null]);
    expect(await m.runReminders()).toEqual({ notified: 1, missed: 0, finished: true });
    expect([await notificationsOf(id), await handled()]).toEqual([1, 1]);
  });
});

describe("once for each time", () => {
  it("compares the time to the microsecond, and never takes a handled one for missed", async () => {
    const { id, eventIds } = await student();
    const exact = sql`date_trunc('second', now()) - interval '1 minute' + interval '123456 microseconds'`;
    await m.db().update(eventReminders).set({ remindAt: exact });
    expect([await notify(), await handled()]).toEqual([1, 1]);
    expect([await notify(), await notificationsOf(id)]).toEqual([0, 1]);

    const earlier = sql`${eventReminders.remindAt} - interval '25 hours'`;
    await m.db().update(eventReminders).set({ remindAt: earlier, notifiedFor: earlier });
    expect(await m.closeMissedReminders()).toBe(0);
    expect((await reminderOf(eventIds[0]!)).skippedAt).toBeNull();
  });

  it("comes again after a move, but not for a time that already has its notification", async () => {
    const { id, eventIds } = await student();
    expect(await notify()).toBe(1);
    await dueSince(eventIds[0]!, "30 seconds");
    expect([await notify(), await notificationsOf(id)]).toEqual([1, 2]);
    // The mark is lost. The notification itself still says which time it was for.
    await m.db().update(eventReminders).set({ notifiedFor: null });
    expect([await notify(), await notificationsOf(id), await handled()]).toEqual([0, 2, 1]);
  });
});

describe("something else holds the rows", () => {
  it("leaves an event alone while the student is saving it, and comes back for it", async () => {
    const { id, eventIds } = await student(2);
    await m.db().transaction(async (tx) => {
      await tx.select().from(events).where(eq(events.id, eventIds[0]!)).for("update");
      expect(await atOnce(notify())).toBe(1);
    });
    expect([await notify(), await notificationsOf(id)]).toEqual([1, 2]);
  });

  it("steps over an account that is being deleted, however many reminders it has in front of the others", async () => {
    const [leaving, other] = [await student(0), await student(1)];
    await addDue(leaving.id, 250, "1 hour");
    await m.db().transaction(async (tx) => {
      await tx.select().from(users).where(eq(users.id, leaving.id)).for("update");
      expect(await atOnce(m.notifyDueReminders(() => true))).toEqual({ notified: 1, finished: true });
      expect(await atOnce(m.closeMissedReminders())).toBe(0);
    });
    expect([await notificationsOf(leaving.id), await notificationsOf(other.id)]).toEqual([0, 1]);
    // The student stayed after all.
    expect(await notify()).toBe(250);
  });

  it("a time zone that does not exist holds up nobody", async () => {
    const [odd, other] = [await student(1), await student(1)];
    await m.db().update(users).set({ timezone: "Mars/Base" }).where(eq(users.id, odd.id));
    expect(await notify()).toBe(2);
    expect([await notificationsOf(odd.id), await notificationsOf(other.id)]).toEqual([1, 1]);
  });
});

describe("too late", () => {
  it("closes and logs what no run took within 24 hours, and nothing else", async () => {
    const { id, eventIds } = await student(5);
    const [late, almost, told, done, ancient] = eventIds as [string, string, string, string, string];
    await dueSince(late, "24 hours 1 minute");
    await dueSince(almost, "23 hours 59 minutes");
    await dueSince(told, "24 hours 1 minute");
    await m.db().update(eventReminders).set({ notifiedFor: sql`${eventReminders.remindAt}` }).where(eq(eventReminders.eventId, told));
    await dueSince(done, "24 hours 1 minute");
    await m.db().update(events).set({ completedAt: new Date() }).where(eq(events.id, done));
    await dueSince(ancient, "9 days");

    const lines = vi.spyOn(process.stderr, "write").mockReturnValue(true);
    try {
      expect(await m.runReminders()).toEqual({ notified: 1, missed: 1, finished: true });
      expect(lines.mock.calls.map(([line]) => JSON.parse(String(line)) as object)).toEqual([
        expect.objectContaining({ level: "error", event: "reminders_missed", count: 1 }),
      ]);
    } finally {
      lines.mockRestore();
    }
    const skipped = await Promise.all(eventIds.map(async (eventId) => (await reminderOf(eventId)).skippedAt !== null));
    expect(skipped).toEqual([true, false, false, false, false]);
    expect((await m.db().select().from(notifications).where(eq(notifications.userId, id))).map(({ title }) => title)).toEqual(["Essay 2"]);
    expect(await m.runReminders()).toEqual({ notified: 0, missed: 0, finished: true });
  });
});

describe("too much", () => {
  it("handles more than fit in one batch", async () => {
    const { id } = await student(0);
    await addDue(id, 250);
    expect(await m.runReminders()).toEqual({ notified: 250, missed: 0, finished: true });
    expect(await notificationsOf(id)).toBe(250);
  });

  it("stops when time is up, and the next run goes on", async () => {
    const { id } = await student(0);
    await addDue(id, 250);
    expect(await m.runReminders({ budgetMs: 0 })).toEqual({ notified: 0, missed: 0, finished: false });
    let batches = 0;
    const first = await m.notifyDueReminders(() => batches++ < 1);
    expect(first.finished).toBe(false);
    expect(first.notified).toBeGreaterThan(0);
    expect(first.notified).toBeLessThan(250);
    expect(await m.runReminders()).toEqual({ notified: 250 - first.notified, missed: 0, finished: true });
    expect(await notificationsOf(id)).toBe(250);
  });
});
