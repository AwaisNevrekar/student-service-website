import "server-only";
import { and, asc, desc, eq, ilike, or, sql, type Column, type SQL } from "drizzle-orm";
import { activities, courses, events } from "@/db/schema";
import { activitiesNewestFirst, type Activity } from "@/lib/data/activities";
import { db } from "@/lib/db";

const PER_GROUP = 6;

export interface CourseHit {
  id: string;
  name: string;
  code: string;
  /** 0 to 7, the hatch pattern of the course. */
  pattern: number;
  archived: boolean;
}

export interface EventHit {
  id: string;
  type: (typeof events.$inferSelect)["type"];
  title: string;
  /** ISO 8601. For an all-day event: midnight in the student's timezone. */
  startsAt: string;
  allDay: boolean;
  course: { id: string; name: string; code: string } | null;
}

export type ActivityHit = Pick<Activity, "id" | "category" | "title" | "organisation" | "startDate" | "endDate">;

/** Up to 6 of each, best match first. */
export interface SearchResults {
  courses: CourseHit[];
  events: EventHit[];
  activities: ActivityHit[];
}

/**
 * `found`: any of the columns contains the text. `rank`: starts with before contains, and in each of
 * those the title before the other columns.
 */
function matching(text: string, title: Column, others: readonly Column[]): { found: SQL | undefined; rank: SQL } {
  // In LIKE these three have a meaning; the student means the characters.
  const plain = text.replace(/[\\%_]/g, "\\$&");
  const starts = (column: Column) => ilike(column, `${plain}%`);
  const contains = (column: Column) => ilike(column, `%${plain}%`);
  return {
    found: or(...[title, ...others].map(contains)),
    rank: sql`case when ${starts(title)} then 0 when ${or(...others.map(starts))} then 1 when ${contains(title)} then 2 else 3 end`,
  };
}

/** Case-insensitive, anywhere in a title, course name, course code or organisation. */
export async function search(userId: string, text: string): Promise<SearchResults> {
  const [courseHits, eventHits, activityHits] = await Promise.all([
    findCourses(userId, text),
    findEvents(userId, text),
    findActivities(userId, text),
  ]);
  return { courses: courseHits, events: eventHits, activities: activityHits };
}

/** Archived courses are found too, after the current ones. */
async function findCourses(userId: string, text: string): Promise<CourseHit[]> {
  const { found, rank } = matching(text, courses.name, [courses.code]);
  const archived = sql<boolean>`${courses.archivedAt} is not null`;
  return db()
    .select({ id: courses.id, name: courses.name, code: courses.code, pattern: courses.pattern, archived })
    .from(courses)
    .where(and(eq(courses.userId, userId), found))
    .orderBy(rank, archived, desc(courses.createdAt), courses.id)
    .limit(PER_GROUP);
}

/** After the match: what is still to come, soonest first, then what is over, latest first. */
async function findEvents(userId: string, text: string): Promise<EventHit[]> {
  const { found, rank } = matching(text, events.title, [courses.name, courses.code]);
  const isOver = sql`coalesce(${events.endsAt}, ${events.startsAt}) + case when ${events.allDay} then interval '1 day' else interval '0' end < now()`;
  const rows = await db()
    .select({
      id: events.id,
      type: events.type,
      title: events.title,
      startsAt: events.startsAt,
      allDay: events.allDay,
      course: { id: courses.id, name: courses.name, code: courses.code },
    })
    .from(events)
    .leftJoin(courses, and(eq(courses.id, events.courseId), eq(courses.userId, userId)))
    .where(and(eq(events.userId, userId), found))
    .orderBy(rank, isOver, sql`abs(extract(epoch from ${events.startsAt} - now()))`, asc(events.id))
    .limit(PER_GROUP);
  return rows.map((row) => ({ ...row, startsAt: row.startsAt.toISOString() }));
}

async function findActivities(userId: string, text: string): Promise<ActivityHit[]> {
  const { found, rank } = matching(text, activities.title, [activities.organisation]);
  return db()
    .select({
      id: activities.id,
      category: activities.category,
      title: activities.title,
      organisation: activities.organisation,
      startDate: activities.startDate,
      endDate: activities.endDate,
    })
    .from(activities)
    .where(and(eq(activities.userId, userId), found))
    .orderBy(rank, ...activitiesNewestFirst)
    .limit(PER_GROUP);
}
