import type { CourseDetail, CourseOverview, Meeting } from "@/lib/data/courses";
import { addDays, expandMeetings, zonedTimeToUtc } from "@/lib/logic";

/** How many classes the timetable has, for the suggested class total. */
export interface TermClasses {
  count: number;
  /** First and last date of the class times, "YYYY-MM-DD". */
  from: string;
  to: string;
}

const LONGEST_TERM = 366;
/** What `plannedClasses` can hold. */
const MOST_CLASSES = 500;

/** Null unless every class time has a first and a last date, and together they are no longer than a year. */
export function termClasses(meetings: readonly Meeting[], timeZone: string): TermClasses | null {
  const starts = meetings.flatMap(({ startsOn }) => startsOn ?? []).sort();
  const ends = meetings.flatMap(({ endsOn }) => endsOn ?? []).sort();
  const from = starts[0];
  const to = ends.at(-1);
  if (!from || !to || starts.length < meetings.length || ends.length < meetings.length) return null;
  if (addDays(from, LONGEST_TERM) < to) return null;
  const [start, end] = [zonedTimeToUtc(from, 0, timeZone), zonedTimeToUtc(addDays(to, 1), 0, timeZone)];
  const count = expandMeetings(meetings, start, end, timeZone).filter(({ date }) => date >= from && date <= to).length;
  return count > 0 && count <= MOST_CLASSES ? { count, from, to } : null;
}

const overlap = (a: Meeting, b: Meeting): boolean =>
  a.weekday === b.weekday &&
  a.startMinute < b.endMinute &&
  b.startMinute < a.endMinute &&
  (!a.endsOn || !b.startsOn || b.startsOn <= a.endsOn) &&
  (!b.endsOn || !a.startsOn || a.startsOn <= b.endsOn);

/** For each class time, the names of the courses that have a class then. */
export function sameTimes({ course, meetings }: CourseDetail, others: readonly CourseOverview[]): Record<string, string[]> {
  const everyone = [{ course, meetings }, ...others];
  return Object.fromEntries(
    meetings.flatMap((mine) => {
      const names = everyone
        .filter((one) => one.meetings.some((meeting) => meeting.id !== mine.id && overlap(mine, meeting)))
        .map((one) => one.course.name);
      return names.length > 0 ? [[mine.id, names]] : [];
    }),
  );
}
