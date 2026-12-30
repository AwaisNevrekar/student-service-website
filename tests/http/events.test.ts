import { randomUUID } from "node:crypto";
import { and, asc, eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { attendanceRecords, classMeetings, courses, eventReminders, events, users } from "@/db/schema";
import { getToday, hasEvents, type Calendar, type EventWithReminders, type ListedEvent } from "@/lib/data/events";
import { db } from "@/lib/db";
import { addDays, localDate, localDayBounds, weekdayOf, zonedTimeToUtc } from "@/lib/logic";
import { cleanUp, Client, createUser, type TestUser } from "../support/app";

afterAll(cleanUp);

const EVENTS = "/api/events";
const EXPORT = "/api/calendar/export";
const DAY = 86_400_000;
const inDays = (days: number) => new Date(Math.floor(Date.now() / 60_000) * 60_000 + days * DAY);
const range = (from: Date, to: Date) => `${EVENTS}?from=${from.toISOString()}&to=${to.toISOString()}`;
const essay = (body: object = {}) => ({ type: "assignment", title: "Essay", startsAt: inDays(20).toISOString(), ...body });

async function add(user: TestUser, body: object = {}): Promise<EventWithReminders> {
  const answer = await user.client.post<EventWithReminders>(EVENTS, essay(body));
  expect(answer.error).toBeUndefined();
  return answer.data;
}
const change = (user: TestUser, id: string, body: object) =>
  user.client.patch<EventWithReminders>(`${EVENTS}/${id}`, body);
const list = async (user: TestUser, from: Date, to: Date) => (await user.client.get<Calendar>(range(from, to))).data;
const stored = async (id: string) => (await db().select().from(events).where(eq(events.id, id)))[0];
const total = (userId: string) => db().$count(events, eq(events.userId, userId));
const reminderRows = (eventId: string) =>
  db().select().from(eventReminders).where(eq(eventReminders.eventId, eventId)).orderBy(asc(eventReminders.offsetMinutes));

async function addCourse(user: TestUser, fields: Partial<typeof courses.$inferInsert> = {}): Promise<string> {
  const [course] = await db()
    .insert(courses)
    .values({ name: "Calculus", ...fields, userId: user.id })
    .returning({ id: courses.id });
  return course!.id;
}
async function addMeeting(user: TestUser, courseId: string, fields: Partial<typeof classMeetings.$inferInsert> = {}) {
  const [meeting] = await db()
    .insert(classMeetings)
    .values({ weekday: 1, startMinute: 600, endMinute: 660, ...fields, courseId, userId: user.id })
    .returning({ id: classMeetings.id });
  return meeting!.id;
}

describe("who may call it", () => {
  let owner: TestUser;
  let other: TestUser;
  let event: EventWithReminders;
  const everyRoute = () =>
    [
      ["GET", range(inDays(0), inDays(30)), undefined],
      ["POST", EVENTS, essay()],
      ["GET", `${EVENTS}/${event.id}`, undefined],
      ["PATCH", `${EVENTS}/${event.id}`, { title: "Changed" }],
      ["DELETE", `${EVENTS}/${event.id}`, undefined],
      ["GET", EXPORT, undefined],
    ] as const;

  beforeAll(async () => {
    [owner, other] = await Promise.all([createUser(), createUser()]);
    event = await add(owner, { title: "Private essay", notes: "Private notes" });
  });

  it("refuses visitors, unverified students and requests without a CSRF token", async () => {
    const visitor = new Client();
    const unverified = await createUser({ verified: false });
    for (const [method, path, body] of everyRoute()) {
      const label = `${method} ${path}`;
      expect((await visitor.call(method, path, body)).status, label).toBe(401);
      const early = await unverified.client.call(method, path, body);
      expect([early.status, early.error?.code], label).toEqual([403, "email_unverified"]);
      if (method === "GET") continue;
      const forged = await owner.client.call(method, path, body, { csrf: false });
      expect([forged.status, forged.error?.code], label).toEqual([403, "csrf_invalid"]);
    }
    expect(await total(unverified.id)).toBe(0);
    expect(await total(owner.id)).toBe(1);
    expect((await stored(event.id))?.title).toBe("Private essay");
  });

  it("hides one student's events from another, and leaves them as they are", async () => {
    const path = `${EVENTS}/${event.id}`;
    const before = await stored(event.id);
    const answers = [
      await other.client.get(path),
      await other.client.patch(path, { title: "Mine now", reminderOffsets: [], completed: true }),
      await other.client.delete(path),
    ];
    const missing = await other.client.get(`${EVENTS}/${randomUUID()}`);
    for (const answer of answers) {
      expect([answer.status, answer.error]).toEqual([404, missing.error]);
    }
    expect((await other.client.get(`${EVENTS}/not-an-id`)).status).toBe(404);
    expect(await stored(event.id)).toEqual(before);
    expect(await reminderRows(event.id)).toHaveLength(3);

    expect((await list(other, inDays(0), inDays(30))).events).toEqual([]);
    expect((await other.client.get(EXPORT)).text).not.toContain("Private");
    const today = await getToday(other.id, { now: inDays(19) });
    expect([today.events, today.upcoming, today.overdue]).toEqual([[], { items: [], total: 0 }, { items: [], total: 0 }]);
  });

  it("refuses a course of another student, on a new event and on an edit", async () => {
    const courseId = await addCourse(owner);
    const own = await add(other);
    const answers = [
      await other.client.post(EVENTS, essay({ courseId })),
      await change(other, own.id, { courseId }),
      await change(other, own.id, { courseId: randomUUID() }),
    ];
    for (const { status, error } of answers) {
      expect([status, error?.code, error?.fields]).toEqual([
        404,
        "not_found",
        { courseId: "This was deleted. Choose another one." },
      ]);
    }
    expect(await total(other.id)).toBe(1);
    expect((await stored(own.id))?.courseId).toBeNull();
  });

  it("lets the owner read, change and delete it", async () => {
    const path = `${EVENTS}/${event.id}`;
    expect((await owner.client.get<EventWithReminders>(path)).data).toEqual(event);
    expect((await change(owner, event.id, { title: "Changed" })).data.title).toBe("Changed");
    expect((await owner.client.delete(path)).data).toEqual({ ok: true });
    expect(await stored(event.id)).toBeUndefined();
    expect(await reminderRows(event.id)).toEqual([]);
    expect((await owner.client.delete(path)).status).toBe(404);
  });

  it("refuses unknown fields and bad values everywhere", async () => {
    const user = await createUser();
    const { id } = await add(user);
    const field = async (method: string, path: string, body?: unknown) => {
      const { status, error } = await user.client.call(method, path, body);
      return [status, ...Object.keys(error?.fields ?? {})];
    };
    expect(await field("POST", EVENTS, essay({ userId: id }))).toEqual([400, "userId"]);
    expect(await field("PATCH", `${EVENTS}/${id}`, { completedAt: null })).toEqual([400, "completedAt"]);
    expect(await field("DELETE", `${EVENTS}/${id}`, { force: true })).toEqual([400, "force"]);
    expect(await field("GET", `${EXPORT}?user=${id}`)).toEqual([400, "user"]);
    expect(await field("GET", `${range(inDays(0), inDays(1))}&user=${id}`)).toEqual([400, "user"]);

    const bad: [object, string][] = [
      [{ title: "  " }, "title"],
      [{ title: "x".repeat(121) }, "title"],
      [{ type: "party" }, "type"],
      [{ startsAt: "2027-02-30T10:00:00Z" }, "startsAt"],
      [{ startsAt: "0000-01-01T00:00:00Z" }, "startsAt"],
      [{ startsAt: "2027-02-03" }, "startsAt"],
      [{ endsAt: inDays(20).toISOString() }, "endsAt"],
      [{ notes: "x".repeat(2001) }, "notes"],
      [{ location: "x".repeat(121) }, "location"],
      [{ courseId: "abc" }, "courseId"],
      [{ reminderOffsets: [1, 2, 3, 4, 5, 6] }, "reminderOffsets"],
      [{ reminderOffsets: [60, 60] }, "reminderOffsets"],
      [{ reminderOffsets: [43_201] }, "reminderOffsets.0"],
      [{ reminderOffsets: [1.5] }, "reminderOffsets.0"],
    ];
    for (const [body, name] of bad) {
      expect(await field("POST", EVENTS, essay(body)), JSON.stringify(body).slice(0, 80)).toEqual([400, name]);
    }
    expect(await total(user.id)).toBe(1);
  });
});

describe("saving an event", () => {
  let user: TestUser;
  beforeAll(async () => {
    user = await createUser();
  });

  it("uses the student's own reminder defaults, and marks the ones that are too late", async () => {
    await db().update(users).set({ defaultReminderOffsets: [10_080, 60] }).where(eq(users.id, user.id));
    const startsAt = inDays(3);
    const event = await add(user, { startsAt: startsAt.toISOString() });
    expect(event.reminders.map(({ offsetMinutes, remindAt, skippedAt }) => [offsetMinutes, remindAt, skippedAt === null])).toEqual([
      [10_080, new Date(startsAt.getTime() - 7 * DAY).toISOString(), false],
      [60, new Date(startsAt.getTime() - 3_600_000).toISOString(), true],
    ]);
    expect((await add(user, { reminderOffsets: [] })).reminders).toEqual([]);
  });

  it("writes only the reminders that change", async () => {
    const event = await add(user, { reminderOffsets: [60, 120, 1440] });
    const before = await reminderRows(event.id);

    await change(user, event.id, { title: "New title", notes: "New notes", location: "Hall 2" });
    expect(await reminderRows(event.id)).toEqual(before);
    await change(user, event.id, { startsAt: event.startsAt, allDay: false, reminderOffsets: [1440, 60, 120] });
    expect(await reminderRows(event.id)).toEqual(before);

    await change(user, event.id, { reminderOffsets: [30, 60] });
    const [half, hour, ...rest] = await reminderRows(event.id);
    expect([half?.offsetMinutes, rest]).toEqual([30, []]);
    expect(hour).toEqual(before[0]);

    const later = new Date(Date.parse(event.startsAt) + DAY);
    await change(user, event.id, { startsAt: later.toISOString() });
    const moved = await reminderRows(event.id);
    expect(moved.map(({ id, remindAt }) => [id, remindAt.getTime()])).toEqual([
      [half?.id, later.getTime() - 30 * 60_000],
      [hour?.id, later.getTime() - 60 * 60_000],
    ]);
  });

  it("checks old and new values together, and clears with null", async () => {
    const courseId = await addCourse(user);
    const start = inDays(20);
    const end = new Date(start.getTime() + 3_600_000);
    const exam = await add(user, { type: "exam", courseId, endsAt: end.toISOString() });
    expect(exam.course).toEqual({ id: courseId, name: "Calculus", code: "", pattern: 0 });

    const late = await change(user, exam.id, { startsAt: end.toISOString() });
    expect([late.status, late.error?.fields]).toEqual([400, { endsAt: "The end must be after the start." }]);
    const early = await change(user, exam.id, { endsAt: start.toISOString() });
    expect(early.status).toBe(400);
    expect((await stored(exam.id))?.startsAt).toEqual(start);
    expect((await stored(exam.id))?.endsAt).toEqual(end);

    const both = await change(user, exam.id, { startsAt: end.toISOString(), endsAt: null, courseId: null });
    expect([both.data.startsAt, both.data.endsAt, both.data.courseId, both.data.course]).toEqual([
      end.toISOString(),
      null,
      null,
      null,
    ]);
  });

  it("marks an assignment as done once, and undoes it", async () => {
    const { id } = await add(user);
    const done = (await change(user, id, { completed: true })).data.completedAt;
    expect(done).not.toBeNull();
    expect((await change(user, id, { completed: true })).data.completedAt).toBe(done);
    expect((await change(user, id, { completed: false })).data.completedAt).toBeNull();

    const exam = await add(user, { type: "exam" });
    const refused = await change(user, exam.id, { completed: true });
    expect([refused.status, refused.error?.fields]).toEqual([400, { completed: "Only an assignment can be marked as done." }]);
    // An exam that stayed done would never remind the student, and no screen would show why.
    await change(user, id, { completed: true });
    expect((await change(user, id, { type: "exam" })).data.completedAt).toBeNull();
  });

  it("keeps an all-day event on local midnights, with reminders from 09:00", async () => {
    const london = await createUser({ timezone: "Europe/London" });
    const date = addDays(localDate(inDays(40), "Europe/London"), 0);
    const midnight = localDayBounds(date, "Europe/London").start;
    const event = await add(london, {
      allDay: true,
      startsAt: new Date(midnight.getTime() + 15 * 3_600_000).toISOString(),
      endsAt: new Date(midnight.getTime() + 16 * 3_600_000).toISOString(),
      reminderOffsets: [0],
    });
    expect([event.startsAt, event.endsAt]).toEqual([midnight.toISOString(), midnight.toISOString()]);
    expect(event.reminders[0]?.remindAt).toBe(zonedTimeToUtc(date, 9 * 60, "Europe/London").toISOString());
  });

  it("does not move an all-day event or its reminders when only the timezone setting changed", async () => {
    const student = await createUser();
    const event = await add(student, { allDay: true, reminderOffsets: [0, 1440] });
    const before = await reminderRows(event.id);
    await db().update(users).set({ timezone: "America/New_York" }).where(eq(users.id, student.id));
    const saved = await change(student, event.id, {
      title: "Same day",
      startsAt: event.startsAt,
      allDay: true,
      reminderOffsets: [0, 1440],
    });
    expect(saved.data.startsAt).toBe(event.startsAt);
    expect(await reminderRows(event.id)).toEqual(before);
  });

  it("stops at 5,000 events, also for parallel requests", async () => {
    const busy = await createUser();
    await db().execute(sql`
      insert into events (user_id, type, title, starts_at)
      select ${busy.id}, 'custom', 'Old', now() - interval '1 year' from generate_series(1, 4999)`);
    const answers = await Promise.all(Array.from({ length: 4 }, () => busy.client.post(EVENTS, essay())));
    expect(answers.map(({ status }) => status).sort()).toEqual([200, 409, 409, 409]);
    const refused = answers.find(({ status }) => status === 409);
    expect(refused?.error).toEqual({
      code: "limit_reached",
      message: "Your calendar has 5,000 items, the most it can hold. Delete old ones first.",
    });
    expect(await total(busy.id)).toBe(5000);
  });
});

describe("GET /api/events", () => {
  const zone = "Asia/Dubai";
  let user: TestUser;
  /** A Monday, a few weeks ahead. */
  let monday: string;
  const at = (date: string, minute: number) => zonedTimeToUtc(date, minute, zone);
  const week = () => [at(monday, 0), at(addDays(monday, 7), 0)] as const;
  const titles = (found: ListedEvent[]) => found.map(({ title }) => title);

  beforeAll(async () => {
    user = await createUser({ timezone: zone });
    monday = localDate(inDays(21), zone);
    while (weekdayOf(monday) !== 1) monday = addDays(monday, 1);
  });

  it("returns what touches the range, by time", async () => {
    const add2 = (title: string, startsAt: Date, endsAt?: Date, allDay = false) =>
      add(user, { type: "custom", title, startsAt: startsAt.toISOString(), endsAt: endsAt?.toISOString() ?? null, allDay });
    const sunday = addDays(monday, -1);
    await add2("ends as the range starts", at(sunday, 1380), at(monday, 0));
    await add2("runs into Monday", at(sunday, 1380), at(monday, 60));
    await add2("camp until Monday", at(addDays(monday, -3), 0), at(monday, 0), true);
    await add2("camp until Sunday", at(addDays(monday, -3), 0), at(sunday, 0), true);
    await add2("first minute", at(monday, 0));
    await add2("last minute", at(addDays(monday, 6), 1439));
    await add2("next Monday", at(addDays(monday, 7), 0));
    const { events: found } = await list(user, ...week());
    expect(titles(found)).toEqual(["camp until Monday", "runs into Monday", "first minute", "last minute"]);
    // Only what a list shows. Notes can be long, and come with the event itself.
    const fields = ["allDay", "completedAt", "course", "courseId", "endsAt", "id", "location", "startsAt", "title", "type"];
    expect(Object.keys(found[0]!).sort()).toEqual(fields);
  });

  it("adds weekly classes with their mark, without archived courses", async () => {
    const student = await createUser({ timezone: zone });
    const courseId = await addCourse(student, { code: "MATH 104" });
    const meetingId = await addMeeting(student, courseId, { location: "Room 5" });
    await addMeeting(student, courseId, { weekday: 3, endsOn: addDays(monday, -1) });
    const archived = await addCourse(student, { name: "Old course", archivedAt: new Date() });
    await addMeeting(student, archived);
    await add(student, { title: "Old deadline", courseId: archived, startsAt: at(monday, 720).toISOString() });
    const [mark] = await db()
      .insert(attendanceRecords)
      .values({ userId: student.id, courseId, meetingId, heldOn: monday, status: "missed" })
      .returning();

    const calendar = await list(student, at(monday, 0), at(addDays(monday, 14), 0));
    const occurrence = (heldOn: string, attendance: object | null) => ({
      meetingId,
      courseId,
      heldOn,
      startsAt: at(heldOn, 600).toISOString(),
      endsAt: at(heldOn, 660).toISOString(),
      location: "Room 5",
      attendance,
    });
    expect(calendar.classes).toEqual([
      occurrence(monday, { id: mark!.id, status: "missed" }),
      occurrence(addDays(monday, 7), null),
    ]);
    expect(calendar.events.map(({ title, course }) => [title, course?.name])).toEqual([["Old deadline", "Old course"]]);
  });

  it("takes up to 62 days", async () => {
    const status = async (from: Date, to: Date) => (await user.client.get(range(from, to))).status;
    expect(await status(inDays(0), inDays(62))).toBe(200);
    expect(await status(inDays(0), inDays(63))).toBe(400);
    expect(await status(inDays(1), inDays(0))).toBe(400);
    expect((await user.client.get(EVENTS)).status).toBe(400);
  });
});

describe("getToday", () => {
  it("sorts deadlines and classes around now, in the student's timezone", async () => {
    const zone = "America/New_York";
    const user = await createUser({ timezone: zone });
    const today = localDate(inDays(0), zone);
    // 22:30 in New York is already the next day in UTC and in Dubai.
    const now = zonedTimeToUtc(today, 22 * 60 + 30, zone);
    const at = (days: number, minute: number) => zonedTimeToUtc(addDays(today, days), minute, zone).toISOString();
    const courseId = await addCourse(user);
    const weekday = weekdayOf(today);
    const meetingId = await addMeeting(user, courseId, { weekday });
    await addMeeting(user, courseId, { weekday: (weekday + 6) % 7 });
    await db()
      .insert(attendanceRecords)
      .values({ userId: user.id, courseId, meetingId, heldOn: addDays(today, -7), status: "attended" });

    const rows: [string, string, string, object?][] = [
      ["assignment", "late", at(0, 1320)],
      ["assignment", "late yesterday", at(-1, 600)],
      ["assignment", "too long ago", at(-31, 600)],
      ["assignment", "late but done", at(-1, 700)],
      ["exam", "past exam", at(-1, 800)],
      ["assignment", "due today, no time", at(0, 0), { allDay: true }],
      ["assignment", "tonight", at(0, 1439)],
      ["exam", "next exam", at(2, 600)],
      ["custom", "party", at(1, 600)],
      ["class", "extra class", at(0, 500)],
    ];
    for (const [type, title, startsAt, more] of rows) {
      const event = await add(user, { type, title, startsAt, reminderOffsets: [], ...more });
      if (title === "late but done") await change(user, event.id, { completed: true });
    }
    const found = await getToday(user.id, { now });
    const titles = (items: ListedEvent[]) => items.map(({ title }) => title);
    expect(found.date).toBe(today);
    expect(titles(found.overdue.items)).toEqual(["late yesterday", "late"]);
    expect(titles(found.upcoming.items)).toEqual(["due today, no time", "tonight", "next exam"]);
    expect(titles(found.events)).toEqual(["due today, no time", "extra class", "late", "tonight"]);
    expect(found.classes.map(({ heldOn }) => heldOn)).toEqual([today]);
    expect(found.nextClass?.heldOn).toBe(addDays(today, 6));
    // Last week's class is marked, yesterday's is not.
    expect([found.unmarkedClasses, found.hasClassTimes]).toEqual([1, true]);

    const short = await getToday(user.id, { now, limit: 1 });
    expect([titles(short.overdue.items), short.overdue.total]).toEqual([["late"], 2]);
    expect([titles(short.upcoming.items), short.upcoming.total]).toEqual([["due today, no time"], 3]);
  });

  it("lists the first 50 of a very full day, and says how many there are", async () => {
    const [user, other] = await Promise.all([createUser(), createUser()]);
    expect(await hasEvents(user.id)).toBe(false);
    await db().execute(sql`
      insert into events (user_id, type, title, starts_at)
      select ${user.id}, 'custom', 'Item ' || n, now() from generate_series(1, 60) as n`);
    const today = await getToday(user.id);
    expect([today.events.length, today.eventsTotal]).toEqual([50, 60]);
    expect([await hasEvents(user.id), await hasEvents(other.id)]).toEqual([true, false]);
  });
});

describe("GET /api/calendar/export", () => {
  it("downloads every event, and the weekly classes of terms with an end", async () => {
    const user = await createUser();
    const today = localDate(new Date(), "Asia/Dubai");
    const weekday = weekdayOf(today);
    const course = await addCourse(user, { name: "Physics; lab, 2" });
    const dated = await addMeeting(user, course, { weekday, startsOn: addDays(today, -7), endsOn: addDays(today, 7) });
    const undated = await addMeeting(user, course, { weekday });
    const over = await addMeeting(user, course, { weekday, startsOn: addDays(today, -70), endsOn: addDays(today, -1) });
    const endless = await addMeeting(user, course, { weekday, startsOn: "1900-01-01", endsOn: "2199-12-31" });
    const archived = await addCourse(user, { name: "Archived", archivedAt: new Date() });
    await addMeeting(user, archived, { weekday, endsOn: addDays(today, 7) });
    const event = await add(user, { title: "Essay\r\nBEGIN:VEVENT", notes: "My notes", allDay: true });
    await change(user, event.id, { completed: true });

    const file = await user.client.get(EXPORT);
    expect(file.status).toBe(200);
    expect(file.headers.get("content-type")).toBe("text/calendar; charset=utf-8");
    expect(file.headers.get("content-disposition")).toMatch(/^attachment; filename="[a-z0-9-]+\.ics"$/);
    const lines = file.text.split("\r\n");
    const uids = (id: string) => lines.filter((line) => line.startsWith(`UID:class-${id}-`)).length;
    expect([uids(dated), uids(undated), uids(over)]).toEqual([3, 0, 0]);
    // A mistyped year gives a file of a normal size.
    expect(uids(endless)).toBeLessThan(110);
    expect(lines).toContain(`UID:event-${event.id}`);
    expect(lines).toContain("SUMMARY:Essay\\nBEGIN:VEVENT");
    expect(lines).toContain("SUMMARY:Physics\\; lab\\, 2");
    expect(lines).toContain("DESCRIPTION:My notes");
    expect(file.text).not.toContain("Archived");
    expect(await db().$count(events, and(eq(events.userId, user.id), eq(events.id, event.id)))).toBe(1);
  });

  it("carries the reminders that are still to come as alarms, and none of a finished item or another student", async () => {
    const [user, other] = await Promise.all([createUser(), createUser()]);
    const startsAt = inDays(2).toISOString();
    // A week before is over already.
    const exam = await add(user, { type: "exam", title: "Exam", startsAt, reminderOffsets: [10_080, 1440, 120] });
    const done = await add(user, { type: "assignment", title: "Finished", startsAt, reminderOffsets: [60] });
    await change(user, done.id, { completed: true });
    await add(user, { type: "custom", title: "Quiet", startsAt, reminderOffsets: [] });
    await add(other, { type: "exam", title: "Not yours", startsAt, reminderOffsets: [45] });

    const parts = (await user.client.get(EXPORT)).text.split("BEGIN:VEVENT").slice(1);
    const alarms = Object.fromEntries(
      parts.map((text) => [/SUMMARY:(.*)\r/.exec(text)?.[1], [...text.matchAll(/TRIGGER:(.*)\r/g)].map(([, trigger]) => trigger)]),
    );
    expect(alarms).toEqual({ Exam: ["-PT24H", "-PT2H"], Finished: [], Quiet: [] });
    expect(parts.find((text) => text.includes(exam.id))).toContain("BEGIN:VALARM");
  });

  it.each([
    ["the notes alone are over 4 MB", 2_200, "n"],
    ["only the finished file is over 4 MB", 1_100, ";"],
  ])("leaves the notes out when %s, because Vercel refuses larger answers", async (_name, total, letter) => {
    const user = await createUser();
    await db().execute(sql`
      insert into events (user_id, type, title, notes, location, starts_at)
      select ${user.id}, 'exam', 'Exam ' || n, repeat(${letter}, 2000), 'Hall ' || n, now() + n * interval '1 hour'
      from generate_series(1, ${total}::int) n`);
    const file = await user.client.get(EXPORT);
    expect(file.status).toBe(200);
    expect(file.headers.get("content-disposition")).toMatch(/-without-notes\.ics"$/);
    expect(Buffer.byteLength(file.text)).toBeLessThan(4 * 1024 * 1024);
    const count = (text: string) => file.text.split(text).length - 1;
    expect([count("BEGIN:VEVENT"), count("LOCATION:Hall"), count("DESCRIPTION:")]).toEqual([total, total, 0]);
  });

  it("allows 5 files a minute", async () => {
    const { client } = await createUser();
    const answers = await Promise.all(Array.from({ length: 7 }, () => client.get(EXPORT)));
    expect(answers.map(({ status }) => status).toSorted()).toEqual([200, 200, 200, 200, 200, 429, 429]);
  });

  it("works for an empty calendar", async () => {
    const { client } = await createUser();
    expect((await client.get(EXPORT)).text).toMatch(/^BEGIN:VCALENDAR\r\n[\s\S]+END:VCALENDAR\r\n$/);
  });
});
