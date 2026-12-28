import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import * as t from "@/db/schema";
import { listAttendance, type AttendanceRecord, type AttendanceResult } from "@/lib/data/attendance";
import { db } from "@/lib/db";
import { addDays, localDate, summariseAttendance, weekdayOf } from "@/lib/logic";
import { attendanceSentence } from "@/lib/schemas/attendance";
import { cleanUp, Client, createUser, type TestUser } from "../support/app";

afterAll(cleanUp);

const TODAY = localDate(new Date(), "Asia/Dubai");
const LAST_WEEK = addDays(TODAY, -7);

/** 12 classes at 75%: 9 required, so 3 can be missed. The class time is on today's weekday. */
async function fill(userId: string) {
  const [course] = await db().insert(t.courses).values({ userId, name: "Physics", plannedClasses: 12 }).returning();
  const courseId = course!.id;
  const [meeting] = await db()
    .insert(t.classMeetings)
    .values({ userId, courseId, weekday: weekdayOf(TODAY), startMinute: 540, endMinute: 600 })
    .returning();
  const meetingId = meeting!.id;
  const [record] = await db()
    .insert(t.attendanceRecords)
    .values({ userId, courseId, meetingId, heldOn: LAST_WEEK, status: "attended", note: "Lab" })
    .returning();
  return { courseId, meetingId, recordId: record!.id };
}
const recordsOf = (userId: string) =>
  db().select().from(t.attendanceRecords).where(eq(t.attendanceRecords.userId, userId)).orderBy(t.attendanceRecords.id);
const noticesOf = (userId: string) =>
  db().select().from(t.notifications).where(eq(t.notifications.userId, userId)).orderBy(t.notifications.createdAt);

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

  const mark = { heldOn: TODAY, status: "missed" };
  const routes = [
    { method: "GET", path: "/api/courses/:courseId/attendance", body: undefined },
    { method: "POST", path: "/api/courses/:courseId/attendance", body: mark },
    { method: "PATCH", path: "/api/attendance/:recordId", body: { status: "missed" } },
    { method: "DELETE", path: "/api/attendance/:recordId", body: undefined },
  ];

  it.each(routes)("$method $path belongs to its student", async ({ method, path, body }) => {
    const ids = await fill(owner.id);
    const url = at(path, ids);
    const before = [await recordsOf(owner.id), await recordsOf(other.id)];

    expect((await new Client().call(method, url, body)).status).toBe(401);
    expect(await unverified.client.call(method, url, body)).toMatchObject({
      status: 403,
      error: { code: "email_unverified" },
    });
    expect(await other.client.call(method, url, body)).toMatchObject({ status: 404, error: { code: "not_found" } });
    if (method === "GET") {
      expect((await owner.client.get(`${url}?userId=${other.id}`)).status).toBe(400);
    } else {
      expect(await owner.client.call(method, url, body, { csrf: false })).toMatchObject({
        status: 403,
        error: { code: "csrf_invalid" },
      });
      const extra = await owner.client.call(method, url, { ...body, userId: other.id });
      expect(extra.status).toBe(400);
      expect(extra.error?.fields).toHaveProperty("userId");
    }
    expect([await recordsOf(owner.id), await recordsOf(other.id)]).toEqual(before);

    const allowed = await owner.client.call(method, url, body);
    expect(allowed.status).toBe(200);
    expect(allowed.text).not.toContain("userId");
    if (method === "GET") expect(allowed.data).toMatchObject([{ id: ids.recordId, heldOn: LAST_WEEK, note: "Lab" }]);
    else expect(await recordsOf(owner.id)).not.toEqual(before[0]);
  });

  it("refuses a class time of another student or another course", async () => {
    const mine = await fill(owner.id);
    const mineToo = await fill(owner.id);
    const theirs = await fill(other.id);
    const before = [await recordsOf(owner.id), await recordsOf(other.id)];
    for (const meetingId of [theirs.meetingId, mineToo.meetingId, crypto.randomUUID()]) {
      const answer = await owner.client.post(`/api/courses/${mine.courseId}/attendance`, { ...mark, meetingId });
      expect(answer).toMatchObject({
        status: 404,
        error: { code: "not_found", fields: { meetingId: "This was deleted. Choose another one." } },
      });
    }
    // Nor can a record be moved to another class time.
    const moved = await owner.client.patch(`/api/attendance/${mine.recordId}`, { meetingId: theirs.meetingId });
    expect(moved.status).toBe(400);
    expect([await recordsOf(owner.id), await recordsOf(other.id)]).toEqual(before);
    expect(await listAttendance(owner.id, theirs.courseId)).toBeNull();
  });
});

