import { createHash } from "node:crypto";
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { isLeaked } from "@/lib/auth/leaked";
import { BRAND } from "@/lib/brand";
import { randomToken } from "@/lib/http/crypto";

/** The look-up of leaked passwords, against a server in this process that can also misbehave. The real one is never asked. */

const PASSWORD = "purple monkey dishwasher";
const HASH = createHash("sha1").update(PASSWORD).digest("hex").toUpperCase();
const [START, REST] = [HASH.slice(0, 5), HASH.slice(5)];
const OTHER = "0".repeat(35);

let server: Server;
let answer: (response: ServerResponse) => void;
let requests: { method: string; url: string; headers: IncomingMessage["headers"]; body: string }[];
let written: string[];

const says = (text: string, status = 200) => (response: ServerResponse) => void response.writeHead(status).end(text);

beforeAll(async () => {
  server = createServer(async (request, response) => {
    let body = "";
    for await (const chunk of request) body += String(chunk);
    requests.push({ method: request.method ?? "", url: request.url ?? "", headers: request.headers, body });
    answer(response);
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  Object.assign(process.env, {
    APP_ORIGIN: "https://app.test",
    DATABASE_URL: "postgres://nobody@127.0.0.1:1/none",
    UPSTASH_REDIS_REST_URL: "http://127.0.0.1:1",
    UPSTASH_REDIS_REST_TOKEN: "unused",
    RESEND_API_KEY: "unused",
    EMAIL_FROM: "mail@app.test",
    EMAIL_MONTHLY_CAP: "10",
    PWNED_PASSWORDS_URL: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
    CSRF_SECRET: randomToken(),
    CRON_SECRET: randomToken(),
  });
});
afterAll(async () => {
  server.closeAllConnections();
  await new Promise((resolve) => server.close(resolve));
});

beforeEach(() => {
  requests = [];
  written = [];
  for (const stream of [process.stdout, process.stderr]) {
    vi.spyOn(stream, "write").mockImplementation((line) => {
      written.push(String(line));
      return true;
    });
  }
});
afterEach(() => void vi.restoreAllMocks());

describe("a leaked password", () => {
  it("is found, wherever its line stands", async () => {
    for (const text of [`${REST}:3`, `${OTHER}:9\r\n${REST}:1`, `${REST}:12\r\n${OTHER}:0\r\n`, `${OTHER}:4\n${REST}:7\n`]) {
      answer = says(text);
      expect(await isLeaked(PASSWORD), text).toBe(true);
    }
    expect(written).toEqual([]);
  });

  it("is found in every way to type the same characters", async () => {
    answer = says(`${REST}:3`);
    expect(await isLeaked("ｐｕｒｐｌｅ ｍｏｎｋｅｙ ｄｉｓｈｗａｓｈｅｒ")).toBe(true);
    expect(requests[0]?.url).toBe(`/range/${START}`);
  });

  it("is not one that only shares the first 5 characters, or that is there as padding", async () => {
    for (const text of [`${OTHER}:9`, `${REST}:0`, `${OTHER}:9\r\n${REST}:0`]) {
      answer = says(text);
      expect(await isLeaked(PASSWORD), text).toBe(false);
    }
    expect(written).toEqual([]);
  });
});

it("sends the first 5 characters of the hash, and nothing else about the password or the app", async () => {
  answer = says(`${OTHER}:0`);
  await isLeaked(PASSWORD);
  expect(requests).toHaveLength(1);
  const { method, url, headers, body } = requests[0]!;
  expect([method, url, body]).toEqual(["GET", `/range/${START}`, ""]);
  expect(headers).toMatchObject({ "add-padding": "true", "user-agent": "password-check" });
  const sent = JSON.stringify(headers).toLowerCase();
  // The sixth character would already be one too many.
  for (const secret of [HASH.slice(0, 6), REST, PASSWORD, "purple", BRAND, "app.test", "referer", "cookie", "authorization"]) {
    expect(sent).not.toContain(secret.toLowerCase());
  }
});

describe("without a proper answer the password is accepted, and the log says so without naming it", () => {
  const leaked = `${REST}:3`;
  const cases: [string, (response: ServerResponse) => void, string][] = [
    ["an error", says(leaked, 500), "status 500"],
    ["too many requests", says(leaked, 429), "status 429"],
    ["another address", (response) => void response.writeHead(302, { location: `/range/${START}` }).end(), "TypeError"],
    ["a web page", says("<html>Please sign in</html>"), "unexpected answer"],
    ["nothing", says(""), "unexpected answer"],
    ["one broken line among good ones", says(`${leaked}\r\n${REST.slice(1)}:4`), "unexpected answer"],
    ["a count that is no number", says(`${REST}:many`), "unexpected answer"],
    ["a dropped connection", (response) => void response.destroy(), "TypeError"],
    ["half an answer", (response) => void response.writeHead(200).write(leaked, () => response.destroy()), "TypeError"],
  ];
  const check = (reason: string) => {
    expect(written).toHaveLength(1);
    expect(JSON.parse(written[0]!)).toEqual({ time: expect.any(String), level: "error", event: "leak_check_unavailable", reason });
    for (const secret of [PASSWORD, START, REST]) expect(written[0]!.toLowerCase()).not.toContain(secret.toLowerCase());
  };

  it.each(cases)("%s", async (_, misbehave, reason) => {
    answer = misbehave;
    expect(await isLeaked(PASSWORD)).toBe(false);
    check(reason);
  });

  it.each<[string, (response: ServerResponse) => void]>([
    ["no answer", () => undefined],
    ["an answer that never ends", (response) => void response.writeHead(200).write(`${leaked}\r\n`)],
  ])("%s, after 3 seconds", async (_, hang) => {
    answer = hang;
    const start = performance.now();
    expect(await isLeaked(PASSWORD)).toBe(false);
    const waited = performance.now() - start;
    expect(waited).toBeGreaterThan(2_900);
    expect(waited).toBeLessThan(4_500);
    check("TimeoutError");
  });
});
