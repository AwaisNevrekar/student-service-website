import { eq } from "drizzle-orm";
import { afterAll, expect, it } from "vitest";
import { notifications } from "@/db/schema";
import { db } from "@/lib/db";
import { cleanUp, createUser, type TestUser } from "../support/app";

afterAll(cleanUp);

const today = () => new Date().toISOString().slice(0, 10);

/** Four classes at 75%: one may be missed, so one miss reaches the limit and creates a warning. */
async function courseWithWarning({ client }: TestUser, name: string): Promise<string> {
  const { data } = await client.post<{ id: string }>("/api/courses", { name, plannedClasses: 4 });
  const marked = await client.post(`/api/courses/${data.id}/attendance`, { heldOn: today(), status: "missed" });
  expect(marked.status).toBe(200);
  return data.id;
}

const warnings = async (userId: string) =>
  (await db().select({ href: notifications.href }).from(notifications).where(eq(notifications.userId, userId))).map(
    ({ href }) => href,
  );

it("deletes a course's attendance warnings with it, and nobody else's", async () => {
  const [student, other] = await Promise.all([createUser(), createUser()]);
  const removed = await courseWithWarning(student, "Physics");
  const kept = await courseWithWarning(student, "History");
  const foreign = await courseWithWarning(other, "Physics");
  expect(await warnings(student.id)).toHaveLength(2);

  expect((await other.client.delete(`/api/courses/${removed}`)).status).toBe(404);
  expect(await warnings(student.id)).toHaveLength(2);

  expect((await student.client.delete(`/api/courses/${removed}`)).status).toBe(200);
  expect(await warnings(student.id)).toEqual([`/courses/${kept}?tab=attendance`]);
  expect(await warnings(other.id)).toEqual([`/courses/${foreign}?tab=attendance`]);
});
