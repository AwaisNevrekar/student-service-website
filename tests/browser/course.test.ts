import { and, eq } from "drizzle-orm";
import { expect } from "vitest";
import { courses, events, gradeComponents, gradeScores } from "@/db/schema";
import { db } from "@/lib/db";
import { createUser } from "../support/app";
import { arrive, button, dialog, field, focused, gone, heading, link, sees, test, toast, visit } from "../support/browser";

test("a course from its first part to its last score: what the calculator says, archive, restore and delete", async ({ open }) => {
  const student = await createUser();
  const page = await open({ as: student });
  await visit(page, "/courses");
  await button(page, "Add a course").first().click();
  const add = dialog(page, "Add");
  await field(add, "Course name").fill("Physics I");
  await field(add, "Course code (optional)").fill("PHYS 101");
  await button(add, "Save").click();
  await sees(toast(page, "Physics I added."));
  await gone(add);
  const card = link(page, "PHYS 101 Physics I");
  await card.click();
  await arrive(page, /^\/courses\/[0-9a-f-]{36}$/);
  const id = page.url().split("/").at(-1) ?? "";
  const saved = async () => (await db().select().from(courses).where(eq(courses.id, id)))[0];
  expect(await saved()).toMatchObject({ userId: student.id, name: "Physics I", code: "PHYS 101", targetGrade: null });

  // The words of docs/ux/COPY.md 7.1: the state, and the sentence as a screen reader gets it.
  const calculator = page.getByRole("region", { name: "What do I need?", exact: true });
  const says = (word: string, sentence: string) =>
    sees(calculator.getByText(word, { exact: true }), calculator.getByRole("status").getByText(`${word}. ${sentence}`, { exact: true }));
  const target = calculator.getByRole("textbox", { name: "Target grade (%)" });
  const slip = page.getByRole("region", { name: "Current grade", exact: true });
  await sees(slip.getByText("Not set up", { exact: true }));
  await says("Not set up", "Add the parts of this grade first.");

  await button(page, "Add a part").click();
  const part = dialog(page, "Add a part");
  const parts = [["Assignments", "30", "3"], ["Midterm", "30", "1"], ["Final", "40", "1"]] as const;
  for (const [name, weight, count] of parts) {
    await field(part, "Part name").fill(name);
    await field(part, "Weight (%)").fill(weight);
    await field(part, "How many scores will it have?").fill(count);
    if (name === "Final") break;
    await button(part, "Save and add another").click();
    await sees(part.getByRole("status").getByText(`${name} added.`));
    await expect.poll(() => focused(page)).toBe("input Part name");
  }
  await button(part, "Save").click();
  await sees(toast(page, "Final added."));
  await gone(part);
  await says("Within reach", "You need an average of 80.0% on every part to finish with 80%.");
  await sees(slip.getByText("No scores yet", { exact: true }), slip.getByText("Your grade shows here after the first score."));

  const addScore = async (name: string, score: string, of: string, grade: string) => {
    await button(page, `Add score, ${name}`).click();
    await add.getByRole("textbox", { name: "Score", exact: true }).fill(score);
    await field(add, "Out of").fill(of);
    await button(add, "Save").click();
    await sees(toast(page, `Score added. Your grade is now ${grade}%.`));
    await gone(add);
  };
  await addScore("Assignments", "8", "10", "80.0");
  await addScore("Assignments", "45", "50", "85.0");
  await addScore("Midterm", "72", "100", "77.2");
  await sees(slip.getByText("77.2%", { exact: true }), slip.getByText("From the 50% of the course that is graded so far."));
  await says("Within reach", "You need an average of 82.8% on the work that is left to finish with 80%.");

  await target.fill("38");
  await says("Already reached", "You will finish with at least 38.6%, even with 0 on the work that is left.");
  await target.fill("95");
  await says("Out of reach", "With 100% on all the work that is left, you would finish with 88.6%.");
  await button(calculator, "Use 88% as my target").click();
  await sees(toast(page, "Your target is 88%."));
  await says("Within reach", "You need an average of 98.8% on the work that is left to finish with 88%.");
  expect(await saved()).toMatchObject({ targetGrade: 88 });
  // That button is gone now, and the slider has the keyboard.
  const slider = calculator.getByRole("slider", { name: "Target grade (%)" });
  const sliderHasFocus = () => slider.evaluate((element) => element === document.activeElement);
  await expect.poll(sliderHasFocus).toBe(true);

  await addScore("Assignments", "7", "10", "76.0");
  await says("Out of reach", "With 100% on all the work that is left, you would finish with 85.6%.");
  await target.fill("70");
  await says("Within reach", "You need an average of 61.0% on the work that is left to finish with 70%.");
  await slider.press("ArrowLeft");
  await says("Within reach", "You need an average of 58.5% on the work that is left to finish with 69%.");
  await button(calculator, "Save as my target").press("Enter");
  await sees(toast(page, "Your target is 69%."));
  await expect.poll(sliderHasFocus).toBe(true);
  expect(await saved()).toMatchObject({ targetGrade: 69 });

  await addScore("Final", "60", "100", "69.6");
  await says("Target met", "Everything is graded. You finished with 69.6%.");
  await target.fill("75");
  await says("Below target", "Everything is graded. You finished with 69.6%. Your target was 75%.");
  await button(page, "Course options").click();
  await page.getByRole("menuitem", { name: "Edit course" }).click();
  const edit = dialog(page, "Edit course");
  await button(edit, "More options").click();
  await field(edit, "Target grade (%) (optional)").fill("");
  await button(edit, "Save changes").click();
  await sees(toast(page, "Changes saved."));
  await gone(edit);
  await visit(page, `/courses/${id}`);
  await says("All graded", "Everything is graded. You finished with 69.6%.");
  expect(await saved()).toMatchObject({ targetGrade: null });

  await button(page, "Midterm").click();
  const score = dialog(page, "Edit score");
  await button(score, "Delete").click();
  await button(dialog(page, "Delete Midterm?"), "Delete").click();
  await sees(toast(page, "Midterm deleted."));
  await gone(score);
  await expect.poll(() => focused(page)).toBe("h1 Physics I");
  await says("Out of reach", "With 100% on all the work that is left, you would finish with 78.0%.");

  // Something that is due in this course. It outlives the course.
  await student.client.post("/api/events", { type: "assignment", title: "Lab report", courseId: id, startsAt: "2027-03-01T08:00:00.000Z" });
  await button(page, "Course options").click();
  await page.getByRole("menuitem", { name: "Archive course" }).click();
  await sees(toast(page, "Physics I is archived."), page.getByText("This course is archived. It is not on Today."));
  await button(page, "Restore").press("Enter");
  await sees(toast(page, "Physics I is back in your courses."));
  await expect.poll(() => focused(page)).toBe("a Grades");
  await button(page, "Course options").click();
  await page.getByRole("menuitem", { name: "Archive course" }).click();
  await sees(toast(page, "Physics I is archived."));
  expect(await saved()).toMatchObject({ archivedAt: expect.any(Date) });
  await link(page, "Courses").first().click();
  await arrive(page, "/courses");
  await gone(card);
  await link(page, "Archived courses").click();
  await sees(heading(page, "Archived courses"));
  await expect.poll(() => focused(page)).toBe("h1 Archived courses");
  await button(page, "Restore Physics I").press("Enter");
  await sees(toast(page, "Physics I is back in your courses."));
  await gone(button(page, "Restore Physics I"));
  await expect.poll(() => focused(page)).toBe("h1 Archived courses");
  expect(await saved()).toMatchObject({ archivedAt: null });

  await page.goBack();
  await card.click();
  await arrive(page, `/courses/${id}`);
  const remove = async () => {
    await button(page, "Course options").click();
    await page.getByRole("menuitem", { name: "Delete course" }).click();
  };
  const question = dialog(page, "Delete Physics I?");
  await remove();
  await expect.poll(() => focused(page)).toBe("button Keep it");
  await button(question, "Keep it").click();
  await gone(question);
  expect(await saved()).toBeDefined();
  await remove();
  await button(question, "Delete course").click();
  await arrive(page, "/courses");
  await sees(toast(page, "Physics I deleted. Its deadlines are still in your calendar."));
  await gone(card);
  await expect.poll(() => focused(page)).not.toBe("nothing");
  expect(await saved()).toBeUndefined();
  expect(await db().$count(gradeComponents, eq(gradeComponents.userId, student.id))).toBe(0);
  expect(await db().$count(gradeScores, eq(gradeScores.userId, student.id))).toBe(0);
  expect(await db().select().from(events).where(eq(events.userId, student.id))).toMatchObject([{ title: "Lab report", courseId: null }]);
});

