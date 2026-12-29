import { z } from "./zod";
import { ACTIVITY_CATEGORIES } from "@/lib/logic/activityText";

/** Input for the activity routes, shared with the forms. Texts follow docs/ux/COPY.md section 2.7. */

const MAX_POINTS = 8;
export const MAX_EXPORT = 100;

const day = z.iso
  .date("Choose a date.")
  .refine((date) => date >= "1900-01-01" && date <= "2100-12-31", "Choose a date.")
  .nullable();

const fields = {
  category: z.enum(ACTIVITY_CATEGORIES, "Choose a category."),
  title: z.string("Enter a title.").trim().min(1, "Enter a title.").max(120, "Use 120 characters or fewer."),
  organisation: z.string().trim().max(120, "Use 120 characters or fewer.").optional(),
  startDate: day.optional(),
  /** Null, or left out, with a start date means "I still do this". */
  endDate: day.optional(),
  description: z.string().trim().max(2000, "Use 2,000 characters or fewer.").optional(),
  // Empty points are dropped without an error, and do not count.
  impact: z
    .array(z.string().trim().max(240, "Use 240 characters or fewer."))
    .refine((points) => points.filter(Boolean).length <= MAX_POINTS, `You can add up to ${MAX_POINTS} points.`)
    .transform((points) => points.filter(Boolean))
    .optional(),
};

/** What is wrong with the two dates together, by field, or null when they are fine. */
export function activityDatesProblem(
  startDate: string | null | undefined,
  endDate: string | null | undefined,
): { startDate: string } | { endDate: string } | null {
  if (!endDate) return null;
  if (!startDate) return { startDate: "Choose a start date too, or clear the end date." };
  if (endDate < startDate) return { endDate: "The end date must be the same as the start date, or later." };
  return null;
}

/** POST /api/activities */
export const newActivity = z.strictObject(fields).superRefine((value, context) => {
  const problem = activityDatesProblem(value.startDate, value.endDate);
  for (const [field, message] of Object.entries(problem ?? {})) {
    context.addIssue({ code: "custom", path: [field], message });
  }
});

/** PATCH /api/activities/[activityId]. The dates are checked together with the saved ones, on the server. */
export const activityPatch = z.strictObject(fields).partial();

/** POST /api/activities/export */
export const activityExport = z.strictObject({
  ids: z
    .array(z.uuid().toLowerCase())
    .min(1, "Choose at least one activity.")
    .max(MAX_EXPORT, `Choose up to ${MAX_EXPORT} activities at a time.`),
  format: z.enum(["text", "docx"], "Choose text or a Word file."),
});

export type NewActivity = z.output<typeof newActivity>;
export type ActivityPatch = z.output<typeof activityPatch>;
