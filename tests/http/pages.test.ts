import { randomUUID } from "node:crypto";
import { readdirSync } from "node:fs";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { events, sessions, users } from "@/db/schema";
import { db } from "@/lib/db";
import { addDays, localDate } from "@/lib/logic";
import { cleanUp, Client, createUser, type Answer, type TestUser } from "../support/app";
import { everythingOf, fillAccount, type Records } from "../support/records";

afterAll(cleanUp);

/**
 * Who sees which page, and what the server puts into it. Pages read the database themselves, so the tests of the API
 * say nothing about them.
 */

const SIGNED_IN = ["/dashboard", "/calendar", "/courses", "/courses/:courseId", "/activities", "/settings", "/welcome"];
const BEFORE_SIGN_IN = ["/login", "/signup", "/check-email", "/forgot-password", "/reset-password", "/verify-email"];
const PUBLIC = ["/", "/privacy"];
const TODAY = localDate(new Date(), "Asia/Dubai");

/** Where the visitor is sent. A page that already began its answer sends the way to the next one inside it. */
function sentTo({ status, headers, text }: Answer): string | null {
  if (status === 307) return headers.get("location");
  return /NEXT_REDIRECT;replace;([^;]+);/.exec(text)?.[1] ?? /http-equiv="refresh" content="\d+;url=([^"]+)"/.exec(text)?.[1] ?? null;
}

const open = (client: Client, path: string) => client.get(path);

/**
 * The same page the way a link inside the app opens it: the browser says which frame it has, and the server does not
 * run the layout, with its own check, a second time.
 */
async function follow(client: Client, path: string): Promise<Answer> {
  const here = path.startsWith("/dashboard") ? "settings" : "dashboard";
  const have = ["", { children: ["(app)", { children: [here, { children: ["__PAGE__", {}] }] }] }, null, null, 16];
  const headers = { rsc: "1", "next-router-state-tree": encodeURIComponent(JSON.stringify(have)), "next-url": `/${here}` };
  // Without the checksum of these headers in the address, Next.js answers with the address that has it.
  const first = await client.get(path, { headers });
  const location = first.headers.get("location");
  return location?.includes("_rsc=") ? client.get(location, { headers }) : first;
}

const WAYS = [
  ["in the address bar", open],
  ["from a link in the app", follow],
] as const;

it("every page has a line in this file", () => {
  const found = readdirSync("app", { recursive: true, encoding: "utf8" })
    .map((file) => file.replaceAll("\\", "/"))
    .filter((file) => /(^|\/)page\.[jt]sx?$/.test(file))
    .map((file) => `/${file.replace(/\([^)]*\)\//g, "").replace(/\/?page\.\w+$/, "").replace(/\[(\w+)\]/g, ":$1")}`);
  expect(found.toSorted()).toEqual([...SIGNED_IN, ...BEFORE_SIGN_IN, ...PUBLIC].toSorted());
});

