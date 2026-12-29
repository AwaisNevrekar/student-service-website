import { describe, expect, it } from "vitest";
import { diffReminders, offsetLabel, planReminders, remindAt, reminderBase } from "../../lib/logic";

const now = new Date("2027-01-10T12:00:00Z");
const event = { startsAt: new Date("2027-01-12T12:00:00Z"), allDay: false };

describe("reminder times", () => {
  it("subtracts the offset", () => {
    expect(remindAt(event.startsAt, 120).toISOString()).toBe("2027-01-12T10:00:00.000Z");
  });

  it("counts an all-day event from 09:00 local on that day", () => {
    const allDay = { startsAt: new Date("2027-01-11T20:00:00Z"), allDay: true };
    expect(reminderBase(allDay, "Asia/Dubai").toISOString()).toBe("2027-01-12T05:00:00.000Z");
    expect(reminderBase(allDay, "America/New_York").toISOString()).toBe("2027-01-11T14:00:00.000Z");
    expect(reminderBase({ startsAt: new Date("2027-03-28T12:00:00Z"), allDay: true }, "Europe/London").toISOString()).toBe(
      "2027-03-28T08:00:00.000Z",
    );
  });

  it("is still on time in the very moment it is due", () => {
    const [due] = planReminders({ startsAt: now, allDay: false }, [0], "Asia/Dubai", now);
    expect(due).toEqual({ offsetMinutes: 0, remindAt: now, isPast: false });
    const [late] = planReminders({ startsAt: new Date(now.getTime() - 1), allDay: false }, [0], "Asia/Dubai", now);
    expect(late?.isPast).toBe(true);
  });

  it("counts real hours back across a clock change, from 09:00 local for a whole day", () => {
    // The clocks in London go forward on 28 March 2027 at 01:00. 1 day before 09:00 is 24 hours: 08:00 on the 27th.
    const exam = { startsAt: new Date("2027-03-28T08:00:00Z"), allDay: false };
    const allDay = { startsAt: new Date("2027-03-28T00:00:00Z"), allDay: true };
    for (const each of [exam, allDay]) {
      const plan = planReminders(each, [0, 1440], "Europe/London", now);
      expect(plan.map((p) => p.remindAt.toISOString())).toEqual(["2027-03-27T08:00:00.000Z", "2027-03-28T08:00:00.000Z"]);
    }
  });

  it("marks reminders already past, drops repeats and sorts earliest first", () => {
    const plan = planReminders(event, [120, 10080, 2880, 120], "Asia/Dubai", now);
    expect(plan.map((p) => [p.offsetMinutes, p.isPast])).toEqual([
      [10080, true],
      [2880, false],
      [120, false],
    ]);
    expect(planReminders(event, [], "Asia/Dubai", now)).toEqual([]);
  });
});

describe("diffReminders", () => {
  const row = (id: string, offsetMinutes: number, skippedAt: Date | null = null, at = event.startsAt) => ({
    id,
    offsetMinutes,
    remindAt: remindAt(at, offsetMinutes),
    skippedAt,
  });

  it("leaves unchanged rows alone, including skipped ones", () => {
    const existing = [row("a", 120), row("b", 10080, now)];
    const d = diffReminders(existing, planReminders(event, [10080, 120], "Asia/Dubai", now), now);
    expect(d).toEqual({ add: [], remove: [], reschedule: [], keep: [existing[1], existing[0]] });
  });

  it("adds, removes and reschedules", () => {
    const moved = { ...event, startsAt: new Date("2027-01-20T12:00:00Z") };
    const d = diffReminders([row("a", 120), row("b", 10080, now), row("c", 60)], planReminders(moved, [10080, 120, 30], "Asia/Dubai", now), now);
    expect(d.add).toEqual([{ offsetMinutes: 30, remindAt: remindAt(moved.startsAt, 30), skippedAt: null }]);
    expect(d.remove.map((r) => r.id)).toEqual(["c"]);
    expect(d.reschedule.map((r) => [r.id, r.skippedAt])).toEqual([["b", null], ["a", null]]);
    expect(d.keep).toEqual([]);
  });

  it("skips what an edit moves into the past", () => {
    const soon = { ...event, startsAt: new Date("2027-01-10T13:00:00Z") };
    const d = diffReminders([row("a", 120)], planReminders(soon, [120, 1440], "Asia/Dubai", now), now);
    expect(d.reschedule[0]?.skippedAt).toEqual(now);
    expect(d.add[0]?.skippedAt).toEqual(now);
  });
});

describe("offsetLabel", () => {
  it.each([
    [0, "At the time"],
    [1, "1 minute before"],
    [30, "30 minutes before"],
    [120, "2 hours before"],
    [90, "1 hour 30 minutes before"],
    [1440, "1 day before"],
    [1500, "1 day 1 hour before"],
    [10080, "1 week before"],
    [20160, "2 weeks before"],
    [11520, "8 days before"],
    [43200, "30 days before"],
  ])("%i", (m, label) => expect(offsetLabel(m)).toBe(label));

  it("names 09:00 for an all-day event", () => {
    expect(offsetLabel(0, { allDay: true })).toBe("On the day at 09:00");
  });
});
