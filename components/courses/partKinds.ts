import type { CourseDetail } from "@/lib/data/courses";
import type { ComponentInput } from "@/lib/schemas/grades";

export type Part = CourseDetail["components"][number];
export type Kind = ComponentInput["kind"];

/** The words of docs/ux/COPY.md 2.3. */
export const KIND_NAMES: Record<Kind, string> = {
  assignment: "Assignments",
  quiz: "Quizzes",
  midterm: "Midterm",
  final: "Final",
  project: "Project",
  other: "Other",
};

/** The one-press starters. */
export const STARTERS: readonly Kind[] = ["assignment", "quiz", "midterm", "final", "project"];
