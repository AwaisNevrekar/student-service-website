import { and, eq, inArray, sql } from "drizzle-orm";
import { afterAll, describe, expect, it } from "vitest";
import { courses, eventReminders, notifications, reminderDeliveries, users } from "@/db/schema";
import type { EventWithReminders } from "@/lib/data/events";
import type { NotificationList } from "@/lib/data/notifications";
import { db } from "@/lib/db";
import type { ReminderRun } from "@/lib/reminders/run";
import { BASE, cleanUp, createUser, emailsTo, type TestUser } from "../support/app";

/**
 * The reminders job through its real route, with real emails in the local inbox. Failures and crashes are in
 * reminders-faults.test.ts. The database is shared, so every check looks at its own students only.
 */
afterAll(cleanUp);

const CRON = "/api/cron/reminders";
const HOUR = 3_600_000;

async function runJob(): Promise<ReminderRun> {
  const response = await fetch(BASE + CRON, { headers: { authorization: `Bearer ${process.env.CRON_SECRET}` } });
  expect(response.status).toBe(200);
  return ((await response.json()) as { data: ReminderRun }).data;
}

async function add(user: TestUser, body: object = {}): Promise<EventWithReminders> {
  const startsAt = new Date(Date.now() + 40 * 24 * HOUR).toISOString();
  const event = { type: "assignment", title: "Essay", startsAt, reminderOffsets: [60], ...body };
  const answer = await user.client.post<EventWithReminders>("/api/events", event);
  expect(answer.error).toBeUndefined();
  return answer.data;
}
/** Moves the clock for these events: their reminders were due a minute ago. */
const makeDue = (eventIds: string[], ago = "1 minute") =>
  db()
    .update(eventReminders)
    .set({ remindAt: sql`now() - ${ago}::interval` })
    .where(inArray(eventReminders.eventId, eventIds));

const notified = (user: TestUser) =>
  db().select().from(notifications).where(eq(notifications.userId, user.id)).orderBy(notifications.title);
const deliveries = (user: TestUser) =>
  db().select().from(reminderDeliveries).where(eq(reminderDeliveries.userId, user.id));
/** Every email this student ever got. Waits a moment, so that one too many would be seen. */
const inbox = (user: TestUser, expected: number) =>
  expected === 0 ? emailsTo(user.email, 1, 500) : emailsTo(user.email, expected).then(() => emailsTo(user.email, expected + 1, 500));

describe("GET /api/cron/reminders", () => {
  it("does nothing without the right secret", async () => {
    const user = await createUser();
    await makeDue([(await add(user)).id]);
    const session = `__Host-session=${user.client.cookies.get("__Host-session")}`;
    const attempts: Record<string, string>[] = [
      {},
      { authorization: "Bearer wrong" },
      { authorization: "Bearer " },
      { authorization: process.env.CRON_SECRET ?? "" },
      { authorization: `Bearer ${process.env.CRON_SECRET}x` },
      { cookie: session },
    ];
    for (const headers of attempts) {
      const response = await fetch(BASE + CRON, { headers });
      expect(response.status).toBe(401);
      expect(Object.keys((await response.json()) as object)).toEqual(["error"]);
    }
    expect(await deliveries(user)).toEqual([]);
    expect(await notified(user)).toEqual([]);
  });

  it("sends each reminder once when five runs start together", async () => {
    const user = await createUser();
    const made = await Promise.all(["One", "Two", "Three"].map((title) => add(user, { title, reminderOffsets: [60, 120] })));
    await makeDue(made.map(({ id }) => id));
    await Promise.all(Array.from({ length: 5 }, runJob));

    const titles = ["One", "One", "Three", "Three", "Two", "Two"];
    expect((await notified(user)).map(({ title }) => title)).toEqual(titles);
    const mails = await inbox(user, 6);
    expect(mails.map(({ subject }) => subject.split(":")[0]).sort()).toEqual(titles);
    const rows = await deliveries(user);
    expect(rows).toHaveLength(12);
    expect(new Set(rows.map(({ status }) => status))).toEqual(new Set(["sent"]));
    expect(rows.filter(({ channel, attempts }) => channel === "email" && attempts === 1)).toHaveLength(6);

    await runJob();
    expect(await inbox(user, 6)).toHaveLength(6);
    expect(await notified(user)).toHaveLength(6);
  }, 60_000);
});

describe("after an edit", () => {
  it("does not send again when the time stays, and sends once for a new time", async () => {
    const user = await createUser();
    const event = await add(user, { title: "Report" });
    const path = `/api/events/${event.id}`;
    await makeDue([event.id]);
    await runJob();
    expect(await inbox(user, 1)).toHaveLength(1);

    const sameTime = { title: "Report, final", startsAt: event.startsAt, allDay: false, reminderOffsets: [60] };
    expect((await user.client.patch(path, sameTime)).status).toBe(200);
    await runJob();
    expect([(await inbox(user, 1)).length, (await notified(user)).length]).toEqual([1, 1]);

    const startsAt = new Date(Date.parse(event.startsAt) + 24 * HOUR).toISOString();
    const moved = await user.client.patch<EventWithReminders>(path, { startsAt });
    expect(moved.data.reminders[0]?.id).toBe(event.reminders[0]?.id);
    await runJob();
    expect(await inbox(user, 1)).toHaveLength(1);
    await makeDue([event.id], "30 seconds");
    await Promise.all([runJob(), runJob()]);
    expect([(await inbox(user, 2)).length, (await notified(user)).length]).toEqual([2, 2]);
  }, 60_000);

  it("never sends a reminder whose time had passed when it was saved", async () => {
    const user = await createUser();
    const startsAt = new Date(Date.now() + HOUR).toISOString();
    const event = await add(user, { startsAt, reminderOffsets: [120, 1440] });
    expect(event.reminders.every(({ skippedAt }) => skippedAt !== null)).toBe(true);
    // Moved, but still too late.
    await user.client.patch(`/api/events/${event.id}`, { startsAt: new Date(Date.now() + HOUR / 2).toISOString() });
    await runJob();
    expect(await deliveries(user)).toEqual([]);
    expect(await inbox(user, 0)).toEqual([]);
  });
});

