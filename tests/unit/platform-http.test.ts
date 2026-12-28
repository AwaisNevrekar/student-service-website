import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { readSessionCookie, sessionCookie } from "@/lib/http/cookies";
import { assertCron } from "@/lib/http/cron";
import { randomToken } from "@/lib/http/crypto";
import { assertCsrf, issueCsrfToken } from "@/lib/http/csrf";
import { ApiError } from "@/lib/http/errors";
import { clientIp } from "@/lib/http/ip";
import { fileReply, route } from "@/lib/http/route";
import { log } from "@/lib/log";

const ORIGIN = "https://app.test";

beforeAll(() => {
  Object.assign(process.env, {
    APP_ORIGIN: ORIGIN,
    DATABASE_URL: "postgres://nobody@127.0.0.1:1/none",
    UPSTASH_REDIS_REST_URL: "http://127.0.0.1:1",
    UPSTASH_REDIS_REST_TOKEN: "unused",
    RESEND_API_KEY: "unused",
    EMAIL_FROM: "mail@app.test",
    EMAIL_MONTHLY_CAP: "10",
    CSRF_SECRET: randomToken(),
    CRON_SECRET: randomToken(),
  });
});

const request = (headers: Record<string, string>, init: RequestInit = {}) =>
  new Request(`${ORIGIN}/api/x`, { ...init, headers });

describe("cookies", () => {
  it("reads back the cookie it writes, among others", () => {
    const token = randomToken();
    const written = sessionCookie(token);
    expect(written).toBe(
      `__Host-session=${token}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=2592000`,
    );
    const headers = new Headers({ cookie: `theme=dark; ${written.split(";")[0]}; x=1` });
    expect(readSessionCookie(headers)).toBe(token);
  });

  it.each(["", "__Host-session=", "__Host-session=short", "a__Host-session=x", `session=${"a".repeat(43)}`])(
    "ignores %j",
    (cookie) => expect(readSessionCookie(new Headers({ cookie }))).toBeNull(),
  );
});

describe("CSRF", () => {
  const session = `__Host-session=${randomToken()}`;
  const codeOf = (headers: Record<string, string>) => {
    try {
      assertCsrf(request(headers, { method: "POST" }));
      return "ok";
    } catch (error) {
      return error instanceof ApiError ? error.code : String(error);
    }
  };

  it("accepts a token issued for the same session, and only that", () => {
    const { token, cookie } = issueCsrfToken(request({ cookie: session }));
    expect(cookie).toBeNull();
    const good = { cookie: session, origin: ORIGIN, "x-csrf-token": token };
    expect(codeOf(good)).toBe("ok");
    expect(codeOf({ ...good, cookie: `__Host-session=${randomToken()}` })).toBe("csrf_invalid");
    expect(codeOf({ ...good, origin: "https://evil.test" })).toBe("csrf_invalid");
    expect(codeOf({ cookie: session, "x-csrf-token": token })).toBe("csrf_invalid");
    expect(codeOf({ cookie: session, origin: ORIGIN })).toBe("csrf_invalid");
    expect(codeOf({ origin: ORIGIN, "x-csrf-token": token })).toBe("csrf_invalid");
    expect(codeOf({ ...good, "x-csrf-token": `${token}0` })).toBe("csrf_invalid");
  });

  it("gives a visitor without a session a strict cookie to bind to", () => {
    const { token, cookie } = issueCsrfToken(request({}));
    expect(cookie).toMatch(/^__Host-pre=[\w-]{43}; Path=\/; HttpOnly; Secure; SameSite=Strict$/);
    const sent = cookie?.split(";")[0] ?? "";
    expect(codeOf({ cookie: sent, origin: ORIGIN, "x-csrf-token": token })).toBe("ok");
    expect(issueCsrfToken(request({ cookie: sent }))).toEqual({ token, cookie: null });
  });
});

describe("client address", () => {
  it.each([
    ["203.0.113.7, 10.0.0.1", "203.0.113.7"],
    ["::ffff:203.0.113.7", "203.0.113.7"],
    ["2001:db8:1:2:aaaa::1", "2001:db8:1:2::/64"],
    ["2001:db8:1:2:bbbb:0:0:9", "2001:db8:1:2::/64"],
    ["2001:db8::1", "2001:db8:0:0::/64"],
    ["::1", "0:0:0:0::/64"],
    ["<script>", "unknown"],
    ["", "unknown"],
  ])("%s becomes %s", (header, expected) => {
    expect(clientIp(request({ "x-forwarded-for": header }))).toBe(expected);
  });
});

