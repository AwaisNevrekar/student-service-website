import { eq, getTableName, is, sql } from "drizzle-orm";
import { PgTable, type AnyPgColumn } from "drizzle-orm/pg-core";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import * as schema from "@/db/schema";
import { hashPassword } from "@/lib/auth/password";
import { issueToken } from "@/lib/auth/tokens";
import { changePassword, deleteUnconfirmedAccounts } from "@/lib/data/account";
import type { EventWithReminders } from "@/lib/data/events";
import { db } from "@/lib/db";
import { cleanUp, Client, createUser, emailsTo, PASSWORD, type TestUser } from "../support/app";

/** PATCH and DELETE /api/account, POST /api/account/password. */

const { authTokens, sessions, users } = schema;
const NEW_PASSWORD = "seven quiet lanterns drift";
const WRONG = "This is not your current password.";

const account = async (id: string) => (await db().select().from(users).where(eq(users.id, id)))[0];
const signInAs = (identifier: string, password: string) =>
  new Client().post<{ next: string }>("/api/auth/login", { identifier, password });
const statusWith = async (token: string) => {
  const client = new Client();
  client.cookies.set("__Host-session", token);
  return (await client.patch("/api/account", {})).status;
};
const sessionToken = (user: TestUser) => user.client.cookies.get("__Host-session") ?? "";

const calls = {
  settings: (client: Client, extra: object = {}, options?: { csrf: false }) =>
    client.patch("/api/account", { weekStart: 0, ...extra }, options),
  password: (client: Client, extra: object = {}, options?: { csrf: false }) =>
    client.post("/api/account/password", { currentPassword: PASSWORD, newPassword: NEW_PASSWORD, ...extra }, options),
  delete: (client: Client, extra: object = {}, options?: { csrf: false }) =>
    client.delete("/api/account", { password: PASSWORD, ...extra }, options),
};
const routes = Object.entries(calls);

beforeAll(async () => {
  // Compiles the routes on the dev server.
  await Promise.all(routes.map(([, call]) => call(new Client())));
});
afterAll(cleanUp);

describe("every account route", () => {
  it.each(routes)("%s: needs a session and a CSRF token", async (_name, call) => {
    const user = await createUser();
    const before = await account(user.id);
    const visitor = await call(new Client());
    expect([visitor.status, visitor.error?.code]).toEqual([401, "unauthenticated"]);
    const forged = await call(user.client, {}, { csrf: false });
    expect([forged.status, forged.error?.code]).toEqual([403, "csrf_invalid"]);
    expect(await account(user.id)).toEqual(before);
  });

  it.each(routes)("%s: student A cannot name student B's account, and B is untouched by A's own call", async (_name, call) => {
    const [a, b] = [await createUser(), await createUser()];
    const before = [await account(a.id), await account(b.id)];
    // Four refused calls and one real one: the password routes allow five.
    for (const extra of [{ userId: b.id }, { id: b.id }, { email: b.email }, { emailVerifiedAt: null, passwordHash: "x" }]) {
      const answer = await call(a.client, extra);
      expect([answer.status, Object.keys(answer.error?.fields ?? {})]).toEqual([400, Object.keys(extra)]);
    }
    const query = await a.client.patch(`/api/account?userId=${b.id}`, { weekStart: 0 });
    expect(query.status).toBe(400);
    expect([await account(a.id), await account(b.id)]).toEqual(before);

    expect((await call(a.client)).status).toBe(200);
    expect(await account(a.id)).not.toEqual(before[0]);
    expect(await account(b.id)).toEqual(before[1]);
    expect(await statusWith(sessionToken(b))).toBe(200);
  });

  it("an unconfirmed student cannot change settings, but can change the password and leave", async () => {
    const user = await createUser({ verified: false });
    const settings = await calls.settings(user.client);
    expect([settings.status, settings.error?.code]).toEqual([403, "email_unverified"]);
    expect((await account(user.id))?.weekStart).toBe(1);
    expect((await calls.password(user.client)).status).toBe(200);
    expect((await calls.delete(user.client, { password: NEW_PASSWORD })).status).toBe(200);
    expect(await account(user.id)).toBeUndefined();
  });
});

