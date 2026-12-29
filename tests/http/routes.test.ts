import { randomUUID } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { sessions } from "@/db/schema";
import { db } from "@/lib/db";
import { sha256 } from "@/lib/http/crypto";
import { enforceLimits, type LimitName } from "@/lib/http/rate-limit";
import { cleanUp, Client, createUser, PASSWORD, randomIp, type Answer, type TestUser } from "../support/app";
import { at, everythingOf, fillAccount, type Records } from "../support/records";

afterAll(cleanUp);

/**
 * The same checks for every route there is. The table is compared with the route files, so a new route without a
 * row here fails. What a route does when it is allowed to is proved in the test file of its own area.
 */

interface Row {
  method: string;
  path: string;
  /** Who may call it. `secret`: the job, with its bearer token. */
  auth: "none" | "session" | "verified" | "secret";
  limit: LimitName | "none";
  /** What the route takes. Correct, so that only the thing under test can be the reason for a refusal. */
  body?: Record<string, unknown>;
  query?: string;
}

const TOKEN = "A".repeat(43);
const NEW_PASSWORD = "another long password 47";
/** Nobody has this address. A new one each time, because limits count by address too. */
const nobody = () => `n${randomUUID().slice(0, 13)}@example.com`;
const RANGE = "from=2026-09-01T00:00:00Z&to=2026-10-01T00:00:00Z";
const COMPONENT = { name: "Midterm", kind: "midterm", weight: 10 };
const SCORE = { title: "Quiz 2", score: 7, maxScore: 10 };

