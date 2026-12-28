import "server-only";
import { and, desc, eq, sql } from "drizzle-orm";
import { attendanceRecords, classMeetings, courses, notifications } from "@/db/schema";
import { db, type Transaction } from "@/lib/db";
import { ApiError } from "@/lib/http/errors";
import { expandMeetings, localDate, localDayBounds, type AttendanceStatus, type AttendanceSummary } from "@/lib/logic";
import {
  ATTENDANCE_WORDS,
  attendanceSentence,
  type AttendanceInput,
  type AttendancePatch,
} from "@/lib/schemas/attendance";
import {
  change,
  findCourse,
  limitReached,
  meetingColumns,
  one,
  readAttendance,
  refuse,
  type Course,
} from "./courses";

/** As many as a course can have classes. The contract sets no limit of its own. */
const MAX_RECORDS = 500;
const WARNINGS: readonly AttendanceStatus[] = ["close", "at_limit", "below"];

export type AttendanceRecord = Omit<typeof attendanceRecords.$inferSelect, "userId">;

export interface AttendanceResult {
  record: AttendanceRecord;
  /** The whole course, counted after the change. */
  summary: AttendanceSummary;
}

const recordColumns = {
  id: attendanceRecords.id,
  courseId: attendanceRecords.courseId,
  meetingId: attendanceRecords.meetingId,
  heldOn: attendanceRecords.heldOn,
  status: attendanceRecords.status,
  note: attendanceRecords.note,
};

const myRecord = (userId: string, recordId: string) =>
  and(eq(attendanceRecords.userId, userId), eq(attendanceRecords.id, recordId));

/** Newest first. Null when the course does not exist or belongs to someone else. */
export async function listAttendance(userId: string, courseId: string): Promise<AttendanceRecord[] | null> {
  const [records, owned] = await Promise.all([
    db()
      .select(recordColumns)
      .from(attendanceRecords)
      .where(and(eq(attendanceRecords.userId, userId), eq(attendanceRecords.courseId, courseId)))
      .orderBy(desc(attendanceRecords.heldOn), attendanceRecords.id),
    db().$count(courses, and(eq(courses.userId, userId), eq(courses.id, courseId))),
  ]);
  return owned > 0 ? records : null;
}

/** Marks a class. The same class time on the same day updates the mark that is already there. */
export function saveAttendance(userId: string, courseId: string, input: AttendanceInput): Promise<AttendanceResult> {
  return change(userId, async (tx, { timezone }) => {
    const course = await findCourse(tx, userId, courseId);
    const { meetingId, heldOn } = input;
    await checkDay(tx, userId, { courseId, meetingId, heldOn, timezone });
    const [existing] = meetingId ? await marksOn(tx, userId, meetingId, heldOn) : [];
    return markAndWarn(tx, userId, course, async () => {
      if (existing) {
        const changes = { ...existing, ...input };
        return tx.update(attendanceRecords).set(changes).where(myRecord(userId, existing.id)).returning(recordColumns);
      }
      const inCourse = and(eq(attendanceRecords.userId, userId), eq(attendanceRecords.courseId, courseId));
      if ((await tx.$count(attendanceRecords, inCourse)) >= MAX_RECORDS) {
        throw limitReached(`This course has ${MAX_RECORDS} marked classes, the most it can have.`);
      }
      return tx.insert(attendanceRecords).values({ ...input, userId, courseId }).returning(recordColumns);
    });
  });
}

export function updateAttendance(userId: string, recordId: string, patch: AttendancePatch): Promise<AttendanceResult> {
  return change(userId, async (tx, { timezone }) => {
    const current = one(await tx.select(recordColumns).from(attendanceRecords).where(myRecord(userId, recordId)));
    const course = await findCourse(tx, userId, current.courseId);
    const merged = { ...current, ...patch };
    // An old mark stays editable after its class time moved to another weekday, as long as its day stays.
    if (merged.heldOn !== current.heldOn) {
      await checkDay(tx, userId, { ...merged, timezone });
      if (merged.meetingId && (await marksOn(tx, userId, merged.meetingId, merged.heldOn)).length > 0) {
        throw new ApiError("conflict", { message: "This class is already marked on that day." });
      }
    }
    return markAndWarn(tx, userId, course, () =>
      tx.update(attendanceRecords).set(merged).where(myRecord(userId, recordId)).returning(recordColumns),
    );
  });
}

/** Returns the record it removed. */
export function deleteAttendance(userId: string, recordId: string): Promise<AttendanceResult> {
  return change(userId, async (tx) => {
    const record = one(
      await tx.delete(attendanceRecords).where(myRecord(userId, recordId)).returning(recordColumns),
    );
    const course = await findCourse(tx, userId, record.courseId);
    return { record, summary: await readAttendance(tx, userId, course) };
  });
}

function marksOn(tx: Transaction, userId: string, meetingId: string, heldOn: string) {
  return tx
    .select(recordColumns)
    .from(attendanceRecords)
    .where(
      and(
        eq(attendanceRecords.userId, userId),
        eq(attendanceRecords.meetingId, meetingId),
        eq(attendanceRecords.heldOn, heldOn),
      ),
    );
}

interface Day {
  courseId: string;
  meetingId?: string | null;
  heldOn: string;
  timezone: string;
}

/** Today at the latest, and a day on which the calendar shows this class. */
async function checkDay(tx: Transaction, userId: string, day: Day): Promise<void> {
  const { courseId, meetingId, heldOn, timezone } = day;
  if (heldOn > localDate(new Date(), timezone)) refuse({ heldOn: "Choose today or an earlier date." });
  if (!meetingId) return;
  const [meeting] = await tx
    .select(meetingColumns)
    .from(classMeetings)
    .where(
      and(eq(classMeetings.userId, userId), eq(classMeetings.id, meetingId), eq(classMeetings.courseId, courseId)),
    );
  if (!meeting) throw new ApiError("not_found", { fields: { meetingId: "This was deleted. Choose another one." } });
  const { start, end } = localDayBounds(heldOn, timezone);
  if (!expandMeetings([meeting], start, end, timezone).some(({ date }) => date === heldOn)) {
    refuse({ heldOn: "This class is not on that day. Choose another date." });
  }
}

/** Saves a mark, and tells the student once when it moves the course closer to, onto or past its limit. */
async function markAndWarn(
  tx: Transaction,
  userId: string,
  course: Course,
  save: () => PromiseLike<AttendanceRecord[]>,
): Promise<AttendanceResult> {
  const before = await readAttendance(tx, userId, course);
  const record = one(await save());
  const summary = await readAttendance(tx, userId, course);
  if (summary.status !== before.status && WARNINGS.includes(summary.status)) {
    await tx
      .insert(notifications)
      .values({
        userId,
        kind: "attendance",
        title: `${course.name}: ${ATTENDANCE_WORDS[summary.status]}`,
        body: attendanceSentence(summary),
        href: `/courses/${course.id}?tab=attendance`,
        dedupeKey: `attendance:${course.id}:${summary.status}`,
        // Not the default, which is when the transaction began: marks saved at the same moment wait for each
        // other, and their notifications must stand in the order of the marks.
        createdAt: sql`clock_timestamp()`,
      })
      .onConflictDoNothing();
  }
  return { record, summary };
}