describe("marking", () => {
  it("updates the same class on the same day, and returns the new count", async () => {
    const { id, client } = await createUser();
    const { courseId, meetingId } = await fill(id);
    const mark = (body: object) =>
      client.post<AttendanceResult>(`/api/courses/${courseId}/attendance`, { heldOn: TODAY, meetingId, ...body });

    const first = await mark({ status: "attended", note: "Quiz day" });
    expect(first.data).toMatchObject({
      record: { courseId, meetingId, heldOn: TODAY, status: "attended", note: "Quiz day" },
      summary: { attended: 2, missed: 0, held: 2, classesLeft: 10, required: 9, maxMisses: 3, canMiss: 3, status: "safe" },
    });
    const second = await mark({ status: "missed" });
    expect(second.data).toMatchObject({
      record: { id: first.data.record.id, status: "missed", note: "Quiz day" },
      summary: { attended: 1, missed: 1, held: 2, classesLeft: 10, canMiss: 2, status: "safe" },
    });
    expect(await recordsOf(id)).toHaveLength(2);

    const listed = await client.get<AttendanceRecord[]>(`/api/courses/${courseId}/attendance`);
    expect(listed.data.map((record) => record.heldOn)).toEqual([TODAY, LAST_WEEK]);
  });

  it("keeps one record when requests race", async () => {
    const { id, client } = await createUser();
    const { courseId, meetingId } = await fill(id);
    const answers = await Promise.all(
      Array.from({ length: 10 }, (_, i) =>
        client.post<AttendanceResult>(`/api/courses/${courseId}/attendance`, {
          heldOn: TODAY,
          meetingId,
          status: i % 2 ? "attended" : "missed",
        }),
      ),
    );
    expect(answers.map((answer) => answer.status)).toEqual(Array(10).fill(200));
    expect(new Set(answers.map((answer) => answer.data.record.id)).size).toBe(1);
    expect(await recordsOf(id)).toHaveLength(2);
  });

  it("adds one record each time when there is no class time", async () => {
    const { id, client } = await createUser();
    const { courseId } = await fill(id);
    const url = `/api/courses/${courseId}/attendance`;
    await client.post(url, { heldOn: TODAY, status: "attended" });
    const { data } = await client.post<AttendanceResult>(url, { heldOn: TODAY, status: "attended" });
    expect(data).toMatchObject({ record: { meetingId: null, note: "" }, summary: { attended: 3, missed: 0 } });
  });

  it("counts the day in the student's own time zone", async () => {
    // These two are 25 hours apart, so the same date is never today in both.
    const [ahead, behind] = [
      await createUser({ timezone: "Pacific/Kiritimati" }),
      await createUser({ timezone: "Pacific/Pago_Pago" }),
    ];
    const date = localDate(new Date(), "Pacific/Kiritimati");
    const mark = async (student: TestUser, heldOn: string) => {
      const { courseId } = await fill(student.id);
      return student.client.post(`/api/courses/${courseId}/attendance`, { heldOn, status: "attended" });
    };
    expect((await mark(ahead, date)).status).toBe(200);
    expect((await mark(ahead, addDays(date, 1))).status).toBe(400);
    expect(await mark(behind, date)).toMatchObject({
      status: 400,
      error: { code: "invalid_input", fields: { heldOn: "Choose today or an earlier date." } },
    });
    expect((await mark(behind, localDate(new Date(), "Pacific/Pago_Pago"))).status).toBe(200);
  });

  it("accepts only days on which the class takes place", async () => {
    const { id, client } = await createUser();
    const { courseId, meetingId, recordId } = await fill(id);
    await db()
      .update(t.classMeetings)
      .set({ startsOn: addDays(TODAY, -14), endsOn: addDays(TODAY, -7) })
      .where(eq(t.classMeetings.id, meetingId));
    const mark = (heldOn: string) =>
      client.post(`/api/courses/${courseId}/attendance`, { heldOn, meetingId, status: "attended" });
    const refused = {
      status: 400,
      error: { code: "invalid_input", fields: { heldOn: "This class is not on that day. Choose another date." } },
    };
    expect(await mark(addDays(TODAY, -8))).toMatchObject(refused); // another weekday
    expect(await mark(TODAY)).toMatchObject(refused); // after the last class
    expect(await mark(addDays(TODAY, -21))).toMatchObject(refused); // before the first class
    expect((await mark(addDays(TODAY, -14))).status).toBe(200);
    expect(await client.patch(`/api/attendance/${recordId}`, { heldOn: addDays(TODAY, -8) })).toMatchObject(refused);
    expect(await recordsOf(id)).toHaveLength(2);
  });

  it("explains what is wrong", async () => {
    const { id, client } = await createUser();
    const { courseId, recordId } = await fill(id);
    const url = `/api/courses/${courseId}/attendance`;
    expect((await client.post(url, {})).error?.fields).toEqual({
      heldOn: "Choose a date.",
      status: "Choose Attended or Missed.",
    });
    const answer = await client.post(url, { heldOn: "0001-01-01", status: "late", note: "x".repeat(2001), meetingId: "1" });
    expect(answer.error?.fields).toMatchObject({
      heldOn: "Choose a date.",
      status: "Choose Attended or Missed.",
      note: "Use 2,000 characters or fewer.",
      meetingId: expect.any(String),
    });
    expect((await client.patch(`/api/attendance/${recordId}`, { heldOn: null })).status).toBe(400);
    expect(await recordsOf(id)).toHaveLength(1);
  });

  it("stops at 500 in a course, but still changes what is there", async () => {
    const { id, client } = await createUser();
    const { courseId, meetingId } = await fill(id);
    const record = { userId: id, courseId, heldOn: LAST_WEEK, status: "attended" as const };
    await db().insert(t.attendanceRecords).values(Array.from({ length: 497 }, () => record));
    const url = `/api/courses/${courseId}/attendance`;
    const answers = await Promise.all(
      Array.from({ length: 4 }, () => client.post(url, { heldOn: TODAY, status: "attended" })),
    );
    expect(answers.map((answer) => answer.status).sort()).toEqual([200, 200, 409, 409]);
    expect(answers.find((answer) => answer.status === 409)?.error).toEqual({
      code: "limit_reached",
      message: "This course has 500 marked classes, the most it can have.",
    });
    expect((await client.post(url, { heldOn: LAST_WEEK, meetingId, status: "missed" })).status).toBe(200);
    expect(await recordsOf(id)).toHaveLength(500);
  });
});

