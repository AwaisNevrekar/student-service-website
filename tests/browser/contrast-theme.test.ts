import type { Locator, Page } from "playwright-core";
import { describe, expect } from "vitest";
import { createUser } from "../support/app";
import { button, calm, choose, dialog, field, link, sees, test, visit } from "../support/browser";
import { fillTerm } from "../support/records";

/**
 * A contrast theme of Windows takes away every colour, shadow and picture of the page. What is chosen then has to show
 * by something that is left. Each control is photographed on and off, and the two pictures are compared.
 */

/** The share of the pixels that are clearly different, 0 to 1. */
async function difference(page: Page, one: Buffer, other: Buffer): Promise<number> {
  // On an empty page, because the policy of the app does not let a script make pictures from text.
  const table = await page.context().newPage();
  const share = await table.evaluate(async (pictures) => {
    const [a, b] = await Promise.all(
      pictures.map(async (picture) => {
        const bitmap = await createImageBitmap(new Blob([Uint8Array.from(atob(picture), (c) => c.charCodeAt(0))]));
        const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
        const pen = canvas.getContext("2d");
        pen?.drawImage(bitmap, 0, 0);
        return pen?.getImageData(0, 0, bitmap.width, bitmap.height);
      }),
    );
    if (!a || !b) return 0;
    if (a.width !== b.width || a.height !== b.height) return 1;
    let changed = 0;
    for (let i = 0; i < a.data.length; i += 4) {
      if ([0, 1, 2].some((c) => Math.abs((a.data[i + c] ?? 0) - (b.data[i + c] ?? 0)) > 96)) changed++;
    }
    return changed / (a.data.length / 4);
  }, [one.toString("base64"), other.toString("base64")]);
  await table.close();
  return share;
}

/** A picture without the pointer on it and without the frame of the focus: those must not count as "chosen". */
async function picture(page: Page, what: Locator): Promise<Buffer> {
  await page.mouse.move(0, 0);
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await calm(page);
  return what.screenshot({ animations: "disabled" });
}

describe.each(["dark", "light"] as const)("a %s contrast theme", (colorScheme) => {
  test("what is on looks different from what is off", async ({ open }) => {
    const student = await createUser();
    const { courseId, today } = await fillTerm(student);
    const page = await open({ as: student, colorScheme, forcedColors: "active", reducedMotion: "reduce" });
    const shares: Record<string, number> = {};
    /** `turn` takes the control from one state to the other. */
    const compare = async (name: string, what: Locator, turn: () => Promise<void>) => {
      await what.scrollIntoViewIfNeeded();
      const before = await picture(page, what);
      await turn();
      const after = await picture(page, what);
      shares[name] = await difference(page, before, after);
    };

    await visit(page, "/activities?panel=export");
    const sheet = dialog(page, "Export activities");
    await sees(sheet.getByText("2 of 2 selected"));
    const box = sheet.getByRole("checkbox", { name: "First aid" });
    await compare("checkbox", box, () => box.click());
    const word = sheet.locator("label").filter({ hasText: "Word file" });
    await compare("choice of two, Word file", word, () => word.click());

    await visit(page, "/settings");
    const reminder = button(page, "30 minutes before");
    await compare("reminder", reminder, () => reminder.click());

    await visit(page, `/courses/${courseId}?tab=grades`);
    const tab = link(page, "Attendance");
    await compare("tab", tab, () => tab.click());
    await button(page, "Mark a class").click();
    const form = dialog(page, "Mark a class");
    const tile = form.locator("label").filter({ hasText: "Attended" });
    await compare("attended or missed in the form", tile, () => tile.click());

    await visit(page, "/dashboard?panel=shortcuts");
    const keys = dialog(page, "Keyboard shortcuts").getByRole("switch", { name: "Single-key shortcuts" });
    await compare("switch", keys, () => keys.click());

    await visit(page, "/activities");
    const filter = page.getByRole("group", { name: "Category" });
    const club = button(filter, "Clubs and societies");
    await compare("filter", club, () => club.click());

    await visit(page, `/calendar?date=${today.slice(0, 7)}-14`);
    const day = page.locator(`[data-day="${today.slice(0, 7)}-15"]`);
    await compare("chosen day", day, () => day.click({ position: { x: 5, y: 5 } }));
    await compare("view of the calendar", page.getByRole("main").locator("label").filter({ hasText: "Week" }), () => choose(page.getByRole("main"), "Week"));

    await visit(page, "/dashboard");
    const attended = button(page, /^Attended, /);
    await compare("attended on Today", attended, async () => {
      await attended.click();
      await expect.poll(() => attended.getAttribute("aria-pressed")).toBe("true");
    });
    const place = page.getByRole("navigation", { name: "Main" }).filter({ visible: true }).getByRole("link", { name: "Courses" });
    await compare("place in the menu", place, async () => {
      await place.click();
      await page.waitForURL("**/courses");
    });

    // At least 1 pixel in 50. A mark of 10 by 10 px in a control of 44 by 100 px is that much.
    expect(Object.entries(shares).filter(([, share]) => share < 0.02)).toEqual([]);
    expect(Object.keys(shares)).toHaveLength(11);
    // The edges of a field are the only sign that something can be typed there.
    await visit(page, "/settings");
    const edges = await field(page.getByRole("region", { name: "Password" }), "New password").evaluate((input) => {
      for (let element: Element | null = input; element && element.tagName !== "FORM"; element = element.parentElement) {
        const { borderTopStyle, borderTopWidth, boxShadow } = getComputedStyle(element);
        if (boxShadow !== "none" || (borderTopStyle !== "none" && parseFloat(borderTopWidth) > 0)) return true;
      }
      return false;
    });
    expect(edges, "a field has an edge").toBe(true);
  });
});
