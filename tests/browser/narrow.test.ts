import type { Page } from "playwright-core";
import { describe, expect } from "vitest";
import { BASE, createUser } from "../support/app";
import { button, calm, sees, test, visit } from "../support/browser";
import { fillTerm } from "../support/records";

/** 1280 px at 400% zoom, which WCAG 1.4.10 asks for. */
const NARROW = { width: 320, height: 640 };

/**
 * Text that runs out of the window, that something around it cuts off, or that a picture lies on. The root hides what
 * sticks out at the side, so a missing scrollbar proves nothing: every line of text is measured.
 */
const cutOff = async (): Promise<string[]> => {
  const found = new Set<string>();
  const room = document.documentElement.clientWidth;
  const root = [...document.querySelectorAll("dialog[open]")].at(-1) ?? document.body;
  const texts: { node: Node; parent: Element; text: string; drawn: boolean }[] = [];
  const nodes = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let node = nodes.nextNode(); node; node = nodes.nextNode()) {
    const text = node.textContent?.replace(/\s+/g, " ").trim() ?? "";
    const parent = node.parentElement;
    if (!text || !parent || parent.closest("script, style, noscript, svg, .sr-only, [data-digit], option")) continue;
    if (!parent.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
    texts.push({ node, parent, text, drawn: parent.closest("[aria-hidden=true]") !== null });
  }
  const written = new Set(texts.filter(({ drawn }) => !drawn).map(({ text }) => text));
  for (const { node, parent, text, drawn } of texts) {
    if (drawn && written.has(text)) continue; // printed once more as decoration
    const range = document.createRange();
    range.selectNodeContents(node);
    parent.scrollIntoView({ block: "center", behavior: "instant" });
    const lines = [...range.getClientRects()].filter(({ width, height }) => width > 1 && height > 1);
    if (lines.length === 0) continue;
    const say = (what: string) => found.add(`"${text.slice(0, 60)}" (${parent.tagName.toLowerCase()}) ${what}`);
    let [from, to] = [0, room];
    let shortened = false;
    for (let box: Element | null = parent; box && box !== document.documentElement; box = box.parentElement) {
      const style = getComputedStyle(box);
      const edges = box.getBoundingClientRect();
      // Something that scrolls by itself shows the rest when it is moved.
      if (/auto|scroll/.test(style.overflowX) && box.scrollWidth > box.clientWidth) {
        [from, to] = [-Infinity, Infinity];
        break;
      }
      if (/hidden|clip/.test(style.overflowX)) {
        from = Math.max(from, edges.left);
        to = Math.min(to, edges.right);
      }
      // Long names in lists end after 2 lines, with the full one in the panel (docs/ux/SCREENS.md).
      shortened ||= style.webkitLineClamp !== "none";
      if (!shortened && /hidden|clip/.test(style.overflowY) && edges.height > 1) {
        if (lines.some(({ top, bottom }) => (top + bottom) / 2 < edges.top || (top + bottom) / 2 > edges.bottom)) say("is cut off above or below");
      }
      if (style.position === "fixed") break;
    }
    if (lines.some(({ left, right }) => left < from - 1.5 || right > to + 1.5)) {
      say(`is ${Math.round(Math.max(...lines.map(({ width }) => width)))} px wide, with ${Math.round(to - from)} px of room`);
    }
    // What is only drawn may be under something, and the next question passes through text that cannot be pressed.
    if (drawn || getComputedStyle(parent).pointerEvents === "none") continue;
    const isUnder = () =>
      [...range.getClientRects()].some(({ left, right, top, bottom }) =>
        [left + 2, (left + right) / 2, right - 2].some((x) => {
          // The drawn shape. The rest of the picture is see-through.
          const shape = document.elementFromPoint(x, (top + bottom) / 2);
          let over = shape instanceof SVGElement ? shape.ownerSVGElement : null;
          while (over?.ownerSVGElement) over = over.ownerSVGElement;
          // An icon beside the words of a button is no picture.
          return over && over.getBoundingClientRect().width > 48 && !parent.contains(over);
        }),
      );
    // A picture that moves with the page needs a moment to follow.
    for (let look = 0; isUnder(); look++) {
      if (look === 20) {
        say("has a picture on it");
        break;
      }
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
  }
  return [...found];
};

async function look(page: Page, where: string): Promise<string[]> {
  await calm(page);
  const problems: string[] = [];
  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
    for (const text of await page.evaluate(cutOff)) problems.push(`${where}, ${colorScheme}: ${text}`);
  }
  return problems;
}

