import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, readdir, rm } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Client } from "pg";
import { connectionTo } from "../lib/db-connection";
import { readBackup, writeBackup } from "./backup-file";

/**
 * `npm run backup` writes everything the students saved into one encrypted file on this computer, reads it back
 * to be sure, then deletes backups older than 30 days, as the privacy page promises.
 * `npm run restore -- <file>` puts one into an empty database. See docs/DEPLOYMENT.md, "Backups".
 */

const root = path.resolve(import.meta.dirname, "..");
const KEEP_DAYS = 30;
const DAY = 24 * 60 * 60_000;
const NAME = /^duestamp-(\d{4}-\d{2}-\d{2})T(\d{2})-(\d{2})-(\d{2})Z\.backup$/;
/** Nobody needs these again: after a restore everyone signs in anew, and old links do not work. */
const LEFT_OUT = new Set(["sessions", "auth_tokens"]);
const ROWS_AT_ONCE = 500;

interface Head {
  version: 1;
  /** Which migrations the database had. A restore needs the same. */
  schema: string;
  /** Parents before their children. */
  tables: { name: string; rows: number }[];
}

export interface Target {
  address: string;
  ca?: string;
  /** BACKUP_KEY. */
  key: string;
}

const quoted = (name: string): string => `"${name.replaceAll('"', '""')}"`;

async function connect({ address, ca }: Target): Promise<Client> {
  const client = new Client(connectionTo(address, ca));
  await client.connect();
  return client;
}

/** Parents before children, so that every row finds the one it points at. */
async function tablesInOrder(client: Client): Promise<string[]> {
  const { rows } = await client.query<{ name: string; parents: string[] }>(`
    select c.relname as name,
      array(select distinct p.relname::text from pg_constraint k join pg_class p on p.oid = k.confrelid
            where k.conrelid = c.oid and k.contype = 'f' and k.confrelid <> c.oid) as parents
    from pg_class c
    where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p')
    order by c.relname`);
  const waiting = new Map(rows.map(({ name, parents }) => [name, parents]));
  const ordered: string[] = [];
  while (waiting.size > 0) {
    const ready = [...waiting].filter(([, parents]) => parents.every((parent) => ordered.includes(parent)));
    if (ready.length === 0) throw new Error("The tables point at each other in a circle.");
    for (const [name] of ready) {
      ordered.push(name);
      waiting.delete(name);
    }
  }
  return ordered.filter((name) => !LEFT_OUT.has(name));
}

async function schemaOf(client: Client): Promise<string> {
  const { rows } = await client.query<{ hash: string }>("select hash from drizzle.__drizzle_migrations order by id");
  return createHash("sha256").update(rows.map(({ hash }) => hash).join("\n")).digest("hex");
}

async function* contents(client: Client): AsyncGenerator<string> {
  const names = await tablesInOrder(client);
  const tables: Head["tables"] = [];
  for (const name of names) {
    const { rows } = await client.query<{ total: string }>(`select count(*) as total from ${quoted(name)}`);
    tables.push({ name, rows: Number(rows[0]?.total) });
  }
  yield JSON.stringify({ version: 1, schema: await schemaOf(client), tables } satisfies Head);
  for (const { name } of tables) {
    // Postgres writes the JSON itself: a round trip through JavaScript would cut off microseconds and long numbers.
    await client.query(`declare rows no scroll cursor for select to_jsonb(t)::text as line from ${quoted(name)} t`);
    for (;;) {
      const { rows } = await client.query<{ line: string }>(`fetch ${ROWS_AT_ONCE} from rows`);
      if (rows.length === 0) break;
      for (const { line } of rows) yield line;
    }
    await client.query("close rows");
  }
}

/** Reads a whole backup. `take` gets the rows of one table at a time. Throws when anything is missing. */
async function read(file: string, key: string, take: (table: string, lines: string[]) => Promise<void>, start?: (head: Head) => Promise<void>) {
  const lines = readBackup(file, key);
  const first = await lines.next();
  if (first.done) throw new Error("The backup is empty.");
  const head = JSON.parse(first.value) as Head;
  await start?.(head);
  for (const { name, rows } of head.tables) {
    let left = rows;
    while (left > 0) {
      const some: string[] = [];
      while (some.length < Math.min(left, ROWS_AT_ONCE)) {
        const next = await lines.next();
        if (next.done) throw new Error("The backup ends too early.");
        some.push(next.value);
      }
      await take(name, some);
      left -= some.length;
    }
  }
  // Asking for one more line is what checks the seal at the end of the file.
  if (!(await lines.next()).done) throw new Error("The backup holds more than it says.");
  return head;
}