describe("changing a mark", () => {
  it("changes the status, day and note, and undoes them", async () => {
    const { id, client } = await createUser();
    const { courseId, meetingId, recordId } = await fill(id);
    const change = (body: object) => client.patch<AttendanceResult>(`/api/attendance/${recordId}`, body);
    expect((await change({ status: "missed" })).data).toMatchObject({
      record: { id: recordId, status: "missed", heldOn: LAST_WEEK, note: "Lab" },
      summary: { attended: 0, missed: 1, canMiss: 2, rateNow: 0 },
    });
    expect((await change({ note: "" })).data.record.note).toBe("");
    expect((await change({ heldOn: TODAY })).data.record).toMatchObject({ heldOn: TODAY, meetingId });
    expect((await change({ heldOn: addDays(TODAY, 7) })).error?.fields).toEqual({
      heldOn: "Choose today or an earlier date.",
    });

    await client.post(`/api/courses/${courseId}/attendance`, { heldOn: LAST_WEEK, meetingId, status: "attended" });
    expect(await change({ heldOn: LAST_WEEK })).toMatchObject({
      status: 409,
      error: { code: "conflict", message: "This class is already marked on that day." },
    });

    expect((await client.delete<AttendanceResult>(`/api/attendance/${recordId}`)).data).toMatchObject({
      record: { id: recordId, status: "missed" },
      summary: { attended: 1, missed: 0, canMiss: 3 },
    });
    expect((await client.delete(`/api/attendance/${recordId}`)).status).toBe(404);
  });

  it("still works after the class time moved to another weekday", async () => {
    const { id, client } = await createUser();
    const { meetingId, recordId } = await fill(id);
    await client.patch(`/api/meetings/${meetingId}`, { weekday: (weekdayOf(TODAY) + 1) % 7 });
    const answer = await client.patch<AttendanceResult>(`/api/attendance/${recordId}`, { status: "missed" });
    expect(answer.data.record).toMatchObject({ status: "missed", heldOn: LAST_WEEK });
  });
});

