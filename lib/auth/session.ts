import "server-only";
import { and, eq, gt, lt, sql } from "drizzle-orm";
import { sessions, users } from "@/db/schema";
import { db, type Executor } from "@/lib/db";
import { readSessionCookie, SESSION_MAX_DAYS } from "@/lib/http/cookies";
import { randomToken, sha256 } from "@/lib/http/crypto";

const IDLE_EXPIRY = sql`least(now() + interval '7 days', ${sessions.absoluteExpiresAt})`;
const TOUCH_AFTER = sql`now() - interval '5 minutes'`;

/** The signed-in person. Never holds the password hash. */
export interface SessionUser {
  id: string;
  username: string;
  email: string;
  emailVerifiedAt: Date | null;
  timezone: string;
  weekStart: number;
  defaultMinAttendance: number;
  defaultReminderOffsets: number[];
  emailReminders: boolean;
  onboardedAt: Date | null;
}

export interface Session {
  tokenHash: string;
  user: SessionUser;
}

/** The live session named by the request's cookie, or null. The only source of a user id. */
export async function readSession(headers: Headers): Promise<Session | null> {
  const token = readSessionCookie(headers);
  if (!token) return null;
  const tokenHash = sha256(token);
  const live = and(
    eq(sessions.tokenHash, tokenHash),
    gt(sessions.idleExpiresAt, sql`now()`),
    gt(sessions.absoluteExpiresAt, sql`now()`),
  );
  const [row] = await db()
    .select({
      quiet: sql<boolean>`${sessions.lastSeenAt} < ${TOUCH_AFTER}`,
      user: {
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
      },
    })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(live);
  if (!row) return null;
  if (row.quiet) {
    await db()
      .update(sessions)
      .set({ lastSeenAt: sql`now()`, idleExpiresAt: IDLE_EXPIRY })
      .where(and(live, lt(sessions.lastSeenAt, TOUCH_AFTER)));
  }
  return { tokenHash, user: row.user };
}

/**
 * Starts a session and returns the raw token. Put it in `sessionCookie(token)` and nowhere else.
 * Also clears this user's expired sessions.
 */
export async function createSession(userId: string, executor: Executor = db()): Promise<string> {
  const token = randomToken();
  await executor.delete(sessions).where(
    and(
      eq(sessions.userId, userId),
      sql`least(${sessions.idleExpiresAt}, ${sessions.absoluteExpiresAt}) <= now()`,
    ),
  );
  await executor.insert(sessions).values({
    userId,
    tokenHash: sha256(token),
    idleExpiresAt: sql`now() + interval '7 days'`,
    absoluteExpiresAt: sql`now() + make_interval(days => ${SESSION_MAX_DAYS})`,
  });
  return token;
}

/** For login: starts a session for the user and ends the one sent with the request, whoever owned it. */
export async function rotateSession(request: Request, userId: string, executor: Executor = db()): Promise<string> {
  const previous = readSessionCookie(request.headers);
  return executor.transaction(async (tx) => {
    if (previous) await tx.delete(sessions).where(eq(sessions.tokenHash, sha256(previous)));
    return createSession(userId, tx);
  });
}

/** For logout. `tokenHash` is `session.tokenHash` from the route context. */
export async function deleteSession(tokenHash: string): Promise<void> {
  await db().delete(sessions).where(eq(sessions.tokenHash, tokenHash));
}

/** For password reset, and before createSession() on password change. Pass the same transaction. */
export async function deleteAllSessions(userId: string, executor: Executor = db()): Promise<void> {
  await executor.delete(sessions).where(eq(sessions.userId, userId));
}
