import { describe, expect, it } from "vitest";
import { activitiesToText, nextPattern, structureActivities, type ActivityInput } from "../../lib/logic";

const a = (o: Partial<ActivityInput>): ActivityInput => ({ category: "club", title: "T", ...o });

describe("activity text", () => {
  it("is empty for no activities", () => {
    expect(activitiesToText([])).toBe("");
    expect(structureActivities([])).toEqual([]);
  });

  it("writes grouped, newest first CV text", () => {
    const text = activitiesToText([
      a({ title: "Old", organisation: "Chess", startDate: "2024-09-01", endDate: "2025-05-30" }),
      a({ category: "research", title: "Assistant \u{1F52C}", organisation: "\u0645\u062E\u062A\u0628\u0631", description: "Ran tests." }),
      a({ title: "Now", organisation: "", startDate: "2025-09-01", impact: ["Led 12 people", "  "], description: "ignored" }),
    ]);
    expect(text).toBe(
      [
        "Clubs and societies",
        "",
        "Now (Sep 2025 to Present)",
        "- Led 12 people",
        "",
        "Old, Chess (Sep 2024 to May 2025)",
        "",
        "Research",
        "",
        "Assistant \u{1F52C}, \u0645\u062E\u062A\u0628\u0631",
        "Ran tests.",
      ].join("\n"),
    );
  });

  it("exposes the same content as structure", () => {
    const [section] = structureActivities([a({ id: "1", endDate: "2026-03-31", organisation: "  " })]);
    expect(section).toEqual({
      category: "club",
      heading: "Clubs and societies",
      entries: [{ id: "1", title: "T", organisation: "", line: "T (Mar 2026)", period: "Mar 2026", bullets: [], description: null }],
    });
  });

  it("handles one month, empty fields and line breaks inside one-line fields", () => {
    expect(activitiesToText([a({ startDate: "2026-03-01", endDate: "2026-03-20" })])).toContain("T (Mar 2026)");
    expect(activitiesToText([a({ title: "A\nB", description: "", impact: [], organisation: "" })])).toBe(
      "Clubs and societies\n\nA B",
    );
    expect(activitiesToText([a({ description: "one\r\ntwo\u0007" })])).toBe("Clubs and societies\n\nT\none\ntwo");
  });
});

describe("nextPattern", () => {
  it("takes the lowest unused pattern", () => {
    expect(nextPattern([])).toBe(0);
    expect(nextPattern([0, 1, 3])).toBe(2);
    expect(nextPattern([3, 1, 0])).toBe(2);
  });

  it("reuses the least used one when all eight are taken", () => {
    const all = [0, 1, 2, 3, 4, 5, 6, 7];
    expect(nextPattern(all)).toBe(0);
    expect(nextPattern([...all, 0, 1])).toBe(2);
    expect(nextPattern([-1, 8, 2.5, 0])).toBe(1);
  });
});
