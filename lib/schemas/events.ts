import { z } from "./zod";

/**
 * Input for calendar items, reminders and notifications, with the words of docs/ux/COPY.md 2.6.
 * Shared with the forms, so no server imports here.
 */

export const EVENT_TYPES = ["assignment", "exam", "class", "custom"] as const;
export type EventType = (typeof EVENT_TYPES)[number];

/** COPY 5.5. */
export const EVENT_WORDS: Record<EventType, string> = {
  assignment: "Assignment",
  exam: "Exam",
  class: "Class",
  custom: "Event",
};

export const MAX_REMINDERS = 5;
export const MAX_RANGE_DAYS = 62;

const HOUR = 3_600_000;

/** An ISO 8601 moment with its offset. The years keep out typing mistakes, and what Postgres cannot store. */
const instant = (message: string) =>
  z.iso
    .datetime({ offset: true, error: message })
    .refine((value) => value >= "2000" && value < "2100", message)
    .transform((value) => new Date(value));

const fields = {
  type: z.enum(EVENT_TYPES, "Choose what to add."),
  title: z.string("Enter a title.").trim().min(1, "Enter a title.").max(120, "Use 120 characters or fewer."),
  /** The due time of an assignment. All day: local midnight in the student's timezone. */
  startsAt: instant("Choose a date."),
  /** All day: local midnight of the last day, which is included. */
  endsAt: instant("Choose a time.").nullable().optional(),
  allDay: z.boolean().optional(),
  courseId: z.uuid().nullable().optional(),
  notes: z.string().trim().max(2000, "Use 2,000 characters or fewer.").optional(),
  location: z.string().trim().max(120, "Use 120 characters or fewer.").optional(),
  /** Minutes before the start. Left out on a new event: the student's own defaults. */
  reminderOffsets: z
    .array(z.int("Enter a number.").min(0, "Enter 0 or more.").max(43_200, "Choose 30 days or less."))
    .max(MAX_REMINDERS, `You can set up to ${MAX_REMINDERS} reminders.`)
    .refine((offsets) => new Set(offsets).size === offsets.length, "You already have this reminder.")
    .optional(),
};

/** What is wrong with the end, or null. On PATCH the server checks the old and new values together. */
export function endProblem(event: { startsAt: Date; endsAt?: Date | null; allDay?: boolean }): string | null {
  const { startsAt, endsAt, allDay } = event;
  if (!endsAt) return null;
  if (allDay) return endsAt >= startsAt ? null : "The end date must be the same as the start date, or later.";
  return endsAt > startsAt ? null : "The end must be after the start.";
}

/** POST /api/events */
export const newEvent = z.strictObject(fields).superRefine((event, context) => {
  const message = endProblem(event);
  if (message) context.addIssue({ code: "custom", path: ["endsAt"], message });
});

/** PATCH /api/events/[eventId]. Null clears `courseId` and `endsAt`. */
export const eventPatch = z.strictObject({ ...fields, completed: z.boolean() }).partial();

/** GET /api/events, from (included) to (excluded). */
export const calendarRange = z
  .strictObject({ from: instant("Choose a date."), to: instant("Choose a date.") })
  .superRefine(({ from, to }, context) => {
    const refuse = (message: string) => context.addIssue({ code: "custom", path: ["to"], message });
    if (to <= from) refuse("The end must be after the start.");
    // One hour more, because local days can hold a clock change.
    else if (to.getTime() - from.getTime() > (MAX_RANGE_DAYS * 24 + 1) * HOUR) {
      refuse(`Choose ${MAX_RANGE_DAYS} days or less.`);
    }
  });

/** POST /api/notifications/read: some of them, or all. */
export const readNotifications = z.union([
  z.strictObject({ ids: z.array(z.uuid()).min(1).max(100) }),
  z.strictObject({ all: z.literal(true) }),
]);

export type NewEvent = z.output<typeof newEvent>;
export type EventPatch = z.output<typeof eventPatch>;
export type CalendarRange = z.output<typeof calendarRange>;
export type ReadNotifications = z.output<typeof readNotifications>;
