import { randomBytes } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { afterAll, describe, expect, it, vi } from "vitest";
import { sessions, users } from "@/db/schema";
import { rememberDevice } from "@/lib/auth/device";
import { issueToken } from "@/lib/auth/tokens";
import { db } from "@/lib/db";
import { sha256 } from "@/lib/http/crypto";
import { enforceLimits, type LimitName } from "@/lib/http/rate-limit";
import { cleanUp, Client, createUser, emailsTo, PASSWORD, randomIp } from "../support/app";
import { everythingOf } from "../support/records";

/** How long a session lives, whose sessions end, and what a link opened in somebody else's browser does. */

const signedUp: string[] = [];
afterAll(async () => {
  for (const email of signedUp) await db().delete(users).where(eq(users.emailKey, email));
  await cleanUp();
});

const DAY = 86_400_000;
const NEW_PASSWORD = "nine copper kettles whistle";
const sessionToken = (client: Client) => client.cookies.get("__Host-session") ?? "";
const status = async (client: Client) => (await client.patch("/api/account", {})).status;
const signIn = (identifier: string, client = new Client(), password = PASSWORD) =>
  client.post<{ next: string }>("/api/auth/login", { identifier, password });
const rowOf = async (client: Client) =>
  (await db().select().from(sessions).where(eq(sessions.tokenHash, sha256(sessionToken(client)))))[0];
const setTimes = (client: Client, times: Record<string, unknown>) =>
  db().update(sessions).set(times as Partial<typeof sessions.$inferInsert>).where(eq(sessions.tokenHash, sha256(sessionToken(client))));

describe("how long a session lives", () => {
  it("7 days without use, 30 days in any case, from the moment of the sign in", async () => {
    const user = await createUser();
    const client = new Client();
    expect((await signIn(user.username, client)).status).toBe(200);
    const row = await rowOf(client);
    expect(row!.idleExpiresAt.getTime() - row!.createdAt.getTime()).toBe(7 * DAY);
    expect(row!.absoluteExpiresAt.getTime() - row!.createdAt.getTime()).toBe(30 * DAY);
  });

  it("every use gives it 7 days again", async () => {
    const { client } = await createUser();
    await setTimes(client, { lastSeenAt: sql`now() - interval '6 days'`, idleExpiresAt: sql`now() + interval '1 day'` });
    const before = Date.now();
    expect(await status(client)).toBe(200);
    const row = await rowOf(client);
    expect(Math.abs(row!.idleExpiresAt.getTime() - before - 7 * DAY)).toBeLessThan(60_000);
  });

  it("use does not keep it past the 30 days", async () => {
    const { client } = await createUser();
    const end = new Date(Date.now() + 2_500);
    // Quiet for 6 minutes, so this use asks for 7 days more, and gets only what is left.
    await setTimes(client, { lastSeenAt: sql`now() - interval '6 minutes'`, idleExpiresAt: end, absoluteExpiresAt: end });
    expect(await status(client)).toBe(200);
    const used = await rowOf(client);
    expect(used!.lastSeenAt.getTime()).toBeGreaterThan(Date.now() - 60_000);
    expect(used!.idleExpiresAt).toEqual(end);
    expect(used!.absoluteExpiresAt).toEqual(end);
    await new Promise((resolve) => setTimeout(resolve, end.getTime() - Date.now() + 300));
    expect(await status(client)).toBe(401);
    // Refused, and not brought back by asking.
    expect(await status(client)).toBe(401);
    // The clean-up of a job in another test may have deleted the row by now, which is as good.
    expect([undefined, end.getTime()]).toContain((await rowOf(client))?.idleExpiresAt.getTime());
  });
});

describe("whose session ends", () => {
  it("signing out ends this browser's session, and no other of the same or another student", async () => {
    const [user, other] = await Promise.all([createUser(), createUser()]);
    const phone = new Client();
    expect((await signIn(user.username, phone)).status).toBe(200);
    expect((await user.client.post("/api/auth/logout")).status).toBe(200);
    expect(await Promise.all([phone, other.client].map(status))).toEqual([200, 200]);
    const left = await db().select({ tokenHash: sessions.tokenHash }).from(sessions).where(eq(sessions.userId, user.id));
    expect(left).toEqual([{ tokenHash: sha256(sessionToken(phone)) }]);
  });

  it("a student with an unconfirmed email can sign out too", async () => {
    const { id, client } = await createUser({ verified: false });
    expect((await client.post("/api/auth/logout")).status).toBe(200);
    expect(await db().$count(sessions, eq(sessions.userId, id))).toBe(0);
  });

  it("signing in on a browser that somebody else used ends that session, and leaves their phone alone", async () => {
    const [first, second] = await Promise.all([createUser(), createUser()]);
    const phone = new Client();
    expect((await signIn(first.username, phone)).status).toBe(200);
    const shared = first.client;
    const old = sessionToken(shared);
    expect((await signIn(second.username, shared)).status).toBe(200);
    expect((await shared.patch<{ user: { id: string } }>("/api/account", {})).data.user.id).toBe(second.id);
    expect(await db().$count(sessions, eq(sessions.tokenHash, sha256(old)))).toBe(0);
    expect(await status(phone)).toBe(200);
  });
});

