import "server-only";
import { BRAND } from "@/lib/brand";
import { offsetLabel } from "@/lib/logic";
import type { ReminderSubject } from "@/lib/reminders/words";
import { EVENT_WORDS } from "@/lib/schemas/events";
import { appUrl, mailDate, renderMail, type Mail } from "./layout";

/** Has no field for the notes on purpose: /privacy promises that they never leave the app. */
export interface ReminderMail extends ReminderSubject {
  eventId: string;
  location: string;
  courseName: string | null;
  timezone: string;
  offsetMinutes: number;
}

/** COPY 8.6. The same input always gives the same email, so a retry matches the first try at the provider. */
export function reminderEmail(mail: ReminderMail): Mail {
  const { type, title, startsAt, allDay, timezone, location } = mail;
  const isAssignment = type === "assignment";
  const { day, date, time } = mailDate(startsAt, timezone);
  const kind = mail.courseName ? `${EVENT_WORDS[type]} for ${mail.courseName}` : EVENT_WORDS[type];
  return renderMail({
    subject: `${title}: ${isAssignment ? "due " : ""}${allDay ? day : `${day}, ${time}`}`,
    preview: kind,
    heading: title,
    lines: [
      kind,
      `${isAssignment ? "Due" : "Starts"}: ${allDay ? date : `${date}, ${time} (${timezone})`}`,
      ...(location ? [`Where: ${location}`] : []),
      ...(isAssignment ? ["Already finished? Mark it as done and its reminders stop."] : []),
    ],
    button: { label: `Open in ${BRAND}`, url: appUrl(`/calendar?event=${mail.eventId}`) },
    foot: {
      text:
        `You asked for this reminder: ${offsetLabel(mail.offsetMinutes, { allDay })}. ` +
        "To stop reminder emails, turn them off in Settings:",
      url: appUrl("/settings#reminders"),
    },
  });
}