describe("settings", () => {
  it("saves only what is sent, and answers with the user but never the password hash", async () => {
    const user = await createUser({ onboarded: false });
    const saved = {
      timezone: "Europe/London",
      weekStart: 6,
      defaultMinAttendance: 82.5,
      defaultReminderOffsets: [0, 43_200],
      emailReminders: false,
    };
    const changes = { ...saved, timezone: "europe/london", onboarded: true };
    const answer = await user.client.patch<{ user: Record<string, unknown> }>("/api/account", changes);
    expect(answer.status).toBe(200);
    expect(answer.data.user).toEqual({
      id: user.id,
      username: user.username,
      email: user.email,
      emailVerifiedAt: expect.any(String),
      onboardedAt: expect.any(String),
      ...saved,
    });
    expect(answer.text).not.toMatch(/argon2|passwordHash/);
    expect(await account(user.id)).toMatchObject(saved);

    const again = await user.client.patch<{ user: Record<string, unknown> }>("/api/account", { onboarded: true, weekStart: 1 });
    expect(again.data.user).toEqual({ ...answer.data.user, weekStart: 1 });
  });

  it.each([
    [{ timezone: "Mars/Base" }, "Choose a time zone from the list."],
    [{ timezone: "+04:00" }, "Choose a time zone from the list."],
    [{ timezone: "" }, "Choose a time zone from the list."],
    [{ timezone: `Asia/${"x".repeat(80)}` }, "Choose a time zone from the list."],
    [{ defaultMinAttendance: 100.5 }, "Enter a number from 0 to 100."],
    [{ defaultMinAttendance: 75.555 }, "Use up to 2 decimals."],
    [{ defaultMinAttendance: "75" }, "Enter a number."],
    [{ defaultReminderOffsets: [1, 2, 3, 4, 5, 6] }, "You can set up to 5 reminders."],
    [{ defaultReminderOffsets: [60, 60] }, "You already have this reminder."],
    [{ weekStart: 7 }, expect.any(String)],
    [{ emailReminders: "no" }, expect.any(String)],
    [{ onboarded: false }, expect.any(String)],
  ])("refuses %j", async (body, message) => {
    const user = await createUser();
    const before = await account(user.id);
    const answer = await user.client.patch("/api/account", body);
    expect(answer).toMatchObject({ status: 400, error: { code: "invalid_input" } });
    expect(answer.error?.fields).toEqual({ [Object.keys(body)[0]!]: message });
    expect(await account(user.id)).toEqual(before);
  });

  it("names the reminder that is too early", async () => {
    const user = await createUser();
    const answer = await user.client.patch("/api/account", { defaultReminderOffsets: [60, 43_201] });
    expect(answer.error?.fields).toEqual({ "defaultReminderOffsets.1": "Choose 30 days or less." });
  });
});