describe("a link opened in somebody else's browser", () => {
  it("resetting: changes only the account of the link, and does not touch who is signed in here", async () => {
    const [owner, here] = await Promise.all([createUser(), createUser()]);
    const before = await everythingOf(here.id);
    const token = await issueToken(owner.id, "reset_password");
    expect((await here.client.post("/api/auth/reset-password", { token, password: NEW_PASSWORD })).status).toBe(200);
    expect(await everythingOf(here.id)).toEqual(before);
    expect((await here.client.patch<{ user: { id: string } }>("/api/account", {})).data.user.id).toBe(here.id);
    expect(await status(owner.client)).toBe(401);
    expect((await signIn(here.username, new Client(), NEW_PASSWORD)).status).toBe(401);
    expect((await signIn(owner.username, new Client(), NEW_PASSWORD)).status).toBe(200);
  });

  it("confirming: confirms only the account of the link, never the one that is signed in here", async () => {
    const [owner, here] = await Promise.all([createUser({ verified: false }), createUser({ verified: false })]);
    const before = await everythingOf(here.id);
    const token = await issueToken(owner.id, "verify_email");
    expect((await here.client.post("/api/auth/verify-email", { token, password: PASSWORD })).status).toBe(200);
    expect((await here.client.patch<{ user: { id: string } }>("/api/account", {})).data.user.id).toBe(owner.id);
    expect(await everythingOf(here.id)).toEqual(before);
  });
});

describe("before sign in", () => {
  it.each(["forgot-password", "resend-verification"])("%s takes as long for an address nobody has", async (name) => {
    const attempt = async (email: string) => {
      const client = new Client();
      const { token } = (await client.get<{ token: string }>("/api/auth/csrf")).data;
      const start = performance.now();
      const answer = await client.post(`/api/auth/${name}`, { email }, { headers: { "x-csrf-token": token } });
      expect(answer.status).toBe(202);
      return performance.now() - start;
    };
    const [known, unknown]: [number[], number[]] = [[], []];
    for (let i = 0; i < 5; i++) {
      // A new account each time: 3 emails an hour is the limit for one address.
      known.push(await attempt((await createUser({ verified: name === "forgot-password" })).email));
      unknown.push(await attempt(`n${randomBytes(6).toString("hex")}@example.com`));
    }
    const median = (times: number[]) => times.toSorted((a, b) => a - b)[2]!;
    expect(Math.min(...known, ...unknown)).toBeGreaterThan(290);
    expect(Math.abs(median(known) - median(unknown))).toBeLessThan(150);
  });

  it("a sign up with a time zone we do not know gets Asia/Dubai, and is not refused", async () => {
    for (const timezone of ["Mars/Base", "+05:00", ""]) {
      const username = `s${randomBytes(6).toString("hex")}`;
      const email = `${username}@example.com`;
      signedUp.push(email);
      expect((await new Client().post("/api/auth/signup", { username, email, password: PASSWORD, timezone })).status).toBe(202);
      expect(await emailsTo(email)).toHaveLength(1);
      const [user] = await db().select({ timezone: users.timezone }).from(users).where(eq(users.emailKey, email));
      expect(user).toEqual({ timezone: "Asia/Dubai" });
    }
  });
});

it("the counts of the rate limits hold no address, name or id, and are gone within a day", async () => {
  const [user] = await db().select().from(users).where(eq(users.id, (await createUser()).id));
  const ip = randomIp();
  const headers = new Headers({ cookie: `__Host-device=${rememberDevice(user!)}` });
  const names: LimitName[] = [
    "login", "password_check", "signup", "email_request", "token_submit", "email_send", "search", "export_file", "timezone", "api",
  ];
  const sent: string[] = [];
  const real = globalThis.fetch;
  const spy = vi.spyOn(globalThis, "fetch").mockImplementation((input, init) => {
    sent.push(`${String(input)} ${String(init?.body)}`);
    return real(input, init);
  });
  try {
    for (const name of names) {
      for (const withDevice of [headers, new Headers()]) {
        const body = { identifier: user!.username, email: user!.email };
        await (await enforceLimits([name], { ip, userId: user!.id, headers: withDevice, body }))();
      }
    }
  } finally {
    spy.mockRestore();
  }
  const text = sent.join("\n");
  const keys = [...text.matchAll(/"(rl:[^"]+)"/g)].map(([, key]) => key!);
  // One for every rule of the contract: login 3, known device 1, sign up 3, emails 3, and one for each other.
  expect(new Set(keys.map((key) => key.split(":", 3).slice(1, 3).join(" "))).size).toBe(17);
  for (const key of keys) expect(key).toMatch(/^rl:[a-z_]+:\d:[0-9a-f]{64}$/);
  for (const secret of [ip, user!.id, user!.username, user!.email]) expect(text).not.toContain(secret);
  const lifetimes = [...text.matchAll(/"pexpire","rl:[^"]+",(\d+)/gi)].map(([, ms]) => Number(ms));
  expect(lifetimes.length).toBeGreaterThanOrEqual(17);
  expect(Math.max(...lifetimes)).toBeLessThanOrEqual(DAY);
});
