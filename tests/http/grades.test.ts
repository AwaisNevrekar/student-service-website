import { and, eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import * as t from "@/db/schema";
import type { CourseDetail, GradeComponent, GradeScore } from "@/lib/data/courses";
import { db } from "@/lib/db";
import { cleanUp, Client, createUser, type TestUser } from "../support/app";

afterAll(cleanUp);

async function fill(userId: string) {
  const [course] = await db().insert(t.courses).values({ userId, name: "Physics" }).returning();
  const courseId = course!.id;
  const [component] = await db()
    .insert(t.gradeComponents)
    .values({ userId, courseId, name: "Quizzes", kind: "quiz", weight: 20, expectedCount: 2 })
    .returning();
  const componentId = component!.id;
  const [score] = await db()
    .insert(t.gradeScores)
    .values({ userId, componentId, title: "Quiz 1", score: 8, maxScore: 10, scoredOn: "2026-10-01" })
    .returning();
  return { courseId, componentId, scoreId: score!.id };
}
const rowsOf = async (userId: string) => ({
  components: await db().select().from(t.gradeComponents).where(eq(t.gradeComponents.userId, userId)).orderBy(t.gradeComponents.id),
  scores: await db().select().from(t.gradeScores).where(eq(t.gradeScores.userId, userId)).orderBy(t.gradeScores.id),
});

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

  const part = { name: "Final", kind: "final", weight: 40 };
  const score = { title: "Quiz 2", score: 9, maxScore: 10 };
  const routes = [
    { method: "POST", path: "/api/courses/:courseId/components", body: part },
    { method: "PATCH", path: "/api/components/:componentId", body: { weight: 25 } },
    { method: "POST", path: "/api/components/:componentId/scores", body: score },
    { method: "PATCH", path: "/api/scores/:scoreId", body: { score: 7 } },
    { method: "DELETE", path: "/api/scores/:scoreId", body: undefined },
    { method: "DELETE", path: "/api/components/:componentId", body: undefined },
  ];

  it.each(routes)("$method $path belongs to its student", async ({ method, path, body }) => {
    const url = at(path, await fill(owner.id));
    const before = [await rowsOf(owner.id), await rowsOf(other.id)];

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
    expect([await rowsOf(owner.id), await rowsOf(other.id)]).toEqual(before);

    const allowed = await owner.client.call(method, url, body);
    expect(allowed.status).toBe(200);
    expect(allowed.data).toMatchObject(body ?? {});
    expect(allowed.text).not.toContain("userId");
    expect(await rowsOf(owner.id)).not.toEqual(before[0]);
  });

  it("does not let a part or score move to another parent", async () => {
    const mine = await fill(owner.id);
    const theirs = await fill(other.id);
    const before = [await rowsOf(owner.id), await rowsOf(other.id)];
    const part = await owner.client.patch(`/api/components/${mine.componentId}`, { courseId: theirs.courseId });
    const score = await owner.client.patch(`/api/scores/${mine.scoreId}`, { componentId: theirs.componentId });
    expect([part.status, score.status]).toEqual([400, 400]);
    expect([await rowsOf(owner.id), await rowsOf(other.id)]).toEqual(before);
  });

  it("does not let anyone change the order of another student's parts, or of another course", async () => {
    const [mine, sameStudent, theirs] = [await fill(owner.id), await fill(owner.id), await fill(other.id)];
    const add = async (userId: string, courseId: string) => {
      const [part] = await db()
        .insert(t.gradeComponents)
        .values({ userId, courseId, name: "Final", kind: "final", weight: 40, position: 1 })
        .returning({ id: t.gradeComponents.id });
      return part!.id;
    };
    const last = await add(owner.id, mine.courseId);
    await add(owner.id, sameStudent.courseId);
    const theirLast = await add(other.id, theirs.courseId);
    const orderOf = async (courseId: string) =>
      (await db().select().from(t.gradeComponents).where(eq(t.gradeComponents.courseId, courseId)).orderBy(t.gradeComponents.position)).map(
        ({ id, position }) => [position, id],
      );
    const untouched = [await orderOf(sameStudent.courseId), await orderOf(theirs.courseId)];

    const foreign = await owner.client.patch(`/api/components/${theirLast}`, { position: 0 });
    expect(foreign).toMatchObject({ status: 404, error: { code: "not_found" } });
    expect(await orderOf(mine.courseId)).toEqual([[0, mine.componentId], [1, last]]);
    expect((await owner.client.patch(`/api/components/${last}`, { position: 0 })).status).toBe(200);
    expect(await orderOf(mine.courseId)).toEqual([[0, last], [1, mine.componentId]]);
    expect([await orderOf(sameStudent.courseId), await orderOf(theirs.courseId)]).toEqual(untouched);
  });
});