describe("a new time zone", () => {
  const DAY = 86_400_000;
  /** Midnight in Dubai, 40 days ahead. Dubai (+4), Phoenix (-7) and Tokyo (+9) never change their clocks. */
  const dubaiMidnight = Math.floor(Date.now() / DAY) * DAY + 40 * DAY - 4 * 3_600_000;
  const iso = (time: number) => new Date(time).toISOString();
  const [toPhoenix, toTokyo] = [11 * 3_600_000, -5 * 3_600_000];

  const add = async (user: TestUser, body: object) => {
    const answer = await user.client.post<EventWithReminders>("/api/events", { type: "exam", title: "Final", ...body });
    expect(answer.error).toBeUndefined();
    return answer.data;
  };
  const read = async (user: TestUser, { id }: { id: string }) =>
    (await user.client.get<EventWithReminders>(`/api/events/${id}`)).data;
  const moveTo = async (user: TestUser, timezone: string) =>
    expect((await user.client.patch("/api/account", { timezone })).status).toBe(200);

  it("keeps all-day events on their dates, and moves their reminders with them", async () => {
    const [user, other] = [await createUser({ timezone: "Asia/Dubai" }), await createUser({ timezone: "Asia/Dubai" })];
    const wholeDays = { startsAt: iso(dubaiMidnight), endsAt: iso(dubaiMidnight + 2 * DAY), allDay: true, reminderOffsets: [0, 1440] };
    const [days, oneDay, timed, theirs] = [
      await add(user, wholeDays),
      await add(user, { ...wholeDays, endsAt: null }),
      await add(user, { startsAt: iso(dubaiMidnight), reminderOffsets: [60] }),
      await add(other, wholeDays),
    ];
    for (const [zone, shift] of [["America/Phoenix", toPhoenix], ["Asia/Tokyo", toTokyo], ["Asia/Dubai", 0]] as const) {
      await moveTo(user, zone);
      const now = await read(user, days);
      expect([now.startsAt, now.endsAt]).toEqual([iso(dubaiMidnight + shift), iso(dubaiMidnight + 2 * DAY + shift)]);
      expect(now.reminders).toEqual(
        days.reminders.map((reminder) => ({ ...reminder, remindAt: iso(Date.parse(reminder.remindAt) + shift) })),
      );
      expect(await read(user, oneDay)).toMatchObject({ startsAt: iso(dubaiMidnight + shift), endsAt: null });
    }
    expect((await read(user, timed)).reminders).toEqual(timed.reminders);
    expect(await read(user, timed)).toMatchObject({ startsAt: timed.startsAt });
    expect(await read(other, theirs)).toEqual(theirs);
  });

  it("finds the local midnight on both sides of a clock change", async () => {
    // Dubai is UTC+4 all year. London is UTC+0 in winter and UTC+1 in summer.
    const year = new Date().getUTCFullYear() + 1;
    const user = await createUser({ timezone: "Asia/Dubai" });
    const [winter, summer] = [
      await add(user, { startsAt: `${year}-01-19T20:00:00.000Z`, allDay: true, reminderOffsets: [0, 1440] }),
      await add(user, { startsAt: `${year}-07-19T20:00:00.000Z`, endsAt: `${year}-07-21T20:00:00.000Z`, allDay: true, reminderOffsets: [0, 1440] }),
    ];
    await moveTo(user, "Europe/London");
    const now = [await read(user, winter), await read(user, summer)];
    expect(now.map(({ startsAt, endsAt }) => [startsAt, endsAt])).toEqual([
      [`${year}-01-20T00:00:00.000Z`, null],
      [`${year}-07-19T23:00:00.000Z`, `${year}-07-21T23:00:00.000Z`],
    ]);
    // Counted from 09:00 on the clock of London, on the day itself.
    expect(now.map(({ reminders }) => reminders.map(({ remindAt }) => remindAt))).toEqual([
      [`${year}-01-19T09:00:00.000Z`, `${year}-01-20T09:00:00.000Z`],
      [`${year}-07-19T08:00:00.000Z`, `${year}-07-20T08:00:00.000Z`],
    ]);
    await moveTo(user, "Asia/Dubai");
    expect((await read(user, summer)).startsAt).toBe(summer.startsAt);
  });

  it("leaves a reminder that was already due, so it is not sent twice, and never moves one into the past", async () => {
    const user = await createUser({ timezone: "Asia/Dubai" });
    const event = await add(user, { startsAt: iso(dubaiMidnight), allDay: true, reminderOffsets: [0, 1440] });
    const [first, second] = event.reminders;
    const setTime = (id: string, time: string) =>
      db().update(schema.eventReminders).set({ remindAt: new Date(time) }).where(eq(schema.eventReminders.id, id));
    const due = iso(Date.now() - 60_000);
    await setTime(first!.id, due);
    const start = Date.now();
    // Nine in the morning in Dubai is in two hours; in Tokyo it was three hours ago.
    await db().update(schema.events).set({ startsAt: new Date(start - 7 * 3_600_000) }).where(eq(schema.events.id, event.id));
    await setTime(second!.id, iso(start + 2 * 3_600_000));
    await moveTo(user, "Asia/Tokyo");
    const reminders = new Map((await read(user, event)).reminders.map((reminder) => [reminder.id, reminder]));
    expect(reminders.get(first!.id)).toMatchObject({ remindAt: due, skippedAt: null });
    expect(Date.parse(reminders.get(second!.id)!.remindAt)).toBeGreaterThanOrEqual(start - 5_000);
    expect(reminders.get(second!.id)!.skippedAt).toBeNull();
  });
});

