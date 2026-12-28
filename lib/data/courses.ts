import "server-only";
import { and, count, desc, eq, inArray, isNotNull, isNull, like, sql, type SQL, type SQLWrapper } from "drizzle-orm";
import type { AnyPgColumn } from "drizzle-orm/pg-core";
import { attendanceRecords, classMeetings, courses, gradeComponents, gradeScores, notifications, users } from "@/db/schema";
import { db, type Executor, type Transaction } from "@/lib/db";
import { ApiError } from "@/lib/http/errors";
import {
  nextPattern,
  summariseAttendance,
  summariseGrades,
  type AttendanceSummary,
  type GradeSummary,
} from "@/lib/logic";
import type { CourseInput, CoursePatch, Problems } from "@/lib/schemas/courses";

const MAX_COURSES = 60;

/** These are the same from these functions and from the API: moments are ISO 8601 text, days "YYYY-MM-DD". */
export type Course = Omit<typeof courses.$inferSelect, "userId" | "archivedAt" | "createdAt" | "updatedAt"> & {
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
};
export type Meeting = Omit<typeof classMeetings.$inferSelect, "userId">;
export type GradeComponent = Omit<typeof gradeComponents.$inferSelect, "userId">;
export type GradeScore = Omit<typeof gradeScores.$inferSelect, "userId" | "createdAt"> & { createdAt: string };

export interface CourseOverview {
  course: Course;
  meetings: Meeting[];
  grade: GradeSummary;
  attendance: AttendanceSummary;
}

export interface CourseDetail extends CourseOverview {
  /** In the student's order. Scores newest first. `grade.components` has the same order. */
  components: (GradeComponent & { scores: GradeScore[] })[];
}

const isoText = <T extends string | null = string>(column: AnyPgColumn) =>
  sql<T>`${column}`.mapWith((value: string) => new Date(value).toISOString());

const courseColumns = {
  id: courses.id,
  name: courses.name,
  code: courses.code,
  pattern: courses.pattern,
  targetGrade: courses.targetGrade,
  plannedClasses: courses.plannedClasses,
  minAttendance: courses.minAttendance,
  attendedBefore: courses.attendedBefore,
  missedBefore: courses.missedBefore,
  archivedAt: isoText<string | null>(courses.archivedAt),
  createdAt: isoText(courses.createdAt),
  updatedAt: isoText(courses.updatedAt),
};
export const meetingColumns = {
  id: classMeetings.id,
  courseId: classMeetings.courseId,
  weekday: classMeetings.weekday,
  startMinute: classMeetings.startMinute,
  endMinute: classMeetings.endMinute,
  location: classMeetings.location,
  startsOn: classMeetings.startsOn,
  endsOn: classMeetings.endsOn,
};
export const componentColumns = {
  id: gradeComponents.id,
  courseId: gradeComponents.courseId,
  name: gradeComponents.name,
  kind: gradeComponents.kind,
  weight: gradeComponents.weight,
  expectedCount: gradeComponents.expectedCount,
  position: gradeComponents.position,
};
export const scoreColumns = {
  id: gradeScores.id,
  componentId: gradeScores.componentId,
  title: gradeScores.title,
  score: gradeScores.score,
  maxScore: gradeScores.maxScore,
  scoredOn: gradeScores.scoredOn,
  createdAt: isoText(gradeScores.createdAt),
};

/** Active courses, or archived ones, by name. Five queries, however many courses there are. */
export async function listCourses(userId: string, { archived }: { archived: boolean }): Promise<CourseOverview[]> {
  const found = await readCourses(userId, archived ? isNotNull(courses.archivedAt) : isNull(courses.archivedAt));
  return found
    .map(({ course, meetings, grade, attendance }) => ({ course, meetings, grade, attendance }))
    .sort((a, b) => a.course.name.localeCompare(b.course.name, "en", { numeric: true }));
}

/** Null when it does not exist or belongs to someone else. */
export async function getCourse(userId: string, courseId: string): Promise<CourseDetail | null> {
  return (await readCourses(userId, eq(courses.id, courseId)))[0] ?? null;
}

async function readCourses(userId: string, filter: SQL): Promise<CourseDetail[]> {
  const mine = and(eq(courses.userId, userId), filter);
  const wanted = db().select({ id: courses.id }).from(courses).where(mine);
  const [found, meetings, components, scores, marks] = await Promise.all([
    db().select(courseColumns).from(courses).where(mine).orderBy(courses.createdAt),
    db()
      .select(meetingColumns)
      .from(classMeetings)
      .where(and(eq(classMeetings.userId, userId), inArray(classMeetings.courseId, wanted)))
      .orderBy(classMeetings.weekday, classMeetings.startMinute, classMeetings.id),
    db()
      .select(componentColumns)
      .from(gradeComponents)
      .where(and(eq(gradeComponents.userId, userId), inArray(gradeComponents.courseId, wanted)))
      .orderBy(gradeComponents.position, gradeComponents.id),
    db()
      .select(scoreColumns)
      .from(gradeScores)
      .innerJoin(gradeComponents, eq(gradeComponents.id, gradeScores.componentId))
      .where(and(eq(gradeScores.userId, userId), inArray(gradeComponents.courseId, wanted)))
      .orderBy(desc(gradeScores.createdAt), gradeScores.id),
    countMarks(db(), userId, wanted),
  ]);

  const meetingsOf = groupBy(meetings, (meeting) => meeting.courseId);
  const componentsOf = groupBy(components, (component) => component.courseId);
  const scoresOf = groupBy(scores, (score) => score.componentId);
  const marksOf = groupBy(marks, (mark) => mark.courseId);
  return found.map((course) => {
    const parts = componentsOf(course.id).map((component) => ({ ...component, scores: scoresOf(component.id) }));
    return {
      course,
      components: parts,
      meetings: meetingsOf(course.id),
      grade: summariseGrades(parts),
      attendance: toSummary(course, marksOf(course.id)),
    };
  });
}

