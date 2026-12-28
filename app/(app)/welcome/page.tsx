import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Setup } from "@/components/welcome/Setup";
import { requireUser } from "@/lib/auth/require-user";
import { listCourses } from "@/lib/data/courses";
import { localDate } from "@/lib/logic";

export const metadata: Metadata = { title: "Set up" };

/** Shown until the student finishes or skips it. Courses added on an earlier visit are listed again. */
export default async function WelcomePage() {
  const user = await requireUser("verified");
  if (user.onboardedAt) redirect("/dashboard");
  const found = await listCourses(user.id, { archived: false });
  const courses = found.map(({ course: { id, name, pattern }, meetings }) => ({
    id,
    name,
    pattern,
    times: meetings.map(({ weekday, startMinute, endMinute }) => ({ weekday, startMinute, endMinute })),
  }));
  return <Setup saved={courses} today={localDate(new Date(), user.timezone)} />;
}
