import { randomBytes } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { Client } from "pg";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import * as t from "@/db/schema";
import { runMigrations } from "@/scripts/migrate";

/**
 * Row level security, as it is at a hosted database: the app owns the tables but is no superuser, and there are other
 * roles with every right on every table. The local Postgres runs as a superuser, whom no rule stops, so this file makes
 * its own two roles, and a database that belongs to the first.
 */

const tag = randomBytes(5).toString("hex");
const DATABASE = `row_security_${tag}`;
const [OWNER, OUTSIDER] = [`owner_${tag}`, `outsider_${tag}`];
const PASSWORD = randomBytes(12).toString("hex");
const serverUrl = process.env.DATABASE_URL ?? "";
const urlFor = (username: string) => Object.assign(new URL(serverUrl), { username, password: PASSWORD, pathname: `/${DATABASE}` }).href;

type Modules = Awaited<ReturnType<typeof load>>;
let m: Modules;
let outsider: Client;
let userId: string;
let tables: string[];

async function load() {
  vi.stubEnv("DATABASE_URL", urlFor(OWNER));
  vi.resetModules();
  const [database, session, tokens, events, reminders, cleanup, cap, records] = await Promise.all([
    import("@/lib/db"),
    import("@/lib/auth/session"),
    import("@/lib/auth/tokens"),
    import("@/lib/data/events"),
    import("@/lib/reminders/run"),
    import("@/lib/data/cleanup"),
    import("@/lib/email/cap"),
    import("../support/records"),
  ]);
  return { ...database, ...session, ...tokens, ...events, ...reminders, ...cleanup, ...cap, ...records };
}

async function admin(...statements: string[]): Promise<void> {
  const client = new Client({ connectionString: serverUrl });
  await client.connect();
  try {
    for (const statement of statements) await client.query(statement);
  } finally {
    await client.end();
  }
}

/** How many rows of each table a role gets to see. */
async function rowsSeen(run: (statement: string) => Promise<{ rows: unknown[] }>): Promise<Record<string, number>> {
  const seen: Record<string, number> = {};
  for (const table of tables) seen[table] = (await run(`select 1 from "${table}"`)).rows.length;
  return seen;
}
const seenByOwner = () => rowsSeen((statement) => m.db().execute(sql.raw(statement)));

beforeAll(async () => {
  await admin(
    `create role ${OWNER} login password '${PASSWORD}'`,
    `create role ${OUTSIDER} login password '${PASSWORD}'`,
    `create database ${DATABASE} owner ${OWNER}`,
  );
  await runMigrations(urlFor(OWNER));
  m = await load();
  await m.db().execute(sql.raw(`grant all on schema public to ${OUTSIDER}`));
  await m.db().execute(sql.raw(`grant all on all tables in schema public to ${OUTSIDER}`));
  outsider = new Client({ connectionString: urlFor(OUTSIDER) });
  await outsider.connect();

  // One row or more in every table, all written by the owner.
  const person = { username: "sara", usernameKey: "sara", email: "sara@example.com", emailKey: "sara@example.com" };
  const [user] = await m.db().insert(t.users).values({ ...person, passwordHash: "x", emailVerifiedAt: new Date() }).returning();
  userId = user!.id;
  await m.fillAccount(userId, "mine");
  await m.createSession(userId);
  await m.issueToken(userId, "verify_email");
  await m.reserveEmail("account");
  const found = await m.db().execute<{ name: string }>(sql`select tablename as name from pg_tables where schemaname = 'public' order by 1`);
  tables = found.rows.map(({ name }) => name);
});

afterAll(async () => {
  await outsider?.end();
  await m?.closeDb();
  vi.unstubAllEnvs();
  await admin(
    `drop database if exists ${DATABASE} with (force)`,
    `drop role if exists ${OUTSIDER}`,
    `drop role if exists ${OWNER}`,
  );
});

it("is on for every table, with no policy", async () => {
  expect(tables).toHaveLength(13);
  const { rows } = await m.db().execute<{ name: string; on: boolean; forced: boolean }>(sql`
    select relname as name, relrowsecurity as on, relforcerowsecurity as forced
    from pg_class where relnamespace = 'public'::regnamespace and relkind in ('r', 'p') order by 1`);
  expect(rows).toEqual(tables.map((name) => ({ name, on: true, forced: false })));
  expect((await m.db().execute(sql`select 1 from pg_policies`)).rows).toEqual([]);
});

it("does not stop the owner, who is no superuser", async () => {
  const { rows } = await m.db().execute(sql`select rolname, rolsuper, rolbypassrls from pg_roles where rolname = current_user`);
  expect(rows).toEqual([{ rolname: OWNER, rolsuper: false, rolbypassrls: false }]);
  expect(Object.values(await seenByOwner()).every((count) => count > 0)).toBe(true);

  // Reading, writing and locking, through the code of the app.
  const startsAt = new Date(Date.now() + 86_400_000);
  const event = await m.createEvent(userId, { type: "exam", title: "Final", startsAt, reminderOffsets: [60] });
  expect((await m.updateEvent(userId, event.id, { title: "Final exam" }))?.title).toBe("Final exam");
  await m.db().update(t.eventReminders).set({ remindAt: sql`now() - interval '1 minute'` }).where(eq(t.eventReminders.eventId, event.id));
  expect(await m.runReminders()).toEqual({ notified: 1, missed: 0, finished: true });
  expect(await m.deleteEvent(userId, event.id)).toBe(true);
  expect(await m.cleanUp()).toEqual({ accounts: 0, sessions: 0, links: 0, notifications: 0 });
});

it("hides every row from another role with every right, and lets it change none", async () => {
  const before = await seenByOwner();
  expect(await rowsSeen((statement) => outsider.query(statement))).toEqual(Object.fromEntries(tables.map((table) => [table, 0])));
  for (const table of tables) {
    // Its rights are complete: the refusal comes from the rule about rows, and not from a missing grant.
    await expect(outsider.query(`insert into "${table}" default values`), table).rejects.toThrow(/row-level security policy/);
    expect((await outsider.query(`delete from "${table}"`)).rowCount, table).toBe(0);
  }
  expect((await outsider.query(`update users set password_hash = 'stolen'`)).rowCount).toBe(0);
  expect(await seenByOwner()).toEqual(before);
});