/** Attendance of one course, for reading inside the transaction that changes it. */
export async function readAttendance(tx: Transaction, userId: string, course: Course): Promise<AttendanceSummary> {
  return toSummary(course, await countMarks(tx, userId, [course.id]));
}

type Marks = Awaited<ReturnType<typeof countMarks>>;

function countMarks(executor: Executor, userId: string, courseIds: string[] | SQLWrapper) {
  const { courseId, status } = attendanceRecords;
  return executor
    .select({ courseId, status, total: count() })
    .from(attendanceRecords)
    .where(and(eq(attendanceRecords.userId, userId), inArray(courseId, courseIds)))
    .groupBy(courseId, status);
}

function toSummary(course: Course, marks: Marks): AttendanceSummary {
  const total = (status: Marks[number]["status"]) => marks.find((mark) => mark.status === status)?.total ?? 0;
  const { plannedClasses, attendedBefore, missedBefore, minAttendance } = course;
  return summariseAttendance({
    plannedClasses,
    attendedBefore,
    missedBefore,
    minAttendance,
    attendedRecords: total("attended"),
    missedRecords: total("missed"),
  });
}

export function createCourse(userId: string, input: CourseInput): Promise<Course> {
  return change(userId, async (tx, student) => {
    const existing = await tx
      .select({ pattern: courses.pattern, archivedAt: courses.archivedAt })
      .from(courses)
      .where(eq(courses.userId, userId));
    if (existing.length >= MAX_COURSES) {
      throw limitReached(`You have ${MAX_COURSES} courses, the most you can keep. Delete one you do not need.`);
    }
    const patternsInUse = existing.filter((course) => !course.archivedAt).map((course) => course.pattern);
    return one(
      await tx
        .insert(courses)
        .values({ pattern: nextPattern(patternsInUse), minAttendance: student.defaultMinAttendance, ...input, userId })
        .returning(courseColumns),
    );
  });
}

export async function updateCourse(
  userId: string,
  courseId: string,
  { archived, ...fields }: CoursePatch,
): Promise<CourseDetail> {
  // Archiving twice keeps the first date.
  const archivedAt = archived ? sql`coalesce(${courses.archivedAt}, now())` : null;
  one(
    await db()
      .update(courses)
      .set({ ...fields, ...(archived !== undefined && { archivedAt }), updatedAt: new Date() })
      .where(and(eq(courses.userId, userId), eq(courses.id, courseId)))
      .returning({ id: courses.id }),
  );
  const course = await getCourse(userId, courseId);
  if (!course) throw new ApiError("not_found");
  return course;
}

/**
 * The database deletes its parts with it, and keeps its events without a course. Its attendance
 * warnings go too, because their link would lead nowhere.
 */
export function deleteCourse(userId: string, courseId: string): Promise<void> {
  return change(userId, async (tx) => {
    const { id } = one(
      await tx
        .delete(courses)
        .where(and(eq(courses.userId, userId), eq(courses.id, courseId)))
        .returning({ id: courses.id }),
    );
    await tx
      .delete(notifications)
      .where(and(eq(notifications.userId, userId), like(notifications.dedupeKey, `attendance:${id}:%`)));
  });
}

export async function findCourse(executor: Executor, userId: string, courseId: string): Promise<Course> {
  return one(
    await executor
      .select(courseColumns)
      .from(courses)
      .where(and(eq(courses.userId, userId), eq(courses.id, courseId))),
  );
}

interface StudentSettings {
  timezone: string;
  defaultMinAttendance: number;
}

/**
 * Runs a change with the student's row locked, so one student's changes happen one after another:
 * parallel requests cannot pass a row limit or slip between a check and its write.
 */
export function change<T>(
  userId: string,
  work: (tx: Transaction, student: StudentSettings) => Promise<T>,
): Promise<T> {
  return db().transaction(async (tx) => {
    const student = one(
      await tx
        .select({ timezone: users.timezone, defaultMinAttendance: users.defaultMinAttendance })
        .from(users)
        .where(eq(users.id, userId))
        .for("no key update"),
    );
    return work(tx, student);
  });
}

/** The row of a query that was scoped to one student and one id. */
export function one<T>(rows: readonly T[]): T {
  const [row] = rows;
  if (row === undefined) throw new ApiError("not_found");
  return row;
}

export const limitReached = (message: string): ApiError => new ApiError("limit_reached", { message });

export function refuse(fields: Problems): void {
  if (Object.keys(fields).length > 0) throw new ApiError("invalid_input", { fields });
}

function groupBy<T>(rows: readonly T[], key: (row: T) => string): (key: string) => T[] {
  const groups = new Map<string, T[]>();
  for (const row of rows) {
    const group = groups.get(key(row));
    if (group) group.push(row);
    else groups.set(key(row), [row]);
  }
  return (wanted) => groups.get(wanted) ?? [];
}