describe("notifications", () => {
  it("arrive once for each limit that is reached", async () => {
    const { id, client } = await createUser();
    const { courseId } = await fill(id);
    const miss = async () =>
      (await client.post<AttendanceResult>(`/api/courses/${courseId}/attendance`, { heldOn: TODAY, status: "missed" })).data;
    const titles = async () => (await noticesOf(id)).map((notice) => notice.title);

    // 1 attended before. 9 of 12 required: 3 misses allowed.
    expect((await miss()).summary).toMatchObject({ missed: 1, canMiss: 2, status: "safe" });
    expect(await titles()).toEqual([]);
    expect((await miss()).summary).toMatchObject({ missed: 2, canMiss: 1, status: "close" });
    expect(await noticesOf(id)).toMatchObject([
      {
        kind: "attendance",
        title: "Physics: Close to the limit",
        body: "You can miss only 1 more class and still meet the 75% minimum.",
        href: `/courses/${courseId}?tab=attendance`,
        dedupeKey: `attendance:${courseId}:close`,
        readAt: null,
      },
    ]);
    expect((await miss()).summary).toMatchObject({ missed: 3, canMiss: 0, classesLeft: 8, status: "at_limit" });
    const fourth = await miss();
    expect(fourth.summary).toMatchObject({ missed: 4, canMiss: 0, classesLeft: 7, status: "below" });
    const notices = await noticesOf(id);
    expect(notices.slice(1).map(({ title, body }) => [title, body])).toEqual([
      ["Physics: At the limit", "You cannot miss any more classes. Attend all 8 that are left to meet the 75% minimum."],
      [
        "Physics: Past the limit",
        // Best case: 8 of 12.
        "You missed 4 classes. The most for 75% is 3. If you attend every class that is left, you will finish with 66.7%. Ask your instructor what you can do.",
      ],
    ]);

    // Undo and do it again: the student already knows.
    const undone = await client.delete<AttendanceResult>(`/api/attendance/${fourth.record.id}`);
    expect(undone.data.summary.status).toBe("at_limit");
    expect((await miss()).summary.status).toBe("below");
    expect(await titles()).toHaveLength(3);
  });

  it("come from a changed mark too, and once when requests race", async () => {
    const { id, client } = await createUser();
    const { courseId, recordId } = await fill(id);
    const missed = { userId: id, courseId, heldOn: LAST_WEEK, status: "missed" as const };
    await db().insert(t.attendanceRecords).values(missed);
    await client.patch(`/api/attendance/${recordId}`, { status: "missed" });
    expect((await noticesOf(id)).map((notice) => notice.title)).toEqual(["Physics: Close to the limit"]);
    await Promise.all(
      Array.from({ length: 4 }, () =>
        client.post(`/api/courses/${courseId}/attendance`, { heldOn: TODAY, status: "missed" }),
      ),
    );
    expect((await noticesOf(id)).map((notice) => notice.title)).toEqual([
      "Physics: Close to the limit",
      "Physics: At the limit",
      "Physics: Past the limit",
    ]);
  });

  it("stay away while the student has not said how many classes there are", async () => {
    const { id, client } = await createUser();
    const { courseId } = await fill(id);
    await client.patch(`/api/courses/${courseId}`, { plannedClasses: 0 });
    const { data } = await client.post<AttendanceResult>(`/api/courses/${courseId}/attendance`, {
      heldOn: TODAY,
      status: "missed",
    });
    expect(data.summary.status).toBe("no_plan");
    expect(await noticesOf(id)).toEqual([]);
  });
});

it("says every status in the words of COPY 7.2", () => {
  const say = (plannedClasses: number, attended: number, missed: number, minAttendance = 75) =>
    attendanceSentence(
      summariseAttendance({
        plannedClasses,
        minAttendance,
        attendedBefore: attended,
        missedBefore: missed,
        attendedRecords: 0,
        missedRecords: 0,
      }),
    );
  // 30 classes: 23 required, 7 misses.
  expect(say(30, 14, 4)).toBe("You can miss 3 more classes and still meet the 75% minimum.");
  expect(say(30, 22, 0)).toBe("You can miss 7 more classes and still meet the 75% minimum.");
  expect(say(30, 25, 0)).toBe("You will meet the 75% minimum even if you miss the 5 classes that are left.");
  expect(say(30, 14, 6)).toBe("You can miss only 1 more class and still meet the 75% minimum.");
  expect(say(30, 14, 7)).toBe("You cannot miss any more classes. Attend all 9 that are left to meet the 75% minimum.");
  expect(say(30, 22, 7)).toBe("You cannot miss any more classes. Attend the 1 that is left to meet the 75% minimum.");
  // 21 attended of 30 at best 22: 73.3%.
  expect(say(30, 14, 8)).toBe(
    "You missed 8 classes. The most for 75% is 7. If you attend every class that is left, you will finish with 73.3%. Ask your instructor what you can do.",
  );
  expect(say(30, 21, 9)).toBe(
    "All classes are finished. You attended 70.0%, under the 75% minimum. Ask your instructor what you can do.",
  );
  expect(say(30, 24, 6)).toBe("All classes are finished. You attended 80.0% and met the 75% minimum.");
  expect(say(0, 0, 0)).toBe("Add the number of classes in the term to see how many you can miss.");
  expect(say(0, 3, 1)).toBe(
    "So far you attended 3 of 4 classes (75.0%). Add the number of classes in the term to see how many you can miss.",
  );
  // 66.67% of 30 is 20.001, so 21 required and 9 misses.
  expect(say(30, 5, 0, 66.67)).toBe("You can miss 9 more classes and still meet the 66.67% minimum.");
});