describe("cron secret", () => {
  it("is required exactly", () => {
    expect(() => assertCron(request({ authorization: `Bearer ${process.env.CRON_SECRET}` }))).not.toThrow();
    expect(() => assertCron(request({ authorization: "Bearer nope" }))).toThrow(ApiError);
    expect(() => assertCron(request({}))).toThrow(ApiError);
  });
});

describe("route()", () => {
  it("refuses to be built with a schema that would drop unknown fields", () => {
    const build = (body: z.ZodType) => () => route({ auth: "none", limit: "none", body }, () => ({}));
    expect(build(z.object({ a: z.string() }))).toThrow(/strictObject/);
    expect(build(z.strictObject({ a: z.object({}) }))).toThrow(/strictObject/);
    expect(build(z.strictObject({ a: z.array(z.object({})).optional() }))).toThrow(/strictObject/);
    expect(build(z.union([z.strictObject({}), z.object({})]))).toThrow(/strictObject/);
    expect(build(z.strictObject({ a: z.string() }).refine(() => true))).not.toThrow();
  });

  it("makes a safe download", async () => {
    const response = fileReply("BEGIN", { filename: 'my "file"\r\n.ics', contentType: "text/calendar" });
    expect(response.headers.get("content-disposition")).toBe('attachment; filename="my-file-.ics"');
  });
});

describe("log", () => {
  afterEach(() => vi.restoreAllMocks());

  function capture(): string[] {
    const written: string[] = [];
    vi.spyOn(process.stderr, "write").mockImplementation((line) => {
      written.push(String(line));
      return true;
    });
    return written;
  }

  it("takes no longer for a long text, whatever is in it", () => {
    const written = capture();
    // Each of these made one of the patterns start again at every letter (audit H3).
    for (const part of ["a", "a.", "a/", "@", "a@", "$argon2", " ", "=;"]) {
      const text = part.repeat(14_000 / part.length);
      const start = performance.now();
      log.warn("test", { path: `/api/courses/${text}` }, new Error(text));
      expect(performance.now() - start, part).toBeLessThan(150);
    }
    for (const line of written) expect(line.length).toBeLessThan(3_500);
    expect(JSON.parse(written[0] ?? "")).toMatchObject({ path: "/api/courses/[redacted]" });
  });

  it("does not show half of an email, a token or a password hash where a long text is cut", () => {
    const written = capture();
    const secrets = [
      `${"sara.khalid".repeat(5)}@example.com`,
      randomToken(),
      `$argon2id$v=19$m=19456,t=2,p=1$${randomToken()}$${randomToken()}`,
    ];
    // Tokens in front are replaced by something shorter, so the end of the cut text comes into view.
    const filler = `${randomToken()} `.repeat(50);
    for (const secret of secrets) {
      for (let before = 1_850; before <= 2_000; before += 3) {
        written.length = 0;
        log.error("test", { note: `${filler.slice(0, before - 1)} ${secret} and more ${filler}` });
        const { note } = JSON.parse(written[0] ?? "") as { note: string };
        expect(note).not.toContain(secret.slice(0, 12));
      }
    }
  });

  it("writes one JSON line without passwords, tokens, emails or bound query values", () => {
    const written = capture();
    const token = randomToken();
    const cause = Object.assign(new Error("duplicate key"), {
      code: "23505",
      constraint: "users_email_key_key",
      detail: "Key (email_key)=(sara@example.com) already exists.",
    });
    const failed = Object.assign(new Error(`Failed query: insert\nparams: sara@example.com,${token}`, { cause }), {
      query: "insert into users values ($1, $2)",
      params: ["sara@example.com", token],
    });
    log.error("test", { path: "/api/x", note: `for sara@example.com ${token}`, password: "hunter2", sessionToken: "abc" }, failed);

    expect(written).toHaveLength(1);
    const line = written[0] ?? "";
    expect(line).not.toMatch(/sara@example|hunter2|abc/);
    expect(line).not.toContain(token);
    expect(JSON.parse(line)).toMatchObject({
      level: "error",
      event: "test",
      path: "/api/x",
      error: { message: "Failed query: insert into users values ($1, $2)", cause: { code: "23505", constraint: "users_email_key_key" } },
    });
  });
});
