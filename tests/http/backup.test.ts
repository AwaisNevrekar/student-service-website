import { randomBytes } from "node:crypto";
import { mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { Client as Postgres } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { backUp, deleteOldBackups, restore, type Target } from "../../scripts/backup";
import { runMigrations } from "../../scripts/migrate";
import { cleanUp, createUser } from "../support/app";
import { fillAccount } from "../support/records";

/** The backup command against a real Postgres: one database is saved, others are filled from the file. */

const key = randomBytes(32).toString("base64url");
const address = process.env.DATABASE_URL ?? "";
const source: Target = { address, key };
const made: string[] = [];
let folder: string;
let file: string;
let userId: string;

async function inDatabase<T>(where: string, work: (client: Postgres) => Promise<T>): Promise<T> {
  const client = new Postgres({ connectionString: where });
  await client.connect();
  try {
    return await work(client);
  } finally {
    await client.end();
  }
}

/** A new database with every table and no rows. */
async function emptyDatabase(): Promise<Target> {
  const name = `restore_${randomBytes(5).toString("hex")}`;
  await inDatabase(address, (client) => client.query(`create database ${name}`));
  made.push(name);
  const url = new URL(address);
  url.pathname = `/${name}`;
  await runMigrations(url.href);
  return { address: url.href, key };
}

/** Every saved row of one student, as Postgres writes it. */
const rowsOf = (where: string) =>
  inDatabase(where, async (client) => {
    const { rows: tables } = await client.query<{ name: string }>(
      "select table_name as name from information_schema.columns where table_schema = 'public' and column_name = 'user_id' order by 1",
    );
    const all: Record<string, string[]> = {};
    for (const { name } of tables) {
      const { rows } = await client.query<{ row: string }>(`select to_jsonb(t)::text as row from ${name} t where user_id = $1 order by 1`, [userId]);
      all[name] = rows.map(({ row }) => row);
    }
    const { rows } = await client.query<{ row: string }>("select to_jsonb(t)::text as row from users t where id = $1", [userId]);
    return { ...all, users: rows.map(({ row }) => row) } as Record<string, string[]>;
  });

beforeAll(async () => {
  folder = await mkdtemp(path.join(tmpdir(), "backup-"));
  const user = await createUser();
  userId = user.id;
  await fillAccount(userId, `bkp${user.username}`);
  ({ file } = await backUp(source, folder));
});

afterAll(async () => {
  await inDatabase(address, async (client) => {
    for (const name of made) await client.query(`drop database if exists ${name} with (force)`);
  });
  await rm(folder, { recursive: true, force: true });
  await cleanUp();
});

describe("backup", () => {
  it("brings back every row exactly, and no session or link", async () => {
    const before = await rowsOf(address);
    const target = await emptyDatabase();
    await restore(target, file);
    const after = await rowsOf(target.address);

    expect(before.sessions).not.toEqual([]);
    expect(after).toEqual({ ...before, sessions: [], auth_tokens: [] });
    expect(Object.keys(after)).toEqual(expect.arrayContaining(["users", "courses", "events", "event_reminders", "grade_scores", "activities"]));
    for (const name of ["users", "courses", "events", "event_reminders", "grade_scores", "activities"]) expect(after[name], name).not.toEqual([]);

    // A second time the database is not empty any more.
    await expect(restore(target, file)).rejects.toThrow("not empty");
    expect(await rowsOf(target.address)).toEqual(after);
  });

  it("shows nothing without the key", async () => {
    const bytes = await readFile(file);
    const { username } = JSON.parse((await rowsOf(address)).users?.[0] ?? "{}") as { username: string };
    expect(username).toBeTruthy();
    expect(bytes.includes(username)).toBe(false);
    const target = await emptyDatabase();
    await expect(restore({ ...target, key: randomBytes(32).toString("base64url") }, file)).rejects.toThrow("the key is wrong");
    await expect(restore({ ...target, key: "short" }, file)).rejects.toThrow("at least 32");
  });

  it("leaves the database empty when the file was changed or cut off", async () => {
    const target = await emptyDatabase();
    const whole = await readFile(file);
    const changed = Buffer.from(whole);
    changed[whole.length - 5]! ^= 1;
    const inside = Buffer.from(whole);
    inside[Math.floor(whole.length / 2)]! ^= 1;
    for (const bytes of [changed, inside, whole.subarray(0, whole.length - 40), whole.subarray(0, 20), Buffer.from("something else, long enough to be looked at")]) {
      const broken = path.join(folder, `${randomBytes(4).toString("hex")}.bad`);
      await writeFile(broken, bytes);
      await expect(restore(target, broken)).rejects.toThrow(/cannot be read|not a backup/);
    }
    expect((await rowsOf(target.address)).users).toEqual([]);
    expect(await inDatabase(target.address, async (client) => (await client.query("select 1 from users")).rowCount)).toBe(0);
  });

  it("refuses a database with other migrations", async () => {
    const target = await emptyDatabase();
    await inDatabase(target.address, (client) => client.query("delete from drizzle.__drizzle_migrations where id = (select max(id) from drizzle.__drizzle_migrations)"));
    await expect(restore(target, file)).rejects.toThrow("same migrations");
  });

  it("fails for a role that may not see every row, instead of saving an empty file", async () => {
    const role = `reader_${randomBytes(5).toString("hex")}`;
    const target = await emptyDatabase();
    await inDatabase(target.address, async (client) => {
      await client.query(`create role ${role} login password 'only-for-this-test'`);
      await client.query(`grant usage on schema public, drizzle to ${role}`);
      await client.query(`grant select on all tables in schema public, drizzle to ${role}`);
    });
    try {
      const url = new URL(target.address);
      url.username = role;
      url.password = "only-for-this-test";
      const before = await readdir(folder);
      await expect(backUp({ address: url.href, key }, folder, new Date(0))).rejects.toThrow("row-level security");
      expect(await readdir(folder)).toEqual(before);
    } finally {
      await inDatabase(target.address, async (client) => {
        await client.query(`drop owned by ${role}`);
        await client.query(`drop role ${role}`);
      });
    }
  });

  it("deletes its own backups after 30 days, and nothing else", async () => {
    const place = await mkdtemp(path.join(folder, "old-"));
    const names = [
      "duestamp-2027-01-01T00-00-00Z.backup",
      "duestamp-2027-01-02T00-00-00Z.backup",
      "duestamp-2020-01-01.backup",
      "photo.jpg",
      "copy of duestamp-2020-01-01T00-00-00Z.backup",
    ];
    for (const name of names) await writeFile(path.join(place, name), "");
    expect(await deleteOldBackups(place, new Date("2027-01-31T12:00:00Z"))).toEqual([names[0]]);
    expect((await readdir(place)).toSorted()).toEqual(names.slice(1).toSorted());
  });
});
