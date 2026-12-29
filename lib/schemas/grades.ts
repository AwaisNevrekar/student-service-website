import { z } from "./zod";
import {
  calendarDate,
  hasTwoDecimals,
  requiredText,
  rule,
  TWO_DECIMALS,
  wholeNumber,
  type Problems,
} from "./courses";

/** Input for the parts of a grade and their scores. Shared with the forms, so no server imports here. */

export const COMPONENT_KINDS = ["assignment", "quiz", "midterm", "final", "project", "other"] as const;

const numberOr = (whenEmpty: string) =>
  z.number({ error: (issue) => (issue.input === undefined ? whenEmpty : "Enter a number.") });

export const componentInput = z.strictObject({
  name: requiredText(120, "Enter a name, like Midterm."),
  kind: z.enum(COMPONENT_KINDS),
  weight: numberOr("Enter a weight.")
    .gt(0, "Enter a number above 0.")
    .max(100, "Enter 100 or less.")
    .refine(hasTwoDecimals, TWO_DECIMALS),
  expectedCount: wholeNumber(1, 50).optional(),
});

/** `position` counts from 0. A number past the end means last. */
export const componentPatch = componentInput.partial().extend({ position: z.int().min(0).max(19).optional() });

const scoreFields = z.strictObject({
  title: requiredText(120, "Enter a name, like Quiz 2."),
  score: numberOr("Enter your score.").min(0, "Enter 0 or more.").refine(hasTwoDecimals, TWO_DECIMALS),
  maxScore: numberOr("Enter the highest possible score.")
    .gt(0, "Enter a number above 0.")
    .max(10_000, "Enter 10,000 or less.")
    .refine(hasTwoDecimals, TWO_DECIMALS),
  scoredOn: calendarDate.optional(),
});

/** Compared in hundredths, as the database does: 1.5 * 0.6 is under 0.9 in floating point. */
export function scoreProblems({ score, maxScore }: { score: number; maxScore: number }): Problems {
  // A maximum of 0 already has its own message.
  if (maxScore <= 0 || 2 * Math.round(score * 100) <= 3 * Math.round(maxScore * 100)) return {};
  return { score: "This is more than 1.5 times the maximum. Check both numbers." };
}

export const scoreInput = scoreFields.superRefine(rule(scoreProblems));

export const scorePatch = scoreFields.partial().extend({ scoredOn: calendarDate.nullable().optional() });

export type ComponentInput = z.output<typeof componentInput>;
export type ComponentPatch = z.output<typeof componentPatch>;
export type ScoreInput = z.output<typeof scoreInput>;
export type ScorePatch = z.output<typeof scorePatch>;
