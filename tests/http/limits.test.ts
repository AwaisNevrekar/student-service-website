import { randomBytes, randomUUID } from "node:crypto";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { rememberDevice } from "@/lib/auth/device";
import { ApiError } from "@/lib/http/errors";
import { enforceLimits, type LimitName, type LimitSubject } from "@/lib/http/rate-limit";
import { randomIp } from "../support/app";

/**
 * Every rule in the table of docs/CONTRACT.md section 6, with the real Redis and a clock that the test moves. That a
 * route uses its limit is proved in routes.test.ts.
 */

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

const name = () => `r${randomBytes(6).toString("hex")}`;
const email = () => `${name()}@example.com`;

/** A maker of subjects that share only what the rule counts by, so that no other rule can be the one that refuses. */
type Same = () => () => LimitSubject;
const sameUser: Same = () => {
  const userId = randomUUID();
  return () => ({ ip: randomIp(), userId });
};
const sameIp: Same = () => {
  const ip = randomIp();
  return () => ({ ip, body: { identifier: name(), email: email() } });
};
const sameEmail: Same = () => {
  const address = email();
  return () => ({ ip: randomIp(), body: { email: address } });
};
const sameName: Same = () => {
  const identifier = name();
  return () => ({ ip: randomIp(), body: { identifier } });
};
const sameIpAndName: Same = () => {
  const [ip, identifier] = [randomIp(), name()];
  return () => ({ ip, body: { identifier } });
};
const sameDevice: Same = () => {
  const username = name();
  const headers = new Headers({ cookie: `__Host-device=${rememberDevice({ username, email: email(), emailVerifiedAt: new Date() })}` });
  return () => ({ ip: randomIp(), headers, body: { identifier: username } });
};

const RULES: [string, LimitName, number, number, Same][] = [
  ["login for one address and name", "login", 5, 15 * MINUTE, sameIpAndName],
  ["login for one address", "login", 20, HOUR, sameIp],
  ["login for one name", "login", 30, HOUR, sameName],
  ["login on a known device", "login", 5, 15 * MINUTE, sameDevice],
  ["password_check", "password_check", 5, 15 * MINUTE, sameUser],
  // The 30 an hour cannot be seen while a day has 30 as well.
  ["signup for one address in a day", "signup", 30, DAY, sameIp],
  ["signup for one email", "signup", 3, HOUR, sameEmail],
  ["email_request for one email", "email_request", 3, HOUR, sameEmail],
  ["email_request for one address", "email_request", 10, HOUR, sameIp],
  ["email_request for one address in a day", "email_request", 30, DAY, sameIp],
  ["token_submit", "token_submit", 10, HOUR, sameIp],
  ["email_send", "email_send", 10, HOUR, sameUser],
  ["search", "search", 30, MINUTE, sameUser],
  ["export_file", "export_file", 5, MINUTE, sameUser],
  ["timezone", "timezone", 5, HOUR, sameUser],
  ["api", "api", 120, MINUTE, sameUser],
];

beforeEach(() => void vi.useFakeTimers({ toFake: ["Date"] }));
afterEach(() => void vi.useRealTimers());

it.each(RULES)("%s", async (_, limit, max, windowMs, same) => {
  const start = Date.now();
  const at = (sinceStart: number) => vi.setSystemTime(start + sinceStart);
  const next = same();
  /** Seconds to wait, or null when it went through. */
  const attempt = async (subject = next()): Promise<number | null> => {
    try {
      await enforceLimits([limit], subject);
      return null;
    } catch (error) {
      if (error instanceof ApiError && error.code === "rate_limited") return error.retryAfterSeconds ?? Number.NaN;
      throw error;
    }
  };

  // Spread over the window, so that a day's limit is not hidden by the one for an hour.
  const step = Math.floor(windowMs / (max + 1));
  for (let i = 0; i < max; i++) {
    at(i * step);
    expect(await attempt(), `try ${i + 1}`).toBeNull();
  }
  const last = (max - 1) * step;
  expect(await attempt()).toBe(Math.ceil((windowMs - last) / 1000));
  // Someone else is not held up.
  expect(await attempt(same()())).toBeNull();
  // The window slides: free again when the first try is over, and asking in between did not make it later.
  at(windowMs - 1);
  expect(await attempt()).toBe(1);
  at(windowMs);
  expect(await attempt()).toBeNull();
  expect(await attempt()).toBe(Math.ceil(step / 1000));
});
