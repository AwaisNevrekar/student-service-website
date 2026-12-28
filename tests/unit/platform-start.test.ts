import { afterEach, describe, expect, it, vi } from "vitest";
import { register } from "@/instrumentation";

/** What the server checks when it starts: its environment, and the host it runs on. */

const VALID = {
  APP_ORIGIN: "https://app.example.com",
  DATABASE_URL: "postgres://app:secret-word@127.0.0.1:5432/app",
  UPSTASH_REDIS_REST_URL: "https://redis.example.com",
  UPSTASH_REDIS_REST_TOKEN: "x",
  RESEND_API_KEY: "x",
  EMAIL_FROM: "a@example.com",
  EMAIL_MONTHLY_CAP: "3000",
  CSRF_SECRET: "c".repeat(32),
  CRON_SECRET: "d".repeat(32),
};

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("DATABASE_URL", () => {
  /** "accepted", or the reason it was refused. */
  async function check(url: string): Promise<string> {
    vi.resetModules();
    for (const [name, value] of Object.entries({ ...VALID, DATABASE_URL: url })) vi.stubEnv(name, value);
    const { env } = await import("@/lib/env");
    try {
      return env().DATABASE_URL === url ? "accepted" : "changed";
    } catch (error) {
      return (error as Error).message;
    }
  }

  it.each([
    "postgres://app:secret-word@127.0.0.1:5432/app",
    "postgresql://app:secret-word@localhost/app",
    "postgres://app:secret-word@[::1]:5432/app",
    "postgres://app:secret-word@db.example.com/app?sslmode=require",
    "postgres://app:secret-word@db.example.com/app?pgbouncer=true&sslmode=verify-ca",
    "postgresql://app:secret-word@db.example.com:6543/app?sslmode=verify-full&connect_timeout=5",
  ])("accepts %s", async (url) => {
    expect(await check(url)).toBe("accepted");
  });

  it.each([
    "postgres://app:secret-word@db.example.com/app",
    "postgres://app:secret-word@db.example.com/app?sslmode=",
    "postgres://app:secret-word@db.example.com/app?sslmode=disable",
    "postgres://app:secret-word@db.example.com/app?sslmode=prefer",
    "postgres://app:secret-word@db.example.com/app?sslmode=no-verify",
    // The driver takes the last of two values, and a host from the query before the one in front.
    "postgres://app:secret-word@db.example.com/app?sslmode=require&sslmode=disable",
    "postgres://app:secret-word@localhost/app?host=db.example.com",
    "postgres://app:secret-word@localhost.example.com/app",
    "postgres://app:secret-word@192.168.1.20/app",
  ])("refuses %s, without repeating it", async (url) => {
    const answer = await check(url);
    expect(answer).toMatch(/DATABASE_URL: must end with sslmode=require/);
    expect(answer).not.toMatch(/secret-word|example\.com|192\.168/);
  });
});

describe("the host", () => {
  async function started(environment: Record<string, string | undefined>): Promise<string[]> {
    const written: string[] = [];
    vi.spyOn(process.stderr, "write").mockImplementation((line) => {
      written.push(String(line));
      return true;
    });
    const nothing = { NEXT_RUNTIME: undefined, NEXT_PHASE: undefined, VERCEL: undefined };
    for (const [name, value] of Object.entries({ ...nothing, ...environment })) vi.stubEnv(name, value);
    await register();
    return written;
  }
  const production = { NODE_ENV: "production", NEXT_RUNTIME: "nodejs" };

  it("is logged once as an error in production when it is not Vercel", async () => {
    const written = await started(production);
    expect(written).toHaveLength(1);
    expect(JSON.parse(written[0] ?? "")).toMatchObject({ level: "error", event: "client_address_not_trusted" });
  });

  it.each([
    ["on Vercel", { ...production, VERCEL: "1" }],
    ["in development", { ...production, NODE_ENV: "development" }],
    ["while the app is built", { ...production, NEXT_PHASE: "phase-production-build" }],
    ["in the edge runtime, which would log it a second time", { ...production, NEXT_RUNTIME: "edge" }],
  ])("is not mentioned %s", async (_name, environment) => {
    expect(await started(environment)).toEqual([]);
  });
});
