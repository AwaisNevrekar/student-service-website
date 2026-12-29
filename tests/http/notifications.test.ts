import { randomUUID } from "node:crypto";
import { and, eq, inArray, isNotNull, isNull } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { notifications } from "@/db/schema";
import type { NotificationList } from "@/lib/data/notifications";
import { db } from "@/lib/db";
import { cleanUp, Client, createUser, type TestUser } from "../support/app";

afterAll(cleanUp);

const LIST = "/api/notifications";
const READ = "/api/notifications/read";

/** `count` unread ones, the last one the newest. Returns their ids, oldest first. */
async function fill(user: TestUser, count: number): Promise<string[]> {
  const rows = await db()
    .insert(notifications)
    .values(
      Array.from({ length: count }, (_, index) => ({
        userId: user.id,
        kind: "reminder" as const,
        title: `Number ${index + 1}`,
        body: "Exam. Starts Tue 10 Feb, 09:00.",
        href: "/calendar",
        dedupeKey: `test:${index}`,
        createdAt: new Date(Date.now() - (count - index) * 1000),
      })),
    )
    .returning({ id: notifications.id });
  return rows.map(({ id }) => id);
}
const unread = (user: TestUser) =>
  db().$count(notifications, and(eq(notifications.userId, user.id), isNull(notifications.readAt)));

describe("who may call it", () => {
  let owner: TestUser;
  let other: TestUser;
  let ids: string[];
  beforeAll(async () => {
    [owner, other] = await Promise.all([createUser(), createUser()]);
    ids = await fill(owner, 2);
  });

  it("refuses visitors, unverified students and requests without a CSRF token", async () => {
    const unverified = await createUser({ verified: false });
    for (const [method, path, body] of [["GET", LIST, undefined], ["POST", READ, { all: true }]] as const) {
      expect((await new Client().call(method, path, body)).status).toBe(401);
      expect((await unverified.client.call(method, path, body)).error?.code).toBe("email_unverified");
    }
    const forged = await owner.client.post(READ, { all: true }, { csrf: false });
    expect([forged.status, forged.error?.code]).toEqual([403, "csrf_invalid"]);
    expect(await unread(owner)).toBe(2);
  });

  it("neither shows nor marks another student's notifications", async () => {
    await fill(other, 1);
    expect((await other.client.get<NotificationList>(LIST)).data.notifications).toHaveLength(1);
    // The answer is the same as for ids that do not exist, so it reveals nothing.
    expect((await other.client.post(READ, { ids })).data).toEqual({ unread: 1 });
    expect((await other.client.post(READ, { all: true })).data).toEqual({ unread: 0 });
    expect(await unread(owner)).toBe(2);

    const mine = (await owner.client.get<NotificationList>(LIST)).data;
    expect(mine.notifications.map(({ id }) => id)).toEqual(ids.toReversed());
    expect((await owner.client.post(READ, { ids })).data).toEqual({ unread: 0 });
  });

  it("marks only my own in a list that also names another student's", async () => {
    const [me, neighbour] = await Promise.all([createUser(), createUser()]);
    const [mine, theirs] = [await fill(me, 2), await fill(neighbour, 2)];
    const answer = await me.client.post(READ, { ids: [mine[0], theirs[0], randomUUID()] });
    // As if only my own had been sent.
    expect([answer.status, answer.data]).toEqual([200, { unread: 1 }]);
    const read = await db()
      .select({ id: notifications.id })
      .from(notifications)
      .where(and(inArray(notifications.id, [...mine, ...theirs]), isNotNull(notifications.readAt)));
    expect(read).toEqual([{ id: mine[0] }]);
    expect(await unread(neighbour)).toBe(2);
  });

  it("refuses unknown fields and unclear requests", async () => {
    const tooMany = Array.from({ length: 101 }, () => ids[0]);
    for (const body of [{}, { all: false }, { ids: [] }, { ids: ["1"] }, { ids, all: true }, { ids, userId: owner.id }, { ids: tooMany }]) {
      expect((await owner.client.post(READ, body)).status, JSON.stringify(body).slice(0, 60)).toBe(400);
    }
    expect((await owner.client.get(`${LIST}?user=${other.id}`)).status).toBe(400);
  });
});

it("returns the latest 30, newest first, and counts every unread one", async () => {
  const user = await createUser();
  const ids = await fill(user, 35);
  const first = (await user.client.get<NotificationList>(LIST)).data;
  expect(first.unread).toBe(35);
  expect(first.notifications.map(({ id }) => id)).toEqual(ids.slice(5).toReversed());
  expect(first.notifications[0]).toEqual({
    id: ids[34],
    kind: "reminder",
    title: "Number 35",
    body: "Exam. Starts Tue 10 Feb, 09:00.",
    href: "/calendar",
    readAt: null,
    createdAt: expect.stringMatching(/^\d{4}-\d\d-\d\dT.+Z$/) as string,
  });

  const newest = ids.slice(-2);
  expect((await user.client.post(READ, { ids: newest })).data).toEqual({ unread: 33 });
  const second = (await user.client.get<NotificationList>(LIST)).data;
  const readAt = second.notifications[0]?.readAt;
  expect([readAt === null, second.notifications[2]?.readAt]).toEqual([false, null]);
  expect((await user.client.post(READ, { all: true })).data).toEqual({ unread: 0 });
  // Marking again keeps the first moment.
  expect((await user.client.get<NotificationList>(LIST)).data.notifications[0]?.readAt).toBe(readAt);
});
