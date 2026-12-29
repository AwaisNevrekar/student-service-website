import { randomInt } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { Client } from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import * as t from "@/db/schema";
import { runMigrations } from "@/scripts/migrate";

/**
 * The server foundation against real services. Database checks run in their own empty database, so they
 * also prove that the migrations apply from nothing, and do not touch the data of other test files.
 */

const DATABASE = "platform_checks";
const serverUrl = process.env.DATABASE_URL ?? "";
const ownUrl = Object.assign(new URL(serverUrl), { pathname: `/${DATABASE}` }).href;
const CAP = 10;

type Modules = Awaited<ReturnType<typeof load>>;
let m: Modules;

async function load() {
  vi.resetModules();
  const [db, session, tokens, limits, errors, route, csrf, cookies, transport, cap, device] = await Promise.all([
    import("@/lib/db"),
    import("@/lib/auth/session"),
    import("@/lib/auth/tokens"),
    import("@/lib/http/rate-limit"),
    import("@/lib/http/errors"),
    import("@/lib/http/route"),
    import("@/lib/http/csrf"),
    import("@/lib/http/cookies"),
    import("@/lib/email/transport"),
    import("@/lib/email/cap"),
    import("@/lib/auth/device"),
  ]);
  return { ...db, ...session, ...tokens, ...limits, ...errors, ...route, ...csrf, ...cookies, ...transport, ...cap, ...device };
}

async function admin(statement: string): Promise<void> {
  const client = new Client({ connectionString: serverUrl });
  await client.connect();
  await client.query(statement);
  await client.end();
}

beforeAll(async () => {
  await admin(`drop database if exists ${DATABASE} with (force)`);
  await admin(`create database ${DATABASE}`);
  await runMigrations(ownUrl);
  Object.assign(process.env, { DATABASE_URL: ownUrl, EMAIL_MONTHLY_CAP: String(CAP) });
  m = await load();
});

afterAll(async () => {
  await m.closeDb();
  await admin(`drop database if exists ${DATABASE} with (force)`);
});

let counter = 0;
async function addUser(verified = true): Promise<string> {
  counter += 1;
  const name = `student${counter}`;
  const [user] = await m
    .db()
    .insert(t.users)
    .values({
      username: name,
      usernameKey: name,
      email: `${name}@example.com`,
      emailKey: `${name}@example.com`,
      passwordHash: "x",
      emailVerifiedAt: verified ? new Date() : null,
    })
    .returning({ id: t.users.id });
  return user!.id;
}

async function addCourse(userId: string): Promise<string> {
  const [course] = await m.db().insert(t.courses).values({ userId, name: "Physics" }).returning();
  return course!.id;
}

const sqlState = (run: Promise<unknown>) =>
  run.then(
    () => "accepted",
    (error: Error) => (error.cause as { code?: string } | undefined)?.code ?? String(error),
  );

/** One row of everything a course and an event can own. */
async function fill(userId: string) {
  const db = m.db();
  const courseId = await addCourse(userId);
  const [meeting] = await db
    .insert(t.classMeetings)
    .values({ userId, courseId, weekday: 1, startMinute: 540, endMinute: 600 })
    .returning();
  const [component] = await db
    .insert(t.gradeComponents)
    .values({ userId, courseId, name: "Quizzes", kind: "quiz", weight: 20.5 })
    .returning();
  await db.insert(t.gradeScores).values({ userId, componentId: component!.id, title: "One", score: 8.25, maxScore: 10 });
  await db
    .insert(t.attendanceRecords)
    .values({ userId, courseId, meetingId: meeting!.id, heldOn: "2026-09-07", status: "attended" });
  const startsAt = new Date("2026-10-01T10:00:00Z");
  const [event] = await db
    .insert(t.events)
    .values({ userId, courseId, type: "exam", title: "Midterm", startsAt })
    .returning();
  const [reminder] = await db
    .insert(t.eventReminders)
    .values({ userId, eventId: event!.id, offsetMinutes: 60, remindAt: startsAt })
    .returning();
  await db
    .insert(t.reminderDeliveries)
    .values({ userId, reminderId: reminder!.id, channel: "email", remindAt: startsAt, status: "pending" });
  return { courseId, meetingId: meeting!.id, componentId: component!.id, eventId: event!.id, reminderId: reminder!.id };
}

