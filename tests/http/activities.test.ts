import { randomUUID } from "node:crypto";
import { inflateRawSync } from "node:zlib";
import { count, eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { activities } from "@/db/schema";
import type { Activity } from "@/lib/data/activities";
import { db } from "@/lib/db";
import { BASE, cleanUp, Client, createUser, type TestUser } from "../support/app";

afterAll(cleanUp);

const LIST = "/api/activities";
const EXPORT = "/api/activities/export";
const DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

const add = async (user: TestUser, body: object = {}): Promise<Activity> => {
  const answer = await user.client.post<Activity>(LIST, { category: "club", title: "Chess club", ...body });
  expect(answer.error).toBeUndefined();
  return answer.data;
};
const stored = async (id: string) => (await db().select().from(activities).where(eq(activities.id, id)))[0];
const total = async (userId: string) =>
  (await db().select({ n: count() }).from(activities).where(eq(activities.userId, userId)))[0]?.n;

/** The export as the browser receives it: call() reads text, which would damage a file. */
async function download(client: Client, ids: string[]): Promise<Response> {
  const token = (await client.get<{ token: string }>("/api/auth/csrf")).data.token;
  return fetch(BASE + EXPORT, {
    method: "POST",
    headers: {
      origin: BASE,
      cookie: [...client.cookies].map(([name, value]) => `${name}=${value}`).join("; "),
      "content-type": "application/json",
      "x-csrf-token": token,
      "x-forwarded-for": client.ip,
    },
    body: JSON.stringify({ ids, format: "docx" }),
  });
}

/** The text of word/document.xml. The full package is checked in tests/unit/export-docx.test.ts. */
function documentText(zip: Buffer): string {
  let at = zip.readUInt32LE(zip.lastIndexOf(Buffer.from([0x50, 0x4b, 5, 6])) + 16);
  for (;;) {
    const nameEnd = at + 46 + zip.readUInt16LE(at + 28);
    if (zip.toString("utf8", at + 46, nameEnd) === "word/document.xml") break;
    at = nameEnd + zip.readUInt16LE(at + 30) + zip.readUInt16LE(at + 32);
  }
  const local = zip.readUInt32LE(at + 42);
  const start = local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28);
  const xml = inflateRawSync(zip.subarray(start, start + zip.readUInt32LE(at + 20))).toString("utf8");
  const characters: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
  return xml
    .replace(/<\/w:p>/g, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&(\w+);/g, (entity, name: string) => characters[name] ?? entity);
}