describe("at 320 px, light and dark, no text runs out of the window and nothing cuts it off", () => {
  test("signed out", async ({ open }) => {
    const page = await open({ viewport: NARROW, reducedMotion: "reduce", refusals: ["GET /no-such-page 404"] });
    const problems: string[] = [];
    for (const path of ["/", "/login", "/signup", "/forgot-password", "/reset-password", "/verify-email", "/check-email", "/privacy", "/terms", "/no-such-page"]) {
      await page.goto(BASE + path);
      await page.waitForLoadState("load");
      problems.push(...(await look(page, path)));
    }
    expect(problems).toEqual([]);
  });

  test("every page", async ({ open }) => {
    const student = await createUser();
    const { courseId, secondCourseId } = await fillTerm(student);
    const page = await open({ as: student, viewport: NARROW, reducedMotion: "reduce" });
    const problems: string[] = [];
    for (const path of [
      "/", "/dashboard", "/courses", "/courses?archived=1", `/courses/${courseId}`, `/courses/${courseId}?tab=attendance`, `/courses/${courseId}?tab=timetable`,
      `/courses/${secondCourseId}`, `/courses/${secondCourseId}?tab=attendance`, `/courses/${secondCourseId}?tab=timetable`,
      "/calendar", "/calendar?date=2026-09-15", "/calendar?view=week", "/calendar?view=agenda", "/activities", "/settings",
    ]) {
      await visit(page, path);
      problems.push(...(await look(page, path.replace(courseId, "one").replace(secondCourseId, "two"))));
    }
    expect(problems).toEqual([]);
  });

  // Buttons are larger for a finger, and there is no scrollbar: other sizes than in a small window on a laptop.
  test("on a phone with touch", async ({ open }) => {
    const student = await createUser();
    const { courseId } = await fillTerm(student);
    const page = await open({ as: student, viewport: NARROW, isMobile: true, hasTouch: true, reducedMotion: "reduce" });
    const problems: string[] = [];
    for (const path of [
      "/dashboard", "/courses", `/courses/${courseId}`, `/courses/${courseId}?tab=attendance`, "/calendar?date=2026-09-15", "/calendar?view=week",
      "/calendar?view=agenda", "/activities", "/settings",
    ]) {
      await visit(page, path);
      problems.push(...(await look(page, path.replace(courseId, "one"))));
    }
    // The date stamp stands beside the heading of Today. How much room it has is another question at every width.
    for (const width of [340, 360, 375, 390, 412]) {
      await page.setViewportSize({ width, height: 780 });
      await visit(page, "/dashboard");
      problems.push(...(await look(page, `/dashboard at ${width} px`)));
    }
    expect(problems).toEqual([]);
  });

  test("every panel", async ({ open }) => {
    const student = await createUser();
    const { courseId, componentId, scoreId, meetingId, recordId, eventIds, activityId } = await fillTerm(student);
    const page = await open({ as: student, viewport: NARROW, reducedMotion: "reduce" });
    const course = `/courses/${courseId}`;
    const problems: string[] = [];
    for (const [path, panel] of [
      ["/dashboard", "add=assignment"], ["/dashboard", "add=exam"], ["/dashboard", "add=score"], ["/dashboard", "add=custom"], ["/dashboard", "add=class"],
      ["/dashboard", "add=course"], ["/dashboard", "add=activity"], ["/dashboard", `event=${eventIds.at(-1)}`], ["/dashboard", "panel=search"],
      ["/dashboard", "panel=notifications"], ["/dashboard", "panel=shortcuts"], [course, "edit=course"], [course, "add=component"],
      [course, `edit=component&id=${componentId}`], [course, `edit=score&id=${scoreId}`], [course, "add=meeting"], [course, `edit=meeting&id=${meetingId}`],
      [course, "add=attendance"], [course, `edit=attendance&id=${recordId}`], ["/activities", `activity=${activityId}`], ["/activities", "panel=export"],
    ] as const) {
      await visit(page, `${path}?${panel}`);
      const dialog = page.getByRole("dialog");
      await sees(dialog.getByRole("heading").or(dialog.getByRole("combobox")).first());
      await calm(page);
      const more = button(dialog, "More options");
      if ((await more.count()) > 0) await more.click();
      problems.push(...(await look(page, `${path.replace(courseId, "one")}?${panel.replace(/=[0-9a-f-]{36}/, "")}`)));
    }
    expect(problems).toEqual([]);
  });

  test("the setup", async ({ open }) => {
    const student = await createUser({ onboarded: false });
    for (const name of ["Introduction to Electromagnetic Compatibility", "Donaudampfschifffahrtsgesellschaft"]) await student.client.post("/api/courses", { name });
    const page = await open({ as: student, viewport: NARROW, reducedMotion: "reduce" });
    const problems: string[] = [];
    for (const step of [1, 2, 3]) {
      await visit(page, `/welcome?step=${step}`);
      problems.push(...(await look(page, `/welcome, step ${step}`)));
    }
    expect(problems).toEqual([]);
  });
});
