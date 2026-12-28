import "server-only";
import { and, eq, gt, gte, inArray, isNotNull, isNull, lt, lte, or, sql, type SQL } from "drizzle-orm";
import { courses, eventReminders, events, reminderDeliveries, users } from "@/db/schema";
import { db } from "@/lib/db";
import { reminderEmail } from "@/lib/email/templates/reminder";
import { sendEmail } from "@/lib/email/transport";
import { log } from "@/lib/log";
import { isValidTimeZone } from "@/lib/logic";

/** Steps 3 and 4 of the reminders job. Why nothing is sent twice: see run.ts. */

const BATCH = 50;
const MAX_ATTEMPTS = 5;
/** How long a claimed email belongs to one run. After that the run is taken for dead. */
const CLAIM_MINUTES = 10;
/** Resend remembers an idempotency key for 24 hours, counted from the first try. */
const KEY_MINUTES = 24 * 60;
/** Resend takes a few requests a second for the whole account. This leaves room for sign-up emails. */
const GAP_MS = 1_000;
/** After this many failures in a row the provider is down or refuses us. More tries would only use up attempts. */
const GIVE_UP_AFTER = 3;

const minutesAgo = (minutes: number): SQL => sql`now() - make_interval(mins => ${minutes})`;
/** Written out so that Postgres can use the partial index on open deliveries. */
const isOpen = sql`${reminderDeliveries.status} in ('pending', 'sending')`;
const isEmail = eq(reminderDeliveries.channel, "email");

export interface EmailCounts {
  sent: number;
  /** Not wanted any more: done, moved, or emails turned off since it was queued. */
  skipped: number;
  /** Given up on. Logged one by one. */
  failed: number;
  /** Refused for now. A later run tries again. */
  retrying: number;
}

/** Sends what is queued until nothing is left, time is up, the cap is reached or the provider stops answering. */
export async function sendQueuedEmails(hasTime: () => boolean): Promise<EmailCounts> {
  const counts: EmailCounts = { sent: 0, skipped: 0, failed: 0, retrying: 0 };
  let failuresInARow = 0;
  let nextSendAt = 0;

  while (hasTime()) {
    const untried = await claimEmails();
    if (untried.length === 0) break;
    try {
      for (let claim = untried.shift(); claim; claim = untried.shift()) {
        const wait = nextSendAt - performance.now();
        if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));

        const outcome = hasTime() && failuresInARow < GIVE_UP_AFTER ? await sendClaimed(claim) : "not_tried";
        if (outcome === "not_tried") {
          untried.push(claim);
          return counts;
        }
        counts[outcome] += 1;
        if (outcome === "skipped") continue;
        nextSendAt = performance.now() + GAP_MS;
        failuresInARow = outcome === "sent" ? 0 : failuresInARow + 1;
      }
    } finally {
      // On every way out, also after an error. The next run can take these at once.
      await release(untried);
    }
  }
  return counts;
}

export interface Claim {
  id: string;
  /** Which try this is. With the id it tells our claim from a later one on the same row. */
  attempts: number;
}

/** Step 3. Committed before anything is sent, so no other run can take the same row for the next 10 minutes. */
export async function claimEmails(): Promise<Claim[]> {
  return db().transaction(async (tx) => {
    const free = await tx
      .select({ id: reminderDeliveries.id })
      .from(reminderDeliveries)
      .where(
        and(
          isEmail,
          isOpen,
          or(
            eq(reminderDeliveries.status, "pending"),
            and(
              lte(reminderDeliveries.claimedAt, minutesAgo(CLAIM_MINUTES)),
              lt(reminderDeliveries.attempts, MAX_ATTEMPTS),
            ),
          ),
          // A claim ends before the provider can have forgotten the key of an earlier try.
          gt(reminderDeliveries.createdAt, minutesAgo(KEY_MINUTES - CLAIM_MINUTES)),
        ),
      )
      // New ones first: emails that keep failing must not hold up the others.
      .orderBy(reminderDeliveries.attempts, reminderDeliveries.createdAt, reminderDeliveries.id)
      .limit(BATCH)
      .for("update", { skipLocked: true });
    if (free.length === 0) return [];
    return tx
      .update(reminderDeliveries)
      .set({ status: "sending", claimedAt: sql`now()`, attempts: sql`${reminderDeliveries.attempts} + 1` })
      .where(
        inArray(
          reminderDeliveries.id,
          free.map(({ id }) => id),
        ),
      )
      .returning({ id: reminderDeliveries.id, attempts: reminderDeliveries.attempts });
  });
}

