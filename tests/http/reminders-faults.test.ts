import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { eq, sql } from "drizzle-orm";
import { Client as PgClient } from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { emailUsage, eventReminders, events, notifications, reminderDeliveries, users } from "@/db/schema";
import { runMigrations } from "@/scripts/migrate";
import { emailsTo } from "../support/app";

/**
 * What happens to reminders when something breaks. The real job runs in this process, on an empty database of
 * its own, so counts are exact and a stop between two steps can be placed. Between the job and the local mail
 * server stands a small proxy that can fail in the ways a provider does.
 */

const DATABASE = "reminder_checks";
/** Reminders stop at 80% of it: 8 emails. */
const CAP = 10;
const serverUrl = process.env.DATABASE_URL ?? "";
const mailUrl = process.env.RESEND_API_URL ?? "";

type Fault = { status: number; name: string } | "lost answer";
let faults: Fault[] = [];
let calls: string[] = [];
let proxy: Server;

type Modules = Awaited<ReturnType<typeof load>>;
let m: Modules;
async function load() {
  vi.resetModules();
  const [database, data, run, queue, emails] = await Promise.all([
    import("@/lib/db"),
    import("@/lib/data/events"),
    import("@/lib/reminders/run"),
    import("@/lib/reminders/queue"),
    import("@/lib/reminders/emails"),
  ]);
  return { ...database, ...data, ...run, ...queue, ...emails };
}

async function admin(statement: string): Promise<void> {
  const client = new PgClient({ connectionString: serverUrl });
  await client.connect();
  await client.query(statement);
  await client.end();
}

beforeAll(async () => {
  proxy = createServer(async (request, response) => {
    const chunks: Buffer[] = [];
    for await (const chunk of request) chunks.push(chunk as Buffer);
    calls.push(String(request.headers["idempotency-key"]));
    const fault = faults.shift();
    if (fault && fault !== "lost answer") {
      response.writeHead(fault.status, { "content-type": "application/json" });
      return response.end(JSON.stringify({ name: fault.name, message: "Refused by the test" }));
    }
    const answer = await fetch(mailUrl + request.url, {
      method: "POST",
      headers: {
        authorization: String(request.headers.authorization),
        "content-type": "application/json",
        "idempotency-key": String(request.headers["idempotency-key"]),
      },
      body: Buffer.concat(chunks),
    });
    const body = await answer.text();
    // The email is out, but the job never hears about it. A crash right after sending looks the same.
    if (fault === "lost answer") return request.socket.destroy();
    response.writeHead(answer.status, { "content-type": "application/json" });
    return response.end(body);
  });
  await new Promise<void>((resolve) => proxy.listen(0, "127.0.0.1", resolve));

  await admin(`drop database if exists ${DATABASE} with (force)`);
  await admin(`create database ${DATABASE}`);
  const ownUrl = Object.assign(new URL(serverUrl), { pathname: `/${DATABASE}` }).href;
  await runMigrations(ownUrl);
  Object.assign(process.env, {
    DATABASE_URL: ownUrl,
    RESEND_API_URL: `http://127.0.0.1:${(proxy.address() as AddressInfo).port}`,
    EMAIL_MONTHLY_CAP: String(CAP),
  });
  m = await load();
});

afterAll(async () => {
  await m?.closeDb();
  await admin(`drop database if exists ${DATABASE} with (force)`);
  await new Promise((resolve) => proxy.close(resolve));
});

beforeEach(async () => {
  await m.db().delete(users);
  await m.db().delete(emailUsage);
  faults = [];
  calls = [];
});

interface Student {
  id: string;
  email: string;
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
    eventIds.push(event.id);
  }
  await m.db().update(eventReminders).set({ remindAt: sql`now() - interval '1 minute'` });
  return { id: user!.id, email, eventIds };
}

/** The same, with the emails waiting to be claimed. */
async function queued(due = 1): Promise<Student> {
  const user = await student(due);
  expect(await m.queueDueReminders(() => true)).toBe(due);
  return user;
}

