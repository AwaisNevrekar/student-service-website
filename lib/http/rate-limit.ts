import "server-only";
import { randomUUID } from "node:crypto";
import { Redis } from "@upstash/redis";
import { knownDevice } from "@/lib/auth/device";
import { env } from "@/lib/env";
import { log } from "@/lib/log";
import { hmacSha256 } from "./crypto";
import { ApiError } from "./errors";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

type Dimension = "ip" | "user" | "identifier" | "ip+identifier" | "device" | "email";
interface Rule {
  max: number;
  windowMs: number;
  by: Dimension;
}
interface Limit {
  /** What happens when Redis is unreachable. Auth refuses; signed-in routes carry on. */
  whenDown: "refuse" | "allow";
  /** Only wrong passwords and links count: a right one gives its slots back. */
  countsGuesses?: boolean;
  rules: readonly Rule[];
}

/** docs/CONTRACT.md section 6. */
const LIMITS = {
  login: {
    whenDown: "refuse",
    countsGuesses: true,
    rules: [
      { max: 5, windowMs: 15 * MINUTE, by: "ip+identifier" },
      { max: 20, windowMs: HOUR, by: "ip" },
      { max: 30, windowMs: HOUR, by: "identifier" },
    ],
  },
  /** Takes the place of `login` in a browser that has signed in to this account before. */
  login_known_device: {
    whenDown: "refuse",
    countsGuesses: true,
    rules: [{ max: 5, windowMs: 15 * MINUTE, by: "device" }],
  },
  /** For a signed-in student who types the password again. */
  password_check: {
    whenDown: "refuse",
    countsGuesses: true,
    rules: [{ max: 5, windowMs: 15 * MINUTE, by: "user" }],
  },
  signup: {
    whenDown: "refuse",
    rules: [
      // A campus shares one address, but one address must not take all of a day's emails (docs/DECISIONS.md, 29).
      { max: 30, windowMs: HOUR, by: "ip" },
      { max: 40, windowMs: DAY, by: "ip" },
      { max: 3, windowMs: HOUR, by: "email" },
    ],
  },
  email_request: {
    whenDown: "refuse",
    rules: [
      { max: 3, windowMs: HOUR, by: "email" },
      { max: 10, windowMs: HOUR, by: "ip" },
      { max: 30, windowMs: DAY, by: "ip" },
    ],
  },
  token_submit: { whenDown: "refuse", countsGuesses: true, rules: [{ max: 10, windowMs: HOUR, by: "ip" }] },
  email_send: { whenDown: "allow", rules: [{ max: 10, windowMs: HOUR, by: "user" }] },
  search: { whenDown: "allow", rules: [{ max: 30, windowMs: MINUTE, by: "user" }] },
  export_file: { whenDown: "allow", rules: [{ max: 5, windowMs: MINUTE, by: "user" }] },
  timezone: { whenDown: "allow", rules: [{ max: 5, windowMs: HOUR, by: "user" }] },
  api: { whenDown: "allow", rules: [{ max: 120, windowMs: MINUTE, by: "user" }] },
} as const satisfies Record<string, Limit>;

type AnyLimit = keyof typeof LIMITS;
export type LimitName = Exclude<AnyLimit, "login_known_device">;

export interface LimitSubject {
  ip: string;
  userId?: string;
  /** The JSON body before validation; only `identifier` and `email` are looked at. */
  body?: unknown;
  /** For sign-in: where the cookie of a known device is. */
  headers?: Headers;
}

let client: Redis | undefined;
function redis(): Redis {
  client ??= new Redis({
    url: env().UPSTASH_REDIS_REST_URL,
    token: env().UPSTASH_REDIS_REST_TOKEN,
    enableTelemetry: false,
    retry: { retries: 1, backoff: () => 50 },
    // Shared by both tries, so a dead Redis costs a request at most this long.
    signal: () => AbortSignal.timeout(1_500),
  });
  return client;
}

/** Same spelling rules as the `*_key` columns, so " Sara@x.com" and "sara@x.com" share one counter. */
function bodyText(body: unknown, name: "identifier" | "email"): string | undefined {
  if (typeof body !== "object" || body === null) return undefined;
  const value = (body as Record<string, unknown>)[name];
  return typeof value === "string" ? value.trim().toLowerCase().slice(0, 254) : undefined;
}

