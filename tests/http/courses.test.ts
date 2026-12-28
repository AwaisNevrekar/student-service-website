import { eq } from "drizzle-orm";
import { Pool } from "pg";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import * as t from "@/db/schema";
import { getCourse, listCourses, type Course, type CourseDetail, type CourseOverview } from "@/lib/data/courses";
import { db } from "@/lib/db";
import { cleanUp, Client, createUser, type TestUser } from "../support/app";

afterAll(cleanUp);

/**
 * The worked example of docs/ux/COPY.md 7.1 and 7.2.
 * Grade: assignments 30%, 2 of 3 scores in, 80% and 90%, average 85, so 20 points of weight count: 20 x 85 = 1700.
 * Midterm 30 x 72 = 2160. Together 3860 over 50 graded = 77.2. The final (40%) has no score.
 * Attendance: 30 classes at 75% = 22.5, so 23 required and 7 misses allowed. Attended 10 + 4 = 14, missed 3 + 1 = 4.
 */
async function addExample(userId: string, name = "Physics") {
  const [course] = await db()
    .insert(t.courses)
    .values({ userId, name, plannedClasses: 30, attendedBefore: 10, missedBefore: 3 })
    .returning();
  const courseId = course!.id;
  const [assignments, midterm] = await db()
    .insert(t.gradeComponents)
    .values([
      { userId, courseId, name: "Assignments", kind: "assignment", weight: 30, expectedCount: 3, position: 0 },
      { userId, courseId, name: "Midterm", kind: "midterm", weight: 30, position: 1 },
      { userId, courseId, name: "Final", kind: "final", weight: 40, position: 2 },
    ])
    .returning();
  await db()
    .insert(t.gradeScores)
    .values([
      { userId, componentId: assignments!.id, title: "One", score: 8, maxScore: 10 },
      { userId, componentId: assignments!.id, title: "Two", score: 45, maxScore: 50 },
      { userId, componentId: midterm!.id, title: "Midterm", score: 72, maxScore: 100 },
    ]);
  const [meeting] = await db()
    .insert(t.classMeetings)
    .values({ userId, courseId, weekday: 1, startMinute: 540, endMinute: 600, location: "Room 4" })
    .returning();
  await db()
    .insert(t.attendanceRecords)
    .values([
      { userId, courseId, meetingId: meeting!.id, heldOn: "2026-09-07", status: "attended" },
      { userId, courseId, meetingId: meeting!.id, heldOn: "2026-09-14", status: "attended" },
      { userId, courseId, heldOn: "2026-09-15", status: "attended" },
      { userId, courseId, heldOn: "2026-09-16", status: "attended" },
      { userId, courseId, heldOn: "2026-09-17", status: "missed" },
    ]);
  await db()
    .insert(t.events)
    .values({ userId, courseId, type: "exam", title: "Midterm", startsAt: new Date("2026-10-01T10:00:00Z") });
  return courseId;
}

const EXAMPLE = {
  meetings: [{ weekday: 1, startMinute: 540, endMinute: 600, location: "Room 4", startsOn: null, endsOn: null }],
  grade: {
    state: "graded",
    weightsTotal: 100,
    earned: 3860,
    graded: 50,
    remaining: 50,
    current: 77.2,
    components: [
      { weight: 30, mean: 85 },
      { weight: 30, mean: 72, gradedShare: 1 },
      { weight: 40, mean: null, gradedShare: 0 },
    ],
  },
  attendance: {
    attended: 14,
    missed: 4,
    held: 18,
    classesLeft: 12,
    required: 23,
    maxMisses: 7,
    canMiss: 3,
    status: "safe",
    planExceeded: false,
  },
};

const coursesOf = (userId: string) => db().select().from(t.courses).where(eq(t.courses.userId, userId));

describe("access", () => {
  let owner: TestUser;
  let other: TestUser;
  let unverified: TestUser;
  beforeAll(async () => {
    [owner, other, unverified] = await Promise.all([createUser(), createUser(), createUser({ verified: false })]);
  });

  const routes = [
    { method: "GET", path: "/api/courses", other: 200 },
    { method: "POST", path: "/api/courses", body: { name: "New" }, other: 200 },
    { method: "GET", path: "/api/courses/:courseId", other: 404 },
    { method: "PATCH", path: "/api/courses/:courseId", body: { name: "Changed" }, other: 404 },
    { method: "DELETE", path: "/api/courses/:courseId", other: 404 },
  ];

  it.each(routes)("$method $path belongs to its student", async ({ method, path, body, other: expected }) => {
    const courseId = await addExample(owner.id);
    const url = path.replace(":courseId", courseId);
    const before = await coursesOf(owner.id);

    expect(await new Client().call(method, url, body)).toMatchObject({ status: 401, error: { code: "unauthenticated" } });
    expect(await unverified.client.call(method, url, body)).toMatchObject({
      status: 403,
      error: { code: "email_unverified" },
    });
    const refused = await other.client.call(method, url, body);
    expect(refused.status).toBe(expected);
    expect(refused.text).not.toContain(courseId);
    if (method === "GET") {
      expect((await owner.client.call(method, `${url}?userId=${other.id}`)).status).toBe(400);
    } else {
      expect(await owner.client.call(method, url, body, { csrf: false })).toMatchObject({
        status: 403,
        error: { code: "csrf_invalid" },
      });
      const extra = await owner.client.call(method, url, { ...body, userId: other.id });
      expect(extra).toMatchObject({ status: 400, error: { code: "invalid_input" } });
      expect(extra.error?.fields).toHaveProperty("userId");
    }
    expect(await coursesOf(owner.id)).toEqual(before);

    const allowed = await owner.client.call(method, url, body);
    expect(allowed.status).toBe(200);
    expect(allowed.text).not.toContain("userId");
    if (method === "PATCH") expect(allowed.data).toMatchObject({ course: { id: courseId, name: "Changed" } });
    if (method === "DELETE") expect((await coursesOf(owner.id)).map((course) => course.id)).not.toContain(courseId);
  });

  it("answers 404 for an id that is not one", async () => {
    expect((await owner.client.get("/api/courses/1")).status).toBe(404);
  });
});