describe("parts", () => {
  it("keep one order without gaps, whatever is moved, deleted or added", async () => {
    const { id, client } = await createUser();
    const [course] = await db().insert(t.courses).values({ userId: id, name: "Physics" }).returning();
    const url = `/api/courses/${course!.id}`;
    const ids: Record<string, string> = {};
    for (const [position, name] of ["A", "B", "C", "D"].entries()) {
      const { data } = await client.post<GradeComponent>(`${url}/components`, { name, kind: "other", weight: 10 });
      expect(data).toMatchObject({ name, position, expectedCount: 1, courseId: course!.id });
      ids[name] = data.id;
    }
    const order = async () => {
      const { data } = await client.get<CourseDetail>(url);
      expect(data.components.map((part) => part.position)).toEqual(data.components.map((_, index) => index));
      return data.components.map((part) => part.name).join("");
    };
    const move = async (name: string, position: number) =>
      (await client.patch<GradeComponent>(`/api/components/${ids[name]}`, { position })).data.position;

    expect([await move("D", 0), await order()]).toEqual([0, "DABC"]);
    expect([await move("D", 2), await order()]).toEqual([2, "ABDC"]);
    expect([await move("A", 19), await order()]).toEqual([3, "BDCA"]);
    expect([await move("D", 1), await order()]).toEqual([1, "BDCA"]);
    expect((await client.patch(`/api/components/${ids.A}`, { position: 20 })).status).toBe(400);
    await client.delete(`/api/components/${ids.D}`);
    expect(await order()).toBe("BCA");

    await Promise.all([
      move("A", 0),
      move("B", 2),
      move("C", 0),
      ...["E", "F"].map((name) => client.post(`${url}/components`, { name, kind: "other", weight: 10 })),
    ]);
    expect([...(await order())].sort().join("")).toBe("ABCEF");
  });

  it("stop at 20 in a course, also for requests that arrive together", async () => {
    const { id, client } = await createUser();
    const { courseId } = await fill(id);
    const part = { userId: id, courseId, name: "x", kind: "other" as const, weight: 1 };
    await db().insert(t.gradeComponents).values(Array.from({ length: 17 }, (_, i) => ({ ...part, position: i + 1 })));
    const answers = await Promise.all(
      Array.from({ length: 5 }, () =>
        client.post(`/api/courses/${courseId}/components`, { name: "Extra", kind: "other", weight: 1 }),
      ),
    );
    expect(answers.map((answer) => answer.status).sort()).toEqual([200, 200, 409, 409, 409]);
    expect(answers.find((answer) => answer.status === 409)?.error).toEqual({
      code: "limit_reached",
      message: "This course has 20 parts, the most it can have. Put small ones together.",
    });
    const positions = (await rowsOf(id)).components.map((each) => each.position).sort((a, b) => a - b);
    expect(positions).toEqual(Array.from({ length: 20 }, (_, i) => i));
  });

  it("explain what is wrong", async () => {
    const { id, client } = await createUser();
    const { courseId, componentId } = await fill(id);
    const fieldsFor = async (body: object) =>
      (await client.post(`/api/courses/${courseId}/components`, body)).error?.fields;
    expect(await fieldsFor({ kind: "quiz" })).toEqual({
      name: "Enter a name, like Midterm.",
      weight: "Enter a weight.",
    });
    const part = { name: "x", kind: "quiz" };
    expect(await fieldsFor({ ...part, weight: 0 })).toEqual({ weight: "Enter a number above 0." });
    expect(await fieldsFor({ ...part, weight: 100.5 })).toEqual({ weight: "Enter 100 or less." });
    expect(await fieldsFor({ ...part, weight: 33.333 })).toEqual({ weight: "Use up to 2 decimals." });
    expect(await fieldsFor({ ...part, weight: "20", expectedCount: 51 })).toEqual({
      weight: "Enter a number.",
      expectedCount: "Enter a whole number from 1 to 50.",
    });
    expect(await fieldsFor({ ...part, weight: 5, kind: "lab" })).toHaveProperty("kind");
    expect((await client.patch(`/api/components/${componentId}`, { weight: null })).status).toBe(400);
    expect((await rowsOf(id)).components).toHaveLength(1);
  });

  it("take their scores with them when deleted", async () => {
    const { id, client } = await createUser();
    const { componentId } = await fill(id);
    expect((await client.delete(`/api/components/${componentId}`)).data).toEqual({ ok: true });
    expect(await rowsOf(id)).toEqual({ components: [], scores: [] });
  });
});