describe("password change", () => {
  it("ends every session, gives this device a new one, cancels reset links and tells the owner", async () => {
    const user = await createUser();
    const phone = (await signInAs(user.username, PASSWORD)).headers.getSetCookie()[0]!.split(/[=;]/)[1]!;
    const laptop = sessionToken(user);
    const reset = await issueToken(user.id, "reset_password");

    const answer = await calls.password(user.client);
    expect([answer.status, answer.text]).toEqual([200, '{"data":{"ok":true}}']);
    expect(answer.headers.getSetCookie()).toEqual([
      expect.stringMatching(/^__Host-session=[\w-]{43}; Path=\/; HttpOnly; Secure; SameSite=Lax; Max-Age=2592000$/),
      expect.stringMatching(/^__Host-device=[\w-]{43}\.[0-9a-f]{64}\.[0-9a-f]{64}; Path=\/; HttpOnly; Secure; SameSite=Lax; Max-Age=15552000$/),
    ]);
    const current = sessionToken(user);
    expect(current).not.toBe(laptop);
    expect([await statusWith(phone), await statusWith(laptop), await statusWith(current)]).toEqual([401, 401, 200]);
    expect(await db().$count(sessions, eq(sessions.userId, user.id))).toBe(1);
    expect(await db().$count(authTokens, eq(authTokens.userId, user.id))).toBe(0);
    expect((await new Client().post("/api/auth/reset-password", { token: reset, password: NEW_PASSWORD })).status).toBe(400);
    expect((await signInAs(user.username, PASSWORD)).status).toBe(401);
    expect((await signInAs(user.username, NEW_PASSWORD)).status).toBe(200);

    const [mail] = await emailsTo(user.email);
    expect(mail?.subject).toBe("Your Notch password was changed");
  });

  it("changes nothing when the current password is wrong or the new one breaks a rule", async () => {
    const user = await createUser();
    const before = await account(user.id);
    const wrong = await calls.password(user.client, { currentPassword: "not my password at all" });
    expect(wrong.status).toBe(401);
    expect(wrong.error).toEqual({ code: "invalid_credentials", message: WRONG, fields: { currentPassword: WRONG } });
    for (const [newPassword, problem] of [
      ["short", "Use at least 12 characters."],
      [`${user.username}-1`, "Do not build your password from your username or email."],
      ["Password1234", "This password is too easy to guess. Try a few unrelated words."],
    ]) {
      const refused = await calls.password(user.client, { newPassword });
      expect(refused).toMatchObject({ status: 400, error: { code: "invalid_input", fields: { newPassword: problem } } });
    }
    expect(await account(user.id)).toEqual(before);
    expect(await statusWith(sessionToken(user))).toBe(200);
  });

  it("does not overwrite a password that a reset changed a moment before", async () => {
    const user = await createUser();
    const passwordHash = await hashPassword("other words entirely here");
    let change: Promise<string | null> | undefined;
    await db().transaction(async (tx) => {
      await tx.update(users).set({ passwordHash }).where(eq(users.id, user.id));
      change = changePassword(user.id, { currentPassword: PASSWORD, newPassword: NEW_PASSWORD });
      // It has checked the old password by now, and waits for this transaction.
      await new Promise((resolve) => setTimeout(resolve, 500));
    });
    expect(await change).toBeNull();
    expect((await account(user.id))?.passwordHash).toBe(passwordHash);
  });

  it.each([
    ["password", "/api/account/password", { currentPassword: "a wrong password", newPassword: NEW_PASSWORD }],
    ["delete", "/api/account", { password: "a wrong password" }],
  ])("%s: allows 5 guesses in 15 minutes", async (name, path, body) => {
    const user = await createUser();
    const token = sessionToken(user);
    // Each from another address: the limit belongs to the account.
    const elsewhere = () => {
      const client = new Client();
      client.cookies.set("__Host-session", token);
      return client;
    };
    const answers = await Promise.all(
      Array.from({ length: 7 }, () => elsewhere().call(name === "delete" ? "DELETE" : "POST", path, body)),
    );
    const refused = answers.filter((answer) => answer.status === 429);
    expect(refused).toHaveLength(2);
    for (const answer of refused) {
      const seconds = Number(answer.headers.get("retry-after"));
      expect(seconds).toBeGreaterThan(0);
      expect(seconds).toBeLessThanOrEqual(15 * 60);
    }
    // The right password does not get past the limit.
    expect((await (name === "delete" ? calls.delete : calls.password)(user.client)).status).toBe(429);
    expect(await account(user.id)).toBeDefined();
  });
});