const emails = () =>
  m
    .db()
    .select()
    .from(reminderDeliveries)
    .where(eq(reminderDeliveries.channel, "email"))
    .orderBy(reminderDeliveries.createdAt, reminderDeliveries.id);
const states = async () => (await emails()).map(({ status, attempts }) => `${status} ${attempts}`).sort();
const later = (minutes: number) =>
  m.db().update(reminderDeliveries).set({ claimedAt: sql`${reminderDeliveries.claimedAt} - make_interval(mins => ${minutes})` });
const inbox = (email: string, expected: number) =>
  emailsTo(email, Math.max(expected, 1), expected === 0 ? 400 : 8_000).then(() => emailsTo(email, expected + 1, 400));
const down = { status: 503, name: "service_unavailable" };

describe("a crash", () => {
  it("after sending and before recording it does not send a second email", async () => {
    const { email } = await student();
    faults = ["lost answer"];
    expect(await m.runReminders()).toMatchObject({ notified: 1, sent: 0, retrying: 1 });
    expect(await states()).toEqual(["sending 1"]);
    expect(await inbox(email, 1)).toHaveLength(1);

    // Too early: the first run may still be busy.
    expect(await m.runReminders()).toMatchObject({ sent: 0, retrying: 0 });
    expect(calls).toHaveLength(1);

    await later(11);
    expect(await m.runReminders()).toMatchObject({ notified: 0, sent: 1 });
    expect(await states()).toEqual(["sent 2"]);
    expect(calls).toEqual([`reminder/${(await emails())[0]!.id}`, calls[0]]);
    expect(await inbox(email, 1)).toHaveLength(1);
  });

  it("does not send a second email either when the title changed in between", async () => {
    const { id, email, eventIds } = await student();
    faults = ["lost answer"];
    await m.runReminders();
    await m.updateEvent(id, eventIds[0]!, { title: "Another title" });
    await later(11);
    expect(await m.runReminders()).toMatchObject({ sent: 1 });
    expect((await inbox(email, 1)).map(({ subject }) => subject.split(":")[0])).toEqual(["Essay 1"]);
  });

  it("before sending does not lose the email", async () => {
    const { email } = await queued();
    expect(await m.claimEmails()).toHaveLength(1);
    expect(await m.runReminders()).toMatchObject({ sent: 0 });
    expect(await inbox(email, 0)).toEqual([]);
    await later(11);
    expect(await m.runReminders()).toMatchObject({ sent: 1 });
    expect(await inbox(email, 1)).toHaveLength(1);
  });

  it("on the last try is given up on, not repeated", async () => {
    await queued();
    await m.claimEmails();
    await m.db().update(reminderDeliveries).set({ attempts: 5 }).where(eq(reminderDeliveries.channel, "email"));
    expect(await m.runReminders()).toMatchObject({ sent: 0, failed: 0 });
    await later(11);
    expect(await m.runReminders()).toMatchObject({ sent: 0, failed: 1 });
    expect(await states()).toEqual(["failed 5"]);
    expect(calls).toEqual([]);
  });
});

