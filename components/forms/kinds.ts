import { Award, BookOpen, CalendarDays, FileText, GraduationCap, Percent, Presentation, type LucideIcon } from "lucide-react";
import type { ActivityCategory } from "@/lib/logic/activityText";

/** One icon for each kind of thing, the same everywhere. The words of a calendar item are `EVENT_WORDS`. */
export const KIND_ICONS = {
  assignment: FileText,
  exam: GraduationCap,
  custom: CalendarDays,
  class: Presentation,
  score: Percent,
  course: BookOpen,
  activity: Award,
} as const satisfies Record<string, LucideIcon>;

/** One activity of a category (docs/ux/COPY.md 2.7). The headings of a list are `ACTIVITY_HEADINGS`. */
export const CATEGORY_WORDS: Record<ActivityCategory, string> = {
  club: "Club or society",
  research: "Research",
  competition: "Competition",
  volunteering: "Volunteering",
  role: "Role",
  certification: "Certification",
  other: "Other",
};
