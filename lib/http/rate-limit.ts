import "server-only";
import { randomUUID } from "node:crypto";
import { Redis } from "@upstash/redis";
import { env } from "@/lib/env";
import { log } from "@/lib/log";
import { hmacSha256 } from "./crypto";
import { ApiError } from "./errors";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

type Dimension = "ip" | "user" | "ip+identifier" | "email";
interface Rule {
  max: number;
  windowMs: number;
  by: Dimension;
}
interface Limit {
  /** What happens when Redis is unreachable. Auth refuses; signed-in routes carry on. */
  whenDown: "refuse" | "allow";
  rules: readonly Rule[];
}

/** docs/CONTRACT.md section 6. */
const LIMITS = {
  login: {
    whenDown: "refuse",
    rules: [
      { max: 5, windowMs: 15 * MINUTE, by: "ip+identifier" },
      { max: 20, windowMs: HOUR, by: "ip" },
    ],
  },
  signup: { whenDown: "refuse", rules: [{ max: 5, windowMs: HOUR, by: "ip" }] },
  email_request: {
    whenDown: "refuse",
    rules: [
      { max: 3, windowMs: HOUR, by: "email" },
      { max: 10, windowMs: HOUR, by: "ip" },
    ],
  },
  token_submit: { whenDown: "refuse", rules: [{ max: 10, windowMs: HOUR, by: "ip" }] },
  email_send: { whenDown: "allow", rules: [{ max: 10, windowMs: HOUR, by: "user" }] },
  export_search: { whenDown: "allow", rules: [{ max: 30, windowMs: MINUTE, by: "user" }] },
  api: { whenDown: "allow", rules: [{ max: 120, windowMs: MINUTE, by: "user" }] },
  anon: { whenDown: "refuse", rules: [{ max: 60, windowMs: MINUTE, by: "ip" }] },
} as const satisfies Record<string, Limit>;

export type LimitName = keyof typeof LIMITS;

export interface LimitSubject {
  ip: string;
  userId?: string;
  /** The JSON body before validation; only `identifier` and `email` are looked at. */
  body?: unknown;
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

/** Null when the rule has nothing to count by; the other rules of the same limit still apply. */
function subjectKey(by: Dimension, subject: LimitSubject): string | null {
  switch (by) {
    case "ip":
      return subject.ip;
    case "user":
      return subject.userId ?? null;
    case "email":
      return bodyText(subject.body, "email") ?? null;
    case "ip+identifier": {
      // A signed-in route that asks for the password again counts against its own account.
      const identifier = subject.userId ?? bodyText(subject.body, "identifier");
      return identifier === undefined ? null : `${subject.ip} ${identifier}`;
    }
  }
}

interface Counter extends Rule {
  key: string;
}

/**
 * Counts this try against every rule of the named limits, and throws 429 with Retry-After when any is
 * over. A refused try is taken back out, so it neither uses up a slot nor extends the wait.
 */
export async function enforceLimits(names: readonly LimitName[], subject: LimitSubject): Promise<void> {
  const counters: Counter[] = [];
  for (const name of names) {
    LIMITS[name].rules.forEach((rule, index) => {
      const value = subjectKey(rule.by, subject);
      // Hashed with a server secret: Redis never holds an address, email or user id.
      if (value !== null) {
        counters.push({ ...rule, key: `rl:${name}:${index}:${hmacSha256(env().CSRF_SECRET, `rl ${value}`)}` });
      }
    });
  }
  if (counters.length === 0) return;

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
    if (retryAfterMs > 0) {
      const undo = redis().multi();
      for (const { key } of counters) undo.zrem(key, member);
      await undo.exec();
    }
  } catch (error) {
    // Upstash errors quote the command, but keys are hashed, so this is safe to log.
    log.error("rate_limit_unavailable", { limit: names.join(",") }, error);
    if (retryAfterMs === 0) {
      if (names.some((name) => LIMITS[name].whenDown === "refuse")) throw new ApiError("internal", { status: 503 });
      return;
    }
  }
  if (retryAfterMs > 0) {
    throw new ApiError("rate_limited", { retryAfterSeconds: Math.ceil(retryAfterMs / 1000) });
  }
}