it("a new password that breaks a rule, and the right current one, are not guesses", async () => {
  const user = await createUser();
  for (let i = 0; i < 7; i++) expect((await calls.password(user.client, { newPassword: "Password1234" })).status).toBe(400);
  expect((await calls.password(user.client)).status).toBe(200);
  const wrong = await Promise.all(Array.from({ length: 5 }, () => calls.delete(user.client, { password: "a wrong password" })));
  expect(wrong.map(({ status }) => status)).toEqual(Array(5).fill(401));
  // Another browser can still sign in: these guesses are not sign-ins.
  expect((await signInAs(user.username, NEW_PASSWORD)).status).toBe(200);
});

it("changes the time zone at most 5 times an hour, and counts only real changes", async () => {
  const user = await createUser({ timezone: "Asia/Dubai" });
  const zone = (timezone: string, more: object = {}) => user.client.patch<{ user: { timezone: string } }>("/api/account", { timezone, ...more });
  // The settings page may send the same zone again, in any spelling.
  for (let i = 0; i < 7; i++) expect((await zone("asia/dubai")).status).toBe(200);
  const zones = ["Europe/London", "Asia/Tokyo", "Asia/Dubai", "Asia/Karachi", "Europe/Paris"];
  for (const name of zones) expect((await zone(name)).data.user.timezone).toBe(name);
  const refused = await zone("Asia/Dubai", { weekStart: 6 });
  expect([refused.status, refused.error?.code]).toEqual([429, "rate_limited"]);
  expect(Number(refused.headers.get("retry-after"))).toBeGreaterThan(50 * 60);
  // Nothing of it was saved, and every other setting still works.
  expect(await account(user.id)).toMatchObject({ timezone: "Europe/Paris", weekStart: 1 });
  expect((await zone("Europe/Paris", { weekStart: 6 })).status).toBe(200);
});

/** One row in every table that belongs to a user. */
async function fill(userId: string): Promise<void> {
  const [course] = await db().insert(schema.courses).values({ userId, name: "Physics" }).returning();
  const courseId = course!.id;
  const [meeting] = await db()
    .insert(schema.classMeetings)
    .values({ userId, courseId, weekday: 1, startMinute: 540, endMinute: 600 })
    .returning();
  const [component] = await db()
    .insert(schema.gradeComponents)
    .values({ userId, courseId, name: "Quizzes", kind: "quiz", weight: 20 })
    .returning();
  await db().insert(schema.gradeScores).values({ userId, componentId: component!.id, title: "One", score: 8, maxScore: 10 });
  await db()
    .insert(schema.attendanceRecords)
    .values({ userId, courseId, meetingId: meeting!.id, heldOn: "2026-09-07", status: "attended" });
  // Far in the future, so the reminders job of another test never picks it up.
  const at = new Date("2099-01-01T10:00:00Z");
  const [event] = await db().insert(schema.events).values({ userId, courseId, type: "exam", title: "Final", startsAt: at }).returning();
  const [reminder] = await db()
    .insert(schema.eventReminders)
    .values({ userId, eventId: event!.id, offsetMinutes: 60, remindAt: at })
    .returning();
  await db()
    .insert(schema.reminderDeliveries)
    .values({ userId, reminderId: reminder!.id, channel: "in_app", remindAt: at, status: "sent" });
  await db().insert(schema.notifications).values({ userId, kind: "reminder", title: "x", body: "x", dedupeKey: "x" });
  await db().insert(schema.activities).values({ userId, category: "club", title: "Chess" });
  await issueToken(userId, "reset_password");
}

const owned = Object.values(schema)
  .filter((value) => is(value, PgTable))
  .filter((table): table is typeof table & { userId: AnyPgColumn } => "userId" in table);
const rowsOf = async (userId: string) =>
  Object.fromEntries(
    await Promise.all(owned.map(async (table) => [getTableName(table), await db().$count(table, sql`${table.userId} = ${userId}`)] as const)),
  );

