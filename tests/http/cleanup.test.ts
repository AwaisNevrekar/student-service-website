import { randomUUID } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { afterAll, describe, expect, it } from "vitest";
import { authTokens, notifications, sessions, users } from "@/db/schema";
import { issueToken } from "@/lib/auth/tokens";
import type { CleanUp } from "@/lib/data/cleanup";
import { db } from "@/lib/db";
import { BASE, cleanUp, createUser } from "../support/app";

/** The clean-up at the end of the scheduled job, through its real route. The rule for accounts: account.test.ts. */
afterAll(cleanUp);

describe("clean-up", () => {
  it("removes old sessions, links, notifications and unconfirmed accounts, and nothing that is still needed", async () => {
    const [user, waiting] = [await createUser(), await createUser({ verified: false })];
    await db().update(users).set({ createdAt: sql`now() - interval '8 days'` }).where(eq(users.id, waiting.id));

    // One of each kind just past its limit, and one just inside it.
    await db().insert(sessions).values([
      { userId: user.id, tokenHash: `idle-${randomUUID()}`, idleExpiresAt: sql`now() - interval '1 second'`, absoluteExpiresAt: sql`now() + interval '1 day'` },
      { userId: user.id, tokenHash: `live-${randomUUID()}`, idleExpiresAt: sql`now() + interval '1 hour'`, absoluteExpiresAt: sql`now() + interval '1 hour'` },
    ]);
    await issueToken(user.id, "verify_email");
    await db().update(authTokens).set({ expiresAt: sql`now() - interval '25 hours'` }).where(eq(authTokens.userId, user.id));
    await issueToken(user.id, "reset_password");
    await db().update(authTokens).set({ expiresAt: sql`now() - interval '23 hours'` }).where(sql`user_id = ${user.id} and purpose = 'reset_password'`);
    const notification = (title: string, age: string) => ({
      userId: user.id, kind: "reminder" as const, title, body: "", dedupeKey: randomUUID(), createdAt: sql`now() - ${age}::interval`,
    });
    await db().insert(notifications).values([notification("old", "91 days"), notification("recent", "89 days")]);

    const response = await fetch(`${BASE}/api/cron/reminders`, { headers: { authorization: `Bearer ${process.env.CRON_SECRET}` } });
    expect(response.status).toBe(200);
    const { cleaned } = ((await response.json()) as { data: { cleaned: CleanUp } }).data;
    expect(cleaned).toEqual({
      accounts: expect.any(Number), sessions: expect.any(Number), links: expect.any(Number), notifications: expect.any(Number),
    });

    const hashes = (await db().select().from(sessions).where(eq(sessions.userId, user.id))).map(({ tokenHash }) => tokenHash);
    expect(hashes.some((hash) => hash.startsWith("live-"))).toBe(true);
    expect(hashes.some((hash) => hash.startsWith("idle-"))).toBe(false);
    expect(hashes).toHaveLength(2); // the live one and the one the student is signed in with
    const links = await db().select().from(authTokens).where(eq(authTokens.userId, user.id));
    expect(links.map(({ purpose }) => purpose)).toEqual(["reset_password"]);
    const kept = await db().select().from(notifications).where(eq(notifications.userId, user.id));
    expect(kept.map(({ title }) => title)).toEqual(["recent"]);
    expect(await db().$count(users, eq(users.id, waiting.id))).toBe(0);
    expect((await user.client.patch("/api/account", {})).status).toBe(200);
  });
});
