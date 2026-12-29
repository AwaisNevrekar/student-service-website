import { describe, expect, it } from "vitest";
import {
  addDays, expandMeetings, isValidTimeZone, localDate, localDayBounds, localParts,
  relativeDayLabel, weekdayOf, zonedTimeToUtc,
} from "../../lib/logic";

const iso = (d: Date) => d.toISOString();
const hours = (date: string, tz: string) => {
  const { start, end } = localDayBounds(date, tz);
  return (end.getTime() - start.getTime()) / 3_600_000;
};

describe("zonedTimeToUtc", () => {
  it.each([
    ["2027-01-15", 540, "Asia/Dubai", "2027-01-15T05:00:00.000Z"],
    ["2027-07-15", 540, "Asia/Dubai", "2027-07-15T05:00:00.000Z"],
    ["2027-03-27", 540, "Europe/London", "2027-03-27T09:00:00.000Z"],
    ["2027-03-29", 540, "Europe/London", "2027-03-29T08:00:00.000Z"],
    ["2027-03-13", 540, "America/New_York", "2027-03-13T14:00:00.000Z"],
    ["2027-03-15", 540, "America/New_York", "2027-03-15T13:00:00.000Z"],
    ["2027-01-01", 0, "Asia/Kathmandu", "2026-12-31T18:15:00.000Z"],
  ])("%s minute %i in %s", (date, minute, tz, expected) => {
    expect(iso(zonedTimeToUtc(date, minute, tz))).toBe(expected);
  });

  it("moves a time that does not exist forward by the gap", () => {
    // London 01:30 on 28 March is skipped: becomes 02:30 BST
    expect(iso(zonedTimeToUtc("2027-03-28", 90, "Europe/London"))).toBe("2027-03-28T01:30:00.000Z");
    // New York 02:30 on 14 March becomes 03:30 EDT
    expect(iso(zonedTimeToUtc("2027-03-14", 150, "America/New_York"))).toBe("2027-03-14T07:30:00.000Z");
  });

  it("takes the first of a time that happens twice", () => {
    expect(iso(zonedTimeToUtc("2027-10-31", 90, "Europe/London"))).toBe("2027-10-31T00:30:00.000Z");
    expect(iso(zonedTimeToUtc("2027-11-07", 90, "America/New_York"))).toBe("2027-11-07T05:30:00.000Z");
  });

  it("refuses impossible dates and zones", () => {
    expect(() => zonedTimeToUtc("2027-02-29", 0, "Asia/Dubai")).toThrow(RangeError);
    expect(() => zonedTimeToUtc("tomorrow", 0, "Asia/Dubai")).toThrow(RangeError);
    expect(() => zonedTimeToUtc("2027-02-01", 0, "Mars/Base")).toThrow(RangeError);
    expect(isValidTimeZone("Mars/Base")).toBe(false);
    expect(isValidTimeZone("Asia/Dubai")).toBe(true);
  });
});

describe("local dates", () => {
  it("differs between zones at day boundaries", () => {
    const at = new Date("2026-12-31T20:00:00Z");
    expect(localDate(at, "Asia/Dubai")).toBe("2027-01-01");
    expect(localDate(at, "Europe/London")).toBe("2026-12-31");
    expect(localDate(new Date("2027-01-01T04:59:59Z"), "America/New_York")).toBe("2026-12-31");
    expect(localParts(at, "Asia/Dubai")).toMatchObject({ hour: 0, minute: 0, weekday: 5 });
  });

  it("gives day bounds with 23, 24 and 25 hours", () => {
    expect(iso(localDayBounds("2027-01-01", "Asia/Dubai").start)).toBe("2026-12-31T20:00:00.000Z");
    expect(hours("2027-03-28", "Europe/London")).toBe(23);
    expect(hours("2027-10-31", "Europe/London")).toBe(25);
    expect(hours("2027-03-14", "America/New_York")).toBe(23);
    expect(hours("2027-11-07", "America/New_York")).toBe(25);
    expect(hours("2027-03-28", "Asia/Dubai")).toBe(24);
  });

  it("starts a day at its first instant when midnight is skipped", () => {
    const { start } = localDayBounds("2027-09-05", "America/Santiago");
    expect(localDate(start, "America/Santiago")).toBe("2027-09-05");
    expect(localDate(new Date(start.getTime() - 1), "America/Santiago")).toBe("2027-09-04");
  });

  it("does calendar arithmetic", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2028-03-01", -1)).toBe("2028-02-29");
    expect(weekdayOf("2027-03-28")).toBe(0);
  });

  it("labels days relative to now", () => {
    const now = new Date("2027-03-27T21:00:00Z");
    const label = (at: string) => relativeDayLabel(new Date(at), now, "Europe/London");
    expect(label("2027-03-27T00:00:00Z")).toBe("Today");
    expect(label("2027-03-28T22:00:00Z")).toBe("Tomorrow");
    expect(label("2027-03-26T12:00:00Z")).toBe("Yesterday");
    expect(label("2027-03-30T12:00:00Z")).toBe("in 3 days");
    expect(label("2027-03-24T12:00:00Z")).toBe("3 days ago");
  });
});

