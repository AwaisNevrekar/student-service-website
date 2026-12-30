import "server-only";
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "@/db/schema";
import { connectionTo } from "@/lib/db-connection";
import { env } from "@/lib/env";
import { log } from "@/lib/log";

export type Database = NodePgDatabase<typeof schema>;
export type Transaction = Parameters<Parameters<Database["transaction"]>[0]>[0];
/** Functions that may run inside a caller's transaction take one of these as their last argument. */
export type Executor = Database | Transaction;

// On globalThis so that hot reload in development does not open a new pool on every change.
const shared = globalThis as typeof globalThis & { appPool?: Pool };
let database: Database | undefined;

function pool(): Pool {
  if (!shared.appPool) {
    shared.appPool = new Pool({
      ...connectionTo(env().DATABASE_URL, env().DATABASE_CA),
      max: 5,
      idleTimeoutMillis: 10_000,
      // Also counts the wait for a free one. A database that went to sleep needs a few seconds to wake up.
      connectionTimeoutMillis: 10_000,
    });
    // An idle connection dropped by the server must not crash the process.
    shared.appPool.on("error", (error) => log.error("db_idle_connection_error", {}, error));
  }
  return shared.appPool;
}

/** The database. Connects on first use, so importing this file needs no environment. */
export function db(): Database {
  database ??= drizzle({ client: pool(), schema, casing: "snake_case" });
  return database;
}

/** For scripts and tests that must exit cleanly. */
export async function closeDb(): Promise<void> {
  const current = shared.appPool;
  shared.appPool = undefined;
  database = undefined;
  await current?.end();
}
