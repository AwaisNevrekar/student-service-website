import { describe, expect, it } from "vitest";
import { roundDown1 } from "@/components/courses/words";
import { isPastDue } from "@/components/event/state";
import { fromMoment, later, minutesBetween, toMoment } from "@/components/forms/moments";
import { reminderSentence } from "@/components/forms/reminderWords";
import { neededForTarget } from "@/lib/logic";

/** Rules that live beside the screens: what is late, what a date and a time in a form mean, and what a promise says. */

describe("what is past due", () => {
  const due = { type: "assignment" as const, completedAt: null, startsAt: "2027-03-28T20:00:00.000Z", allDay: false };
  const at = (now: string, more: Partial<Parameters<typeof isPastDue>[0]> = {}, zone = "Asia/Dubai") =>
    isPastDue({ ...due, ...more }, new Date(now), zone);

  it("an assignment, from the moment after its time", () => {
    expect(at("2027-03-28T20:00:00.000Z")).toBe(false);
    expect(at("2027-03-28T20:00:00.001Z")).toBe(true);
  });

  it("without a time, from the next day on in the student's zone", () => {
    // Midnight of 29 March in Dubai.
    expect(at("2027-03-29T19:59:59.999Z", { allDay: true })).toBe(false);
    expect(at("2027-03-29T20:00:00.000Z", { allDay: true })).toBe(true);
    // The day of the clock change in London has 23 hours.
    const london = { allDay: true, startsAt: "2027-03-28T00:00:00.000Z" };
    expect(at("2027-03-28T22:59:59.999Z", london, "Europe/London")).toBe(false);
    expect(at("2027-03-28T23:00:00.000Z", london, "Europe/London")).toBe(true);
  });

  it("never what is done, and nothing that is not handed in", () => {
    const longAfter = "2028-01-01T00:00:00Z";
    expect(at(longAfter, { completedAt: "2027-03-01T00:00:00.000Z" })).toBe(false);
    for (const type of ["exam", "class", "custom"] as const) expect(at(longAfter, { type })).toBe(false);
  });
});

describe("the date and time of a form", () => {
  it("mean the clock of the account's zone, and come back as they were typed", () => {
    for (const [zone, utc] of [["Asia/Dubai", "2027-07-01T19:59:00.000Z"], ["Europe/London", "2027-07-01T22:59:00.000Z"]] as const) {
      const moment = toMoment("2027-07-01", "23:59", zone);
      expect(moment?.toISOString()).toBe(utc);
      expect(fromMoment(utc, zone)).toEqual({ date: "2027-07-01", time: "23:59" });
    }
  });

  it("a time that the clocks skip moves forward, and the form then shows the real one", () => {
    const moment = toMoment("2027-03-28", "01:30", "Europe/London");
    expect(fromMoment(moment!.toISOString(), "Europe/London")).toEqual({ date: "2027-03-28", time: "02:30" });
  });

  it("are nothing while they are half typed", () => {
    for (const [date, time] of [["", "10:00"], ["2027-07-01", ""], ["2027-07-01", "1"], ["2027-02-30", "10:00"]] as const) {
      expect(toMoment(date, time, "Asia/Dubai")).toBeNull();
    }
  });

  it("an end stays on the same day", () => {
    expect(later("09:15", 60)).toBe("10:15");
    expect(later("23:30", 60)).toBe("23:59");
    expect(later("23:59", 60)).toBe("");
    expect(later("", 60)).toBe("");
    expect(minutesBetween("09:15", "10:45")).toBe(90);
  });
});

describe("the reminders in a sentence", () => {
  it.each([
    [[], ""],
    [[0], "At the time"],
    [[120], "2 hours before"],
    [[120, 10080, 1440], "1 week, 1 day and 2 hours before"],
    [[0, 1440], "1 day before, and at the time"],
  ])("%j", (offsets, sentence) => expect(reminderSentence(offsets)).toBe(sentence));

  it("says 09:00 for something without a time", () => {
    expect(reminderSentence([0], { allDay: true })).toBe("On the day at 09:00");
  });
});

it("the grade a student is promised, or cannot pass, is never rounded up", () => {
  expect([66.66, 66.69, 70, 69.95, 0].map(roundDown1)).toEqual([66.6, 66.6, 70, 69.9, 0]);
  // 0.7 * 100 is 70.00000000000001 or 69.99999999999999, depending on the way there.
  expect(roundDown1(69.99999999999999)).toBe(70);
  const parts = [
    { weight: 30, expectedCount: 1, scores: [{ score: 2, maxScore: 3 }] },
    { weight: 70, expectedCount: 1, scores: [] },
  ];
  const best = neededForTarget(parts, 95);
  if (best.state !== "out_of_reach") throw new Error(best.state);
  expect(roundDown1(best.bestPossible)).toBeLessThanOrEqual(best.bestPossible);
  expect(roundDown1(best.bestPossible)).toBe(90);
});
