import { sql } from "drizzle-orm";
import { Client } from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { emailUsage } from "@/db/schema";
import { runMigrations } from "@/scripts/migrate";

/**
 * How many emails may leave, for a day and for a month. In a database of its own, because every test here needs the
 * counters for itself. The emails go to the local mail server.
 */

const DATABASE = "email_cap_checks";
const serverUrl = process.env.DATABASE_URL ?? "";
const ownUrl = Object.assign(new URL(serverUrl), { pathname: `/${DATABASE}` }).href;
const PLENTY = 1_000;

type Purpose = "account" | "signup";
type Modules = Awaited<ReturnType<typeof load>>;
let m: Modules;

/** The real code with these caps. It reads its environment once, so other caps need a fresh copy. */
async function load(caps: { day?: number; month?: number }, more: Record<string, string> = {}) {
  vi.unstubAllEnvs();
  const { day = PLENTY, month = PLENTY } = caps;
  const environment = { DATABASE_URL: ownUrl, EMAIL_DAILY_CAP: String(day), EMAIL_MONTHLY_CAP: String(month), ...more };
  for (const [name, value] of Object.entries(environment)) vi.stubEnv(name, value);
  vi.resetModules();
  const [database, cap, transport] = await Promise.all([import("@/lib/db"), import("@/lib/email/cap"), import("@/lib/email/transport")]);
  return { ...database, ...cap, ...transport };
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
  m = await load({});
});
afterAll(async () => {
  await m?.closeDb();
  vi.unstubAllEnvs();
  await admin(`drop database if exists ${DATABASE} with (force)`);
});
beforeEach(async () => {
  await m.db().delete(emailUsage);
});

const mail = { to: "student@example.com", subject: "Hello", html: "<p>Hi</p>", text: "Hi" };
/** The mail server refuses this one. */
const empty = { ...mail, html: "", text: "" };
/** How many of these, all at once, are sent. */
const sent = async (count: number, purpose: Purpose) =>
  (await Promise.all(Array.from({ length: count }, () => m.sendEmail(mail, purpose)))).filter((result) => result === "sent").length;
const room = async () => ({ signup: await m.hasEmailRoom("signup"), account: await m.hasEmailRoom("account") });
const used = async () => (await m.db().select().from(emailUsage)).map(({ sent, daySent }) => ({ month: sent, day: daySent }));
const today = async () => (await m.db().execute<{ day: string }>(sql`select (now() at time zone 'utc')::date::text as day`)).rows[0]!.day;
/** As if the last email had been sent that many days ago. */
const daysAgo = (days: number) => m.db().update(emailUsage).set({ day: sql`${emailUsage.day} - ${days}::int` });

describe.each(["day", "month"] as const)("the cap for a %s", (limit) => {
  it("holds under parallel calls, and keeps the last 10% for confirmed students", async () => {
    m = await load({ [limit]: 20 });
    expect(await room()).toEqual({ signup: true, account: true });
    expect(await sent(50, "signup")).toBe(18);
    expect(await room()).toEqual({ signup: false, account: true });
    expect(await sent(50, "account")).toBe(2);
    expect(await room()).toEqual({ signup: false, account: false });
    expect(await used()).toEqual([{ month: 20, day: 20 }]);
  });

  it("stops new addresses at 90%, whoever used it", async () => {
    m = await load({ [limit]: 20 });
    expect(await sent(17, "account")).toBe(17);
    expect(await sent(5, "signup")).toBe(1);
    expect(await sent(5, "account")).toBe(2);
  });

  it("of 0 sends nothing", async () => {
    m = await load({ [limit]: 0 });
    expect(await room()).toEqual({ signup: false, account: false });
    expect(await sent(2, "account")).toBe(0);
    expect(await used()).toEqual([]);
  });
});

