import "server-only";
import { randomInt, randomUUID } from "node:crypto";
import { and, eq, gte, sql } from "drizzle-orm";
import { authTokens, emailUsage, users } from "@/db/schema";
import { db, type Transaction } from "@/lib/db";
import { accountExists, chooseNewPassword, confirmEmail, passwordChanged, usernameChanged } from "@/lib/email/templates/auth";
import type { Mail } from "@/lib/email/templates/layout";
import { sendEmail } from "@/lib/email/transport";
import { env } from "@/lib/env";
import { sha256 } from "@/lib/http/crypto";
import { ApiError } from "@/lib/http/errors";
import { canonicalTimeZone } from "@/lib/schemas/account";
import {
  LINK_NOT_VALID,
  PASSWORD_NOT_THIS_ACCOUNT,
  type LoginInput,
  type NextPage,
  type SignupInput,
  type VerifyEmailInput,
} from "@/lib/schemas/auth";
import { hashPassword, passwordProblem, verifyPassword } from "./password";
import { deleteAllSessions, rotateSession } from "./session";
import { consumeToken, issueToken, type TokenPurpose } from "./tokens";

/**
 * What happens behind the /api/auth routes. signUp, resendVerification and requestPasswordReset depend
 * on whether an account exists: call them only inside background(), after the answer has gone out.
 */

const NAME_TRIES = 20;

async function send(to: string, mail: Mail): Promise<void> {
  // One key per email: nothing here is sent twice, and the transport logs what goes wrong.
  await sendEmail({ to, ...mail }, { purpose: "account", idempotencyKey: `account/${randomUUID()}` });
}

async function findByEmail(email: string) {
  const [user] = await db()
    .select({
      id: users.id,
      username: users.username,
      email: users.email,
      emailVerifiedAt: users.emailVerifiedAt,
    })
    .from(users)
    .where(eq(users.emailKey, email.toLowerCase()));
  return user;
}

/**
 * Throws 503 `email_paused` when this month's cap is reached. Call it before any account lookup, so the
 * answer is the same for every address. It only reads: sendEmail() takes from the allowance.
 */
export async function assertEmailAvailable(): Promise<void> {
  const [full] = await db()
    .select({ month: emailUsage.month })
    .from(emailUsage)
    .where(
      and(
        eq(emailUsage.month, sql`to_char(now() at time zone 'utc', 'YYYY-MM')`),
        gte(emailUsage.sent, env().EMAIL_MONTHLY_CAP),
      ),
    );
  if (full || env().EMAIL_MONTHLY_CAP < 1) throw new ApiError("email_paused");
}

/** Throws 400 with the reason under `field`. It looks only at what was typed, never at other accounts. */
export function assertPasswordAllowed(
  field: "password" | "newPassword",
  password: string,
  identity: { username: string; email: string },
): void {
  const problem = passwordProblem(password, identity);
  if (problem) throw new ApiError("invalid_input", { fields: { [field]: problem } });
}

const withNumber = (name: string): string => `${name.slice(0, 19)}-${String(randomInt(10_000)).padStart(4, "0")}`;

/** Creates the account, or tells the owner of the address that there already is one. In background() only. */
export async function signUp({ username, email, password, timezone }: SignupInput): Promise<void> {
  // First and for everyone, so the server does the heavy work whether the address is known or not.
  const passwordHash = await hashPassword(password);
  let name = username;
  for (let attempt = 0; attempt < NAME_TRIES; attempt++) {
    const existing = await findByEmail(email);
    if (existing?.emailVerifiedAt) return send(existing.email, accountExists());
    if (existing) {
      // The first password stays. Otherwise a stranger who signs up again with this address could have
      // the owner confirm an account with the stranger's password.
      const token = await issueToken(existing.id, "verify_email");
      return send(existing.email, confirmEmail({ username: existing.username, token }));
    }
    const [created] = await db()
      .insert(users)
      .values({
        username: name,
        usernameKey: name.toLowerCase(),
        email,
        emailKey: email.toLowerCase(),
        passwordHash,
        timezone: (timezone && canonicalTimeZone(timezone)) || undefined,
      })
      .onConflictDoNothing()
      .returning({ id: users.id });
    if (created) {
      const token = await issueToken(created.id, "verify_email");
      const mail =
        name === username ? confirmEmail({ username, token }) : usernameChanged({ requested: username, username: name, token });
      return send(email, mail);
    }
    // The name is taken, or a signup at the same moment took the address. The next round finds out which.
    name = withNumber(username);
  }
  throw new Error("No free username was found");
}

/** Sends a new link when the address belongs to an unconfirmed account. In background() only. */
export async function resendVerification(email: string): Promise<void> {
  const user = await findByEmail(email);
  if (!user || user.emailVerifiedAt) return;
  const token = await issueToken(user.id, "verify_email");
  await send(user.email, confirmEmail({ username: user.username, token }));
}