describe.each(WAYS)("a page opened %s", (_, visit) => {
  let unverified: TestUser & { ids: Records };
  let fresh: TestUser & { ids: Records };
  beforeAll(async () => {
    const make = async (options: Parameters<typeof createUser>[0]) => {
      const user = await createUser(options);
      return { ...user, ids: await fillAccount(user.id, `own${user.username}`, TODAY) };
    };
    [unverified, fresh] = await Promise.all([make({ verified: false }), make({ onboarded: false })]);
  });
  const withId = (path: string, { ids }: { ids: Records }) => path.replace(":courseId", ids.courseId);
  /** The title of a course page is read apart from the page, so it already names the student's own course: "Grades, CODE | Notch". */
  const besidesTheTitle = ({ text }: Answer, { username }: TestUser) =>
    text.replace(new RegExp(`(Grades, )?own${username}( course)? \\|`, "g"), "");

  it.each(SIGNED_IN)("%s sends a visitor to sign in", async (path) => {
    const ended = await createUser();
    await db()
      .update(sessions)
      .set({ idleExpiresAt: new Date(Date.now() - 1000) })
      .where(eq(sessions.userId, ended.id));
    for (const client of [new Client(), ended.client]) {
      const answer = await visit(client, withId(path, fresh));
      expect(sentTo(answer)).toBe("/login");
      expect(answer.text).not.toContain(fresh.username);
      expect(answer.text).not.toContain(ended.username);
    }
  });

  it.each(SIGNED_IN)("%s sends a student with an unconfirmed email to confirm it, and shows no record", async (path) => {
    const answer = await visit(unverified.client, withId(path, unverified));
    expect(sentTo(answer)).toBe("/check-email");
    expect(besidesTheTitle(answer, unverified)).not.toContain(`own${unverified.username}`);
  });

  it.each(SIGNED_IN.filter((path) => path !== "/welcome"))("%s sends a student without a finished setup to it, and shows no record", async (path) => {
    const answer = await visit(fresh.client, withId(path, fresh));
    expect(sentTo(answer)).toBe("/welcome");
    expect(besidesTheTitle(answer, fresh)).not.toContain(`own${fresh.username}`);
  });

  it("/welcome shows only the student's own courses, and is over once the setup is finished", async () => {
    const answer = await visit(fresh.client, "/welcome");
    expect([answer.status, sentTo(answer)]).toEqual([200, null]);
    expect(answer.text).toContain(`own${fresh.username} course`);
    expect(answer.text).not.toContain(unverified.username);
    const done = await createUser();
    expect(sentTo(await visit(done.client, "/welcome"))).toBe("/dashboard");
  });
});

it("the pages before sign in send a signed-in student on", async () => {
  const [unverified, fresh, user] = await Promise.all([createUser({ verified: false }), createUser({ onboarded: false }), createUser()]);
  for (const path of ["/login", "/signup"]) {
    expect(sentTo(await open(new Client(), path))).toBeNull();
    expect(sentTo(await open(unverified.client, path))).toBe("/check-email");
    expect(sentTo(await open(fresh.client, path))).toBe("/welcome");
    expect(sentTo(await open(user.client, path))).toBe("/dashboard");
  }
  const waiting = await open(unverified.client, "/check-email");
  expect(sentTo(waiting)).toBeNull();
  expect(waiting.text).toContain(unverified.email);
  expect(sentTo(await open(user.client, "/check-email"))).toBe("/dashboard");
});