describe("expandMeetings", () => {
  const monday = { id: "m", weekday: 1, startMinute: 600, endMinute: 660, startsOn: null, endsOn: null };

  it("keeps the wall time across a clock change", () => {
    const out = expandMeetings([monday], new Date("2027-03-22T00:00:00Z"), new Date("2027-04-05T00:00:00Z"), "Europe/London");
    expect(out.map((o) => iso(o.startsAt))).toEqual(["2027-03-22T10:00:00.000Z", "2027-03-29T09:00:00.000Z"]);
    expect(out[0]?.meeting).toBe(monday);
    expect(out[1]?.date).toBe("2027-03-29");
  });

  it("respects inclusive start and end dates", () => {
    const m = { ...monday, startsOn: "2027-01-11", endsOn: "2027-01-18" };
    const out = expandMeetings([m], new Date("2027-01-01T00:00:00Z"), new Date("2027-02-01T00:00:00Z"), "Asia/Dubai");
    expect(out.map((o) => o.date)).toEqual(["2027-01-11", "2027-01-18"]);
  });

  it("uses the local weekday and sorts by start", () => {
    const early = { id: "e", weekday: 1, startMinute: 30, endMinute: 90 };
    const out = expandMeetings([monday, early], new Date("2027-01-03T20:00:00Z"), new Date("2027-01-04T20:00:00Z"), "Asia/Dubai");
    expect(out.map((o) => o.meeting.id)).toEqual(["e", "m"]);
    expect(iso(out[0]!.startsAt)).toBe("2027-01-03T20:30:00.000Z");
  });

  it("ends a class at midnight, and shows it on the day it began only", () => {
    const evening = { id: "e", weekday: 1, startMinute: 1380, endMinute: 1440 };
    const day = (date: string) => localDayBounds(date, "Asia/Dubai");
    const [found] = expandMeetings([evening], day("2027-01-04").start, day("2027-01-04").end, "Asia/Dubai");
    expect(iso(found!.endsAt)).toBe("2027-01-04T20:00:00.000Z");
    expect(expandMeetings([evening], day("2027-01-05").start, day("2027-01-05").end, "Asia/Dubai")).toEqual([]);
  });

  it("holds a class once on the day with 25 hours, at the first of two equal times", () => {
    const night = { id: "n", weekday: 0, startMinute: 90, endMinute: 150 };
    const { start, end } = localDayBounds("2027-10-31", "Europe/London");
    const found = expandMeetings([night], start, end, "Europe/London");
    // 01:30 summer time to 02:30 winter time: 2 hours on a watch that nobody turned.
    expect(found.map((o) => [iso(o.startsAt), iso(o.endsAt)])).toEqual([["2027-10-31T00:30:00.000Z", "2027-10-31T02:30:00.000Z"]]);
  });

  it("never ends a class before it starts, even in the skipped hour", () => {
    const night = { id: "n", weekday: 0, startMinute: 90, endMinute: 120 };
    const [o] = expandMeetings([night], new Date("2027-03-28T00:00:00Z"), new Date("2027-03-29T00:00:00Z"), "Europe/London");
    expect(o!.endsAt.getTime() - o!.startsAt.getTime()).toBe(30 * 60_000);
  });

  it("returns nothing for an empty or reversed range", () => {
    const d = new Date("2027-01-04T00:00:00Z");
    expect(expandMeetings([monday], d, d, "Asia/Dubai")).toEqual([]);
    expect(expandMeetings([], d, new Date("2027-02-01T00:00:00Z"), "Asia/Dubai")).toEqual([]);
  });
});
