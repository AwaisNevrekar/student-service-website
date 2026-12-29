import { describe, expect, it } from "vitest";
import { arrange, type Filter } from "@/components/calendar/items";
import type { ClassOccurrence, ListedEvent } from "@/lib/data/events";

const zone = "Asia/Dubai"; // 4 hours ahead of UTC all year
const now = new Date("2026-03-10T08:00:00Z");
const everything: Filter = { course: null, type: null };

let counter = 0;
const event = (startsAt: string, endsAt: string | null = null, more: Partial<ListedEvent> = {}): ListedEvent => ({
  id: `e${(counter += 1)}`, type: "custom", title: "Item", location: "", startsAt, endsAt, allDay: false, completedAt: null,
  courseId: null, course: null, ...more,
});
const draw = (events: ListedEvent[], from: string, days: number, filter = everything, classes: ClassOccurrence[] = []) => {
  const { days: byDay, ...counts } = arrange({ events, classes }, { from, days }, { courses: new Map(), filter, timeZone: zone, now });
  return { ...counts, days: Object.fromEntries([...byDay].map(([day, items]) => [day, items.map(({ title, start, end }) => [title, start, end])])) };
};

describe("arrange", () => {
  it("shows an event on each day it touches, with its times on the first and the last", () => {
    const trip = event("2026-03-09T16:00:00Z", "2026-03-11T06:30:00Z", { title: "Trip" });
    expect(draw([trip], "2026-03-08", 7)).toEqual({
      shown: 3,
      hidden: 0,
      days: {
        "2026-03-09": [["Trip", "20:00", null]],
        "2026-03-10": [["Trip", null, null]],
        "2026-03-11": [["Trip", "00:00", "10:30"]],
      },
    });
  });

  it("does not touch the next day when something ends at midnight, and includes the last day when it has no time", () => {
    const party = event("2026-03-09T18:00:00Z", "2026-03-09T20:00:00Z", { title: "Party" });
    const camp = event("2026-03-08T20:00:00Z", "2026-03-09T20:00:00Z", { title: "Camp", allDay: true });
    expect(draw([party, camp], "2026-03-09", 3).days).toEqual({
      "2026-03-09": [["Camp", null, null], ["Party", "22:00", "00:00"]],
      "2026-03-10": [["Camp", null, null]],
    });
  });

  it("still shows what began years ago", () => {
    const degree = event("2023-08-31T20:00:00Z", "2027-06-29T20:00:00Z", { title: "Degree", allDay: true });
    expect(draw([degree], "2026-03-09", 2)).toMatchObject({ shown: 2, days: { "2026-03-09": [["Degree", null, null]] } });
  });

  it("walks only the days on show, however long an event is", () => {
    const time = (from: string, to: string) => {
      const many = Array.from({ length: 5000 }, () => event(from, to));
      const startedAt = performance.now();
      expect(draw(many, "2026-03-09", 1).shown).toBe(5000);
      return performance.now() - startedAt;
    };
    // Measured against events of an hour, because a busy computer is slow at both. Walking every day of every long event
    // would be 180 million steps, thousands of times as many.
    const short = time("2026-03-09T08:00:00Z", "2026-03-09T09:00:00Z");
    expect(time("2001-01-01T00:00:00Z", "2099-12-30T00:00:00Z")).toBeLessThan(50 * short);
  });

  it("counts what the filter leaves out, on the days on show only", () => {
    const exam = event("2026-03-09T05:00:00Z", "2026-03-20T05:00:00Z", { type: "exam", title: "Exams" });
    const other = event("2026-03-09T05:00:00Z", null, { title: "Other" });
    expect(draw([exam, other], "2026-03-09", 2, { course: null, type: "custom" })).toEqual({
      shown: 1, hidden: 2, days: { "2026-03-09": [["Other", "09:00", null]] },
    });
  });

  it("keeps a class that runs past midnight on the day it began", () => {
    const lesson: ClassOccurrence = {
      meetingId: "m", courseId: "c", heldOn: "2026-03-09", startsAt: "2026-03-09T19:00:00Z", endsAt: "2026-03-09T21:00:00Z", location: "", attendance: null,
    };
    expect(draw([], "2026-03-09", 2, everything, [lesson]).days).toEqual({ "2026-03-09": [["This course", "23:00", "01:00"]] });
  });
});