/** Writes a new backup into `folder` and returns its path and what is in it. */
export async function backUp(target: Target, folder: string, now = new Date()): Promise<{ file: string; tables: Head["tables"] }> {
  await mkdir(folder, { recursive: true });
  const file = path.join(folder, `duestamp-${now.toISOString().slice(0, 19).replaceAll(":", "-")}Z.backup`);
  const client = await connect(target);
  try {
    // One moment for all tables, whatever students save meanwhile.
    await client.query("begin transaction isolation level repeatable read read only");
    // With a role that may not see every row this fails, instead of writing a backup with rows missing.
    await client.query("set local row_security = off");
    await writeBackup(file, target.key, contents(client));
    await client.query("commit");
  } finally {
    await client.end();
  }
  const { tables } = await read(file, target.key, async () => undefined);
  return { file, tables };
}

/** Deletes our own backups that are older than 30 days. Any other file in the folder stays. */
export async function deleteOldBackups(folder: string, now = new Date()): Promise<string[]> {
  const old = (await readdir(folder)).filter((name) => {
    const [, day, hour, minute, second] = NAME.exec(name) ?? [];
    return day !== undefined && now.getTime() - Date.parse(`${day}T${hour}:${minute}:${second}Z`) > KEEP_DAYS * DAY;
  });
  for (const name of old) await rm(path.join(folder, name));
  return old;
}

/** Puts a backup into a database that has the same migrations and no accounts. All of it or nothing. */
export async function restore(target: Target, file: string): Promise<Head["tables"]> {
  const client = await connect(target);
  try {
    await client.query("begin");
    const head = await read(
      file,
      target.key,
      async (table, lines) => {
        await client.query(`insert into ${quoted(table)} select * from jsonb_populate_recordset(null::${quoted(table)}, $1::jsonb)`, [
          `[${lines.join(",")}]`,
        ]);
      },
      async ({ version, schema, tables }) => {
        if (version !== 1) throw new Error("This backup was made by a newer version.");
        if (schema !== (await schemaOf(client))) {
          throw new Error("The database and the backup do not have the same migrations. Use the version of the project that made the backup.");
        }
        for (const { name } of tables) {
          const { rowCount } = await client.query(`select 1 from ${quoted(name)} limit 1`);
          if (rowCount) throw new Error(`The database is not empty: ${name} has rows. Restore into a new one.`);
        }
      },
    );
    await client.query("commit");
    return head.tables;
  } catch (error) {
    await client.query("rollback").catch(() => undefined);
    throw error;
  } finally {
    await client.end();
  }
}

const list = (tables: Head["tables"]): string => tables.map(({ name, rows }) => `  ${name}: ${rows}`).join("\n");

async function main(command: string | undefined, file: string | undefined): Promise<void> {
  const envFile = path.join(root, ".env.live");
  if (existsSync(envFile)) process.loadEnvFile(envFile);
  const { DATABASE_URL: address, DATABASE_CA, BACKUP_KEY: key, BACKUP_FOLDER } = process.env;
  if (!address || !key) throw new Error("DATABASE_URL and BACKUP_KEY are not set. Put them into .env.live, see docs/DEPLOYMENT.md.");
  const target = { address, ca: DATABASE_CA?.replaceAll("\\n", "\n"), key };
  // Without the password, so that it is clear which database this is about.
  console.log(`Database: ${new URL(address).host}`);

  if (command === "restore") {
    if (!file) throw new Error("Say which file: npm run restore -- backups/<name>.backup");
    console.log(`Restored:\n${list(await restore(target, path.resolve(file)))}`);
    return;
  }
  const folder = path.resolve(root, BACKUP_FOLDER ?? "backups");
  const made = await backUp(target, folder);
  console.log(`Saved and checked: ${made.file}\n${list(made.tables)}`);
  const old = await deleteOldBackups(folder);
  if (old.length > 0) console.log(`Deleted, older than ${KEEP_DAYS} days: ${old.join(", ")}`);
}

if (path.relative(fileURLToPath(import.meta.url), path.resolve(process.argv[1] ?? "")) === "") {
  await main(process.argv[2], process.argv[3]).catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
}
