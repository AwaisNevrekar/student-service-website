import { execFile, type ChildProcess } from "node:child_process";
import { randomBytes } from "node:crypto";
import { once } from "node:events";
import { appendFileSync, existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { createConnection } from "node:net";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseEnv, promisify } from "node:util";
import EmbeddedPostgres from "embedded-postgres";
import { close } from "./dev-http";
import { startMail } from "./dev-mail";
import { startPasswords } from "./dev-passwords";
import { startRedis } from "./dev-redis";
import { runMigrations } from "./migrate";

/**
 * `npm run services`: a real Postgres, an Upstash-compatible Redis, a Resend-compatible mail server and a
 * short list of leaked passwords, for local work. `--test` uses other ports and its own data, emptied at every
 * start. Everything listens on 127.0.0.1 and lives in .dev/. Tests call startTestServices() directly.
 */

const root = path.resolve(import.meta.dirname, "..");
const DATABASE = "app";
const USER = "app";

const PORTS = {
  dev: { app: 3000, postgres: 54329, redis: 8079, mail: 8025, passwords: 8026 },
  test: { app: 3100, postgres: 54339, redis: 8089, mail: 8035, passwords: 8036 },
} as const;

export type Mode = keyof typeof PORTS;

export interface Services {
  /** Every variable the app needs, pointing at these services. */
  env: Record<string, string>;
  mailUrl: string;
  stop: () => Promise<void>;
}

/** Written once per data folder, because Postgres keeps the password it was created with. */
interface Secrets {
  postgres: string;
  redis: string;
  mail: string;
  csrf: string;
  cron: string;
}

const secret = () => randomBytes(32).toString("base64url");

function loadSecrets(folder: string, mode: Mode): Secrets {
  const file = path.join(folder, "secrets.json");
  if (existsSync(file)) return JSON.parse(readFileSync(file, "utf8")) as Secrets;
  const secrets = { postgres: secret(), redis: secret(), mail: secret(), csrf: secret(), cron: secret() };
  // .dev/ was deleted but .env.local was kept: build the new services around the values it already has.
  const envFile = path.join(root, ".env.local");
  if (mode === "dev" && existsSync(envFile)) {
    const values = parseEnv(readFileSync(envFile, "utf8"));
    const url = values.DATABASE_URL;
    if (url && URL.canParse(url) && new URL(url).port === String(PORTS.dev.postgres)) {
      secrets.postgres = decodeURIComponent(new URL(url).password) || secrets.postgres;
      secrets.redis = values.UPSTASH_REDIS_REST_TOKEN || secrets.redis;
      secrets.mail = values.RESEND_API_KEY || secrets.mail;
    }
  }
  writeFileSync(file, JSON.stringify(secrets, null, 2), { mode: 0o600 });
  return secrets;
}

function buildEnv(mode: Mode, secrets: Secrets): Record<string, string> {
  const ports = PORTS[mode];
  return {
    APP_ORIGIN: `http://localhost:${ports.app}`,
    DATABASE_URL: `postgres://${USER}:${secrets.postgres}@127.0.0.1:${ports.postgres}/${DATABASE}`,
    UPSTASH_REDIS_REST_URL: `http://127.0.0.1:${ports.redis}`,
    UPSTASH_REDIS_REST_TOKEN: secrets.redis,
    RESEND_API_KEY: secrets.mail,
    RESEND_API_URL: `http://127.0.0.1:${ports.mail}`,
    EMAIL_FROM: "Local mail <mail@localhost>",
    EMAIL_MONTHLY_CAP: "3000",
    // Nothing is really sent, and one test run alone sends more than the 100 a day of the default.
    EMAIL_DAILY_CAP: "3000",
    PWNED_PASSWORDS_URL: `http://127.0.0.1:${ports.passwords}`,
    CSRF_SECRET: secrets.csrf,
    CRON_SECRET: secrets.cron,
  };
}

const isPortOpen = (port: number): Promise<boolean> =>
  new Promise((resolve) => {
    const socket = createConnection({ port, host: "127.0.0.1" });
    socket.once("connect", () => {
      socket.destroy();
      resolve(true);
    });
    socket.once("error", () => resolve(false));
  });

/**
 * Asks Postgres to shut down properly and waits for it. Killing it, as embedded-postgres does on
 * Windows, would mean crash recovery at the next start.
 */
async function stopPostgres(server: ChildProcess, dataFolder: string): Promise<void> {
  if (server.exitCode !== null || server.signalCode !== null) return;
  const exited = once(server, "exit", { signal: AbortSignal.timeout(20_000) });
  if (process.platform === "win32") {
    // Ctrl+C reaches Postgres too, so it may already be stopping. Only the exit below counts.
    await pgCtlStop(dataFolder).catch(() => undefined);
  } else {
    server.kill("SIGINT");
  }
  await exited;
}

async function pgCtlStop(dataFolder: string): Promise<void> {
  const name: string = `@embedded-postgres/${process.platform === "win32" ? "windows" : process.platform}-${process.arch}`;
  const { pg_ctl } = (await import(name)) as { pg_ctl: string };
  await promisify(execFile)(pg_ctl, ["stop", "-D", dataFolder, "-m", "fast", "-w", "-t", "20"], { windowsHide: true });
}

