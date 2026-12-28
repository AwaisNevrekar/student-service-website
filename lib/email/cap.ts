import "server-only";
import { and, eq, gt, lt, sql } from "drizzle-orm";
import { emailUsage } from "@/db/schema";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { log } from "@/lib/log";

/**
 * "signup" is every email to an address that nobody has confirmed, because anyone can ask for those. It has a
 * share of its own, 40% of the cap, and stops when 90% of the cap is gone, whoever used it. "account" is mail a
 * confirmed student asked for, such as a password reset: the last 10% is for that alone. "reminder" stops at 80%.
 */
export type EmailPurpose = "account" | "signup" | "reminder";

const THIS_MONTH = sql`to_char(now() at time zone 'utc', 'YYYY-MM')`;

function limits() {
  const cap = env().EMAIL_MONTHLY_CAP;
  const part = (percent: number) => Math.floor((cap * percent) / 100);
  const stopAt: Record<EmailPurpose, number> = { account: cap, signup: part(90), reminder: part(80) };
  return { cap, stopAt, signupShare: part(40) };
}

/** Whether there is room left, without taking any. Says nothing about a single address. */
export async function hasEmailRoom(purpose: "account" | "signup"): Promise<boolean> {
  const { stopAt, signupShare } = limits();
  if (stopAt[purpose] < 1 || (purpose === "signup" && signupShare < 1)) return false;
  const [used] = await db()
    .select({ sent: emailUsage.sent, signupSent: emailUsage.signupSent })
    .from(emailUsage)
    .where(eq(emailUsage.month, THIS_MONTH));
  return !used || (used.sent < stopAt[purpose] && (purpose !== "signup" || used.signupSent < signupShare));
}

/**
 * Takes one email out of this month's allowance (UTC). Returns the month it was taken from, or null
 * when the cap or the share is used up. One atomic statement, so parallel calls cannot pass either.
 */
export async function reserveEmail(purpose: EmailPurpose): Promise<string | null> {
  const { cap, stopAt, signupShare } = limits();
  const limit = stopAt[purpose];
  const isSignup = purpose === "signup";
  if (limit < 1 || (isSignup && signupShare < 1)) return null;
  const signupSent = isSignup ? 1 : 0;
  const [row] = await db()
    .insert(emailUsage)
    .values({ month: THIS_MONTH, sent: 1, signupSent })
    .onConflictDoUpdate({
      target: emailUsage.month,
      set: { sent: sql`${emailUsage.sent} + 1`, signupSent: sql`${emailUsage.signupSent} + ${signupSent}` },
      setWhere: and(lt(emailUsage.sent, limit), isSignup ? lt(emailUsage.signupSent, signupShare) : undefined),
    })
    .returning({ month: emailUsage.month, sent: emailUsage.sent, signupSent: emailUsage.signupSent });
  if (!row) return null;
  warnAt("cap", row.sent, cap);
  if (isSignup) warnAt("signup_share", row.signupSent, signupShare);
  return row.month;
}

/** Gives one back after the provider refused the email. */
export async function releaseEmail(month: string, purpose: EmailPurpose): Promise<void> {
  await db()
    .update(emailUsage)
    .set({
      sent: sql`${emailUsage.sent} - 1`,
      ...(purpose === "signup" && { signupSent: sql`greatest(${emailUsage.signupSent} - 1, 0)` }),
    })
    .where(and(eq(emailUsage.month, month), gt(emailUsage.sent, 0)));
}

/**
 * Tells the owner in time. The statement above hands out every number once, so there is one line for each,
 * and a second one only when the email with exactly that number was refused and given back.
 */
function warnAt(limit: "cap" | "signup_share", used: number, max: number): void {
  for (const percent of [50, 100]) {
    if (used === Math.ceil((max * percent) / 100)) log.error("mail_cap_warning", { limit, percent, used, max });
  }
}