function deviceOf({ headers, body }: LimitSubject): string | null {
  const identifier = bodyText(body, "identifier");
  return headers && identifier ? knownDevice(headers, identifier) : null;
}

/** Null when the rule has nothing to count by; the other rules of the same limit still apply. */
function subjectKey(by: Dimension, subject: LimitSubject): string | null {
  switch (by) {
    case "ip":
      return subject.ip;
    case "user":
      return subject.userId ?? null;
    case "email":
      return bodyText(subject.body, "email") ?? null;
    case "identifier":
      return bodyText(subject.body, "identifier") ?? null;
    case "ip+identifier": {
      const identifier = bodyText(subject.body, "identifier");
      return identifier === undefined ? null : `${subject.ip} ${identifier}`;
    }
    case "device":
      return deviceOf(subject);
  }
}

interface Counter extends Rule {
  key: string;
  countsGuesses: boolean;
}

/** Takes a try back out of these counters. */
async function takeBack(counters: readonly Counter[], member: string): Promise<void> {
  if (counters.length === 0) return;
  const undo = redis().multi();
  for (const { key } of counters) undo.zrem(key, member);
  await undo.exec();
}

/**
 * Counts this try against every rule of the named limits, and throws 429 with Retry-After when any is
 * over. A refused try is taken back out, so it neither uses up a slot nor extends the wait.
 *
 * Returns a function that gives the slots of a limit on guesses back. Call it when the password or the link was right.
 */
export async function enforceLimits(names: readonly LimitName[], subject: LimitSubject): Promise<() => Promise<void>> {
  const counters: Counter[] = [];
  for (const asked of names) {
    const name: AnyLimit = asked === "login" && deviceOf(subject) ? "login_known_device" : asked;
    const { rules, countsGuesses = false }: Limit = LIMITS[name];
    rules.forEach((rule, index) => {
      const value = subjectKey(rule.by, subject);
      // Hashed with a server secret: Redis never holds an address, email or user id.
      if (value !== null) {
        counters.push({ ...rule, countsGuesses, key: `rl:${name}:${index}:${hmacSha256(env().CSRF_SECRET, `rl ${value}`)}` });
      }
    });
  }
  if (counters.length === 0) return async () => {};

  const now = Date.now();
  const member = `${now}-${randomUUID()}`;
  let retryAfterMs = 0;
  try {
    const add = redis().multi();
    for (const { key, windowMs } of counters) {
      add.zremrangebyscore(key, 0, now - windowMs);
      add.zadd(key, { score: now, member });
      add.zcard(key);
      add.zrange(key, 0, 0, { withScores: true });
      add.pexpire(key, windowMs);
    }
    const results = await add.exec<unknown[]>();
    counters.forEach(({ max, windowMs }, index) => {
      const count = Number(results[index * 5 + 2]);
      const oldest = Number((results[index * 5 + 3] as unknown[])[1]);
      if (Number.isNaN(count) || Number.isNaN(oldest)) throw new Error("Unexpected answer from Redis");
      if (count > max) retryAfterMs = Math.max(retryAfterMs, oldest + windowMs - now, 1);
    });
    if (retryAfterMs > 0) await takeBack(counters, member);
  } catch (error) {
    // Upstash errors quote the command, but keys are hashed, so this is safe to log.
    log.error("rate_limit_unavailable", { limit: names.join(",") }, error);
    if (retryAfterMs === 0) {
      if (names.some((name) => LIMITS[name].whenDown === "refuse")) throw new ApiError("internal", { status: 503 });
      return async () => {};
    }
  }
  if (retryAfterMs > 0) {
    throw new ApiError("rate_limited", { retryAfterSeconds: Math.ceil(retryAfterMs / 1000) });
  }
  return async () => {
    const guesses = counters.filter(({ countsGuesses }) => countsGuesses);
    // The guess was right, so the request goes on. At worst one slot stays used until its time is over.
    await takeBack(guesses, member).catch((error: unknown) => log.error("rate_limit_unavailable", {}, error));
  };
}
