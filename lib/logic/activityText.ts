/** Deterministic CV text, CONTRACT section 4.5. The structure is shared with the .docx export. */

export const ACTIVITY_CATEGORIES = [
  "club",
  "research",
  "competition",
  "volunteering",
  "role",
  "certification",
  "other",
] as const;

export type ActivityCategory = (typeof ACTIVITY_CATEGORIES)[number];

export const ACTIVITY_HEADINGS: Record<ActivityCategory, string> = {
  club: "Clubs and societies",
  research: "Research",
  competition: "Competitions",
  volunteering: "Volunteering",
  role: "Roles",
  certification: "Certifications",
  other: "Other",
};

export interface ActivityInput {
  id?: string;
  category: ActivityCategory;
  title: string;
  organisation?: string;
  startDate?: string | null;
  endDate?: string | null;
  description?: string;
  impact?: readonly string[];
}

export interface ActivityEntry {
  id?: string;
  title: string;
  organisation: string;
  /** "Sep 2025 to Present", or null without dates. */
  period: string | null;
  /** "Title, Organisation (period)" */
  line: string;
  bullets: string[];
  /** Only set when there are no bullets. */
  description: string | null;
}

export interface ActivitySection {
  category: ActivityCategory;
  heading: string;
  entries: ActivityEntry[];
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

const oneLine = (text: string): string => text.replace(/[\s\p{Cc}]+/gu, " ").trim();

const paragraph = (text: string): string =>
  text
    .split(/\r\n|[\r\n\u2028\u2029]/)
    .map(oneLine)
    .filter(Boolean)
    .join("\n");

function month(date: string): string {
  return `${MONTHS[Number(date.slice(5, 7)) - 1]} ${date.slice(0, 4)}`;
}

function period(start: string | null | undefined, end: string | null | undefined): string | null {
  if (start && end) return month(start) === month(end) ? month(start) : `${month(start)} to ${month(end)}`;
  if (start) return `${month(start)} to Present`;
  return end ? month(end) : null;
}

/** Ongoing first, then latest end, then latest start; undated last. */
function newestFirst(a: ActivityInput, b: ActivityInput): number {
  const end = (x: ActivityInput) => x.endDate || (x.startDate ? "9999-99-99" : "");
  const compare = (x: string, y: string) => (x < y ? 1 : x > y ? -1 : 0);
  return compare(end(a), end(b)) || compare(a.startDate || "", b.startDate || "") || compare(b.title, a.title);
}

function entry(activity: ActivityInput): ActivityEntry {
  const title = oneLine(activity.title);
  const organisation = oneLine(activity.organisation ?? "");
  const when = period(activity.startDate, activity.endDate);
  const bullets = (activity.impact ?? []).map(oneLine).filter(Boolean);
  const head = [title, organisation].filter(Boolean).join(", ");
  return {
    ...(activity.id === undefined ? {} : { id: activity.id }),
    title,
    organisation,
    period: when,
    line: when ? `${head} (${when})` : head,
    bullets,
    description: bullets.length > 0 ? null : paragraph(activity.description ?? "") || null,
  };
}

export function structureActivities(activities: readonly ActivityInput[]): ActivitySection[] {
  return ACTIVITY_CATEGORIES.flatMap((category) => {
    const entries = activities.filter((a) => a.category === category).sort(newestFirst).map(entry);
    return entries.length > 0 ? [{ category, heading: ACTIVITY_HEADINGS[category], entries }] : [];
  });
}

export function activitiesToText(activities: readonly ActivityInput[]): string {
  return structureActivities(activities)
    .map((section) => {
      const entries = section.entries.map((e) =>
        [e.line, ...e.bullets.map((b) => `- ${b}`), ...(e.description ? [e.description] : [])].join("\n"),
      );
      return [section.heading, ...entries].join("\n\n");
    })
    .join("\n\n");
}
