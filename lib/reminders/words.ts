import { mailDate } from "@/lib/email/templates/layout";
import { EVENT_WORDS, type EventType } from "@/lib/schemas/events";

export interface ReminderSubject {
  type: EventType;
  title: string;
  startsAt: Date;
  allDay: boolean;
}

/** COPY 5.4. The date is written out, because it can be read days later. */
export function notificationBody({ type, startsAt, allDay }: ReminderSubject, timeZone: string): string {
  const { day, time } = mailDate(startsAt, timeZone);
  const verb = type === "assignment" ? "Due" : allDay ? "On" : "Starts";
  return `${EVENT_WORDS[type]}. ${verb} ${allDay ? day : `${day}, ${time}`}.`;
}