const ROUTES: Row[] = [
  { method: "PATCH", path: "/api/account", auth: "verified", limit: "api", body: { weekStart: 0 } },
  { method: "DELETE", path: "/api/account", auth: "session", limit: "password_check", body: { password: PASSWORD } },
  {
    method: "POST",
    path: "/api/account/password",
    auth: "session",
    limit: "password_check",
    body: { currentPassword: PASSWORD, newPassword: NEW_PASSWORD },
  },
  { method: "GET", path: "/api/activities", auth: "verified", limit: "api" },
  { method: "POST", path: "/api/activities", auth: "verified", limit: "api", body: { category: "club", title: "Chess" } },
  { method: "POST", path: "/api/activities/export", auth: "verified", limit: "export_file", body: { ids: [randomUUID()], format: "text" } },
  { method: "GET", path: "/api/activities/:activityId", auth: "verified", limit: "api" },
  { method: "PATCH", path: "/api/activities/:activityId", auth: "verified", limit: "api", body: { title: "Chess" } },
  { method: "DELETE", path: "/api/activities/:activityId", auth: "verified", limit: "api" },
  { method: "PATCH", path: "/api/attendance/:recordId", auth: "verified", limit: "api", body: { status: "missed" } },
  { method: "DELETE", path: "/api/attendance/:recordId", auth: "verified", limit: "api" },
  { method: "GET", path: "/api/auth/csrf", auth: "none", limit: "none" },
  { method: "POST", path: "/api/auth/forgot-password", auth: "none", limit: "email_request", body: { email: nobody() } },
  { method: "POST", path: "/api/auth/login", auth: "none", limit: "login", body: { identifier: nobody(), password: PASSWORD } },
  { method: "POST", path: "/api/auth/logout", auth: "session", limit: "api" },
  { method: "POST", path: "/api/auth/resend-verification", auth: "none", limit: "email_request", body: { email: nobody() } },
  { method: "POST", path: "/api/auth/reset-password", auth: "none", limit: "token_submit", body: { token: TOKEN, password: NEW_PASSWORD } },
  {
    method: "POST",
    path: "/api/auth/signup",
    auth: "none",
    limit: "signup",
    body: { username: "nobody", email: nobody(), password: NEW_PASSWORD },
  },
  { method: "POST", path: "/api/auth/verify-email", auth: "none", limit: "token_submit", body: { token: TOKEN, password: PASSWORD } },
  { method: "GET", path: "/api/calendar/export", auth: "verified", limit: "export_file" },
  { method: "PATCH", path: "/api/components/:componentId", auth: "verified", limit: "api", body: { weight: 25 } },
  { method: "DELETE", path: "/api/components/:componentId", auth: "verified", limit: "api" },
  { method: "POST", path: "/api/components/:componentId/scores", auth: "verified", limit: "api", body: SCORE },
  { method: "GET", path: "/api/courses", auth: "verified", limit: "api" },
  { method: "POST", path: "/api/courses", auth: "verified", limit: "api", body: { name: "Physics" } },
  { method: "GET", path: "/api/courses/:courseId", auth: "verified", limit: "api" },
  { method: "PATCH", path: "/api/courses/:courseId", auth: "verified", limit: "api", body: { name: "Physics" } },
  { method: "DELETE", path: "/api/courses/:courseId", auth: "verified", limit: "api" },
  { method: "GET", path: "/api/courses/:courseId/attendance", auth: "verified", limit: "api" },
  {
    method: "POST",
    path: "/api/courses/:courseId/attendance",
    auth: "verified",
    limit: "api",
    body: { heldOn: "2026-09-14", status: "missed" },
  },
  { method: "POST", path: "/api/courses/:courseId/components", auth: "verified", limit: "api", body: COMPONENT },
  {
    method: "POST",
    path: "/api/courses/:courseId/meetings",
    auth: "verified",
    limit: "api",
    body: { weekday: 2, startMinute: 540, endMinute: 600 },
  },
  { method: "GET", path: "/api/cron/reminders", auth: "secret", limit: "none" },
  { method: "GET", path: "/api/events", auth: "verified", limit: "api", query: RANGE },
  {
    method: "POST",
    path: "/api/events",
    auth: "verified",
    limit: "api",
    body: { type: "exam", title: "Final", startsAt: "2026-12-10T09:00:00Z" },
  },
  { method: "GET", path: "/api/events/:eventId", auth: "verified", limit: "api" },
  { method: "PATCH", path: "/api/events/:eventId", auth: "verified", limit: "api", body: { title: "Final" } },
  { method: "DELETE", path: "/api/events/:eventId", auth: "verified", limit: "api" },
  { method: "PATCH", path: "/api/meetings/:meetingId", auth: "verified", limit: "api", body: { location: "Hall" } },
  { method: "DELETE", path: "/api/meetings/:meetingId", auth: "verified", limit: "api" },
  { method: "GET", path: "/api/notifications", auth: "verified", limit: "api" },
  { method: "POST", path: "/api/notifications/read", auth: "verified", limit: "api", body: { all: true } },
  { method: "PATCH", path: "/api/scores/:scoreId", auth: "verified", limit: "api", body: { score: 9 } },
  { method: "DELETE", path: "/api/scores/:scoreId", auth: "verified", limit: "api" },
  { method: "GET", path: "/api/search", auth: "verified", limit: "search", query: "q=physics" },
];

const nameOf = ({ method, path }: Row) => `${method} ${path}`;
const changes = (row: Row) => row.method !== "GET";
const named = (rows: Row[]) => rows.map((row) => [nameOf(row), row] as const);
const signedIn = ROUTES.filter(({ auth }) => auth === "session" || auth === "verified");

/** "GET /api/courses/:courseId" for everything the route files export. */
function routesOnDisk(): string[] {
  const files = readdirSync("app", { recursive: true, encoding: "utf8" }).filter((file) => /(^|[\\/])route\.[jt]sx?$/.test(file));
  return files.flatMap((file) => {
    const path = file.replaceAll("\\", "/").replace(/\/route\.\w+$/, "").replace(/\([^)]*\)\//g, "").replace(/\[(\w+)\]/g, ":$1");
    const found = [...readFileSync(`app/${file}`, "utf8").matchAll(/^export (?:const|(?:async )?function) (GET|HEAD|OPTIONS|POST|PUT|PATCH|DELETE)\b/gm)];
    return found.length > 0 ? found.map(([, method]) => `${method} /${path}`) : [`no method found in ${file}`];
  });
}

