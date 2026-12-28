import type { Metadata } from "next";
import { cache } from "react";
import { z } from "zod";
import { CourseView } from "@/components/courses/CourseView";
import { MissingCourse } from "@/components/courses/MissingCourse";
import { sameTimes, termClasses } from "@/components/courses/timetable";
import { EventPanel } from "@/components/event/EventPanel";
import { currentUser, requireUser } from "@/lib/auth/require-user";
import { listAttendance } from "@/lib/data/attendance";
import { getCourse, listCourses } from "@/lib/data/courses";
import { log } from "@/lib/log";
import { localDate } from "@/lib/logic";

type Props = { params: Promise<{ courseId: string }> };

/** Once for the title and the page. Anything that is not an id is a course nobody has. */
const readCourse = cache(async (userId: string, courseId: string) =>
  z.uuid().safeParse(courseId).success ? getCourse(userId, courseId) : null,
);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const user = await currentUser();
  const detail = user && (await readCourse(user.id, (await params).courseId));
  return { title: detail?.course.name ?? "Page not found" };
}

export default async function CoursePage({ params }: Props) {
  const { id, timezone } = await requireUser();
  const { courseId } = await params;
  const detail = await readCourse(id, courseId);
  // Not notFound(): the answer has begun with the loading state, so it would be 200 all the same, and the thrown error
  // breaks the rest of the stream.
  if (!detail) return <MissingCourse />;

  // The other tabs still work when one of these cannot be read.
  const [records, active] = await Promise.all([
    listAttendance(id, courseId).catch((error: unknown) => {
      log.error("course_attendance_unreadable", {}, error);
      return null;
    }),
    listCourses(id, { archived: false }),
  ]);
  const others = active.filter(({ course }) => course.id !== courseId);

  return (
    <>
      <CourseView
        detail={detail}
        records={records}
        today={localDate(new Date(), timezone)}
        term={termClasses(detail.meetings, timezone)}
        clashes={sameTimes(detail, others)}
        others={others.flatMap(({ course, meetings }) =>
          meetings.map(({ id: key, weekday, startMinute, endMinute }) => ({ id: key, weekday, startMinute, endMinute, code: course.code })),
        )}
      />
      <EventPanel />
    </>
  );
}