/** Step 4. `not_tried` means that the email cap is reached, so nothing left this server. */
export async function sendClaimed(claim: Claim): Promise<keyof EmailCounts | "not_tried"> {
  const mail = await readIfStillWanted(claim);
  if (!mail) {
    await settle(claim, "skipped");
    return "skipped";
  }
  const { to, ...content } = mail;
  const result = await sendEmail(
    { to, ...reminderEmail(content) },
    { purpose: "reminder", idempotencyKey: `reminder/${claim.id}` },
  );
  if (result.status === "paused") return "not_tried";
  if (result.status === "sent") {
    await settle(claim, "sent");
    return "sent";
  }
  // It stays `sending`, so a run after the 10 minutes takes it again, with the same key.
  if (result.retry && claim.attempts < MAX_ATTEMPTS) return "retrying";
  await settle(claim, "failed");
  log.error("reminder_email_failed", { deliveryId: claim.id, attempts: claim.attempts });
  return "failed";
}

/**
 * The email as things are now, or null when it must not go out any more: the event was deleted, done or
 * moved, the student turned emails off, or the claim is no longer ours. The notes are not even read.
 */
async function readIfStillWanted(claim: Claim) {
  const [row] = await db()
    .select({
      to: users.email,
      timezone: users.timezone,
      eventId: events.id,
      type: events.type,
      title: events.title,
      location: events.location,
      startsAt: events.startsAt,
      allDay: events.allDay,
      courseName: courses.name,
      offsetMinutes: eventReminders.offsetMinutes,
    })
    .from(reminderDeliveries)
    .innerJoin(
      eventReminders,
      and(
        eq(eventReminders.id, reminderDeliveries.reminderId),
        eq(eventReminders.userId, reminderDeliveries.userId),
        eq(eventReminders.remindAt, reminderDeliveries.remindAt),
      ),
    )
    .innerJoin(events, and(eq(events.id, eventReminders.eventId), eq(events.userId, eventReminders.userId)))
    .innerJoin(users, eq(users.id, reminderDeliveries.userId))
    .leftJoin(courses, and(eq(courses.id, events.courseId), eq(courses.userId, events.userId)))
    .where(
      and(
        ours(claim),
        isNull(eventReminders.skippedAt),
        isNull(events.completedAt),
        eq(users.emailReminders, true),
        isNotNull(users.emailVerifiedAt),
      ),
    );
  return row && { ...row, timezone: isValidTimeZone(row.timezone) ? row.timezone : "UTC" };
}

/** False for a row that another run took over, which then decides what happens to it. */
const ours = ({ id, attempts }: Claim) =>
  and(
    eq(reminderDeliveries.id, id),
    eq(reminderDeliveries.status, "sending"),
    eq(reminderDeliveries.attempts, attempts),
  );

async function settle(claim: Claim, status: "sent" | "skipped" | "failed"): Promise<void> {
  await db()
    .update(reminderDeliveries)
    .set({ status, ...(status === "sent" && { sentAt: sql`now()` }) })
    .where(ours(claim));
}

/** Gives back claims that were never tried, without counting an attempt. */
async function release(claims: readonly Claim[]): Promise<void> {
  if (claims.length === 0) return;
  await db()
    .update(reminderDeliveries)
    .set({ status: "pending", claimedAt: null, attempts: sql`${reminderDeliveries.attempts} - 1` })
    .where(or(...claims.map(ours)));
}

/** Emails that are too old to send, and those whose last try never reported back. Returns how many. */
export async function closeStaleEmails(): Promise<number> {
  const closed = await db()
    .update(reminderDeliveries)
    .set({ status: "failed" })
    .where(
      and(
        isEmail,
        isOpen,
        or(
          lte(reminderDeliveries.createdAt, minutesAgo(KEY_MINUTES)),
          and(
            eq(reminderDeliveries.status, "sending"),
            gte(reminderDeliveries.attempts, MAX_ATTEMPTS),
            lte(reminderDeliveries.claimedAt, minutesAgo(CLAIM_MINUTES)),
          ),
        ),
      ),
    )
    .returning({ id: reminderDeliveries.id });
  return closed.length;
}
