/** Grade maths, CONTRACT section 4.1. Pure; values within EPSILON count as equal. */

const EPSILON = 1e-9;

export interface ScoreInput {
  score: number;
  maxScore: number;
}

export interface GradeComponentInput {
  weight: number;
  expectedCount: number;
  scores: readonly ScoreInput[];
}

export interface ComponentSummary {
  weight: number;
  /** Average percentage of the entered scores, or null without any. */
  mean: number | null;
  /** min(entered / expected, 1) */
  gradedShare: number;
}

interface GradeTotals {
  weightsTotal: number;
  components: ComponentSummary[];
}

export type GradeSummary =
  | (GradeTotals & { state: "no_components" })
  | (GradeTotals & { state: "no_scores"; earned: number; graded: number; remaining: number })
  | (GradeTotals & { state: "graded"; earned: number; graded: number; remaining: number; current: number });

interface TargetBase {
  target: number;
  weightsTotal: number;
}

export type TargetResult =
  | (TargetBase & { state: "no_components" })
  | (TargetBase & { state: "complete"; current: number; met: boolean })
  | (TargetBase & { state: "secured"; needed: number; guaranteed: number })
  | (TargetBase & { state: "possible"; needed: number; neededDisplay: number })
  | (TargetBase & { state: "out_of_reach"; needed: number; neededDisplay: number; bestPossible: number });

/** Removes floating point noise (and negative zero). Finer than EPSILON so errors cannot stack up to it. */
const snap = (value: number): number => Math.round(value * 1e10) / 1e10 + 0;

/** Rounds up to 1 decimal, so that a displayed "needed" still reaches the target. */
export function roundUp1(value: number): number {
  return Math.ceil((value - EPSILON) * 10) / 10 + 0;
}

function percentages(scores: readonly ScoreInput[]): number[] {
  return scores
    .filter((s) => Number.isFinite(s.score) && Number.isFinite(s.maxScore) && s.maxScore > 0)
    .map((s) => (100 * s.score) / s.maxScore);
}

export function summariseGrades(components: readonly GradeComponentInput[]): GradeSummary {
  let total = 0;
  let earned = 0;
  let graded = 0;
  const summaries = components.map((component): ComponentSummary => {
    const values = percentages(component.scores);
    const { weight } = component;
    total += weight;
    if (values.length === 0) return { weight, mean: null, gradedShare: 0 };
    const mean = values.reduce((sum, v) => sum + v, 0) / values.length;
    const gradedShare = Math.min(values.length / Math.max(1, component.expectedCount), 1);
    earned += weight * gradedShare * mean;
    graded += weight * gradedShare;
    return { weight, mean: snap(mean), gradedShare };
  });

  const weightsTotal = snap(total);
  const base = { weightsTotal, components: summaries };
  if (weightsTotal <= 0) return { state: "no_components", ...base };

  const remaining = total - graded > EPSILON ? snap(total - graded) : 0;
  const totals = { ...base, earned: snap(earned), graded: snap(graded), remaining };
  if (graded <= 0) return { state: "no_scores", ...totals };
  return { state: "graded", ...totals, current: snap(earned / graded) };
}

export function neededForTarget(components: readonly GradeComponentInput[], target: number): TargetResult {
  if (!Number.isFinite(target)) throw new RangeError("target must be a finite number");
  const summary = summariseGrades(components);
  const { weightsTotal } = summary;
  const base = { target, weightsTotal };
  if (summary.state === "no_components") return { state: "no_components", ...base };

  const { earned, remaining } = summary;
  if (remaining === 0 && summary.state === "graded") {
    const { current } = summary;
    return { state: "complete", ...base, current, met: current >= target - EPSILON };
  }

  const needed = snap((target * weightsTotal - earned) / remaining);
  if (needed <= 0) return { state: "secured", ...base, needed, guaranteed: snap(earned / weightsTotal) };
  if (needed <= 100) return { state: "possible", ...base, needed, neededDisplay: roundUp1(needed) };
  return {
    state: "out_of_reach",
    ...base,
    needed,
    neededDisplay: roundUp1(needed),
    bestPossible: snap((earned + 100 * remaining) / weightsTotal),
  };
}
