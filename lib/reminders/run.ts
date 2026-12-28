import "server-only";
import { log } from "@/lib/log";
import { closeStaleEmails, sendQueuedEmails, type EmailCounts } from "./emails";
import { closeMissedReminders, queueDueReminders } from "./queue";

/**
 * The reminders job, CONTRACT section 8. Any number of runs may overlap, and any of them may die at any
 * point.
 *
 * Why a reminder is never sent twice:
 *
 * 1. Each reminder has one `reminder_deliveries` row for each channel and time. The unique key
 *    (reminder_id, channel, remind_at) lets one insert win. It holds because an edit keeps the id of every
 *    reminder that stays (lib/data/events.ts), and only a new time makes a new row possible.
 * 2. In the app: the notification is written in the same transaction as its row, and only if that row is
 *    new. Both exist or neither does.
 * 3. By email: a run sends only what it has claimed. Claiming locks the row, marks it `sending` and commits
 *    before anything is sent. For the next 10 minutes no other run can claim it, and a run stops well
 *    before that.
 * 4. A run that dies between sending and writing `sent` leaves the row `sending`. A later run sends it
 *    again with the same Idempotency-Key, `reminder/<row id>`, and the provider answers without sending a
 *    second email. The provider keeps the key for 24 hours from the first try. That cannot be before the
 *    row was created, and no row is claimed in the last 10 minutes of its first 24 hours or later.
 *
 * Why a reminder is never lost in silence: a row that was not tried goes back to `pending`, a refused one is
 * tried up to 5 times, and whatever is given up on is logged. The notification in the app does not depend on
 * the email.
 */

/** The route may take 300 seconds. The rest is for the send that is under way when time runs out. */
const RUN_MS = 240_000;

export interface ReminderRun extends EmailCounts {
  /** New notifications in the app. */
  notified: number;
  /** Reminders that no run picked up within 24 hours. */
  missed: number;
  /** False when time ran out. The next run goes on from there. */
  finished: boolean;
}

export async function runReminders({ budgetMs = RUN_MS }: { budgetMs?: number } = {}): Promise<ReminderRun> {
  const until = performance.now() + budgetMs;
  const hasTime = () => performance.now() < until;

  const missed = await closeMissedReminders();
  if (missed > 0) log.error("reminders_missed", { count: missed });
  const notified = await queueDueReminders(hasTime);
  const expired = await closeStaleEmails();
  if (expired > 0) log.error("reminder_emails_expired", { count: expired });
  const emails = await sendQueuedEmails(hasTime);

  const run = { notified, missed, ...emails, failed: emails.failed + expired, finished: hasTime() };
  log.info("reminders_run", run);
  return run;
}