describe("several runs at once", () => {
  /** Opens every connection first. Otherwise the first run is done before the others have even connected. */
  const together = async <T>(work: () => Promise<T>): Promise<T[]> => {
    await Promise.all(Array.from({ length: 5 }, () => m.db().execute(sql`select pg_sleep(0.05)`)));
    return Promise.all(Array.from({ length: 5 }, work));
  };
  /** The job must step over a locked row. Waiting for it would hold up everybody's reminders. */
  const atOnce = <T>(work: Promise<T>): Promise<T | "waited"> =>
    Promise.race([work, new Promise<"waited">((resolve) => setTimeout(resolve, 3_000, "waited"))]);

  it("claims every email for one run only", async () => {
    for (let round = 0; round < 5; round++) {
      await m.db().delete(users);
      await queued(5);
      const claims = (await together(m.claimEmails)).flat();
      expect(claims.map(({ attempts }) => attempts)).toEqual([1, 1, 1, 1, 1]);
      expect(new Set(claims.map(({ id }) => id)).size).toBe(5);
    }
  });

  it("does not wait for, or take, an email that another run is just claiming", async () => {
    await queued(3);
    const [taken, ...free] = await emails();
    await m.db().transaction(async (tx) => {
      await tx.select().from(reminderDeliveries).where(eq(reminderDeliveries.id, taken!.id)).for("update");
      const claims = await atOnce(m.claimEmails());
      expect(claims).toEqual(expect.arrayContaining(free.map(({ id }) => ({ id, attempts: 1 }))));
      expect(claims).toHaveLength(2);
    });
  });

  it("creates one notification for each reminder", async () => {
    for (let round = 0; round < 5; round++) {
      await m.db().delete(users);
      await student(5);
      const counts = await together(() => m.queueDueReminders(() => true));
      expect(counts.reduce((sum, count) => sum + count, 0)).toBe(5);
      expect(await m.db().$count(notifications)).toBe(5);
      expect(await states()).toEqual(Array(5).fill("pending 0"));
    }
  });

  it("leaves an event alone while the student is saving it, and comes back for it", async () => {
    const { eventIds } = await student(2);
    await m.db().transaction(async (tx) => {
      await tx.select().from(events).where(eq(events.id, eventIds[0]!)).for("update");
      expect(await atOnce(m.queueDueReminders(() => true))).toBe(1);
    });
    expect(await m.queueDueReminders(() => true)).toBe(1);
    expect(await m.db().$count(notifications)).toBe(2);
  });

  it("an old run that wakes up cannot touch a claim that another run took over", async () => {
    const { email } = await queued();
    const [old] = await m.claimEmails();
    await later(11);
    const [current] = await m.claimEmails();
    expect([old!.attempts, current]).toEqual([1, { id: old!.id, attempts: 2 }]);
    expect(await m.sendClaimed(old!)).toBe("skipped");
    expect(calls).toEqual([]);
    expect(await states()).toEqual(["sending 2"]);
    expect(await m.sendClaimed(current!)).toBe("sent");
    expect(await inbox(email, 1)).toHaveLength(1);
  });
});

describe("something changes between claim and send", () => {
  const changes: [string, (user: Student) => Promise<unknown>][] = [
    ["done", ({ id, eventIds }) => m.updateEvent(id, eventIds[0]!, { completed: true })],
    ["moved", ({ id, eventIds }) => m.updateEvent(id, eventIds[0]!, { startsAt: new Date(Date.now() + 50 * 86_400_000) })],
    ["reminder removed", ({ id, eventIds }) => m.updateEvent(id, eventIds[0]!, { reminderOffsets: [] })],
    ["deleted", ({ id, eventIds }) => m.deleteEvent(id, eventIds[0]!)],
    ["emails turned off", ({ id }) => m.db().update(users).set({ emailReminders: false }).where(eq(users.id, id))],
    ["account deleted", ({ id }) => m.db().delete(users).where(eq(users.id, id))],
  ];
  it.each(changes)("%s: no email", async (_name, change) => {
    const user = await queued();
    const [claim] = await m.claimEmails();
    await change(user);
    expect(await m.sendClaimed(claim!)).toBe("skipped");
    expect((await states()).filter((state) => state !== "skipped 1")).toEqual([]);
    await later(11);
    expect(await m.runReminders()).toMatchObject({ sent: 0, notified: 0 });
    expect(calls).toEqual([]);
  });
});

