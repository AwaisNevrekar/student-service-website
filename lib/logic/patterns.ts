/** Course hatch patterns 0 to 7. */
export const PATTERN_COUNT = 8;

/** The lowest unused pattern; once all are taken, the least used, lowest first. */
export function nextPattern(used: readonly number[]): number {
  const counts = Array.from({ length: PATTERN_COUNT }, (_, pattern) => used.filter((u) => u === pattern).length);
  return counts.indexOf(Math.min(...counts));
}
