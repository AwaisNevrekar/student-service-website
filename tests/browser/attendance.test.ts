import { eq } from "drizzle-orm";
import { expect } from "vitest";
import { attendanceRecords, classMeetings, courses } from "@/db/schema";
import { db } from "@/lib/db";
import { addDays, localDate, weekdayOf } from "@/lib/logic";
import { createUser } from "../support/app";
import { button, choose, dialog, field, focused, gone, heading, link, PHONE, sees, test, toast, visit } from "../support/browser";

test("attendance on Today and on the course page: mark, change, delete, undo, and how many can still be missed", async ({ open }) => {
  const student = await createUser();
  const today = localDate(new Date(), "Asia/Dubai");
  // The example of docs/ux/COPY.md 7.2: 30 classes, 75%, 14 attended and 4 missed. 7 may be missed, so 3 more.
  const [course] = await db()
    .insert(courses)
    .values({ userId: student.id, name: "Physics I", plannedClasses: 30, minAttendance: 75, attendedBefore: 14, missedBefore: 4 })
    .returning();
  const courseId = course?.id ?? "";
  // At one minute past midnight, so today's class has always begun.
  await db().insert(classMeetings).values({ userId: student.id, courseId, weekday: weekdayOf(today), startMinute: 1, endMinute: 61 });
  const marks = async () =>
    (await db().select().from(attendanceRecords).where(eq(attendanceRecords.courseId, courseId)).orderBy(attendanceRecords.heldOn)).map(
      ({ heldOn, status }) => `${heldOn} ${status}`,
    );
  const canMiss = (words: string) => `You can miss ${words} and still meet the 75% minimum.`;

  const page = await open({ as: student, viewport: PHONE });
  await visit(page, "/dashboard");
  const attended = button(page, /^Attended, Physics I, .*00:01$/);
  const missed = button(page, /^Missed, Physics I, .*00:01$/);
  await missed.click();
  await sees(toast(page, "Marked as missed."), toast(page, canMiss("2 more classes")));
  expect(await missed.getAttribute("aria-pressed")).toBe("true");
  expect(await marks()).toEqual([`${today} missed`]);
  await button(page, "Undo").click();
  await expect.poll(marks).toEqual([]);
  await expect.poll(() => missed.getAttribute("aria-pressed")).toBe("false");
  await missed.click();
  await sees(toast(page, "Marked as missed."));
  await attended.click();
  await sees(toast(page, "Marked as attended."), toast(page, canMiss("3 more classes")));
  expect(await attended.getAttribute("aria-pressed")).toBe("true");
  expect(await missed.getAttribute("aria-pressed")).toBe("false");
  expect(await marks()).toEqual([`${today} attended`]);

  await visit(page, `/courses/${courseId}?tab=attendance`);
  await sees(heading(page, canMiss("3 more classes")));
  await button(page, /^Change, .*00:01$/).click();
  const change = dialog(page, "Change attendance");
  await choose(change, "Missed");
  await button(change, "Save changes").click();
  await sees(toast(page, "Marked as missed."), heading(page, canMiss("2 more classes")));
  await gone(change);
  expect(await marks()).toEqual([`${today} missed`]);

  // One of an earlier day.
  const earlier = addDays(today, -7);
  await button(page, "Mark a class").click();
  const add = dialog(page, "Mark a class");
  await field(add, "Date").fill(earlier);
  await choose(add, "Missed");
  await button(add, "Save").click();
  await sees(heading(page, canMiss("only 1 more class")));
  await gone(add);
  expect(await marks()).toEqual([`${earlier} missed`, `${today} missed`]);

  // Newest first. The row that goes away hands the keyboard to the next one, and the last one to the heading.
  const remove = button(page, /^Delete, .*00:01$/);
  // The message before has an `Undo` too, and is there for a moment longer. A press must not reach it.
  const fading = page.evaluate(
    () =>
      new Promise<boolean>((resolve) => {
        const look = new MutationObserver(() => {
          const old = document.querySelector("[data-toasts] [data-leaving]");
          if (!old) return;
          look.disconnect();
          resolve(old.matches("[inert]"));
        });
        look.observe(document.body, { subtree: true, childList: true, attributes: true });
      }),
  );
  await remove.first().press("Enter");
  await sees(toast(page, "Mark removed."), heading(page, canMiss("2 more classes")));
  expect(await fading).toBe(true);
  await expect.poll(() => focused(page)).toMatch(/^button Change, .*00:01$/);
  expect(await marks()).toEqual([`${earlier} missed`]);
  await button(page, "Undo").click();
  await sees(heading(page, canMiss("only 1 more class")));
  expect(await marks()).toEqual([`${earlier} missed`, `${today} missed`]);
  await remove.first().press("Enter");
  await sees(heading(page, canMiss("2 more classes")));
  await remove.press("Enter");
  await sees(heading(page, canMiss("3 more classes")), heading(page, "No classes marked yet."));
  await expect.poll(() => focused(page)).toBe("h2 Classes you marked");
  expect(await marks()).toEqual([]);

  // Two more missed, and Today warns.
  for (const heldOn of [earlier, today]) await student.client.post(`/api/courses/${courseId}/attendance`, { heldOn, status: "missed" });
  await visit(page, "/dashboard");
  const warnings = page.getByRole("region", { name: "Attendance warnings" });
  await sees(link(warnings, "Physics I"), warnings.getByText("Close to the limit"), warnings.getByText(canMiss("only 1 more class")));
});
