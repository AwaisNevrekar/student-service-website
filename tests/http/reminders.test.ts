import { eq, inArray, sql } from "drizzle-orm";
import { afterAll, describe, expect, it } from "vitest";
import { eventReminders, notifications, users } from "@/db/schema";
import type { EventWithReminders } from "@/lib/data/events";
import type { NotificationList } from "@/lib/data/notifications";
import { db } from "@/lib/db";
import type { ReminderRun } from "@/lib/reminders/run";
import { BASE, cleanUp, createUser, emailsTo, type TestUser } from "../support/app";

/**
 * The reminders job through its real route. Overlaps, crashes and limits are in reminders-faults.test.ts. The
 * database is shared, so every check looks at its own students only.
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
const titles = async (user: TestUser) => (await notified(user)).map(({ title }) => title);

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
    expect(await notified(user)).toEqual([]);
  });

  it("notifies of each reminder once when five runs start together, and sends no email", async () => {
    const user = await createUser();
    const made = await Promise.all(["One", "Two", "Three"].map((title) => add(user, { title, reminderOffsets: [60, 120] })));
    await makeDue(made.map(({ id }) => id));
    await Promise.all(Array.from({ length: 5 }, runJob));

    const twiceEach = ["One", "One", "Three", "Three", "Two", "Two"];
    expect(await titles(user)).toEqual(twiceEach);
    await runJob();
    expect(await titles(user)).toEqual(twiceEach);
    expect(await emailsTo(user.email, 1, 500)).toEqual([]);
  });
});

describe("after an edit", () => {
  it("does not come again when the time stays, and comes once for a new time", async () => {
    const user = await createUser();
    const event = await add(user, { title: "Report" });
    const path = `/api/events/${event.id}`;
    await makeDue([event.id]);
    await runJob();
    expect(await titles(user)).toEqual(["Report"]);

    const sameTime = { title: "Report, final", startsAt: event.startsAt, allDay: false, reminderOffsets: [60] };
    expect((await user.client.patch(path, sameTime)).status).toBe(200);
    await runJob();
    expect(await titles(user)).toEqual(["Report"]);

    const startsAt = new Date(Date.parse(event.startsAt) + 24 * HOUR).toISOString();
    const moved = await user.client.patch<EventWithReminders>(path, { startsAt });
    expect(moved.data.reminders[0]?.id).toBe(event.reminders[0]?.id);
    await runJob();
    expect(await titles(user)).toEqual(["Report"]);
    await makeDue([event.id], "30 seconds");
    await Promise.all([runJob(), runJob()]);
    expect(await titles(user)).toEqual(["Report", "Report, final"]);
  });

  it("never notifies of a reminder whose time had passed when it was saved", async () => {
    const user = await createUser();
    const startsAt = new Date(Date.now() + HOUR).toISOString();
    const event = await add(user, { startsAt, reminderOffsets: [120, 1440] });
    expect(event.reminders.every(({ skippedAt }) => skippedAt !== null)).toBe(true);
    // Moved, but still too late.
    await user.client.patch(`/api/events/${event.id}`, { startsAt: new Date(Date.now() + HOUR / 2).toISOString() });
    await runJob();
    expect(await notified(user)).toEqual([]);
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
    expect([await notified(user), await notified(unverified)]).toEqual([[], []]);

    await user.client.patch(`/api/events/${done.id}`, { completed: false });
    await runJob();
    expect(await titles(user)).toEqual(["Done"]);
  });

  it("closes a reminder that is more than 24 hours late", async () => {
    const user = await createUser();
    const event = await add(user);
    await makeDue([event.id], "25 hours");
    expect((await runJob()).missed).toBeGreaterThan(0);
    const [reminder] = (await user.client.get<EventWithReminders>(`/api/events/${event.id}`)).data.reminders;
    expect(reminder?.skippedAt).not.toBeNull();
    expect(await notified(user)).toEqual([]);
  });
});

it("says what, when and where to look, never the notes", async () => {
  const user = await createUser({ timezone: "Asia/Dubai" });
  const title = 'Essay "one" <script>alert(1)</script>';
  const timed = await add(user, { title, startsAt: "2027-02-09T19:59:00Z", notes: "SECRET-NOTES", reminderOffsets: [120] });
  const wholeDay = await add(user, { type: "exam", title: "Physics", startsAt: "2027-02-09T20:00:00Z", allDay: true, reminderOffsets: [0] });
  await makeDue([timed.id, wholeDay.id]);
  await runJob();
  const { data, text } = await user.client.get<NotificationList>("/api/notifications");
  expect(data.notifications.map((each) => [each.kind, each.title, each.body, each.href]).sort()).toEqual([
    ["reminder", title, "Assignment. Due Tue 9 Feb, 23:59.", `/calendar?event=${timed.id}`],
    ["reminder", "Physics", "Exam. On Wed 10 Feb.", `/calendar?event=${wholeDay.id}`],
  ]);
  expect(text).not.toContain("SECRET-NOTES");
});
