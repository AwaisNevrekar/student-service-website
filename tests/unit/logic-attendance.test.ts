import { describe, expect, it } from "vitest";
import { summariseAttendance, type AttendanceInput } from "../../lib/logic";

const input = (o: Partial<AttendanceInput> = {}): AttendanceInput => ({
  plannedClasses: 28,
  attendedBefore: 0,
  missedBefore: 0,
  attendedRecords: 0,
  missedRecords: 0,
  minAttendance: 75,
  ...o,
});

describe("summariseAttendance", () => {
  it("returns every value in the formula", () => {
    expect(summariseAttendance(input({ attendedBefore: 4, attendedRecords: 6, missedBefore: 1, missedRecords: 1 }))).toEqual({
      plannedClasses: 28,
      attendedBefore: 4,
      attendedRecords: 6,
      missedBefore: 1,
      missedRecords: 1,
      minAttendance: 75,
      effectivePlanned: 28,
      attended: 10,
      missed: 2,
      held: 12,
      classesLeft: 16,
      required: 21,
      maxMisses: 7,
      canMiss: 5,
      rateNow: (100 * 10) / 12,
      bestCase: (100 * 26) / 28,
      planExceeded: false,
      status: "safe",
    });
  });

  it.each([
    [10, 70, 7],
    [20, 55, 11],
    [28, 75, 21],
    [3, 66.67, 3],
    [3, 66.66, 2],
  ])("requires the exact number of %i classes at %f percent", (plannedClasses, minAttendance, required) => {
    expect(summariseAttendance(input({ plannedClasses, minAttendance })).required).toBe(required);
  });

  it("handles minimum 0 and 100", () => {
    expect(summariseAttendance(input({ minAttendance: 0 }))).toMatchObject({ required: 0, maxMisses: 28, canMiss: 28 });
    expect(summariseAttendance(input({ minAttendance: 100 }))).toMatchObject({ required: 28, canMiss: 0, status: "at_limit" });
    expect(summariseAttendance(input({ minAttendance: 100, missedRecords: 1 })).status).toBe("below");
  });

  it("handles zero planned classes", () => {
    expect(summariseAttendance(input({ plannedClasses: 0 }))).toMatchObject({
      status: "no_plan",
      rateNow: null,
      bestCase: null,
      canMiss: 0,
      planExceeded: false,
    });
  });

  it("does not call a course without a plan finished", () => {
    expect(summariseAttendance(input({ plannedClasses: 0, attendedRecords: 3, missedRecords: 1 }))).toMatchObject({
      status: "no_plan",
      effectivePlanned: 4,
      planExceeded: true,
      rateNow: 75,
    });
  });

  it("stretches the plan when more classes were held", () => {
    expect(summariseAttendance(input({ plannedClasses: 10, attendedRecords: 9, missedRecords: 3 }))).toMatchObject({
      effectivePlanned: 12,
      planExceeded: true,
      classesLeft: 0,
      required: 9,
      status: "done",
    });
  });

  it("names each status", () => {
    const status = (missedRecords: number, attendedRecords = 0) =>
      summariseAttendance(input({ missedRecords, attendedRecords })).status;
    expect(status(5)).toBe("safe");
    expect(status(6)).toBe("close");
    expect(status(7)).toBe("at_limit");
    expect(status(8)).toBe("below");
    expect(status(7, 21)).toBe("done");
    expect(status(8, 20)).toBe("below");
  });

  it("is close within a quarter of what may be missed, and always within 1", () => {
    // 100 classes at 75%: 25 may be missed, and a quarter of that is 6.
    const long = (missedRecords: number) => summariseAttendance(input({ plannedClasses: 100, missedRecords }));
    expect([long(18).canMiss, long(18).status]).toEqual([7, "safe"]);
    expect([long(19).canMiss, long(19).status]).toEqual([6, "close"]);
    expect([long(24).canMiss, long(24).status]).toEqual([1, "close"]);
    // 8 classes at 75%: 2 may be missed. A quarter of that is no class at all.
    const short = (missedRecords: number) => summariseAttendance(input({ plannedClasses: 8, missedRecords }));
    expect([short(0).canMiss, short(0).status]).toEqual([2, "safe"]);
    expect([short(1).canMiss, short(1).status]).toEqual([1, "close"]);
  });

  it("counts what is left, not what may be missed, near the end of the term", () => {
    // 7 may be missed and none was, but only 1 class is left.
    expect(summariseAttendance(input({ attendedRecords: 27 }))).toMatchObject({ maxMisses: 7, classesLeft: 1, canMiss: 1, status: "close" });
  });

  it("keeps its promise for every small course", () => {
    for (let plannedClasses = 0; plannedClasses <= 30; plannedClasses++) {
      for (const minAttendance of [0, 33.33, 50, 55, 70, 75, 80, 99.99, 100]) {
        for (let attendedRecords = 0; attendedRecords <= plannedClasses + 2; attendedRecords++) {
          for (let missedRecords = 0; missedRecords <= 10; missedRecords++) {
            const base = input({ plannedClasses, minAttendance, attendedRecords, missedRecords });
            const s = summariseAttendance(base);
            if (s.status === "no_plan" || s.status === "below") {
              expect(s.canMiss).toBe(0);
              continue;
            }
            const finish = (skip: number) =>
              summariseAttendance({
                ...base,
                missedRecords: missedRecords + skip,
                attendedRecords: attendedRecords + s.classesLeft - skip,
              });
            expect(finish(s.canMiss).status).toBe("done");
            if (s.classesLeft > s.canMiss) expect(finish(s.canMiss + 1).status).toBe("below");
          }
        }
      }
    }
  });
});
