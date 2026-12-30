import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { Client } from "pg";
import { connectionTo } from "../lib/db-connection";

const root = path.resolve(import.meta.dirname, "..");
/** Any fixed number: two deploys running at once wait for each other on this lock. */
const LOCK = 7_204_113;

/** Applies every migration that has not run yet. Safe to run again. */
export async function runMigrations(address: string, ca?: string): Promise<void> {
  const client = new Client(connectionTo(address, ca));
  await client.connect();
  try {
    await client.query("select pg_advisory_lock($1)", [LOCK]);
    await migrate(drizzle({ client }), { migrationsFolder: path.join(root, "db", "migrations") });
  } finally {
    await client.end();
  }
}

if (path.relative(fileURLToPath(import.meta.url), path.resolve(process.argv[1] ?? "")) === "") {
  // `npm run live:migrate` is for the students' database, see docs/DEPLOYMENT.md.
  const live = process.argv[2] === "live";
  const envFile = path.join(root, live ? ".env.live" : ".env.local");
  if (!process.env.DATABASE_URL && existsSync(envFile)) process.loadEnvFile(envFile);
  const url = process.env.DATABASE_URL;
  if (!url) {
    console.error(`DATABASE_URL is not set. ${live ? "Put it into .env.live." : "For local work, start `npm run services` first."}`);
    process.exit(1);
  }
  console.log(`Database: ${new URL(url).host}`);
  await runMigrations(url, process.env.DATABASE_CA?.replaceAll("\\n", "\n"));
  console.log("Migrations are up to date.");
}