test("how the grade is worked out, with the numbers of the example, and weights that are not 100 together", async ({ open }) => {
  const student = await createUser();
  const create = async (path: string, body: object) => (await student.client.post<{ id: string }>(path, body)).data.id;
  const id = await create("/api/courses", { name: "Physics I", targetGrade: 80 });
  const part = (name: string, kind: string, weight: number, expectedCount: number) =>
    create(`/api/courses/${id}/components`, { name, kind, weight, expectedCount });
  const assignments = await part("Assignments", "assignment", 30, 3);
  const midterm = await part("Midterm", "midterm", 30, 1);
  const final = await part("Final", "final", 40, 1);
  for (const [to, score, maxScore] of [[assignments, 8, 10], [assignments, 45, 50], [midterm, 72, 100]] as const) {
    await create(`/api/components/${to}/scores`, { title: "Score", score, maxScore });
  }
  const page = await open({ as: student });
  await visit(page, `/courses/${id}`);
  const sum = page.getByRole("group").filter({ hasText: "How we work it out" });
  await sum.getByText("How we work it out", { exact: true }).click();
  // docs/ux/COPY.md 7.1, "How we work it out": the lines and the numbers of its example. The signs are read out as words.
  const lines = [
    "Each part gives points: its average × the weight that is graded so far.",
    "Assignments: 85.0% × 20 = 17.0 2 of 3 scores are in, so 20 of its 30 counts now.",
    "Midterm: 72.0% × 30 = 21.6",
    "Together: 38.6 points of 50. 38.6 ÷ 50 = 77.2%",
    "For the target: 80% of 100 is 80 points. You have 38.6, so you need 41.4 more. 50 points are not graded yet. 41.4 ÷ 50 = 82.8%",
    "We calculate with exact numbers and round only what you see. The grade you need is rounded up.",
  ];
  const list = sum.getByRole("list").first();
  await sees(list);
  const linesWithout = (left: string) =>
    list.evaluate((element, left) => {
      const copy = element.cloneNode(true) as HTMLElement;
      for (const one of copy.querySelectorAll(left)) one.remove();
      for (const one of copy.querySelectorAll("li > span")) one.prepend(" ");
      return [...copy.querySelectorAll("li")]
        .filter((line) => !line.querySelector("li"))
        .map((line) => line.textContent.replace(/\s+/g, " ").trim());
    }, left);
  expect(await linesWithout(".sr-only")).toEqual(lines);
  const asWords = (line: string) => line.replaceAll("×", "times").replaceAll("÷", "divided by").replaceAll("=", "equals");
  expect(await linesWithout("[aria-hidden]")).toEqual(lines.map(asWords));

  const weights = page.getByText("Your weights add up to");
  await gone(weights);
  for (const [weight, sentence] of [
    [30, "Your weights add up to 90%. Add the missing part when you know it. Until then we work with 90%."],
    [55, "Your weights add up to 115%. Check them with your course outline. Until then we work with 115%."],
  ] as const) {
    await student.client.patch(`/api/components/${final}`, { weight });
    await visit(page, `/courses/${id}`);
    await sees(page.getByText(sentence, { exact: true }));
  }
});

