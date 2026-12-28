import type { EventType } from "@/lib/schemas/events";

/** For toasts, questions and search results. On a calendar item itself `class` is only "Class" (`EVENT_WORDS`). */
export const EVENT_NAMES: Record<EventType, string> = {
  assignment: "Assignment",
  exam: "Exam",
  class: "One-off class",
  custom: "Event",
};
