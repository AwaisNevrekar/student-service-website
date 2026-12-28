import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { activities, courses, events } from "@/db/schema";
import type { SearchResults } from "@/lib/data/search";
import { db } from "@/lib/db";
import { cleanUp, Client, createUser, type TestUser } from "../support/app";

afterAll(cleanUp);

const find = (user: TestUser, q: string) => user.client.get<SearchResults>(`/api/search?q=${encodeURIComponent(q)}`);
const titles = async (user: TestUser, q: string) => {
  const { data } = await find(user, q);
  return {
    courses: data.courses.map(({ name }) => name),
    events: data.events.map(({ title }) => title),
    activities: data.activities.map(({ title }) => title),
  };
};

const DAY = 86_400_000;
const inDays = (days: number) => new Date(Date.now() + days * DAY);

async function addCourse(userId: string, name: string, more: Partial<typeof courses.$inferInsert> = {}): Promise<string> {
  const [row] = await db().insert(courses).values({ ...more, userId, name }).returning({ id: courses.id });
  return row!.id;
}
const addEvents = (userId: string, rows: (Partial<typeof events.$inferInsert> & { title: string })[]) =>
  db().insert(events).values(rows.map((row) => ({ type: "assignment" as const, startsAt: inDays(1), ...row, userId })));
const addActivities = (userId: string, rows: (Partial<typeof activities.$inferInsert> & { title: string })[]) =>
  db().insert(activities).values(rows.map((row) => ({ category: "club" as const, ...row, userId })));

describe("who may search", () => {
  it("needs a session and a verified email", async () => {
    const visitor = await new Client().get("/api/search?q=a");
    expect([visitor.status, visitor.error?.code]).toEqual([401, "unauthenticated"]);
    const early = await find(await createUser({ verified: false }), "a");
    expect([early.status, early.error?.code]).toEqual([403, "email_unverified"]);
  });

  it("never finds another student's records", async () => {
    const [a, b] = await Promise.all([createUser(), createUser()]);
    const theirs = await addCourse(b.id, "Shared words", { code: "SHARED1" });
    await addEvents(b.id, [{ title: "Shared words", courseId: theirs }, { title: "Lab", courseId: theirs }]);
    await addActivities(b.id, [{ title: "Shared words", organisation: "Shared" }]);
    await addEvents(a.id, [{ title: "My shared words" }]);
    expect(await titles(a, "shared")).toEqual({ courses: [], events: ["My shared words"], activities: [] });
    for (const wide of ["%", "_", "\\", "a"]) expect((await find(a, wide)).text).not.toContain(theirs);
    expect(await titles(b, "shared")).toEqual({
      courses: ["Shared words"],
      events: ["Shared words", "Lab"],
      activities: ["Shared words"],
    });
  });
});