describe("who may call it", () => {
  let owner: TestUser;
  let other: TestUser;
  let unverified: TestUser;
  let mine: Activity;
  beforeAll(async () => {
    [owner, other, unverified] = await Promise.all([createUser(), createUser(), createUser({ verified: false })]);
    mine = await add(owner, { title: "Mine", organisation: "Private society" });
  });

  const routes = (id: string): [method: string, path: string, body?: object][] => [
    ["GET", LIST],
    ["POST", LIST, { category: "club", title: "New" }],
    ["GET", `${LIST}/${id}`],
    ["PATCH", `${LIST}/${id}`, { title: "Changed" }],
    ["DELETE", `${LIST}/${id}`],
    ["POST", EXPORT, { ids: [id], format: "text" }],
    ["POST", EXPORT, { ids: [id], format: "docx" }],
  ];

  it("needs a session, and a verified email", async () => {
    for (const [method, path, body] of routes(mine.id)) {
      const visitor = await new Client().call(method, path, body);
      expect([visitor.status, visitor.error?.code], `${method} ${path}`).toEqual([401, "unauthenticated"]);
      const early = await unverified.client.call(method, path, body);
      expect([early.status, early.error?.code], `${method} ${path}`).toEqual([403, "email_unverified"]);
    }
    expect((await stored(mine.id))?.title).toBe("Mine");
  });

  it("needs a CSRF token to change anything", async () => {
    for (const [method, path, body] of routes(mine.id).filter(([method]) => method !== "GET")) {
      const answer = await owner.client.call(method, path, body, { csrf: false });
      expect([answer.status, answer.error?.code], `${method} ${path}`).toEqual([403, "csrf_invalid"]);
    }
    expect((await stored(mine.id))?.title).toBe("Mine");
    expect(await total(owner.id)).toBe(1);
  });

  it("keeps one student out of another's activities", async () => {
    for (const [method, path, body] of routes(mine.id).filter(([, path]) => path !== LIST)) {
      const theirs = await other.client.call(method, path, body);
      const nothing = randomUUID();
      const missing = await other.client.call(
        method,
        path.replace(mine.id, nothing),
        body && { ...body, ...("ids" in body && { ids: [nothing] }) },
      );
      expect([theirs.status, theirs.error?.code], `${method} ${path}`).toEqual([404, "not_found"]);
      expect(theirs.text).toBe(missing.text);
    }
    expect((await other.client.get<Activity[]>(LIST)).data).toEqual([]);
    expect(await stored(mine.id)).toMatchObject({ title: "Mine", userId: owner.id });

    expect((await owner.client.get<Activity>(`${LIST}/${mine.id}`)).data).toEqual(mine);
    expect((await owner.client.patch<Activity>(`${LIST}/${mine.id}`, { title: "Mine still" })).data.title).toBe("Mine still");
  });

  it("does not export a mix of own and foreign activities", async () => {
    // Not `other`, who has used up the files of this minute above.
    const third = await createUser();
    const theirs = await add(third, { title: "Theirs" });
    for (const format of ["text", "docx"]) {
      const answer = await third.client.post(EXPORT, { ids: [theirs.id, mine.id], format });
      expect([answer.status, answer.error?.code]).toEqual([404, "not_found"]);
      expect(answer.text).not.toMatch(/Mine|Private society|Theirs/);
    }
    expect((await third.client.post(EXPORT, { ids: [theirs.id], format: "text" })).status).toBe(200);
  });

  it("refuses unknown fields, so an activity cannot be given to someone else", async () => {
    const extra = { userId: other.id };
    const answers = await Promise.all([
      owner.client.post(LIST, { category: "club", title: "X", ...extra }),
      owner.client.patch(`${LIST}/${mine.id}`, extra),
      owner.client.post(EXPORT, { ids: [mine.id], format: "text", ...extra }),
      owner.client.get(`${LIST}?userId=${other.id}`),
      owner.client.get(`${LIST}/${mine.id}?userId=${other.id}`),
      owner.client.delete(`${LIST}/${mine.id}`, extra),
    ]);
    for (const answer of answers) {
      expect([answer.status, Object.keys(answer.error?.fields ?? {})]).toEqual([400, ["userId"]]);
    }
    expect((await stored(mine.id))?.userId).toBe(owner.id);
  });

  it("lets the owner delete it, once", async () => {
    expect((await owner.client.delete(`${LIST}/${mine.id}`)).status).toBe(200);
    expect(await stored(mine.id)).toBeUndefined();
    expect((await owner.client.delete(`${LIST}/${mine.id}`)).status).toBe(404);
  });
});