async function startPostgres(mode: Mode, folder: string, password: string) {
  const { postgres: port, redis } = PORTS[mode];
  const dataFolder = path.join(folder, "postgres");
  if (await isPortOpen(port)) {
    if (await isPortOpen(redis)) {
      throw new Error(`Ports ${port} and ${redis} are in use. The ${mode} services are already running.`);
    }
    if (!existsSync(path.join(dataFolder, "postmaster.pid"))) {
      throw new Error(`Port ${port} is used by another program. Stop it, then try again.`);
    }
    // Our own Postgres, left behind when the last run was closed by force.
    await pgCtlStop(dataFolder);
  }

  const logFile = path.join(folder, "postgres.log");
  writeFileSync(logFile, "");
  const cluster = (databaseDir: string) =>
    new EmbeddedPostgres({
      databaseDir,
      port,
      user: USER,
      password,
      authMethod: "scram-sha-256",
      persistent: true,
      autoRehydrateSymlinks: true,
      // UTF-8 everywhere: on Windows the default would be the system code page.
      initdbFlags: [
        "--no-sync",
        "--encoding=UTF8",
        "--locale=C",
        "--locale-provider=builtin",
        "--builtin-locale=C.UTF-8",
      ],
      postgresFlags: [
        ...["-c", "listen_addresses=127.0.0.1", "-c", "timezone=UTC"],
        ...(mode === "test" ? ["-c", "fsync=off"] : []),
      ],
      onLog: (message) => appendFileSync(logFile, message),
      onError: (error) => appendFileSync(logFile, `${String(error)}\n`),
    });
  const postgres = cluster(dataFolder);
  try {
    if (!existsSync(dataFolder)) {
      // Built next door and moved into place when complete, so an interrupted first run leaves nothing
      // that a later start would mistake for a database.
      const unfinished = path.join(folder, "postgres-unfinished");
      rmSync(unfinished, { recursive: true, force: true });
      await cluster(unfinished).initialise();
      renameSync(unfinished, dataFolder);
    }
    await postgres.start();
  } catch (error) {
    const tail = readFileSync(logFile, "utf8").split("\n").slice(-20).join("\n");
    throw new Error(`Postgres did not start. The end of ${logFile}:\n${tail}`, { cause: error });
  }

  // Take the process over. The library would otherwise kill it from its own exit hook.
  const server = Reflect.get(postgres, "process") as ChildProcess;
  Reflect.set(postgres, "process", undefined);
  return {
    stop: () => stopPostgres(server, dataFolder),
    prepareDatabase: async () => {
      const client = postgres.getPgClient("postgres", "127.0.0.1");
      await client.connect();
      try {
        if (mode === "test") await client.query(`drop database if exists ${DATABASE} with (force)`);
        const existing = await client.query("select 1 from pg_database where datname = $1", [DATABASE]);
        if (existing.rowCount === 0) await client.query(`create database ${DATABASE}`);
      } finally {
        await client.end();
      }
    },
  };
}

/** Starts all four, applies the migrations and returns how to reach and stop them. */
export async function startServices(mode: Mode): Promise<Services> {
  const folder = path.join(root, ".dev", mode);
  mkdirSync(folder, { recursive: true });
  const secrets = loadSecrets(folder, mode);
  const env = buildEnv(mode, secrets);
  const ports = PORTS[mode];

  const started: (() => Promise<void>)[] = [];
  const stop = async () => {
    for (const each of started.splice(0).reverse()) await each();
  };
  try {
    const postgres = await startPostgres(mode, folder, secrets.postgres);
    started.push(postgres.stop);
    await postgres.prepareDatabase();
    const redis = await startRedis({ port: ports.redis, token: secrets.redis });
    started.push(() => close(redis));
    const mailFile = path.join(folder, "mail.json");
    if (mode === "test") writeFileSync(mailFile, "[]");
    const mail = await startMail({ port: ports.mail, apiKey: secrets.mail, file: mailFile });
    started.push(() => close(mail));
    const passwords = await startPasswords({ port: ports.passwords });
    started.push(() => close(passwords));
    await runMigrations(env.DATABASE_URL ?? "");
  } catch (error) {
    await stop();
    throw error;
  }
  return { env, mailUrl: `http://127.0.0.1:${ports.mail}`, stop };
}

let running: Services | undefined;

/** For a test global setup: starts the test services and puts their env vars into process.env. */
export async function startTestServices(): Promise<Services> {
  running = await startServices("test");
  Object.assign(process.env, running.env);
  return running;
}

export async function stopTestServices(): Promise<void> {
  await running?.stop();
  running = undefined;
}

async function main(): Promise<void> {
  const mode: Mode = process.argv.includes("--test") ? "test" : "dev";
  const services = await startServices(mode);

  const envFile = path.join(root, ".env.local");
  if (mode === "dev" && !existsSync(envFile)) {
    const lines = Object.entries(services.env).map(([name, value]) => `${name}="${value}"`);
    writeFileSync(envFile, `# Written by npm run services, for this machine only.\n${lines.join("\n")}\n`, { mode: 0o600 });
    console.log("Wrote .env.local with new random secrets.");
  }
  console.log(`The ${mode} services are running and the migrations are applied.
  Postgres  127.0.0.1:${PORTS[mode].postgres}
  Redis     127.0.0.1:${PORTS[mode].redis}
  Inbox     ${services.mailUrl}
  Passwords 127.0.0.1:${PORTS[mode].passwords}
Press Ctrl+C to stop.`);

  // embedded-postgres ends the process on these signals, before the clean stop below could finish.
  for (const name of ["exit", "SIGINT", "SIGTERM"]) process.removeAllListeners(name);
  let stopping = false;
  const stop = async () => {
    if (stopping) return;
    stopping = true;
    await services.stop().catch((error: unknown) => {
      console.error(error);
      process.exitCode = 1;
    });
    console.log("Services stopped.");
    process.exit();
  };
  for (const signal of ["SIGINT", "SIGTERM", "SIGBREAK", "SIGHUP"] as const) process.on(signal, () => void stop());
}

if (path.relative(fileURLToPath(import.meta.url), path.resolve(process.argv[1] ?? "")) === "") {
  main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  });
}