describe("what it finds", () => {
  let user: TestUser;
  let physics: string;
  beforeAll(async () => {
    user = await createUser();
    physics = await addCourse(user.id, "Physics I", { code: "PHY101", pattern: 3 });
  });

  it("looks in titles, course names, course codes and organisations, whatever the case", async () => {
    await addEvents(user.id, [{ title: "Lab report", type: "exam", courseId: physics, startsAt: inDays(2), allDay: true }]);
    await addActivities(user.id, [{ title: "Treasurer", organisation: "Physics Society", startDate: "2025-01-01" }]);
    const { data } = await find(user, "  pHYSICS ");
    expect(data).toEqual({
      courses: [{ id: physics, name: "Physics I", code: "PHY101", pattern: 3, archived: false }],
      events: [
        {
          id: data.events[0]?.id,
          type: "exam",
          title: "Lab report",
          startsAt: new Date(data.events[0]?.startsAt ?? 0).toISOString(),
          allDay: true,
          course: { id: physics, name: "Physics I", code: "PHY101" },
        },
      ],
      activities: [
        { id: data.activities[0]?.id, category: "club", title: "Treasurer", organisation: "Physics Society", startDate: "2025-01-01", endDate: null },
      ],
    });
    expect(await titles(user, "y101")).toEqual({ courses: ["Physics I"], events: ["Lab report"], activities: [] });
    expect(await titles(user, "nothing like it")).toEqual({ courses: [], events: [], activities: [] });
  });

  it("puts what starts with the text first, then the nearest date still to come", async () => {
    const student = await createUser();
    const course = await addCourse(student.id, "Essay writing");
    await addEvents(student.id, [
      { title: "My essay", startsAt: inDays(1) },
      { title: "Essay, long ago", startsAt: inDays(-30) },
      { title: "Essay, last week", startsAt: inDays(-7) },
      { title: "Essay, next month", startsAt: inDays(30) },
      { title: "Essay, tomorrow", startsAt: inDays(1) },
      { title: "Essay, all day today", startsAt: inDays(-0.5), allDay: true },
      { title: "Reading", startsAt: inDays(1), courseId: course },
    ]);
    // Six at most: "My essay" only contains the word, so it is the one left out.
    expect((await titles(student, "essay")).events).toEqual([
      "Essay, all day today",
      "Essay, tomorrow",
      "Essay, next month",
      "Essay, last week",
      "Essay, long ago",
      "Reading",
    ]);
  });

  it("orders activities by date and courses with archived ones last, six of each", async () => {
    const student = await createUser();
    await addActivities(student.id, [
      { title: "Club, no dates" },
      { title: "Club, ended", startDate: "2020-01-01", endDate: "2021-01-01" },
      { title: "Club, going on", startDate: "2019-01-01" },
      { title: "The club", startDate: "2025-01-01" },
      ...Array.from({ length: 5 }, (_, n) => ({ title: `Old club ${n}` })),
    ]);
    await addCourse(student.id, "Club, archived", { archivedAt: new Date() });
    for (let n = 0; n < 6; n += 1) await addCourse(student.id, `Club ${n}`, { createdAt: inDays(-n) });
    const found = await titles(student, "club");
    expect(found.activities.slice(0, 4)).toEqual(["Club, going on", "Club, ended", "Club, no dates", "The club"]);
    expect(found.activities).toHaveLength(6);
    expect(found.courses).toEqual(["Club 0", "Club 1", "Club 2", "Club 3", "Club 4", "Club 5"]);
    expect((await find(student, "club, arch")).data.courses).toMatchObject([{ name: "Club, archived", archived: true }]);
  });

  it("treats %, _ and \\ as plain characters", async () => {
    const student = await createUser();
    await addEvents(student.id, [
      { title: "Score 50% or more" },
      { title: "Score 500" },
      { title: "file_name" },
      { title: "fileXname" },
      { title: "C:\\notes" },
      { title: "'; drop table events--" },
    ]);
    const events = async (q: string) => (await titles(student, q)).events;
    expect(await events("50%")).toEqual(["Score 50% or more"]);
    expect(await events("%")).toEqual(["Score 50% or more"]);
    expect(await events("_")).toEqual(["file_name"]);
    expect(await events("\\")).toEqual(["C:\\notes"]);
    expect(await events("c:\\n")).toEqual(["C:\\notes"]);
    expect(await events("\\%")).toEqual([]);
    expect(await events("'; DROP")).toEqual(["'; drop table events--"]);
  });

  it("finds Arabic, accents and emoji", async () => {
    const student = await createUser();
    await addCourse(student.id, "الفيزياء العامة", { code: "ف101" });
    await addEvents(student.id, [{ title: "تسليم تقرير المختبر" }, { title: "Launch 🚀 day" }]);
    await addActivities(student.id, [{ title: "École d'été", organisation: "نادي الروبوت 🤖" }]);
    expect((await titles(student, "العامة")).courses).toEqual(["الفيزياء العامة"]);
    expect((await titles(student, "ف1")).courses).toEqual(["الفيزياء العامة"]);
    expect((await titles(student, "تقرير")).events).toEqual(["تسليم تقرير المختبر"]);
    expect((await titles(student, "🚀")).events).toEqual(["Launch 🚀 day"]);
    expect((await titles(student, "روبوت 🤖")).activities).toEqual(["École d'été"]);
    expect((await titles(student, "école")).activities).toEqual(["École d'été"]);
  });
});

describe("what it refuses", () => {
  it.each([
    ["", { q: "Type what you are looking for." }],
    ["?q=", { q: "Type what you are looking for." }],
    ["?q=%20%20", { q: "Type what you are looking for." }],
    [`?q=${"x".repeat(81)}`, { q: "Use 80 characters or fewer." }],
    ["?q=a&q=b", { q: "Type what you are looking for." }],
  ])("%s", async (query, fields) => {
    const answer = await (await createUser()).client.get(`/api/search${query}`);
    expect([answer.status, answer.error?.fields]).toEqual([400, fields]);
  });

  it("an unknown parameter", async () => {
    const answer = await (await createUser()).client.get("/api/search?q=a&userId=1");
    expect([answer.status, Object.keys(answer.error?.fields ?? {})]).toEqual([400, ["userId"]]);
  });

  it("more than 30 a minute", async () => {
    const student = await createUser();
    const answers = await Promise.all(Array.from({ length: 33 }, () => find(student, "a")));
    const refused = answers.filter(({ status }) => status === 429);
    expect(refused).toHaveLength(3);
    for (const { error, headers } of refused) {
      expect(error?.code).toBe("rate_limited");
      expect(Number(headers.get("retry-after"))).toBeGreaterThan(0);
    }
  });
});
