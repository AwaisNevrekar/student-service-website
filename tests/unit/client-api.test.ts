import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { formatDate, formatDay, formatMinute, formatTime } from "../../lib/logic";

type Client = typeof import("../../lib/client/api");
type Call = { method: string; path: string; csrf: string | undefined; body: string | undefined; account: string | undefined };

let client: Client;
let calls: Call[];
let answers: Record<string, (() => Response | Promise<Response>)[]>;
const assign = vi.fn();
const toldOtherTabs = vi.fn();

const json = (status: number, body: object, headers: Record<string, string> = {}) => () =>
  Response.json(body, { status, headers });
const error = (status: number, code: string, extra: object = {}, headers = {}) =>
  json(status, { error: { code, message: `server ${code}`, ...extra } }, headers);
const token = (value: string) => json(200, { data: { token: value } });

beforeEach(async () => {
  calls = [];
  answers = { "/api/auth/csrf": [token("t1"), token("t2"), token("t3")] };
  vi.stubGlobal("location", { assign });
  vi.stubGlobal("BroadcastChannel", class { postMessage = toldOtherTabs; });
  vi.stubGlobal("fetch", async (path: string, init: RequestInit = {}) => {
    const headers = (init.headers ?? {}) as Record<string, string>;
    calls.push({
      method: init.method ?? "GET", path, csrf: headers["x-csrf-token"], body: init.body as string | undefined, account: headers["x-account"],
    });
    const next = answers[path]?.shift();
    if (!next) throw new TypeError("Failed to fetch");
    return next();
  });
  vi.resetModules(); // forgets the token
  client = await import("../../lib/client/api");
});
afterEach(() => {
  vi.unstubAllGlobals();
  assign.mockReset();
  toldOtherTabs.mockReset();
});