describe("schema", () => {
  it("refuses every link to another user's record", async () => {
    const a = await fill(await addUser());
    const userId = await addUser();
    const own = await fill(userId);
    const db = m.db();
    const at = new Date();
    const links = {
      meeting: db.insert(t.classMeetings).values({ userId, courseId: a.courseId, weekday: 1, startMinute: 0, endMinute: 1 }),
      component: db.insert(t.gradeComponents).values({ userId, courseId: a.courseId, name: "x", kind: "quiz", weight: 1 }),
      score: db.insert(t.gradeScores).values({ userId, componentId: a.componentId, title: "x", score: 1, maxScore: 1 }),
      attendanceCourse: db
        .insert(t.attendanceRecords)
        .values({ userId, courseId: a.courseId, heldOn: "2026-01-01", status: "missed" }),
      attendanceMeeting: db
        .insert(t.attendanceRecords)
        .values({ userId, courseId: own.courseId, meetingId: a.meetingId, heldOn: "2026-01-01", status: "missed" }),
      event: db.insert(t.events).values({ userId, courseId: a.courseId, type: "exam", title: "x", startsAt: at }),
      eventUpdate: db.update(t.events).set({ courseId: a.courseId }).where(eq(t.events.id, own.eventId)),
      reminder: db.insert(t.eventReminders).values({ userId, eventId: a.eventId, offsetMinutes: 5, remindAt: at }),
      delivery: db
        .insert(t.reminderDeliveries)
        .values({ userId, reminderId: a.reminderId, channel: "in_app", remindAt: at, status: "sent" }),
    };
    for (const [name, link] of Object.entries(links)) {
      expect(await sqlState(link.execute()), name).toBe("23503");
    }
  });

  it("keeps a deleted course's events and a deleted meeting's attendance", async () => {
    const db = m.db();
    const userId = await addUser();
    const { courseId, meetingId, eventId } = await fill(userId);
    await db.delete(t.classMeetings).where(eq(t.classMeetings.id, meetingId));
    expect(await db.select().from(t.attendanceRecords).where(eq(t.attendanceRecords.userId, userId))).toMatchObject([
      { userId, courseId, meetingId: null, heldOn: "2026-09-07" },
    ]);
    await db.delete(t.courses).where(eq(t.courses.id, courseId));
    expect(await db.select().from(t.events).where(eq(t.events.userId, userId))).toMatchObject([
      { id: eventId, userId, courseId: null },
    ]);
    expect(await db.$count(t.gradeScores, eq(t.gradeScores.userId, userId))).toBe(0);
  });

  it("deletes everything with the user", async () => {
    const db = m.db();
    const userId = await addUser();
    await fill(userId);
    await m.createSession(userId);
    await m.issueToken(userId, "verify_email");
    await db.delete(t.users).where(eq(t.users.id, userId));
    const owned = [
      ...[t.sessions, t.authTokens, t.courses, t.classMeetings, t.gradeComponents, t.gradeScores],
      ...[t.attendanceRecords, t.events, t.eventReminders, t.reminderDeliveries],
    ];
    for (const table of owned) expect(await db.$count(table, eq(table.userId, userId))).toBe(0);
  });

  it("enforces the ranges, and one record per meeting and day", async () => {
    const db = m.db();
    const userId = await addUser();
    const { courseId, meetingId, componentId } = await fill(userId);
    const score = (score: number, maxScore: number) =>
      sqlState(db.insert(t.gradeScores).values({ userId, componentId, title: "x", score, maxScore }).execute());
    expect(await score(15, 10)).toBe("accepted");
    expect(await score(15.01, 10)).toBe("23514");
    expect(await score(0, 0)).toBe("23514");
    expect(await sqlState(db.update(t.courses).set({ pattern: 8 }).where(eq(t.courses.id, courseId)).execute())).toBe("23514");
    expect(
      await sqlState(db.update(t.users).set({ defaultReminderOffsets: [1, 43201] }).where(eq(t.users.id, userId)).execute()),
    ).toBe("23514");
    const record = { userId, courseId, heldOn: "2026-09-07", status: "missed" as const };
    expect(await sqlState(db.insert(t.attendanceRecords).values({ ...record, meetingId }).execute())).toBe("23505");
    expect(await sqlState(db.insert(t.attendanceRecords).values(record).execute())).toBe("accepted");
    expect(await sqlState(db.insert(t.attendanceRecords).values(record).execute())).toBe("accepted");
  });

  it("returns numeric columns as numbers", async () => {
    const userId = await addUser();
    await fill(userId);
    const [component] = await m.db().select().from(t.gradeComponents).where(eq(t.gradeComponents.userId, userId));
    expect(component?.weight).toBe(20.5);
  });
});