test("a target that is moved while the last one is being saved stays where the student put it", async ({ open }) => {
  const student = await createUser();
  const { data } = await student.client.post<{ id: string }>("/api/courses", { name: "Physics I" });
  await student.client.post(`/api/courses/${data.id}/components`, { name: "Final", kind: "final", weight: 100, expectedCount: 1 });
  const page = await open({ as: student });
  await visit(page, `/courses/${data.id}`);
  // The page is read again after a save. This is a slow line, which gives the student time to go on.
  let letGo = () => {};
  const slow = new Promise<void>((resolve) => (letGo = resolve));
  let waiting = 0;
  await page.route((url) => url.searchParams.has("_rsc") && url.pathname === `/courses/${data.id}`, async (route) => {
    waiting++;
    await slow;
    await route.continue();
  });
  const target = page.getByRole("textbox", { name: "Target grade (%)" });
  await target.fill("85");
  await button(page, "Save as my target").click();
  await sees(toast(page, "Your target is 85%."));
  await expect.poll(() => waiting).toBeGreaterThan(0);
  await page.getByRole("slider", { name: "Target grade (%)" }).press("ArrowLeft");
  expect(await target.inputValue()).toBe("84");
  // A new name shows when the page has been read.
  await student.client.patch(`/api/courses/${data.id}`, { name: "Physics II" });
  letGo();
  await sees(heading(page, "Physics II"));
  expect(await target.inputValue()).toBe("84");
});

test("a score typed while the course is still on its way is saved as it was typed", async ({ open }) => {
  const student = await createUser();
  const { data: course } = await student.client.post<{ id: string }>("/api/courses", { name: "Physics I" });
  const { data: part } = await student.client.post<{ id: string }>(`/api/courses/${course.id}/components`, {
    name: "Quizzes",
    kind: "quiz",
    weight: 20,
    expectedCount: 4,
  });
  await student.client.post(`/api/components/${part.id}/scores`, { title: "Quizzes 1", score: 45, maxScore: 50 });
  const page = await open({ as: student });
  await visit(page, `/courses/${course.id}`);
  // A slow line: the form is there before the numbers it starts with.
  let letGo = () => {};
  const slow = new Promise<void>((resolve) => (letGo = resolve));
  await page.route((url) => url.pathname === `/api/courses/${course.id}`, async (route) => {
    await slow;
    await route.continue();
  });
  await button(page, "Add score, Quizzes").click();
  const add = dialog(page, "Add");
  await add.getByRole("textbox", { name: "Score", exact: true }).fill("7");
  const outOf = field(add, "Out of");
  await page.keyboard.press("Tab");
  await expect.poll(() => focused(page)).toBe("input Out of");
  expect(await outOf.inputValue()).toBe("100");
  letGo();
  // The course is here. The field with the cursor stays as it is, and what is typed takes the place of all of it.
  await expect.poll(() => field(add, "Name of this score").inputValue()).toBe("Quizzes 2");
  await page.keyboard.type("10");
  expect(await outOf.inputValue()).toBe("10");
  await button(add, "Save").click();
  await gone(add);
  await expect
    .poll(() => db().select({ score: gradeScores.score, of: gradeScores.maxScore }).from(gradeScores).where(and(eq(gradeScores.userId, student.id), eq(gradeScores.title, "Quizzes 2"))))
    .toEqual([{ score: 7, of: 10 }]);
});
