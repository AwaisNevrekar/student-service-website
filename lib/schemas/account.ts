import { z } from "./zod";
import { newPassword } from "./auth";

/** Input of the /api/account routes, with the words of docs/ux/COPY.md 2.1 and 2.8. Safe in the browser. */

/**
 * The official spelling of an IANA zone ("asia/dubai" gives "Asia/Dubai"), or null when Intl does not
 * know it. Offsets such as "+04:00" are refused: Intl takes them, but Postgres reads them backwards.
 */
export function canonicalTimeZone(name: string): string | null {
  if (!/^[A-Za-z]/.test(name)) return null;
  try {
    return new Intl.DateTimeFormat("en-US", { timeZone: name }).resolvedOptions().timeZone;
  } catch {
    return null;
  }
}

const CHOOSE_ZONE = "Choose a time zone from the list.";
const timezone = z
  .string(CHOOSE_ZONE)
  .max(64, CHOOSE_ZONE)
  .transform((name, context) => {
    const zone = canonicalTimeZone(name);
    if (zone) return zone;
    context.addIssue({ code: "custom", message: CHOOSE_ZONE });
    return z.NEVER;
  });

const PERCENT = "Enter a number from 0 to 100.";
const OFFSET = "Choose 30 days or less.";

const settings = z.strictObject({
  timezone,
  /** 0 Sunday to 6 Saturday. */
  weekStart: z.int().min(0).max(6),
  defaultMinAttendance: z
    .number("Enter a number.")
    .min(0, PERCENT)
    .max(100, PERCENT)
    .multipleOf(0.01, "Use up to 2 decimals."),
  /** Minutes before the start. */
  defaultReminderOffsets: z
    .array(z.int("Enter a number.").min(0, "Enter 0 or more.").max(43_200, OFFSET))
    .max(5, "You can set up to 5 reminders.")
    .refine((offsets) => new Set(offsets).size === offsets.length, "You already have this reminder."),
  emailReminders: z.boolean(),
  /** Sent once, at the end of the first-run setup. It cannot be undone. */
  onboarded: z.literal(true),
});

/** Only the settings that change need to be sent. */
export const updateAccountInput = settings.partial();

/** The answer when the password a signed-in student types again is wrong. */
export const WRONG_PASSWORD = "This is not your current password.";

export const changePasswordInput = z.strictObject({
  currentPassword: z.string("Enter your current password.").min(1, "Enter your current password."),
  newPassword,
});

export const deleteAccountInput = z.strictObject({
  password: z.string("Enter your current password.").min(1, "Enter your current password."),
});

export type UpdateAccountInput = z.output<typeof updateAccountInput>;
export type ChangePasswordInput = z.output<typeof changePasswordInput>;