describe("writing", () => {
  let user: TestUser;
  beforeAll(async () => {
    user = await createUser();
  });

  it("saves everything as typed, trimmed, without empty points", async () => {
    const impact = ['Said "hi", {a,b} \\ NULL', "NULL", "قاد فريقًا من 12", "🚀 50%"];
    const saved = await add(user, {
      category: "research",
      title: "  Assistant 🔬 ",
      organisation: "جامعة دبي",
      startDate: "2024-02-29",
      endDate: "2024-02-29",
      description: "one\ntwo",
      impact: ["  ", ...impact, ""],
    });
    expect(saved).toEqual({
      id: saved.id,
      category: "research",
      title: "Assistant 🔬",
      organisation: "جامعة دبي",
      startDate: "2024-02-29",
      endDate: "2024-02-29",
      description: "one\ntwo",
      impact,
      createdAt: new Date(saved.createdAt).toISOString(),
      updatedAt: new Date(saved.updatedAt).toISOString(),
    });
    expect((await user.client.get<Activity>(`${LIST}/${saved.id}`)).data).toEqual(saved);
  });

  it("fills in what is left out", async () => {
    expect(await add(user)).toMatchObject({ organisation: "", startDate: null, endDate: null, description: "", impact: [] });
  });

  it.each([
    [{ title: "   " }, "title", "Enter a title."],
    [{ title: "x".repeat(121) }, "title", "Use 120 characters or fewer."],
    [{ category: "sport" }, "category", "Choose a category."],
    [{ organisation: "x".repeat(121) }, "organisation", "Use 120 characters or fewer."],
    [{ description: "x".repeat(2001) }, "description", "Use 2,000 characters or fewer."],
    [{ impact: ["ok", "x".repeat(241)] }, "impact.1", "Use 240 characters or fewer."],
    [{ impact: Array(9).fill("x") }, "impact", "You can add up to 8 points."],
    [{ startDate: "2025-02-29" }, "startDate", "Choose a date."],
    [{ startDate: "0000-01-01" }, "startDate", "Choose a date."],
    [{ startDate: "2025-02-02", endDate: "2025-02-01" }, "endDate", "The end date must be the same as the start date, or later."],
    [{ endDate: "2025-02-01" }, "startDate", "Choose a start date too, or clear the end date."],
  ])("refuses %o", async (fields, field, message) => {
    const answer = await user.client.post(LIST, { category: "club", title: "X", ...fields });
    expect([answer.status, answer.error?.fields]).toEqual([400, { [field]: message }]);
  });

  it("lists newest first: still going on, latest end, latest start, no dates", async () => {
    const student = await createUser();
    await add(student, { title: "no dates" });
    await add(student, { title: "ended 2024", startDate: "2020-01-01", endDate: "2024-01-01" });
    await add(student, { title: "going on since 2022", startDate: "2022-01-01" });
    await add(student, { title: "ended 2025", startDate: "2023-01-01", endDate: "2025-01-01" });
    await add(student, { title: "going on since 2024", startDate: "2024-01-01", endDate: null });
    const list = await student.client.get<Activity[]>(LIST);
    expect(list.data.map(({ title }) => title)).toEqual([
      "going on since 2024",
      "going on since 2022",
      "ended 2025",
      "ended 2024",
      "no dates",
    ]);
  });

  describe("changing the dates", () => {
    let path: string;
    const change = async (body: object) => {
      const answer = await user.client.patch<Activity>(path, body);
      return answer.error?.fields ?? [answer.data.startDate, answer.data.endDate];
    };
    beforeAll(async () => {
      path = `${LIST}/${(await add(user, { startDate: "2025-01-10", endDate: "2025-03-01", impact: ["kept"] })).id}`;
    });

    it("checks the new date against the saved one", async () => {
      const late = { endDate: "The end date must be the same as the start date, or later." };
      expect(await change({ startDate: "2025-03-02" })).toEqual(late);
      expect(await change({ endDate: "2025-01-09" })).toEqual(late);
      expect(await change({ startDate: null })).toEqual({ startDate: "Choose a start date too, or clear the end date." });
      expect((await user.client.get<Activity>(path)).data).toMatchObject({ startDate: "2025-01-10", endDate: "2025-03-01" });
      expect(await change({ startDate: "2025-04-01", endDate: "2025-04-01" })).toEqual(["2025-04-01", "2025-04-01"]);
    });

    it("clears dates with null, and refuses an end without a start", async () => {
      expect(await change({ endDate: null })).toEqual(["2025-04-01", null]);
      expect(await change({ startDate: null })).toEqual([null, null]);
      expect(await change({ endDate: "2025-04-01" })).toEqual({ startDate: "Choose a start date too, or clear the end date." });
    });

    it("leaves everything else alone", async () => {
      const before = (await user.client.get<Activity>(path)).data;
      expect((await user.client.patch(path, {})).data).toEqual(before);
      const after = (await user.client.patch<Activity>(path, { organisation: "New" })).data;
      expect(after).toEqual({ ...before, organisation: "New", updatedAt: after.updatedAt });
      expect(after.updatedAt > before.updatedAt).toBe(true);
    });

    it("does not let two changes at once leave dates that do not fit", async () => {
      await change({ startDate: "2025-01-01", endDate: "2025-12-31" });
      await Promise.all([change({ startDate: "2025-10-01" }), change({ endDate: "2025-02-01" })]);
      const { startDate, endDate } = (await user.client.get<Activity>(path)).data;
      expect([startDate, endDate]).toBeOneOf([["2025-10-01", "2025-12-31"], ["2025-01-01", "2025-02-01"]]);
    });
  });

  it("stops at 1000 activities, also when several arrive at once", async () => {
    const student = await createUser();
    await db().insert(activities).values(
      Array.from({ length: 997 }, (_, n) => ({ userId: student.id, category: "other" as const, title: `Old ${n}` })),
    );
    const answers = await Promise.all(
      Array.from({ length: 10 }, (_, n) => student.client.post(LIST, { category: "club", title: `New ${n}` })),
    );
    const refused = answers.filter((answer) => answer.status !== 200);
    expect(refused).toHaveLength(7);
    for (const { status, error } of refused) {
      expect([status, error]).toEqual([
        409,
        { code: "limit_reached", message: "You have 1,000 activities, the most you can keep. Delete old ones first." },
      ]);
    }
    expect(await total(student.id)).toBe(1000);
  });
});

