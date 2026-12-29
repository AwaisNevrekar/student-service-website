import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import * as t from "@/db/schema";
import type { CourseDetail, Meeting } from "@/lib/data/courses";
import { db } from "@/lib/db";
import { cleanUp, Client, createUser, type TestUser } from "../support/app";

afterAll(cleanUp);

const TIMES = { weekday: 1, startMinute: 540, endMinute: 600 };

async function fill(userId: string) {
  const [course] = await db().insert(t.courses).values({ userId, name: "Physics" }).returning();
  const courseId = course!.id;
  const [meeting] = await db()
    .insert(t.classMeetings)
    .values({ userId, courseId, ...TIMES, location: "Room 4", startsOn: "2026-09-01", endsOn: "2026-12-20" })
    .returning();
  return { courseId, meetingId: meeting!.id };
}
const meetingsOf = (userId: string) =>
  db().select().from(t.classMeetings).where(eq(t.classMeetings.userId, userId)).orderBy(t.classMeetings.id);

/** "/api/scores/:scoreId" with the ids of a record. */
const at = (path: string, ids: Record<string, string>) => path.replace(/:(\w+)/g, (_, key: string) => ids[key] ?? key);

describe("access", () => {
  let owner: TestUser;
  let other: TestUser;
  let unverified: TestUser;
  beforeAll(async () => {
    [owner, other, unverified] = await Promise.all([createUser(), createUser(), createUser({ verified: false })]);
    await fill(other.id);
  });

  const routes = [
    { method: "POST", path: "/api/courses/:courseId/meetings", body: TIMES },
    { method: "PATCH", path: "/api/meetings/:meetingId", body: { location: "Hall" } },
    { method: "DELETE", path: "/api/meetings/:meetingId", body: undefined },
  ];

  it.each(routes)("$method $path belongs to its student", async ({ method, path, body }) => {
    const url = at(path, await fill(owner.id));
    const before = [await meetingsOf(owner.id), await meetingsOf(other.id)];

    expect((await new Client().call(method, url, body)).status).toBe(401);
    expect(await unverified.client.call(method, url, body)).toMatchObject({
      status: 403,
      error: { code: "email_unverified" },
    });
    expect(await other.client.call(method, url, body)).toMatchObject({ status: 404, error: { code: "not_found" } });
    expect(await owner.client.call(method, url, body, { csrf: false })).toMatchObject({
      status: 403,
      error: { code: "csrf_invalid" },
    });
    const extra = await owner.client.call(method, url, { ...body, userId: other.id });
    expect(extra.status).toBe(400);
    expect(extra.error?.fields).toHaveProperty("userId");
    expect([await meetingsOf(owner.id), await meetingsOf(other.id)]).toEqual(before);

    const allowed = await owner.client.call(method, url, body);
    expect(allowed.status).toBe(200);
    expect(allowed.data).toMatchObject(body ?? {});
    expect(allowed.text).not.toContain("userId");
    expect(await meetingsOf(owner.id)).not.toEqual(before[0]);
  });

  it("does not let a class time move to another course", async () => {
    const mine = await fill(owner.id);
    const theirs = await fill(other.id);
    const before = [await meetingsOf(owner.id), await meetingsOf(other.id)];
    const answer = await owner.client.patch(`/api/meetings/${mine.meetingId}`, { courseId: theirs.courseId });
    expect(answer.status).toBe(400);
    expect([await meetingsOf(owner.id), await meetingsOf(other.id)]).toEqual(before);
  });
});

it("adds class times and lists them through the week", async () => {
  const { id, client } = await createUser();
  const [course] = await db().insert(t.courses).values({ userId: id, name: "Physics" }).returning();
  const url = `/api/courses/${course!.id}`;
  const added = await client.post<Meeting>(`${url}/meetings`, { weekday: 3, startMinute: 1380, endMinute: 1440 });
  expect(added.data).toEqual({
    id: expect.any(String),
    courseId: course!.id,
    weekday: 3,
    startMinute: 1380,
    endMinute: 1440,
    location: "",
    startsOn: null,
    endsOn: null,
  });
  await client.post(`${url}/meetings`, { ...TIMES, startMinute: 570 });
  await client.post(`${url}/meetings`, { ...TIMES, location: " Room 4 ", startsOn: "2026-09-01", endsOn: "2026-09-01" });
  const { meetings } = (await client.get<CourseDetail>(url)).data;
  expect(meetings.map(({ weekday, startMinute, location }) => [weekday, startMinute, location])).toEqual([
    [1, 540, "Room 4"],
    [1, 570, ""],
    [3, 1380, ""],
  ]);
});

