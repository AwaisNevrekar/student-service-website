import { z } from "./zod";

/** Input for courses and weekly class times. Shared with the forms, so no server imports here. */

/** Field name to a message a student can read. Empty when everything is fine. */
export type Problems = Record<string, string>;

/** Runs a rule about several fields as part of a schema. The same rule checks the merged record on PATCH. */
export const rule =
  <T>(problems: (value: T) => Problems) =>
  (value: T, context: z.RefinementCtx): void => {
    for (const [field, message] of Object.entries(problems(value))) {
      context.addIssue({ code: "custom", path: [field], message });
    }
  };

export const optionalText = (max: number) =>
  z.string().trim().max(max, `Use ${max.toLocaleString("en")} characters or fewer.`);

export const requiredText = (max: number, whenEmpty: string) =>
  z.string(whenEmpty).trim().min(1, whenEmpty).max(max, `Use ${max} characters or fewer.`);

/** The database keeps 2 decimals, so more would be rounded without telling the student. */
export const hasTwoDecimals = (value: number): boolean => Math.round(value * 100) / 100 === value;
export const TWO_DECIMALS = "Use up to 2 decimals.";

export const percentage = z
  .number("Enter a number.")
  .min(0, "Enter a number from 0 to 100.")
  .max(100, "Enter a number from 0 to 100.")
  .refine(hasTwoDecimals, TWO_DECIMALS);

export const wholeNumber = (min: number, max: number) => {
  const message = `Enter a whole number from ${min} to ${max}.`;
  return z.int(message).min(min, message).max(max, message);
};

/** A real calendar day, "YYYY-MM-DD". The range keeps out typing mistakes such as the year 0206. */
export const calendarDate = z.iso
  .date("Choose a date.")
  .refine((date) => date >= "1900-01-01" && date <= "2199-12-31", "Choose a date.");

export const courseInput = z.strictObject({
  name: requiredText(80, "Enter a course name."),
  code: optionalText(20).optional(),
  pattern: z.int().min(0).max(7).optional(),
  targetGrade: percentage.optional(),
  plannedClasses: wholeNumber(0, 500).optional(),
  minAttendance: percentage.optional(),
  attendedBefore: wholeNumber(0, 500).optional(),
  missedBefore: wholeNumber(0, 500).optional(),
});

export const coursePatch = courseInput.partial().extend({
  targetGrade: percentage.nullable().optional(),
  archived: z.boolean().optional(),
});

export const courseListQuery = z.strictObject({ archived: z.literal("1").optional() });

const meetingFields = z.strictObject({
  weekday: z.int("Choose at least one day.").min(0).max(6),
  startMinute: z.int("Choose a time.").min(0, "Choose a time.").max(1439, "Choose a time."),
  endMinute: z.int("Choose a time.").min(1, "Choose a time.").max(1440, "Choose a time."),
  location: optionalText(120).optional(),
  startsOn: calendarDate.optional(),
  endsOn: calendarDate.optional(),
});

export function meetingProblems(meeting: {
  startMinute: number;
  endMinute: number;
  startsOn?: string | null;
  endsOn?: string | null;
}): Problems {
  const problems: Problems = {};
  if (meeting.endMinute <= meeting.startMinute) problems.endMinute = "The end must be after the start.";
  if (meeting.startsOn && meeting.endsOn && meeting.endsOn < meeting.startsOn) {
    problems.endsOn = "The end date must be the same as the start date, or later.";
  }
  return problems;
}

export const meetingInput = meetingFields.superRefine(rule(meetingProblems));

export const meetingPatch = meetingFields.partial().extend({
  startsOn: calendarDate.nullable().optional(),
  endsOn: calendarDate.nullable().optional(),
});

export type CourseInput = z.output<typeof courseInput>;
export type CoursePatch = z.output<typeof coursePatch>;
export type MeetingInput = z.output<typeof meetingInput>;
export type MeetingPatch = z.output<typeof meetingPatch>;
