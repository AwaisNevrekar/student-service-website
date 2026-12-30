import { spawn, type ChildProcess } from "node:child_process";
import { existsSync } from "node:fs";
import { startTestServices, stopTestServices } from "../../scripts/dev-services";

/**
 * Test services, then the production build on port 3100. Run `npm run build` first. In one command the projects `http`
 * and `browser` share them: the first one starts them, and the last one to finish stops them.
 */
let app: ChildProcess | undefined;

type Shared = { users: number; started?: Promise<void>; stop?: () => Promise<void> };
const shared = ((globalThis as { testServer?: Shared }).testServer ??= { users: 0 });

export async function setup(): Promise<void> {
  shared.users++;
  shared.stop ??= stop;
  await (shared.started ??= start());
}

export async function teardown(): Promise<void> {
  if (--shared.users === 0) await shared.stop?.();
}

async function start(): Promise<void> {
  if (process.env.TEST_TARGET === "dev") {
    // For quick checks while building: the dev server (port 3000, or TEST_SERVER) and `npm run services` must be running.
    const up = await fetch(`${process.env.TEST_SERVER ?? "http://localhost:3000"}/api/auth/csrf`).then((r) => r.ok, () => false);
    if (!up) throw new Error("Start `npm run services` and `npm run dev` first.");
    process.loadEnvFile(".env.local"); // the test files inherit it
    // Code that runs inside a test must not ask the real list of leaked passwords.
    process.env.PWNED_PASSWORDS_URL ??= "http://127.0.0.1:8026";
    return;
  }
  if (!existsSync(".next/BUILD_ID")) throw new Error("No production build. Run `npm run build` first.");
  await startTestServices();
  app = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", "3100"], {
    stdio: "inherit",
  });
  const until = Date.now() + 60_000;
  while (!(await fetch("http://localhost:3100/api/auth/csrf").then((r) => r.ok, () => false))) {
    if (Date.now() > until || app.exitCode !== null) {
      await stop();
      throw new Error("The app did not start on port 3100.");
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
}

async function stop(): Promise<void> {
  if (process.env.TEST_TARGET === "dev") return;
  const running = app;
  app = undefined;
  if (running && running.exitCode === null) {
    const closed = new Promise((resolve) => running.once("exit", resolve));
    running.kill();
    await closed;
  }
  await stopTestServices();
}