/** Sends a reset link when the address has an account, confirmed or not. In background() only. */
export async function requestPasswordReset(email: string): Promise<void> {
  const user = await findByEmail(email);
  if (!user) return;
  const token = await issueToken(user.id, "reset_password");
  await send(user.email, chooseNewPassword({ username: user.username, token }));
}

export interface SignedIn {
  /** For sessionCookie() only. */
  sessionToken: string;
  next: NextPage;
}

/** The new session token and the page to open, or null for any wrong combination. */
export async function signIn(request: Request, { identifier, password }: LoginInput): Promise<SignedIn | null> {
  const key = identifier.toLowerCase();
  // A username never contains "@", so there is always exactly one lookup.
  const [user] = await db()
    .select({
      id: users.id,
      passwordHash: users.passwordHash,
      emailVerifiedAt: users.emailVerifiedAt,
      onboardedAt: users.onboardedAt,
    })
    .from(users)
    .where(eq(key.includes("@") ? users.emailKey : users.usernameKey, key));
  const correct = await verifyPassword(user?.passwordHash ?? null, password);
  if (!user || !correct) return null;

  const sessionToken = await db().transaction(async (tx) => {
    // Waits for a password reset in progress, and refuses if it changed the password just checked.
    // Without this, a login with the old password could slip in a session that the reset does not see.
    const [current] = await tx
      .select({ id: users.id })
      .from(users)
      .where(and(eq(users.id, user.id), eq(users.passwordHash, user.passwordHash)))
      .for("share");
    return current ? rotateSession(request, user.id, tx) : null;
  });
  if (!sessionToken) return null;
  const next = !user.emailVerifiedAt ? "/check-email" : !user.onboardedAt ? "/welcome" : "/dashboard";
  return { sessionToken, next };
}

/**
 * Uses the token up and returns its owner. Throws 400 with `fields.token` when it is unknown, used,
 * expired or for another purpose. Locks the user before the token, in the order issueToken() does, so
 * a new link requested at the same moment cannot deadlock with this one.
 */
async function redeem(token: string, purpose: TokenPurpose, tx: Transaction) {
  const [owner] = await tx
    .select({ id: users.id, username: users.username, email: users.email, timezone: users.timezone })
    .from(users)
    .innerJoin(authTokens, eq(authTokens.userId, users.id))
    .where(eq(authTokens.tokenHash, sha256(token)))
    .for("no key update", { of: users });
  if (!owner || (await consumeToken(token, purpose, tx)) !== owner.id) {
    throw new ApiError("invalid_input", { fields: { token: LINK_NOT_VALID } });
  }
  return owner;
}

const CONFIRMED = { emailVerifiedAt: sql`coalesce(${users.emailVerifiedAt}, now())` };

/**
 * Confirms the address, ends every session and signs in here. The link proves who owns the address and
 * the password who made the account. With the link alone, a stranger could sign up with a student's
 * address and have the student confirm an account that opens with the stranger's password. A wrong
 * password throws inside the transaction, which gives the link back.
 */
export async function verifyEmail(request: Request, { token, password }: VerifyEmailInput): Promise<SignedIn> {
  return db().transaction(async (tx) => {
    const { id } = await redeem(token, "verify_email", tx);
    // Read after redeem() locked the row, so a reset at the same moment cannot change it any more.
    const [user] = await tx
      .select({ passwordHash: users.passwordHash, onboardedAt: users.onboardedAt })
      .from(users)
      .where(eq(users.id, id));
    if (!(await verifyPassword(user?.passwordHash ?? null, password))) {
      throw new ApiError("invalid_credentials", {
        message: PASSWORD_NOT_THIS_ACCOUNT,
        fields: { password: PASSWORD_NOT_THIS_ACCOUNT },
      });
    }
    await tx.update(users).set(CONFIRMED).where(eq(users.id, id));
    await deleteAllSessions(id, tx);
    const sessionToken = await rotateSession(request, id, tx);
    return { sessionToken, next: user?.onboardedAt ? "/dashboard" : "/welcome" };
  });
}

/**
 * Sets the password, ends every session and cancels every outstanding link. The link came by email, so
 * it also confirms the address. A refused password throws inside the transaction, which gives the link back.
 */
export async function resetPassword(token: string, password: string): Promise<PasswordOwner> {
  return db().transaction(async (tx) => {
    const user = await redeem(token, "reset_password", tx);
    assertPasswordAllowed("password", password, user);
    const passwordHash = await hashPassword(password);
    await tx.update(users).set({ passwordHash, ...CONFIRMED }).where(eq(users.id, user.id));
    await deleteAllSessions(user.id, tx);
    await tx.delete(authTokens).where(eq(authTokens.userId, user.id));
    return user;
  });
}

export interface PasswordOwner {
  username: string;
  email: string;
  timezone: string;
}

/** Tells the owner. Call it in background(): a full email cap must not stop a password change. */
export const sendPasswordChanged = ({ username, email, timezone }: PasswordOwner, changedAt: Date): Promise<void> =>
  send(email, passwordChanged({ username, timezone, changedAt }));
