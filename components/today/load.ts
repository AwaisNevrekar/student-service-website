import "server-only";
import { recentActivities, type Activity } from "@/lib/data/activities";
import { listCourses, type CourseOverview } from "@/lib/data/courses";
import { getToday, type Today } from "@/lib/data/events";
import { log } from "@/lib/log";

/** A read that failed is null, and its section says so. The others do not notice. */
type Read<T> = Promise<T | null>;

export interface Day {
  today: Read<Today>;
  /** Active courses, by name. */
  courses: Read<CourseOverview[]>;
  activities: Read<Activity[]>;
  /** Nothing added yet, or everything is over. False when that is not known. */
  empty: Promise<boolean>;
}

const guard = <T>(read: string, work: Promise<T>): Read<T> =>
  work.catch((error: unknown) => {
    log.error("today_read_failed", { read }, error);
    return null;
  });

/** Starts the three reads of Today together. */
export function openDay(userId: string): Day {
  const today = guard("today", getToday(userId));
  const courses = guard("courses", listCourses(userId, { archived: false }));
  const activities = guard("activities", recentActivities(userId));
  const empty = Promise.all([today, courses, activities]).then(
    ([day, list, latest]) =>
      day !== null && list?.length === 0 && latest?.length === 0 && day.events.length + day.overdue.total + day.upcoming.total === 0,
  );
  return { today, courses, activities, empty };
}

/** Waits for the whole day, but not for long. It usually comes in one piece then, without a skeleton in between. */
export async function mostly({ empty }: Day, patience = 150): Promise<void> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const enough = new Promise<void>((resolve) => {
    timer = setTimeout(resolve, patience);
  });
  await Promise.race([empty, enough]);
  clearTimeout(timer);
}
