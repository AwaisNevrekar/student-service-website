import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { GET } from "@/app/api/cron/reminders/route";
import { cleanUp } from "@/lib/data/cleanup";
import { randomToken } from "@/lib/http/crypto";
import { runReminders } from "@/lib/reminders/run";

/** The scheduled job from the outside: what runs, in which order, and what a failure stops. Both parts have their own tests. */

vi.mock("@/lib/data/cleanup", () => ({ cleanUp: vi.fn() }));
vi.mock("@/lib/reminders/run", () => ({ runReminders: vi.fn() }));

const SECRET = randomToken();
const RUN: Awaited<ReturnType<typeof runReminders>> = { notified: 2, missed: 0, finished: true };
const CLEANED = { sessions: 3 } as unknown as Awaited<ReturnType<typeof cleanUp>>;
let written: string[];

beforeEach(() => {
  Object.assign(process.env, {
    APP_ORIGIN: "https://app.test",
    DATABASE_URL: "postgres://nobody@127.0.0.1:1/none",
    UPSTASH_REDIS_REST_URL: "http://127.0.0.1:1",
    UPSTASH_REDIS_REST_TOKEN: "unused",
    RESEND_API_KEY: "unused",
    EMAIL_FROM: "mail@app.test",
    EMAIL_MONTHLY_CAP: "10",
    CSRF_SECRET: randomToken(),
    CRON_SECRET: SECRET,
  });
  written = [];
  for (const stream of [process.stdout, process.stderr]) {
    vi.spyOn(stream, "write").mockImplementation((line) => {
      written.push(String(line));
      return true;
    });
  }
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.mocked(cleanUp).mockReset();
  vi.mocked(runReminders).mockReset();
});

const call = async (authorization?: string) => {
  const request = new Request("https://app.test/api/cron/reminders", { headers: authorization ? { authorization } : {} });
  const response = await GET(request, { params: Promise.resolve({}) });
  return { status: response.status, body: (await response.json()) as unknown };
};

it("sends the reminders first, then cleans up, and answers with both", async () => {
  vi.mocked(runReminders).mockResolvedValue(RUN);
  vi.mocked(cleanUp).mockResolvedValue(CLEANED);
  expect(await call(`Bearer ${SECRET}`)).toEqual({ status: 200, body: { data: { ...RUN, cleaned: CLEANED } } });
  const [reminders, cleaning] = [vi.mocked(runReminders), vi.mocked(cleanUp)].map((mock) => mock.mock.invocationCallOrder);
  expect(reminders).toHaveLength(1);
  expect(cleaning).toHaveLength(1);
  expect(reminders![0]!).toBeLessThan(cleaning![0]!);
});

it("a clean-up that fails is logged, and the reminders count as done", async () => {
  vi.mocked(runReminders).mockResolvedValue(RUN);
  vi.mocked(cleanUp).mockRejectedValue(new Error("the table is locked"));
  expect(await call(`Bearer ${SECRET}`)).toEqual({ status: 200, body: { data: { ...RUN, cleaned: null } } });
  expect(written.map((line) => JSON.parse(line) as object)).toEqual([
    expect.objectContaining({ level: "error", event: "cleanup_failed", error: expect.objectContaining({ message: "the table is locked" }) }),
  ]);
});

it("does neither without the secret", async () => {
  for (const authorization of [undefined, "Bearer nope", SECRET, `Bearer ${SECRET} `.repeat(2)]) {
    expect(await call(authorization)).toMatchObject({ status: 401, body: { error: { code: "unauthenticated" } } });
  }
  expect(runReminders).not.toHaveBeenCalled();
  expect(cleanUp).not.toHaveBeenCalled();
});