describe("who gets what", () => {
  it("leaves out done, deleted and unverified, and picks up what is not done after all", async () => {
    const user = await createUser();
    const [done, gone] = [await add(user, { title: "Done" }), await add(user, { title: "Gone" })];
    await makeDue([done.id, gone.id]);
    await user.client.patch(`/api/events/${done.id}`, { completed: true });
    await user.client.delete(`/api/events/${gone.id}`);
    const unverified = await createUser();
    await makeDue([(await add(unverified)).id]);
    await db().update(users).set({ emailVerifiedAt: null }).where(eq(users.id, unverified.id));

    await runJob();
    expect([await deliveries(user), await deliveries(unverified)]).toEqual([[], []]);

    await user.client.patch(`/api/events/${done.id}`, { completed: false });
    await runJob();
    expect((await notified(user)).map(({ title }) => title)).toEqual(["Done"]);
    expect(await inbox(user, 1)).toHaveLength(1);
  });

  it("only notifies in the app when emails are off, also after they are turned on again", async () => {
    const user = await createUser();
    const setEmails = (emailReminders: boolean) =>
      db().update(users).set({ emailReminders }).where(eq(users.id, user.id));
    await setEmails(false);
    await makeDue([(await add(user)).id]);
    await runJob();
    await setEmails(true);
    await runJob();
    expect(await notified(user)).toHaveLength(1);
    expect(await inbox(user, 0)).toEqual([]);
  });

  it("closes a reminder that is more than 24 hours late instead of sending it", async () => {
    const user = await createUser();
    const event = await add(user);
    await makeDue([event.id], "25 hours");
    expect((await runJob()).missed).toBeGreaterThan(0);
    const [reminder] = (await user.client.get<EventWithReminders>(`/api/events/${event.id}`)).data.reminders;
    expect(reminder?.skippedAt).not.toBeNull();
    expect([await deliveries(user), await notified(user)]).toEqual([[], []]);
  });
});

describe("what it says", () => {
  it("has the title, date, course and place, never the notes", async () => {
    const user = await createUser({ timezone: "Asia/Dubai" });
    const [course] = await db()
      .insert(courses)
      .values({ userId: user.id, name: "Law & <b>Order</b>" })
      .returning({ id: courses.id });
    const timed = await add(user, {
      title: 'Essay "one"\r\nBcc: x <script>alert(1)</script>',
      startsAt: "2027-02-09T19:59:00Z",
      courseId: course!.id,
      location: "Hall 2",
      notes: "SECRET-NOTES",
      reminderOffsets: [120],
    });
    const wholeDay = await add(user, { type: "exam", title: "Physics", startsAt: "2027-02-09T20:00:00Z", allDay: true, reminderOffsets: [0] });
    await makeDue([timed.id, wholeDay.id]);
    await runJob();

    const title = 'Essay "one" Bcc: x <script>alert(1)</script>';
    const rows = (await user.client.get<NotificationList>("/api/notifications")).data.notifications;
    expect(rows.map(({ body, href, kind }) => [kind, body, href]).sort()).toEqual([
      ["reminder", "Assignment. Due Tue 9 Feb, 23:59.", `/calendar?event=${timed.id}`],
      ["reminder", "Exam. On Wed 10 Feb.", `/calendar?event=${wholeDay.id}`],
    ]);

    const mails = await inbox(user, 2);
    const essay = mails.find(({ subject }) => subject.startsWith("Essay"));
    const exam = mails.find(({ subject }) => subject.startsWith("Physics"));
    expect(essay?.subject).toBe(`${title}: due Tue 9 Feb, 23:59`);
    expect(essay?.text.split("\n\n")).toEqual([
      title,
      "Assignment for Law & <b>Order</b>",
      "Due: Tue 9 Feb 2027, 23:59 (Asia/Dubai)",
      "Where: Hall 2",
      "Already finished? Mark it as done and its reminders stop.",
      `Open in Notch:\n${BASE}/calendar?event=${timed.id}`,
      `You asked for this reminder: 2 hours before. To stop reminder emails, turn them off in Settings: ${BASE}/settings#reminders`,
      "Notch\n",
    ]);
    expect(essay?.html).toContain("Law &#38; &#60;b&#62;Order&#60;/b&#62;");
    expect(essay?.html).not.toMatch(/<script|<b>|<img|SECRET-NOTES/);
    expect(essay?.text).not.toContain("SECRET-NOTES");
    expect(exam?.subject).toBe("Physics: Wed 10 Feb");
    expect(exam?.text).toContain("Exam\n\nStarts: Wed 10 Feb 2027\n\nOpen in");
    expect(exam?.text).toContain("On the day at 09:00");
    const emails = and(eq(reminderDeliveries.userId, user.id), eq(reminderDeliveries.channel, "email"));
    expect(await db().$count(reminderDeliveries, and(emails, eq(reminderDeliveries.status, "sent")))).toBe(2);
  });
});
