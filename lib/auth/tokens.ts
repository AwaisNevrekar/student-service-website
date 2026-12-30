import "server-only";
import { and, eq, gt, isNull, sql } from "drizzle-orm";
import { authTokens, users } from "@/db/schema";
import { db, type Executor } from "@/lib/db";
import { isToken, randomToken, sha256 } from "@/lib/http/crypto";

export type TokenPurpose = (typeof authTokens.purpose.enumValues)[number];

/** Creates a 60-minute, single-use token and cancels older ones with the same purpose. Goes in an email only. */
export async function issueToken(
  userId: string,
  purpose: TokenPurpose,
  executor: Executor = db(),
): Promise<string> {
  const token = randomToken();
  await executor.transaction(async (tx) => {
    // Locks the user row, so two requests at once cannot both leave a live token behind.
    await tx.select({ id: users.id }).from(users).where(eq(users.id, userId)).for("no key update");
    await tx.delete(authTokens).where(and(eq(authTokens.userId, userId), eq(authTokens.purpose, purpose)));
    await tx.insert(authTokens).values({
      userId,
      purpose,
      tokenHash: sha256(token),
      expiresAt: sql`now() + interval '60 minutes'`,
    });
  });
  return token;
}

/** Matches the row of a token that would still work. */
export const isLive = (token: string, purpose: TokenPurpose) =>
  and(
    eq(authTokens.tokenHash, sha256(token)),
    eq(authTokens.purpose, purpose),
    isNull(authTokens.usedAt),
    gt(authTokens.expiresAt, sql`now()`),
  );

/**
 * Uses a token up and returns its user id, or null when it is unknown, expired, used or for another
 * purpose. One atomic statement, so it succeeds once however many requests arrive together. Pass the
 * transaction that also applies the change, so a failure there gives the token back.
 */
export async function consumeToken(
  token: string,
  purpose: TokenPurpose,
  executor: Executor = db(),
): Promise<string | null> {
  if (!isToken(token)) return null;
  const [row] = await executor
    .update(authTokens)
    .set({ usedAt: sql`now()` })
    .where(isLive(token, purpose))
    .returning({ userId: authTokens.userId });
  return row?.userId ?? null;
}
