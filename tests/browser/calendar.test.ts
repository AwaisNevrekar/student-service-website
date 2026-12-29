import { eq } from "drizzle-orm";
import { expect } from "vitest";
import { eventReminders, events } from "@/db/schema";
import { db } from "@/lib/db";
import { addDays, localDate } from "@/lib/logic";
import { createUser } from "../support/app";
import { button, choose, DESKTOP, dialog, field, focused, gone, heading, PHONE, sees, test, toast, visit } from "../support/browser";

const inWords = (date: string, format: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("en-GB", { ...format, timeZone: "UTC" }).format(new Date(date)).replace(",", "");
const month = (date: string) => inWords(date, { month: "long", year: "numeric" });

test("the calendar: month, week and agenda, an exam with a reminder, an assignment that is done, filters and delete", async ({ open }) => {
  const student = await createUser();
  const today = localDate(new Date(), "Asia/Dubai");
  const tomorrow = addDays(today, 1);
  const { data: course } = await student.client.post<{ id: string }>("/api/courses", { name: "Physics I", code: "PHYS 101" });
  await student.client.post("/api/events", { type: "assignment", title: "Lab report", startsAt: `${tomorrow}T19:59:00.000Z` });
  const page = await open({ as: student });
  const calendar = page.getByRole("main");
  await visit(page, "/calendar");
  await sees(heading(page, `Calendar, ${month(today)}`));

  // Moving, and the three views. Each view is a step that Back takes back.
  const nextMonth = `${today.slice(0, 7)}-28`;
  await button(page, "Next month").click();
  await sees(heading(page, `Calendar, ${month(addDays(nextMonth, 7))}`));
  await button(page, "Previous month").click();
  await button(page, "Next month").click();
  await button(calendar, "Today").click();
  await sees(heading(page, `Calendar, ${month(today)}`));
  await choose(calendar, "Week");
  await sees(button(page, "Next week"), button(page, /^Lab report, Assignment, /));
  await choose(calendar, "Agenda");
  await sees(button(page, "Next 4 weeks"), heading(page, inWords(tomorrow, { weekday: "long", day: "numeric", month: "long", year: "numeric" })));
  await sees(button(calendar, "Lab report"));
  await page.goBack();
  await sees(button(page, "Next week"));
  await page.goBack();
  await sees(page.getByRole("grid", { name: month(today) }));

  // An exam on the day that is chosen, with a reminder of its own.
  await page.getByRole("gridcell", { name: new RegExp(`^${inWords(tomorrow, { weekday: "long", day: "numeric", month: "long", year: "numeric" })}`) }).click();
  const day = page.getByRole("complementary");
  await button(day, /^Add on /).click();
  const add = dialog(page, "Add");
  await choose(add, "Exam");
  expect(await field(add, "Date").inputValue()).toBe(tomorrow);
  await field(add, "Title").fill("Midterm exam");
  await field(add, "Starts").fill("10:00");
  await field(add, "Ends (optional)").fill("12:00");
  await field(add, "Course (optional)").selectOption("PHYS 101, Physics I");
  await button(add, "Change the reminders").click();
  await button(add, "1 week before").click();
  await button(add, "30 minutes before").click();
  await button(add, "Save").click();
  await sees(toast(page, /^Exam added\. .*, 10:00\.$/));
  await gone(add);
  await sees(button(day, "Midterm exam"));
  const exam = async () => (await db().select().from(events).where(eq(events.userId, student.id))).find(({ type }) => type === "exam");
  const saved = await exam();
  expect(saved).toMatchObject({ title: "Midterm exam", courseId: course.id, startsAt: new Date(`${tomorrow}T06:00:00Z`), endsAt: new Date(`${tomorrow}T08:00:00Z`) });
  const reminders = async () =>
    (await db().select().from(eventReminders).where(eq(eventReminders.eventId, saved?.id ?? "")))
      .map(({ offsetMinutes }) => offsetMinutes)
      .sort((a, b) => a - b);
  expect(await reminders()).toEqual([30, 120, 1440]);

  await button(page, "View").click();
  const edit = dialog(page, "Edit exam");
  await field(edit, "Title").fill("Midterm exam, hall B");
  await button(edit, "Save changes").click();
  await sees(toast(page, "Changes saved."));
  await gone(edit);
  await sees(button(day, "Midterm exam, hall B"));
  expect(await exam()).toMatchObject({ title: "Midterm exam, hall B", startsAt: saved?.startsAt });
  expect(await reminders()).toEqual([30, 120, 1440]);

  // Done
  await button(day, "Lab report").click();
  const assignment = dialog(page, "Edit assignment");
  await button(assignment, "Mark as done: Lab report").click();
  await sees(toast(page, "Done. Its reminders are off."), button(assignment, "Done: Lab report"));
  await button(assignment, "Close").click();
  await gone(assignment);
  await sees(day.getByRole("listitem").filter({ hasText: "Lab report" }).getByText("Done", { exact: true }));
  expect((await db().select().from(events).where(eq(events.title, "Lab report"))).find(({ userId }) => userId === student.id)?.completedAt).toBeInstanceOf(Date);

  // Filters
  const filter = (label: string) => field(calendar, label).filter({ visible: true });
  await filter("Kind").selectOption("Exam");
  await gone(button(day, "Lab report"));
  await sees(button(day, "Midterm exam, hall B"));
  // On a phone they are below the grid, so above it stands what is chosen.
  await page.setViewportSize(PHONE);
  await button(calendar, "Clear filter").press("Enter");
  await sees(button(day, "Lab report"));
  await expect.poll(() => page.evaluate(() => (document.activeElement as HTMLElement).dataset.day)).toBe(tomorrow);
  await page.setViewportSize(DESKTOP);
  await filter("Course").selectOption("PHYS 101, Physics I");
  await gone(button(day, "Lab report"));
  await filter("Kind").selectOption("Class");
  await sees(heading(day, "Nothing matches this filter."));
  await button(day, "Clear filter").press("Enter");
  await sees(button(day, "Lab report"), button(day, "Midterm exam, hall B"));
  await expect.poll(() => focused(page)).toMatch(/^h2 /); // the day of the card
  expect(new URL(page.url()).searchParams.get("type")).toBeNull();

  // Delete, with the question first.
  await button(day, "Midterm exam, hall B").click();
  await button(edit, "Delete").click();
  const question = dialog(page, 'Delete "Midterm exam, hall B"?');
  await expect.poll(() => focused(page)).toBe("button Keep it");
  await button(question, "Keep it").click();
  await gone(question);
  expect(await exam()).toBeDefined();
  await button(edit, "Delete").click();
  await button(question, "Delete").click();
  await sees(toast(page, "Exam deleted."));
  await gone(edit, button(day, "Midterm exam, hall B"));
  await expect.poll(() => focused(page)).toMatch(/^h1 Calendar/);
  expect(await exam()).toBeUndefined();
  expect(await reminders()).toEqual([]);
});