describe("scores", () => {
  it("change the grade by the numbers", async () => {
    const { id, client } = await createUser();
    const { courseId, componentId, scoreId } = await fill(id);
    const grade = async () => (await client.get<CourseDetail>(`/api/courses/${courseId}`)).data.grade;
    // 20% with 1 of 2 scores in, 8 of 10: 10 points of weight at 80.
    expect(await grade()).toMatchObject({ weightsTotal: 20, earned: 800, graded: 10, remaining: 10, current: 80 });

    const second = await client.post<GradeScore>(`/api/components/${componentId}/scores`, {
      title: "Quiz 2",
      score: 12,
      maxScore: 10,
    });
    expect(second.data).toMatchObject({ componentId, title: "Quiz 2", score: 12, maxScore: 10, scoredOn: null });
    // Average of 80 and 120 is 100, and all 20 points of weight are graded.
    expect(await grade()).toMatchObject({ earned: 2000, graded: 20, remaining: 0, current: 100 });

    await client.patch(`/api/scores/${second.data.id}`, { score: 5.5 });
    // Average of 80 and 55 is 67.5.
    expect(await grade()).toMatchObject({ earned: 1350, graded: 20, current: 67.5 });

    await client.delete(`/api/scores/${scoreId}`);
    // 5.5 of 10 alone: 10 points of weight at 55.
    expect(await grade()).toMatchObject({ earned: 550, graded: 10, remaining: 10, current: 55 });
  });

  it("may be 1.5 times the maximum and no more, counting old and new values together", async () => {
    const { id, client } = await createUser();
    const { componentId } = await fill(id);
    const url = `/api/components/${componentId}/scores`;
    const tooHigh = { score: "This is more than 1.5 times the maximum. Check both numbers." };
    expect((await client.post(url, { title: "x", score: 15.01, maxScore: 10 })).error?.fields).toEqual(tooHigh);
    // Exactly 1.5 times, although 1.5 * 0.6 is a little under 0.9 in floating point.
    expect((await client.post(url, { title: "x", score: 0.9, maxScore: 0.6 })).status).toBe(200);
    const { data } = await client.post<GradeScore>(url, { title: "x", score: 15, maxScore: 10 });

    const change = (body: object) => client.patch<GradeScore>(`/api/scores/${data.id}`, body);
    const stored = async () => {
      const [row] = await db()
        .select({ score: t.gradeScores.score, maxScore: t.gradeScores.maxScore })
        .from(t.gradeScores)
        .where(and(eq(t.gradeScores.userId, id), eq(t.gradeScores.id, data.id)));
      return row;
    };
    expect((await change({ maxScore: 9.99 })).error?.fields).toEqual(tooHigh);
    expect((await change({ score: 15.01 })).error?.fields).toEqual(tooHigh);
    expect(await stored()).toEqual({ score: 15, maxScore: 10 });
    expect((await change({ score: 30, maxScore: 20 })).data).toMatchObject({ score: 30, maxScore: 20 });

    // Two changes that are each fine alone cannot both pass.
    const race = await Promise.all([change({ score: 25 }), change({ maxScore: 25 })]);
    expect(race.map((answer) => answer.status)).toEqual([200, 200]);
    const clash = await Promise.all([change({ score: 37 }), change({ maxScore: 20 })]);
    expect(clash.map((answer) => answer.status).sort()).toEqual([200, 400]);
  });

  it("clear the date with null, keep what was not sent, and explain what is wrong", async () => {
    const { id, client } = await createUser();
    const { componentId, scoreId } = await fill(id);
    const change = (body: object) => client.patch<GradeScore>(`/api/scores/${scoreId}`, body);
    expect((await change({ title: "Renamed" })).data).toMatchObject({ title: "Renamed", scoredOn: "2026-10-01", score: 8 });
    expect((await change({ scoredOn: null })).data).toMatchObject({ title: "Renamed", scoredOn: null });
    expect((await change({})).status).toBe(200);
    expect((await change({ score: null })).error?.fields).toEqual({ score: "Enter a number." });

    const fieldsFor = async (body: object) =>
      (await client.post(`/api/components/${componentId}/scores`, body)).error?.fields;
    expect(await fieldsFor({})).toEqual({
      title: "Enter a name, like Quiz 2.",
      score: "Enter your score.",
      maxScore: "Enter the highest possible score.",
    });
    expect(await fieldsFor({ title: "x", score: -1, maxScore: 10_001, scoredOn: "2026-02-30" })).toEqual({
      score: "Enter 0 or more.",
      maxScore: "Enter 10,000 or less.",
      scoredOn: "Choose a date.",
    });
    expect(await fieldsFor({ title: "x", score: 1, maxScore: 0, scoredOn: "0000-01-01" })).toEqual({
      maxScore: "Enter a number above 0.",
      scoredOn: "Choose a date.",
    });
  });

  it("stop at 50 in a part, also for requests that arrive together", async () => {
    const { id, client } = await createUser();
    const { componentId } = await fill(id);
    const score = { userId: id, componentId, title: "x", score: 1, maxScore: 1 };
    await db().insert(t.gradeScores).values(Array.from({ length: 47 }, () => score));
    const answers = await Promise.all(
      Array.from({ length: 5 }, () =>
        client.post(`/api/components/${componentId}/scores`, { title: "Extra", score: 1, maxScore: 1 }),
      ),
    );
    expect(answers.map((answer) => answer.status).sort()).toEqual([200, 200, 409, 409, 409]);
    expect(answers.find((answer) => answer.status === 409)?.error?.message).toBe(
      "This part has 50 scores, the most it can have.",
    );
    expect((await rowsOf(id)).scores).toHaveLength(50);
  });
});
