import "server-only";
import { sql, type SQL } from "drizzle-orm";
import { db } from "@/lib/db";
import { deleteUnconfirmedAccounts } from "./account";

/** Rows per table and run. The next run, 10 minutes later, goes on. */
const BATCH = 5_000;

export interface CleanUp {
  accounts: number;
  sessions: number;
  links: number;
  notifications: number;
}

/**
 * Deletes what nobody needs any more, CONTRACT section 8. It is not limited to one student: only the
 * scheduled job calls it. A row that something else holds right now is left for the next run.
 */
export async function cleanUp(): Promise<CleanUp> {
  return {
    accounts: await deleteUnconfirmedAccounts(),
    sessions: await remove(sql`sessions`, sql`least(idle_expires_at, absolute_expires_at) <= now()`),
    links: await remove(sql`auth_tokens`, sql`expires_at <= now() - interval '1 day'`),
    notifications: await remove(sql`notifications`, sql`created_at <= now() - interval '90 days'`),
  };
}

async function remove(table: SQL, isOld: SQL): Promise<number> {
  const { rowCount } = await db().execute(sql`
    delete from ${table} where id in (
      select id from ${table} where ${isOld} limit ${BATCH} for update skip locked
    )`);
  return rowCount ?? 0;
}