describe("api()", () => {
  it("sends the token with writes, fetches it once, and unwraps the data", async () => {
    answers["/api/courses"] = [json(200, { data: { id: 1 } }), json(200, { data: { id: 2 } }), json(200, { data: [] })];
    expect(await client.api("POST", "/api/courses", { name: "Maths" })).toEqual({ ok: true, data: { id: 1 } });
    await client.api("POST", "/api/courses", { name: "Physics" });
    await client.api("GET", "/api/courses");
    expect(calls.map(({ path, csrf }) => [path, csrf])).toEqual([
      ["/api/auth/csrf", undefined], ["/api/courses", "t1"], ["/api/courses", "t1"], ["/api/courses", undefined],
    ]);
    expect(calls[1]?.body).toBe('{"name":"Maths"}');
  });

  it("gets a new token and tries once more after csrf_invalid, and only once", async () => {
    answers["/api/courses"] = [error(403, "csrf_invalid"), json(200, { data: {} })];
    expect((await client.api("POST", "/api/courses", {})).ok).toBe(true);
    expect(calls.map(({ csrf }) => csrf)).toEqual([undefined, "t1", undefined, "t2"]);
    answers["/api/courses"] = [error(403, "csrf_invalid"), error(403, "csrf_invalid")];
    expect(await client.api("POST", "/api/courses", {})).toMatchObject({ ok: false, error: { code: "csrf_invalid" } });
    expect(answers["/api/courses"]).toHaveLength(0);
  });

  it("forgets the token when the session changes", async () => {
    answers["/api/auth/login"] = [json(200, { data: { next: "/dashboard" } })];
    answers["/api/courses"] = [json(200, { data: {} })];
    await client.api("POST", "/api/auth/login", {});
    await client.api("POST", "/api/courses", {});
    expect(calls.map(({ csrf }) => csrf)).toEqual([undefined, "t1", undefined, "t2"]);
  });

  it("goes to /login only for a lost session, and not when the form has typed text", async () => {
    answers["/api/events"] = [error(401, "unauthenticated"), error(401, "unauthenticated"), error(401, "invalid_credentials")];
    await client.api("GET", "/api/events");
    expect(assign.mock.calls).toEqual([["/login"]]);
    const kept = await client.api("POST", "/api/events", {}, { stay: true });
    expect(kept).toMatchObject({ error: { message: "You are signed out. Sign in, then come back and save." } });
    await client.api("POST", "/api/events", {});
    expect(assign).toHaveBeenCalledTimes(1);
  });

  it("sends an unconfirmed student to /check-email", async () => {
    answers["/api/events"] = [error(403, "email_unverified")];
    await client.api("GET", "/api/events");
    expect(assign.mock.calls).toEqual([["/check-email"]]);
  });

  it("says for whom the page was made, also in the second try, and only while such a page is open", async () => {
    answers["/api/courses"] = [error(403, "csrf_invalid"), json(200, { data: {} }), json(200, { data: {} }), json(200, { data: {} })];
    const stop = client.actFor("aisha");
    await client.api("POST", "/api/courses", {});
    await client.api("GET", "/api/courses");
    stop();
    await client.api("GET", "/api/courses");
    const sent = calls.filter(({ path }) => path === "/api/courses").map(({ account }) => account);
    expect(sent).toEqual(["aisha", "aisha", "aisha", undefined]);
  });

  it("tells the other tabs when someone signed in or out, and not when it failed", async () => {
    const works = () => json(200, { data: {} });
    for (const [method, path] of [["POST", "/api/auth/login"], ["POST", "/api/auth/logout"], ["DELETE", "/api/account"]] as const) {
      toldOtherTabs.mockReset();
      answers["/api/auth/csrf"] = [token("a"), token("b"), token("c")];
      answers[path] = [works(), error(429, "rate_limited")];
      await client.api(method, path, {});
      expect(toldOtherTabs, path).toHaveBeenCalledTimes(1);
      await client.api(method, path, {});
      expect(toldOtherTabs, path).toHaveBeenCalledTimes(1);
    }
    answers["/api/account"] = [works()];
    answers["/api/auth/forgot-password"] = [works()];
    toldOtherTabs.mockReset();
    await client.api("PATCH", "/api/account", {});
    await client.api("POST", "/api/auth/forgot-password", {});
    expect(toldOtherTabs).not.toHaveBeenCalled();
  });

  it("passes fields on, and writes out the wait", async () => {
    answers["/api/events"] = [
      error(400, "invalid_input", { fields: { title: "Enter a title." } }),
      error(429, "rate_limited", {}, { "Retry-After": "125" }),
      error(404, "not_found"),
      () => new Response("<html>", { status: 502 }),
    ];
    const next = async () => ((await client.api("GET", "/api/events")) as { error: object }).error;
    expect(await next()).toEqual({ code: "invalid_input", message: "server invalid_input", fields: { title: "Enter a title." } });
    expect(await next()).toMatchObject({ message: "Too many tries. Please wait 3 minutes and try again.", wait: "3 minutes" });
    expect(await next()).toMatchObject({ message: "We could not find this. It may have been deleted." });
    expect(await next()).toMatchObject({ code: "internal", message: "Something went wrong on our side. Please try again." });
  });

  it("tells offline from cancelled", async () => {
    expect(await client.api("GET", "/api/none")).toMatchObject({ ok: false, error: { code: "offline" } });
    const controller = new AbortController();
    controller.abort();
    expect(await client.api("GET", "/api/none", undefined, { signal: controller.signal })).toMatchObject({ error: { code: "aborted" } });
  });

  it.each([[1, "1 second"], [59, "59 seconds"], [60, "1 minute"], [61, "2 minutes"], [3540, "59 minutes"], [3541, "1 hour"], [3601, "2 hours"], [0, "a little"], [NaN, "a little"]])(
    "%s seconds is written as %s", (seconds, text) => expect(client.waitText(seconds)).toBe(text));
});

describe("written dates", () => {
  it("use one pattern, with the year only when it is another one", () => {
    expect(formatDate("2026-02-10", "2026-12-28")).toBe("Tue 10 Feb");
    expect(formatDate("2027-01-04", "2026-12-28")).toBe("Mon 4 Jan 2027");
    expect(formatDate("2026-02-10")).toBe("Tue 10 Feb 2026");
    const instant = new Date("2026-02-09T21:05:00Z");
    expect([formatDay(instant, "Asia/Dubai", "2026-01-01"), formatTime(instant, "Asia/Dubai")]).toEqual(["Tue 10 Feb", "01:05"]);
    expect([0, 540, 615, 1439, 1440].map(formatMinute)).toEqual(["00:00", "09:00", "10:15", "23:59", "24:00"]);
  });
});