describe("deleting the account", () => {
  it("removes every row in every table, clears the cookie, and leaves other students alone", async () => {
    const [user, other] = [await createUser(), await createUser()];
    await Promise.all([fill(user.id), fill(other.id)]);
    const before = await rowsOf(other.id);
    expect(Object.keys(before)).toHaveLength(12);
    expect(Object.values(await rowsOf(user.id)).every((count) => count > 0)).toBe(true);
    const old = sessionToken(user);

    const wrong = await calls.delete(user.client, { password: "a wrong password" });
    expect(wrong.status).toBe(401);
    expect(wrong.error).toEqual({ code: "invalid_credentials", message: WRONG, fields: { password: WRONG } });
    expect(await account(user.id)).toBeDefined();

    const answer = await calls.delete(user.client);
    expect([answer.status, answer.text]).toEqual([200, '{"data":{"ok":true}}']);
    expect(answer.headers.getSetCookie()).toEqual([
      expect.stringMatching(/^__Host-session=; .*Max-Age=0$/),
      expect.stringMatching(/^__Host-device=; Path=\/; HttpOnly; Secure; SameSite=Lax; Max-Age=0$/),
    ]);
    expect(await account(user.id)).toBeUndefined();
    expect(Object.values(await rowsOf(user.id)).every((count) => count === 0)).toBe(true);
    expect(await statusWith(old)).toBe(401);
    expect((await signInAs(user.username, PASSWORD)).status).toBe(401);
    expect(await rowsOf(other.id)).toEqual(before);
    expect(await statusWith(sessionToken(other))).toBe(200);
  });
});

describe("accounts that were never confirmed", () => {
  const madeAgo = (id: string, age: string) =>
    db().update(users).set({ createdAt: sql`now() - ${age}::interval` }).where(eq(users.id, id));

  // The scheduled job of another test file may take some of these at any moment, so a count is a maximum here.
  beforeAll(async () => {
    while ((await deleteUnconfirmedAccounts()) > 0);
  });

  it("go after 7 days, with their sessions and links; every other account stays", async () => {
    const [late, early, confirmed] = [
      await createUser({ verified: false }),
      await createUser({ verified: false }),
      await createUser(),
    ];
    await issueToken(late.id, "verify_email");
    await madeAgo(late.id, "7 days 1 minute");
    await madeAgo(early.id, "6 days 23 hours");
    await madeAgo(confirmed.id, "400 days");
    expect(await deleteUnconfirmedAccounts()).toBeLessThanOrEqual(1);
    expect(await account(late.id)).toBeUndefined();
    expect(Object.values(await rowsOf(late.id)).every((count) => count === 0)).toBe(true);
    expect(await statusWith(sessionToken(early))).toBe(403);
    expect(await statusWith(sessionToken(confirmed))).toBe(200);
  });

  it("stay when they are confirmed at the same moment", async () => {
    const user = await createUser({ verified: false });
    await madeAgo(user.id, "8 days");
    let cleanUpRun: Promise<number> | undefined;
    await db().transaction(async (tx) => {
      await tx.update(users).set({ emailVerifiedAt: new Date() }).where(eq(users.id, user.id));
      cleanUpRun = deleteUnconfirmedAccounts();
      await new Promise((resolve) => setTimeout(resolve, 500));
    });
    expect(await cleanUpRun).toBe(0);
    expect((await account(user.id))?.emailVerifiedAt).toBeInstanceOf(Date);
  });

  it("go at most 1,000 at a time, until none is left", async () => {
    await db().execute(sql`
      insert into users (username, username_key, email, email_key, password_hash, created_at)
      select name, name, name || '@example.com', name || '@example.com', 'x', now() - interval '8 days'
      from (select 'cleanup' || n as name from generate_series(1, 1001) n) names`);
    let total = 0;
    for (let count = -1; count !== 0; total += count) {
      count = await deleteUnconfirmedAccounts();
      expect(count).toBeLessThanOrEqual(1000);
    }
    expect(total).toBeLessThanOrEqual(1001);
    expect(await db().$count(users, sql`${users.username} ~ '^cleanup[0-9]+$'`)).toBe(0);
  });
});