describe("a new day", () => {
  it("starts at zero, and the month goes on", async () => {
    m = await load({ day: 5, month: 12 });
    expect(await sent(9, "account")).toBe(5);
    await daysAgo(1);
    expect(await room()).toEqual({ signup: true, account: true });
    expect(await sent(9, "account")).toBe(5);
    expect(await used()).toEqual([{ month: 10, day: 5 }]);
    expect((await m.db().select().from(emailUsage))[0]?.day).toBe(await today());
    // The month has 2 left.
    await daysAgo(3);
    expect(await sent(9, "account")).toBe(2);
  });

  it("does not start again for a call from just before midnight that arrives late", async () => {
    m = await load({ day: 5 });
    await sent(3, "account");
    await daysAgo(-1);
    const [{ day } = { day: "" }] = await m.db().select().from(emailUsage);
    expect(await sent(9, "account")).toBe(2);
    expect(await m.db().select().from(emailUsage)).toMatchObject([{ day, daySent: 5, sent: 5 }]);
    expect(await room()).toEqual({ signup: false, account: false });
  });
});

it("a new month starts at zero", async () => {
  m = await load({ month: 5 });
  await sent(5, "account");
  await m.db().update(emailUsage).set({ month: "2020-01", day: "2020-01-31" });
  expect(await sent(9, "account")).toBe(5);
  expect(await used()).toEqual([{ month: 5, day: 5 }, { month: 5, day: 5 }]);
});

describe("an email that the provider refused", () => {
  it("does not count, for either purpose", async () => {
    m = await load({ day: 5 });
    await sent(2, "account");
    for (const purpose of ["account", "signup"] as const) expect(await m.sendEmail(empty, purpose)).toBe("failed");
    expect(await used()).toEqual([{ month: 2, day: 2 }]);
  });

  it("is given back to the day it was taken from, also when a new day has begun", async () => {
    m = await load({});
    const [early, late] = [await m.reserveEmail("account"), await m.reserveEmail("account")];
    await m.releaseEmail(late!);
    expect(await used()).toEqual([{ month: 1, day: 1 }]);
    // The next day, with 3 emails of its own.
    await daysAgo(-1);
    await m.db().update(emailUsage).set({ sent: 4, daySent: 3 });
    await m.releaseEmail(early!);
    expect(await used()).toEqual([{ month: 3, day: 3 }]);
  });

  it("is given back to the month it was taken from, also when a new month has begun", async () => {
    m = await load({});
    const reservation = await m.reserveEmail("account");
    await m.db().insert(emailUsage).values({ month: "2999-01", sent: 7, day: "2999-01-01", daySent: 7 });
    await m.releaseEmail(reservation!);
    const rows = async () =>
      (await m.db().select().from(emailUsage).orderBy(emailUsage.month)).map(({ month, sent, daySent }) => [month === "2999-01", sent, daySent]);
    expect(await rows()).toEqual([[false, 0, 0], [true, 7, 7]]);
    // Never below zero.
    await m.releaseEmail(reservation!);
    expect(await rows()).toEqual([[false, 0, 0], [true, 7, 7]]);
  });
});

it("an email that may have been sent stays counted", async () => {
  m = await load({}, { RESEND_API_URL: "http://127.0.0.1:1" });
  expect(await m.sendEmail(mail, "account")).toBe("failed");
  expect(await used()).toEqual([{ month: 1, day: 1 }]);
});

it("logs 50% and 100% of both caps, once each", async () => {
  m = await load({ day: 10, month: 20 });
  const lines = vi.spyOn(process.stderr, "write").mockReturnValue(true);
  try {
    const warnings = async () => {
      await sent(15, "account");
      const written = lines.mock.calls.splice(0).map(([line]) => JSON.parse(String(line)) as Record<string, unknown>);
      return written
        .filter(({ event }) => event === "mail_cap_warning")
        .map(({ level, limit, percent, used, max }) => [level, limit, percent, used, max].join(" "))
        .toSorted();
    };
    expect(await warnings()).toEqual(["error day 100 10 10", "error day 50 5 10", "error month 50 10 20"]);
    await daysAgo(1);
    expect(await warnings()).toEqual(["error day 100 10 10", "error day 50 5 10", "error month 100 20 20"]);
  } finally {
    lines.mockRestore();
  }
});