describe("the provider refuses", () => {
  it("for good: gives up at once, and the notification in the app stays", async () => {
    const { id } = await student();
    faults = [{ status: 422, name: "validation_error" }];
    expect(await m.runReminders()).toMatchObject({ notified: 1, failed: 1, sent: 0 });
    await later(11);
    await m.runReminders();
    expect([await states(), calls.length]).toEqual([["failed 1"], 1]);
    expect(await m.db().$count(notifications, eq(notifications.userId, id))).toBe(1);
  });

  it("for now: tries five times, ten minutes apart, and then gives up", async () => {
    await student();
    faults = Array.from({ length: 9 }, () => down);
    for (let run = 1; run <= 6; run++) {
      await m.runReminders();
      await later(11);
    }
    expect([await states(), calls.length]).toEqual([["failed 5"], 5]);
  });

  it("everything: stops after three, and gives the others back untouched", async () => {
    const { email } = await student(5);
    faults = [down, down, down];
    expect(await m.runReminders()).toMatchObject({ notified: 5, sent: 0, retrying: 3 });
    expect(await states()).toEqual(["pending 0", "pending 0", "sending 1", "sending 1", "sending 1"]);
    expect(await m.runReminders()).toMatchObject({ sent: 2 });
    await later(11);
    expect(await m.runReminders()).toMatchObject({ sent: 3 });
    const subjects = (await inbox(email, 5)).map(({ subject }) => subject.split(":")[0]).sort();
    expect(subjects).toEqual(["Essay 1", "Essay 2", "Essay 3", "Essay 4", "Essay 5"]);
  }, 60_000);
});

