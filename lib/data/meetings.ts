import "server-only";
import { and, eq } from "drizzle-orm";
import { classMeetings } from "@/db/schema";
import { db } from "@/lib/db";
import { meetingProblems, type MeetingInput, type MeetingPatch } from "@/lib/schemas/courses";
import { change, findCourse, limitReached, meetingColumns, one, refuse, type Meeting } from "./courses";

const MAX_MEETINGS = 20;

const mine = (userId: string, meetingId: string) =>
  and(eq(classMeetings.userId, userId), eq(classMeetings.id, meetingId));

export function createMeeting(userId: string, courseId: string, input: MeetingInput): Promise<Meeting> {
  return change(userId, async (tx) => {
    await findCourse(tx, userId, courseId);
    const existing = await tx.$count(
      classMeetings,
      and(eq(classMeetings.userId, userId), eq(classMeetings.courseId, courseId)),
    );
    if (existing >= MAX_MEETINGS) {
      throw limitReached(`This course has ${MAX_MEETINGS} class times, the most it can have.`);
    }
    return one(await tx.insert(classMeetings).values({ ...input, userId, courseId }).returning(meetingColumns));
  });
}

export function updateMeeting(userId: string, meetingId: string, patch: MeetingPatch): Promise<Meeting> {
  return change(userId, async (tx) => {
    const current = one(await tx.select(meetingColumns).from(classMeetings).where(mine(userId, meetingId)));
    const merged = { ...current, ...patch };
    refuse(meetingProblems(merged));
    return one(await tx.update(classMeetings).set(merged).where(mine(userId, meetingId)).returning(meetingColumns));
  });
}

/** Attendance already marked for it stays in the course, without a class time. */
export async function deleteMeeting(userId: string, meetingId: string): Promise<void> {
  one(await db().delete(classMeetings).where(mine(userId, meetingId)).returning({ id: classMeetings.id }));
}
