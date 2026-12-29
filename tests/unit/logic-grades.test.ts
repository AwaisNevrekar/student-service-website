import { describe, expect, it } from "vitest";
import { neededForTarget, roundUp1, summariseGrades, type GradeComponentInput } from "../../lib/logic";

const c = (weight: number, percents: number[], expectedCount = 1): GradeComponentInput => ({
  weight,
  expectedCount,
  scores: percents.map((p) => ({ score: p, maxScore: 100 })),
});

describe("summariseGrades", () => {
  it("says there are no components", () => {
    expect(summariseGrades([])).toEqual({ state: "no_components", weightsTotal: 0, components: [] });
  });

  it("has no current grade without scores", () => {
    const s = summariseGrades([c(40, []), c(60, [])]);
    expect(s).toMatchObject({ state: "no_scores", weightsTotal: 100, earned: 0, graded: 0, remaining: 100 });
    expect("current" in s).toBe(false);
  });

  it("counts the graded share when only some expected scores exist", () => {
    const s = summariseGrades([c(40, [80, 90], 4), c(60, [])]);
    expect(s).toMatchObject({ state: "graded", graded: 20, earned: 1700, current: 85, remaining: 80 });
    expect(s.components[0]).toEqual({ weight: 40, mean: 85, gradedShare: 0.5 });
    expect(s.components[1]).toEqual({ weight: 60, mean: null, gradedShare: 0 });
  });

  it("caps the share at 1 when there are more scores than expected", () => {
    const s = summariseGrades([c(50, [60, 70, 80], 2), c(50, [])]);
    expect(s).toMatchObject({ graded: 50, current: 70 });
  });

  it("allows extra credit above 100", () => {
    const s = summariseGrades([{ weight: 100, expectedCount: 1, scores: [{ score: 30, maxScore: 20 }] }]);
    expect(s).toMatchObject({ state: "graded", current: 150, remaining: 0 });
  });

  it("returns clean totals for decimal weights", () => {
    expect(summariseGrades([c(33.33, []), c(33.33, []), c(33.34, [])]).weightsTotal).toBe(100);
  });

  it("ignores scores that cannot be turned into a percentage", () => {
    const s = summariseGrades([{ weight: 10, expectedCount: 1, scores: [{ score: 5, maxScore: 0 }] }]);
    expect(s.state).toBe("no_scores");
  });
});

describe("summariseGrades with one bad score", () => {
  it("uses the good ones beside it, and counts only those as entered", () => {
    const quizzes = { weight: 50, expectedCount: 2, scores: [{ score: 5, maxScore: 0 }, { score: 8, maxScore: 10 }] };
    expect(summariseGrades([quizzes, c(50, [])])).toMatchObject({ state: "graded", graded: 25, current: 80, remaining: 75 });
  });
});

describe("neededForTarget", () => {
  it("reports no components", () => {
    expect(neededForTarget([], 70)).toEqual({ state: "no_components", target: 70, weightsTotal: 0 });
  });

  it("needs the target itself when nothing is graded", () => {
    expect(neededForTarget([c(100, [])], 70)).toMatchObject({ state: "possible", needed: 70, neededDisplay: 70 });
  });

  it.each([
    [85, 60],
    [110, 60],
  ])("works with weights adding to %i", (total, target) => {
    const r = neededForTarget([c(total - 40, [50]), c(40, [])], target);
    expect(r.weightsTotal).toBe(total);
    if (r.state !== "possible") throw new Error(r.state);
    expect(r.needed).toBeCloseTo((target * total - (total - 40) * 50) / 40, 9);
  });

  it("is secured when exactly 0 is needed", () => {
    expect(neededForTarget([c(60, [50]), c(40, [])], 30)).toMatchObject({ state: "secured", needed: 0, guaranteed: 30 });
  });

  it("is still possible when exactly 100 is needed", () => {
    expect(neededForTarget([c(60, [50]), c(40, [])], 70)).toMatchObject({ state: "possible", needed: 100 });
  });

  it("is out of reach just above 100 and gives the best grade", () => {
    const r = neededForTarget([c(60, [50]), c(40, [])], 70.1);
    expect(r).toMatchObject({ state: "out_of_reach", bestPossible: 70, neededDisplay: 100.3 });
  });

  it("compares the current grade with the target once complete", () => {
    expect(neededForTarget([c(100, [70])], 70)).toMatchObject({ state: "complete", current: 70, met: true });
    expect(neededForTarget([c(100, [69.9])], 70)).toMatchObject({ state: "complete", met: false });
    // 0.1*3 style noise must not turn a met target into a missed one
    expect(neededForTarget([c(10, [70]), c(20, [70]), c(70, [70])], 70)).toMatchObject({ met: true });
  });

  it("is secured by extra credit", () => {
    expect(neededForTarget([c(50, [150]), c(50, [])], 70)).toMatchObject({ state: "secured" });
  });

  it("rounds needed up, but not because of floating noise", () => {
    expect(roundUp1(72.01)).toBe(72.1);
    expect(roundUp1(70.00000000000001)).toBe(70);
    expect(roundUp1(0.1 + 0.2)).toBe(0.3);
    expect(Object.is(roundUp1(0), 0)).toBe(true);
  });

  it("refuses a target that is not a number", () => {
    expect(() => neededForTarget([], Number.NaN)).toThrow(RangeError);
  });

  it("keeps its promise over many random courses", () => {
    let seed = 7;
    const rand = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
    let checked = 0;
    for (let i = 0; i < 3000; i++) {
      const components = Array.from({ length: 1 + rand(5) }, () => {
        const expected = 1 + rand(5);
        return c((1 + rand(5000)) / 100, Array.from({ length: rand(expected + 2) }, () => rand(1001) / 10), expected);
      });
      const target = rand(1001) / 10;
      const r = neededForTarget(components, target);
      if (r.state !== "possible") continue;
      checked++;
      const finish = (x: number) =>
        summariseGrades(
          components.map((k) => ({
            ...k,
            scores: [
              ...k.scores,
              ...Array.from({ length: Math.max(0, k.expectedCount - k.scores.length) }, () => ({ score: x, maxScore: 100 })),
            ],
          })),
        );
      const reached = finish(r.needed);
      const displayed = finish(r.neededDisplay);
      const short = finish(r.needed - 0.5);
      if (reached.state !== "graded" || displayed.state !== "graded" || short.state !== "graded") throw new Error("state");
      expect(reached.current).toBeGreaterThanOrEqual(target - 1e-9);
      expect(displayed.current).toBeGreaterThanOrEqual(target - 1e-9);
      expect(short.current).toBeLessThan(target - 1e-9);
    }
    expect(checked).toBeGreaterThan(500);
  });
});
