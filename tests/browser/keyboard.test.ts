import type { Locator, Page } from "playwright-core";
import { describe, expect } from "vitest";
import { createUser } from "../support/app";
import { button, calm, dialog, field, sees, test, toast, visit } from "../support/browser";
import { fillTerm } from "../support/records";

type Stop = { name: string; hidden: string | null };

/**
 * The control that has the focus, and what lies over it when nothing of it can be seen. Five points are looked at. For an
 * input that is drawn by its label, the label counts.
 */
const look = () => {
  const element = document.activeElement as HTMLElement | null;
  if (!element || element === document.body) return null;
  const drawn = element.matches("input") && element.getBoundingClientRect().width < 4 ? (element.closest("label") ?? element) : element;
  const box = drawn.getBoundingClientRect();
  const over = [[0.5, 0.5], [0.12, 0.3], [0.88, 0.3], [0.12, 0.8], [0.88, 0.8]].map(([x = 0, y = 0]) => {
    const top = document.elementFromPoint(box.left + box.width * x, box.top + box.height * y);
    // A link can fill its whole row, with other things of the row drawn on it.
    if (top && (drawn.contains(top) || top.contains(drawn) || (drawn.closest("li") && drawn.closest("li") === top.closest("li")))) return null;
    if (!top) return "the edge of the window";
    const bar = top.closest("nav, header, [data-toasts], form > div, footer") ?? top;
    return bar.getAttribute("aria-label") ?? (bar as HTMLElement).innerText.replace(/\s+/g, " ").slice(0, 40);
  });
  const seen = window as unknown as { stops?: Map<Element, number> };
  seen.stops ??= new Map();
  if (!seen.stops.has(element)) seen.stops.set(element, seen.stops.size);
  const name = element.getAttribute("aria-label") ?? (element as HTMLInputElement).labels?.[0]?.innerText ?? element.innerText;
  return { id: seen.stops.get(element), name: `${element.tagName.toLowerCase()} ${name.replace(/\s+/g, " ").trim().slice(0, 50)}`, hidden: over.includes(null) ? null : over[0] };
};

/** Goes round once. The page scrolls at once here, so after two frames everything is in its place. */
async function walk(page: Page, key: "Tab" | "Shift+Tab"): Promise<Stop[]> {
  const stops: Stop[] = [];
  let first: number | undefined;
  let last: number | undefined;
  for (let press = 0; press < 200; press++) {
    await page.keyboard.press(key);
    await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
    const stop = await page.evaluate(look);
    if (!stop) continue; // past the last one, in the bars of the browser itself
    if (stop.id === last) continue; // day, month and year of one date
    if (stop.id === first) return stops;
    first ??= stop.id;
    last = stop.id;
    stops.push({ name: stop.name, hidden: stop.hidden ?? null });
  }
  throw new Error("The keyboard does not come round.");
}

async function nothingHidden(page: Page, where: string, atLeast: number): Promise<void> {
  await calm(page);
  for (const key of ["Tab", "Shift+Tab"] as const) {
    const stops = await walk(page, key);
    expect(stops.length, `${where}: controls that ${key} reaches`).toBeGreaterThanOrEqual(atLeast);
    expect(stops.filter(({ hidden }) => hidden !== null), `${where}: ${key} reaches these, and something covers them`).toEqual([]);
  }
}

describe.each([
  { name: "a small phone", viewport: { width: 360, height: 640 } },
  { name: "a laptop", viewport: { width: 1440, height: 900 } },
  { name: "a laptop at 200% zoom", viewport: { width: 720, height: 450 } },
])("with only the keyboard, on $name", ({ viewport }) => {
  test("Tab and Shift+Tab reach everything, and no bar covers what has the focus", async ({ open }) => {
    const student = await createUser();
    const { courseId } = await fillTerm(student);
    const page = await open({ as: student, viewport, reducedMotion: "reduce" });

    await visit(page, "/dashboard");
    await nothingHidden(page, "Today", 20);
    // With a message on the screen that stays until it is used.
    const done: Locator = button(page, /^Mark as done: /).first();
    await done.focus();
    await page.keyboard.press("Enter");
    await sees(toast(page, "Done. Its reminders are off."));
    await nothingHidden(page, "Today with a message", 20);

    await visit(page, `/courses/${courseId}?tab=grades`);
    await nothingHidden(page, "Grades", 20);
    await visit(page, `/courses/${courseId}?tab=attendance`);
    await nothingHidden(page, "Attendance", 12);
    await visit(page, "/settings");
    await nothingHidden(page, "Settings", 20);

    // The longest form, with everything in it that opens, and then with what is wrong in it.
    await visit(page, "/dashboard?add=exam");
    const add = dialog(page, "Add");
    await sees(field(add, "Title"));
    for (const name of ["More options", "Change the reminders", "Other time"]) {
      await button(add, name).focus();
      await page.keyboard.press("Enter");
    }
    await nothingHidden(page, "Add an exam", 25);
    await button(add, "Save").focus();
    await page.keyboard.press("Enter");
    await sees(add.getByText("Enter a title."));
    expect(await page.evaluate(look)).toMatchObject({ name: "input Title", hidden: null });
    await nothingHidden(page, "Add an exam, with errors", 25);
  });
});