describe("rate limiter", () => {
  const attempt = async (names: Parameters<Modules["enforceLimits"]>[0], subject: Parameters<Modules["enforceLimits"]>[1]) => {
    try {
      await m.enforceLimits(names, subject);
      return "allowed";
    } catch (error) {
      if (!(error instanceof m.ApiError)) throw error;
      return error;
    }
  };

  it("lets exactly the limit through under 20 parallel calls, and frees up after the window", async () => {
    // New names each time: a name has a limit over all addresses.
    const name = `Sara${crypto.randomUUID()}`;
    const subject = { ip: `test-${crypto.randomUUID()}`, body: { identifier: `${name} ` } };
    const results = await Promise.all(Array.from({ length: 20 }, () => attempt(["login"], subject)));
    expect(results.filter((result) => result === "allowed")).toHaveLength(5);
    for (const result of results.filter((each) => each !== "allowed")) {
      expect(result).toMatchObject({ code: "rate_limited", status: 429 });
      expect(result.retryAfterSeconds).toBeGreaterThan(890);
      expect(result.retryAfterSeconds).toBeLessThanOrEqual(900);
    }
    // Same person, other spelling: still refused. Another account from the same address: allowed.
    expect(await attempt(["login"], { ...subject, body: { identifier: name.toLowerCase() } })).not.toBe("allowed");
    expect(await attempt(["login"], { ...subject, body: { identifier: `Omar${name}` } })).toBe("allowed");

    vi.useFakeTimers({ toFake: ["Date"], now: Date.now() + 15 * 60_000 + 1000 });
    try {
      expect(await attempt(["login"], subject)).toBe("allowed");
    } finally {
      vi.useRealTimers();
    }
  });

  it("does not let refused tries use up the wider limit", async () => {
    const ip = `test-${crypto.randomUUID()}`;
    for (let i = 0; i < 12; i++) await attempt(["login"], { ip, body: { identifier: `a-${ip}` } });
    // 5 of the 20 per hour are used, not 12.
    const others = await Promise.all(
      Array.from({ length: 20 }, (_, i) => attempt(["login"], { ip, body: { identifier: `b${i}-${ip}` } })),
    );
    expect(others.filter((result) => result === "allowed")).toHaveLength(15);
  });

  const newIp = () => `test-${crypto.randomUUID()}`;
  const newName = () => `n${crypto.randomUUID()}`;
  /** How many of these tries, all at once, get through. */
  const allowed = async (count: number, ...[names, subjectOf]: [Parameters<typeof attempt>[0], (index: number) => Parameters<typeof attempt>[1]]) =>
    (await Promise.all(Array.from({ length: count }, (_, i) => attempt(names, subjectOf(i))))).filter((result) => result === "allowed").length;
  /** The cookie value for a confirmed account. */
  const remember = (account: { username: string; email: string }) => m.rememberDevice({ ...account, emailVerifiedAt: new Date() }) ?? "";
  const withDevice = (value: string) => new Headers({ cookie: `__Host-device=${value}` });

  it("lets 30 tries an hour through for one name, from however many addresses", async () => {
    const identifier = newName();
    expect(await allowed(40, ["login"], () => ({ ip: newIp(), body: { identifier } }))).toBe(30);
    expect(await attempt(["login"], { ip: newIp(), body: { identifier: ` ${identifier.toUpperCase()}` } })).toMatchObject({ code: "rate_limited" });
    expect(await attempt(["login"], { ip: newIp(), body: { identifier: newName() } })).toBe("allowed");
  });

  it("gives a known device 5 tries of its own, also when its name or address is used up", async () => {
    const [username, ip] = [newName(), newIp()];
    const email = `${username}@example.com`;
    await allowed(40, ["login"], () => ({ ip: newIp(), body: { identifier: username } }));
    await allowed(40, ["login"], (i) => ({ ip, body: { identifier: `${i}${username}` } }));
    const headers = withDevice(remember({ username: username.toUpperCase(), email }));
    // The name and the email are two ways to type the same account.
    const tries = (i: number) => ({ ip, headers, body: { identifier: i % 2 ? username : email.toUpperCase() } });
    expect(await allowed(7, ["login"], tries)).toBe(5);
    // Another device of the same student has its own. This one is used up from every address.
    const second = withDevice(remember({ username, email }));
    expect(await attempt(["login"], { ...tries(1), headers: second })).toBe("allowed");
    expect(await attempt(["login"], { ...tries(1), ip: newIp() })).toMatchObject({ code: "rate_limited" });
  });

  it("takes the device cookie of another account, a changed one or a malformed one for no cookie", async () => {
    const [username, other] = [newName(), newName()];
    const value = remember({ username, email: `${username}@example.com` });
    const [id = "", byName = "", byEmail = ""] = value.split(".");
    await allowed(40, ["login"], () => ({ ip: newIp(), body: { identifier: username } }));
    const own = { username, email: `${username}@example.com` };
    const useless = [
      remember({ username: other, email: `${other}@example.com` }),
      remember(own).replace(/^./, (first) => (first === "A" ? "B" : "A")),
      [id, byEmail, byName].join("."),
      [remember(own).split(".")[0], byName, byEmail].join("."),
      [id, byName].join("."),
      `${value}.${byName}`,
      `${value}0`,
      "",
    ];
    for (const cookie of useless) {
      const answer = await attempt(["login"], { ip: newIp(), headers: withDevice(cookie), body: { identifier: username } });
      expect(answer, cookie).toMatchObject({ code: "rate_limited" });
    }
    expect(await attempt(["login"], { ip: newIp(), headers: withDevice(value), body: { identifier: username } })).toBe("allowed");
    // Before the address is confirmed, the account may belong to somebody else.
    expect(m.rememberDevice({ ...own, emailVerifiedAt: null })).toBeNull();
    // A device that is known for one account is a stranger to every other one.
    expect(m.knownDevice(withDevice(value), username)).toBe(id);
    expect(m.knownDevice(withDevice(value), other)).toBeNull();
    expect(new Set([value, remember(own), remember(own)]).size).toBe(3);
  });

  it("counts only wrong passwords, and gives back no other limit", async () => {
    const [ip, identifier, userId] = [newIp(), newName(), crypto.randomUUID()];
    const device = withDevice(remember({ username: identifier, email: "a@example.com" }));
    for (const subject of [{ ip, body: { identifier } }, { ip, headers: device, body: { identifier } }]) {
      for (let i = 0; i < 25; i++) await (await m.enforceLimits(["login"], subject))();
      expect(await allowed(7, ["login"], () => subject)).toBe(5);
    }
    for (let i = 0; i < 8; i++) await (await m.enforceLimits(["password_check", "email_send"], { ip: newIp(), userId }))();
    // 8 of the 10 emails an hour are used, and none of the 5 password tries.
    expect(await allowed(12, ["email_send"], () => ({ ip, userId }))).toBe(2);
    expect(await allowed(12, ["password_check"], () => ({ ip: newIp(), userId }))).toBe(5);
    expect(await attempt(["password_check"], { ip, userId: crypto.randomUUID() })).toBe("allowed");
  });

  it("limits sign-up and email links by address, for an hour and a day, and by email", async () => {
    const email = `${newName()}@example.com`;
    expect(await allowed(6, ["signup"], () => ({ ip: newIp(), body: { email } }))).toBe(3);
    const hours = async (name: "signup" | "email_request") => {
      const ip = newIp();
      const passed = [];
      for (let hour = 0; hour < 8; hour++) {
        vi.setSystemTime(Date.now() + 61 * 60_000);
        passed.push(await allowed(32, [name], () => ({ ip, body: { email: `${newName()}@example.com` } })));
      }
      vi.setSystemTime(Date.now() + 24 * 60 * 60_000);
      return [...passed, await allowed(32, [name], () => ({ ip, body: {} }))];
    };
    vi.useFakeTimers({ toFake: ["Date"] });
    try {
      expect(await hours("signup")).toEqual([30, 30, 30, 30, 30, 0, 0, 0, 30]);
      expect(await hours("email_request")).toEqual([10, 10, 10, 0, 0, 0, 0, 0, 10]);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("email tokens", () => {
  it("can be used once, however many requests arrive together", async () => {
    const userId = await addUser();
    const token = await m.issueToken(userId, "reset_password");
    expect(await m.consumeToken(token, "verify_email")).toBeNull();
    const results = await Promise.all(Array.from({ length: 10 }, () => m.consumeToken(token, "reset_password")));
    expect(results.filter((result) => result === userId)).toHaveLength(1);
    expect(results.filter((result) => result === null)).toHaveLength(9);
  });

  it("is cancelled by a newer one, expires, and is stored only as a hash", async () => {
    const db = m.db();
    const userId = await addUser();
    const issued = await Promise.all(Array.from({ length: 5 }, () => m.issueToken(userId, "verify_email")));
    expect(await db.$count(t.authTokens, eq(t.authTokens.userId, userId))).toBe(1);
    const used = [];
    for (const token of issued) used.push(await m.consumeToken(token, "verify_email"));
    expect(used.filter(Boolean)).toEqual([userId]);

    const token = await m.issueToken(userId, "verify_email");
    const [row] = await db.select().from(t.authTokens).where(eq(t.authTokens.userId, userId));
    expect(JSON.stringify(row)).not.toContain(token);
    expect(row!.expiresAt.getTime() - row!.createdAt.getTime()).toBe(60 * 60_000);
    await db.update(t.authTokens).set({ expiresAt: sql`now()` }).where(eq(t.authTokens.userId, userId));
    expect(await m.consumeToken(token, "verify_email")).toBeNull();
  });

  it("is given back when the surrounding transaction fails", async () => {
    const userId = await addUser();
    const token = await m.issueToken(userId, "reset_password");
    await expect(
      m.db().transaction(async (tx) => {
        expect(await m.consumeToken(token, "reset_password", tx)).toBe(userId);
        throw new Error("stop");
      }),
    ).rejects.toThrow("stop");
    expect(await m.consumeToken(token, "reset_password")).toBe(userId);
  });
});

describe("sessions", () => {
  const headers = (token: string) => new Headers({ cookie: m.sessionCookie(token).split(";")[0]! });
  const setTimes = (userId: string, values: Partial<Record<"lastSeenAt" | "idleExpiresAt" | "absoluteExpiresAt", unknown>>) =>
    m.db().update(t.sessions).set(values as Partial<typeof t.sessions.$inferInsert>).where(eq(t.sessions.userId, userId));

  it("reads a live session without the password hash, and ends at either expiry", async () => {
    const userId = await addUser();
    const token = await m.createSession(userId);
    const session = await m.readSession(headers(token));
    expect(session?.user).toMatchObject({ id: userId, timezone: "Asia/Dubai", defaultReminderOffsets: [10080, 1440, 120] });
    expect(JSON.stringify(session)).not.toMatch(/hash":"x"|passwordHash/);
    await setTimes(userId, { idleExpiresAt: sql`now()` });
    expect(await m.readSession(headers(token))).toBeNull();

    const second = await m.createSession(userId);
    expect(await m.db().$count(t.sessions, eq(t.sessions.userId, userId))).toBe(1);
    await setTimes(userId, { idleExpiresAt: sql`now() - interval '1 second'`, absoluteExpiresAt: sql`now()` });
    expect(await m.readSession(headers(second))).toBeNull();
  });

  it("moves the idle expiry at most every 5 minutes, never past the absolute one", async () => {
    const userId = await addUser();
    const token = await m.createSession(userId);
    const read = async () => {
      await m.readSession(headers(token));
      return (await m.db().select().from(t.sessions).where(eq(t.sessions.userId, userId)))[0]!;
    };
    const first = await read();
    expect((await read()).lastSeenAt).toEqual(first.lastSeenAt);
    await setTimes(userId, { lastSeenAt: sql`now() - interval '6 minutes'`, absoluteExpiresAt: sql`now() + interval '1 day'`, idleExpiresAt: sql`now() + interval '1 hour'` });
    const moved = await read();
    expect(moved.lastSeenAt.getTime()).toBeGreaterThanOrEqual(first.lastSeenAt.getTime());
    expect(moved.idleExpiresAt).toEqual(moved.absoluteExpiresAt);
  });

  it("replaces the session sent with a login", async () => {
    const userId = await addUser();
    const old = await m.createSession(userId);
    const other = await m.createSession(userId);
    const next = await m.rotateSession(new Request("http://x", { headers: headers(old) }), userId);
    expect(await m.readSession(headers(old))).toBeNull();
    expect((await m.readSession(headers(next)))?.user.id).toBe(userId);
    expect((await m.readSession(headers(other)))?.user.id).toBe(userId);
    await m.deleteAllSessions(userId);
    expect(await m.readSession(headers(next))).toBeNull();
  });
});

describe("email cap", () => {
  const mail = { to: "student@example.com", subject: "Hello", html: "<p>Hi</p>", text: "Hi" };
  const send = (purpose: "account" | "signup" | "reminder", key: string = crypto.randomUUID()) =>
    m.sendEmail(mail, { purpose, idempotencyKey: key });
  const used = async () => (await m.db().select().from(t.emailUsage))[0]?.sent;

  it("holds under parallel calls, and keeps the last 20% for account emails", async () => {
    const reminders = await Promise.all(Array.from({ length: 20 }, () => send("reminder")));
    expect(reminders.filter((result) => result.status === "sent")).toHaveLength(8);
    const account = await Promise.all(Array.from({ length: 20 }, () => send("account")));
    expect(account.filter((result) => result.status === "sent")).toHaveLength(2);
    expect(account.filter((result) => result.status === "paused")).toHaveLength(18);
    expect(await used()).toBe(CAP);
  });

  it("sends one email per idempotency key, and gives back an email the provider refused", async () => {
    await m.db().delete(t.emailUsage);
    const key = `reminder/${crypto.randomUUID()}`;
    expect(await send("reminder", key)).toEqual({ status: "sent" });
    expect(await send("reminder", key)).toEqual({ status: "sent" });
    expect(await m.sendEmail({ ...mail, text: "Other" }, { purpose: "reminder", idempotencyKey: key })).toEqual({ status: "sent" });
    const inbox = (await (await fetch(`${process.env.RESEND_API_URL}/inbox`)).json()) as { idempotencyKey: string }[];
    expect(inbox.filter((each) => each.idempotencyKey === key)).toHaveLength(1);

    const before = await used();
    expect(await m.sendEmail({ ...mail, text: "", html: "" }, { purpose: "account", idempotencyKey: "bad" })).toEqual({
      status: "failed",
      retry: false,
    });
    expect(await used()).toBe(before);
  });
});

describe("the share for addresses that nobody has confirmed", () => {
  const mail = { to: "student@example.com", subject: "Hello", html: "<p>Hi</p>", text: "Hi" };
  const send = (purpose: "account" | "signup" | "reminder", text = "Hi") =>
    m.sendEmail({ ...mail, text, html: text }, { purpose, idempotencyKey: crypto.randomUUID() });
  const sent = async (count: number, purpose: Parameters<typeof send>[0]) =>
    (await Promise.all(Array.from({ length: count }, () => send(purpose)))).filter(({ status }) => status === "sent").length;
  const used = async () => (await m.db().select({ sent: t.emailUsage.sent, signupSent: t.emailUsage.signupSent }).from(t.emailUsage))[0];
  beforeEach(async () => {
    await m.db().delete(t.emailUsage);
  });

  it("is 40% of the cap, holds under parallel calls, and leaves the rest to confirmed students", async () => {
    expect(await sent(20, "signup")).toBe(4);
    expect(await used()).toEqual({ sent: 4, signupSent: 4 });
    expect([await m.hasEmailRoom("signup"), await m.hasEmailRoom("account")]).toEqual([false, true]);
    expect(await sent(20, "account")).toBe(6);
    expect(await used()).toEqual({ sent: 10, signupSent: 4 });
    expect([await m.hasEmailRoom("signup"), await m.hasEmailRoom("account")]).toEqual([false, false]);
  });

  it("is counted on its own, and leaves the last 10% to confirmed students", async () => {
    expect(await sent(3, "account")).toBe(3);
    expect(await sent(5, "reminder")).toBe(5);
    expect(await used()).toEqual({ sent: 8, signupSent: 0 });
    expect([await m.hasEmailRoom("signup"), await sent(9, "signup"), await used()]).toEqual([true, 1, { sent: 9, signupSent: 1 }]);
    expect([await m.hasEmailRoom("signup"), await m.hasEmailRoom("account"), await sent(9, "account")]).toEqual([false, true, 1]);
  });

  it("gets an email back that the provider refused, and only its own", async () => {
    expect([await sent(2, "signup"), await sent(1, "account")]).toEqual([2, 1]);
    expect(await send("signup", "")).toEqual({ status: "failed", retry: false });
    expect(await used()).toEqual({ sent: 3, signupSent: 2 });
    expect(await send("account", "")).toEqual({ status: "failed", retry: false });
    expect(await used()).toEqual({ sent: 3, signupSent: 2 });
  });

  it("logs 50% and 100% of the cap and of the share, once each", async () => {
    const lines = vi.spyOn(process.stderr, "write").mockReturnValue(true);
    try {
      await sent(9, "signup");
      await sent(20, "account");
      const warnings = lines.mock.calls.map(([line]) => JSON.parse(String(line)) as Record<string, unknown>).filter(({ event }) => event === "mail_cap_warning");
      expect(warnings.map(({ level, limit, percent, used, max }) => [level, limit, percent, used, max].join(" ")).sort()).toEqual([
        "error cap 100 10 10",
        "error cap 50 5 10",
        "error signup_share 100 4 4",
        "error signup_share 50 2 4",
      ]);
    } finally {
      lines.mockRestore();
    }
  });
});

describe("route()", () => {
  const origin = process.env.APP_ORIGIN ?? "";
  const body = z.strictObject({ name: z.string().min(1, "Give it a name.") });
  const noParams = { params: Promise.resolve({}) };

  async function signedInHeaders(verified = true) {
    const userId = await addUser(verified);
    const cookie = m.sessionCookie(await m.createSession(userId)).split(";")[0]!;
    const { token } = m.issueCsrfToken(new Request(origin, { headers: { cookie } }));
    return { userId, headers: { cookie, origin, "x-csrf-token": token, "content-type": "application/json" } };
  }
  const post = (headers: HeadersInit, payload: BodyInit) =>
    new Request(`${origin}/api/x`, { method: "POST", headers, body: payload, duplex: "half" } as RequestInit);
  const answer = async (response: Response) => ({
    status: response.status,
    ...((await response.json()) as { data?: unknown; error?: { code: string; fields?: object } }),
  });

  it("passes on the session's user and the parsed body", async () => {
    const handler = m.route({ auth: "verified", limit: "api", body }, ({ userId, body }) => ({ userId, name: body.name }));
    const { userId, headers } = await signedInHeaders();
    const response = await handler(post(headers, '{"name":"Physics"}'), noParams);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await answer(response)).toEqual({ status: 200, data: { userId, name: "Physics" } });
  });

  it("refuses a page that was made for another student", async () => {
    const called = vi.fn(() => ({ ok: true }));
    const read = m.route({ auth: "verified", limit: "none" }, called);
    const save = m.route({ auth: "session", limit: "none", body }, called);
    const { userId, headers } = await signedInHeaders();
    const [me] = await m.db().select({ username: t.users.username }).from(t.users).where(eq(t.users.id, userId));
    const status = async (madeFor: Record<string, string>) => [
      (await read(new Request(`${origin}/api/x`, { headers: { ...headers, ...madeFor } }), noParams)).status,
      (await save(post({ ...headers, ...madeFor }, '{"name":"Physics"}'), noParams)).status,
    ];
    expect(await status({ "x-account": "someone-else" })).toEqual([401, 401]);
    expect(await status({ "x-account": "" })).toEqual([401, 401]);
    expect(called).not.toHaveBeenCalled();
    expect(await status({ "x-account": me!.username })).toEqual([200, 200]);
    expect(await status({})).toEqual([200, 200]);
  });

  it("refuses, in order: size, session, CSRF, unverified email, bad input", async () => {
    const called = vi.fn(() => ({}));
    const handler = m.route({ auth: "verified", limit: "api", body }, called);
    const { headers } = await signedInHeaders();
    const code = async (request: Request) => {
      const { status, error } = await answer(await handler(request, noParams));
      return `${status} ${error?.code}`;
    };
    const endless = new ReadableStream<Uint8Array>({
      pull: (controller) => controller.enqueue(new Uint8Array(16 * 1024).fill(32)),
    });
    expect(await code(post({}, endless))).toBe("413 too_large");
    expect(await code(post({}, "{}"))).toBe("401 unauthenticated");
    expect(await code(post({ ...headers, "x-csrf-token": "wrong" }, "{}"))).toBe("403 csrf_invalid");
    expect(await code(post((await signedInHeaders(false)).headers, "{}"))).toBe("403 email_unverified");
    expect(await code(post(headers, "{not json"))).toBe("400 invalid_input");
    expect(await code(post(headers, '{"name":"a\\u0000b"}'))).toBe("400 invalid_input");
    expect(await code(post({ ...headers, "content-type": "text/plain" }, '{"name":"a"}'))).toBe("400 invalid_input");
    const { error } = await answer(await handler(post(headers, '{"name":"","userId":"x"}'), noParams));
    expect(error?.fields).toEqual({ name: "Give it a name.", userId: expect.any(String) });
    const unknownQuery = new Request(`${origin}/api/x?userId=1`, { method: "POST", headers, body: '{"name":"a"}' });
    expect(await code(unknownQuery)).toBe("400 invalid_input");
    expect(called).not.toHaveBeenCalled();
  });

  it("counts what it refuses for a signed-in student, so that a flood of bad requests ends", async () => {
    const called = vi.fn(() => ({}));
    const handler = m.route({ auth: "verified", limit: "search", body }, called);
    const flood = async (headers: HeadersInit, payload: string) => {
      const answers = await Promise.all(Array.from({ length: 34 }, () => handler(post(headers, payload), noParams)));
      const refused = answers.filter(({ status }) => status === 429).length;
      expect(new Set(answers.map(({ status }) => status)).size).toBe(2);
      return [`${answers.find(({ status }) => status !== 429)?.status} ${answers.length - refused}`, `429 ${refused}`];
    };
    const { headers } = await signedInHeaders();
    expect(await flood({ ...headers, "x-csrf-token": "wrong" }, '{"name":"a"}')).toEqual(["403 30", "429 4"]);
    expect(await flood((await signedInHeaders(false)).headers, '{"name":"a"}')).toEqual(["403 30", "429 4"]);
    expect(await flood((await signedInHeaders()).headers, "{not json")).toEqual(["400 30", "429 4"]);
    expect(called).not.toHaveBeenCalled();
  });

  it("does not let another website use up a visitor's tries", async () => {
    const handler = m.route({ auth: "none", limit: "token_submit", body }, () => ({}));
    const pre = "__Host-pre=" + "A".repeat(43);
    const { token } = m.issueCsrfToken(new Request(origin, { headers: { cookie: pre } }));
    const headers = { cookie: pre, "content-type": "application/json", "x-csrf-token": token, "x-forwarded-for": `10.${randomInt(256)}.${randomInt(256)}.${randomInt(256)}` };
    const statuses = async (from: string) =>
      (await Promise.all(Array.from({ length: 12 }, () => handler(post({ ...headers, origin: from }, '{"name":"a"}'), noParams)))).map(({ status }) => status);
    expect(await statuses("https://evil.example")).toEqual(Array(12).fill(403));
    expect((await statuses(origin)).toSorted()).toEqual([...Array(10).fill(200), 429, 429]);
  });

  it("answers 404 for a malformed id and 429 with Retry-After over the limit", async () => {
    const handler = m.route({ auth: "verified", limit: "search", params: m.idParam("courseId") }, ({ params }) => params);
    const { headers } = await signedInHeaders();
    const get = (courseId: string) =>
      handler(new Request(`${origin}/api/x`, { headers }), { params: Promise.resolve({ courseId }) });
    expect(await answer(await get("1 or 1=1"))).toMatchObject({ status: 404, error: { code: "not_found" } });
    const id = crypto.randomUUID();
    expect(await answer(await get(id))).toEqual({ status: 200, data: { courseId: id } });
    const all = await Promise.all(Array.from({ length: 40 }, () => get(id)));
    const refused = all.filter((response) => response.status === 429);
    expect(refused).toHaveLength(12);
    expect(Number(refused[0]!.headers.get("retry-after"))).toBeGreaterThan(0);
  });

  it("hides the reason of a 500, and maps a clash and a foreign parent", async () => {
    const { headers, userId } = await signedInHeaders();
    const run = async (work: () => Promise<object>) =>
      answer(await m.route({ auth: "verified", limit: "api" }, work)(new Request(`${origin}/api/x`, { headers }), noParams));
    const other = await addCourse(await addUser());
    expect(await run(() => Promise.reject(new Error("secret detail")))).toEqual({
      status: 500,
      error: { code: "internal", message: expect.not.stringContaining("secret") },
    });
    const component = { userId, courseId: other, name: "x", kind: "quiz" as const, weight: 1 };
    expect(await run(() => m.db().insert(t.gradeComponents).values(component))).toMatchObject({ status: 404 });
    const notification = { userId, kind: "reminder" as const, title: "x", body: "x", dedupeKey: "same" };
    expect(await run(() => m.db().insert(t.notifications).values([notification, notification]))).toMatchObject({ status: 409 });
  });

  it("refuses auth routes and keeps signed-in routes working when Redis is down", async () => {
    const { headers } = await signedInHeaders();
    const url = process.env.UPSTASH_REDIS_REST_URL;
    process.env.UPSTASH_REDIS_REST_URL = "http://127.0.0.1:1";
    try {
      const down = await load();
      const get = () => new Request(`${origin}/api/x`, { headers });
      const auth = await down.route({ auth: "none", limit: "token_submit" }, () => ({}))(get(), noParams);
      expect(await answer(auth)).toMatchObject({ status: 503, error: { code: "internal" } });
      const signedIn = await down.route({ auth: "verified", limit: "api" }, () => ({ ok: true }))(get(), noParams);
      expect(await answer(signedIn)).toEqual({ status: 200, data: { ok: true } });
      // The token route needs no Redis, or nobody could save anything while it is down.
      const { GET } = await import("@/app/api/auth/csrf/route");
      expect(await answer(await GET(get(), noParams))).toEqual({ status: 200, data: { token: expect.any(String) } });
    } finally {
      process.env.UPSTASH_REDIS_REST_URL = url;
    }
  });

  it("waits for the minimum time when asked to", async () => {
    const handler = m.route({ auth: "none", limit: "none", minMs: 300 }, () => ({}));
    const startedAt = performance.now();
    await handler(new Request(`${origin}/api/x`), noParams);
    // A timer may fire a few milliseconds early.
    expect(performance.now() - startedAt).toBeGreaterThanOrEqual(290);
  });
});

describe("over HTTP", () => {
  const origin = process.env.APP_ORIGIN ?? "";

  it("issues a CSRF token bound to a strict cookie", async () => {
    const response = await fetch(`${origin}/api/auth/csrf`);
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.json()).toEqual({ data: { token: expect.stringMatching(/^[0-9a-f]{64}$/) } });
    expect(response.headers.get("set-cookie")).toMatch(/^__Host-pre=[\w-]{43}; Path=\/; HttpOnly; Secure; SameSite=Strict$/);
    expect((await fetch(`${origin}/api/auth/csrf`, { method: "POST" })).status).toBe(405);
  });

  it("does not resize pictures for strangers", async () => {
    for (const url of ["/icon.svg", "/opengraph-image", "https://example.com/a.png"]) {
      expect((await fetch(`${origin}/_next/image?url=${encodeURIComponent(url)}&w=640&q=75`)).status, url).toBe(404);
    }
  });

  it("lets no other site frame an error page of the folders that proxy.ts leaves out", async () => {
    for (const path of ["/textures/no-such-file.png", "/fonts/no-such-file.woff2", "/textures/a/b"]) {
      const answer = await fetch(origin + path);
      expect(answer.status, path).toBe(404);
      expect(answer.headers.get("content-security-policy"), path).toBe("default-src 'none'; frame-ancestors 'none'");
      expect(answer.headers.get("x-content-type-options"), path).toBe("nosniff");
    }
  });

  it("sends the security headers and a new nonce with every page", async () => {
    const pages = await Promise.all([fetch(`${origin}/no-such-page`), fetch(`${origin}/no-such-page`)]);
    const nonces = pages.map(({ headers }) => {
      const policy = headers.get("content-security-policy") ?? "";
      expect(policy).toMatch(/script-src 'self' 'nonce-[^']+' 'strict-dynamic';/);
      expect(policy).not.toContain("unsafe");
      expect(policy).toContain("frame-ancestors 'none'");
      expect(headers.get("strict-transport-security")).toBe("max-age=63072000; includeSubDomains; preload");
      expect(headers.get("x-content-type-options")).toBe("nosniff");
      expect(headers.get("referrer-policy")).toBe("strict-origin-when-cross-origin");
      expect(headers.get("cross-origin-opener-policy")).toBe("same-origin");
      expect(headers.get("permissions-policy")).toContain("camera=()");
      expect(headers.get("x-powered-by")).toBeNull();
      expect(headers.get("access-control-allow-origin")).toBeNull();
      return /'nonce-([^']+)'/.exec(policy)?.[1];
    });
    expect(nonces[0]).not.toBe(nonces[1]);
  });
});
