import type { Page } from "playwright-core";
import { describe, expect } from "vitest";
import { createUser } from "../support/app";
import { button, calm, dialog, field, focused, gone, heading, link, sees, test, toast, visit } from "../support/browser";
import { fillTerm } from "../support/records";

/** Everything here is pressed with Enter, as a keyboard and a screen reader do. */
const press = (control: ReturnType<typeof button>) => control.press("Enter");

/** Where the focus is once the page has been read again. "nothing" sends a keyboard back to the top of the page. */
async function focusAfter(page: Page): Promise<string> {
  await calm(page);
  // A panel hands it back 300 ms after it closed (`useReturnFocus`). Longer than a second is lost.
  for (const start = Date.now(); Date.now() - start < 1_000 && (await focused(page)) === "nothing"; ) await calm(page);
  return focused(page);
}

/** As on a phone of a few years ago: a frame can come before React has drawn the change. */
async function slowly(page: Page): Promise<Page> {
  const devtools = await page.context().newCDPSession(page);
  await devtools.send("Emulation.setCPUThrottlingRate", { rate: 4 });
  return page;
}

describe("after a control that takes itself away, the keyboard goes on from a sensible place", () => {
  test("on Today: the panel of an event, its delete button, the bell and a message", async ({ open }) => {
    const student = await createUser();
    await fillTerm(student);
    const page = await open({ as: student });
    await visit(page, "/dashboard");

    const row = link(page, "Problem set 6");
    await press(row);
    const edit = dialog(page, "Edit assignment");
    await sees(field(edit, "Title"));
    await page.keyboard.press("Escape");
    await gone(edit);
    expect(await focusAfter(page)).toBe("a Problem set 6");
    // With something typed, Escape asks first. Going on brings back the field.
    await press(row);
    await field(edit, "Title").fill("Problem set six");
    await page.keyboard.press("Escape");
    const leave = dialog(page, "Leave without saving?");
    await expect.poll(() => focused(page)).toBe("button Keep editing");
    await page.keyboard.press("Enter");
    await gone(leave);
    expect(await focusAfter(page)).toBe("input Title");
    await page.keyboard.press("Escape");
    await press(button(leave, "Leave"));
    await gone(edit);
    expect(await focusAfter(page)).toBe("a Problem set 6");

    await press(row);
    await press(button(edit, "Delete"));
    await press(button(dialog(page, 'Delete "Problem set 6"?'), "Delete"));
    await sees(toast(page, "Assignment deleted."));
    await gone(edit, row);
    expect(await focusAfter(page)).toMatch(/^h1 Today/);

    const bell = button(page, /^Notifications/).filter({ visible: true });
    await press(bell);
    const notifications = dialog(page, "Notifications");
    const readAll = button(notifications, "Mark all as read");
    await press(readAll);
    await gone(readAll);
    expect(await focusAfter(page)).toBe("h2 Notifications");
    await page.keyboard.press("Escape");
    await gone(notifications);
    expect(await focusAfter(page)).toMatch(/^button Notifications/);

    // A message goes with its own button. The focus was on the row before it.
    await press(button(page, /^Mark as done: /).last());
    await sees(toast(page, "Done. Its reminders are off."));
    await gone(toast(page, "Assignment deleted."));
    await press(button(page, "Dismiss"));
    await gone(toast(page, "Done. Its reminders are off."));
    expect(await focusAfter(page)).not.toBe("nothing");

    // Opened with a key, from nowhere.
    await visit(page, "/dashboard");
    await page.keyboard.press("?");
    const shortcuts = dialog(page, "Keyboard shortcuts");
    await sees(shortcuts);
    await page.keyboard.press("Escape");
    await gone(shortcuts);
    expect(await focusAfter(page)).toMatch(/^h1 Today/);
  });

  test("on a course: scores, a part, a class time and marks", async ({ open }) => {
    const student = await createUser();
    const { courseId } = await fillTerm(student);
    const page = await open({ as: student });
    await visit(page, `/courses/${courseId}`);
    const title = "h1 Introduction to Electromagnetic Compatibility Engineering";

    await press(button(page, "Show all 7 scores"));
    // The first one that was folded away.
    expect(await focusAfter(page)).toMatch(/^button Laboratory report \d$/);
    await press(button(page, "Laboratory report 3"));
    const score = dialog(page, "Edit score");
    await press(button(score, "Delete"));
    await press(button(dialog(page, "Delete Laboratory report 3?"), "Delete"));
    await sees(toast(page, "Laboratory report 3 deleted."));
    await gone(score, button(page, "Laboratory report 3"));
    expect(await focusAfter(page)).toBe(title);

    await press(button(page, "Edit Final"));
    const part = dialog(page, "Edit part");
    await press(button(part, "Delete"));
    await press(button(dialog(page, "Delete Final?"), "Delete"));
    await sees(toast(page, "Final deleted."));
    await gone(part, button(page, "Edit Final"));
    expect(await focusAfter(page)).toBe(title);

    await press(link(page, "Timetable"));
    await press(button(page, /, 00:01 to 01:01$/).last());
    const time = dialog(page, "Edit class time");
    await press(button(time, "Delete"));
    await press(button(dialog(page, "Delete this class time?"), "Delete"));
    await gone(time, button(page, /, 00:01 to 01:01$/).last());
    expect(await focusAfter(page)).toBe(title);

    await press(link(page, "Attendance"));
    await press(button(page, /^Delete, /));
    await sees(toast(page, "Mark removed."), heading(page, "No classes marked yet."));
    expect(await focusAfter(page)).toBe("h2 Classes you marked");
    await press(button(page, "Undo"));
    await sees(button(page, /^Delete, /));
    expect(await focusAfter(page)).not.toBe("nothing");
  });

  test("in forms and lists: reminders, key points, filters, the agenda and the setup", async ({ open }) => {
    const [student, fresh] = await Promise.all([createUser(), createUser({ onboarded: false })]);
    await fillTerm(student);
    const page = await open({ as: student });
    await visit(page, "/dashboard?add=assignment");
    const add = dialog(page, "Add");
    await press(button(add, "Change the reminders"));
    await press(button(add, "Other time"));
    await expect.poll(() => focused(page)).toBe("input Other time");
    await page.keyboard.type("5");
    await press(button(add, "Add"));
    await sees(button(add, "5 days before"));
    expect(await focusAfter(page)).toBe("button Other time");
    await press(button(add, "5 days before"));
    await gone(button(add, "5 days before"));
    expect(await focusAfter(page)).toBe("button Other time");

    await visit(page, "/activities");
    await press(link(page, "Workshop coordinator and treasurer"));
    const activity = dialog(page, "Edit activity");
    await press(button(activity, "Delete key point 2"));
    await gone(field(activity, "Key point 2"));
    expect(await focusAfter(page)).toBe("textarea Key point 1");
    await press(button(activity, "Delete"));
    await press(button(dialog(page, 'Delete "Workshop coordinator and treasurer"?'), "Delete"));
    await sees(toast(page, "Activity deleted."));
    await gone(activity);
    expect(await focusAfter(page)).toBe("h1 Activities");
    // A category that is empty now, from an old link.
    await visit(page, "/activities?category=club");
    await press(button(page, "Show all"));
    await sees(link(page, "First aid"));
    expect(await focusAfter(page)).not.toBe("nothing");

    await visit(page, "/calendar?view=agenda");
    await press(button(page, "Show the next 4 weeks"));
    await page.waitForURL(/date=/);
    expect(await focusAfter(page)).toMatch(/^h2 \w+day \d+ \w+ \d{4}$/); // the first day of the new list

    await visit(page, "/settings");
    await press(button(page, "Delete my account"));
    await expect.poll(() => focused(page)).toBe("button Keep my account");
    await page.keyboard.press("Enter");
    await gone(dialog(page, "Delete your account?"));
    expect(await focusAfter(page)).toBe("button Delete my account");

    for (const name of ["Physics I", "Calculus II"]) await fresh.client.post("/api/courses", { name });
    const setup = await slowly(await open({ as: fresh }));
    await visit(setup, "/welcome");
    await press(button(setup, "Delete Physics I"));
    await gone(button(setup, "Delete Physics I"));
    expect(await focusAfter(setup)).toBe("button Delete Calculus II");
    await press(button(setup, "Delete Calculus II"));
    await gone(button(setup, "Delete Calculus II"));
    expect(await focusAfter(setup)).toMatch(/^h1 Welcome, /);
  });
});
