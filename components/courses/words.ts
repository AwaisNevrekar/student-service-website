import { decimal, rounded } from "@/lib/logic/format";

/** Small words and numbers of the course pages. Dates come from `@/lib/logic`. */

export const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"] as const;
export const shortDay = (weekday: number): string => (DAY_NAMES[weekday] ?? "").slice(0, 3);

/** The seven weekdays, beginning with the student's first day of the week. */
export const weekFrom = (weekStart: number): number[] => Array.from({ length: 7 }, (_, i) => (weekStart + i) % 7);

/** "Mon", "Mon and Wed", "Mon, Wed and Fri" */
export const joined = (words: readonly string[]): string =>
  words.length > 1 ? `${words.slice(0, -1).join(", ")} and ${words.at(-1)}` : (words[0] ?? "");

/** "1 class", "3 classes" */
export const counted = (count: number, one: string, many = `${one}s`): string => `${count} ${count === 1 ? one : many}`;

/** A percentage or a number of points: "77.2". Every place rounds the same way, so no two of them can differ. */
export const oneDecimal = (value: number): string => decimal(value);

/** For what a student is promised to reach, or cannot pass: never rounded up. */
export const roundDown1 = (value: number): number => Math.floor(value * 10 + 1e-6) / 10;

/** "20", "13.3": at most this many decimals, and none that say nothing. */
export const plain = (value: number, decimals = 1): string => String(rounded(value, decimals));

/** The tabs of a course page, `?tab=`. */
export const TAB_NAMES = { grades: "Grades", attendance: "Attendance", timetable: "Timetable" } as const;
export type TabId = keyof typeof TAB_NAMES;
export const tabOf = (wanted: unknown): TabId =>
  typeof wanted === "string" && Object.hasOwn(TAB_NAMES, wanted) ? (wanted as TabId) : "grades";
/** For the title of the page: "Grades, PHYS 101". */
export const tabTitle = (tab: TabId, { name, code }: { name: string; code: string }): string => `${TAB_NAMES[tab]}, ${code || name}`;

/** What stands in the place of a grade that is not there yet, docs/ux/COPY.md 7.1. */
export const NO_GRADE = { no_components: "Not set up", no_scores: "No scores yet" } as const;