describe("another student's records", () => {
  let mine: TestUser & { ids: Records; mark: string };
  let other: TestUser & { ids: Records; mark: string };
  beforeAll(async () => {
    const make = async () => {
      const user = await createUser();
      const mark = `mark${user.username}`;
      return { ...user, mark, ids: await fillAccount(user.id, mark, TODAY) };
    };
    [mine, other] = await Promise.all([make(), make()]);
  });

  const range = () => `from=${addDays(TODAY, -5)}T00:00:00Z&to=${addDays(TODAY, 5)}T00:00:00Z`;
  const reads: [string, () => string][] = [
    ["GET /api/courses", () => "/api/courses"],
    ["GET /api/courses?archived=1", () => "/api/courses?archived=1"],
    ["GET /api/events", () => `/api/events?${range()}`],
    ["GET /api/notifications", () => "/api/notifications"],
    ["GET /api/activities", () => "/api/activities"],
    ["GET /api/search", () => "/api/search?q=course"],
    ["GET /api/calendar/export", () => "/api/calendar/export"],
    ["/dashboard", () => "/dashboard"],
    ["/calendar", () => "/calendar"],
    ["/courses", () => "/courses"],
    ["/courses?archived=1", () => "/courses?archived=1"],
    ["/activities", () => "/activities"],
  ];

  /** Marks and ids of `whose` that stand in the text. A mark is cut out of long lines by the calendar file. */
  const seen = (text: string, whose: typeof mine) =>
    [whose.mark, whose.username, ...Object.values(whose.ids)].filter((word) => text.replaceAll("\r\n ", "").includes(word));

  it.each(reads)("%s holds all of mine and nothing of theirs", async (_, path) => {
    const [a, b] = [await mine.client.get(path()), await other.client.get(path())];
    expect([a.status, b.status]).toEqual([200, 200]);
    expect(seen(a.text, other)).toEqual([]);
    expect(seen(b.text, mine)).toEqual([]);
    // Proof that this read would have shown it.
    expect(seen(a.text, mine)).toContain(mine.mark);
    expect(seen(b.text, other)).toContain(other.mark);
  });

  it("the calendar's classes, marks and events are my own", async () => {
    type Calendar = { events: { id: string; course: { id: string } }[]; classes: { meetingId: string; courseId: string; attendance: { id: string } | null }[] };
    const { data } = await mine.client.get<Calendar>(`/api/events?${range()}`);
    expect(data.events.map(({ id, course }) => [id, course.id])).toEqual([[mine.ids.eventId, mine.ids.courseId]]);
    expect(data.classes.length).toBeGreaterThan(0);
    expect(new Set(data.classes.flatMap(({ meetingId, courseId }) => [meetingId, courseId]))).toEqual(new Set([mine.ids.meetingId, mine.ids.courseId]));
    expect(data.classes.flatMap(({ attendance }) => (attendance ? [attendance.id] : []))).toEqual([mine.ids.recordId]);
  });

  it("/settings shows my own account", async () => {
    const { text } = await mine.client.get("/settings");
    expect(text).toContain(mine.email);
    expect(text).not.toContain(other.username);
  });

  const idsIn = ({ text }: Answer) => [...new Set(text.match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g))];

  it.each(WAYS)("their course page, opened %s, says the same as a course that does not exist", async (_, visit) => {
    const before = [await everythingOf(mine.id), await everythingOf(other.id)];
    for (const courseId of [other.ids.courseId, randomUUID()]) {
      const answer = await visit(mine.client, `/courses/${courseId}`);
      expect(answer.status).toBe(200);
      expect(answer.text).toContain("We could not find this course.");
      expect(answer.text).toContain("Page not found");
      expect(answer.text).not.toContain(other.mark);
      expect(answer.text).not.toContain(other.username);
      // The one in the address, which the visitor typed. Not a class time, a part or a score of that course.
      expect(idsIn(answer)).toEqual([courseId]);
    }
    const own = await visit(other.client, `/courses/${other.ids.courseId}`);
    expect(own.text).not.toContain("We could not find this course.");
    expect(own.text).toContain(`${other.mark} course`);
    expect([await everythingOf(mine.id), await everythingOf(other.id)]).toEqual(before);
  });

  it("every tab and panel of their course page stays shut", async () => {
    for (const query of ["tab=grades", "tab=attendance", "panel=course", `event=${other.ids.eventId}`, `part=${other.ids.componentId}`]) {
      const { text } = await mine.client.get(`/courses/${other.ids.courseId}?${query}`);
      expect(text).toContain("We could not find this course.");
      expect(text).not.toContain(other.mark);
    }
  });

  it("?event= with their event tells nothing: not the text, and not the month it is in", async () => {
    // Far from today, so that the month on the screen gives away whose event was found.
    const day = addDays(TODAY, 200);
    const month = day.slice(0, 7);
    const later = await createUser();
    const mark = `mark${later.username}`;
    const { eventId } = await fillAccount(later.id, mark, day);
    expect(await db().$count(events, eq(events.id, eventId))).toBe(1);

    for (const path of ["/calendar", "/dashboard"]) {
      for (const id of [eventId, randomUUID()]) {
        const { status, text } = await mine.client.get(`${path}?event=${id}`);
        expect(status).toBe(200);
        expect(text).not.toContain(mark);
        expect(text).not.toContain(month);
        if (path === "/calendar") expect(text).toContain(TODAY.slice(0, 7));
      }
    }
    const own = await later.client.get(`/calendar?event=${eventId}`);
    expect(own.text).toContain(`${mark} exam`);
    expect(own.text).toContain(month);
  });
});

it("a finished setup and a confirmed email count from the next page on", async () => {
  const user = await createUser({ verified: false, onboarded: false });
  expect(sentTo(await open(user.client, "/dashboard"))).toBe("/check-email");
  await db().update(users).set({ emailVerifiedAt: new Date() }).where(eq(users.id, user.id));
  expect(sentTo(await open(user.client, "/dashboard"))).toBe("/welcome");
  expect((await user.client.patch("/api/account", { onboarded: true })).status).toBe(200);
  expect(sentTo(await open(user.client, "/dashboard"))).toBeNull();
});
