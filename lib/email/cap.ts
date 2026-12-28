import "server-only";
import { and, eq, gt, lt, sql } from "drizzle-orm";
import { emailUsage } from "@/db/schema";
import { db } from "@/lib/db";
import { env } from "@/lib/env";

/** "account" is verification, reset and other mail the user asked for. "reminder" stops at 80% of the cap. */
export type EmailPurpose = "account" | "reminder";

/**
 * Takes one email out of this month's allowance (UTC). Returns the month it was taken from, or null
 * when the cap is reached. One atomic statement, so parallel calls cannot pass the cap.
 */
export async function reserveEmail(purpose: EmailPurpose): Promise<string | null> {
  const cap = env().EMAIL_MONTHLY_CAP;
  const limit = purpose === "reminder" ? Math.floor(cap * 0.8) : cap;
  if (limit < 1) return null;
  const [row] = await db()
    .insert(emailUsage)
    .values({ month: sql`to_char(now() at time zone 'utc', 'YYYY-MM')`, sent: 1 })
    .onConflictDoUpdate({
      target: emailUsage.month,
      set: { sent: sql`${emailUsage.sent} + 1` },
      setWhere: lt(emailUsage.sent, limit),
    })
    .returning({ month: emailUsage.month });
  return row?.month ?? null;
}

/** Gives one back after the provider refused the email. */
export async function releaseEmail(month: string): Promise<void> {
  await db()
    .update(emailUsage)
    .set({ sent: sql`${emailUsage.sent} - 1` })
    .where(and(eq(emailUsage.month, month), gt(emailUsage.sent, 0)));
}