describe("limits", () => {
  it("stops at 80% of the monthly cap, keeps the emails waiting, and sends them when there is room", async () => {
    const { email } = await student(3);
    const month = sql`to_char(now() at time zone 'utc', 'YYYY-MM')`;
    await m.db().insert(emailUsage).values({ month, sent: 7 });
    expect(await m.runReminders()).toMatchObject({ notified: 3, sent: 1, failed: 0, retrying: 0 });
    expect(await states()).toEqual(["pending 0", "pending 0", "sent 1"]);
    expect((await m.db().select().from(emailUsage)).map(({ sent }) => sent)).toEqual([8]);
    expect(await m.runReminders()).toMatchObject({ sent: 0 });
    expect(calls).toHaveLength(1);

    await m.db().update(emailUsage).set({ sent: 0 });
    expect(await m.runReminders()).toMatchObject({ sent: 2 });
    expect(await inbox(email, 3)).toHaveLength(3);
  });

  it("stops when time is up, and the next run goes on", async () => {
    const { email } = await student(4);
    expect(await m.runReminders({ budgetMs: 0 })).toMatchObject({ notified: 0, sent: 0, finished: false });
    // One email a second, so not all four fit.
    const first = await m.runReminders({ budgetMs: 1_600 });
    expect(first).toMatchObject({ notified: 4, finished: false });
    expect(first.sent).toBeGreaterThan(0);
    expect(first.sent).toBeLessThan(4);
    expect((await states()).filter((state) => state !== "sent 1")).toEqual(Array(4 - first.sent).fill("pending 0"));
    const second = await m.runReminders();
    expect([first.sent + second.sent, second.finished]).toEqual([4, true]);
    expect(await inbox(email, 4)).toHaveLength(4);
  });

  it("does not send an email that is older than the provider's memory of its key", async () => {
    const { email } = await student(2);
    faults = ["lost answer", "lost answer"];
    await m.runReminders();
    const [first, second] = await emails();
    const age = (id: string, value: string) =>
      m.db().update(reminderDeliveries).set({ createdAt: sql`now() - ${value}::interval` }).where(eq(reminderDeliveries.id, id));
    await age(first!.id, "23 hours 55 minutes");
    await age(second!.id, "24 hours 1 minute");
    await later(11);
    calls = [];
    expect(await m.runReminders()).toMatchObject({ sent: 0, failed: 1 });
    expect(calls).toEqual([]);
    expect(await inbox(email, 2)).toHaveLength(2);
  });

  /** More events with a reminder that is due, straight into the database. */
  const addDue = (userId: string, count: number) =>
    m.db().execute(sql`
      with e as (
        insert into events (user_id, type, title, starts_at)
        select ${userId}, 'custom', 'Many', now() + interval '1 day' from generate_series(1, ${count}::int) returning id, user_id
      )
      insert into event_reminders (user_id, event_id, offset_minutes, remind_at)
      select user_id, id, 60, now() - (row_number() over () / 70) * interval '1 microsecond' - interval '1 minute' from e`);

  it("handles more due reminders than fit in one batch", async () => {
    const { id } = await student(0);
    await m.db().update(users).set({ emailReminders: false });
    await addDue(id, 250);
    expect(await m.runReminders()).toMatchObject({ notified: 250, finished: true });
    expect(await m.db().$count(notifications)).toBe(250);
  });

  const queue = () => m.queueDueReminders(() => true);
  const of = async (userId: string) => {
    const rows = (await emails()).filter((row) => row.userId === userId);
    return { pending: rows.filter(({ status }) => status === "pending").length, skipped: rows.filter(({ status }) => status === "skipped").length };
  };
  /** As if everything up to now had been queued that much earlier. */
  const age = async (value: string) => {
    for (const table of [reminderDeliveries, notifications]) {
      await m.db().update(table).set({ createdAt: sql`${table.createdAt} - ${value}::interval` });
    }
  };

  it("emails one student at most 10 times in an hour, and shows every reminder in the app", async () => {
    const [busy, other] = [await student(12), await student(2)];
    const [first] = await m.db().select().from(eventReminders).where(eq(eventReminders.eventId, busy.eventIds[11]!));
    await m.db().update(eventReminders).set({ remindAt: sql`now() - interval '2 hours'` }).where(eq(eventReminders.id, first!.id));
    expect(await queue()).toBe(14);
    expect([await of(busy.id), await of(other.id)]).toEqual([{ pending: 10, skipped: 2 }, { pending: 2, skipped: 0 }]);
    expect(await m.db().$count(notifications, eq(notifications.userId, busy.id))).toBe(12);
    // The ones that have waited longest go first.
    expect((await emails()).find(({ reminderId }) => reminderId === first!.id)?.status).toBe("pending");

    // A later run knows about the first one. Another student is not held up.
    await addDue(busy.id, 3);
    await addDue(other.id, 3);
    expect(await queue()).toBe(6);
    expect([await of(busy.id), await of(other.id)]).toEqual([{ pending: 10, skipped: 5 }, { pending: 5, skipped: 0 }]);
    expect(await m.db().$count(notifications, eq(notifications.userId, busy.id))).toBe(15);

    await age("61 minutes");
    await addDue(busy.id, 3);
    await queue();
    expect(await of(busy.id)).toEqual({ pending: 13, skipped: 5 });
  });

  it("emails one student at most 30 times in a day", async () => {
    const { id } = await student(0);
    for (const pending of [10, 20, 30, 30]) {
      await addDue(id, 11);
      await queue();
      expect((await of(id)).pending).toBe(pending);
      await age("61 minutes");
    }
    await age("24 hours");
    await addDue(id, 1);
    await queue();
    expect((await of(id)).pending).toBe(31);
  });

  it("counts only emails that were not skipped", async () => {
    const { id } = await student(12);
    await m.db().update(users).set({ emailReminders: false });
    await queue();
    await m.db().update(users).set({ emailReminders: true });
    await addDue(id, 2);
    await queue();
    expect(await of(id)).toEqual({ pending: 2, skipped: 12 });
  });

  it("does not make room for more when the student deletes the events", async () => {
    const { id, eventIds } = await student(10);
    await queue();
    for (const eventId of eventIds) await m.deleteEvent(id, eventId);
    await addDue(id, 2);
    await queue();
    expect(await of(id)).toEqual({ pending: 0, skipped: 2 });
  });

  it("holds over several batches, and when several runs queue at once", async () => {
    for (let round = 0; round < 3; round++) {
      await m.db().delete(users);
      const { id } = await student(0);
      await addDue(id, 250);
      const counts = await Promise.all(Array.from({ length: 5 }, queue));
      expect(counts.reduce((sum, count) => sum + count, 0)).toBe(250);
      expect(await of(id)).toEqual({ pending: 10, skipped: 240 });
      expect(await m.db().$count(notifications)).toBe(250);
    }
  });
});