describe("export", () => {
  let user: TestUser;
  let ids: string[];
  const expected = [
    "Clubs and societies",
    "",
    'Head of "Design" & Media, نادي الروبوت (Sep 2025 to Present)',
    "- Led 12 people 🚀",
    "- زاد عدد الأعضاء 40%",
    "",
    "Certifications",
    "",
    "First aid <basic> (Mar 2025)",
    "Two days\nWith an exam",
  ].join("\n");
  beforeAll(async () => {
    user = await createUser();
    const certificate = await add(user, {
      category: "certification",
      title: "First aid <basic>",
      startDate: "2025-03-01",
      endDate: "2025-03-02",
      description: "Two days\nWith an exam",
    });
    const club = await add(user, {
      title: 'Head of "Design" & Media',
      organisation: "نادي الروبوت",
      startDate: "2025-09-01",
      impact: ["Led 12 people 🚀", "زاد عدد الأعضاء 40%"],
      description: "Left out",
    });
    await add(user, { title: "Not chosen" });
    ids = [certificate.id, club.id];
  });

  it("gives the CV text of the chosen ones, each once", async () => {
    const answer = await user.client.post(EXPORT, { ids: [...ids, ids[0]?.toUpperCase()], format: "text" });
    expect([answer.status, answer.data]).toEqual([200, { text: expected }]);
  });

  it("gives a Word file with the same text", async () => {
    const response = await download(user.client, ids);
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe(DOCX);
    expect(response.headers.get("content-disposition")).toBe('attachment; filename="activities.docx"');
    expect(response.headers.get("cache-control")).toBe("no-store");
    const text = documentText(Buffer.from(await response.arrayBuffer()));
    expect(text.trim()).toBe(expected.replace(/^- /gm, "").replace(/\n+/g, "\n"));
  });

  it.each([
    [{ ids: [], format: "text" }, { ids: "Choose at least one activity." }],
    [{ ids: Array.from({ length: 101 }, () => randomUUID()), format: "text" }, { ids: "Choose up to 100 activities at a time." }],
    [{ ids: [randomUUID()], format: "pdf" }, { format: "Choose text or a Word file." }],
  ])("refuses a bad choice %#", async (body, fields) => {
    // A new student each time: five files a minute is the limit.
    const answer = await (await createUser()).client.post(EXPORT, body);
    expect([answer.status, answer.error?.fields]).toEqual([400, fields]);
  });

  it("refuses an id that is not one", async () => {
    const answer = await (await createUser()).client.post(EXPORT, { ids: ["x' or 1=1"], format: "text" });
    expect([answer.status, Object.keys(answer.error?.fields ?? {})]).toEqual([400, ["ids.0"]]);
  });

  it("takes 100 at once, and at most 5 requests a minute, apart from search", async () => {
    const student = await createUser();
    const rows = await db()
      .insert(activities)
      .values(Array.from({ length: 100 }, (_, n) => ({ userId: student.id, category: "other" as const, title: `T${n}` })))
      .returning({ id: activities.id });
    const all = rows.map(({ id }) => id);
    expect((await student.client.post<{ text: string }>(EXPORT, { ids: all, format: "text" })).data.text).toContain("T99");
    const token = (await student.client.get<{ token: string }>("/api/auth/csrf")).data.token;
    const headers = { "x-csrf-token": token };
    const answers = await Promise.all([
      ...Array.from({ length: 9 }, () => student.client.post(EXPORT, { ids: [all[0]], format: "text" }, { headers })),
      ...Array.from({ length: 14 }, () => student.client.get("/api/search?q=T1")),
    ]);
    const refused = answers.filter((answer) => answer.status === 429);
    // Four of the nine got through after the first one above. No search was refused.
    expect(refused).toHaveLength(5);
    expect(answers.slice(9).map(({ status }) => status)).toEqual(Array(14).fill(200));
    for (const { error, headers: sent } of refused) {
      expect(error?.code).toBe("rate_limited");
      expect(Number(sent.get("retry-after"))).toBeGreaterThan(0);
      expect(Number(sent.get("retry-after"))).toBeLessThanOrEqual(60);
    }
    expect((await student.client.get(LIST)).status).toBe(200);
  });
});
