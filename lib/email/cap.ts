import "server-only";
import { and, eq, gt, sql } from "drizzle-orm";
import { emailUsage } from "@/db/schema";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { log } from "@/lib/log";

/**
 * "signup" is every email to an address that nobody has confirmed, because anyone can ask for those. It stops at
 * 90% of each cap. "account" is mail to a confirmed student, such as a password reset: the last 10% is for that alone.
 */
export type EmailPurpose = "account" | "signup";

/** Days and months are UTC, as at Resend. */
const NOW = sql`now() at time zone 'utc'`;
const THIS_MONTH = sql`to_char(${NOW}, 'YYYY-MM')`;
const TODAY = sql`(${NOW})::date`;

function limits(purpose: EmailPurpose) {
  const { EMAIL_DAILY_CAP: day, EMAIL_MONTHLY_CAP: month } = env();
  const part = (cap: number) => (purpose === "signup" ? Math.floor((cap * 90) / 100) : cap);
  return { day: part(day), month: part(month) };
}

/** Whether there is room left, without taking any. Says nothing about a single address. */
export async function hasEmailRoom(purpose: EmailPurpose): Promise<boolean> {
  const limit = limits(purpose);
  const [used] = await db()
    .select({
      month: emailUsage.sent,
      day: sql<number>`case when ${emailUsage.day} < ${TODAY} then 0 else ${emailUsage.daySent} end`,
    })
    .from(emailUsage)
    .where(eq(emailUsage.month, THIS_MONTH));
  return (used?.month ?? 0) < limit.month && (used?.day ?? 0) < limit.day;
}

/** Where an email was counted. */
export interface Reservation {
  month: string;
  day: string;
}

/**
 * Takes one email out of the allowance of this day and this month, or returns null when one of them is used up. One
 * atomic statement, so parallel calls cannot pass either.
 */
export async function reserveEmail(purpose: EmailPurpose): Promise<Reservation | null> {
  const limit = limits(purpose);
  // The first email of a month meets no row to compare with.
  if (limit.day < 1 || limit.month < 1) return null;
  // Only a later day starts at zero. A call from just before midnight may arrive after one from just after it.
  const isNewDay = sql`${emailUsage.day} < excluded.day`;
  const [row] = await db()
    .insert(emailUsage)
    .values({ month: THIS_MONTH, sent: 1, day: TODAY, daySent: 1 })
    .onConflictDoUpdate({
      target: emailUsage.month,
      set: {
        sent: sql`${emailUsage.sent} + 1`,
        day: sql`greatest(${emailUsage.day}, excluded.day)`,
        daySent: sql`case when ${isNewDay} then 1 else ${emailUsage.daySent} + 1 end`,
      },
      setWhere: sql`${emailUsage.sent} < ${limit.month} and (${isNewDay} or ${emailUsage.daySent} < ${limit.day})`,
    })
    .returning();
  if (!row) return null;
  warnAt("month", row.sent, env().EMAIL_MONTHLY_CAP);
  warnAt("day", row.daySent, env().EMAIL_DAILY_CAP);
  return { month: row.month, day: row.day };
}

/** Gives one back after the provider refused the email. A day or a month that began in between keeps its own count. */
export async function releaseEmail({ month, day }: Reservation): Promise<void> {
  await db()
    .update(emailUsage)
    .set({
      sent: sql`${emailUsage.sent} - 1`,
      daySent: sql`case when ${emailUsage.day} = ${day} then greatest(${emailUsage.daySent} - 1, 0) else ${emailUsage.daySent} end`,
    })
    .where(and(eq(emailUsage.month, month), gt(emailUsage.sent, 0)));
}

/**
 * Tells the owner in time. The statement above hands out every number once, so there is one line for each,
 * and a second one only when the email with exactly that number was refused and given back.
 */
function warnAt(limit: "day" | "month", used: number, max: number): void {
  for (const percent of [50, 100]) {
    if (used === Math.ceil((max * percent) / 100)) log.error("mail_cap_warning", { limit, percent, used, max });
  }
}