describe("every route", () => {
  let other: TestUser;
  let theirs: Records;
  let before: unknown;

  const urlOf = ({ path, query }: Row, records: Record<string, string>) => at(path, records) + (query ? `?${query}` : "");
  /** A new student for every test, so that no limit is reached by the tests before it. */
  const student = async (options?: Parameters<typeof createUser>[0]) => {
    const user = await createUser(options);
    const ids = await fillAccount(user.id, `own${user.username}`);
    const saved = await everythingOf(user.id);
    const unchanged = async () => {
      expect(await everythingOf(user.id)).toEqual(saved);
      expect(await everythingOf(other.id)).toEqual(before);
    };
    return { ...user, ids, unchanged };
  };
  const refused = (answer: Answer, status: number, code: string) => {
    expect(answer).toMatchObject({ status, error: { code } });
    expect(answer.data).toBeUndefined();
    expect(answer.headers.get("cache-control")).toBe("no-store");
    expect(answer.headers.getSetCookie()).toEqual([]);
  };

  beforeAll(async () => {
    other = await createUser();
    theirs = await fillAccount(other.id, `oth${other.username}`);
    before = await everythingOf(other.id);
  });

  it("has a row in this file", () => {
    expect(ROUTES.map(nameOf).toSorted()).toEqual(routesOnDisk().toSorted());
  });

  it.each(named(signedIn))("%s needs a live session", async (_, row) => {
    const { ids, unchanged } = await student();
    const invented = new Client();
    invented.cookies.set("__Host-session", TOKEN);
    refused(await new Client().call(row.method, urlOf(row, ids), row.body), 401, "unauthenticated");
    refused(await invented.call(row.method, urlOf(row, ids), row.body), 401, "unauthenticated");
    await unchanged();
  });

  it.each(named(signedIn))("%s refuses a page that was made for another student", async (_, row) => {
    const { client, ids, unchanged } = await student();
    // This browser is signed in and the token is its own. Only the page is from the student before.
    refused(await client.call(row.method, urlOf(row, ids), row.body, { headers: { "x-account": other.username } }), 401, "unauthenticated");
    await unchanged();
  });

  it.each(named(ROUTES.filter(({ auth }) => auth === "verified")))("%s needs a confirmed email", async (_, row) => {
    const { client, ids, unchanged } = await student({ verified: false });
    refused(await client.call(row.method, urlOf(row, ids), row.body), 403, "email_unverified");
    await unchanged();
  });

  it.each(named(ROUTES.filter(changes)))("%s needs this browser's CSRF token, from our own pages", async (_, row) => {
    const { client: mine, ids, unchanged } = await student();
    const client = row.auth === "none" ? new Client() : mine;
    const send = (headers: Record<string, string>) => client.call(row.method, urlOf(row, ids), row.body, { csrf: false, headers });
    // A real token of this browser, so that each refusal below has one reason only.
    const { token } = (await client.get<{ token: string }>("/api/auth/csrf")).data;
    const { token: foreign } = (await other.client.get<{ token: string }>("/api/auth/csrf")).data;
    refused(await send({}), 403, "csrf_invalid");
    refused(await send({ "x-csrf-token": foreign }), 403, "csrf_invalid");
    refused(await send({ "x-csrf-token": token, origin: "https://example.com" }), 403, "csrf_invalid");
    await unchanged();
  });

  it.each(named(ROUTES.filter(({ auth }) => auth !== "secret")))("%s refuses what it does not know, by name", async (_, row) => {
    const { client: mine, ids, unchanged } = await student();
    const client = row.auth === "none" ? new Client() : mine;
    const url = urlOf(row, ids);
    // Get the pre-session cookie first, so that the answer itself sets none.
    await client.get("/api/auth/csrf");
    const query = await client.call(row.method, `${url}${url.includes("?") ? "&" : "?"}userId=${other.id}`, row.body);
    refused(query, 400, "invalid_input");
    expect(query.error?.fields).toHaveProperty("userId");
    if (changes(row)) {
      const body = await client.call(row.method, url, { ...row.body, userId: other.id });
      refused(body, 400, "invalid_input");
      // The union of notifications/read says only that nothing fits.
      if (row.path !== "/api/notifications/read") expect(body.error?.fields).toHaveProperty("userId");
    }
    await unchanged();
  });

  it.each(named(ROUTES.filter(({ path }) => path.includes(":"))))(
    "%s answers the same for another student's record and for one that does not exist",
    async (_, row) => {
      const { client, ids, unchanged } = await student();
      const unknown = Object.fromEntries(Object.keys(ids).map((key) => [key, randomUUID()]));
      const foreign = await client.call(row.method, urlOf(row, theirs), row.body);
      refused(foreign, 404, "not_found");
      expect(await client.call(row.method, urlOf(row, unknown), row.body)).toMatchObject({ status: 404, text: foreign.text });
      await unchanged();
    },
  );

  describe("over its limit", () => {
    let busy: TestUser;
    let records: Records;
    const address = randomIp();
    const fillUp = (limit: LimitName, times: number, subject: Parameters<typeof enforceLimits>[1]) =>
      Promise.all(Array.from({ length: times }, () => enforceLimits([limit], subject)));

    beforeAll(async () => {
      busy = await createUser();
      records = await fillAccount(busy.id, `bsy${busy.username}`);
      const subject = { ip: address, userId: busy.id };
      await fillUp("api", 120, subject);
      await fillUp("search", 30, subject);
      await fillUp("export_file", 5, subject);
      await fillUp("password_check", 5, subject);
      await fillUp("login", 20, { ip: address });
      await fillUp("signup", 30, { ip: address });
      await fillUp("email_request", 10, { ip: address });
      await fillUp("token_submit", 10, { ip: address });
    });

    it.each(named(ROUTES.filter(({ limit }) => limit !== "none")))("%s answers 429, says when to come back, and does nothing", async (_, row) => {
      const saved = await everythingOf(busy.id);
      const client = row.auth === "none" ? new Client(address) : busy.client;
      await client.get("/api/auth/csrf");
      const answer = await client.call(row.method, urlOf(row, records), row.body);
      refused(answer, 429, "rate_limited");
      expect(answer.headers.get("retry-after")).toMatch(/^[1-9]\d*$/);
      expect(await everythingOf(busy.id)).toEqual(saved);
      expect(await db().$count(sessions, eq(sessions.tokenHash, sha256(busy.client.cookies.get("__Host-session") ?? "")))).toBe(1);
    });

    it("lets 120 requests a minute through, and counts every student apart", async () => {
      const { id, client } = await createUser();
      await fillUp("api", 119, { ip: client.ip, userId: id });
      expect((await client.get("/api/courses")).status).toBe(200);
      const answer = await client.get("/api/activities");
      refused(answer, 429, "rate_limited");
      expect(Number(answer.headers.get("retry-after"))).toBeLessThanOrEqual(60);
      // Another student in the same room.
      const neighbour = new Client(client.ip);
      neighbour.cookies.set("__Host-session", (await createUser()).client.cookies.get("__Host-session") ?? "");
      expect((await neighbour.get("/api/courses")).status).toBe(200);
    });

    it("POST /api/account/password sends at most 10 emails an hour, and then leaves the password as it was", async () => {
      const { id, client } = await createUser();
      await fillUp("email_send", 10, { ip: client.ip, userId: id });
      const saved = await everythingOf(id);
      const answer = await client.post("/api/account/password", { currentPassword: PASSWORD, newPassword: NEW_PASSWORD });
      refused(answer, 429, "rate_limited");
      expect(Number(answer.headers.get("retry-after"))).toBeGreaterThan(60);
      expect(await everythingOf(id)).toEqual(saved);
    });
  });
});
