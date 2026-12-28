import "server-only";
import { and, eq, inArray, isNull, lt, sql } from "drizzle-orm";
import { authTokens, users } from "@/db/schema";
import { verifyPassword, hashPassword } from "@/lib/auth/password";
import { createSession, deleteAllSessions, type SessionUser } from "@/lib/auth/session";
import { db } from "@/lib/db";
import type { ChangePasswordInput, UpdateAccountInput } from "@/lib/schemas/account";
import { keepAllDayDates } from "./events";

/** The same shape as requireUser() gives, so a screen can use either. Null when the account is gone. */
export async function updateAccount(
  userId: string,
  { onboarded, ...settings }: UpdateAccountInput,
): Promise<SessionUser | null> {
  return db().transaction(async (tx) => {
    // Locked first, as lib/data/events.ts does, so no event is saved with the old zone in the meantime.
    const [current] = await tx
      .select({ timezone: users.timezone })
      .from(users)
      .where(eq(users.id, userId))
      .for("no key update");
    if (!current) return null;
    const [user] = await tx
      .update(users)
      .set({
        ...settings,
        updatedAt: new Date(),
        ...(onboarded && { onboardedAt: sql`coalesce(${users.onboardedAt}, now())` }),
      })
      .where(eq(users.id, userId))
      .returning({
        id: users.id,
        username: users.username,
        email: users.email,
        emailVerifiedAt: users.emailVerifiedAt,
        timezone: users.timezone,
        weekStart: users.weekStart,
        defaultMinAttendance: users.defaultMinAttendance,
        defaultReminderOffsets: users.defaultReminderOffsets,
        emailReminders: users.emailReminders,
        onboardedAt: users.onboardedAt,
      });
    if (user && user.timezone !== current.timezone) {
      await keepAllDayDates(tx, userId, current.timezone, user.timezone);
    }
    return user ?? null;
  });
}

/**
 * Matches this user while the password is still the one that was just checked, or null when it was wrong.
 * A reset that finishes in between makes the write below miss, instead of being overwritten by it.
 */
async function withPassword(userId: string, password: string) {
  const [user] = await db().select({ hash: users.passwordHash }).from(users).where(eq(users.id, userId));
  const correct = await verifyPassword(user?.hash ?? null, password);
  return user && correct ? and(eq(users.id, userId), eq(users.passwordHash, user.hash)) : null;
}

/**
 * Ends every session, cancels outstanding reset links and starts one new session. Returns its token, or
 * null when the current password is wrong. Check the new password with assertPasswordAllowed() first.
 */
export async function changePassword(
  userId: string,
  { currentPassword, newPassword }: ChangePasswordInput,
): Promise<string | null> {
  const owner = await withPassword(userId, currentPassword);
  if (!owner) return null;
  const passwordHash = await hashPassword(newPassword);
  return db().transaction(async (tx) => {
    const changed = await tx.update(users).set({ passwordHash }).where(owner).returning({ id: users.id });
    if (changed.length === 0) return null;
    await deleteAllSessions(userId, tx);
    await tx.delete(authTokens).where(and(eq(authTokens.userId, userId), eq(authTokens.purpose, "reset_password")));
    return createSession(userId, tx);
  });
}

/** Removes the user; the database removes everything that belongs to them. False when the password is wrong. */
export async function deleteAccount(userId: string, password: string): Promise<boolean> {
  const owner = await withPassword(userId, password);
  if (!owner) return false;
  const deleted = await db().delete(users).where(owner).returning({ id: users.id });
  return deleted.length > 0;
}

const CLEAN_UP_BATCH = 100;
const CLEAN_UP_BATCHES = 10;

/**
 * For the scheduled job: deletes accounts that were never confirmed within 7 days of signup, so nobody
 * can hold a username or someone else's address for good. At most 1,000 a call; the next one goes on.
 * Returns how many it deleted.
 */
export async function deleteUnconfirmedAccounts(): Promise<number> {
  let total = 0;
  for (let batch = 0; batch < CLEAN_UP_BATCHES; batch++) {
    const deleted = await db().transaction(async (tx) => {
      // Skips an account that is being confirmed right now. Once locked, a confirmation waits, and then
      // finds that the link is gone.
      const due = await tx
        .select({ id: users.id })
        .from(users)
        .where(and(isNull(users.emailVerifiedAt), lt(users.createdAt, sql`now() - interval '7 days'`)))
        .orderBy(users.createdAt)
        .limit(CLEAN_UP_BATCH)
        .for("update", { skipLocked: true });
      if (due.length > 0) await tx.delete(users).where(inArray(users.id, due.map(({ id }) => id)));
      return due.length;
    });
    total += deleted;
    if (deleted < CLEAN_UP_BATCH) break;
  }
  return total;
}