describe("summaries", () => {
  it("match the worked example, on the course and in the list", async () => {
    const { id, client } = await createUser();
    const courseId = await addExample(id);
    const detail = await client.get<CourseDetail>(`/api/courses/${courseId}`);
    expect(detail.data).toMatchObject({
      ...EXAMPLE,
      course: { id: courseId, name: "Physics", targetGrade: null, minAttendance: 75, archivedAt: null },
      components: [
        { name: "Assignments", weight: 30, scores: [{ maxScore: expect.any(Number) }, { score: expect.any(Number) }] },
        { name: "Midterm", scores: [{ title: "Midterm", score: 72, maxScore: 100 }] },
        { name: "Final", scores: [] },
      ],
    });
    expect(detail.data.grade.components[0]!.gradedShare).toBeCloseTo(2 / 3, 10);
    expect(detail.data.attendance.rateNow).toBeCloseTo(77.7778, 3);
    expect(detail.data.attendance.bestCase).toBeCloseTo(86.6667, 3);

    // A page that calls the function gets exactly what the API sends.
    expect(await getCourse(id, courseId)).toEqual(detail.data);

    const list = await client.get<CourseOverview[]>("/api/courses");
    const { components, ...overview } = detail.data;
    expect(components).toHaveLength(3);
    expect(list.data).toEqual([overview]);
  });

  it("are empty, not wrong, for a new course", async () => {
    const { client } = await createUser();
    const { data } = await client.post<Course>("/api/courses", { name: "Empty" });
    expect((await client.get(`/api/courses/${data.id}`)).data).toMatchObject({
      components: [],
      meetings: [],
      grade: { state: "no_components", weightsTotal: 0 },
      attendance: { status: "no_plan", held: 0, rateNow: null, bestCase: null },
    });
  });

  it("take the same few queries for one course as for five", async () => {
    const { id } = await createUser();
    await addExample(id, "B");
    const queries = vi.spyOn(Pool.prototype, "query");
    try {
      expect(await listCourses(id, { archived: false })).toHaveLength(1);
      expect(queries).toHaveBeenCalledTimes(5);
      for (const name of ["E", "D", "C", "A"]) await addExample(id, name);
      queries.mockClear();
      const all = await listCourses(id, { archived: false });
      expect(queries).toHaveBeenCalledTimes(5);
      expect(all.map((each) => each.course.name)).toEqual(["A", "B", "C", "D", "E"]);
      for (const each of all) expect(each).toMatchObject(EXAMPLE);
    } finally {
      queries.mockRestore();
    }
  });

  it("are null for another student's course", async () => {
    const [a, b] = await Promise.all([createUser(), createUser()]);
    const courseId = await addExample(b.id);
    expect(await getCourse(a.id, courseId)).toBeNull();
    expect(await listCourses(a.id, { archived: false })).toEqual([]);
  });
});

