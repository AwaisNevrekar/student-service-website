import type { ReactNode } from "react";
import { Shell } from "@/components/shell/Shell";
import { requireUser } from "@/lib/auth/require-user";
import { AccountProvider } from "@/lib/client/account";

/**
 * The signed-in frame. It stays in place while the pages inside it change.
 *
 * It asks only for a confirmed email, because `/welcome` lives here too and a student who has not finished the
 * setup may see it. Every other page calls `requireUser()` itself, which sends such a student to `/welcome`.
 * A layout is not asked again on a page change, so a page must never count on this check.
 */
export default async function AppLayout({ children }: { children: ReactNode }) {
  const user = await requireUser("verified");
  const { username, email, timezone, weekStart, defaultMinAttendance, defaultReminderOffsets, emailReminders } = user;
  return (
    <AccountProvider
      account={{ username, email, timezone, weekStart, defaultMinAttendance, defaultReminderOffsets, emailReminders }}
    >
      <Shell>{children}</Shell>
    </AccountProvider>
  );
}