it("checks times and dates, and on a change the old and new values together", async () => {
  const { id, client } = await createUser();
  const { courseId, meetingId } = await fill(id);
  const endTime = { endMinute: "The end must be after the start." };
  const endDate = { endsOn: "The end date must be the same as the start date, or later." };

  const add = async (body: object) => (await client.post(`/api/courses/${courseId}/meetings`, body)).error?.fields;
  expect(await add({ ...TIMES, endMinute: 540 })).toEqual(endTime);
  expect(await add({ ...TIMES, startsOn: "2026-09-02", endsOn: "2026-09-01" })).toEqual(endDate);
  expect(await add({})).toEqual({
    weekday: "Choose at least one day.",
    startMinute: "Choose a time.",
    endMinute: "Choose a time.",
  });
  expect(await add({ weekday: 7, startMinute: 1440, endMinute: 1441, startsOn: "2027-02-29" })).toMatchObject({
    weekday: expect.any(String),
    startMinute: "Choose a time.",
    endMinute: "Choose a time.",
    startsOn: "Choose a date.",
  });
  expect(await meetingsOf(id)).toHaveLength(1);

  // Stored: 540 to 600, 2026-09-01 to 2026-12-20.
  const change = (body: object) => client.patch<Meeting>(`/api/meetings/${meetingId}`, body);
  expect((await change({ startMinute: 600 })).error?.fields).toEqual(endTime);
  expect((await change({ endMinute: 500 })).error?.fields).toEqual(endTime);
  expect((await change({ startsOn: "2026-12-21" })).error?.fields).toEqual(endDate);
  expect((await change({ endsOn: "2026-08-31" })).error?.fields).toEqual(endDate);
  expect(await meetingsOf(id)).toMatchObject([{ ...TIMES, startsOn: "2026-09-01", endsOn: "2026-12-20" }]);

  expect((await change({ startMinute: 600, endMinute: 660 })).data).toMatchObject({ startMinute: 600, endMinute: 660 });
  expect((await change({ endsOn: null, startsOn: "2027-01-01" })).data).toMatchObject({
    startsOn: "2027-01-01",
    endsOn: null,
    location: "Room 4",
  });
  expect((await change({ startsOn: null })).data).toMatchObject({ startsOn: null, endsOn: null });
  expect((await change({ weekday: null })).status).toBe(400);
  expect((await change({})).data).toMatchObject({ weekday: 1, startMinute: 600 });
});

it("stops at 20 in a course, also for requests that arrive together", async () => {
  const { id, client } = await createUser();
  const { courseId } = await fill(id);
  await db()
    .insert(t.classMeetings)
    .values(Array.from({ length: 17 }, () => ({ userId: id, courseId, ...TIMES })));
  const answers = await Promise.all(
    Array.from({ length: 5 }, () => client.post(`/api/courses/${courseId}/meetings`, TIMES)),
  );
  expect(answers.map((answer) => answer.status).sort()).toEqual([200, 200, 409, 409, 409]);
  expect(answers.find((answer) => answer.status === 409)?.error).toEqual({
    code: "limit_reached",
    message: "This course has 20 class times, the most it can have.",
  });
  expect(await meetingsOf(id)).toHaveLength(20);
});

it("stops at 100 over all courses, also for requests that arrive together", async () => {
  const [{ id, client }, other] = [await createUser(), await createUser()];
  const courses = await db()
    .insert(t.courses)
    .values(Array.from({ length: 7 }, (_, n) => ({ userId: id, name: `Course ${n}` })))
    .returning({ id: t.courses.id });
  const [full, last, archived] = [courses[0]!.id, courses[5]!.id, courses[6]!.id];
  // 20 in each of the first four, 17 in an archived one: it can come back, so it counts too.
  const rows = [...courses.slice(0, 4).flatMap((course) => Array(20).fill(course.id)), ...Array(17).fill(archived)] as string[];
  await db().insert(t.classMeetings).values(rows.map((courseId) => ({ userId: id, courseId, ...TIMES })));
  await db().update(t.courses).set({ archivedAt: new Date() }).where(eq(t.courses.id, archived));
  // The limits of another student do not matter here, and this student's do not matter to them.
  const theirs = await fill(other.id);

  const answers = await Promise.all(Array.from({ length: 5 }, () => client.post(`/api/courses/${last}/meetings`, TIMES)));
  expect(answers.map((answer) => answer.status).sort()).toEqual([200, 200, 200, 409, 409]);
  expect(answers.find((answer) => answer.status === 409)?.error).toEqual({
    code: "limit_reached",
    message: "You have 100 class times, the most your account can have.",
  });
  expect(await meetingsOf(id)).toHaveLength(100);
  // A full course says so first, because that is the nearer problem.
  expect((await client.post(`/api/courses/${full}/meetings`, TIMES)).error?.message).toContain("This course has 20 class times");
  expect((await other.client.post(`/api/courses/${theirs.courseId}/meetings`, TIMES)).status).toBe(200);
  // Changing one still works, and deleting one makes room.
  const [one] = await meetingsOf(id);
  expect((await client.patch(`/api/meetings/${one!.id}`, { location: "Room 9" })).status).toBe(200);
  expect((await client.delete(`/api/meetings/${one!.id}`)).status).toBe(200);
  expect((await client.post(`/api/courses/${last}/meetings`, TIMES)).status).toBe(200);
});

it("keeps the attendance of a deleted class time", async () => {
  const { id, client } = await createUser();
  const { courseId, meetingId } = await fill(id);
  await db()
    .insert(t.attendanceRecords)
    .values({ userId: id, courseId, meetingId, heldOn: "2026-09-07", status: "missed" });
  expect((await client.delete(`/api/meetings/${meetingId}`)).data).toEqual({ ok: true });
  const { data } = await client.get<CourseDetail>(`/api/courses/${courseId}`);
  expect(data).toMatchObject({ meetings: [], attendance: { missed: 1 } });
  expect((await client.get(`/api/courses/${courseId}/attendance`)).data).toMatchObject([
    { meetingId: null, heldOn: "2026-09-07", status: "missed" },
  ]);
});
