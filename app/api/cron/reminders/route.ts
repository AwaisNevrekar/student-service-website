import { cleanUp } from "@/lib/data/cleanup";
import { assertCron } from "@/lib/http/cron";
import { route } from "@/lib/http/route";
import { log } from "@/lib/log";
import { runReminders } from "@/lib/reminders/run";

/** Seconds. The reminders stop by themselves after 240, so that they are never cut off in the middle of an email. */
export const maxDuration = 300;

/** Called every 15 minutes by the schedule in vercel.json, with CRON_SECRET as the bearer token. */
export const GET = route({ auth: "none", limit: "none" }, async ({ request }) => {
  assertCron(request);
  const run = await runReminders();
  // Last, and on its own: the reminders matter more than the clean-up.
  const cleaned = await cleanUp().catch((error: unknown) => {
    log.error("cleanup_failed", {}, error);
    return null;
  });
  if (cleaned) log.info("cleanup_run", { ...cleaned });
  return { ...run, cleaned };
});
