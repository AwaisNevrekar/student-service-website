import { describe, expect, it } from "vitest";
import { buildIcs, type IcsInput } from "../../lib/logic";

const build = (o: Partial<IcsInput> = {}) =>
  buildIcs({ calendarName: "Planner", timeZone: "Europe/London", now: new Date("2027-01-01T00:00:00.500Z"), events: [], ...o });
const unfold = (ics: string) => ics.replace(/\r\n /g, "");
const lines = (ics: string) => unfold(ics).split("\r\n");
const event = { id: "e1", title: "Essay", startsAt: new Date("2027-01-12T12:00:00Z") };

describe("buildIcs", () => {
  it("writes a calendar with CRLF and UTC times", () => {
    const ics = build({ events: [{ ...event, endsAt: new Date("2027-01-12T13:00:00Z"), location: "Room 1" }] });
    expect(lines(ics)).toEqual([
      "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Planner//Calendar//EN", "CALSCALE:GREGORIAN",
      "BEGIN:VEVENT", "UID:event-e1", "DTSTAMP:20270101T000000Z", "DTSTART:20270112T120000Z",
      "DTEND:20270112T130000Z", "SUMMARY:Essay", "LOCATION:Room 1", "END:VEVENT", "END:VCALENDAR", "",
    ]);
    expect(ics.replace(/\r\n/g, "")).not.toMatch(/[\r\n]/);
  });

  it("stays a valid calendar with nothing to export", () => {
    const l = lines(build());
    expect(l).toContain("BEGIN:VTIMEZONE");
    expect(l).not.toContain("BEGIN:VEVENT");
  });

  it("writes all-day events as local dates with an exclusive end", () => {
    const day = { ...event, allDay: true, startsAt: new Date("2027-01-11T20:00:00Z") };
    const one = lines(build({ timeZone: "Asia/Dubai", events: [day] }));
    expect(one).toContain("DTSTART;VALUE=DATE:20270112");
    expect(one).toContain("DTEND;VALUE=DATE:20270113");
    const many = lines(build({ timeZone: "Asia/Dubai", events: [{ ...day, endsAt: new Date("2027-01-13T20:00:00Z") }] }));
    expect(many).toContain("DTEND;VALUE=DATE:20270115");
  });

  it("escapes text so it cannot add properties", () => {
    const l = lines(build({ events: [{ ...event, title: "a,b;c\\d\r\nATTENDEE:x\rEND:VEVENT\n\u0000\u2028z", notes: "" }] }));
    expect(l).toContain("SUMMARY:a\\,b\\;c\\\\d\\nATTENDEE:x\\nEND:VEVENT\\n\\nz");
    expect(l.filter((x) => x === "END:VEVENT")).toHaveLength(1);
    expect(l.some((x) => x.startsWith("ATTENDEE"))).toBe(false);
    expect(l.some((x) => x.startsWith("DESCRIPTION"))).toBe(false);
    const hostile = lines(build({ calendarName: "N\r\nX:1", events: [{ ...event, id: "1\r\nX:2" }] }));
    expect(hostile.some((x) => x.startsWith("X:"))).toBe(false);
  });

  it("folds at 75 octets without breaking characters", () => {
    const title = "\u{1F600}\u0639".repeat(60) + "x".repeat(200);
    const ics = build({ events: [{ ...event, title }] });
    for (const line of ics.split("\r\n")) expect(Buffer.byteLength(line, "utf8")).toBeLessThanOrEqual(75);
    expect(ics).not.toContain("\uFFFD");
    expect(Buffer.from(ics, "utf8").toString("utf8")).toBe(ics);
    expect(lines(ics)).toContain(`SUMMARY:${title}`);
  });

  describe("alarms", () => {
    const minutesBefore = (start: Date, ...minutes: number[]) => minutes.map((n) => new Date(start.getTime() - n * 60_000));
    const triggers = (ics: string) => lines(ics).filter((x) => x.startsWith("TRIGGER"));

    it("stand at the end of their event, as durations that every app reads", () => {
      const ics = build({ events: [{ ...event, location: "Room 1", notes: "Notes", reminders: minutesBefore(event.startsAt, 90) }] });
      expect(lines(ics).slice(-11)).toEqual([
        "SUMMARY:Essay", "LOCATION:Room 1", "DESCRIPTION:Notes",
        "BEGIN:VALARM", "ACTION:DISPLAY", "DESCRIPTION:Reminder", "TRIGGER:-PT1H30M", "END:VALARM", "END:VEVENT", "END:VCALENDAR", "",
      ]);
    });

    it("put the one nearest to a day before first, because Outlook keeps only that one", () => {
      const reminders = minutesBefore(event.startsAt, 10_080, 120, 1440, 0, 30);
      expect(triggers(build({ events: [{ ...event, reminders }] }))).toEqual([
        "TRIGGER:-PT24H", "TRIGGER:-PT2H", "TRIGGER:-PT30M", "TRIGGER:PT0M", "TRIGGER:-PT168H",
      ]);
    });

    it("leave out what is over, so that no app rings for it at once", () => {
      const now = new Date("2027-01-12T10:00:00Z");
      const reminders = minutesBefore(event.startsAt, 1440, 120, 119);
      expect(triggers(build({ now, events: [{ ...event, reminders }] }))).toEqual(["TRIGGER:-PT1H59M"]);
    });

    it("count from the midnight at which an all-day event starts", () => {
      const day = { ...event, allDay: true, startsAt: new Date("2027-01-11T20:00:00Z") };
      const nine = new Date("2027-01-12T05:00:00Z");
      const ics = build({ timeZone: "Asia/Dubai", events: [{ ...day, reminders: minutesBefore(nine, 0, 1440, 10_080) }] });
      expect(triggers(ics)).toEqual(["TRIGGER:-PT15H", "TRIGGER:PT9H", "TRIGGER:-PT159H"]);
    });

    it("keep their moment when the clock changes in between", () => {
      // London goes one hour ahead on 28 March 2027 at 01:00 UTC, so nine o'clock comes 8 hours after midnight.
      const day = { ...event, allDay: true, startsAt: new Date("2027-03-28T00:00:00Z") };
      expect(triggers(build({ events: [{ ...day, reminders: [new Date("2027-03-28T08:00:00Z")] }] }))).toEqual(["TRIGGER:PT8H"]);
    });
  });

  it("expands weekly classes within the range, across a clock change", () => {
    const l = lines(
      build({
        classes: [{ id: "m1", title: "Maths", weekday: 1, startMinute: 600, endMinute: 660, location: "B2" }],
        classRange: { from: new Date("2027-03-22T00:00:00Z"), to: new Date("2027-04-05T00:00:00Z") },
      }),
    );
    expect(l.filter((x) => x.startsWith("DTSTART"))).toEqual(["DTSTART:20270322T100000Z", "DTSTART:20270329T090000Z"]);
    expect(l).toContain("UID:class-m1-20270329");
  });
});