describe("creating", () => {
  it("uses the student's minimum attendance and the first free pattern", async () => {
    const { id, client } = await createUser();
    await db().update(t.users).set({ defaultMinAttendance: 82.5 }).where(eq(t.users.id, id));
    const add = async (body: object) => (await client.post<Course>("/api/courses", body)).data;
    expect(await add({ name: "  One  " })).toMatchObject({
      name: "One",
      code: "",
      pattern: 0,
      targetGrade: null,
      plannedClasses: 0,
      minAttendance: 82.5,
      attendedBefore: 0,
      missedBefore: 0,
      archivedAt: null,
    });
    const two = await add({ name: "Two" });
    expect(two.pattern).toBe(1);
    expect(await add({ name: "Three", minAttendance: 0, pattern: 2 })).toMatchObject({ minAttendance: 0, pattern: 2 });
    // An archived course gives its pattern back.
    await client.patch(`/api/courses/${two.id}`, { archived: true });
    expect((await add({ name: "Four" })).pattern).toBe(1);
  });

  it("stops at 60, also for requests that arrive together, and counts archived courses", async () => {
    const { id, client } = await createUser();
    await db()
      .insert(t.courses)
      .values(Array.from({ length: 58 }, (_, i) => ({ userId: id, name: `C${i}`, archivedAt: i % 2 ? new Date() : null })));
    const answers = await Promise.all(Array.from({ length: 6 }, () => client.post("/api/courses", { name: "Extra" })));
    expect(answers.map((answer) => answer.status).sort()).toEqual([200, 200, 409, 409, 409, 409]);
    expect(answers.find((answer) => answer.status === 409)?.error).toEqual({
      code: "limit_reached",
      message: "You have 60 courses, the most you can keep. Delete one you do not need.",
    });
    expect(await coursesOf(id)).toHaveLength(60);
  });

  it("explains what is wrong next to each field", async () => {
    const { id, client } = await createUser();
    const fieldsFor = async (body: object) => (await client.post("/api/courses", body)).error?.fields;
    expect(await fieldsFor({})).toEqual({ name: "Enter a course name." });
    expect(
      await fieldsFor({ name: "   ", code: "x".repeat(21), targetGrade: 101, plannedClasses: 2.5, minAttendance: 75.555 }),
    ).toEqual({
      name: "Enter a course name.",
      code: "Use 20 characters or fewer.",
      targetGrade: "Enter a number from 0 to 100.",
      plannedClasses: "Enter a whole number from 0 to 500.",
      minAttendance: "Use up to 2 decimals.",
    });
    expect(
      await fieldsFor({ name: "x".repeat(81), targetGrade: "80", attendedBefore: 501, missedBefore: -1, pattern: 8 }),
    ).toMatchObject({
      name: "Use 80 characters or fewer.",
      targetGrade: "Enter a number.",
      attendedBefore: "Enter a whole number from 0 to 500.",
      missedBefore: "Enter a whole number from 0 to 500.",
      pattern: expect.any(String),
    });
    expect(await fieldsFor({ name: "x", archived: true })).toHaveProperty("archived");
    expect(await coursesOf(id)).toEqual([]);
  });
});

describe("changing", () => {
  it("changes only what was sent, and null clears the target", async () => {
    const { id, client } = await createUser();
    const courseId = await addExample(id);
    const change = async (body: object) => (await client.patch<CourseDetail>(`/api/courses/${courseId}`, body)).data;
    expect(await change({ targetGrade: 88.5, code: "PHY 101" })).toMatchObject({
      ...EXAMPLE,
      course: { name: "Physics", code: "PHY 101", targetGrade: 88.5, plannedClasses: 30 },
    });
    expect((await change({})).course.targetGrade).toBe(88.5);
    expect((await change({ targetGrade: null })).course.targetGrade).toBeNull();
    expect((await client.patch(`/api/courses/${courseId}`, { name: null })).status).toBe(400);
    // 20 classes at 90% = 18 required, 2 misses allowed, 4 missed.
    expect((await change({ plannedClasses: 20, minAttendance: 90 })).attendance).toMatchObject({
      required: 18,
      maxMisses: 2,
      canMiss: 0,
      classesLeft: 2,
      status: "below",
    });
    // Only saving attendance tells the student about a limit.
    expect(await db().$count(t.notifications, eq(t.notifications.userId, id))).toBe(0);
  });

  it("archives and restores", async () => {
    const { id, client } = await createUser();
    const courseId = await addExample(id);
    const names = async (query: string) =>
      (await client.get<CourseOverview[]>(`/api/courses${query}`)).data.map((each) => each.course.name);
    const archive = async (archived: boolean) =>
      (await client.patch<CourseDetail>(`/api/courses/${courseId}`, { archived })).data.course.archivedAt;

    const first = await archive(true);
    expect(Date.now() - Date.parse(first!)).toBeLessThan(60_000);
    expect(await archive(true)).toBe(first);
    expect([await names(""), await names("?archived=1")]).toEqual([[], ["Physics"]]);
    expect(await archive(false)).toBeNull();
    expect([await names(""), await names("?archived=1")]).toEqual([["Physics"], []]);
    expect((await client.get("/api/courses?archived=0")).status).toBe(400);
  });
});

it("deletes a course with its parts, and keeps its events without a course", async () => {
  const { id, client } = await createUser();
  const [deleted, kept] = [await addExample(id, "Deleted"), await addExample(id, "Kept")];
  expect((await client.delete(`/api/courses/${deleted}`)).data).toEqual({ ok: true });

  expect((await coursesOf(id)).map((course) => course.id)).toEqual([kept]);
  const left = await Promise.all(
    [t.classMeetings, t.gradeComponents, t.gradeScores, t.attendanceRecords].map((table) =>
      db().$count(table, eq(table.userId, id)),
    ),
  );
  expect(left).toEqual([1, 3, 3, 5]);
  const events = await db().select({ courseId: t.events.courseId }).from(t.events).where(eq(t.events.userId, id));
  expect(events.map((event) => event.courseId)).toEqual(expect.arrayContaining([null, kept]));
  expect(events).toHaveLength(2);
  expect((await client.delete(`/api/courses/${deleted}`)).status).toBe(404);
});
